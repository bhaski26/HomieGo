<p align="center">
  <img src="favicon.svg" alt="HomieGo Logo" width="68" height="68" />
</p>

<h1 align="center">HomieGo</h1>
<p align="center"><strong>Find your people. Make yourself at home.</strong></p>
<p align="center">
  An end-to-end full-stack SaaS platform for roommate discovery, explainable compatibility matching, shared accommodation listings, real-time messaging, and household management.
</p>

---

## Problem Statement & Solution

Finding compatible flatmates and running a shared apartment typically means juggling unorganized social listings, guesswork about lifestyle habits, scattered chat threads, and error-prone spreadsheets for rent, utilities, and chores.

**HomieGo** unifies the complete shared-living lifecycle into one calm workspace:

`Discover → Match → Connect → Communicate → Find a home → Move in → Manage household → Share expenses`

Optimized initially for **Bengaluru, India** (with INR defaults and 10 curated neighbourhoods) while designed cleanly for multi-currency, multi-timezone international expansion.

## Core Features

- **Complete Authentication & Account Security**: Signup with live password strength checks, Argon2id password hashing, short-lived in-memory JWT access tokens, SHA-256 hashed `HttpOnly` refresh cookies with rotation & reuse detection, double-submit CSRF protection, email verification, password reset, active session management, logout all devices, reversible deactivation, and permanent anonymized deletion.
- **5-Step Onboarding Wizard**: Personal info + avatar upload (18+ enforcement), accommodation requirements, lifestyle habits, shared living expectations with flexible vs. dealbreaker priorities, and completeness review.
- **Deterministic Roommate Compatibility Engine**: Transparent weighted scoring across 8 daily living categories (`lifestyle`, `cleanliness`, `sleeping`, `financial`, `food`, `social`, `work`, `boundaries`) with explicit dealbreaker alerts, missing-data fairness, and confidence indicators—never claiming AI where deterministic logic is used.
- **Roommate Discovery & Public Profiles**: Full search, multi-facet filtering, sorting, pagination, saved profiles, relationship states, and server-enforced privacy controls (age, online status, last active, visibility).
- **Connections & Real-Time Messaging**: Intro requests with accept/decline/cancel/remove state machine and authenticated FastAPI WebSocket messaging with typing indicators, read receipts, and automatic reconnect.
- **Shared Accommodation Marketplace**: Create, edit, publish/unpublish/archive/occupy listings across shared apartments, private rooms, shared rooms, flatmate vacancies, PGs, and studios, with photo uploads, saved listings, recently viewed history, and owner inquiries.
- **Household Workspace**: Create households, issue revocable time-limited invite codes, assign owner/admin/member roles, transfer ownership, and archive households.
- **Decimal-Exact Shared Expenses & Settlements**: Split expenses equally, by exact amounts, percentages, or shares using integer minor currency units (`Decimal`, zero floating-point drift), greedy settlement simplification, manual settlement recording, category charts, private receipt uploads, and CSV export.
- **Chores, Recurring Bills & Shared Lists**: Idempotent recurring chore generation, participation tracking, monthly bill reminders linked to single expenses without duplication, shared shopping lists, and pinned household notices.
- **Trust, Safety & Admin Moderation**: Bidirectional user blocking, user/property/message reporting, safety guidance, CLI-bootstrapped admin console (`python -m app.cli create-admin`), account suspension/restoration, listing moderation, and audit logging.

## Application Screenshots

| Public Landing Page | Personalized Dashboard |
|---|---|
| ![HomieGo Landing](docs/screenshots/01-landing.png) | ![HomieGo Dashboard](docs/screenshots/02-dashboard.png) |

| Explainable Compatibility Breakdown | Shared Expenses & Simplified Settlements |
|---|---|
| ![Compatibility](docs/screenshots/04-compatibility-profile.png) | ![Expenses](docs/screenshots/07-expenses.png) |

| Account Settings (Dark Mode) | Mobile Responsive Dashboard (390px) |
|---|---|
| ![Dark Settings](docs/screenshots/09-settings-dark.png) | ![Mobile Dashboard](docs/screenshots/10-mobile-dashboard.png) |

## Technology Stack

- **Frontend**: React 19, Vite 6, React Router 7, TanStack Query 5, React Hook Form + Zod, Lucide Icons, Recharts, responsive Light/Dark CSS design system (Indigo `#6366F1` & Teal `#14B8A6`, Inter typography).
- **Backend**: Python 3.12+, FastAPI, SQLAlchemy 2.x, Pydantic v2, Alembic, PyJWT, `pwdlib[argon2]`, Pillow, WebSockets.
- **Database**: SQLite (local dev) & PostgreSQL 16 (production via `psycopg[binary]`).
- **Testing & CI**: Pytest + HTTPX, Vitest + React Testing Library, Playwright E2E, Ruff, ESLint, GitHub Actions, Docker & Docker Compose.

## Architecture Overview

