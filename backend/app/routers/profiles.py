from datetime import date, timedelta
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import desc, or_, select
from sqlalchemy.orm import Session

from ..compatibility import calculate_profile_completeness, score_preferences
from ..core.security import get_current_user
from ..core.storage import save_public_image
from ..database import get_db, utcnow
from ..models import (
    AuditLog,
    Bill,
    Chore,
    Connection,
    ConversationParticipant,
    Expense,
    Household,
    HouseholdMember,
    Message,
    Notification,
    Profile,
    Property,
    SavedProfile,
    SavedProperty,
    Settlement,
    User,
    UserSettings,
)
from ..schemas import ProfileIn, ProfileOut, ProfilePatchIn, UserSettingsIn, UserSettingsOut
from ..services.blocks import get_blocked_user_ids, is_blocked_between
from ..services.expenses import calculate_household_balances

router = APIRouter(tags=["Profiles & Account"])


def _ensure_settings(db: Session, user: User) -> UserSettings:
    if user.settings:
        return user.settings
    settings = UserSettings(user_id=user.id)
    db.add(settings)
    db.commit()
    db.refresh(settings)
    return settings


def _serialize_public_profile(
    profile: Profile,
    viewer: User,
    target_user: User,
    target_settings: UserSettings | None,
    relationship_status: str = "not_connected",
    connection_id: str | None = None,
    is_saved: bool = False,
    compatibility: dict | None = None,
) -> dict:
    show_age = target_settings.show_age if target_settings else True
    show_last_active = target_settings.show_last_active if target_settings else True
    show_online = target_settings.show_online_status if target_settings else True
    is_online = False
    if show_online and target_user.last_active_at:
        is_online = (utcnow() - target_user.last_active_at) <= timedelta(minutes=10)

    completeness = calculate_profile_completeness(profile)
    # Never expose private email, phone, or exact residential address
    return {
        "id": profile.id,
        "user_id": profile.user_id,
        "first_name": profile.first_name,
        "last_name": profile.last_name if relationship_status == "connected" else None,
        "avatar_url": profile.avatar_url,
        "age": profile.age if show_age else None,
        "occupation": profile.occupation,
        "employment_status": profile.employment_status,
        "city": profile.city,
        "neighbourhood": profile.neighbourhood,
        "preferred_neighbourhoods": profile.preferred_neighbourhoods or [],
        "budget_min": str(profile.budget_min) if profile.budget_min is not None else None,
        "budget": str(profile.budget) if profile.budget is not None else None,
        "move_in_date": profile.move_in_date.isoformat() if profile.move_in_date else None,
        "accommodation_type": profile.accommodation_type,
        "looking_for": profile.looking_for,
        "furnishing_preference": profile.furnishing_preference,
        "length_of_stay": profile.length_of_stay,
        "preferred_household_size": profile.preferred_household_size,
        "bio": profile.bio,
        "preferences": profile.preferences or {},
        "is_demo": profile.is_demo,
        "is_online": is_online if show_online else None,
        "last_active_at": (
            target_user.last_active_at.isoformat()
            if show_last_active and target_user.last_active_at
            else None
        ),
        "member_since": target_user.created_at.isoformat() if target_user.created_at else None,
        "profile_completeness": completeness["percentage"],
        "relationship_status": relationship_status,
        "connection_id": connection_id,
        "is_saved": is_saved,
        "compatibility": compatibility,
    }


def _get_relationship_state(db: Session, viewer_id: str, target_id: str) -> tuple[str, str | None]:
    if is_blocked_between(db, viewer_id, target_id):
        return "blocked", None
    conn = db.scalar(
        select(Connection)
        .where(
            or_(
                (Connection.sender_id == viewer_id) & (Connection.recipient_id == target_id),
                (Connection.sender_id == target_id) & (Connection.recipient_id == viewer_id),
            )
        )
        .order_by(Connection.updated_at.desc())
    )
    if not conn or conn.status in ("cancelled", "removed"):
        return "not_connected", None
    if conn.status == "accepted":
        return "connected", conn.id
    if conn.status == "declined":
        return "declined", conn.id
    if conn.status == "pending":
        if conn.sender_id == viewer_id:
            return "request_sent", conn.id
        return "request_received", conn.id
    return "not_connected", None


@router.get("/profiles/me", response_model=ProfileOut)
def get_my_profile(user: User = Depends(get_current_user)):
    if not user.profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return ProfileOut.model_validate(user.profile)


@router.get("/profiles/me/completeness")
def get_my_profile_completeness(user: User = Depends(get_current_user)):
    if not user.profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return calculate_profile_completeness(user.profile)


