import argparse
import sys
from sqlalchemy import select

from .core.security import hash_password, log_audit, validate_password_strength
from .database import SessionLocal, utcnow
from .models import Profile, User, UserSettings


def create_admin(email: str, password: str, first_name: str) -> int:
    errors = validate_password_strength(password)
    if errors:
        print("Error: " + " ".join(errors), file=sys.stderr)
        return 1

    db = SessionLocal()
    try:
        normalized = email.strip().lower()
        existing = db.scalar(select(User).where(User.email == normalized))
        if existing:
            existing.role = "admin"
            existing.is_active = True
            existing.is_suspended = False
            existing.email_verified = True
            log_audit(db, "cli.admin_promoted", actor_id=existing.id, target_type="user", target_id=existing.id)
            db.commit()
            print(f"Promoted existing user {normalized} to administrator.")
            return 0

        now = utcnow()
        admin = User(
            email=normalized,
            password_hash=hash_password(password),
            role="admin",
            is_active=True,
            email_verified=True,
            email_verified_at=now,
            terms_accepted_at=now,
            privacy_accepted_at=now,
        )
        db.add(admin)
        db.flush()
        db.add(Profile(user_id=admin.id, first_name=first_name.strip(), city="Bengaluru", onboarding_completed=True))
        db.add(UserSettings(user_id=admin.id, discovery_visible=False, profile_visibility="hidden"))
        log_audit(db, "cli.admin_created", actor_id=admin.id, target_type="user", target_id=admin.id)
        db.commit()
        print(f"Created administrator account: {normalized}")
        return 0
    finally:
        db.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="HomieGo administrative CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    admin_cmd = sub.add_parser("create-admin", help="Create or promote a platform administrator")
    admin_cmd.add_argument("--email", required=True)
    admin_cmd.add_argument("--password", required=True)
    admin_cmd.add_argument("--first-name", default="Admin")

    args = parser.parse_args()
    if args.command == "create-admin":
        sys.exit(create_admin(args.email, args.password, args.first_name))


if __name__ == "__main__":
    main()
