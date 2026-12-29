# HomieGo — Architectural Decisions Log

## ADR-001: Frontend Stack Modernization (React 19 + Vite)
- **Context**: The existing repository had a single-file vanilla JavaScript prototype (`src/app.js`) using `localStorage` and hardcoded arrays, while the product specification calls for a production SaaS application with React, Vite, React Router, TanStack Query, React Hook Form, Zod, Lucide icons, and charts.
- **Decision**: Upgrade the Vite project in place to React 19 with React Router v7, TanStack Query v5, React Hook Form + Zod validation, Lucide React icons, Recharts for expense/admin analytics, and a clean CSS design-token stylesheet implementing HomieGo's Indigo (`#6366F1`) + Teal (`#14B8A6`) light/dark accessible palette with Inter typography.
- **Rationale**: Keeps the existing Vite root layout and `npm run start` / `npm run build` commands intact while delivering maintainable modular architecture, accessible UI primitives, server-state caching, and full Vitest + Playwright testability.

## ADR-002: Backend Modular Monolith Architecture
- **Context**: `backend/app/main.py` contained almost all routes inline, with minimal models and hardcoded `/ 3` expense division.
- **Decision**: Refactor `backend/app/` into `core/` (config, security, rate_limit, email, storage, logging), `models/` (normalized SQLAlchemy 2.x models), `schemas/` (Pydantic v2 contracts), `services/` (compatibility, expenses, households, notifications, auth), and `routers/` (dedicated router per domain).
- **Rationale**: Matches project scale cleanly without microservice overhead while maintaining strict ownership/membership authorization, transaction safety, and clear OpenAPI documentation.

## ADR-003: Alembic Versioned Migrations Preserving `0001_initial`
- **Context**: The existing local `backend/homiego.db` is stamped at `0001_initial` (which used `Base.metadata.create_all`) and contains existing data.
- **Decision**: Keep `0001_initial` intact for historical compatibility (updating it only safely if needed? No — leave `0001_initial` untouched so already-applied history is never rewritten!), back up `homiego.db` to `homiego_backup_audit.db`, and add explicit DDL versioned migration `0002_full_platform_schema.py` using Alembic `op.create_table` and `batch_alter_table` (for SQLite + PostgreSQL compatibility) that cleanly upgrades BOTH fresh databases (when `0001_initial` runs first or clean migration chain) AND the existing `homiego.db`! Wait: note that `0001_initial` calls `Base.metadata.create_all()`, which on a fresh DB creates ALL current tables in `Base.metadata`! To handle both fresh DBs and existing DBs idempotently without rewriting `0001_initial`, `0002_full_platform_schema.py` will inspect `sa.inspect(bind)` to add only missing tables/columns/indexes via explicit Alembic DDL operations, and we remove `Base.metadata.create_all(engine)` from production startup (gating it strictly behind explicit opt-in or Alembic migrations).
- **Rationale**: Guarantees zero data loss on the existing local SQLite DB, works on fresh SQLite and PostgreSQL databases, and adheres strictly to safe migration practices.

## ADR-004: Financial Precision with Decimal & Deterministic Rounding
- **Context**: Existing expense endpoint divided `amount / 3` using naive division.
- **Decision**: Store monetary amounts in `Numeric(12, 2)` (`Decimal`) and compute all splits (equal, exact, percentage, shares) in integer minor units (paise/cents, 100 units per currency unit) with deterministic remainder distribution (sorted by participant user ID) so `sum(splits) == expense.amount` holds with zero drift. Implement greedy debt simplification for household settlements.
- **Rationale**: Eliminates floating-point rounding bugs and guarantees auditable, reproducible household balances.

## ADR-005: Authentication & Session Security
- **Context**: Existing auth issued 24h access tokens stored in `sessionStorage` with no refresh rotation, revocation, CSRF protection, rate limiting, email verification, or password reset.
- **Decision**: Issue short-lived JWT access tokens (default 15 minutes) kept in memory on the frontend, paired with opaque cryptographically random refresh tokens stored hashed (SHA-256) in `auth_sessions` and delivered via `HttpOnly`, `SameSite=Lax` (configurable `Secure` in production) cookies, plus a double-submit CSRF token header (`X-CSRF-Token`) on cookie-authenticated state-changing endpoints (`/auth/refresh`, `/auth/logout`). Rotate refresh tokens on every refresh and revoke the entire session family if token reuse is detected. Support login/auth IP+email rate limiting, email verification tokens, password reset tokens, logout all devices, and explicit admin bootstrap CLI (`python -m app.cli create-admin`).
- **Rationale**: Strong defense-in-depth aligned with OWASP ASVS without blocking local HTTP development (`localhost:5173` -> `localhost:8000`).

## ADR-006: Privacy, Safety & Trust Guarantees
- **Context**: Shared living apps carry high interpersonal safety risk.
- **Decision**: Never expose user emails, private settings, exact residential addresses, or blocked users in discovery/public endpoints. Enforce blocking bidirectionally across discovery, profile viewing, connection requests, and messaging. Never show fake "verified" badges or fabricated metrics; mark legal policies explicitly as drafts requiring owner review; mark demo data explicitly as fictional.
- **Rationale**: Meets strict product ethics, security, and privacy requirements.
