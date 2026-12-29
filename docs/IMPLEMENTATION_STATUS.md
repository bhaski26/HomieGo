# HomieGo — Implementation Status Tracker

Last updated: 2026-12-29  
Active branch: `feat/homiego-production-platform`  
Baseline commit: `dac8346` (`merge: integrate authentication, compatibility and profile management`)

## Audit Findings (Phase 1)

- **Backend**: FastAPI + SQLAlchemy 2.x + Alembic (`0001_initial` uses `Base.metadata.create_all`) + Argon2 (`pwdlib`) + PyJWT. Existing endpoints: `/health`, `/auth/register`, `/auth/login`, `/profiles/me`, `/discover`, `/compatibility/{other_user_id}`, `/properties` (GET/POST), `/connections/{recipient_id}` (POST), `/conversations/{id}/messages` (POST), `/households` (POST), `/households/{id}/expenses` (POST, hardcoded `/ 3`). Baseline pytest: 7 passed.
- **Database**: `backend/homiego.db` backed up to `backend/homiego_backup_audit.db` before schema migrations. Currently has 10 tables including `alembic_version` at `0001_initial` and 1 existing user (`testuser@example.com`).
- **Frontend**: Currently vanilla JavaScript in `src/app.js` with hardcoded demo arrays and `localStorage` persistence; only `vite` in `package.json`. Upgrading to modular React + Vite + React Router + TanStack Query + React Hook Form + Zod + Lucide icons connected to the real FastAPI backend.

## Module Status Matrix

| Module / Feature | Overall Status | Frontend | Backend | Database | Tests | Browser Verification | Commit | Notes / Remaining Work |
|---|---|---|---|---|---|---|---|---|
| 1. Repo audit, DB backup & migrations | In progress | Not started | In progress | In progress | Implemented | Not started | — | Backup complete; versioned migration `0002_full_platform_schema` next |
| 2. Authentication & Session Security | Not started | Not started | Not started | Not started | Not started | Not started | — | HttpOnly refresh rotation, CSRF, rate limit, verify, reset, logout all |
| 3. Onboarding Wizard (5 steps) | Not started | Not started | Not started | Not started | Not started | Not started | — | Personal, accommodation, lifestyle, shared living, review |
| 4. Personalized Dashboard | Not started | Not started | Not started | Not started | Not started | Not started | — | Real DB aggregation, empty states, quick actions |
| 5. Roommate Discovery & Filters | Not started | Not started | Not started | Not started | Not started | Not started | — | Search, filters, sorting, pagination, privacy, saved |
| 6. Compatibility Engine | In progress | Not started | In progress | Implemented | Implemented | Not started | `dac8346` | Expand weights, flexible/dealbreaker, coverage, explanations |
| 7. Roommate Profile Detail | Not started | Not started | Not started | Not started | Not started | Not started | — | Privacy-enforced public view, relationship states, actions |
| 8. Connection Management | Not started | Not started | Not started | Not started | Not started | Not started | — | Incoming/outgoing/accepted, state machine, notifications |
| 9. Real-Time Messaging | Not started | Not started | Not started | Not started | Not started | Not started | — | FastAPI WebSockets, reconnect, read receipts, typing, history |
| 10. Property Marketplace & Listings | Not started | Not started | Not started | Not started | Not started | Not started | — | CRUD, publish/unpublish/archive, gallery, inquiries, saved |
| 11. Household Workspace | Not started | Not started | Not started | Not started | Not started | Not started | — | Create, invite tokens, roles, transfer ownership, archive |
| 12. Shared Expenses & Settlements | Not started | Not started | Not started | Not started | Not started | Not started | — | Equal/exact/percent/share splits, Decimal, balances, CSV |
| 13. Chores, Bills, Announcements, Lists | Not started | Not started | Not started | Not started | Not started | Not started | — | Recurring chores, bill tracking, pinned notices, shopping list |
| 14. Notifications & Preferences | Not started | Not started | Not started | Not started | Not started | Not started | — | Bell, dropdown, page, deep links, read state |
| 15. Account Settings & Data Export | Not started | Not started | Not started | Not started | Not started | Not started | — | Profile, prefs, security, privacy, theme, regional, deactivate/delete |
| 16. Trust, Safety, Reports & Blocking | Not started | Not started | Not started | Not started | Not started | Not started | — | Block enforcement across app, report workflow, safety guide |
| 17. Admin Moderation Dashboard | Not started | Not started | Not started | Not started | Not started | Not started | — | RBAC, CLI bootstrap, stats, user suspend/restore, reports, audit |
| 18. Public Pages & Design System | Not started | Not started | Not started | Not started | Not started | Not started | — | Indigo/Teal system, SVG logo, landing, legal drafts, contact |
| 19. File Storage & Email Services | Not started | Not started | Not started | Not started | Not started | Not started | — | Local + S3-compatible storage; Dev + SMTP email backend |
| 20. Demo Seed, QA, E2E, CI/CD & Docs | Not started | Not started | Not started | Not started | Not started | Not started | — | Deterministic seed, pytest, Vitest, Playwright, Docker, Actions |
