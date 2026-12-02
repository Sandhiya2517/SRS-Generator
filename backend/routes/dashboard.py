from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

import models
from db import get_db
from routes.analysis import _run
from services.analyzer import req_type

router = APIRouter()


@router.get("/projects/{project_id}/dashboard")
def dashboard(project_id: int, db: Session = Depends(get_db)):
    versions = (
        db.query(models.SrsVersion).filter_by(project_id=project_id).order_by(models.SrsVersion.id).all()
    )
    latest = versions[-1] if versions else None

    # requirement health (from the BRD review stage)
    try:
        reqs = _run(db, project_id)
    except Exception:
        reqs = []
    alive = [r for r in reqs if r["status"] != "rejected"]
    flagged = [r for r in alive if r["issues"]]
    health = {}
    for r in alive:
        for i in r["issues"]:
            health[i["type"]] = health.get(i["type"], 0) + 1
    review = {s: sum(1 for r in reqs if r["status"] == s) for s in ("approved", "pending", "rejected")}
    quality = round(100 * (len(alive) - len(flagged)) / len(alive)) if alive else 0

    # FR / NFR split: from the latest version if there is one, else from the draft
    texts = [s["text"] for s in latest.snapshot] if latest else [r["text"] for r in alive]
    fr = sum(1 for t in texts if req_type(t) == "FR")

    # changes
    changes = db.query(models.ChangeRequest).filter_by(project_id=project_id).all()
    pending_changes = sum(1 for c in changes if c.status == "pending")
    applied = {}
    for c in changes:
        if c.status == "applied":
            applied[c.applied_version] = applied.get(c.applied_version, 0) + 1

    timeline = [{
        "version": v.version,
        "date": v.created_at.date().isoformat(),
        "bump": v.bump,
        "status": v.status,
        "count": len(v.snapshot),
        "changes": applied.get(v.version, 0),
    } for v in versions]

    return {
        "version": latest.version if latest else None,
        "status": latest.status if latest else None,
        "verified_by": latest.verified_by if latest else "",
        "total": len(texts),
        "fr": fr,
        "nfr": len(texts) - fr,
        "flagged": len(flagged),
        "pending_changes": pending_changes,
        "quality": quality,
        "health": health,
        "review": review,
        "timeline": timeline,
    }