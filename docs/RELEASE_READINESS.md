# HomieGo — Final Release Readiness Audit Report

- **Audit Date**: 2026-12-29
- **Audited Branch**: `feat/homiego-production-platform`
- **Baseline Branch Commit**: `dac8346` (`main`)
- **Recommendation**: **READY TO MERGE INTO `main`**, with external cloud/staging steps listed in Section 8 completed before public commercial launch.

---

## 1. Executive Audit Scorecard

| Area | Check | Verdict | Verified Evidence / Scope |
|---|---|---|---|
| 1. Repository Integrity | Clean Git history, no secrets/DBs/uploads tracked | **PASS** | `git ls-files` and regex secret scan returned 0 matches for `.db`, `.sqlite`, `.env`, keys, JWTs, or `uploads/`. Only `.env.example` and `backend/.env.example` are tracked. |
| 2. Application Verification | Public landing, auth, onboarding, discovery, compatibility, connections, messaging, properties, households, expenses, chores, bills, notifications, settings, admin | **PASS** | Verified end-to-end in live Chrome via Playwright (`full-journey.spec.js` + `release-audit.spec.js`) against real FastAPI + SQLite + built Vite bundle; 0 console/page errors. |
| 3. Security Audit | Auth, refresh rotation & reuse detection, CSRF, cross-origin cookies, WS auth, IDOR, RBAC, uploads, prod deps | **PASS** | All critical/high findings fixed and regression-tested (`test_release_audit_regressions.py`). `npm audit --omit=dev` reports **0 production vulnerabilities**. |
| 4. Financial Correctness | Equal/exact/percentage/shares splits, rounding, edits, reversals, settlements, archived household & member deletion | **PASS** | Integer minor-unit (`Decimal`) arithmetic verified across unit + API integration tests; `sum(net_balance) == 0.00` holds even after member departure and account anonymization. |
| 5. Database Integrity (SQLite) | Fresh DB + safe copies of original DBs (`homiego_backup_audit.db`, `homiego_backup_before_migrations.db`) | **PASS** | All 3 upgraded cleanly via `alembic upgrade head` to `0002_full_platform_schema` (34 tables) preserving existing users. |
| 5b. Database Integrity (PostgreSQL / Docker) | Live PostgreSQL 16 migration execution | **BLOCKED (Local Env)** | `psql` and `docker` are not installed on this Windows machine. Migration DDL and `psycopg[binary]` config were statically reviewed for PG compatibility; staging verification procedure is provided below. |
| 6. Automated Quality Checks | Ruff, Pytest, ESLint, Vitest, Vite Build, Playwright E2E | **PASS** | Ruff: 0 errors; Pytest: **29/29 passed**; ESLint: 0 errors; Vitest: **13/13 passed**; Vite build: passed; Playwright E2E: **2/2 specs passed**. |
| 7. Visual & Accessibility Acceptance | Desktop (`1440px`, `1280px`), Tablet (`768px`), Mobile (`390px`, `360px`), Dark mode, keyboard modal dismiss (`Escape`), ARIA landmarks | **PASS** | Zero horizontal overflow across 360px/390px/768px; dark mode verified; semantic `banner`/`main`/`dialog` landmarks verified; duplicate mobile filter panel & stale unread message badge fixed. |
| 8. Deployment Readiness | Render, Vercel, Dockerfiles, Docker Compose, GitHub Actions CI, cross-origin cookie/CSRF/WS design | **PASS (Config Verified) / BLOCKED (Live Cloud)** | Configs validated; cross-origin CSRF bootstrap (`GET /auth/csrf`) & first-frame WS auth implemented. Live cloud deployment intentionally not executed without owner authorization & credentials. |

---

## 2. Critical & High Defects Found and Fixed During This Audit

Every defect below was discovered during the independent audit, fixed locally, and locked down with automated regression tests:

1. **[CRITICAL — Fixed] Cross-Origin Session Persistence Failure (Vercel + Render)**:
   - *Cause*: `src/services/api.js` read `homiego_csrf` solely from `document.cookie`, which browsers block across separate frontend/backend domains (`homiego.vercel.app` vs `homiego-api.onrender.com`), breaking refresh-on-reload in split-domain production.
   - *Fix*: Added `GET /auth/csrf` (strictly validated against `CORS_ORIGINS`), enforced `Origin` allowlist checks inside `verify_csrf_header()`, added fail-fast validation requiring `COOKIE_SECURE=true` whenever `COOKIE_SAMESITE=none`, and updated `src/services/api.js` to bootstrap CSRF via `GET /auth/csrf` before `/auth/refresh` and `/auth/logout`. Also added Bearer `sid` session revocation fallback to `/auth/logout`.
   - *Regression test*: `test_cross_origin_csrf_bootstrap_and_origin_enforcement` & `test_refresh_token_reuse_detection_revokes_family`.

