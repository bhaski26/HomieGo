import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")

ENVIRONMENT = os.getenv("ENVIRONMENT", "development").lower()
APP_NAME = os.getenv("APP_NAME", "HomieGo")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
API_BASE_URL = os.getenv("API_BASE_URL", "http://localhost:8000").rstrip("/")

DEFAULT_DEV_SECRET = "development-only-change-me"
SECRET_KEY = os.getenv("SECRET_KEY", DEFAULT_DEV_SECRET)

ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES = int(os.getenv("ACCESS_TOKEN_MINUTES", "30"))
REFRESH_TOKEN_DAYS = int(os.getenv("REFRESH_TOKEN_DAYS", "14"))
REFRESH_TOKEN_REMEMBER_DAYS = int(os.getenv("REFRESH_TOKEN_REMEMBER_DAYS", "30"))
EMAIL_VERIFY_TOKEN_HOURS = int(os.getenv("EMAIL_VERIFY_TOKEN_HOURS", "24"))
PASSWORD_RESET_TOKEN_HOURS = int(os.getenv("PASSWORD_RESET_TOKEN_HOURS", "2"))

COOKIE_SECURE = os.getenv(
    "COOKIE_SECURE",
    "true" if ENVIRONMENT == "production" else "false",
).lower() == "true"
COOKIE_SAMESITE = os.getenv("COOKIE_SAMESITE", "lax").lower()
COOKIE_DOMAIN = os.getenv("COOKIE_DOMAIN") or None
REFRESH_COOKIE_NAME = "homiego_refresh"
CSRF_COOKIE_NAME = "homiego_csrf"

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

# Storage configuration
STORAGE_BACKEND = os.getenv("STORAGE_BACKEND", "local").lower()  # local | s3
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", str(BASE_DIR / "uploads"))).resolve()
MAX_IMAGE_SIZE_BYTES = int(os.getenv("MAX_IMAGE_SIZE_BYTES", str(5 * 1024 * 1024)))
MAX_RECEIPT_SIZE_BYTES = int(os.getenv("MAX_RECEIPT_SIZE_BYTES", str(8 * 1024 * 1024)))
S3_BUCKET = os.getenv("S3_BUCKET", "")
S3_REGION = os.getenv("S3_REGION", "ap-south-1")
S3_ENDPOINT_URL = os.getenv("S3_ENDPOINT_URL", "")
S3_PUBLIC_BASE_URL = os.getenv("S3_PUBLIC_BASE_URL", "")

# Email configuration
EMAIL_BACKEND = os.getenv("EMAIL_BACKEND", "dev").lower()  # dev | smtp
EMAIL_FROM = os.getenv("EMAIL_FROM", "no-reply@homiego.local")
SMTP_HOST = os.getenv("SMTP_HOST", "")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_USE_TLS = os.getenv("SMTP_USE_TLS", "true").lower() == "true"

# Rate limiting
RATE_LIMIT_ENABLED = os.getenv("RATE_LIMIT_ENABLED", "true").lower() == "true"
AUTH_RATE_LIMIT_MAX = int(os.getenv("AUTH_RATE_LIMIT_MAX", "15"))
AUTH_RATE_LIMIT_WINDOW_SECONDS = int(os.getenv("AUTH_RATE_LIMIT_WINDOW_SECONDS", "300"))

# Database startup safeguard
AUTO_CREATE_TABLES = os.getenv("AUTO_CREATE_TABLES", "false").lower() == "true"


def validate_production_settings() -> None:
    """Fail safely when required production secrets or configs are missing."""
    if ENVIRONMENT != "production":
        return
    errors: list[str] = []
    if not SECRET_KEY or SECRET_KEY == DEFAULT_DEV_SECRET or len(SECRET_KEY) < 32:
        errors.append("SECRET_KEY must be a strong random string (>=32 chars) in production.")
    db_url = os.getenv("DATABASE_URL", "")
    if not db_url or db_url.startswith("sqlite"):
        errors.append("DATABASE_URL must point to PostgreSQL in production.")
    if "*" in CORS_ORIGINS:
        errors.append("CORS_ORIGINS cannot contain wildcard '*' when credentials are enabled.")
    if COOKIE_SAMESITE == "none" and not COOKIE_SECURE:
        errors.append("COOKIE_SECURE must be true when COOKIE_SAMESITE=none.")
    if errors:
        raise RuntimeError("Invalid production configuration: " + " ".join(errors))
