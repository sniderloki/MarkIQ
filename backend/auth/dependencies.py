import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.orm import Session
from database.connection import get_db
from database.models import User, OrganizationMember
from backend.auth.security import JWT_SECRET_KEY, JWT_ALGORITHM

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    unauthorized = HTTPException(
        status_code=401, detail="Invalid or expired authentication token.",
        headers={"WWW-Authenticate": "Bearer"})
    if not credentials:
        raise unauthorized
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET_KEY,
                             algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise unauthorized
        user_id = int(payload["sub"])
    except (jwt.InvalidTokenError, ValueError, KeyError):
        raise unauthorized
    user = db.get(User, user_id)
    if not user or not user.is_active:
        raise unauthorized
    return user


def get_current_membership(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrganizationMember:
    membership = db.scalar(
        select(OrganizationMember)
        .where(OrganizationMember.user_id == user.id,
               OrganizationMember.status == "active")
        .order_by(OrganizationMember.id)
    )
    if not membership:
        raise HTTPException(403, "No active organization membership.")
    return membership


def get_tenant_context(
    user: User = Depends(get_current_user),
    membership: OrganizationMember = Depends(get_current_membership),
):
    return {"user": user, "membership": membership,
            "organization_id": membership.organization_id}