```mermaid
flowchart LR
    UI["React 19 + Vite SPA"] -->|REST + HttpOnly Cookie + CSRF| API["FastAPI Modular Monolith"]
    UI <-->|WebSockets /ws/messages| API
    API -->|SQLAlchemy 2.x + Alembic| DB[("SQLite / PostgreSQL 16")]
    API --> Storage["Local / S3 Storage"]
    API --> Mail["Dev / SMTP Email"]
```

Detailed guides:
- [Architecture & Algorithms](docs/ARCHITECTURE.md)
- [API Reference](docs/API.md)
- [Database Schema & Migrations](docs/DATABASE.md)
- [Security Controls](docs/SECURITY.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Testing Guide](docs/TESTING.md)
- [Demo Walkthrough](docs/DEMO.md)
- [Known Limitations](docs/KNOWN_LIMITATIONS.md)
- [Portfolio & Launch Kit](docs/PORTFOLIO_KIT.md)

## Local Development Setup

### Prerequisites
- Node.js 20+ and npm
- Python 3.12+ (tested on Python 3.14.6 on Windows and Python 3.12 in CI/Docker)

### 1. Install Dependencies
```bash
npm install

python -m venv .venv
# Windows:
.venv\Scripts\pip install -r backend/requirements.txt
# macOS / Linux:
# source .venv/bin/activate && pip install -r backend/requirements.txt
```

### 2. Configure Environment Files
```bash
copy .env.example .env.local
copy backend\.env.example backend\.env
```

### 3. Run Database Migrations & Seed Bengaluru Demo Data
```bash
cd backend
..\.venv\Scripts\python.exe -m alembic upgrade head
..\.venv\Scripts\python.exe -m app.seed
```

### 4. Start Backend & Frontend
Option A — One-command Windows launcher:
```powershell
powershell -ExecutionPolicy Bypass -File scripts\dev.ps1
```

Option B — Two terminals:
```bash
# Terminal 1 (Backend on http://localhost:8000, Swagger at /docs)
cd backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000

# Terminal 2 (Frontend on http://localhost:5173)
npm run start
```

### Local Demo Credentials (Seeded Fictional Accounts Only)
- Email: `aanya@demo.homiego.example.com` (or `arjun@demo.homiego.example.com`, `meera@demo.homiego.example.com`)
- Password: `DemoPass123!` (configurable via `DEMO_USER_PASSWORD`)
- Bootstrap a local admin explicitly via CLI:
  ```bash
  cd backend
  ..\.venv\Scripts\python.exe -m app.cli create-admin --email admin@example.com --password "AdminStrongPass123!" --first-name Admin
  ```

## Running Tests & Quality Checks

```bash
# Backend lint + unit & integration tests (isolated temp DB)
cd backend
..\.venv\Scripts\ruff.exe check app tests
..\.venv\Scripts\python.exe -m pytest -v

# Frontend lint + Vitest unit/component tests + production build
cd ..
npm run lint
npm test
npm run build

# Full two-user Playwright End-to-End browser suite
powershell -ExecutionPolicy Bypass -File scripts\run-e2e.ps1
```

## Docker Quickstart (Full Stack with PostgreSQL 16)

```bash
docker compose up --build
```

## Project Structure

```text
HomieGo/
├── backend/
│   ├── alembic/versions/       # Safe versioned migrations (0001_initial, 0002_full_platform_schema)
│   ├── app/
│   │   ├── core/               # config, security, rate_limit, storage, email
│   │   ├── routers/            # 12 dedicated FastAPI routers
│   │   ├── services/           # expenses, chores, notifications, blocks
│   │   ├── compatibility.py    # Weighted deterministic compatibility engine
│   │   ├── models.py           # 33 normalized SQLAlchemy 2.x tables
│   │   ├── schemas.py          # Pydantic v2 contracts
│   │   ├── seed.py             # Deterministic Bengaluru demo seeder
│   │   ├── cli.py              # Explicit admin bootstrap CLI
│   │   └── main.py             # FastAPI app, lifespan, security middleware
│   ├── tests/                  # Pytest unit & integration suites
│   └── Dockerfile
├── src/
│   ├── components/             # Logo, Modal, CompatibilityCard, ReportModal, ErrorBoundary
│   ├── context/                # AuthContext, ToastContext
│   ├── layouts/                # PublicLayout, AppLayout (desktop sidebar + mobile nav)
│   ├── pages/                  # public/, auth/, app/ (code-split via React.lazy)
│   ├── services/api.js         # In-memory JWT + auto refresh + CSRF API client
│   ├── styles/design-system.css
│   └── test/                   # Vitest + React Testing Library suite
├── e2e/                        # Playwright full two-user journey tests
├── docs/                       # Architecture, API, DB, Security, Deployment, Screenshots
├── scripts/                    # dev.ps1 and run-e2e.ps1
├── .github/workflows/ci.yml    # GitHub Actions CI pipeline
├── docker-compose.yml
├── render.yaml
└── vercel.json
```

## Known Limitations & Future Roadmap

See [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) for transparent disclosures (draft legal terms requiring owner review, external SMTP/S3 credentials required for cloud production, manual off-platform settlements, and Redis scaling for multi-replica deployments).

## License

MIT License (see repository license or update prior to commercial distribution).
