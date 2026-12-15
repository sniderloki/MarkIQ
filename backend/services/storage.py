"""Storage abstraction supporting local UPLOAD_DIR and private Supabase Storage with signed URLs."""
import os
from pathlib import Path

import httpx

from backend.config import UPLOAD_DIR

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
SUPABASE_STORAGE_BUCKET = os.getenv("SUPABASE_STORAGE_BUCKET", "markiq-assets")


def is_supabase_storage_configured() -> bool:
    return bool(SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY and SUPABASE_STORAGE_BUCKET)


def save_bytes(relative_path: str, data: bytes, content_type: str = "application/octet-stream") -> dict:
    """Persist bytes to configured storage backend and return storage metadata + URL."""
    rel = relative_path.lstrip("/").replace("\\", "/")
    local_path = UPLOAD_DIR / rel
    local_path.parent.mkdir(parents=True, exist_ok=True)
    local_path.write_bytes(data)

    if is_supabase_storage_configured():
        headers = {
            "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
            "apikey": SUPABASE_SERVICE_ROLE_KEY,
            "Content-Type": content_type,
            "x-upsert": "true",
        }
        upload_url = f"{SUPABASE_URL}/storage/v1/object/{SUPABASE_STORAGE_BUCKET}/{rel}"
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(upload_url, content=data, headers=headers)
            resp.raise_for_status()
        signed_url = get_signed_url(rel)
        return {"storage": "supabase", "path": rel, "url": signed_url}

    return {"storage": "local", "path": rel, "url": f"/uploads/{rel}"}


def get_signed_url(relative_path: str, expires_in: int = 3600) -> str:
    """Return a time-limited signed URL for Supabase Storage, or local /uploads path."""
    rel = relative_path.lstrip("/").replace("\\", "/")
    if not is_supabase_storage_configured():
        return f"/uploads/{rel}"

    headers = {
        "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": "application/json",
    }
    sign_url = f"{SUPABASE_URL}/storage/v1/object/sign/{SUPABASE_STORAGE_BUCKET}/{rel}"
    with httpx.Client(timeout=15.0) as client:
        resp = client.post(sign_url, json={"expiresIn": expires_in}, headers=headers)
        resp.raise_for_status()
        signed_path = resp.json().get("signedURL", "")
        if signed_path.startswith("http"):
            return signed_path
        return f"{SUPABASE_URL}/storage/v1{signed_path}"
