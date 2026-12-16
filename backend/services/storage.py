"""Storage abstraction supporting local UPLOAD_DIR and private Supabase Storage with signed URLs."""
from pathlib import Path

import httpx

from backend import config


def _supabase_config() -> tuple[str, str, str]:
    return (
        str(getattr(config, "SUPABASE_URL", "") or "").rstrip("/"),
        str(getattr(config, "SUPABASE_SERVICE_ROLE_KEY", "") or ""),
        str(getattr(config, "SUPABASE_STORAGE_BUCKET", "markiq-assets") or "markiq-assets"),
    )


def _upload_dir() -> Path:
    return Path(config.UPLOAD_DIR)


def _normalize(relative_path: str) -> str:
    return str(relative_path).lstrip("/").replace("\\", "/")


def normalize_stored_path(stored_path: str) -> str:
    """Accept both new relative storage keys and legacy absolute local paths."""
    raw = str(stored_path).replace("\\", "/")
    candidate = Path(raw)
    if candidate.is_absolute():
        try:
            return candidate.resolve().relative_to(_upload_dir().resolve()).as_posix()
        except ValueError:
            return raw.lstrip("/")
    return raw.lstrip("/")


def is_supabase_storage_configured() -> bool:
    url, key, bucket = _supabase_config()
    return bool(url and key and bucket)


def save_bytes(relative_path: str, data: bytes, content_type: str = "application/octet-stream") -> dict:
    """Persist bytes to configured storage backend and return storage metadata + URL."""
    rel = _normalize(relative_path)
    local_path = _upload_dir() / rel
    local_path.parent.mkdir(parents=True, exist_ok=True)
    local_path.write_bytes(data)

    url, key, bucket = _supabase_config()
    if is_supabase_storage_configured():
        headers = {
            "Authorization": f"Bearer {key}",
            "apikey": key,
            "Content-Type": content_type,
            "x-upsert": "true",
        }
        upload_url = f"{url}/storage/v1/object/{bucket}/{rel}"
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(upload_url, content=data, headers=headers)
            resp.raise_for_status()
        signed_url = get_signed_url(rel)
        return {"storage": "supabase", "path": rel, "url": signed_url}

    return {"storage": "local", "path": rel, "url": f"/uploads/{rel}"}


def get_signed_url(relative_path: str, expires_in: int = 3600) -> str:
    """Return a time-limited signed URL for Supabase Storage, or local /uploads path."""
    if str(relative_path).startswith(("http://", "https://")):
        return str(relative_path)
    rel = _normalize(relative_path)
    url, key, bucket = _supabase_config()
    if not is_supabase_storage_configured():
        return f"/uploads/{rel}"

    headers = {
        "Authorization": f"Bearer {key}",
        "apikey": key,
        "Content-Type": "application/json",
    }
    sign_url = f"{url}/storage/v1/object/sign/{bucket}/{rel}"
    with httpx.Client(timeout=15.0) as client:
        resp = client.post(sign_url, json={"expiresIn": expires_in}, headers=headers)
        resp.raise_for_status()
        signed_path = resp.json().get("signedURL", "")
        if signed_path.startswith("http"):
            return signed_path
        return f"{url}/storage/v1{signed_path}"


def read_bytes(relative_path: str) -> bytes:
    """Read object bytes from local cache first, then Supabase Storage."""
    rel = normalize_stored_path(relative_path)
    local_path = _upload_dir() / rel
    if local_path.exists():
        return local_path.read_bytes()

    url, key, bucket = _supabase_config()
    if is_supabase_storage_configured():
        download_url = f"{url}/storage/v1/object/{bucket}/{rel}"
        headers = {"Authorization": f"Bearer {key}", "apikey": key}
        with httpx.Client(timeout=30.0) as client:
            resp = client.get(download_url, headers=headers)
            if resp.status_code == 404:
                raise FileNotFoundError(rel)
            resp.raise_for_status()
            return resp.content
    raise FileNotFoundError(rel)


def delete_object(relative_path: str) -> None:
    """Delete an object from local cache and Supabase Storage when configured."""
    rel = normalize_stored_path(relative_path)
    local_path = _upload_dir() / rel
    local_path.unlink(missing_ok=True)

    url, key, bucket = _supabase_config()
    if is_supabase_storage_configured():
        delete_url = f"{url}/storage/v1/object/{bucket}/{rel}"
        headers = {"Authorization": f"Bearer {key}", "apikey": key}
        with httpx.Client(timeout=15.0) as client:
            resp = client.delete(delete_url, headers=headers)
            if resp.status_code != 404:
                resp.raise_for_status()


def ensure_local(relative_path: str) -> Path:
    """Return a local filesystem path, materializing remote objects when needed."""
    rel = normalize_stored_path(relative_path)
    local_path = _upload_dir() / rel
    if local_path.exists():
        return local_path
    data = read_bytes(rel)
    local_path.parent.mkdir(parents=True, exist_ok=True)
    local_path.write_bytes(data)
    return local_path
