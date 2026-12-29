from datetime import date
from decimal import Decimal
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..core.security import get_current_user, get_optional_user
from ..core.storage import delete_stored_file, save_public_image
from ..database import get_db, utcnow
from ..models import (
    Property,
    PropertyImage,
    PropertyInquiry,
    RecentlyViewedProperty,
    SavedProperty,
    User,
)
from ..schemas import PropertyIn, PropertyInquiryIn, PropertyPatchIn
from ..services.blocks import get_blocked_user_ids, is_blocked_between
from ..services.notifications import create_notification

router = APIRouter(prefix="/properties", tags=["Properties"])


def _serialize_property(prop: Property, db: Session, saved_ids: set[str] | None = None) -> dict:
    owner = db.get(User, prop.owner_id)
    return {
        "id": prop.id,
        "owner_id": prop.owner_id,
        "owner": {
            "user_id": owner.id if owner else prop.owner_id,
            "first_name": owner.profile.first_name if owner and owner.profile else "Host",
            "avatar_url": owner.profile.avatar_url if owner and owner.profile else None,
            "occupation": owner.profile.occupation if owner and owner.profile else None,
        },
        "title": prop.title,
        "description": prop.description,
        "property_type": prop.property_type,
        "city": prop.city,
        "neighbourhood": prop.neighbourhood,
        "general_address": prop.general_address,
        "rent": str(prop.rent),
        "deposit": str(prop.deposit) if prop.deposit is not None else None,
        "maintenance": str(prop.maintenance) if prop.maintenance is not None else None,
        "currency": prop.currency,
        "bedrooms": prop.bedrooms,
        "available_rooms": prop.available_rooms,
        "occupancy": prop.occupancy,
        "furnishing": prop.furnishing,
        "availability_date": prop.availability_date.isoformat() if prop.availability_date else None,
        "amenities": prop.amenities or [],
        "house_rules": prop.house_rules or [],
        "contact_preference": prop.contact_preference,
        "status": prop.status,
        "is_demo": prop.is_demo,
        "is_saved": (prop.id in saved_ids) if saved_ids is not None else False,
        "images": [
            {"id": img.id, "url": img.url, "caption": img.caption, "sort_order": img.sort_order}
            for img in prop.images
        ],
        "created_at": prop.created_at,
        "updated_at": prop.updated_at,
    }


