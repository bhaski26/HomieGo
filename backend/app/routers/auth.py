from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..core.config import (
    ACCESS_TOKEN_MINUTES,
    CSRF_COOKIE_NAME,
    EMAIL_VERIFY_TOKEN_HOURS,
    FRONTEND_URL,
    PASSWORD_RESET_TOKEN_HOURS,
    REFRESH_COOKIE_NAME,
)
from ..core.email import send_email
from ..core.rate_limit import check_rate_limit, client_ip
from ..core.security import (
    clear_auth_cookies,
    create_access_token,
    create_auth_session,
    generate_secure_token,
    get_current_session_id,
    get_current_user,
    hash_password,
    hash_token,
    log_audit,
    revoke_all_user_sessions,
    revoke_session_family,
    set_auth_cookies,
    validate_password_strength,
    verify_csrf_header,
    verify_origin_allowed,
    verify_password,
)
from ..database import get_db, utcnow
from ..models import (
    AuthSession,
    EmailVerificationToken,
    PasswordResetToken,
    Profile,
    User,
    UserSettings,
)
from ..schemas import (
    AccountActionConfirmIn,
    ChangePasswordIn,
    ForgotPasswordIn,
    LoginIn,
    RegisterIn,
    ResetPasswordIn,
    TokenOut,
    VerifyEmailIn,
)
from ..services.notifications import create_notification

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _user_summary(user: User) -> dict:
    p = user.profile
    return {
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "email_verified": user.email_verified,
        "is_active": user.is_active,
        "first_name": p.first_name if p else "",
        "last_name": p.last_name if p else None,
        "avatar_url": p.avatar_url if p else None,
        "onboarding_completed": p.onboarding_completed if p else False,
        "onboarding_step": p.onboarding_step if p else 0,
    }


def _issue_verification_email(db: Session, user: User) -> str:
    raw_token = generate_secure_token(32)
    record = EmailVerificationToken(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        expires_at=utcnow() + timedelta(hours=EMAIL_VERIFY_TOKEN_HOURS),
    )
    db.add(record)
    verify_url = f"{FRONTEND_URL}/verify-email?token={raw_token}"
    send_email(
        to=user.email,
        subject="Verify your HomieGo email address",
        body_text=(
            f"Welcome to HomieGo!\n\n"
            f"Please verify your email address by visiting:\n{verify_url}\n\n"
            f"This link expires in {EMAIL_VERIFY_TOKEN_HOURS} hours."
        ),
    )
    return raw_token


