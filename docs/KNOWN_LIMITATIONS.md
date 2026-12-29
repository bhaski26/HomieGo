# HomieGo — Known Limitations & Pre-Launch Checklist

This document explicitly discloses boundaries and items requiring owner action prior to public commercial launch.

1. **Legal Policies Are Drafts**: The Privacy Policy (`/privacy`) and Terms of Service (`/terms`) are working drafts clearly marked as requiring qualified legal counsel review before commercial release.
2. **Email Delivery Requires Provider Configuration**: Local development uses an in-memory/logged dev email backend (`EMAIL_BACKEND=dev`). Production email verification and password reset delivery require configuring real SMTP credentials (`EMAIL_BACKEND=smtp`).
3. **Cloud Storage Requires S3 Credentials**: Local development stores sanitized images and private receipts in `backend/uploads/`. Production multi-instance deployments should configure `STORAGE_BACKEND=s3` with `boto3` and bucket credentials.
4. **No Real Payment Processing**: Household settlements represent manual off-platform payment records (e.g. UPI or bank transfer). HomieGo does not process money, hold escrow, or verify bank transfers.
5. **No Automated Identity / Property Verification**: HomieGo does not perform government ID KYC or physical property inspections and deliberately displays no misleading "verified" badges.
6. **Single-Instance Rate Limiting & WebSockets**: The built-in sliding-window rate limiter and WebSocket connection manager operate in-process. Horizontal scaling across multiple backend replicas will require a shared Redis pub/sub and rate-limit store.
7. **PostgreSQL Verification**: Alembic migrations (`0001_initial`, `0002_full_platform_schema`) and `docker-compose.yml` are written for PostgreSQL 16 (`psycopg[binary]`) and verified on fresh & existing SQLite databases locally; Docker/PostgreSQL was not installed in this Windows workspace so live PostgreSQL execution should be verified when deploying or running `docker compose up`.
8. **Optional Enhancements Not Bundled**: Google OAuth and TOTP 2FA were kept out of mandatory scope in favor of delivering complete, tested core modules first.
