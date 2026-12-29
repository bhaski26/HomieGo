# HomieGo — Testing Strategy & Commands

All automated tests run against isolated temporary databases and never modify `backend/homiego.db`.

## 1. Backend Unit & Integration Tests (Pytest)

Covers compatibility weighting/dealbreakers/confidence, Decimal expense splitting/rounding/debt simplification, recurring chore dates, full auth lifecycle (register, verify, refresh rotation, CSRF, password reset, logout), privacy enforcement, blocking, connections state transitions, conversation authorization, property ownership, household isolation, settlements, bills without duplication, admin RBAC, reports, contact form, and account anonymization.

```bash
cd backend
..\.venv\Scripts\python.exe -m pytest -v
..\.venv\Scripts\ruff.exe check app tests
```

## 2. Frontend Unit & Component Tests (Vitest + React Testing Library)

Covers currency/label formatters, password strength evaluation, `CompatibilityCard` dealbreaker & deterministic wording, `EmptyState`, `ErrorBoundary`, Landing page, protected route & admin route redirects, Signup form validation, Login API error rendering, draft legal notice, and 404 fallback.

```bash
npm run lint
npm test
npm run build
```

## 3. End-to-End Browser Verification (Playwright)

Exercises the complete two-user journey across a live FastAPI backend, isolated migrated SQLite database, and built Vite frontend:
- Landing page -> Register User A -> 5-step onboarding -> Register User B -> Onboarding -> Discover User B -> View compatibility breakdown -> Connect -> Accept & exchange messages -> Create/discover/save property -> Create household -> Invite & join -> Shared expense split -> Balance & manual settlement -> Create & complete chore -> Notifications -> Dark/Light settings -> Logout & re-login persistence -> Admin unauthorized redirect -> Mobile `390×844` responsive overflow check -> Zero runtime console errors.

```bash
powershell -ExecutionPolicy Bypass -File scripts/run-e2e.ps1
```