@router.post("/register", response_model=TokenOut, status_code=201)
def register(
    data: RegisterIn,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    ip = client_ip(request)
    check_rate_limit(f"register:{ip}", max_requests=10, window_seconds=300)

    if not data.accepted_terms or not data.accepted_privacy:
        raise HTTPException(
            status_code=400,
            detail="You must accept the Terms of Service and Privacy Policy to register.",
        )

    pw_errors = validate_password_strength(data.password)
    if pw_errors:
        raise HTTPException(status_code=422, detail=" ".join(pw_errors))

    normalized_email = data.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing:
        raise HTTPException(status_code=409, detail="Email already registered")

    now = utcnow()
    user = User(
        email=normalized_email,
        password_hash=hash_password(data.password),
        role="user",  # Never allow public admin registration
        terms_accepted_at=now,
        privacy_accepted_at=now,
        last_active_at=now,
    )
    db.add(user)
    db.flush()

    profile = Profile(
        user_id=user.id,
        first_name=data.first_name.strip(),
        last_name=data.last_name.strip() if data.last_name else None,
        preferences={},
    )
    settings = UserSettings(user_id=user.id)
    db.add(profile)
    db.add(settings)

    _issue_verification_email(db, user)

    session, raw_refresh, csrf_token = create_auth_session(db, user, request=request, remember_me=False)
    log_audit(db, "auth.register", actor_id=user.id, ip_address=ip)
    db.commit()
    db.refresh(user)

    set_auth_cookies(response, raw_refresh, csrf_token, remember_me=False)
    return TokenOut(
        access_token=create_access_token(user, session_id=session.id),
        expires_in=ACCESS_TOKEN_MINUTES * 60,
        csrf_token=csrf_token,
        user=_user_summary(user),
    )


@router.post("/login", response_model=TokenOut)
def login(
    data: LoginIn,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    ip = client_ip(request)
    normalized_email = data.email.strip().lower()
    check_rate_limit(f"login:{ip}", max_requests=20, window_seconds=300)
    check_rate_limit(f"login_email:{normalized_email}", max_requests=10, window_seconds=300)

    user = db.scalar(select(User).where(User.email == normalized_email))
    # Generic authentication error to avoid account enumeration
    if not user or user.deleted_at is not None or not verify_password(data.password, user.password_hash):
        log_audit(db, "auth.login_failed", actor_id=user.id if user else None, ip_address=ip)
        db.commit()
        raise HTTPException(status_code=401, detail="Incorrect email or password")

    if user.is_suspended:
        raise HTTPException(
            status_code=403,
            detail="Your account has been suspended. Please contact support.",
        )

    # Allow automatic reactivation if user previously deactivated their account
    if not user.is_active and user.deactivated_at is not None:
        user.is_active = True
        user.deactivated_at = None
        log_audit(db, "auth.account_reactivated", actor_id=user.id, ip_address=ip)

    user.last_active_at = utcnow()
    session, raw_refresh, csrf_token = create_auth_session(
        db, user, request=request, remember_me=data.remember_me
    )
    log_audit(db, "auth.login", actor_id=user.id, ip_address=ip)
    db.commit()
    db.refresh(user)

    set_auth_cookies(response, raw_refresh, csrf_token, remember_me=data.remember_me)
    return TokenOut(
        access_token=create_access_token(user, session_id=session.id),
        expires_in=ACCESS_TOKEN_MINUTES * 60,
        csrf_token=csrf_token,
        user=_user_summary(user),
    )


@router.get("/csrf")
def get_csrf_token(request: Request):
    """
    Expose the current session's double-submit CSRF token to CORS-allowed origins.
    Enables seamless session refresh across separate frontend/backend domains (e.g. Vercel + Render)
    where document.cookie on the frontend domain cannot read backend-scoped cookies.
    """
    verify_origin_allowed(request)
    return {"csrf_token": request.cookies.get(CSRF_COOKIE_NAME)}


@router.post("/refresh", response_model=TokenOut)
def refresh_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    verify_csrf_header(request)
    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    if not raw_refresh:
        raise HTTPException(status_code=401, detail="No refresh session")

    token_hash = hash_token(raw_refresh)
    session = db.scalar(select(AuthSession).where(AuthSession.refresh_token_hash == token_hash))
    if not session:
        clear_auth_cookies(response)
        raise HTTPException(status_code=401, detail="Invalid refresh session")

    # Reuse detection: if an already-revoked token is replayed, revoke the entire family
    if session.revoked_at is not None:
        revoke_session_family(db, session.family_id)
        log_audit(db, "auth.refresh_reuse_detected", actor_id=session.user_id, ip_address=client_ip(request))
        db.commit()
        clear_auth_cookies(response)
        raise HTTPException(status_code=401, detail="Session compromised. Please log in again.")

    if session.expires_at < utcnow():
        session.revoked_at = utcnow()
        db.commit()
        clear_auth_cookies(response)
        raise HTTPException(status_code=401, detail="Session expired")

    user = db.get(User, session.user_id)
    if not user or not user.is_active or user.is_suspended or user.deleted_at is not None:
        session.revoked_at = utcnow()
        db.commit()
        clear_auth_cookies(response)
        raise HTTPException(status_code=401, detail="Account unavailable")

    # Rotate refresh token
    session.revoked_at = utcnow()
    new_session, new_raw_refresh, new_csrf = create_auth_session(
        db,
        user,
        request=request,
        remember_me=session.remember_me,
        family_id=session.family_id,
    )
    user.last_active_at = utcnow()
    db.commit()
    db.refresh(user)

    set_auth_cookies(response, new_raw_refresh, new_csrf, remember_me=session.remember_me)
    return TokenOut(
        access_token=create_access_token(user, session_id=new_session.id),
        expires_in=ACCESS_TOKEN_MINUTES * 60,
        csrf_token=new_csrf,
        user=_user_summary(user),
    )


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    current_sid: str | None = Depends(get_current_session_id),
    db: Session = Depends(get_db),
):
    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    if raw_refresh:
        verify_csrf_header(request)
        session = db.scalar(
            select(AuthSession).where(AuthSession.refresh_token_hash == hash_token(raw_refresh))
        )
        if session and session.revoked_at is None:
            session.revoked_at = utcnow()
            log_audit(db, "auth.logout", actor_id=session.user_id, ip_address=client_ip(request))
            db.commit()
    elif current_sid:
        session = db.get(AuthSession, current_sid)
        if session and session.revoked_at is None:
            session.revoked_at = utcnow()
            log_audit(db, "auth.logout", actor_id=session.user_id, ip_address=client_ip(request))
            db.commit()
    clear_auth_cookies(response)
    return {"message": "Logged out successfully"}


@router.post("/logout-all")
def logout_all_devices(
    request: Request,
    response: Response,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    count = revoke_all_user_sessions(db, user.id)
    log_audit(
        db,
        "auth.logout_all",
        actor_id=user.id,
        ip_address=client_ip(request),
        metadata={"revoked_sessions": count},
    )
    db.commit()
    clear_auth_cookies(response)
    return {"message": "Logged out from all devices", "revoked_sessions": count}


@router.get("/me")
def get_auth_me(user: User = Depends(get_current_user)):
    return _user_summary(user)


@router.get("/sessions")
def list_sessions(
    user: User = Depends(get_current_user),
    current_sid: str | None = Depends(get_current_session_id),
    db: Session = Depends(get_db),
):
    now = utcnow()
    sessions = db.scalars(
        select(AuthSession)
        .where(
            AuthSession.user_id == user.id,
            AuthSession.revoked_at.is_(None),
            AuthSession.expires_at > now,
        )
        .order_by(AuthSession.last_used_at.desc())
    ).all()
    return [
        {
            "id": s.id,
            "user_agent": s.user_agent or "Unknown device",
            "ip_address": s.ip_address or "Unknown",
            "remember_me": s.remember_me,
            "created_at": s.created_at,
            "last_used_at": s.last_used_at,
            "expires_at": s.expires_at,
            "is_current": s.id == current_sid,
        }
        for s in sessions
    ]


@router.delete("/sessions/{session_id}")
def revoke_specific_session(
    session_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = db.get(AuthSession, session_id)
    if not session or session.user_id != user.id:
        raise HTTPException(status_code=404, detail="Session not found")
    session.revoked_at = utcnow()
    log_audit(db, "auth.session_revoked", actor_id=user.id, target_type="session", target_id=session_id)
    db.commit()
    return {"message": "Session revoked"}


@router.post("/verify-email")
def verify_email(data: VerifyEmailIn, db: Session = Depends(get_db)):
    record = db.scalar(
        select(EmailVerificationToken).where(
            EmailVerificationToken.token_hash == hash_token(data.token)
        )
    )
    if not record or record.used_at is not None or record.expires_at < utcnow():
        raise HTTPException(status_code=400, detail="Invalid or expired verification link")

    user = db.get(User, record.user_id)
    if not user or user.deleted_at is not None:
        raise HTTPException(status_code=400, detail="Account unavailable")

    now = utcnow()
    record.used_at = now
    user.email_verified = True
    user.email_verified_at = now
    log_audit(db, "auth.email_verified", actor_id=user.id)
    db.commit()
    return {"message": "Email verified successfully"}


@router.post("/resend-verification")
def resend_verification(
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    check_rate_limit(f"resend_verify:{user.id}", max_requests=5, window_seconds=600)
    if user.email_verified:
        return {"message": "Your email address is already verified."}
    _issue_verification_email(db, user)
    db.commit()
    return {"message": "Verification email sent."}


@router.post("/forgot-password")
def forgot_password(
    data: ForgotPasswordIn,
    request: Request,
    db: Session = Depends(get_db),
):
    ip = client_ip(request)
    check_rate_limit(f"forgot:{ip}", max_requests=8, window_seconds=300)
    normalized = data.email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized))

    # Always return a generic message to prevent account enumeration
    if user and user.deleted_at is None and not user.is_suspended:
        raw_token = generate_secure_token(32)
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=hash_token(raw_token),
                expires_at=utcnow() + timedelta(hours=PASSWORD_RESET_TOKEN_HOURS),
            )
        )
        reset_url = f"{FRONTEND_URL}/reset-password?token={raw_token}"
        send_email(
            to=user.email,
            subject="Reset your HomieGo password",
            body_text=(
                f"We received a request to reset your HomieGo password.\n\n"
                f"Reset your password here:\n{reset_url}\n\n"
                f"This link expires in {PASSWORD_RESET_TOKEN_HOURS} hours. "
                f"If you did not request this, you can safely ignore this email."
            ),
        )
        log_audit(db, "auth.password_reset_requested", actor_id=user.id, ip_address=ip)
        db.commit()

    return {
        "message": "If an account exists for that email, a password reset link has been sent."
    }


