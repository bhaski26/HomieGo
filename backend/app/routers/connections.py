from fastapi import APIRouter, Body, Depends, HTTPException
from sqlalchemy import desc, or_, select
from sqlalchemy.orm import Session

from ..core.security import get_current_user
from ..database import get_db, utcnow
from ..models import Connection, Conversation, ConversationParticipant, User
from ..schemas import ConnectionRequestIn
from ..services.blocks import get_blocked_user_ids, is_blocked_between
from ..services.notifications import create_notification

router = APIRouter(prefix="/connections", tags=["Connections"])


def _ensure_direct_conversation(db: Session, user_a: str, user_b: str) -> Conversation:
    pair = sorted([user_a, user_b])
    convs = db.scalars(select(Conversation)).all()
    for conv in convs:
        if sorted(conv.member_ids or []) == pair:
            # Make sure ConversationParticipant rows exist
            for uid in pair:
                exists = db.scalar(
                    select(ConversationParticipant).where(
                        ConversationParticipant.conversation_id == conv.id,
                        ConversationParticipant.user_id == uid,
                    )
                )
                if not exists:
                    db.add(ConversationParticipant(conversation_id=conv.id, user_id=uid))
            return conv

    conv = Conversation(member_ids=pair)
    db.add(conv)
    db.flush()
    for uid in pair:
        db.add(ConversationParticipant(conversation_id=conv.id, user_id=uid))
    return conv


def _serialize_connection(conn: Connection, viewer_id: str, db: Session) -> dict:
    other_id = conn.recipient_id if conn.sender_id == viewer_id else conn.sender_id
    other = db.get(User, other_id)
    prof = other.profile if other else None
    return {
        "id": conn.id,
        "sender_id": conn.sender_id,
        "recipient_id": conn.recipient_id,
        "status": conn.status,
        "message": conn.message,
        "direction": "outgoing" if conn.sender_id == viewer_id else "incoming",
        "created_at": conn.created_at,
        "updated_at": conn.updated_at,
        "responded_at": conn.responded_at,
        "other_user": {
            "user_id": other_id,
            "first_name": prof.first_name if prof else "Member",
            "last_name": prof.last_name if (prof and conn.status == "accepted") else None,
            "avatar_url": prof.avatar_url if prof else None,
            "occupation": prof.occupation if prof else None,
            "neighbourhood": prof.neighbourhood if prof else None,
            "city": prof.city if prof else None,
            "budget": str(prof.budget) if prof and prof.budget is not None else None,
        },
    }


