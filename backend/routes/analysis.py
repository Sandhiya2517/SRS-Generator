from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

import models
from db import get_db
from services.analyzer import analyze, gaps_of, parse_brd

router = APIRouter()


def _run(db: Session, project_id: int):
    """Load requirements, detect issues, refresh the issues table, return analysed dicts."""
    rows = (
        db.query(models.Requirement)
        .filter_by(project_id=project_id)
        .order_by(models.Requirement.id)
        .all()
    )
    reqs = [
        {"db_id": r.id, "id": r.req_key, "text": r.text, "source": r.source, "status": r.status}
        for r in rows
    ]
    analyze(reqs)
    ids = [r["db_id"] for r in reqs]
    if ids:
        db.query(models.Issue).filter(models.Issue.requirement_id.in_(ids)).delete(synchronize_session=False)
    for r in reqs:
        for i in r["issues"]:
            db.add(models.Issue(requirement_id=r["db_id"], type=i["type"], message=i["msg"]))
    db.commit()
    return reqs


def _payload(reqs):
    counts = {"vague": 0, "incomplete": 0, "conflict": 0, "duplicate": 0}
    items = []
    for r in reqs:
        for i in r["issues"]:
            if i["type"] == "conflict" and not i["lead"]:
                continue  # count each conflicting pair once
            counts[i["type"]] += 1
        items.append({
            "id": r["id"],
            "text": r["text"],
            "source": r["source"],
            "status": r["status"],
            "issues": [{"type": i["type"], "message": i["msg"], "question": i.get("q", "")} for i in r["issues"]],
            "marks": r["marks"],
        })
    missing = [g for g in gaps_of(reqs) if not g["ok"]]
    return {
        "requirements": items,
        "summary": {"requirements": len(reqs), **counts, "missing_topics": len(missing)},
        "missing": [{"topic": g["k"], "suggestion": g["add"]} for g in missing],
    }


@router.post("/projects/{project_id}/analyze")
def analyze_brd(project_id: int, db: Session = Depends(get_db)):
    brd = (
        db.query(models.Document)
        .filter_by(project_id=project_id, kind="brd")
        .order_by(models.Document.id.desc())
        .first()
    )
    if not brd:
        raise HTTPException(404, "Upload a BRD first")
    found = parse_brd(brd.text)
    if not found:
        raise HTTPException(422, "No requirement sentences found. Use words like should, must or can.")
    db.query(models.Question).filter_by(project_id=project_id).delete()  # old chat is no longer valid
    old_ids = [r.id for r in db.query(models.Requirement).filter_by(project_id=project_id).all()]
    if old_ids:
        db.query(models.Issue).filter(models.Issue.requirement_id.in_(old_ids)).delete(synchronize_session=False)
        db.query(models.Requirement).filter(models.Requirement.id.in_(old_ids)).delete(synchronize_session=False)
    for r in found:
        db.add(models.Requirement(project_id=project_id, req_key=r["id"], text=r["text"], source=r["source"]))
    db.commit()
    return _payload(_run(db, project_id))


@router.get("/projects/{project_id}/analysis")
def get_analysis(project_id: int, db: Session = Depends(get_db)):
    reqs = _run(db, project_id)
    if not reqs:
        return None
    return _payload(reqs)