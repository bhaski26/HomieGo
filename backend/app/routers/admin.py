from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from ..core.rate_limit import client_ip
from ..core.security import log_audit, require_admin, revoke_all_user_sessions
from ..database import get_db, utcnow
from ..models import AuditLog, Connection, ContactMessage, Household, Property, Report, User
from ..schemas import AdminSuspendIn, PropertyPatchIn, ReportReviewIn

router = APIRouter(prefix="/admin", tags=["Administration"])


@router.get("/stats")
def platform_stats(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    now = utcnow()
    active_window = now - timedelta(days=30)

    total_users = db.scalar(select(func.count(User.id)).where(User.deleted_at.is_(None))) or 0
    active_users_30d = (
        db.scalar(
            select(func.count(User.id)).where(
                User.deleted_at.is_(None),
                User.is_active.is_(True),
                User.last_active_at >= active_window,
            )
        )
        or 0
    )
    suspended_users = db.scalar(select(func.count(User.id)).where(User.is_suspended.is_(True))) or 0
    total_properties = db.scalar(select(func.count(Property.id))) or 0
    published_properties = (
        db.scalar(select(func.count(Property.id)).where(Property.status == "published")) or 0
    )
    total_connections = (
        db.scalar(select(func.count(Connection.id)).where(Connection.status == "accepted")) or 0
    )
    total_households = (
        db.scalar(select(func.count(Household.id)).where(Household.is_archived.is_(False))) or 0
    )
    open_reports = db.scalar(select(func.count(Report.id)).where(Report.status == "open")) or 0
    total_reports = db.scalar(select(func.count(Report.id))) or 0

    recent_logs = db.scalars(select(AuditLog).order_by(desc(AuditLog.created_at)).limit(15)).all()

    return {
        "total_users": total_users,
        "active_users_30d": active_users_30d,
        "active_metric_definition": "Users active within the last 30 days",
        "suspended_users": suspended_users,
        "total_properties": total_properties,
        "published_properties": published_properties,
        "total_connections": total_connections,
        "total_households": total_households,
        "open_reports": open_reports,
        "total_reports": total_reports,
        "recent_activity": [
            {
                "id": log.id,
                "actor_id": log.actor_id,
                "action": log.action,
                "target_type": log.target_type,
                "target_id": log.target_id,
                "created_at": log.created_at,
            }
            for log in recent_logs
        ],
    }


@router.get("/users")
def list_users(
    q: str | None = None,
    status: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.scalars(select(User).order_by(desc(User.created_at))).all()
    filtered = []
    for u in rows:
        if status == "suspended" and not u.is_suspended:
            continue
        if status == "active" and (not u.is_active or u.is_suspended or u.deleted_at is not None):
            continue
        if q:
            needle = q.strip().lower()
            name = u.profile.first_name if u.profile else ""
            if needle not in u.email.lower() and needle not in name.lower():
                continue
        filtered.append(u)

    total = len(filtered)
    start = (page - 1) * page_size
    page_rows = filtered[start : start + page_size]

    return {
        "total": total,
        "page": page,
        "items": [
            {
                "id": u.id,
                "email": u.email,
                "role": u.role,
                "first_name": u.profile.first_name if u.profile else "",
                "city": u.profile.city if u.profile else None,
                "is_active": u.is_active,
                "is_suspended": u.is_suspended,
                "suspended_reason": u.suspended_reason,
                "email_verified": u.email_verified,
                "last_active_at": u.last_active_at,
                "created_at": u.created_at,
            }
            for u in page_rows
        ],
    }


@router.post("/users/{user_id}/suspend")
def suspend_user(
    user_id: str,
    data: AdminSuspendIn,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if user_id == admin.id:
        raise HTTPException(status_code=400, detail="Cannot suspend your own admin account")
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    target.is_suspended = True
    target.suspended_reason = data.reason.strip()
    revoke_all_user_sessions(db, target.id)
    log_audit(
        db,
        "admin.user_suspended",
        actor_id=admin.id,
        target_type="user",
        target_id=target.id,
        ip_address=client_ip(request),
        metadata={"reason": data.reason.strip()},
    )
    db.commit()
    return {"id": target.id, "is_suspended": True}


@router.post("/users/{user_id}/restore")
def restore_user(
    user_id: str,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    target.is_suspended = False
    target.suspended_reason = None
    log_audit(
        db,
        "admin.user_restored",
        actor_id=admin.id,
        target_type="user",
        target_id=target.id,
        ip_address=client_ip(request),
    )
    db.commit()
    return {"id": target.id, "is_suspended": False}


@router.get("/reports")
def list_reports(
    status: str | None = None,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = select(Report)
    if status:
        stmt = stmt.where(Report.status == status)
    rows = db.scalars(stmt.order_by(desc(Report.created_at)).limit(100)).all()
    return [
        {
            "id": r.id,
            "reporter_id": r.reporter_id,
            "target_type": r.target_type,
            "target_id": r.target_id,
            "category": r.category,
            "description": r.description,
            "status": r.status,
            "resolution_notes": r.resolution_notes,
            "reviewed_by": r.reviewed_by,
            "reviewed_at": r.reviewed_at,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.patch("/reports/{report_id}")
def review_report(
    report_id: str,
    data: ReportReviewIn,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    report = db.get(Report, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    report.status = data.status
    report.resolution_notes = data.resolution_notes
    report.reviewed_by = admin.id
    report.reviewed_at = utcnow()
    log_audit(
        db,
        "admin.report_reviewed",
        actor_id=admin.id,
        target_type="report",
        target_id=report.id,
        ip_address=client_ip(request),
        metadata={"status": data.status},
    )
    db.commit()
    return {"id": report.id, "status": report.status}


@router.get("/properties")
def list_all_properties(
    status: str | None = None,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = select(Property)
    if status:
        stmt = stmt.where(Property.status == status)
    rows = db.scalars(stmt.order_by(desc(Property.created_at)).limit(100)).all()
    return [
        {
            "id": p.id,
            "owner_id": p.owner_id,
            "title": p.title,
            "city": p.city,
            "neighbourhood": p.neighbourhood,
            "rent": str(p.rent),
            "status": p.status,
            "is_demo": p.is_demo,
            "created_at": p.created_at,
        }
        for p in rows
    ]


@router.patch("/properties/{property_id}")
def moderate_property(
    property_id: str,
    data: PropertyPatchIn,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    prop = db.get(Property, property_id)
    if not prop:
        raise HTTPException(status_code=404, detail="Property not found")
    if data.status:
        prop.status = data.status
    log_audit(
        db,
        "admin.property_moderated",
        actor_id=admin.id,
        target_type="property",
        target_id=prop.id,
        ip_address=client_ip(request),
        metadata={"status": prop.status},
    )
    db.commit()
    return {"id": prop.id, "status": prop.status}


@router.get("/audit-logs")
def list_audit_logs(
    action: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = select(AuditLog)
    if action:
        stmt = stmt.where(AuditLog.action.ilike(f"%{action}%"))
    rows = db.scalars(stmt.order_by(desc(AuditLog.created_at)).limit(limit)).all()
    return [
        {
            "id": log.id,
            "actor_id": log.actor_id,
            "action": log.action,
            "target_type": log.target_type,
            "target_id": log.target_id,
            "ip_address": log.ip_address,
            "metadata": log.metadata_,
            "created_at": log.created_at,
        }
        for log in rows
    ]


@router.get("/contact-messages")
def list_contact_messages(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.scalars(select(ContactMessage).order_by(desc(ContactMessage.created_at)).limit(50)).all()
    return [
        {
            "id": m.id,
            "name": m.name,
            "email": m.email,
            "subject": m.subject,
            "message": m.message,
            "status": m.status,
            "created_at": m.created_at,
        }
        for m in rows
    ]
