from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

import models
from db import get_db
from routes.srs import _latest_version
from services.analyzer import req_type
from services.changes import propose

router = APIRouter()

RANK = {"patch": 1, "minor": 2, "major": 3}


class AnalyzeIn(BaseModel):
    name: str = "Untitled"
    kind: str = "meeting"
    text: str


class ReviewChangeIn(BaseModel):
    action: Optional[str] = None  # approve | reject | reset
    new_text: Optional[str] = None
    level: Optional[str] = None


def _next_version(current: str, level: str) -> str:
    parts = [int(p) for p in current.split(".")]
    parts += [0] * (3 - len(parts))
    major, minor, patch = parts[:3]
    if level == "major":
        return f"{major + 1}.0"
    if level == "minor":
        return f"{major}.{minor + 1}"
    return f"{major}.{minor}.{patch + 1}"


def _view(db: Session, project_id: int):
    ver = _latest_version(db, project_id)
    rows = (
        db.query(models.ChangeRequest)
        .filter(models.ChangeRequest.project_id == project_id, models.ChangeRequest.status != "applied")
        .order_by(models.ChangeRequest.id)
        .all()
    )
    items = [{
        "id": r.id, "source": r.source_name, "kind": r.kind, "sentence": r.sentence,
        "action": r.action, "target_id": r.target_id, "old_text": r.old_text,
        "new_text": r.new_text, "level": r.level, "status": r.status,
    } for r in rows]
    approved = [r for r in rows if r.status == "approved"]
    next_version = None
    if ver and approved:
        next_version = _next_version(ver.version, max((r.level for r in approved), key=RANK.get))
    counts = {s: sum(1 for r in rows if r.status == s) for s in ("pending", "approved", "rejected")}

    applied = (
        db.query(models.ChangeRequest)
        .filter_by(project_id=project_id, status="applied")
        .order_by(models.ChangeRequest.id)
        .all()
    )
    versions = (
        db.query(models.SrsVersion)
        .filter_by(project_id=project_id)
        .order_by(models.SrsVersion.id.desc())
        .all()
    )
    history = [{
        "version": v.version,
        "date": v.created_at.date().isoformat(),
        "bump": v.bump,
        "status": v.status,
        "count": len(v.snapshot),
        "changes": [
            {"action": c.action, "source": c.source_name, "text": c.new_text or c.old_text}
            for c in applied if c.applied_version == v.version
        ],
    } for v in versions]
    return {
        "version": ver.version if ver else None,
        "status": ver.status if ver else None,
        "verified_by": ver.verified_by if ver else "",
        "verified_at": ver.verified_at.date().isoformat() if ver and ver.verified_at else None,
        "items": items,
        "counts": counts,
        "next_version": next_version,
        "history": history,
    }


@router.get("/projects/{project_id}/changes")
def get_changes(project_id: int, db: Session = Depends(get_db)):
    return _view(db, project_id)


@router.post("/projects/{project_id}/changes/analyze")
def analyze(project_id: int, body: AnalyzeIn, db: Session = Depends(get_db)):
    ver = _latest_version(db, project_id)
    if not ver:
        raise HTTPException(409, "Create the SRS first (Step 6)")
    if len(body.text.strip()) < 20:
        raise HTTPException(422, "Paste or upload the meeting / email text first")
    found = propose(body.text, ver.snapshot)

    # skip sentences that were already processed earlier
    done = {
        r.sentence
        for r in db.query(models.ChangeRequest).filter_by(project_id=project_id).all()
    }
    found = [f for f in found if f["sentence"] not in done]
    if not found:
        raise HTTPException(422, f"No new requirement changes found. The SRS stays at v{ver.version}.")

    for f in found:
        db.add(models.ChangeRequest(project_id=project_id, source_name=body.name.strip() or "Untitled",
                                    kind=body.kind, **f))
    db.commit()
    return {**_view(db, project_id), "found": len(found)}


@router.post("/projects/{project_id}/changes/{change_id}/review")
def review_change(project_id: int, change_id: int, body: ReviewChangeIn, db: Session = Depends(get_db)):
    row = db.query(models.ChangeRequest).filter_by(id=change_id, project_id=project_id).first()
    if not row or row.status == "applied":
        raise HTTPException(404, "Change not found")
    if body.new_text is not None and row.action != "remove":
        text = body.new_text.strip()
        if not text:
            raise HTTPException(422, "The requirement text cannot be empty")
        row.new_text = text
    if body.level:
        if body.level not in RANK:
            raise HTTPException(422, "Unknown level")
        row.level = body.level
    if body.action:
        status = {"approve": "approved", "reject": "rejected", "reset": "pending"}.get(body.action)
        if not status:
            raise HTTPException(422, "Unknown action")
        row.status = status
    db.commit()
    return _view(db, project_id)


@router.post("/projects/{project_id}/changes/apply")
def apply_changes(project_id: int, db: Session = Depends(get_db)):
    ver = _latest_version(db, project_id)
    if not ver:
        raise HTTPException(409, "Create the SRS first (Step 6)")
    rows = (
        db.query(models.ChangeRequest)
        .filter(models.ChangeRequest.project_id == project_id, models.ChangeRequest.status != "applied")
        .order_by(models.ChangeRequest.id)
        .all()
    )
    pending = [r for r in rows if r.status == "pending"]
    if pending:
        raise HTTPException(422, f"{len(pending)} changes are still pending")
    approved = [r for r in rows if r.status == "approved"]
    if not approved:
        raise HTTPException(422, "Approve at least one change first")

    # highest code number used so far, so numbers are never reused
    used = {}
    for v in db.query(models.SrsVersion).filter_by(project_id=project_id).all():
        for s in v.snapshot:
            n = int(s["code"].split("-")[1])
            used[s["type"]] = max(used.get(s["type"], 0), n)

    snapshot = [dict(s) for s in ver.snapshot]
    for r in approved:
        if r.action == "modify":
            for s in snapshot:
                if s["id"] == r.target_id:
                    s["text"] = r.new_text
        elif r.action == "remove":
            snapshot = [s for s in snapshot if s["id"] != r.target_id]
        elif r.action == "add":
            t = req_type(r.new_text)
            used[t] = used.get(t, 0) + 1
            snapshot.append({
                "id": f"C{r.id}", "code": f"{t}-{used[t]:02d}", "type": t,
                "text": r.new_text, "source": f"Change: {r.source_name}",
            })

    level = max((r.level for r in approved), key=RANK.get)
    new_version = _next_version(ver.version, level)

    # an unverified version is replaced by the newer one
    if ver.status == "pending_review":
        ver.status = "superseded"

    db.add(models.SrsVersion(
        project_id=project_id, version=new_version, bump=level, score=0,
        snapshot=snapshot, status="pending_review",
    ))
    for r in approved:
        r.status = "applied"
        r.applied_version = new_version
    db.commit()
    return _view(db, project_id)