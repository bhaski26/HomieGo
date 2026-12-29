from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..models import BlockedUser


def get_blocked_user_ids(db: Session, user_id: str) -> set[str]:
    rows = db.scalars(
        select(BlockedUser).where(
            or_(
                BlockedUser.blocker_id == user_id,
                BlockedUser.blocked_id == user_id,
            )
        )
    ).all()
    blocked: set[str] = set()
    for row in rows:
        if row.blocker_id == user_id:
            blocked.add(row.blocked_id)
        else:
            blocked.add(row.blocker_id)
    return blocked


def is_blocked_between(db: Session, user_a: str, user_b: str) -> bool:
    row = db.scalar(
        select(BlockedUser).where(
            or_(
                (BlockedUser.blocker_id == user_a) & (BlockedUser.blocked_id == user_b),
                (BlockedUser.blocker_id == user_b) & (BlockedUser.blocked_id == user_a),
            )
        )
    )
    return row is not None
