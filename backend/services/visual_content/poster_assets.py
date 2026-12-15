"""Shared poster rendering and persistence helpers with workspace logo support."""
from pathlib import Path
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend import config
from backend.services.storage import ensure_local, save_bytes
from backend.services.visual_content.poster_generator import generate_poster
from database.models import WorkspaceAsset


def latest_logo_path(db: Session, organization_id: int) -> Path | None:
    logo = db.scalar(select(WorkspaceAsset).where(
        WorkspaceAsset.organization_id == organization_id,
        WorkspaceAsset.asset_type == "logo",
    ).order_by(WorkspaceAsset.created_at.desc(), WorkspaceAsset.id.desc()))
    if not logo or not logo.storage_path:
        return None
    try:
        return ensure_local(logo.storage_path)
    except (FileNotFoundError, OSError):
        return None


def render_poster_asset(*, db: Session, organization_id: int, campaign_id: int, content_id: int,
                        headline: str, description: str, cta: str, width: int, height: int,
                        background: str, accent: str) -> dict:
    filename = f"poster-{content_id}-{uuid.uuid4().hex}.png"
    rel_path = f"{organization_id}/{campaign_id}/generated/{filename}"
    destination = Path(config.UPLOAD_DIR) / rel_path
    destination.parent.mkdir(parents=True, exist_ok=True)
    logo_path = latest_logo_path(db, organization_id)
    metadata = generate_poster(
        destination, headline, description, cta, (width, height), background, accent,
        logo_path=logo_path,
    )
    stored = save_bytes(rel_path, destination.read_bytes(), "image/png")
    return {
        "type": "image",
        "asset_type": "generated_poster",
        "filename": filename,
        "path": stored["path"],
        "url": stored["url"],
        "storage": stored["storage"],
        "width": metadata["width"],
        "height": metadata["height"],
        "version": 1,
    }