@router.post("/reset-password")
def reset_password(
    data: ResetPasswordIn,
    request: Request,
    db: Session = Depends(get_db),
):
    pw_errors = validate_password_strength(data.new_password)
    if pw_errors:
        raise HTTPException(status_code=422, detail=" ".join(pw_errors))

    record = db.scalar(
        select(PasswordResetToken).where(
            PasswordResetToken.token_hash == hash_token(data.token)
        )
    )
    if not record or record.used_at is not None or record.expires_at < utcnow():
        raise HTTPException(status_code=400, detail="Invalid or expired password reset link")

    user = db.get(User, record.user_id)
    if not user or user.deleted_at is not None:
        raise HTTPException(status_code=400, detail="Account unavailable")

    record.used_at = utcnow()
    user.password_hash = hash_password(data.new_password)
    revoke_all_user_sessions(db, user.id)
    create_notification(
        db,
        user.id,
        "security",
        "Password reset completed",
        "Your password was reset and all previous sessions were signed out.",
        link="/settings",
    )
    log_audit(db, "auth.password_reset_completed", actor_id=user.id, ip_address=client_ip(request))
    db.commit()
    return {"message": "Password reset successfully. Please sign in with your new password."}


@router.post("/change-password")
def change_password(
    data: ChangePasswordIn,
    request: Request,
    user: User = Depends(get_current_user),
    current_sid: str | None = Depends(get_current_session_id),
    db: Session = Depends(get_db),
):
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    pw_errors = validate_password_strength(data.new_password)
    if pw_errors:
        raise HTTPException(status_code=422, detail=" ".join(pw_errors))

    user.password_hash = hash_password(data.new_password)
    revoke_all_user_sessions(db, user.id, exclude_session_id=current_sid)
    create_notification(
        db,
        user.id,
        "security",
        "Password updated",
        "Your password was changed and other active sessions were signed out.",
        link="/settings",
    )
    log_audit(db, "auth.password_changed", actor_id=user.id, ip_address=client_ip(request))
    db.commit()
    return {"message": "Password changed successfully."}


