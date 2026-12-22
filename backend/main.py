from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

import models
from routes import analysis,brd,clarify,srs,changes,dashboard
from db import Base, engine, get_db

Base.metadata.create_all(bind=engine)

app = FastAPI(title="SpecTrail API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(brd.router)
app.include_router(analysis.router)
app.include_router(clarify.router)
app.include_router(srs.router)
app.include_router(changes.router)
app.include_router(dashboard.router)

@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/projects")
def create_project(name: str, db: Session = Depends(get_db)):
    p = models.Project(name=name)
    db.add(p)
    db.commit()
    db.refresh(p)
    return {"id": p.id, "name": p.name}


@app.get("/projects")
def list_projects(db: Session = Depends(get_db)):
    return [{"id": p.id, "name": p.name} for p in db.query(models.Project).all()]