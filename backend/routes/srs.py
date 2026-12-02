import io
from typing import Optional

from docx import Document as WordDoc
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

import models
from db import get_db
from routes.analysis import _run
from services.analyzer import GAPS, gaps_of, req_type

router = APIRouter()


class ReviewIn(BaseModel):
    key: str
    action: str  # approve | reject | reset | edit
    text: Optional[str] = None


class GapIn(BaseModel):
    topic: str


class VerifyIn(BaseModel):
    name: str


def _latest_version(db: Session, project_id: int):
    return (
        db.query(models.SrsVersion)
        .filter_by(project_id=project_id)
        .order_by(models.SrsVersion.id.desc())
        .first()
    )


def _rows(db: Session, project_id: int):
    return (
        db.query(models.Requirement)
        .filter_by(project_id=project_id)
        .order_by(models.Requirement.id)
        .all()
    )


def _locked(db: Session, project_id: int):
    if _latest_version(db, project_id):
        raise HTTPException(409, "The SRS is already created. Changes now come as new versions.")


def _codes(reqs):
    """FR-01, FR-02, NFR-01 ... numbered in order, skipping rejected requirements."""
    counters, out = {}, {}
    for r in reqs:
        if r["status"] == "rejected":
            continue
        t = req_type(r["text"])
        counters[t] = counters.get(t, 0) + 1
        out[r["id"]] = f"{t}-{counters[t]:02d}"
    return out


@router.get("/projects/{project_id}/srs/draft")
def get_draft(project_id: int, db: Session = Depends(get_db)):
    ver = _latest_version(db, project_id)
    if ver:
        items = [{**s, "status": "approved", "issues": []} for s in ver.snapshot]
        return {
            "finalized": {
                "version": ver.version,
                "date": ver.created_at.date().isoformat(),
                "status": ver.status,
                "verified_by": ver.verified_by,
                "verified_at": ver.verified_at.date().isoformat() if ver.verified_at else None,
            },
            "items": items,
            "counts": {"approved": len(items), "pending": 0, "rejected": 0, "total": len(items)},
            "missing": [],
        }
    reqs = _run(db, project_id)
    if not reqs:
        raise HTTPException(404, "Analyse a BRD first")
    codes = _codes(reqs)
    items = [{
        "id": r["id"],
        "code": codes.get(r["id"], ""),
        "type": req_type(r["text"]),
        "text": r["text"],
        "source": r["source"],
        "status": r["status"],
        "issues": [{"type": i["type"], "message": i["msg"]} for i in r["issues"]],
    } for r in reqs]
    counts = {s: sum(1 for r in reqs if r["status"] == s) for s in ("approved", "pending", "rejected")}
    counts["total"] = len(reqs)
    alive = [r for r in reqs if r["status"] != "rejected"]
    missing = [{"topic": g["k"], "suggestion": g["add"]} for g in gaps_of(alive) if not g["ok"]]
    return {"finalized": None, "items": items, "counts": counts, "missing": missing}


@router.post("/projects/{project_id}/srs/review")
def review(project_id: int, body: ReviewIn, db: Session = Depends(get_db)):
    _locked(db, project_id)
    row = db.query(models.Requirement).filter_by(project_id=project_id, req_key=body.key).first()
    if not row:
        raise HTTPException(404, "Requirement not found")
    if body.action == "approve":
        row.status = "approved"
    elif body.action == "reject":
        row.status = "rejected"
    elif body.action == "reset":
        row.status = "pending"
    elif body.action == "edit":
        text = (body.text or "").strip()
        if not text:
            raise HTTPException(422, "The requirement text cannot be empty")
        row.text = text
    else:
        raise HTTPException(422, "Unknown action")
    db.commit()
    return get_draft(project_id, db)


@router.post("/projects/{project_id}/srs/approve-all")
def approve_all(project_id: int, db: Session = Depends(get_db)):
    _locked(db, project_id)
    for row in _rows(db, project_id):
        if row.status == "pending":
            row.status = "approved"
    db.commit()
    return get_draft(project_id, db)


@router.post("/projects/{project_id}/srs/add-gap")
def add_gap(project_id: int, body: GapIn, db: Session = Depends(get_db)):
    _locked(db, project_id)
    gap = next((g for g in GAPS if g["k"] == body.topic), None)
    if not gap:
        raise HTTPException(404, "Unknown checklist topic")
    rows = _rows(db, project_id)
    nums = [int(r.req_key[1:]) for r in rows if r.req_key[1:].isdigit()]
    db.add(models.Requirement(project_id=project_id, req_key=f"R{max(nums, default=0) + 1}",
                              text=gap["add"], source="AI-added (checklist)", status="pending"))
    db.commit()
    return get_draft(project_id, db)


