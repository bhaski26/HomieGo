from datetime import timedelta
import secrets
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..core.security import get_current_user, hash_token, log_audit
from ..core.storage import save_public_image
from ..database import get_db, utcnow
from ..models import (
    Announcement,
    Bill,
    Chore,
    Expense,
    Household,
    HouseholdInvitation,
    HouseholdMember,
    Settlement,
    ShoppingList,
    User,
)
from ..schemas import (
    HouseholdCreateIn,
    HouseholdInviteIn,
    HouseholdJoinIn,
    HouseholdUpdateIn,
    MemberRoleUpdateIn,
    TransferOwnershipIn,
)
from ..services.expenses import calculate_household_balances
from ..services.notifications import create_notification

router = APIRouter(prefix="/households", tags=["Households"])


def require_household_member(
    db: Session, household_id: str, user_id: str, roles: tuple[str, ...] | None = None
) -> tuple[Household, HouseholdMember]:
    hh = db.get(Household, household_id)
    if not hh:
        raise HTTPException(status_code=404, detail="Household not found")
    member = db.scalar(
        select(HouseholdMember).where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.user_id == user_id,
            HouseholdMember.left_at.is_(None),
        )
    )
    if not member:
        raise HTTPException(status_code=403, detail="You are not an active member of this household")
    if roles and member.role not in roles:
        raise HTTPException(status_code=403, detail="Insufficient household permissions")
    return hh, member


def _active_members(db: Session, household_id: str) -> list[HouseholdMember]:
    return db.scalars(
        select(HouseholdMember).where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.left_at.is_(None),
        )
    ).all()


def _serialize_member(m: HouseholdMember, db: Session) -> dict:
    u = db.get(User, m.user_id)
    p = u.profile if u else None
    return {
        "user_id": m.user_id,
        "role": m.role,
        "joined_at": m.joined_at,
        "first_name": p.first_name if p else "Member",
        "last_name": p.last_name if p else None,
        "avatar_url": p.avatar_url if p else None,
        "occupation": p.occupation if p else None,
    }