2. **[HIGH — Fixed] WebSocket JWT Exposed in URL Query String**:
   - *Cause*: `/ws/messages?token=<JWT>` exposed Bearer tokens in URLs and reverse-proxy logs.
   - *Fix*: Upgraded `/ws/messages` to authenticate via a first JSON frame (`{"type": "auth", "token": "<JWT>"}`) with a 5-second timeout and `auth_ok` acknowledgement, and updated `src/services/api.js` & `src/pages/app/MessagesPage.jsx` accordingly.
   - *Regression test*: `test_websocket_first_frame_auth_and_rejection` + live Playwright messaging verification.

3. **[HIGH — Fixed] Production Dependency Vulnerability (`zod < 4.6.6`, GHSA-mrhx-c7xc-m3w5)**:
   - *Cause*: `zod@^3.24.2` had a high-severity memory exhaustion advisory.
   - *Fix*: Upgraded `zod` to `^4.6.7` and updated `SignupPage.jsx` schema syntax. `npm audit --omit=dev` now reports **0 vulnerabilities**. (Note: 5 dev-only advisories remain in `vitest`/`jsdom` test tooling, which are never shipped in production `dist/`.)

4. **[HIGH — Fixed] Financial, Archived Household & IDOR Edge Cases**:
   - Blocked editing already-reversed expenses (`400`) and blocked financial mutations (create/edit/reverse/settle) on archived households (`400`).
   - Allowed settling residual balances with former household members while continuing to reject non-members (`400`).
   - Guarded nullable `expense_date` in `households.py` overview for legacy pre-`0002` database rows.
   - Validated household membership when reassigning chores (`update_chore`) and assigning bills (`create_bill`).
   - Validated target existence and conversation membership in `POST /reports` so outsiders cannot forge reports against inaccessible private messages (`403`).
   - *Regression tests*: `test_financial_all_splits_edit_reversal_archive_and_deletion_reconciliation` & `test_idor_report_message_and_bill_non_member_blocked`.

5. **[MEDIUM — Fixed] Visual & UX Polish**:
   - Hid `.desktop-filters` at `<=1024px` so mobile/tablet viewports never show duplicate Discover filter panels.
   - Invalidated `["conversations"]` cache upon reading messages in `MessagesPage.jsx` so unread badges clear immediately.

---

## 3. Verified Functionality vs. Assumptions / External Limitations

### Directly Verified Locally
- Full backend unit, integration, security, WebSocket, and financial tests (**29/29 pytest**).
- Full frontend unit, component, validation, error-boundary, and route-guard tests (**13/13 Vitest**).
- Full live browser two-user journey + seeded demo login + CLI-bootstrapped admin console + keyboard accessibility + `360px`/`390px`/`768px`/`1280px`/`1440px` layouts (**2/2 Playwright specs**, 0 console/page errors).
- Alembic migrations (`0001_initial` -> `0002_full_platform_schema`) on fresh SQLite and copies of original local databases (`homiego_backup_audit.db`, `homiego_backup_before_migrations.db`).
- Clean production Vite bundle (`dist/`), Ruff lint, ESLint, and `npm audit --omit=dev` (0 vulnerabilities).

