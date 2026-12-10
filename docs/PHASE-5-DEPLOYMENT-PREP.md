# Production Deployment Prep (Phase 5) — No Deployment

Status: **Prepared locally / NOT deployed**. No hosting accounts created, no public URL published, no production services connected, no production migrations run.

## Scope (Phase 5 only)
- Prepare production env/config/docs for web + backend.
- Preserve native mobile behavior, auth (native Bearer/SecureStore + web cookies/CSRF), RBAC, payments/webhooks, uploads, privacy.
- Did NOT start Phase 6. Did NOT deploy.

## 1) Production environment configuration

### Backend (`backend/.env.example` updated; real secrets never committed)
Required (production): `NODE_ENV=production`, `PORT` (platform-provided OK), `DATABASE_URL` (**PostgreSQL only**), `CORS_ORIGIN` (exact HTTPS frontend origin(s), comma-separated, no `*`), `TRUST_PROXY` (`1` typical behind Render/Railway), `COOKIE_SECURE` (`auto`/`true`), `COOKIE_SAMESITE` (`lax` default; `none` only for true cross-site + HTTPS), `COOKIE_DOMAIN` (only if shared parent domain; else unset), `JWT_SECRET` (32+ chars, high entropy, non-placeholder), Cloudinary (`CLOUDINARY_*`), email (`EMAIL_PROVIDER=resend`/configured provider, `EMAIL_FROM`, `RESEND_API_KEY` as needed, HTTPS `PASSWORD_RESET_URL_BASE`/`EMAIL_VERIFICATION_URL_BASE`), Flutterwave (`FLUTTERWAVE_*`, webhook secret hash, plan IDs, redirect URL as configured), logging (`LOG_LEVEL`). `JWT_REFRESH_SECRET` is optional (refresh tokens are random hashed tokens).
- **No real secrets committed.** `.env` files are gitignored; only `.env.example` updated with safe placeholders/descriptions.
- Production validation (`backend/src/config/env.ts`) now also rejects: wildcard/non-HTTPS `CORS_ORIGIN`, and `COOKIE_SECURE=false` in production. Existing checks still reject SQLite DB URLs in production, dev placeholders, missing/weak secrets, HTTP reset/verify URLs, etc.

### Frontend (Expo / Vercel static web export)
- `EXPO_PUBLIC_API_URL` = production backend HTTPS base URL including `/api/v1` (e.g. `https://api.yourdomain.com/api/v1`).
- `EXPO_PUBLIC_APP_ENV=production`.
- `EXPO_PUBLIC_FLUTTERWAVE_PUBLIC_KEY` = Flutterwave **public** key only (safe for client). **Never** put Flutterwave secret/encryption/webhook secrets or backend secrets in frontend env.
- Native dev remains supported (`localhost` / `10.0.2.2` / LAN IP) when not in production.
- Runtime guard added (`mobile/src/config/env.ts`): production build fails fast if `EXPO_PUBLIC_API_URL` is missing/invalid, non-HTTPS, or localhost/private-LAN.

## 2) PostgreSQL production readiness (no live DB tested)

- Prisma PostgreSQL schema: `backend/prisma/postgresql/schema.prisma` (provider `postgresql`, env `DATABASE_URL`). Mirror of SQLite schema (models/relations/constraint intent preserved).
- Migration: `backend/prisma/postgresql/migrations/20261210000000_init_postgresql_schema/migration.sql` + `migration_lock.toml` (provider postgresql). Contains the 4 custom constraints/indexes:
  - `chk_report_exclusive_target`
  - `chk_property_archive_invariant`
  - `idx_unique_active_viewing_request` (partial unique)
  - `idx_single_cover_image_per_property` (partial unique)
- No SQLite-only runtime PRAGMAs are applied to PostgreSQL (runtime is provider-aware in `backend/src/lib/prisma.ts`).
- **Safe production migration commands (run ONLY against a provisioned production PostgreSQL DB after backup/snapshot; NEVER against dev/test DB):**
  ```bash
  # From backend/ (or set working dir). Uses production DATABASE_URL from environment.
  npx prisma migrate deploy --schema prisma/postgresql/schema.prisma
  npx prisma generate --schema prisma/postgresql/schema.prisma
  ```
- **Do NOT use** `prisma migrate dev`, `db push --force-reset`, or any reset command in production. No destructive commands included.
- **Limitation:** No live PostgreSQL database was available/connected in this session, so real migration execution/connectivity was **NOT** tested. Prisma schema validation for the PostgreSQL schema **was** validated locally (see commands).

## 3) Hosting configuration (prepared, not connected)

### Frontend — Vercel (static Expo web export)
- Config file: `mobile/vercel.json` (SPA rewrite to `/index.html` for client-side routing).
- Vercel project settings (documented; set in Vercel UI):
  - Root Directory: `mobile`
  - Install Command: `npm ci` (or `npm install`)
  - Build Command: `npx expo export --platform web`
  - Output Directory: `dist`
  - Node: 18/20+ (Vercel default acceptable)
  - Env vars: `EXPO_PUBLIC_API_URL=https://<backend-domain>/api/v1`, `EXPO_PUBLIC_APP_ENV=production`, `EXPO_PUBLIC_FLUTTERWAVE_PUBLIC_KEY=<public key only>`
