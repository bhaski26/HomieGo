from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import desc, or_, select
from sqlalchemy.orm import Session

from ..core.email import send_email
from ..core.rate_limit import check_rate_limit, client_ip
from ..core.security import get_current_user, get_optional_user, log_audit
from ..database import get_db
from ..models import BlockedUser, Connection, ContactMessage, Conversation, Message, Property, Report, User
from ..schemas import BlockUserIn, ContactIn, ReportCreateIn

router = APIRouter(tags=["Safety, Reports & Contact"])


@router.get("/blocks")
def list_blocked_users(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(BlockedUser)
        .where(BlockedUser.blocker_id == user.id)
        .order_by(desc(BlockedUser.created_at))
    ).all()
    result = []
    for row in rows:
        target = db.get(User, row.blocked_id)
        result.append(
            {
                "id": row.id,
                "blocked_id": row.blocked_id,
                "first_name": target.profile.first_name if target and target.profile else "User",
                "reason": row.reason,
                "created_at": row.created_at,
            }
        )
    return result


@router.post("/blocks", status_code=201)
def block_user(
    data: BlockUserIn,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.blocked_id == user.id:
        raise HTTPException(status_code=400, detail="Cannot block yourself")
    target = db.get(User, data.blocked_id)
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    existing = db.scalar(
        select(BlockedUser).where(
            BlockedUser.blocker_id == user.id, BlockedUser.blocked_id == data.blocked_id
        )
    )
    if not existing:
        db.add(BlockedUser(blocker_id=user.id, blocked_id=data.blocked_id, reason=data.reason))

    # Cancel any active/pending connections between the users
    conns = db.scalars(
        select(Connection).where(
            or_(
                (Connection.sender_id == user.id) & (Connection.recipient_id == data.blocked_id),
                (Connection.sender_id == data.blocked_id) & (Connection.recipient_id == user.id),
            )
        )
    ).all()
    for c in conns:
        if c.status in ("pending", "accepted"):
            c.status = "removed"

    log_audit(
        db,
        "safety.user_blocked",
        actor_id=user.id,
        target_type="user",
        target_id=data.blocked_id,
        ip_address=client_ip(request),
    )
    db.commit()
    return {"blocked": True, "blocked_id": data.blocked_id}


@router.delete("/blocks/{blocked_id}")
def unblock_user(
    blocked_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.scalar(
        select(BlockedUser).where(
            BlockedUser.blocker_id == user.id, BlockedUser.blocked_id == blocked_id
        )
    )
    if existing:
        db.delete(existing)
        log_audit(db, "safety.user_unblocked", actor_id=user.id, target_type="user", target_id=blocked_id)
        db.commit()
    return {"blocked": False, "blocked_id": blocked_id}


@router.post("/reports", status_code=201)
def create_report(
    data: ReportCreateIn,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.target_type == "user":
        if data.target_id == user.id:
            raise HTTPException(status_code=400, detail="Cannot report yourself")
        if not db.get(User, data.target_id):
            raise HTTPException(status_code=404, detail="Reported user not found")
    elif data.target_type == "property":
        if not db.get(Property, data.target_id):
            raise HTTPException(status_code=404, detail="Reported property not found")
    elif data.target_type == "message":
        msg = db.get(Message, data.target_id)
        if not msg:
            raise HTTPException(status_code=404, detail="Reported message not found")
        conv = db.get(Conversation, msg.conversation_id)
        if not conv or user.id not in (conv.member_ids or []):
            raise HTTPException(status_code=403, detail="Not permitted to report this message")

    report = Report(
        reporter_id=user.id,
        target_type=data.target_type,
        target_id=data.target_id,
        category=data.category,
        description=data.description.strip() if data.description else None,
        status="open",
    )
    db.add(report)
    log_audit(
        db,
        "safety.report_created",
        actor_id=user.id,
        target_type=data.target_type,
        target_id=data.target_id,
        ip_address=client_ip(request),
        metadata={"category": data.category},
    )
    db.commit()
    db.refresh(report)
    return {
        "id": report.id,
        "status": report.status,
        "category": report.category,
        "created_at": report.created_at,
        "message": "Your report has been received and queued for review.",
    }


@router.get("/reports/mine")
def list_my_reports(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(Report).where(Report.reporter_id == user.id).order_by(desc(Report.created_at))
    ).all()
    return [
        {
            "id": r.id,
            "target_type": r.target_type,
            "target_id": r.target_id,
            "category": r.category,
            "status": r.status,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.post("/contact", status_code=201)
def submit_contact_form(
    data: ContactIn,
    request: Request,
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    check_rate_limit(f"contact:{client_ip(request)}", max_requests=5, window_seconds=600)
    msg = ContactMessage(
        name=data.name.strip(),
        email=data.email.strip().lower(),
        subject=data.subject.strip(),
        message=data.message.strip(),
        user_id=user.id if user else None,
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)

    email_result = send_email(
        to="support@homiego.local",
        subject=f"[HomieGo Contact] {msg.subject}",
        body_text=f"From: {msg.name} <{msg.email}>\n\n{msg.message}",
    )
    return {
        "id": msg.id,
        "status": msg.status,
        "email_backend": email_result.backend,
        "message": "Your message has been saved by the HomieGo backend.",
    }
