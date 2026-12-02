from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

import models
from db import get_db
from services.extract import ExtractError, extract_text

router = APIRouter()

MAX_BYTES = 10 * 1024 * 1024


def _out(doc: models.Document):
    return {
        "document_id": doc.id,
        "filename": doc.filename,
        "characters": len(doc.text),
        "paragraphs": len(doc.text.splitlines()),
        "text": doc.text,
    }


@router.post("/projects/{project_id}/brd")
async def upload_brd(project_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    if not db.get(models.Project, project_id):
        raise HTTPException(404, "Project not found")
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "File is larger than 10 MB")
    try:
        text = extract_text(file.filename or "", data)
    except ExtractError as e:
        raise HTTPException(422, str(e))
    doc = models.Document(project_id=project_id, kind="brd", filename=file.filename, text=text)
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return _out(doc)


@router.get("/projects/{project_id}/brd")
def latest_brd(project_id: int, db: Session = Depends(get_db)):
    doc = (
        db.query(models.Document)
        .filter_by(project_id=project_id, kind="brd")
        .order_by(models.Document.id.desc())
        .first()
    )
    if not doc:
        raise HTTPException(404, "No BRD uploaded yet")
    return _out(doc)