- Notes: no backend secrets; no localhost/LAN in production env. Public discovery is the web homepage (Phase 4).

### Backend — Render or Railway (Node/Express)
- Render blueprint: `render.yaml` (no secrets; sets env vars to `sync: false`).
- Railway config: `backend/railway.json`.
- Common settings:
  - Root Directory: `backend`
  - Install/Build: `npm ci && npm run build && npx prisma generate --schema prisma/postgresql/schema.prisma`
  - Start: `npm run start` (`node dist/server.js`)
  - Health check: `GET /api/v1/health` (returns 200 healthy / 503 unhealthy; no secrets)
  - Required env vars: see Backend section above (set real values in platform secret manager). Set `TRUST_PROXY=1` (Render/Railway), `COOKIE_SECURE=auto`, `CORS_ORIGIN=https://<frontend-domain>`.
- Domain/cookie/CORS (separate domains assumed): frontend `https://app.example.com`, backend `https://api.example.com`. Use `CORS_ORIGIN=https://app.example.com`, `COOKIE_SAMESITE=lax` (default) works for top-level navigation + same-site requests in modern setups; if you use cross-site cookie contexts requiring it, use `SameSite=None` + `Secure` + HTTPS (and re-verify). Keep `COOKIE_DOMAIN` unset for host-only cookies unless sharing a parent domain.
- No persistent local disk required for uploads (Cloudinary). DB is external PostgreSQL.

## 4) Backend production safety (verified by code/tests)
- Env validation fails fast on missing/unsafe production config (including CORS wildcard/non-https, COOKIE_SECURE=false, SQLite DB URL, weak/placeholder secrets).
- `trust proxy` explicitly configured from `TRUST_PROXY`.
- Helmet enabled; CORS restricted to configured origins (credentials enabled, explicit methods/headers incl. `X-CSRF-Token`). No wildcard origin.
- Cookies: HttpOnly access/refresh cookies, Secure in prod (`auto`), SameSite configurable, scoped paths; CSRF double-submit enforced for cookie-auth unsafe requests.
- Webhook signature verification unchanged.
- Health endpoint does not expose secrets (only status/timestamp/uptime/env/db connected). Error handler hides stack traces/details in production.

## 5) Frontend production web build
- Build command: `cd mobile && EXPO_PUBLIC_APP_ENV=production EXPO_PUBLIC_API_URL=https://api.example.com/api/v1 npx expo export --platform web` (safe; no deploy). Requires valid HTTPS API URL due to prod guard.
- Verified locally: build succeeded; output in `mobile/dist`. Bundle scan found **no** `localhost` / `127.0.0.1` / `10.0.2.2` / private LAN `192.168.*` strings. (Built JS is minified as expected.)

## 6) Tests / verification run (local)

Backend (`backend/`):
- `npm run typecheck` — PASS
- `npm run lint` — PASS (ESLintRC deprecation warning only)
- `npm test` — PASS (full suite; includes env-validation, auth cookie/CSRF, payments/webhook, security regressions)
- `npx prisma validate --schema prisma/schema.prisma` — PASS (SQLite dev schema)
- `DATABASE_URL="postgresql://user:pass@localhost:5432/house_rental?schema=public" npx prisma validate --schema prisma/postgresql/schema.prisma` — PASS

Frontend (`mobile/`):
- `npm run typecheck` — PASS
- `npm run lint` — PASS (ESLintRC deprecation warning only)
- `npm test` — PASS (21 suites, 0 failed)
- `EXPO_PUBLIC_APP_ENV=production EXPO_PUBLIC_API_URL=https://api.example.com/api/v1 npx expo export --platform web` — PASS (exported to `dist`, no localhost/private LAN strings)

## 7) Manual / not-tested (explicit)
- NOT tested: live Render/Railway/Vercel hosting, DNS, HTTPS certs, real production PostgreSQL connectivity/migration execution, real Cloudinary/Resend/Flutterwave production credentials, cross-domain cookie behavior in real browsers over deployed domains, mobile store builds.
- Vercel/Render/Railway accounts NOT created; no services connected; no deploy/publish.

## 8) Exact next steps before actual deployment (manual, requires your approval)
1. Provision production PostgreSQL (managed) and set `DATABASE_URL` (postgresql://...). Take snapshot/backup policy.
2. Provision backend host (Render/Railway) with env vars above (real secrets in platform secret manager). Set `CORS_ORIGIN` to real frontend HTTPS origin, `TRUST_PROXY=1`, `COOKIE_SECURE=auto`.
3. Run **once** against production DB: `npx prisma migrate deploy --schema prisma/postgresql/schema.prisma` (from backend; no reset). Then start service.
4. Provision Vercel project (root `mobile`) with `EXPO_PUBLIC_API_URL=https://<backend>/api/v1`, `EXPO_PUBLIC_APP_ENV=production`, public Flutterwave key; build.
5. Configure DNS/HTTPS for frontend + backend domains; confirm CORS/cookie domain/SameSite match real domain setup.
6. Smoke test on staging/production: health, register/login/refresh (web cookies+CSRF), role routing, property browse, uploads, Flutterwave webhook signature path (with real keys), CORS preflight.

**Stop point:** Phase 5 prep complete. Await explicit approval before any actual deployment / service connection / production migration / public URL.
