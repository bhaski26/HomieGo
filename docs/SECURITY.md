# HomieGo — Security Architecture & Review

## Controls Implemented

- **Password Security**: Argon2id password hashing via `pwdlib[argon2]`; strict password strength enforcement (>=10 chars, upper, lower, digit, special char) on both frontend and backend.
- **Session & Token Hardening**:
  - Short-lived JWT access tokens (30 min) kept exclusively in browser memory (never `localStorage`).
  - Opaque refresh tokens hashed with SHA-256 in `auth_sessions` and delivered in `HttpOnly` cookies.
  - Refresh token rotation with **reuse detection**: replaying an already-rotated token immediately revokes the entire token family.
  - Double-submit CSRF protection (`X-CSRF-Token` header matching `homiego_csrf` cookie) on cookie-authenticated endpoints.
  - Session listing, individual session revocation, and Logout All Devices.
- **Account Enumeration & Brute-Force Protection**:
  - Generic authentication error messages on login and forgot-password endpoints.
  - Sliding-window rate limiting on login (by IP and email), signup, forgot-password, resend verification, and public contact form.
- **Authorization & IDOR Prevention**:
  - Every private resource checks ownership, conversation membership, or active household membership on the backend.
  - Platform administration is strictly guarded by `require_admin` (`role == "admin"`) with CLI-only admin bootstrap.
  - Bidirectional blocking prevents blocked users from viewing profiles, discovering each other, connecting, or messaging.
- **Privacy Enforcement**:
  - Public profiles and discovery endpoints never expose user emails, phone numbers, password hashes, or exact street addresses.
  - User-controlled visibility flags (`profile_visibility`, `discovery_visible`, `show_age`, `show_online_status`, `show_last_active`) are enforced server-side.
  - Personal data export includes only the authenticated user's own data.
- **Upload Validation**:
  - Strict MIME + Pillow image verification, EXIF/GPS metadata stripping, automatic resizing, UUID filenames, and size limits (5 MB images, 8 MB receipts).
  - Expense receipts are stored in `private/receipts` (outside the `/uploads/public` mount) and served exclusively via an authenticated household-member endpoint.
- **HTTP Security Headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `X-Request-Id`, and `Strict-Transport-Security` in production.
- **Production Fail-Safe**: Startup aborts cleanly if `ENVIRONMENT=production` with a weak/default `SECRET_KEY`, SQLite URL, or wildcard CORS.
