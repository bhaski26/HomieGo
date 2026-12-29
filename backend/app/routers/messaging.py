import asyncio
from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from sqlalchemy import desc, or_, select
from sqlalchemy.orm import Session

from ..core.security import authenticate_ws_token, get_current_user
from ..database import SessionLocal, get_db, utcnow
from ..models import Connection, Conversation, ConversationParticipant, Message, User
from ..schemas import MessageIn
from ..services.blocks import is_blocked_between
from ..services.notifications import create_notification
from .connections import _ensure_direct_conversation

router = APIRouter(tags=["Messaging"])


class WSConnectionManager:
    def __init__(self) -> None:
        self._sockets: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, user_id: str, ws: WebSocket) -> None:
        await ws.accept()
        self._sockets[user_id].add(ws)

    def disconnect(self, user_id: str, ws: WebSocket) -> None:
        if user_id in self._sockets:
            self._sockets[user_id].discard(ws)
            if not self._sockets[user_id]:
                del self._sockets[user_id]

    async def send_to_user(self, user_id: str, payload: dict) -> None:
        dead = []
        for ws in list(self._sockets.get(user_id, set())):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(user_id, ws)


ws_manager = WSConnectionManager()


def _is_participant(db: Session, conv: Conversation, user_id: str) -> bool:
    if user_id in (conv.member_ids or []):
        return True
    part = db.scalar(
        select(ConversationParticipant).where(
            ConversationParticipant.conversation_id == conv.id,
            ConversationParticipant.user_id == user_id,
        )
    )
    return part is not None


def _other_member_id(conv: Conversation, user_id: str) -> str | None:
    for uid in conv.member_ids or []:
        if uid != user_id:
            return uid
    return None


def _is_connected(db: Session, user_a: str, user_b: str) -> bool:
    conn = db.scalar(
        select(Connection).where(
            Connection.status == "accepted",
            or_(
                (Connection.sender_id == user_a) & (Connection.recipient_id == user_b),
                (Connection.sender_id == user_b) & (Connection.recipient_id == user_a),
            ),
        )
    )
    return conn is not None


