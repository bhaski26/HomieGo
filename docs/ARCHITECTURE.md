# HomieGo — System Architecture

HomieGo is engineered as a modular full-stack SaaS monolith designed for clarity, reliability, and straightforward deployment.

## High-Level Architecture

```mermaid
flowchart LR
    Browser["React 19 + Vite SPA\n(TanStack Query, React Router, RHF + Zod)"]
    API["FastAPI Backend\n(Modular Domain Routers + WebSockets)"]
    DB[("SQLite (Dev) /\nPostgreSQL 16 (Prod)")]
    Storage["Storage Abstraction\n(Local FS / S3-Compatible)"]
    Mail["Email Service\n(Dev Outbox / SMTP)"]

    Browser -- "HTTPS REST + HttpOnly Cookie + CSRF" --> API
    Browser <-- "Authenticated WebSocket (/ws/messages)" --> API
    API -- "SQLAlchemy 2.x + Alembic" --> DB
    API -- "Sanitized Images & Private Receipts" --> Storage
    API -- "Verify / Reset / Alerts" --> Mail
```

## Backend Modular Structure

- `backend/app/core/`: Environment config with fail-safe production checks (`config.py`), Argon2 + JWT + refresh-rotation + CSRF + RBAC (`security.py`), sliding-window rate limiting (`rate_limit.py`), Pillow EXIF-stripping local/S3 storage (`storage.py`), and Dev/SMTP mail abstraction (`email.py`).
- `backend/app/models.py`: 33 normalized SQLAlchemy 2.x tables with explicit foreign keys, unique constraints, check constraints, and indexes.
- `backend/app/services/`: Deterministic compatibility engine (`compatibility.py`), integer-minor-unit financial split & debt simplification engine (`services/expenses.py`), idempotent recurring chore generator (`services/chores.py`), preference-aware notifications (`services/notifications.py`), and bidirectional user blocking (`services/blocks.py`).
- `backend/app/routers/`: Dedicated routers for `auth`, `profiles`, `discovery`, `properties`, `connections`, `messaging`, `households`, `expenses`, `household_ops`, `notifications`, `safety`, and `admin`.

## Frontend Modular Structure

- `src/services/api.js`: Centralized API client keeping short-lived access tokens strictly in memory, automatically refreshing via `HttpOnly` cookie + `X-CSRF-Token`, with clean typed namespaces per domain.
- `src/context/`: `AuthContext` (session bootstrap, role flags, theme sync) and `ToastContext` (accessible status toasts).
- `src/layouts/`: `PublicLayout` (marketing + legal + auth) and `AppLayout` (collapsible desktop sidebar, topbar notification bell & profile dropdown, mobile bottom navigation bar).
- `src/pages/`: Code-split with `React.lazy` per route (`public/`, `auth/`, `app/`).

## Explainable Compatibility Engine

The compatibility score in `backend/app/compatibility.py` is 100% deterministic (never claiming AI):

| Category | Weight |
|---|---|
| Lifestyle | 20% |
| Cleanliness | 15% |
| Sleeping schedule | 15% |
| Financial expectations | 15% |
| Food preferences | 10% |
| Social & guests | 10% |
| Work habits | 10% |
| Personal boundaries | 5% |

- **Missing preferences** are excluded from both numerator and denominator (never penalized and never rewarded as matches).
- **Dealbreakers** (`*_priority == "dealbreaker"`) on either side yield `0` for that category and populate explicit dealbreaker warnings.
- **Flexible priorities** soften non-matching differences (`80%` when both flexible).
- **Confidence & display capping**: Completeness measures jointly populated categories (`0–100%`). When fewer than 50% of categories are comparable, `display_score` is capped at `85%` and marked `confidence: "low"` so sparse profiles never display a misleading 100% match.

## Financial Precision & Debt Simplification

- All monetary values are stored in `Numeric(12, 2)` (`Decimal`) and calculated in integer minor currency units (paise/cents).
- **Splits**: Supports `equal`, `exact`, `percentage` (must sum to `100.00%`), and `shares`. Remainders are allocated deterministically (sorted by fractional part / `user_id`), guaranteeing `sum(splits) == expense.amount`.
- **Balances**: Each member's net balance equals `(total_paid - total_share) + (settled_out - settled_in)`.
- **Simplified Settlements**: A greedy creditor/debtor matcher produces the minimum number of manual transfers needed to zero all household balances.
