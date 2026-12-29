from datetime import date, timedelta
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..compatibility import calculate_profile_completeness, score_preferences
from ..core.security import get_current_user
from ..database import get_db, utcnow
from ..models import Connection, Profile, SavedProfile, User, UserSettings
from ..services.blocks import get_blocked_user_ids, is_blocked_between

router = APIRouter(tags=["Discovery & Compatibility"])


@router.get("/discover")
def discover_roommates(
    q: str | None = None,
    city: str | None = None,
    neighbourhood: str | None = None,
    min_budget: Decimal | None = None,
    max_budget: Decimal | None = None,
    move_in_before: date | None = None,
    accommodation_type: str | None = None,
    food: str | None = None,
    smoking: str | None = None,
    pets: str | None = None,
    cleanliness: str | None = None,
    sleeping: str | None = None,
    work: str | None = None,
    min_compatibility: int | None = Query(default=None, ge=0, le=100),
    sort: str = Query(
        default="compatibility",
        pattern="^(compatibility|recent_active|newest|budget_low|budget_high|completeness)$",
    ),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    blocked_ids = get_blocked_user_ids(db, user.id)
    saved_ids = set(
        db.scalars(select(SavedProfile.target_user_id).where(SavedProfile.user_id == user.id)).all()
    )

    # Fetch active connection states for current user
    conns = db.scalars(
        select(Connection).where(
            (Connection.sender_id == user.id) | (Connection.recipient_id == user.id)
        )
    ).all()
    rel_map: dict[str, tuple[str, str]] = {}
    for c in conns:
        if c.status in ("cancelled", "removed"):
            continue
        other = c.recipient_id if c.sender_id == user.id else c.sender_id
        if c.status == "accepted":
            rel_map[other] = ("connected", c.id)
        elif c.status == "declined":
            rel_map[other] = ("declined", c.id)
        elif c.status == "pending":
            rel_map[other] = ("request_sent" if c.sender_id == user.id else "request_received", c.id)

    stmt = (
        select(Profile, User, UserSettings)
        .join(User, User.id == Profile.user_id)
        .outerjoin(UserSettings, UserSettings.user_id == User.id)
        .where(
            Profile.user_id != user.id,
            User.is_active.is_(True),
            User.is_suspended.is_(False),
            User.deleted_at.is_(None),
        )
    )
    if city:
        stmt = stmt.where(Profile.city.ilike(f"%{city.strip()}%"))
    if neighbourhood:
        stmt = stmt.where(Profile.neighbourhood.ilike(f"%{neighbourhood.strip()}%"))
    if min_budget is not None:
        stmt = stmt.where(Profile.budget >= min_budget)
    if max_budget is not None:
        stmt = stmt.where(Profile.budget <= max_budget)
    if move_in_before is not None:
        stmt = stmt.where(Profile.move_in_date <= move_in_before)
    if accommodation_type:
        stmt = stmt.where(Profile.accommodation_type == accommodation_type)

    rows = db.execute(stmt).all()
    my_prefs = user.profile.preferences if user.profile else {}
    now = utcnow()
    results = []

    for profile, target_user, settings in rows:
        if target_user.id in blocked_ids:
            continue
        if settings and (not settings.discovery_visible or settings.profile_visibility == "hidden"):
            continue

        prefs = profile.preferences or {}
        if q:
            needle = q.strip().lower()
            haystack = " ".join(
                filter(
                    None,
                    [
                        profile.first_name,
                        profile.occupation,
                        profile.neighbourhood,
                        profile.city,
                        profile.bio,
                    ],
                )
            ).lower()
            if needle not in haystack:
                continue

        if food and str(prefs.get("food", "")).lower() != food.lower():
            continue
        if smoking and str(prefs.get("smoking", "")).lower() != smoking.lower():
            continue
        if pets and str(prefs.get("pets", "")).lower() != pets.lower():
            continue
        if cleanliness and str(prefs.get("cleanliness", "")).lower() != cleanliness.lower():
            continue
        if sleeping and str(prefs.get("sleeping", "")).lower() != sleeping.lower():
            continue
        if work and str(prefs.get("work", "")).lower() != work.lower():
            continue

        compat = score_preferences(my_prefs, prefs)
        comp_score = compat["display_score"] if compat["display_score"] is not None else -1
        if min_compatibility is not None and comp_score < min_compatibility:
            continue

        completeness = calculate_profile_completeness(profile)["percentage"]
        show_age = settings.show_age if settings else True
        show_last_active = settings.show_last_active if settings else True
        show_online = settings.show_online_status if settings else True
        rel_status, conn_id = rel_map.get(target_user.id, ("not_connected", None))

        results.append(
            {
                "id": profile.id,
                "user_id": target_user.id,
                "first_name": profile.first_name,
                "avatar_url": profile.avatar_url,
                "age": profile.age if show_age else None,
                "occupation": profile.occupation,
                "city": profile.city,
                "neighbourhood": profile.neighbourhood,
                "preferred_neighbourhoods": profile.preferred_neighbourhoods or [],
                "budget_min": str(profile.budget_min) if profile.budget_min is not None else None,
                "budget": str(profile.budget) if profile.budget is not None else None,
                "move_in_date": profile.move_in_date.isoformat() if profile.move_in_date else None,
                "accommodation_type": profile.accommodation_type,
                "looking_for": profile.looking_for,
                "bio": profile.bio,
                "preferences": prefs,
                "is_demo": profile.is_demo,
                "profile_completeness": completeness,
                "compatibility": compat,
                "is_saved": target_user.id in saved_ids,
                "relationship_status": rel_status,
                "connection_id": conn_id,
                "is_online": (
                    (now - target_user.last_active_at) <= timedelta(minutes=10)
                    if show_online and target_user.last_active_at
                    else None
                ),
                "last_active_at": (
                    target_user.last_active_at.isoformat()
                    if show_last_active and target_user.last_active_at
                    else None
                ),
                "_sort_active": target_user.last_active_at.timestamp() if show_last_active and target_user.last_active_at else 0,
                "_sort_joined": target_user.created_at.timestamp() if target_user.created_at else 0,
                "_sort_budget": float(profile.budget) if profile.budget is not None else 9999999,
            }
        )

    if sort == "compatibility":
        results.sort(
            key=lambda x: (
                x["compatibility"]["display_score"] if x["compatibility"]["display_score"] is not None else -1,
                x["compatibility"]["completeness"],
            ),
            reverse=True,
        )
    elif sort == "recent_active":
        results.sort(key=lambda x: x["_sort_active"], reverse=True)
    elif sort == "newest":
        results.sort(key=lambda x: x["_sort_joined"], reverse=True)
    elif sort == "budget_low":
        results.sort(key=lambda x: x["_sort_budget"])
    elif sort == "budget_high":
        results.sort(key=lambda x: x["_sort_budget"], reverse=True)
    elif sort == "completeness":
        results.sort(key=lambda x: x["profile_completeness"], reverse=True)

    total = len(results)
    start = (page - 1) * page_size
    page_items = results[start : start + page_size]
    for item in page_items:
        item.pop("_sort_active", None)
        item.pop("_sort_joined", None)
        item.pop("_sort_budget", None)

    return {
        "items": page_items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


@router.get("/compatibility/{other_user_id}")
def get_compatibility(
    other_user_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if is_blocked_between(db, user.id, other_user_id):
        raise HTTPException(status_code=404, detail="Profile not found")
    other = db.get(User, other_user_id)
    if not other or not other.profile or not other.is_active or other.deleted_at:
        raise HTTPException(status_code=404, detail="Profile not found")
    return score_preferences(
        user.profile.preferences if user.profile else {},
        other.profile.preferences or {},
    )


@router.get("/saved/profiles")
def list_saved_profiles(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    blocked_ids = get_blocked_user_ids(db, user.id)
    saved = db.scalars(
        select(SavedProfile)
        .where(SavedProfile.user_id == user.id)
        .order_by(SavedProfile.created_at.desc())
    ).all()
    my_prefs = user.profile.preferences if user.profile else {}
    items = []
    for sp in saved:
        if sp.target_user_id in blocked_ids:
            continue
        target = db.get(User, sp.target_user_id)
        if not target or not target.profile or not target.is_active or target.deleted_at:
            continue
        t_settings = db.scalar(select(UserSettings).where(UserSettings.user_id == target.id))
        items.append(
            {
                "saved_at": sp.created_at,
                "user_id": target.id,
                "first_name": target.profile.first_name,
                "avatar_url": target.profile.avatar_url,
                "age": target.profile.age if (not t_settings or t_settings.show_age) else None,
                "occupation": target.profile.occupation,
                "city": target.profile.city,
                "neighbourhood": target.profile.neighbourhood,
                "budget": str(target.profile.budget) if target.profile.budget is not None else None,
                "compatibility": score_preferences(my_prefs, target.profile.preferences or {}),
            }
        )
    return items


@router.post("/saved/profiles/{target_user_id}", status_code=201)
def save_profile(
    target_user_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if target_user_id == user.id:
        raise HTTPException(status_code=400, detail="Cannot save your own profile")
    if is_blocked_between(db, user.id, target_user_id):
        raise HTTPException(status_code=404, detail="Profile not found")
    target = db.get(User, target_user_id)
    if not target or not target.is_active or target.deleted_at:
        raise HTTPException(status_code=404, detail="Profile not found")
    existing = db.scalar(
        select(SavedProfile).where(
            SavedProfile.user_id == user.id, SavedProfile.target_user_id == target_user_id
        )
    )
    if existing:
        return {"saved": True, "target_user_id": target_user_id}
    db.add(SavedProfile(user_id=user.id, target_user_id=target_user_id))
    db.commit()
    return {"saved": True, "target_user_id": target_user_id}


@router.delete("/saved/profiles/{target_user_id}")
def unsave_profile(
    target_user_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.scalar(
        select(SavedProfile).where(
            SavedProfile.user_id == user.id, SavedProfile.target_user_id == target_user_id
        )
    )
    if existing:
        db.delete(existing)
        db.commit()
    return {"saved": False, "target_user_id": target_user_id}
