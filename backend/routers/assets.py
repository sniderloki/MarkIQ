"""Organization-scoped brand and media asset uploads."""
from io import BytesIO
from pathlib import Path
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend import config
from backend.deps import Context, get_context, get_owned
from backend.services.storage import delete_object, get_signed_url, save_bytes
from database.connection import get_db
from database.models import WorkspaceAsset

router = APIRouter(prefix="/api/assets", tags=["Workspace assets"])

ALLOWED_IMAGES = {
    ".jpg": {"image/jpeg"}, ".jpeg": {"image/jpeg"},
    ".png": {"image/png"}, ".webp": {"image/webp"},
}
SIGNATURES = {
    ".jpg": (b"\xff\xd8\xff",), ".jpeg": (b"\xff\xd8\xff",),
    ".png": (b"\x89PNG\r\n\x1a\n",), ".webp": (b"RIFF",),
}
ASSET_TYPES = {"logo", "media"}


def out(asset: WorkspaceAsset) -> dict:
    return {
        "id": asset.id,
        "asset_type": asset.asset_type,
        "filename": asset.filename,
        "path": asset.storage_path,
        "url": get_signed_url(asset.storage_path),
        "storage": asset.storage_backend,
        "mime_type": asset.mime_type,
        "size_bytes": asset.size_bytes,
        "width": asset.width,
        "height": asset.height,
        "created_at": asset.created_at,
        "updated_at": asset.updated_at,
    }


@router.get("")
def list_assets(asset_type: str | None = None, ctx: Context = Depends(get_context),
                db: Session = Depends(get_db)):
    query = select(WorkspaceAsset).where(WorkspaceAsset.organization_id == ctx.organization.id)
    if asset_type:
        query = query.where(WorkspaceAsset.asset_type == asset_type)
    query = query.order_by(WorkspaceAsset.created_at.desc(), WorkspaceAsset.id.desc())
    return [out(asset) for asset in db.scalars(query)]


@router.post("", status_code=201)
async def upload_asset(file: UploadFile = File(...), asset_type: str = Form("media"),
                       ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    if asset_type not in ASSET_TYPES:
        raise HTTPException(422, "Asset type must be 'logo' or 'media'.")
    filename = Path(file.filename or "asset").name
    extension = Path(filename).suffix.lower()
    if extension not in ALLOWED_IMAGES or file.content_type not in ALLOWED_IMAGES[extension]:
        raise HTTPException(415, "Upload a JPG, PNG or WEBP image.")
    max_bytes = config.MAX_UPLOAD_MB * 1024 * 1024
    content = await file.read(max_bytes + 1)
    if not content:
        raise HTTPException(400, "The uploaded file is empty.")
    if len(content) > max_bytes:
        raise HTTPException(413, f"File exceeds the configured {config.MAX_UPLOAD_MB} MB limit.")
    if not any(content.startswith(sig) for sig in SIGNATURES[extension]):
        raise HTTPException(415, "The file contents do not match the selected file type.")
    try:
        with Image.open(BytesIO(content)) as image:
            width, height = image.size
            image.verify()
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(415, "The uploaded image could not be read.") from exc

    rel_path = f"{ctx.organization.id}/brand/{asset_type}/{uuid.uuid4().hex}{extension}"
    stored = save_bytes(rel_path, content, file.content_type or "application/octet-stream")
    asset = WorkspaceAsset(
        organization_id=ctx.organization.id,
        uploaded_by_user_id=ctx.user.id,
        asset_type=asset_type,
        filename=filename,
        storage_path=stored["path"],
        storage_backend=stored["storage"],
        mime_type=file.content_type,
        size_bytes=len(content),
        width=width,
        height=height,
    )
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return out(asset)


@router.delete("/{asset_id}", status_code=204)
def delete_asset(asset_id: int, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    asset = get_owned(db, WorkspaceAsset, asset_id, ctx.organization.id)
    delete_object(asset.storage_path)
    db.delete(asset)
    db.commit()
    return None
