import logging
from backend.config import UPLOAD_DIR

import backend.config as config  # loads .env first
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

import database.models  # noqa: F401
from backend.auth.router import router as auth_router
from backend.routers import approvals, assets, business, campaigns, content, integrations, knowledge, strategies, workspace, workspaces
from database.connection import get_db

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="MarkIQ API", description="Marketing workflow, content and analytics API.", version="0.3.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_origin_regex=config.CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Organization-Id"],
)

app.mount('/uploads', StaticFiles(directory=str(UPLOAD_DIR)), name='uploads')

for r in (auth_router, business.router, campaigns.router, campaigns.channels_router, strategies.router,
          content.router, approvals.router, knowledge.router, integrations.router, workspace.router,
          workspaces.router, assets.router):
    app.include_router(r)


@app.get("/", tags=["System"])
def read_root():
    return {"message": "MarkIQ API is running.", "docs": "/docs"}


@app.get("/api/health", tags=["System"])
def health():
    return {"status": "ok", "service": "markiq-api"}


@app.get("/api/health/database", tags=["System"])
def database_health(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {"status": "connected", "database": db.bind.dialect.name}
    except SQLAlchemyError as exc:
        raise HTTPException(503, "Database connection failed. Check DATABASE_URL in .env and the server logs.") from exc
