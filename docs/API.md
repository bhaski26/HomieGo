# HomieGo — API Reference

Interactive OpenAPI documentation is available at `http://localhost:8000/docs` when running the backend locally.

## Authentication & Sessions

- Access tokens are short-lived Bearer JWTs (default 30 min) kept in SPA memory.
- Refresh tokens are opaque 40-byte secrets stored SHA-256 hashed in `auth_sessions`, delivered in `HttpOnly` cookies, and rotated on every `/auth/refresh` call with reuse detection.
- Cookie-authenticated endpoints (`/auth/refresh`, `/auth/logout`) require the double-submit `X-CSRF-Token` header matching the `homiego_csrf` cookie.

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Register user + profile + settings + verification email |
| POST | `/auth/login` | Public | Authenticate user, issue access token & HttpOnly refresh cookie |
| POST | `/auth/refresh` | Cookie + CSRF | Rotate refresh token & issue new access token |
| POST | `/auth/logout` | Cookie + CSRF | Revoke current refresh session |
| POST | `/auth/logout-all` | Bearer | Revoke all active sessions for the user |
| GET | `/auth/me` | Bearer | Current authenticated user summary |
| GET/DELETE | `/auth/sessions`, `/auth/sessions/{id}` | Bearer | List or revoke individual active sessions |
| POST | `/auth/verify-email` | Public | Verify email with single-use token |
| POST | `/auth/resend-verification` | Bearer | Re-issue email verification token |
| POST | `/auth/forgot-password` | Public | Request password reset (enumeration-safe) |
| POST | `/auth/reset-password` | Public | Reset password & revoke all sessions |
| POST | `/auth/change-password` | Bearer | Change password & revoke other sessions |
| POST | `/auth/deactivate` | Bearer | Reversible account deactivation (password confirmed) |
| POST | `/auth/delete-account` | Bearer | Permanent account deletion & financial anonymization |

## Profiles, Dashboard & Settings

| Method | Endpoint | Purpose |
|---|---|---|
| GET/PUT/PATCH | `/profiles/me` | Retrieve or update authenticated user's profile & onboarding |
| GET | `/profiles/me/completeness` | Profile completeness percentage & missing fields |
| POST | `/profiles/me/avatar` | Upload sanitized profile photograph |
| GET | `/profiles/{user_id}` | Privacy-enforced public profile with compatibility & relationship state |
| GET/PUT | `/settings` | Privacy, notification, appearance, and regional settings |
| GET | `/dashboard` | Real DB-backed personalized user dashboard |
| GET | `/account/activity` | User-facing connection/property/household/expense history |
| GET | `/account/security-activity` | User's own auth security events |
| GET | `/account/export` | Personal data JSON export (never includes other users' private data) |

## Discovery, Properties & Connections

- `GET /discover` — Search, filter (city, neighbourhood, budget, move-in, type, food, smoking, pets, cleanliness, sleep, work, min compatibility), sort, paginate.
- `GET /compatibility/{other_user_id}` — Detailed deterministic breakdown.
- `GET/POST/DELETE /saved/profiles/{user_id}` — Manage saved roommate profiles.
- `GET/POST /properties`, `GET /properties/mine`, `GET /properties/saved`, `GET /properties/recently-viewed`, `GET/PATCH/DELETE /properties/{id}`, `POST/DELETE /properties/{id}/images`, `POST/DELETE /properties/{id}/save`, `POST /properties/{id}/inquire`.
- `GET /connections`, `POST /connections/{recipient_id}`, `POST /connections/{id}/accept`, `POST /connections/{id}/decline`, `POST /connections/{id}/cancel`, `DELETE /connections/{id}`.

## Real-Time Messaging

- `GET /conversations`, `POST /conversations/with/{user_id}`, `GET/POST /conversations/{id}/messages`, `POST /conversations/{id}/read`.
- `WS /ws/messages?token=<access_token>` — Live message delivery, typing indicators, and read receipts.

## Households, Expenses, Chores, Bills & Lists

- `GET/POST /households`, `GET/PATCH /households/{id}`, `POST /households/{id}/photo`, `POST /households/{id}/archive`.
- `GET/POST/DELETE /households/{id}/invitations`, `POST /households/join`, `PATCH/DELETE /households/{id}/members/{uid}`, `POST /households/{id}/leave`, `POST /households/{id}/transfer-ownership`.
- `GET/POST /households/{id}/expenses`, `PUT/DELETE /households/{id}/expenses/{exp_id}`, `POST/GET /households/{id}/expenses/{exp_id}/receipt`, `GET /households/{id}/balances`, `GET/POST /households/{id}/settlements`, `GET /households/{id}/expenses/export.csv`.
- `GET/POST/PATCH/DELETE /households/{id}/chores`, `GET/POST/DELETE /households/{id}/bills`, `POST /households/{id}/bills/{bill_id}/pay`, `GET /households/{id}/shopping-list`, `POST/PATCH/DELETE /households/{id}/shopping-list/items`, `GET/POST/PATCH/DELETE /households/{id}/announcements`.

## Notifications, Safety & Administration

- `GET /notifications`, `POST /notifications/{id}/read`, `POST /notifications/read-all`.
- `GET/POST/DELETE /blocks`, `POST /reports`, `GET /reports/mine`, `POST /contact`.
- Admin-only (`role == "admin"`): `GET /admin/stats`, `GET /admin/users`, `POST /admin/users/{id}/suspend`, `POST /admin/users/{id}/restore`, `GET/PATCH /admin/reports`, `GET/PATCH /admin/properties`, `GET /admin/audit-logs`, `GET /admin/contact-messages`.
- Health: `GET /health`, `GET /ready`.