@router.post("/projects/{project_id}/srs/finalize")
def finalize(project_id: int, db: Session = Depends(get_db)):
    """Creates v1.0. It stays 'pending_review' until the project manager verifies it."""
    _locked(db, project_id)
    rows = _rows(db, project_id)
    pending = [r for r in rows if r.status == "pending"]
    if pending:
        raise HTTPException(422, f"{len(pending)} requirements are still pending")
    approved = [r for r in rows if r.status == "approved"]
    if not approved:
        raise HTTPException(422, "Approve at least one requirement first")
    counters, snapshot = {}, []
    for r in approved:
        t = req_type(r.text)
        counters[t] = counters.get(t, 0) + 1
        r.code = f"{t}-{counters[t]:02d}"
        snapshot.append({"id": r.req_key, "code": r.code, "type": t, "text": r.text, "source": r.source})
    db.add(models.SrsVersion(
        project_id=project_id, version="1.0", bump="initial", score=0,
        snapshot=snapshot, status="pending_review",
    ))
    db.commit()
    return get_draft(project_id, db)


@router.post("/projects/{project_id}/srs/verify")
def verify(project_id: int, body: VerifyIn, db: Session = Depends(get_db)):
    ver = _latest_version(db, project_id)
    if not ver:
        raise HTTPException(404, "Create the SRS version first")
    if ver.status == "final":
        raise HTTPException(409, f"v{ver.version} is already verified")
    name = body.name.strip()
    if not name:
        raise HTTPException(422, "Enter the project manager's name")
    ver.status = "final"
    ver.verified_by = name
    ver.verified_at = models.now()
    db.commit()
    return get_draft(project_id, db)


@router.get("/projects/{project_id}/srs/export")
def export_docx(project_id: int, db: Session = Depends(get_db)):
    ver = _latest_version(db, project_id)
    if not ver:
        raise HTTPException(404, "Create the SRS first")
    project = db.get(models.Project, project_id)

    doc = WordDoc()
    doc.add_heading("Software Requirements Specification", 0)
    doc.add_paragraph(f"{project.name} | Version {ver.version} | {ver.created_at.date().isoformat()}")
    if ver.status == "final":
        doc.add_paragraph(f"Status: VERIFIED by {ver.verified_by} on {ver.verified_at.date().isoformat()}")
    else:
        doc.add_paragraph("Status: DRAFT - awaiting project manager verification")

    doc.add_heading("1. Introduction", 1)
    doc.add_paragraph(
        "This document specifies the behaviour of the system as agreed in the business requirements "
        "document. Every requirement was reviewed and approved by a person before release."
    )
    for title, kind in (("2. Functional requirements", "FR"), ("3. Non-functional requirements", "NFR")):
        doc.add_heading(title, 1)
        items = [s for s in ver.snapshot if s["type"] == kind]
        if not items:
            doc.add_paragraph("None.")
            continue
        table = doc.add_table(rows=1, cols=3)
        table.style = "Table Grid"
        for cell, label in zip(table.rows[0].cells, ("ID", "Requirement", "Source")):
            cell.text = label
        for s in items:
            cells = table.add_row().cells
            cells[0].text, cells[1].text, cells[2].text = s["code"], s["text"], s["source"]

    doc.add_heading("4. Document history", 1)
    versions = db.query(models.SrsVersion).filter_by(project_id=project_id).order_by(models.SrsVersion.id).all()
    table = doc.add_table(rows=1, cols=5)
    table.style = "Table Grid"
    for cell, label in zip(table.rows[0].cells, ("Version", "Date", "Change type", "Requirements", "Status")):
        cell.text = label
    for v in versions:
        cells = table.add_row().cells
        cells[0].text, cells[1].text = v.version, v.created_at.date().isoformat()
        cells[2].text, cells[3].text = v.bump, str(len(v.snapshot))
        cells[4].text = {"final": "Verified", "pending_review": "Pending verification"}.get(v.status, "Superseded")

    applied = (
        db.query(models.ChangeRequest)
        .filter_by(project_id=project_id, status="applied")
        .order_by(models.ChangeRequest.id)
        .all()
    )
    if applied:
        doc.add_heading("5. Change log", 1)
        table = doc.add_table(rows=1, cols=4)
        table.style = "Table Grid"
        for cell, label in zip(table.rows[0].cells, ("Version", "Source", "Change", "Details")):
            cell.text = label
        for c in applied:
            cells = table.add_row().cells
            cells[0].text, cells[1].text = c.applied_version, c.source_name
            cells[2].text, cells[3].text = c.action, (c.new_text or c.old_text)

    buf = io.BytesIO()
    doc.save(buf)
    suffix = "" if ver.status == "final" else "_DRAFT"
    return Response(
        content=buf.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="SRS_v{ver.version}{suffix}.docx"'},
    )