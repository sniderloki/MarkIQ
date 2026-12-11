"""Shared request dependencies: current user and current organization."""
from dataclasses import dataclass

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.auth.security import decode_access_token
from database.connection import get_db
from database.models import Organization, OrganizationMember, User

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme), db: Session = Depends(get_db)) -> User:
    unauthorized = HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired authentication token.", headers={"WWW-Authenticate": "Bearer"})
    if not credentials:
        raise unauthorized
    try:
        user_id = decode_access_token(credentials.credentials)
    except (jwt.InvalidTokenError, ValueError, KeyError):
        raise unauthorized
    user = db.get(User, user_id)
    if not user or not user.is_active:
        raise unauthorized
    return user


@dataclass
class Context:
    user: User
    organization: Organization
    role: str


def get_context(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Context:
    membership = db.scalar(select(OrganizationMember).where(OrganizationMember.user_id == user.id, OrganizationMember.status == "active"))
    org = db.get(Organization, membership.organization_id) if membership else None
    if not org or not org.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "No active organization for this account.")
    return Context(user=user, organization=org, role=membership.role)


def get_owned(db: Session, model, obj_id: int, org_id: int):
    """Fetch a row that belongs to the caller's organization, or 404."""
    obj = db.get(model, obj_id)
    if not obj or getattr(obj, "organization_id", None) != org_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{model.__name__} not found.")
    return obj
