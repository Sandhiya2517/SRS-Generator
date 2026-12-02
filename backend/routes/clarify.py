from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

import models
from db import get_db
from routes.analysis import _run
from services.analyzer import build_queue

router = APIRouter()


class AnswerIn(BaseModel):
    question_id: int
    answer: Optional[str] = None
    keep: Optional[str] = None
    skip: bool = False


def _lower_first(s: str) -> str:
    return s[:1].lower() + s[1:]


def _state(db: Session, project_id: int):
    """Build the whole chat from the questions table. Nothing else is stored."""
    qs = (
        db.query(models.Question)
        .filter_by(project_id=project_id)
        .order_by(models.Question.position)
        .all()
    )
    if not qs:
        return {"started": False}

    msgs = [{"role": "ai", "text": f"I will ask about the {len(qs)} most serious issues. "
                                   "Anything I skip stays flagged for the reviewer."}]
    current = None
    for q in qs:
        if q.status == "open":
            if current is None:
                msgs.append({"role": "ai", "text": q.prompt})
                current = q
            continue
        msgs.append({"role": "ai", "text": q.prompt})
        if q.status == "skipped":
            msgs.append({"role": "user", "text": "Skip"})
        else:
            msgs.append({"role": "user", "text": q.answer})
            if q.kind == "conflict":
                keep = q.answer.replace("Keep ", "")
                drop = q.other_key if keep == q.req_key else q.req_key
                msgs.append({"role": "ai", "text": f"Removed {drop} and kept {keep}."})
            else:
                msgs.append({"role": "ai", "text": f"Updated {q.req_key}."})

    total_reqs = db.query(models.Requirement).filter_by(project_id=project_id).count()
    if current is None:
        msgs.append({"role": "ai", "text": f"That is all I need. {total_reqs} requirements are ready for the SRS draft."})

    cur = None
    if current:
        cur = {
            "id": current.id,
            "kind": current.kind,
            "keys": [current.req_key, current.other_key] if current.kind == "conflict" else [],
            "suggestion": current.suggestion,
        }
    open_count = sum(1 for q in qs if q.status == "open")
    return {"started": True, "messages": msgs, "current": cur,
            "remaining": open_count, "total": len(qs), "done": current is None}


@router.get("/projects/{project_id}/clarify")
def get_chat(project_id: int, db: Session = Depends(get_db)):
    return _state(db, project_id)


@router.post("/projects/{project_id}/clarify/start")
def start_chat(project_id: int, db: Session = Depends(get_db)):
    reqs = _run(db, project_id)
    if not reqs:
        raise HTTPException(404, "Analyse a BRD first")
    db.query(models.Question).filter_by(project_id=project_id).delete()
    by_key = {r["id"]: r for r in reqs}
    queue = build_queue(reqs)
    for pos, q in enumerate(queue):
        if q["kind"] == "conflict":
            a, b = by_key[q["a"]], by_key[q["b"]]
            prompt = f'Conflict: {a["id"]} says "{a["text"]}" but {b["id"]} says "{b["text"]}". Which one is correct?'
            row = models.Question(project_id=project_id, position=pos, kind="conflict",
                                  req_key=a["id"], other_key=b["id"], prompt=prompt)
        else:
            r = by_key[q["key"]]
            prompt = (f'{r["id"]}: "{r["text"]}" {_lower_first(q["why"])}. {q["q"]} '
                      "I filled in a suggestion you can edit.")
            row = models.Question(project_id=project_id, position=pos, kind="text",
                                  req_key=r["id"], prompt=prompt, suggestion=q["suggestion"])
        db.add(row)
    db.commit()
    if not queue:
        return {"started": True, "messages": [{"role": "ai", "text": "No issues need clarification."}],
                "current": None, "remaining": 0, "total": 0, "done": True}
    return _state(db, project_id)


@router.post("/projects/{project_id}/clarify/answer")
def answer(project_id: int, body: AnswerIn, db: Session = Depends(get_db)):
    q = db.get(models.Question, body.question_id)
    if not q or q.project_id != project_id or q.status != "open":
        raise HTTPException(404, "Question not found or already answered")

    if body.skip:
        q.status = "skipped"
    elif q.kind == "conflict":
        if body.keep not in (q.req_key, q.other_key):
            raise HTTPException(422, "Choose which requirement to keep")
        drop = q.other_key if body.keep == q.req_key else q.req_key
        row = db.query(models.Requirement).filter_by(project_id=project_id, req_key=drop).first()
        if row:
            db.query(models.Issue).filter_by(requirement_id=row.id).delete()
            db.delete(row)
        q.status = "answered"
        q.answer = f"Keep {body.keep}"
    else:
        text = (body.answer or "").strip()
        if not text:
            raise HTTPException(422, "Answer cannot be empty")
        row = db.query(models.Requirement).filter_by(project_id=project_id, req_key=q.req_key).first()
        row.text = text
        if "(clarified)" not in row.source:
            row.source += " (clarified)"
        q.status = "answered"
        q.answer = text
    db.commit()
    _run(db, project_id)  # refresh issues after the change
    return _state(db, project_id)