@router.get("")
def list_connections(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    blocked_ids = get_blocked_user_ids(db, user.id)
    rows = db.scalars(
        select(Connection)
        .where(or_(Connection.sender_id == user.id, Connection.recipient_id == user.id))
        .order_by(desc(Connection.updated_at))
    ).all()

    incoming = []
    outgoing = []
    accepted = []

    for c in rows:
        other_id = c.recipient_id if c.sender_id == user.id else c.sender_id
        if other_id in blocked_ids:
            continue
        item = _serialize_connection(c, user.id, db)
        if c.status == "pending":
            if c.recipient_id == user.id:
                incoming.append(item)
            else:
                outgoing.append(item)
        elif c.status == "accepted":
            accepted.append(item)

    return {
        "incoming": incoming,
        "outgoing": outgoing,
        "accepted": accepted,
    }


@router.post("/{recipient_id}", status_code=201)
def send_connection_request(
    recipient_id: str,
    data: ConnectionRequestIn | None = Body(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if recipient_id == user.id:
        raise HTTPException(status_code=400, detail="Cannot connect to yourself")

    if is_blocked_between(db, user.id, recipient_id):
        raise HTTPException(status_code=403, detail="Unable to send a connection request to this user")

    recipient = db.get(User, recipient_id)
    if not recipient or not recipient.is_active or recipient.is_suspended or recipient.deleted_at:
        raise HTTPException(status_code=404, detail="User not found")

    existing = db.scalar(
        select(Connection).where(
            or_(
                (Connection.sender_id == user.id) & (Connection.recipient_id == recipient_id),
                (Connection.sender_id == recipient_id) & (Connection.recipient_id == user.id),
            )
        )
    )
    intro_msg = data.message.strip() if data and data.message else None

    if existing:
        if existing.status in ("pending", "accepted"):
            raise HTTPException(status_code=409, detail="Connection already exists")
        # Allow re-requesting if previously cancelled/removed/declined
        existing.sender_id = user.id
        existing.recipient_id = recipient_id
        existing.status = "pending"
        existing.message = intro_msg
        existing.responded_at = None
        connection = existing
    else:
        connection = Connection(
            sender_id=user.id,
            recipient_id=recipient_id,
            status="pending",
            message=intro_msg,
        )
        db.add(connection)

    sender_name = user.profile.first_name if user.profile else "Someone"
    create_notification(
        db,
        recipient_id,
        "connection_request",
        f"New connection request from {sender_name}",
        intro_msg or f"{sender_name} would like to connect with you on HomieGo.",
        link="/connections",
        allow_email=True,
    )
    db.commit()
    db.refresh(connection)
    return _serialize_connection(connection, user.id, db)


@router.post("/{connection_id}/accept")
def accept_connection(
    connection_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = db.get(Connection, connection_id)
    if not conn:
        raise HTTPException(status_code=404, detail="Connection request not found")
    if conn.recipient_id != user.id:
        raise HTTPException(status_code=403, detail="Only the recipient can accept a connection request")
    if conn.status != "pending":
        raise HTTPException(status_code=400, detail=f"Cannot accept a request in '{conn.status}' state")
    if is_blocked_between(db, conn.sender_id, conn.recipient_id):
        raise HTTPException(status_code=403, detail="Cannot accept request from blocked user")

    conn.status = "accepted"
    conn.responded_at = utcnow()
    conv = _ensure_direct_conversation(db, conn.sender_id, conn.recipient_id)

    accepter_name = user.profile.first_name if user.profile else "A member"
    create_notification(
        db,
        conn.sender_id,
        "connection_accepted",
        f"{accepter_name} accepted your connection request",
        "You can now message each other directly on HomieGo.",
        link=f"/messages?conversation={conv.id}",
        allow_email=True,
    )
    db.commit()
    db.refresh(conn)
    out = _serialize_connection(conn, user.id, db)
    out["conversation_id"] = conv.id
    return out


@router.post("/{connection_id}/decline")
def decline_connection(
    connection_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = db.get(Connection, connection_id)
    if not conn:
        raise HTTPException(status_code=404, detail="Connection request not found")
    if conn.recipient_id != user.id:
        raise HTTPException(status_code=403, detail="Only the recipient can decline a connection request")
    if conn.status != "pending":
        raise HTTPException(status_code=400, detail=f"Cannot decline a request in '{conn.status}' state")

    conn.status = "declined"
    conn.responded_at = utcnow()
    db.commit()
    return {"id": conn.id, "status": conn.status}


@router.post("/{connection_id}/cancel")
def cancel_connection(
    connection_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = db.get(Connection, connection_id)
    if not conn:
        raise HTTPException(status_code=404, detail="Connection request not found")
    if conn.sender_id != user.id:
        raise HTTPException(status_code=403, detail="Only the sender can cancel a pending request")
    if conn.status != "pending":
        raise HTTPException(status_code=400, detail="Only pending requests can be cancelled")

    conn.status = "cancelled"
    conn.responded_at = utcnow()
    db.commit()
    return {"id": conn.id, "status": conn.status}


@router.delete("/{connection_id}")
def remove_connection(
    connection_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = db.get(Connection, connection_id)
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    if user.id not in (conn.sender_id, conn.recipient_id):
        raise HTTPException(status_code=403, detail="Not permitted")
    if conn.status != "accepted":
        raise HTTPException(status_code=400, detail="Only accepted connections can be removed")

    conn.status = "removed"
    conn.responded_at = utcnow()
    db.commit()
    return {"id": conn.id, "status": conn.status}