@router.post("/deactivate")
def deactivate_account(
    data: AccountActionConfirmIn,
    request: Request,
    response: Response,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=400, detail="Incorrect password")

    user.is_active = False
    user.deactivated_at = utcnow()
    revoke_all_user_sessions(db, user.id)
    log_audit(
        db,
        "auth.account_deactivated",
        actor_id=user.id,
        ip_address=client_ip(request),
        metadata={"reason": data.reason or ""},
    )
    db.commit()
    clear_auth_cookies(response)
    return {"message": "Account deactivated. Sign in again anytime to reactivate."}


@router.post("/delete-account")
def delete_account(
    data: AccountActionConfirmIn,
    request: Request,
    response: Response,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Permanently delete personal account data while anonymizing user identity
    so shared household financial records (expenses/settlements) remain balanced and intact.
    """
    if not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=400, detail="Incorrect password")

    now = utcnow()
    user.is_active = False
    user.deleted_at = now
    user.email = f"deleted-{user.id}@anonymized.example.com"
    user.password_hash = hash_password(generate_secure_token(32))
    if user.profile:
        user.profile.first_name = "Former"
        user.profile.last_name = "Member"
        user.profile.avatar_url = None
        user.profile.age = None
        user.profile.date_of_birth = None
        user.profile.occupation = None
        user.profile.bio = None
        user.profile.preferences = {}
    if user.settings:
        user.settings.discovery_visible = False
        user.settings.profile_visibility = "hidden"

    revoke_all_user_sessions(db, user.id)
    log_audit(
        db,
        "auth.account_deleted",
        actor_id=user.id,
        ip_address=client_ip(request),
        metadata={"reason": data.reason or ""},
    )
    db.commit()
    clear_auth_cookies(response)
    return {
        "message": "Your account has been permanently deleted and anonymized. Shared household financial history has been preserved without your personal details."
    }
