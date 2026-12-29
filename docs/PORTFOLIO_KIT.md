# HomieGo — Portfolio & Launch Kit

All claims below correspond strictly to implemented, tested features in this repository.

## Elevator Pitch
**HomieGo** (*Find your people. Make yourself at home.*) is a full-stack SaaS platform that covers the entire shared-living lifecycle—from deterministic roommate compatibility matching and shared accommodation discovery to real-time messaging, decimal-exact expense splitting, recurring chores, and bill management.

## Technical Project Summary
Architected as a modular full-stack platform with a React 19 + Vite SPA frontend (React Router, TanStack Query, React Hook Form + Zod, Recharts, responsive Light/Dark design system) backed by a FastAPI + SQLAlchemy 2.x + Alembic REST and WebSocket API. Key engineering highlights include Argon2id authentication with HttpOnly refresh-token rotation, reuse detection, and double-submit CSRF protection; a deterministic 8-category roommate compatibility engine with dealbreaker & coverage handling; integer-minor-unit financial split calculations with greedy debt simplification; idempotent recurring chore generation; privacy-enforced discovery and bidirectional blocking; role-based admin moderation; Docker + GitHub Actions CI; and automated Pytest, Vitest, and Playwright E2E coverage.

## Three Résumé Bullet Points
- Engineered **HomieGo**, an end-to-end roommate discovery and household management SaaS using React 19, FastAPI, SQLAlchemy 2.x, Alembic, and WebSockets across 33 normalized database tables and 12 domain routers.
- Designed a deterministic 8-category roommate compatibility engine (with dealbreaker detection and coverage confidence) and a minor-currency-unit expense splitting & greedy debt-simplification engine supporting equal, exact, percentage, and share splits with CSV export.
- Implemented defense-in-depth security including Argon2 hashing, HttpOnly refresh-token rotation with reuse detection, double-submit CSRF, rate limiting, Pillow EXIF-stripping uploads, and automated Pytest, Vitest, and Playwright E2E test suites in GitHub Actions CI.

## LinkedIn Launch Post Draft
> Moving into a shared apartment shouldn't mean juggling scattered listing groups, awkward roommate guesswork, and messy expense spreadsheets.
>
> Over the past build cycle, I engineered **HomieGo** — a full-stack shared-living web app built with React, Vite, FastAPI, SQLAlchemy 2.x, Alembic, and WebSockets.
>
> What's inside:
> - Transparent, deterministic roommate compatibility across 8 everyday living categories (with explicit dealbreakers & data-coverage confidence — no black-box "AI" claims)
> - Shared accommodation marketplace with Bengaluru neighbourhood filtering, saved listings, and owner inquiries
> - Connection workflows & real-time WebSocket messaging with typing indicators and read receipts
> - Household workspaces with revocable invite codes, recurring chores, monthly bill reminders, shared shopping lists, and pinned notices
> - Decimal-exact expense splitting (equal, exact, percentage, shares), simplified settlement suggestions, category charts, and CSV export
> - Security-first auth (Argon2, HttpOnly refresh token rotation with reuse detection, CSRF protection, rate limiting) and role-based moderation
>
> Verified with Pytest, Vitest, and full two-user Playwright end-to-end browser tests.
>
> Repo: https://github.com/bhaski26/HomieGo
>
> #FullStack #FastAPI #React #Python #SoftwareEngineering #WebDevelopment

## 60–90 Second Demo Video Script
- **0:00–0:12 (Hook & Landing)**: Open HomieGo landing page. "Finding a roommate and running a shared flat usually takes five different apps. HomieGo combines the whole journey in one workspace."
- **0:12–0:28 (Onboarding & Discovery)**: Show `/discover` filtered to Bengaluru neighbourhoods and click a profile to display the 8-category deterministic Compatibility Card with dealbreaker and confidence indicators.
- **0:28–0:44 (Connections & Real-Time Chat)**: Accept a connection request and send a real-time WebSocket message.
- **0:44–1:02 (Properties & Household)**: Browse Bengaluru listings, then open the Household workspace to show recurring chores, bills, and shared shopping lists.
- **1:02–1:22 (Expenses & Settlements)**: Open `/expenses`, add an expense, highlight the category chart and simplified settlement suggestion, record a manual settlement, and show Dark Mode in Settings.
- **1:22–1:30 (Close)**: "Built with React, FastAPI, SQLAlchemy, and full automated E2E tests. Find your people. Make yourself at home."

## Extended Technical Walkthrough Script (5 Minutes)
1. **Architecture & Database (`docs/ARCHITECTURE.md`, `0002_full_platform_schema.py`)**: Explain the modular FastAPI router layout, 33 normalized tables, and safe Alembic migration preserving existing data.
2. **Auth & Security (`core/security.py`)**: Walk through short-lived in-memory access tokens, SHA-256 hashed HttpOnly refresh cookies, token-family reuse revocation, and double-submit CSRF.
3. **Compatibility & Financial Engines (`compatibility.py`, `services/expenses.py`)**: Demonstrate why sparse profiles are confidence-capped and why minor-unit integer arithmetic eliminates floating-point drift.
4. **Live Two-User E2E & CI (`.github/workflows/ci.yml`, `e2e/full-journey.spec.js`)**: Show Pytest, Vitest, ESLint, Ruff, and Playwright verifying the entire multi-user lifecycle.

## Pull Request Description Template
**Title**: `feat: transform HomieGo into a complete production-ready full-stack SaaS platform`

**Summary**
- Expanded backend into a modular FastAPI platform with 12 domain routers, 33 normalized SQLAlchemy 2.x tables, and idempotent Alembic migration `0002_full_platform_schema`.
- Upgraded frontend from single-file vanilla JS demo to a code-split React 19 + Vite SaaS application with TanStack Query, React Router, React Hook Form + Zod, Recharts, Light/Dark accessible design system, and real backend integration across every page.
- Added Argon2 + HttpOnly refresh rotation + CSRF + rate limiting, deterministic compatibility engine, Decimal-exact expense splitting & simplified settlements, real-time WebSocket chat, chores/bills/lists, reporting/blocking, admin moderation console, deterministic Bengaluru demo seeder, Docker/Compose, GitHub Actions CI, documentation, and full Pytest + Vitest + Playwright E2E test suites.
