import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.auth.schemas import ForgotPasswordRequest, LoginRequest, RegisterRequest, ResetPasswordRequest
from backend.auth.security import create_access_token, hash_password, hash_reset_token, new_reset_token, verify_password
from backend.config import APP_ENV, FRONTEND_URL, RESET_TOKEN_EXPIRE_MINUTES
from backend.deps import Context, get_context
from backend.emailer import send_email
from database.connection import get_db
from database.models import BusinessProfile, Organization, OrganizationMember, PasswordResetToken, Subscription, User

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _session(user: User, org: Organization) -> dict:
    return {
        "access_token": create_access_token(user.id), "token_type": "bearer",
        "user": {"id": user.id, "name": user.full_name, "email": user.email},
        "organization": {"id": org.id, "name": org.name},
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(data: RegisterRequest, db: Session = Depends(get_db)):
    email = str(data.email).lower().strip()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists.")
    business = data.business.strip()
    goals = [g.strip() for g in (data.marketing_goals or []) if g and g.strip()]
    try:
        user = User(full_name=data.name.strip(), email=email, password_hash=hash_password(data.password))
        db.add(user)
        db.flush()
        org = Organization(name=business, organization_type="business", owner_user_id=user.id, slug=f"org-{secrets.token_hex(6)}")
        db.add(org)
        db.flush()
        db.add_all([
            OrganizationMember(organization_id=org.id, user_id=user.id, role="owner", status="active"),
            Subscription(organization_id=org.id, plan_name="free", status="trial"),
            BusinessProfile(
                organization_id=org.id,
                business_name=business,
                industry=data.industry.strip(),
                business_type=data.business_type.strip(),
                company_size=(data.company_size or "").strip() or None,
                website=(data.website or "").strip() or None,
                contact_email=email,
                country=data.country.strip(),
                location=(data.location or "").strip() or None,
                description=data.description.strip(),
                products_services=(data.products_services or "").strip() or None,
                target_audience={"description": data.target_audience.strip()},
                brand_voice=(data.brand_voice or "").strip() or None,
                marketing_goals=goals or None,
            ),
        ])
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Account registration could not be completed.")
    return _session(user, org)


@router.post("/login")
def login(data: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == str(data.email).lower().strip()))
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(401, "Invalid email or password.")
    if not user.is_active:
        raise HTTPException(403, "Your account is inactive.")
    membership = db.scalar(select(OrganizationMember).where(OrganizationMember.user_id == user.id, OrganizationMember.status == "active"))
    org = db.get(Organization, membership.organization_id) if membership else None
    if not org or not org.is_active:
        raise HTTPException(403, "No active organization for this account.")
    user.last_login_at = _now()
    db.commit()
    return _session(user, org)


@router.post("/forgot-password")
def forgot_password(data: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Always returns the same message so the endpoint can't be used to find accounts."""
    response = {"message": "If an account exists for that email, a reset link has been sent."}
    user = db.scalar(select(User).where(User.email == str(data.email).lower().strip()))
    if not user or not user.is_active:
        return response
    raw, digest = new_reset_token()
    db.add(PasswordResetToken(user_id=user.id, token_hash=digest, expires_at=_now() + timedelta(minutes=RESET_TOKEN_EXPIRE_MINUTES)))
    db.commit()
    link = f"{FRONTEND_URL}/reset-password?token={raw}"
    sent = send_email(user.email, "Reset your MarkIQ password", f"Use this link to reset your password. It expires in {RESET_TOKEN_EXPIRE_MINUTES} minutes.\n\n{link}")
    if not sent and APP_ENV == "development":
        response["dev_reset_url"] = link  # development only, because SMTP isn't configured
    return response


@router.post("/reset-password")
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    token = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == hash_reset_token(data.token)))
    if not token or token.used_at or token.expires_at < _now():
        raise HTTPException(400, "This reset link is invalid or has expired.")
    user = db.get(User, token.user_id)
    user.password_hash = hash_password(data.password)
    token.used_at = _now()
    db.commit()
    return {"message": "Password updated. You can now sign in."}


@router.get("/me")
def me(ctx: Context = Depends(get_context)):
    return {"id": ctx.user.id, "name": ctx.user.full_name, "email": ctx.user.email, "role": ctx.role,
            "organization": {"id": ctx.organization.id, "name": ctx.organization.name}}