@router.get("/conversations")
def list_conversations(
    q: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    parts = db.scalars(
        select(ConversationParticipant).where(ConversationParticipant.user_id == user.id)
    ).all()
    conv_ids = {p.conversation_id for p in parts}
    part_map = {p.conversation_id: p for p in parts}

    # Include legacy conversations that only have member_ids populated
    all_convs = db.scalars(select(Conversation)).all()
    user_convs = [c for c in all_convs if c.id in conv_ids or user.id in (c.member_ids or [])]

    items = []
    for conv in user_convs:
        other_id = _other_member_id(conv, user.id)
        if other_id and is_blocked_between(db, user.id, other_id):
            continue
        other = db.get(User, other_id) if other_id else None
        other_name = other.profile.first_name if other and other.profile else "Member"
        if q and q.strip().lower() not in other_name.lower():
            continue

        last_msg = db.scalar(
            select(Message)
            .where(Message.conversation_id == conv.id)
            .order_by(desc(Message.created_at))
            .limit(1)
        )
        part = part_map.get(conv.id)
        unread_q = select(Message).where(
            Message.conversation_id == conv.id,
            Message.sender_id != user.id,
        )
        if part and part.last_read_at:
            unread_q = unread_q.where(Message.created_at > part.last_read_at)
        unread_count = len(db.scalars(unread_q).all())

        items.append(
            {
                "id": conv.id,
                "other_user": {
                    "user_id": other_id,
                    "first_name": other_name,
                    "avatar_url": other.profile.avatar_url if other and other.profile else None,
                    "neighbourhood": other.profile.neighbourhood if other and other.profile else None,
                },
                "last_message": (
                    {
                        "id": last_msg.id,
                        "sender_id": last_msg.sender_id,
                        "body": last_msg.body,
                        "created_at": last_msg.created_at,
                    }
                    if last_msg
                    else None
                ),
                "unread_count": unread_count,
                "last_message_at": conv.last_message_at or conv.created_at,
            }
        )

    items.sort(key=lambda x: x["last_message_at"], reverse=True)
    return items


@router.post("/conversations/with/{other_user_id}")
def get_or_create_conversation(
    other_user_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if other_user_id == user.id:
        raise HTTPException(status_code=400, detail="Cannot start a conversation with yourself")
    if is_blocked_between(db, user.id, other_user_id):
        raise HTTPException(status_code=403, detail="Messaging unavailable with this user")
    if not _is_connected(db, user.id, other_user_id):
        raise HTTPException(
            status_code=403,
            detail="You can only message accepted connections",
        )
    conv = _ensure_direct_conversation(db, user.id, other_user_id)
    db.commit()
    return {"id": conv.id, "member_ids": conv.member_ids}


@router.get("/conversations/{conversation_id}/messages")
def get_conversation_messages(
    conversation_id: str,
    limit: int = Query(default=50, ge=1, le=100),
    before_id: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = db.get(Conversation, conversation_id)
    if not conv or not _is_participant(db, conv, user.id):
        raise HTTPException(status_code=403, detail="Not a conversation member")

    stmt = select(Message).where(Message.conversation_id == conversation_id)
    if before_id:
        anchor = db.get(Message, before_id)
        if anchor:
            stmt = stmt.where(Message.created_at < anchor.created_at)

    rows = db.scalars(stmt.order_by(desc(Message.created_at)).limit(limit)).all()
    rows.reverse()

    # Mark messages read for viewer
    part = db.scalar(
        select(ConversationParticipant).where(
            ConversationParticipant.conversation_id == conversation_id,
            ConversationParticipant.user_id == user.id,
        )
    )
    now = utcnow()
    if part:
        part.last_read_at = now
    for m in rows:
        if m.sender_id != user.id and m.read_at is None:
            m.read_at = now
    db.commit()

    return [
        {
            "id": m.id,
            "conversation_id": m.conversation_id,
            "sender_id": m.sender_id,
            "body": m.body,
            "read_at": m.read_at,
            "created_at": m.created_at,
        }
        for m in rows
    ]


@router.post("/conversations/{conversation_id}/read")
async def mark_conversation_read(
    conversation_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = db.get(Conversation, conversation_id)
    if not conv or not _is_participant(db, conv, user.id):
        raise HTTPException(status_code=403, detail="Not a conversation member")

    now = utcnow()
    part = db.scalar(
        select(ConversationParticipant).where(
            ConversationParticipant.conversation_id == conversation_id,
            ConversationParticipant.user_id == user.id,
        )
    )
    if part:
        part.last_read_at = now

    unread = db.scalars(
        select(Message).where(
            Message.conversation_id == conversation_id,
            Message.sender_id != user.id,
            Message.read_at.is_(None),
        )
    ).all()
    for m in unread:
        m.read_at = now
    db.commit()

    other_id = _other_member_id(conv, user.id)
    if other_id:
        await ws_manager.send_to_user(
            other_id,
            {"type": "read", "conversation_id": conversation_id, "reader_id": user.id, "read_at": now.isoformat()},
        )
    return {"marked_read": len(unread)}


@router.post("/conversations/{conversation_id}/messages", status_code=201)
async def send_message(
    conversation_id: str,
    data: MessageIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = db.get(Conversation, conversation_id)
    if not conv or not _is_participant(db, conv, user.id):
        raise HTTPException(status_code=403, detail="Not a conversation member")

    other_id = _other_member_id(conv, user.id)
    if other_id:
        if is_blocked_between(db, user.id, other_id):
            raise HTTPException(status_code=403, detail="Cannot send messages to this user")
        if not _is_connected(db, user.id, other_id):
            raise HTTPException(status_code=403, detail="Messaging requires an active connection")

    now = utcnow()
    msg = Message(
        conversation_id=conv.id,
        sender_id=user.id,
        body=data.body.strip(),
    )
    db.add(msg)
    conv.last_message_at = now
    db.flush()

    if other_id:
        sender_name = user.profile.first_name if user.profile else "A connection"
        create_notification(
            db,
            other_id,
            "new_message",
            f"New message from {sender_name}",
            f"{sender_name} sent you a message.",
            link=f"/messages?conversation={conv.id}",
            allow_email=True,
        )

    db.commit()
    db.refresh(msg)

    payload = {
        "type": "message",
        "message": {
            "id": msg.id,
            "conversation_id": msg.conversation_id,
            "sender_id": msg.sender_id,
            "body": msg.body,
            "read_at": None,
            "created_at": msg.created_at.isoformat(),
        },
    }
    if other_id:
        await ws_manager.send_to_user(other_id, payload)
    await ws_manager.send_to_user(user.id, payload)

    return {
        "id": msg.id,
        "conversation_id": msg.conversation_id,
        "sender_id": msg.sender_id,
        "body": msg.body,
        "read_at": msg.read_at,
        "created_at": msg.created_at,
    }


@router.websocket("/ws/messages")
async def websocket_messages(websocket: WebSocket):
    """
    Authenticate WebSocket via first JSON auth frame (`{"type": "auth", "token": "<JWT>"}`)
    so Bearer JWTs are never exposed in URL query strings or reverse-proxy access logs.
    """
    await websocket.accept()
    try:
        first_frame = await asyncio.wait_for(websocket.receive_json(), timeout=5.0)
    except Exception:
        await websocket.close(code=4401)
        return

    if not isinstance(first_frame, dict) or first_frame.get("type") != "auth" or not first_frame.get("token"):
        await websocket.close(code=4401)
        return

    db = SessionLocal()
    try:
        user = authenticate_ws_token(str(first_frame["token"]), db)
        if not user:
            await websocket.close(code=4401)
            return
        user_id = user.id
    finally:
        db.close()

    ws_manager._sockets[user_id].add(websocket)
    await websocket.send_json({"type": "auth_ok", "user_id": user_id})
    try:
        while True:
            event = await websocket.receive_json()
            ev_type = event.get("type")
            conv_id = event.get("conversation_id")
            if ev_type == "ping":
                await websocket.send_json({"type": "pong"})
                continue
            if ev_type == "typing" and conv_id:
                db = SessionLocal()
                try:
                    conv = db.get(Conversation, conv_id)
                    if conv and _is_participant(db, conv, user_id):
                        other_id = _other_member_id(conv, user_id)
                        if other_id and not is_blocked_between(db, user_id, other_id):
                            await ws_manager.send_to_user(
                                other_id,
                                {
                                    "type": "typing",
                                    "conversation_id": conv_id,
                                    "user_id": user_id,
                                    "is_typing": bool(event.get("is_typing", True)),
                                },
                            )
                finally:
                    db.close()
    except WebSocketDisconnect:
        ws_manager.disconnect(user_id, websocket)
    except Exception:
        ws_manager.disconnect(user_id, websocket)