### Not Verified Locally (Require Staging / Owner Environment)
- **Live PostgreSQL 16 execution** (`docker` and `psql` are unavailable in this local Windows workstation).
- **Live SMTP email delivery** (verified locally via `EMAIL_BACKEND=dev`; production requires real SMTP host/credentials).
- **Live S3-compatible object storage** (verified locally via `STORAGE_BACKEND=local`; Render's ephemeral filesystem requires `STORAGE_BACKEND=s3` + `boto3`, or a mounted persistent disk, so uploads survive redeploys).
- **Multi-replica horizontal scaling**: Rate limiting and WebSocket connection tracking are in-process (suitable for single-instance deployment; add Redis before scaling to multiple backend instances).
- **Legal review**: Privacy Policy and Terms of Service pages are explicitly labelled as drafts requiring owner/legal review before commercial launch.

---

## 4. Reproducible Staging PostgreSQL Verification Procedure

Run this on any machine or staging server with Docker (or a managed PostgreSQL URL):

```bash
# Option A: Local Docker Compose (PostgreSQL 16 + FastAPI + Nginx SPA)
docker compose up --build -d
docker compose logs backend | grep -i alembic
curl -fsS http://localhost:8000/ready

# Option B: Managed PostgreSQL Staging URL
cd backend
export DATABASE_URL="postgresql+psycopg://USER:PASS@HOST:5432/homiego_staging?sslmode=require"
python -m alembic upgrade head
python -m app.seed
python -m pytest -v
```

Confirm:
1. `alembic upgrade head` completes with exit code `0` and stamps `0002_full_platform_schema`.
2. `GET /ready` returns `{"status": "ready"}`.
3. Cross-origin cookie refresh (`GET /auth/csrf` -> `POST /auth/refresh`) persists login across page reloads on the staging frontend domain.

---

## 5. Exact Local Startup Commands

### First-Time Setup (Windows PowerShell)
```powershell
npm install
.\.venv\Scripts\pip install -r backend\requirements.txt
Copy-Item .env.example .env.local
Copy-Item backend\.env.example backend\.env

Push-Location backend
..\.venv\Scripts\python.exe -m alembic upgrade head
..\.venv\Scripts\python.exe -m app.seed
Pop-Location
```

### Start Both Backend & Frontend
```powershell
# Single-command Windows launcher (Backend :8000 + Frontend :5173)
powershell -ExecutionPolicy Bypass -File scripts\dev.ps1
```

Or in two separate terminals:
```powershell
# Terminal 1 — FastAPI API (http://localhost:8000, Swagger at /docs)
cd backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000

# Terminal 2 — React Vite Dev Server (http://localhost:5173)
npm run start
```

---

## 6. Demo Login & Local Admin Instructions

- **Seeded Demo Accounts** (fictional local/staging data only):
  - `aanya@demo.homiego.example.com` / `DemoPass123!` (or click **Fill demo** on `/login`)
  - `arjun@demo.homiego.example.com` / `DemoPass123!`
  - `meera@demo.homiego.example.com` / `DemoPass123!`
- **Bootstrap a Local Admin Account** (never seeded publicly):
  ```powershell
  cd backend
  ..\.venv\Scripts\python.exe -m app.cli create-admin --email admin@homiego.example.com --password "AdminStrongPass123!" --first-name Admin
  ```

---

## 7. Exact Git Push & Merge Instructions (Run Only When Authorized)

```bash
# 1. Inspect commits on feature branch
git checkout feat/homiego-production-platform
git log dac8346..HEAD --oneline

# 2. Push feature branch to origin (do NOT force-push)
git push -u origin feat/homiego-production-platform

# 3. Open a Pull Request on GitHub (feat/homiego-production-platform -> main)
#    Wait for GitHub Actions CI (.github/workflows/ci.yml) to pass on both backend & frontend jobs.
#    PR template is available in docs/PORTFOLIO_KIT.md.

# 4. After PR approval (or if merging locally after CI passes):
git checkout main
git pull origin main
git merge --no-ff feat/homiego-production-platform
git push origin main
```

---

## 8. Step-by-Step Public Deployment Checklist

1. **Provision Managed PostgreSQL** (Render Postgres, Neon, or Supabase Postgres) and save the `postgresql+psycopg://...` connection string with `sslmode=require`.
2. **Provision S3-Compatible Object Storage** (AWS S3 or Cloudflare R2) for avatars, property photos, and private receipts (add `boto3` to `backend/requirements.txt` if deploying with `STORAGE_BACKEND=s3`, or attach a persistent disk at `/app/uploads` on Render).
3. **Configure Transactional Email (SMTP)** (Resend SMTP, Postmark, or SES) and set `EMAIL_BACKEND=smtp`, `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_USE_TLS=true`.
4. **Deploy Backend on Render** using `render.yaml` (`alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`) and set:
   - `ENVIRONMENT=production`
   - `SECRET_KEY` (>=32-char cryptographic random value)
   - `DATABASE_URL`
   - `FRONTEND_URL=https://<your-vercel-domain>`
   - `API_BASE_URL=https://<your-render-domain>`
   - `CORS_ORIGINS=https://<your-vercel-domain>`
   - `COOKIE_SECURE=true`
   - `COOKIE_SAMESITE=none` (for separate domains; `lax` if same-site subdomains)
   - `AUTO_CREATE_TABLES=false`
5. **Deploy Frontend on Vercel** using `vercel.json` (`npm run build`, output `dist`) with:
   - `VITE_API_URL=https://<your-render-domain>`
   - `VITE_DEMO_MODE=false`
6. **Verify Live Deployment**:
   - Check `GET https://<api>/health` and `GET https://<api>/ready`.
   - Bootstrap your production admin via CLI (`python -m app.cli create-admin ...`).
   - Test signup, email verification delivery, page reload session persistence (verifying `GET /auth/csrf` + `POST /auth/refresh`), WebSocket messaging (`wss://`), and expense splits.
   - Finalize legal review of `/privacy` and `/terms` before announcing publicly.