@router.get("")
def list_my_households(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    memberships = db.scalars(
        select(HouseholdMember).where(
            HouseholdMember.user_id == user.id,
            HouseholdMember.left_at.is_(None),
        )
    ).all()
    results = []
    for m in memberships:
        hh = db.get(Household, m.household_id)
        if not hh:
            continue
        active = _active_members(db, hh.id)
        results.append(
            {
                "id": hh.id,
                "name": hh.name,
                "description": hh.description,
                "photo_url": hh.photo_url,
                "currency": hh.currency,
                "default_split_type": hh.default_split_type,
                "owner_id": hh.owner_id,
                "my_role": m.role,
                "is_archived": hh.is_archived,
                "member_count": len(active),
                "members": [_serialize_member(x, db) for x in active],
                "created_at": hh.created_at,
            }
        )
    return results


@router.post("", status_code=201)
def create_household(
    data: HouseholdCreateIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh = Household(
        name=data.name.strip(),
        description=data.description,
        owner_id=user.id,
        currency=data.currency.upper(),
        default_split_type=data.default_split_type,
    )
    db.add(hh)
    db.flush()

    db.add(HouseholdMember(household_id=hh.id, user_id=user.id, role="owner"))
    db.add(ShoppingList(household_id=hh.id, name="Shared Shopping List", created_by=user.id))
    log_audit(db, "household.created", actor_id=user.id, target_type="household", target_id=hh.id)
    db.commit()
    db.refresh(hh)

    active = _active_members(db, hh.id)
    return {
        "id": hh.id,
        "name": hh.name,
        "description": hh.description,
        "currency": hh.currency,
        "default_split_type": hh.default_split_type,
        "owner_id": hh.owner_id,
        "my_role": "owner",
        "is_archived": hh.is_archived,
        "members": [_serialize_member(x, db) for x in active],
    }


@router.get("/{household_id}")
def get_household_overview(
    household_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, member = require_household_member(db, household_id, user.id)
    active = _active_members(db, hh.id)
    expenses = db.scalars(
        select(Expense).where(Expense.household_id == hh.id).order_by(desc(Expense.expense_date))
    ).all()
    settlements = db.scalars(
        select(Settlement).where(Settlement.household_id == hh.id).order_by(desc(Settlement.settled_at))
    ).all()
    chores = db.scalars(
        select(Chore).where(Chore.household_id == hh.id).order_by(Chore.due_date.asc().nullslast())
    ).all()
    bills = db.scalars(
        select(Bill).where(Bill.household_id == hh.id).order_by(Bill.due_date.asc())
    ).all()
    announcements = db.scalars(
        select(Announcement)
        .where(Announcement.household_id == hh.id)
        .order_by(Announcement.is_pinned.desc(), desc(Announcement.created_at))
        .limit(10)
    ).all()

    balances = calculate_household_balances([m.user_id for m in active], expenses, settlements)

    # Shared activity timeline
    timeline = []
    for e in expenses[:6]:
        timeline.append({"type": "expense", "title": f"{e.label} ({e.currency} {e.amount})", "timestamp": e.created_at})
    for s in settlements[:4]:
        timeline.append({"type": "settlement", "title": f"Settlement recorded ({s.currency} {s.amount})", "timestamp": s.created_at})
    for c in chores[:6]:
        if c.status == "completed" and c.completed_at:
            timeline.append({"type": "chore", "title": f"Completed chore: {c.title}", "timestamp": c.completed_at})
    for a in announcements[:4]:
        timeline.append({"type": "announcement", "title": a.title, "timestamp": a.created_at})
    timeline.sort(key=lambda x: x["timestamp"], reverse=True)

    return {
        "id": hh.id,
        "name": hh.name,
        "description": hh.description,
        "photo_url": hh.photo_url,
        "currency": hh.currency,
        "default_split_type": hh.default_split_type,
        "owner_id": hh.owner_id,
        "my_role": member.role,
        "is_archived": hh.is_archived,
        "members": [_serialize_member(x, db) for x in active],
        "balances": balances,
        "recent_expenses": [
            {
                "id": e.id,
                "label": e.label,
                "amount": str(e.amount),
                "currency": e.currency,
                "category": e.category,
                "paid_by": e.paid_by,
                "expense_date": e.expense_date.isoformat() if e.expense_date else None,
                "is_reversed": e.is_reversed,
            }
            for e in expenses[:5]
        ],
        "upcoming_bills": [
            {
                "id": b.id,
                "title": b.title,
                "amount": str(b.amount),
                "due_date": b.due_date.isoformat(),
                "status": b.status,
                "responsible_user_id": b.responsible_user_id,
            }
            for b in bills
            if b.status != "paid"
        ][:5],
        "pending_chores": [
            {
                "id": c.id,
                "title": c.title,
                "assigned_to": c.assigned_to,
                "due_date": c.due_date.isoformat() if c.due_date else None,
                "priority": c.priority,
                "status": c.status,
            }
            for c in chores
            if c.status != "completed"
        ][:6],
        "announcements": [
            {
                "id": a.id,
                "title": a.title,
                "body": a.body,
                "is_pinned": a.is_pinned,
                "is_note": a.is_note,
                "author_id": a.author_id,
                "created_at": a.created_at,
            }
            for a in announcements
        ],
        "activity_timeline": timeline[:12],
    }


@router.patch("/{household_id}")
def update_household(
    household_id: str,
    data: HouseholdUpdateIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, _ = require_household_member(db, household_id, user.id, roles=("owner", "admin"))
    for key, value in data.model_dump(exclude_unset=True).items():
        if key == "currency" and value:
            value = value.upper()
        setattr(hh, key, value)
    db.commit()
    db.refresh(hh)
    return {
        "id": hh.id,
        "name": hh.name,
        "description": hh.description,
        "currency": hh.currency,
        "default_split_type": hh.default_split_type,
    }


@router.post("/{household_id}/photo")
async def upload_household_photo(
    household_id: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, _ = require_household_member(db, household_id, user.id, roles=("owner", "admin"))
    _, url = await save_public_image(file, "households", max_dim=1200)
    hh.photo_url = url
    db.commit()
    return {"photo_url": url}


@router.post("/{household_id}/invitations", status_code=201)
def create_invitation(
    household_id: str,
    data: HouseholdInviteIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, _ = require_household_member(db, household_id, user.id, roles=("owner", "admin"))
    if hh.is_archived:
        raise HTTPException(status_code=400, detail="Cannot invite members to an archived household")

    raw_code = f"HG-{secrets.token_hex(4).upper()}"
    inv = HouseholdInvitation(
        household_id=hh.id,
        invited_by=user.id,
        invited_email=data.invited_email.lower() if data.invited_email else None,
        token_hash=hash_token(raw_code),
        invite_code=raw_code,
        role=data.role,
        expires_at=utcnow() + timedelta(hours=data.expires_in_hours),
    )
    db.add(inv)

    # Notify invited user if they already have an account
    if data.invited_email:
        target = db.scalar(select(User).where(User.email == data.invited_email.lower()))
        if target:
            create_notification(
                db,
                target.id,
                "household_invite",
                f"Invited to join {hh.name}",
                f"Use invite code {raw_code} to join the household on HomieGo.",
                link=f"/household?invite={raw_code}",
                allow_email=True,
            )

    db.commit()
    db.refresh(inv)
    return {
        "id": inv.id,
        "invite_code": inv.invite_code,
        "invited_email": inv.invited_email,
        "role": inv.role,
        "status": inv.status,
        "expires_at": inv.expires_at,
    }


@router.get("/{household_id}/invitations")
def list_invitations(
    household_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_household_member(db, household_id, user.id, roles=("owner", "admin"))
    rows = db.scalars(
        select(HouseholdInvitation)
        .where(HouseholdInvitation.household_id == household_id)
        .order_by(desc(HouseholdInvitation.created_at))
    ).all()
    now = utcnow()
    return [
        {
            "id": i.id,
            "invite_code": i.invite_code,
            "invited_email": i.invited_email,
            "role": i.role,
            "status": "expired" if i.status == "pending" and i.expires_at < now else i.status,
            "expires_at": i.expires_at,
            "created_at": i.created_at,
        }
        for i in rows
    ]


@router.delete("/{household_id}/invitations/{invitation_id}")
def revoke_invitation(
    household_id: str,
    invitation_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_household_member(db, household_id, user.id, roles=("owner", "admin"))
    inv = db.get(HouseholdInvitation, invitation_id)
    if not inv or inv.household_id != household_id:
        raise HTTPException(status_code=404, detail="Invitation not found")
    inv.status = "revoked"
    db.commit()
    return {"id": inv.id, "status": inv.status}


@router.post("/join")
def join_household(
    data: HouseholdJoinIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    code = data.invite_code.strip().upper()
    inv = db.scalar(select(HouseholdInvitation).where(HouseholdInvitation.invite_code == code))
    if not inv or inv.status != "pending":
        raise HTTPException(status_code=400, detail="Invalid or already used invitation code")
    if inv.expires_at < utcnow():
        inv.status = "expired"
        db.commit()
        raise HTTPException(status_code=400, detail="Invitation has expired")
    if inv.invited_email and inv.invited_email.lower() != user.email.lower():
        raise HTTPException(status_code=403, detail="This invitation is addressed to a different email")

    hh = db.get(Household, inv.household_id)
    if not hh or hh.is_archived:
        raise HTTPException(status_code=400, detail="Household is unavailable")

    existing = db.scalar(
        select(HouseholdMember).where(
            HouseholdMember.household_id == hh.id,
            HouseholdMember.user_id == user.id,
        )
    )
    if existing and existing.left_at is None:
        raise HTTPException(status_code=409, detail="You are already a member of this household")

    if existing:
        existing.left_at = None
        existing.role = inv.role
        existing.joined_at = utcnow()
    else:
        db.add(HouseholdMember(household_id=hh.id, user_id=user.id, role=inv.role))

    inv.status = "accepted"
    inv.accepted_by = user.id
    inv.accepted_at = utcnow()

    joiner_name = user.profile.first_name if user.profile else "A new member"
    for m in _active_members(db, hh.id):
        if m.user_id != user.id:
            create_notification(
                db,
                m.user_id,
                "household_member",
                f"{joiner_name} joined {hh.name}",
                f"{joiner_name} accepted the household invitation.",
                link="/household",
            )
    db.commit()
    return {"household_id": hh.id, "household_name": hh.name, "role": inv.role}


@router.patch("/{household_id}/members/{member_user_id}")
def update_member_role(
    household_id: str,
    member_user_id: str,
    data: MemberRoleUpdateIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, _ = require_household_member(db, household_id, user.id, roles=("owner",))
    if member_user_id == hh.owner_id:
        raise HTTPException(status_code=400, detail="Transfer ownership before changing owner role")
    target = db.scalar(
        select(HouseholdMember).where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.user_id == member_user_id,
            HouseholdMember.left_at.is_(None),
        )
    )
    if not target:
        raise HTTPException(status_code=404, detail="Member not found")
    target.role = data.role
    db.commit()
    return {"user_id": member_user_id, "role": target.role}


@router.delete("/{household_id}/members/{member_user_id}")
def remove_member(
    household_id: str,
    member_user_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, _ = require_household_member(db, household_id, user.id, roles=("owner", "admin"))
    if member_user_id == hh.owner_id:
        raise HTTPException(status_code=400, detail="Cannot remove the household owner")
    target = db.scalar(
        select(HouseholdMember).where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.user_id == member_user_id,
            HouseholdMember.left_at.is_(None),
        )
    )
    if not target:
        raise HTTPException(status_code=404, detail="Member not found")
    target.left_at = utcnow()
    create_notification(
        db,
        member_user_id,
        "household_member",
        f"Removed from {hh.name}",
        f"You were removed from the household {hh.name}.",
        link="/household",
    )
    db.commit()
    return {"message": "Member removed"}


@router.post("/{household_id}/leave")
def leave_household(
    household_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, member = require_household_member(db, household_id, user.id)
    active = _active_members(db, household_id)
    if member.role == "owner" and len(active) > 1:
        raise HTTPException(
            status_code=400,
            detail="Transfer household ownership to another member before leaving.",
        )
    member.left_at = utcnow()
    if len(active) <= 1:
        hh.is_archived = True
        hh.archived_at = utcnow()
    db.commit()
    return {"message": "You have left the household"}


@router.post("/{household_id}/transfer-ownership")
def transfer_ownership(
    household_id: str,
    data: TransferOwnershipIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, current_owner = require_household_member(db, household_id, user.id, roles=("owner",))
    if data.new_owner_id == user.id:
        raise HTTPException(status_code=400, detail="You are already the owner")
    new_owner = db.scalar(
        select(HouseholdMember).where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.user_id == data.new_owner_id,
            HouseholdMember.left_at.is_(None),
        )
    )
    if not new_owner:
        raise HTTPException(status_code=404, detail="Target member is not active in this household")

    current_owner.role = "admin"
    new_owner.role = "owner"
    hh.owner_id = data.new_owner_id
    create_notification(
        db,
        data.new_owner_id,
        "household_member",
        f"You are now the owner of {hh.name}",
        "Household ownership has been transferred to you.",
        link="/household",
    )
    log_audit(
        db,
        "household.ownership_transferred",
        actor_id=user.id,
        target_type="household",
        target_id=hh.id,
        metadata={"new_owner_id": data.new_owner_id},
    )
    db.commit()
    return {"household_id": hh.id, "owner_id": hh.owner_id}


@router.post("/{household_id}/archive")
def archive_household(
    household_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hh, _ = require_household_member(db, household_id, user.id, roles=("owner",))
    hh.is_archived = True
    hh.archived_at = utcnow()
    log_audit(db, "household.archived", actor_id=user.id, target_type="household", target_id=hh.id)
    db.commit()
    return {"id": hh.id, "is_archived": True}
