import os
import logging

logger = logging.getLogger(__name__)
from datetime import datetime, timezone
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from google_auth_oauthlib.flow import Flow
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build

from backend import config
from backend.deps import Context, get_context, get_owned
from backend.services.token_vault import encrypt_secret, decrypt_secret
from database.connection import get_db
from database.models import MarketingChannel, PlatformConnection, AuditLog

router = APIRouter(prefix="/api/integrations", tags=["Integrations"])
YOUTUBE_SCOPES = config.YOUTUBE_SCOPES


class ConnectionIn(BaseModel):
    platform: str
    account_name: str | None = Field(None, max_length=255)
    external_account_id: str | None = Field(None, max_length=255)


def out(p):
    return {"id": p.id, "platform": p.platform, "account_name": p.account_name,
            "external_account_id": p.external_account_id, "status": p.status,
            "token_expires_at": p.token_expires_at, "created_at": p.created_at}


def _oauth_ready():
    missing = [name for name, value in {
        "YOUTUBE_CLIENT_ID": config.YOUTUBE_CLIENT_ID,
        "YOUTUBE_CLIENT_SECRET": config.YOUTUBE_CLIENT_SECRET,
        "YOUTUBE_TOKEN_ENCRYPTION_KEY": config.YOUTUBE_TOKEN_ENCRYPTION_KEY,
        "JWT_SECRET_KEY": config.JWT_SECRET_KEY,
    }.items() if not value]
    return missing


def _state_serializer():
    return URLSafeTimedSerializer(config.JWT_SECRET_KEY, salt="markiq-youtube-oauth")


def _client_config():
    return {"web": {
        "client_id": config.YOUTUBE_CLIENT_ID,
        "client_secret": config.YOUTUBE_CLIENT_SECRET,
        "auth_uri": "https://accounts.google.com/o/oauth2/auth",
        "token_uri": "https://oauth2.googleapis.com/token",
        "redirect_uris": [config.YOUTUBE_REDIRECT_URI],
    }}


@router.get("")
def list_connections(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    return [out(p) for p in db.scalars(select(PlatformConnection).where(
        PlatformConnection.organization_id == ctx.organization.id))]


@router.get("/youtube/status")
def youtube_status(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    missing = _oauth_ready()
    connection = db.scalar(select(PlatformConnection).where(
        PlatformConnection.organization_id == ctx.organization.id,
        PlatformConnection.platform == "youtube",
        PlatformConnection.status == "connected").order_by(PlatformConnection.id.desc()))
    return {"configured": not missing, "missing_configuration": missing,
            "connected": bool(connection), "account_name": connection.account_name if connection else None,
            "external_account_id": connection.external_account_id if connection else None,
            "redirect_uri": config.YOUTUBE_REDIRECT_URI}


@router.get("/youtube/connect")
def youtube_connect(ctx: Context = Depends(get_context)):
    missing = _oauth_ready()
    if missing:
        raise HTTPException(503, "Configure these backend environment variables first: " + ", ".join(missing))
    flow = Flow.from_client_config(_client_config(), scopes=YOUTUBE_SCOPES)
    flow.redirect_uri = config.YOUTUBE_REDIRECT_URI
    signed_state = _state_serializer().dumps({
        "organization_id": ctx.organization.id,
        "user_id": ctx.user.id,
        "nonce": os.urandom(24).hex(),
    })
    url, _ = flow.authorization_url(
        access_type="offline", include_granted_scopes="true",
        prompt="consent", state=signed_state,
    )
    return {"authorization_url": url}


@router.get("/youtube/callback")
def youtube_callback(code: str | None = None, state: str | None = None,
                     error: str | None = None, db: Session = Depends(get_db)):
    frontend = config.FRONTEND_URL.rstrip("/")
    if error:
        return RedirectResponse(f"{frontend}/integrations?youtube=denied")
    if not code or not state:
        return RedirectResponse(f"{frontend}/integrations?youtube=error")
    try:
        state_data = _state_serializer().loads(state, max_age=600)
    except (BadSignature, SignatureExpired):
        return RedirectResponse(f"{frontend}/integrations?youtube=invalid_state")
    try:
        flow = Flow.from_client_config(_client_config(), scopes=YOUTUBE_SCOPES, state=state)
        flow.redirect_uri = config.YOUTUBE_REDIRECT_URI
        flow.fetch_token(code=code)
        credentials = flow.credentials
        youtube = build("youtube", "v3", credentials=credentials, cache_discovery=False)
        response = youtube.channels().list(part="snippet", mine=True).execute()
        items = response.get("items", [])
        if not items:
            return RedirectResponse(f"{frontend}/integrations?youtube=no_channel")
        channel = items[0]
        channel_id = channel["id"]
        title = channel.get("snippet", {}).get("title", "YouTube channel")
        expires = credentials.expiry.replace(tzinfo=None) if credentials.expiry else None
        connection = db.scalar(select(PlatformConnection).where(
            PlatformConnection.organization_id == int(state_data["organization_id"]),
            PlatformConnection.platform == "youtube",
            PlatformConnection.external_account_id == channel_id))
        if connection is None:
            connection = PlatformConnection(
                organization_id=int(state_data["organization_id"]),
                platform="youtube", external_account_id=channel_id)
            db.add(connection)
        connection.account_name = title
        connection.encrypted_access_token = encrypt_secret(credentials.token)
        if credentials.refresh_token:
            connection.encrypted_refresh_token = encrypt_secret(credentials.refresh_token)
        connection.token_expires_at = expires
        connection.status = "connected"
        db.add(AuditLog(organization_id=int(state_data["organization_id"]),
            user_id=int(state_data["user_id"]), action="integration.youtube.connected",
            entity_type="platform_connection", entity_id=channel_id))
        db.commit()
        return RedirectResponse(f"{frontend}/integrations?youtube=connected")
    except Exception as exc:
        db.rollback()

        logger.exception(
            "YouTube OAuth callback failed: %s",
            type(exc).__name__
        )

        return RedirectResponse(
            f"{frontend}/integrations?youtube=error"
        )


@router.delete("/youtube/disconnect", status_code=204)
def youtube_disconnect(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    rows = db.scalars(select(PlatformConnection).where(
        PlatformConnection.organization_id == ctx.organization.id,
        PlatformConnection.platform == "youtube")).all()
    for row in rows:
        db.delete(row)
    db.commit()
    return None


@router.post("", status_code=201)
def add_connection(data: ConnectionIn, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    if data.platform.lower() == "youtube":
        raise HTTPException(409, "Use the YouTube OAuth Connect flow.")
    if not db.scalar(select(MarketingChannel).where(MarketingChannel.code == data.platform.lower())):
        raise HTTPException(422, "Unknown platform. See GET /api/channels.")
    p = PlatformConnection(organization_id=ctx.organization.id, platform=data.platform.lower(),
        account_name=data.account_name, external_account_id=data.external_account_id, status="pending")
    db.add(p); db.commit(); db.refresh(p)
    return out(p)


@router.delete("/{conn_id}", status_code=204)
def remove_connection(conn_id: int, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    db.delete(get_owned(db, PlatformConnection, conn_id, ctx.organization.id))
    db.commit()
