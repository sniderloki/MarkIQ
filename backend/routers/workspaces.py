"""Workspace listing, creation, and membership management."""
import secrets

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.deps import Context, get_context
from database.connection import get_db
from database.models import AuditLog, Notification, Organization, OrganizationMember, Subscription, User

router = APIRouter(prefix="/api/workspaces", tags=["Workspaces"])


class WorkspaceIn(BaseModel):
    name: str = Field(min_length=2, max_length=180)


class MemberIn(BaseModel):
    email: EmailStr
    role: str = Field(default="member", pattern="^(admin|member)$")


class MemberRoleIn(BaseModel):
    role: str = Field(pattern="^(admin|member)$")


def _require_owner(ctx: Context):
    if ctx.role != "owner":
        raise HTTPException(403, "Only the workspace owner can manage members.")


def _member_out(membership: OrganizationMember, user: User) -> dict:
    return {"user_id": user.id, "name": user.full_name, "email": user.email, "role": membership.role,
            "status": membership.status, "joined_at": membership.created_at}


def _membership(db: Session, org_id: int, user_id: int) -> OrganizationMember | None:
    return db.scalar(select(OrganizationMember).where(
        OrganizationMember.organization_id == org_id, OrganizationMember.user_id == user_id,
    ))


@router.get("")
def list_workspaces(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    rows = db.execute(select(OrganizationMember, Organization)
                      .join(Organization, Organization.id == OrganizationMember.organization_id)
                      .where(OrganizationMember.user_id == ctx.user.id,
                             OrganizationMember.status == "active",
                             Organization.is_active.is_(True))
                      .order_by(Organization.id)).all()
    return [{"id": org.id, "name": org.name, "role": membership.role,
             "is_active": org.id == ctx.organization.id} for membership, org in rows]


@router.post("", status_code=201)
def create_workspace(data: WorkspaceIn, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    org = Organization(name=data.name.strip(), organization_type="business", owner_user_id=ctx.user.id,
                       slug=f"org-{secrets.token_hex(6)}")
    db.add(org)
    db.flush()
    db.add_all([
        OrganizationMember(organization_id=org.id, user_id=ctx.user.id, role="owner", status="active"),
        Subscription(organization_id=org.id, plan_name="free", status="trial"),
    ])
    db.add(AuditLog(organization_id=org.id, user_id=ctx.user.id, action="workspace.created",
                    entity_type="organization", entity_id=str(org.id)))
    db.commit()
    return {"id": org.id, "name": org.name, "role": "owner", "is_active": False}


@router.get("/members")
def list_members(ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    rows = db.execute(select(OrganizationMember, User)
                      .join(User, User.id == OrganizationMember.user_id)
                      .where(OrganizationMember.organization_id == ctx.organization.id,
                             OrganizationMember.status == "active")
                      .order_by(OrganizationMember.id)).all()
    return [_member_out(membership, user) for membership, user in rows]


@router.post("/members", status_code=201)
def add_member(data: MemberIn, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    _require_owner(ctx)
    user = db.scalar(select(User).where(User.email == str(data.email).lower().strip()))
    if not user or not user.is_active:
        raise HTTPException(404, "No active account exists for that email.")
    membership = _membership(db, ctx.organization.id, user.id)
    if membership and membership.status == "active":
        raise HTTPException(409, "That account is already a member of this workspace.")
    if membership:
        membership.status, membership.role = "active", data.role
    else:
        membership = OrganizationMember(organization_id=ctx.organization.id, user_id=user.id,
                                        role=data.role, status="active")
        db.add(membership)
        db.flush()
    db.add(Notification(organization_id=ctx.organization.id, user_id=user.id, title="Workspace invitation",
                        message=f"You were added to {ctx.organization.name}.",
                        notification_type="workspace"))
    db.add(AuditLog(organization_id=ctx.organization.id, user_id=ctx.user.id, action="workspace.member_added",
                    entity_type="organization_member", entity_id=str(membership.id),
                    details={"user_id": user.id, "role": data.role}))
    db.commit()
    db.refresh(membership)
    return _member_out(membership, user)


@router.patch("/members/{user_id}")
def update_member(user_id: int, data: MemberRoleIn, ctx: Context = Depends(get_context),
                  db: Session = Depends(get_db)):
    _require_owner(ctx)
    membership = _membership(db, ctx.organization.id, user_id)
    if not membership or membership.status != "active":
        raise HTTPException(404, "Workspace member not found.")
    if membership.role == "owner" or ctx.organization.owner_user_id == user_id:
        raise HTTPException(409, "The workspace owner's role can't be changed.")
    membership.role = data.role
    db.add(AuditLog(organization_id=ctx.organization.id, user_id=ctx.user.id, action="workspace.member_updated",
                    entity_type="organization_member", entity_id=str(membership.id),
                    details={"user_id": user_id, "role": data.role}))
    db.commit()
    user = db.get(User, user_id)
    return _member_out(membership, user)


@router.delete("/members/{user_id}", status_code=204)
def remove_member(user_id: int, ctx: Context = Depends(get_context), db: Session = Depends(get_db)):
    _require_owner(ctx)
    membership = _membership(db, ctx.organization.id, user_id)
    if not membership:
        raise HTTPException(404, "Workspace member not found.")
    if membership.role == "owner" or ctx.organization.owner_user_id == user_id or user_id == ctx.user.id:
        raise HTTPException(409, "The workspace owner can't be removed.")
    db.delete(membership)
    db.add(AuditLog(organization_id=ctx.organization.id, user_id=ctx.user.id, action="workspace.member_removed",
                    entity_type="organization_member", entity_id=str(membership.id),
                    details={"user_id": user_id}))
    db.commit()
    return None
