import logging
import smtplib
from dataclasses import dataclass, field
from datetime import datetime, timezone
from email.message import EmailMessage

from .config import (
    EMAIL_BACKEND,
    EMAIL_FROM,
    SMTP_HOST,
    SMTP_PASSWORD,
    SMTP_PORT,
    SMTP_USE_TLS,
    SMTP_USER,
)

logger = logging.getLogger("homiego.email")


@dataclass
class OutboundEmail:
    to: str
    subject: str
    body_text: str
    body_html: str | None = None
    sent_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    backend: str = EMAIL_BACKEND
    delivered: bool = True


# In-memory dev/test outbox (capped to avoid unbounded memory growth)
DEV_EMAIL_OUTBOX: list[OutboundEmail] = []


def clear_dev_outbox() -> None:
    DEV_EMAIL_OUTBOX.clear()


def send_email(to: str, subject: str, body_text: str, body_html: str | None = None) -> OutboundEmail:
    """
    Send an email via configured backend.
    - 'dev': stores in DEV_EMAIL_OUTBOX and logs redacted summary (safe for local dev & tests).
    - 'smtp': connects to configured SMTP server; raises/logs cleanly if misconfigured.
    """
    if EMAIL_BACKEND == "smtp":
        if not SMTP_HOST:
            logger.error("SMTP email backend selected but SMTP_HOST is not configured.")
            return OutboundEmail(
                to=to,
                subject=subject,
                body_text=body_text,
                body_html=body_html,
                backend="smtp",
                delivered=False,
            )
        msg = EmailMessage()
        msg["From"] = EMAIL_FROM
        msg["To"] = to
        msg["Subject"] = subject
        msg.set_content(body_text)
        if body_html:
            msg.add_alternative(body_html, subtype="html")
        try:
            with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=10) as server:
                if SMTP_USE_TLS:
                    server.starttls()
                if SMTP_USER and SMTP_PASSWORD:
                    server.login(SMTP_USER, SMTP_PASSWORD)
                server.send_message(msg)
            logger.info("Email sent via SMTP to=%s subject=%s", to, subject)
            return OutboundEmail(
                to=to,
                subject=subject,
                body_text=body_text,
                body_html=body_html,
                backend="smtp",
                delivered=True,
            )
        except Exception as exc:
            logger.exception("SMTP delivery failed: %s", type(exc).__name__)
            return OutboundEmail(
                to=to,
                subject=subject,
                body_text=body_text,
                body_html=body_html,
                backend="smtp",
                delivered=False,
            )

    record = OutboundEmail(
        to=to,
        subject=subject,
        body_text=body_text,
        body_html=body_html,
        backend="dev",
        delivered=True,
    )
    DEV_EMAIL_OUTBOX.append(record)
    if len(DEV_EMAIL_OUTBOX) > 100:
        del DEV_EMAIL_OUTBOX[:-100]
    logger.info("[DEV EMAIL] to=%s subject=%s", to, subject)
    return record