@router.put("/profiles/me", response_model=ProfileOut)
def update_my_profile(
    data: ProfileIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not user.profile:
        raise HTTPException(status_code=404, detail="Profile not found")

    if data.date_of_birth:
        today = date.today()
        calc_age = (
            today.year
            - data.date_of_birth.year
            - ((today.month, today.day) < (data.date_of_birth.month, data.date_of_birth.day))
        )
        if calc_age < 18:
            raise HTTPException(
                status_code=400,
                detail="You must be at least 18 years old to participate on HomieGo.",
            )

    payload = data.model_dump(exclude_unset=True)
    for key, value in payload.items():
        if value is not None or key in (
            "last_name",
            "occupation",
            "employment_status",
            "neighbourhood",
            "budget_min",
            "budget",
            "move_in_date",
            "accommodation_type",
            "furnishing_preference",
            "length_of_stay",
            "preferred_household_size",
            "bio",
        ):
            setattr(user.profile, key, value)

    db.commit()
    db.refresh(user.profile)
    return ProfileOut.model_validate(user.profile)


@router.patch("/profiles/me", response_model=ProfileOut)
def patch_my_profile(
    data: ProfilePatchIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not user.profile:
        raise HTTPException(status_code=404, detail="Profile not found")

    if data.date_of_birth:
        today = date.today()
        calc_age = (
            today.year
            - data.date_of_birth.year
            - ((today.month, today.day) < (data.date_of_birth.month, data.date_of_birth.day))
        )
        if calc_age < 18:
            raise HTTPException(
                status_code=400,
                detail="You must be at least 18 years old to participate on HomieGo.",
            )

    payload = data.model_dump(exclude_unset=True)
    if "preferences" in payload and payload["preferences"] is not None:
        merged = dict(user.profile.preferences or {})
        merged.update(payload.pop("preferences"))
        user.profile.preferences = merged

    for key, value in payload.items():
        setattr(user.profile, key, value)

    db.commit()
    db.refresh(user.profile)
    return ProfileOut.model_validate(user.profile)


@router.post("/profiles/me/avatar")
async def upload_avatar(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not user.profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    _, url = await save_public_image(file, "avatars", max_dim=512)
    user.profile.avatar_url = url
    db.commit()
    return {"avatar_url": url}


@router.get("/profiles/{target_user_id}")
def get_public_profile(
    target_user_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if target_user_id == user.id:
        settings = _ensure_settings(db, user)
        return _serialize_public_profile(
            user.profile, user, user, settings, relationship_status="self"
        )

    if is_blocked_between(db, user.id, target_user_id):
        raise HTTPException(status_code=404, detail="Profile not available")

    target = db.get(User, target_user_id)
    if not target or not target.profile or not target.is_active or target.is_suspended or target.deleted_at:
        raise HTTPException(status_code=404, detail="Profile not found")

    rel_status, conn_id = _get_relationship_state(db, user.id, target_user_id)
    target_settings = db.scalar(select(UserSettings).where(UserSettings.user_id == target_user_id))

    if target_settings:
        if target_settings.profile_visibility == "hidden":
            raise HTTPException(status_code=403, detail="This profile is private")
        if target_settings.profile_visibility == "connections" and rel_status != "connected":
            raise HTTPException(status_code=403, detail="This profile is visible to connections only")

    saved = db.scalar(
        select(SavedProfile).where(
            SavedProfile.user_id == user.id, SavedProfile.target_user_id == target_user_id
        )
    )
    compat = score_preferences(
        user.profile.preferences if user.profile else {},
        target.profile.preferences or {},
    )
    return _serialize_public_profile(
        target.profile,
        user,
        target,
        target_settings,
        relationship_status=rel_status,
        connection_id=conn_id,
        is_saved=saved is not None,
        compatibility=compat,
    )


@router.get("/settings", response_model=UserSettingsOut)
def get_settings(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return UserSettingsOut.model_validate(_ensure_settings(db, user))


@router.put("/settings", response_model=UserSettingsOut)
def update_settings(
    data: UserSettingsIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = _ensure_settings(db, user)
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(settings, key, value)
    db.commit()
    db.refresh(settings)
    return UserSettingsOut.model_validate(settings)


@router.get("/account/security-activity")
def get_security_activity(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    logs = db.scalars(
        select(AuditLog)
        .where(AuditLog.actor_id == user.id, AuditLog.action.like("auth.%"))
        .order_by(desc(AuditLog.created_at))
        .limit(25)
    ).all()
    return [
        {
            "id": row.id,
            "action": row.action,
            "ip_address": row.ip_address,
            "created_at": row.created_at,
        }
        for row in logs
    ]


@router.get("/account/activity")
def get_user_activity(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """User-facing activity history (connections, properties, households, expenses) — never internal security audit logs."""
    items = []
    conns = db.scalars(
        select(Connection)
        .where(or_(Connection.sender_id == user.id, Connection.recipient_id == user.id))
        .order_by(desc(Connection.updated_at))
        .limit(10)
    ).all()
    for c in conns:
        items.append(
            {
                "type": "connection",
                "title": f"Connection {c.status}",
                "timestamp": c.updated_at,
                "link": "/connections",
            }
        )

    props = db.scalars(
        select(Property).where(Property.owner_id == user.id).order_by(desc(Property.updated_at)).limit(10)
    ).all()
    for p in props:
        items.append(
            {
                "type": "property",
                "title": f"Listed {p.title} ({p.status})",
                "timestamp": p.updated_at,
                "link": f"/properties/{p.id}",
            }
        )

    memberships = db.scalars(
        select(HouseholdMember).where(
            HouseholdMember.user_id == user.id, HouseholdMember.left_at.is_(None)
        )
    ).all()
    hh_ids = [m.household_id for m in memberships]
    if hh_ids:
        exps = db.scalars(
            select(Expense)
            .where(Expense.household_id.in_(hh_ids), Expense.paid_by == user.id)
            .order_by(desc(Expense.created_at))
            .limit(10)
        ).all()
        for e in exps:
            items.append(
                {
                    "type": "expense",
                    "title": f"Paid {e.currency} {e.amount} for {e.label}",
                    "timestamp": e.created_at,
                    "link": "/expenses",
                }
            )

    items.sort(key=lambda x: x["timestamp"], reverse=True)
    return items[:25]


@router.get("/account/export")
def export_personal_data(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Export only the authenticated user's own personal data — never exposing other users' private details."""
    settings = _ensure_settings(db, user)
    saved_props = db.scalars(select(SavedProperty).where(SavedProperty.user_id == user.id)).all()
    saved_profs = db.scalars(select(SavedProfile).where(SavedProfile.user_id == user.id)).all()
    own_props = db.scalars(select(Property).where(Property.owner_id == user.id)).all()
    own_messages = db.scalars(select(Message).where(Message.sender_id == user.id)).all()
    return {
        "exported_at": utcnow().isoformat(),
        "account": {
            "id": user.id,
            "email": user.email,
            "role": user.role,
            "email_verified": user.email_verified,
            "created_at": user.created_at.isoformat() if user.created_at else None,
        },
        "profile": ProfileOut.model_validate(user.profile).model_dump(mode="json") if user.profile else None,
        "settings": UserSettingsOut.model_validate(settings).model_dump(mode="json"),
        "my_properties": [
            {"id": p.id, "title": p.title, "neighbourhood": p.neighbourhood, "rent": str(p.rent), "status": p.status}
            for p in own_props
        ],
        "saved_property_ids": [sp.property_id for sp in saved_props],
        "saved_profile_user_ids": [sp.target_user_id for sp in saved_profs],
        "sent_messages_count": len(own_messages),
    }


@router.get("/dashboard")
def get_dashboard(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Personalized dashboard built strictly from real database records."""
    completeness = calculate_profile_completeness(user.profile) if user.profile else {"percentage": 0, "missing_fields": []}
    blocked_ids = get_blocked_user_ids(db, user.id)

    # Top recommended roommates
    candidate_users = db.scalars(
        select(User).where(
            User.id != user.id,
            User.is_active.is_(True),
            User.is_suspended.is_(False),
            User.deleted_at.is_(None),
        )
    ).all()
    recommended_roommates = []
    for cand in candidate_users:
        if cand.id in blocked_ids or not cand.profile:
            continue
        c_settings = db.scalar(select(UserSettings).where(UserSettings.user_id == cand.id))
        if c_settings and (not c_settings.discovery_visible or c_settings.profile_visibility == "hidden"):
            continue
        compat = score_preferences(
            user.profile.preferences if user.profile else {},
            cand.profile.preferences or {},
        )
        recommended_roommates.append(
            {
                "user_id": cand.id,
                "first_name": cand.profile.first_name,
                "avatar_url": cand.profile.avatar_url,
                "age": cand.profile.age if (not c_settings or c_settings.show_age) else None,
                "occupation": cand.profile.occupation,
                "city": cand.profile.city,
                "neighbourhood": cand.profile.neighbourhood,
                "budget": str(cand.profile.budget) if cand.profile.budget is not None else None,
                "compatibility": compat,
                "is_demo": cand.profile.is_demo,
            }
        )
    recommended_roommates.sort(
        key=lambda r: (
            r["compatibility"]["display_score"] if r["compatibility"]["display_score"] is not None else -1,
            r["compatibility"]["completeness"],
        ),
        reverse=True,
    )

    # Recommended properties (prefer user's neighbourhood or budget)
    prop_query = select(Property).where(Property.status == "published")
    if user.profile and user.profile.city:
        prop_query = prop_query.where(Property.city == user.profile.city)
    props = db.scalars(prop_query.order_by(desc(Property.created_at)).limit(6)).all()
    recommended_properties = [
        {
            "id": p.id,
            "title": p.title,
            "property_type": p.property_type,
            "city": p.city,
            "neighbourhood": p.neighbourhood,
            "rent": str(p.rent),
            "currency": p.currency,
            "bedrooms": p.bedrooms,
            "furnishing": p.furnishing,
            "image_url": p.images[0].url if p.images else None,
            "is_demo": p.is_demo,
        }
        for p in props
    ]

    # Pending incoming connections
    pending_incoming = db.scalars(
        select(Connection)
        .where(Connection.recipient_id == user.id, Connection.status == "pending")
        .order_by(desc(Connection.created_at))
    ).all()
    pending_requests = []
    for c in pending_incoming:
        sender = db.get(User, c.sender_id)
        pending_requests.append(
            {
                "id": c.id,
                "sender_id": c.sender_id,
                "sender_name": sender.profile.first_name if sender and sender.profile else "Member",
                "message": c.message,
                "created_at": c.created_at,
            }
        )

    # Unread messages count
    parts = db.scalars(
        select(ConversationParticipant).where(ConversationParticipant.user_id == user.id)
    ).all()
    unread_messages = 0
    for part in parts:
        q = select(Message).where(
            Message.conversation_id == part.conversation_id,
            Message.sender_id != user.id,
        )
        if part.last_read_at:
            q = q.where(Message.created_at > part.last_read_at)
        unread_messages += len(db.scalars(q).all())

    # Household summary & outstanding balance
    memberships = db.scalars(
        select(HouseholdMember).where(
            HouseholdMember.user_id == user.id, HouseholdMember.left_at.is_(None)
        )
    ).all()
    household_summary = None
    outstanding_balance = {"net_balance": "0.00", "amount_owed": "0.00", "amount_receivable": "0.00", "currency": "INR"}
    if memberships:
        hh = db.get(Household, memberships[0].household_id)
        if hh and not hh.is_archived:
            hh_members = db.scalars(
                select(HouseholdMember).where(
                    HouseholdMember.household_id == hh.id, HouseholdMember.left_at.is_(None)
                )
            ).all()
            hh_exps = db.scalars(select(Expense).where(Expense.household_id == hh.id)).all()
            hh_setts = db.scalars(select(Settlement).where(Settlement.household_id == hh.id)).all()
            balances = calculate_household_balances([m.user_id for m in hh_members], hh_exps, hh_setts)
            my_bal = next((m for m in balances["members"] if m["user_id"] == user.id), None)
            if my_bal:
                outstanding_balance = {
                    "net_balance": my_bal["net_balance"],
                    "amount_owed": my_bal["amount_owed"],
                    "amount_receivable": my_bal["amount_receivable"],
                    "currency": hh.currency,
                }
            open_chores = len(
                db.scalars(
                    select(Chore).where(Chore.household_id == hh.id, Chore.status != "completed")
                ).all()
            )
            upcoming_bills = len(
                db.scalars(
                    select(Bill).where(Bill.household_id == hh.id, Bill.status != "paid")
                ).all()
            )
            household_summary = {
                "id": hh.id,
                "name": hh.name,
                "currency": hh.currency,
                "member_count": len(hh_members),
                "total_expenses": balances["total_expenses"],
                "open_chores": open_chores,
                "upcoming_bills": upcoming_bills,
            }

    # Unread notifications
    unread_notifs = db.scalars(
        select(Notification)
        .where(Notification.user_id == user.id, Notification.is_read.is_(False))
        .order_by(desc(Notification.created_at))
        .limit(5)
    ).all()

    return {
        "greeting_name": user.profile.first_name if user.profile else "there",
        "email_verified": user.email_verified,
        "onboarding_completed": user.profile.onboarding_completed if user.profile else False,
        "profile_completeness": completeness,
        "move_in_date": user.profile.move_in_date.isoformat() if user.profile and user.profile.move_in_date else None,
        "preferred_city": user.profile.city if user.profile else "Bengaluru",
        "preferred_neighbourhood": user.profile.neighbourhood if user.profile else None,
        "recommended_roommates": recommended_roommates[:4],
        "recommended_properties": recommended_properties[:4],
        "pending_connections": pending_requests,
        "unread_messages_count": unread_messages,
        "unread_notifications_count": len(unread_notifs),
        "recent_notifications": [
            {
                "id": n.id,
                "type": n.type,
                "title": n.title,
                "body": n.body,
                "link": n.link,
                "created_at": n.created_at,
            }
            for n in unread_notifs
        ],
        "household_summary": household_summary,
        "outstanding_balance": outstanding_balance,
    }
