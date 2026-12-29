from sqlalchemy import select
from sqlalchemy.orm import Session

from ..core.email import send_email
from ..models import Notification, User, UserSettings

TYPE_TO_SETTING = {
    "connection_request": "notify_connections",
    "connection_accepted": "notify_connections",
    "new_message": "notify_messages",
    "household_invite": "notify_households",
    "household_member": "notify_households",
    "expense_added": "notify_expenses",
    "expense_updated": "notify_expenses",
    "settlement_recorded": "notify_expenses",
    "chore_assigned": "notify_chores",
    "chore_overdue": "notify_chores",
    "bill_due": "notify_bills",
    "property_inquiry": "notify_connections",
    "security": None,  # Always delivered
}


def create_notification(
    db: Session,
    user_id: str,
    notif_type: str,
    title: str,
    body: str,
    link: str | None = None,
    metadata: dict | None = None,
    allow_email: bool = False,
) -> Notification | None:
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user_id))
    pref_attr = TYPE_TO_SETTING.get(notif_type)
    if settings and pref_attr and not getattr(settings, pref_attr, True):
        return None

    notif = Notification(
        user_id=user_id,
        type=notif_type,
        title=title,
        body=body,
        link=link,
        metadata_=metadata or {},
    )
    db.add(notif)

    # Optionally send privacy-safe email notification (never leaking raw private message body)
    if allow_email and settings and settings.notify_email:
        user = db.get(User, user_id)
        if user and user.email and not user.email.endswith("@demo.homiego.example.com"):
            safe_body = (
                "You have a new notification on HomieGo. Sign in to view details."
                if notif_type == "new_message"
                else f"{title}\n\n{body}"
            )
            send_email(user.email, f"HomieGo: {title}", safe_body)

    return notif
