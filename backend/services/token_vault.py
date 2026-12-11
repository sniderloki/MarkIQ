import os
from cryptography.fernet import Fernet, InvalidToken


def _fernet():
    key = os.getenv("YOUTUBE_TOKEN_ENCRYPTION_KEY")
    if not key:
        raise RuntimeError("YOUTUBE_TOKEN_ENCRYPTION_KEY is not configured.")
    try:
        return Fernet(key.encode())
    except Exception as exc:
        raise RuntimeError("YOUTUBE_TOKEN_ENCRYPTION_KEY must be a valid Fernet key.") from exc


def encrypt_secret(value: str | None) -> str | None:
    return _fernet().encrypt(value.encode()).decode() if value else None


def decrypt_secret(value: str | None) -> str | None:
    if not value:
        return None
    try:
        return _fernet().decrypt(value.encode()).decode()
    except InvalidToken as exc:
        raise RuntimeError("Stored platform credential cannot be decrypted. Check the encryption key.") from exc
