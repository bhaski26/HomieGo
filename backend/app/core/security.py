import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db, utcnow
from ..models import AuditLog, AuthSession, User
from .config import (
    ACCESS_TOKEN_MINUTES,
    ALGORITHM,
    COOKIE_DOMAIN,
    COOKIE_SAMESITE,
    COOKIE_SECURE,
    CORS_ORIGINS,
    CSRF_COOKIE_NAME,
    REFRESH_COOKIE_NAME,
    REFRESH_TOKEN_DAYS,
    REFRESH_TOKEN_REMEMBER_DAYS,
    SECRET_KEY,
)

bearer_scheme = HTTPBearer(auto_error=False)
password_hasher = PasswordHash.recommended()


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    try:
        return password_hasher.verify(password, hashed_password)
    except Exception:
        return False


def validate_password_strength(password: str) -> list[str]:
    errors: list[str] = []
    if len(password) < 10:
        errors.append("Password must be at least 10 characters long.")
    if len(password) > 128:
        errors.append("Password must be 128 characters or fewer.")
    if not re.search(r"[a-z]", password):
        errors.append("Password must include a lowercase letter.")
    if not re.search(r"[A-Z]", password):
        errors.append("Password must include an uppercase letter.")
    if not re.search(r"\d", password):
        errors.append("Password must include a number.")
    if not re.search(r"[^A-Za-z0-9]", password):
        errors.append("Password must include a special character.")
    return errors


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_secure_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def create_access_token(user: User, session_id: str | None = None) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user.id,
        "role": user.role,
        "type": "access",
        "iat": now,
        "exp": now + timedelta(minutes=ACCESS_TOKEN_MINUTES),
    }
    if session_id:
        payload["sid"] = session_id
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict:
    payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    if payload.get("type", "access") != "access":
        raise jwt.InvalidTokenError("Invalid token type")
    return payload


def create_auth_session(
    db: Session,
    user: User,
    request: Request | None = None,
    remember_me: bool = False,
    family_id: str | None = None,
) -> tuple[AuthSession, str, str]:
    raw_refresh = generate_secure_token(40)
    csrf_token = generate_secure_token(24)
    days = REFRESH_TOKEN_REMEMBER_DAYS if remember_me else REFRESH_TOKEN_DAYS
    session = AuthSession(
        user_id=user.id,
        family_id=family_id or generate_secure_token(16),
        refresh_token_hash=hash_token(raw_refresh),
        csrf_token=csrf_token,
        user_agent=(request.headers.get("user-agent", "")[:290] if request else None),
        ip_address=(
            (request.headers.get("x-forwarded-for") or (request.client.host if request.client else ""))[:64]
            if request
            else None
        ),
        remember_me=remember_me,
        expires_at=utcnow() + timedelta(days=days),
        last_used_at=utcnow(),
    )
    db.add(session)
    db.flush()
    return session, raw_refresh, csrf_token


def set_auth_cookies(
    response: Response,
    raw_refresh: str,
    csrf_token: str,
    remember_me: bool = False,
) -> None:
    days = REFRESH_TOKEN_REMEMBER_DAYS if remember_me else REFRESH_TOKEN_DAYS
    max_age = days * 86400
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=raw_refresh,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite=COOKIE_SAMESITE,
        domain=COOKIE_DOMAIN,
        max_age=max_age,
        path="/",
    )
    # Double-submit CSRF cookie readable by SPA JS so it can echo in X-CSRF-Token
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        secure=COOKIE_SECURE,
        samesite=COOKIE_SAMESITE,
        domain=COOKIE_DOMAIN,
        max_age=max_age,
        path="/",
    )


def clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path="/", domain=COOKIE_DOMAIN)
    response.delete_cookie(key=CSRF_COOKIE_NAME, path="/", domain=COOKIE_DOMAIN)


def verify_origin_allowed(request: Request) -> None:
    origin = request.headers.get("origin")
    if origin and origin.rstrip("/") not in [o.rstrip("/") for o in CORS_ORIGINS]:
        raise HTTPException(status_code=403, detail="Origin not allowed")


def verify_csrf_header(request: Request) -> None:
    verify_origin_allowed(request)
    cookie_csrf = request.cookies.get(CSRF_COOKIE_NAME)
    header_csrf = request.headers.get("x-csrf-token")
    if not cookie_csrf or not header_csrf or not secrets.compare_digest(cookie_csrf, header_csrf):
        raise HTTPException(status_code=403, detail="CSRF verification failed")


def revoke_session_family(db: Session, family_id: str) -> None:
    sessions = db.scalars(
        select(AuthSession).where(
            AuthSession.family_id == family_id,
            AuthSession.revoked_at.is_(None),
        )
    ).all()
    now = utcnow()
    for s in sessions:
        s.revoked_at = now


def revoke_all_user_sessions(db: Session, user_id: str, exclude_session_id: str | None = None) -> int:
    stmt = select(AuthSession).where(
        AuthSession.user_id == user_id,
        AuthSession.revoked_at.is_(None),
    )
    if exclude_session_id:
        stmt = stmt.where(AuthSession.id != exclude_session_id)
    sessions = db.scalars(stmt).all()
    now = utcnow()
    for s in sessions:
        s.revoked_at = now
    return len(sessions)


def log_audit(
    db: Session,
    action: str,
    actor_id: str | None = None,
    target_type: str | None = None,
    target_id: str | None = None,
    ip_address: str | None = None,
    metadata: dict | None = None,
) -> None:
    entry = AuditLog(
        actor_id=actor_id,
        action=action,
        target_type=target_type,
        target_id=target_id,
        ip_address=ip_address,
        metadata_=metadata or {},
    )
    db.add(entry)


def _resolve_user_from_token(token: str, db: Session) -> User:
    try:
        payload = decode_access_token(token)
        user_id = payload.get("sub")
        sid = payload.get("sid")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired session")

    user = db.get(User, user_id)
    if not user or not user.is_active or user.deleted_at is not None:
        raise HTTPException(status_code=401, detail="Account unavailable")
    if user.is_suspended:
        raise HTTPException(status_code=403, detail="Account is suspended")

    if sid:
        session = db.get(AuthSession, sid)
        if session and session.revoked_at is not None:
            raise HTTPException(status_code=401, detail="Session has been revoked")

    # Throttled last_active_at update (every 2 minutes)
    now = utcnow()
    if not user.last_active_at or (now - user.last_active_at) > timedelta(minutes=2):
        user.last_active_at = now
        db.commit()
    return user


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(status_code=401, detail="Authentication required")
    return _resolve_user_from_token(credentials.credentials, db)


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    if not credentials or not credentials.credentials:
        return None
    try:
        return _resolve_user_from_token(credentials.credentials, db)
    except HTTPException:
        return None


def get_current_session_id(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> str | None:
    if not credentials or not credentials.credentials:
        return None
    try:
        return decode_access_token(credentials.credentials).get("sid")
    except Exception:
        return None


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Administrator access required")
    return user


def authenticate_ws_token(token: str, db: Session) -> User | None:
    try:
        return _resolve_user_from_token(token, db)
    except HTTPException:
        return None
