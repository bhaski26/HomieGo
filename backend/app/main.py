from contextlib import asynccontextmanager
import logging
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from .core.config import (
    AUTO_CREATE_TABLES,
    CORS_ORIGINS,
    ENVIRONMENT,
    UPLOAD_DIR,
    validate_production_settings,
)
from .core.storage import ensure_upload_dirs
from .database import Base, engine
from .routers import (
    admin,
    auth,
    connections,
    discovery,
    expenses,
    household_ops,
    households,
    messaging,
    notifications,
    profiles,
    properties,
    safety,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("homiego")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    validate_production_settings()
    ensure_upload_dirs()
    # Production relies on Alembic migrations; AUTO_CREATE_TABLES is strictly opt-in for local/test convenience
    if AUTO_CREATE_TABLES and ENVIRONMENT != "production":
        Base.metadata.create_all(engine)
    yield


app = FastAPI(
    title="HomieGo API",
    description="Roommate discovery, shared accommodation marketplace, and household management API.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-CSRF-Token", "X-Request-Id"],
)


@app.middleware("http")
async def security_headers_and_request_id(request: Request, call_next):
    req_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
    response = await call_next(request)
    response.headers["X-Request-Id"] = req_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if ENVIRONMENT == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


# Mount ONLY public uploaded images — private receipts live under UPLOAD_DIR/private and are served via authorized endpoint
ensure_upload_dirs()
app.mount(
    "/uploads/public",
    StaticFiles(directory=str(UPLOAD_DIR / "public")),
    name="public_uploads",
)

# Register all domain routers
app.include_router(auth.router)
app.include_router(profiles.router)
app.include_router(discovery.router)
app.include_router(properties.router)
app.include_router(connections.router)
app.include_router(messaging.router)
app.include_router(households.router)
app.include_router(expenses.router)
app.include_router(household_ops.router)
app.include_router(notifications.router)
app.include_router(safety.router)
app.include_router(admin.router)


@app.get("/health", tags=["Health"])
def health():
    return {"status": "ok", "environment": ENVIRONMENT, "version": "2.0.0"}


@app.get("/ready", tags=["Health"])
def readiness():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status": "ready"}
