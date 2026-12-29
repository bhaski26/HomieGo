# HomieGo — Production Deployment Guide

No external production infrastructure has been provisioned from this workspace. Follow the verified configurations below when ready to deploy publicly.

## Recommended Cloud Stack

1. **Frontend (Static SPA)**: Vercel (configured via `vercel.json`)
   - Build command: `npm run build`
   - Output directory: `dist`
   - Environment variables:
     - `VITE_API_URL=https://api.yourdomain.com`
     - `VITE_DEMO_MODE=false`
2. **Backend (FastAPI + WebSockets)**: Render or Railway (configured via `render.yaml` and `backend/Dockerfile`)
   - Build command: `pip install -r requirements.txt`
   - Start command: `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Health check path: `/health` (readiness: `/ready`)
3. **Database**: Managed PostgreSQL 16 (Neon, Render Postgres, Supabase Postgres, or AWS RDS)
   - Set `DATABASE_URL=postgresql+psycopg://USER:PASS@HOST:5432/DBNAME?sslmode=require`
4. **Object Storage**: S3-compatible bucket (AWS S3 / Cloudflare R2)
   - Set `STORAGE_BACKEND=s3`, `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT_URL`, `S3_PUBLIC_BASE_URL` and install `boto3`.
5. **Transactional Email**: SMTP provider (Resend SMTP, Postmark, Amazon SES)
   - Set `EMAIL_BACKEND=smtp`, `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_USE_TLS=true`.

## Mandatory Production Environment Variables

HomieGo fails fast at startup when `ENVIRONMENT=production` if required production settings are insecure:

- `ENVIRONMENT=production`
- `SECRET_KEY` — cryptographically random string, >= 32 characters
- `DATABASE_URL` — PostgreSQL URL (SQLite rejected in production)
- `CORS_ORIGINS` — exact frontend origins (no `*` wildcard)
- `FRONTEND_URL` — public frontend HTTPS URL
- `API_BASE_URL` — public backend HTTPS URL
- `COOKIE_SECURE=true`
- `COOKIE_SAMESITE=none` (if frontend and backend are on different domains; use `lax` if same-site subdomains)
- `AUTO_CREATE_TABLES=false`

## Docker Compose Deployment

```bash
docker compose up --build -d
```

This launches PostgreSQL 16, runs `alembic upgrade head` automatically, starts FastAPI on `:8000`, and serves the built React SPA via Nginx on `:8080`.

## Bootstrapping a Platform Administrator

Public admin registration is strictly blocked. Create an administrator explicitly via CLI:

```bash
cd backend
python -m app.cli create-admin --email admin@yourdomain.com --password "StrongUniquePassword!23" --first-name Admin
```

## Backup & Recovery

- **PostgreSQL**: Schedule automated daily `pg_dump --format=custom` snapshots and verify periodic restore drills into staging.
- **SQLite (local)**: Copy `backend/homiego.db` before running schema upgrades.