@router.get("")
def list_properties(
    q: str | None = None,
    city: str | None = None,
    neighbourhood: str | None = None,
    min_rent: Decimal | None = None,
    max_rent: Decimal | None = None,
    max_deposit: Decimal | None = None,
    property_type: str | None = None,
    furnishing: str | None = None,
    occupancy: str | None = None,
    available_before: date | None = None,
    amenity: str | None = None,
    sort: str = Query(default="newest", pattern="^(newest|rent_low|rent_high|availability)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    blocked_ids = get_blocked_user_ids(db, user.id) if user else set()
    saved_ids = (
        set(db.scalars(select(SavedProperty.property_id).where(SavedProperty.user_id == user.id)).all())
        if user
        else set()
    )

    stmt = select(Property).where(Property.status == "published")
    if city:
        stmt = stmt.where(Property.city.ilike(f"%{city.strip()}%"))
    if neighbourhood:
        stmt = stmt.where(Property.neighbourhood.ilike(f"%{neighbourhood.strip()}%"))
    if min_rent is not None:
        stmt = stmt.where(Property.rent >= min_rent)
    if max_rent is not None:
        stmt = stmt.where(Property.rent <= max_rent)
    if max_deposit is not None:
        stmt = stmt.where((Property.deposit.is_(None)) | (Property.deposit <= max_deposit))
    if property_type:
        stmt = stmt.where(Property.property_type == property_type)
    if furnishing:
        stmt = stmt.where(Property.furnishing == furnishing)
    if occupancy:
        stmt = stmt.where(Property.occupancy == occupancy)
    if available_before is not None:
        stmt = stmt.where(
            (Property.availability_date.is_(None)) | (Property.availability_date <= available_before)
        )

    if sort == "rent_low":
        stmt = stmt.order_by(Property.rent.asc())
    elif sort == "rent_high":
        stmt = stmt.order_by(Property.rent.desc())
    elif sort == "availability":
        stmt = stmt.order_by(Property.availability_date.asc().nullslast())
    else:
        stmt = stmt.order_by(desc(Property.created_at))

    rows = db.scalars(stmt).all()
    filtered = []
    for prop in rows:
        if prop.owner_id in blocked_ids:
            continue
        if q:
            needle = q.strip().lower()
            hay = " ".join(
                filter(None, [prop.title, prop.description, prop.neighbourhood, prop.city, prop.general_address])
            ).lower()
            if needle not in hay:
                continue
        if amenity:
            am_lower = [str(a).lower() for a in (prop.amenities or [])]
            if amenity.lower() not in am_lower:
                continue
        filtered.append(prop)

    total = len(filtered)
    start = (page - 1) * page_size
    page_rows = filtered[start : start + page_size]

    return {
        "items": [_serialize_property(p, db, saved_ids) for p in page_rows],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


@router.get("/mine")
def my_properties(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Property).where(Property.owner_id == user.id).order_by(desc(Property.updated_at))
    ).all()
    return [_serialize_property(p, db) for p in rows]


@router.get("/saved")
def saved_properties(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    saved = db.scalars(
        select(SavedProperty)
        .where(SavedProperty.user_id == user.id)
        .order_by(desc(SavedProperty.created_at))
    ).all()
    saved_ids = {s.property_id for s in saved}
    result = []
    for s in saved:
        prop = db.get(Property, s.property_id)
        if prop and prop.status != "archived":
            result.append(_serialize_property(prop, db, saved_ids))
    return result


@router.get("/recently-viewed")
def recently_viewed_properties(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    recent = db.scalars(
        select(RecentlyViewedProperty)
        .where(RecentlyViewedProperty.user_id == user.id)
        .order_by(desc(RecentlyViewedProperty.viewed_at))
        .limit(10)
    ).all()
    saved_ids = set(
        db.scalars(select(SavedProperty.property_id).where(SavedProperty.user_id == user.id)).all()
    )
    items = []
    for r in recent:
        prop = db.get(Property, r.property_id)
        if prop and prop.status == "published":
            items.append(_serialize_property(prop, db, saved_ids))
    return items


@router.post("", status_code=201)
def create_property(
    data: PropertyIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prop = Property(owner_id=user.id, **data.model_dump())
    db.add(prop)
    db.commit()
    db.refresh(prop)
    return _serialize_property(prop, db)


@router.get("/{property_id}")
def get_property_detail(
    property_id: str,
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    prop = db.get(Property, property_id)
    if not prop:
        raise HTTPException(status_code=404, detail="Property not found")

    is_owner_or_admin = bool(user and (user.id == prop.owner_id or user.role == "admin"))
    if prop.status != "published" and not is_owner_or_admin:
        raise HTTPException(status_code=404, detail="Property not found")

    if user and is_blocked_between(db, user.id, prop.owner_id):
        raise HTTPException(status_code=404, detail="Property not found")

    saved_ids = set()
    if user:
        saved_ids = set(
            db.scalars(select(SavedProperty.property_id).where(SavedProperty.user_id == user.id)).all()
        )
        # Record recently viewed
        existing_view = db.scalar(
            select(RecentlyViewedProperty).where(
                RecentlyViewedProperty.user_id == user.id,
                RecentlyViewedProperty.property_id == prop.id,
            )
        )
        if existing_view:
            existing_view.viewed_at = utcnow()
        else:
            db.add(RecentlyViewedProperty(user_id=user.id, property_id=prop.id))
        db.commit()

    # Similar published listings
    similar_rows = db.scalars(
        select(Property)
        .where(
            Property.id != prop.id,
            Property.status == "published",
            Property.city == prop.city,
        )
        .order_by((Property.neighbourhood == prop.neighbourhood).desc(), desc(Property.created_at))
        .limit(3)
    ).all()

    data = _serialize_property(prop, db, saved_ids)
    data["similar_listings"] = [_serialize_property(s, db, saved_ids) for s in similar_rows]
    return data


@router.put("/{property_id}")
@router.patch("/{property_id}")
def update_property(
    property_id: str,
    data: PropertyPatchIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prop = db.get(Property, property_id)
    if not prop:
        raise HTTPException(status_code=404, detail="Property not found")
    if prop.owner_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Only the listing owner can edit this property")

    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(prop, key, value)
    db.commit()
    db.refresh(prop)
    return _serialize_property(prop, db)


@router.delete("/{property_id}")
def delete_property(
    property_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prop = db.get(Property, property_id)
    if not prop:
        raise HTTPException(status_code=404, detail="Property not found")
    if prop.owner_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Only the listing owner can delete this property")

    for img in prop.images:
        delete_stored_file(img.storage_key)
    db.delete(prop)
    db.commit()
    return {"message": "Property deleted"}


@router.post("/{property_id}/images", status_code=201)
async def upload_property_image(
    property_id: str,
    file: UploadFile = File(...),
    caption: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prop = db.get(Property, property_id)
    if not prop:
        raise HTTPException(status_code=404, detail="Property not found")
    if prop.owner_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Not authorized to add images")
    if len(prop.images) >= 8:
        raise HTTPException(status_code=400, detail="Maximum 8 images per listing")

    key, url = await save_public_image(file, "properties", max_dim=1600)
    img = PropertyImage(
        property_id=prop.id,
        url=url,
        storage_key=key,
        caption=caption,
        sort_order=len(prop.images),
    )
    db.add(img)
    db.commit()
    db.refresh(img)
    return {"id": img.id, "url": img.url, "caption": img.caption, "sort_order": img.sort_order}


@router.delete("/{property_id}/images/{image_id}")
def delete_property_image(
    property_id: str,
    image_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prop = db.get(Property, property_id)
    if not prop or (prop.owner_id != user.id and user.role != "admin"):
        raise HTTPException(status_code=403, detail="Not authorized")
    img = db.get(PropertyImage, image_id)
    if not img or img.property_id != property_id:
        raise HTTPException(status_code=404, detail="Image not found")
    delete_stored_file(img.storage_key)
    db.delete(img)
    db.commit()
    return {"message": "Image removed"}


@router.post("/{property_id}/save", status_code=201)
def save_property(
    property_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prop = db.get(Property, property_id)
    if not prop or prop.status == "archived":
        raise HTTPException(status_code=404, detail="Property not found")
    existing = db.scalar(
        select(SavedProperty).where(
            SavedProperty.user_id == user.id, SavedProperty.property_id == property_id
        )
    )
    if not existing:
        db.add(SavedProperty(user_id=user.id, property_id=property_id))
        db.commit()
    return {"saved": True, "property_id": property_id}


@router.delete("/{property_id}/save")
def unsave_property(
    property_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.scalar(
        select(SavedProperty).where(
            SavedProperty.user_id == user.id, SavedProperty.property_id == property_id
        )
    )
    if existing:
        db.delete(existing)
        db.commit()
    return {"saved": False, "property_id": property_id}


@router.post("/{property_id}/inquire", status_code=201)
def inquire_property(
    property_id: str,
    data: PropertyInquiryIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prop = db.get(Property, property_id)
    if not prop or prop.status != "published":
        raise HTTPException(status_code=404, detail="Property not available")
    if prop.owner_id == user.id:
        raise HTTPException(status_code=400, detail="You cannot inquire on your own listing")
    if is_blocked_between(db, user.id, prop.owner_id):
        raise HTTPException(status_code=403, detail="Cannot contact this listing owner")

    inquiry = PropertyInquiry(property_id=prop.id, sender_id=user.id, message=data.message.strip())
    db.add(inquiry)
    sender_name = user.profile.first_name if user.profile else "A HomieGo member"
    create_notification(
        db,
        prop.owner_id,
        "property_inquiry",
        f"New inquiry for {prop.title}",
        f"{sender_name} sent an inquiry about your listing in {prop.neighbourhood}.",
        link=f"/properties/{prop.id}",
        metadata={"property_id": prop.id, "sender_id": user.id},
    )
    db.commit()
    db.refresh(inquiry)
    return {"id": inquiry.id, "status": inquiry.status, "created_at": inquiry.created_at}
