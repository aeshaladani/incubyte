# Deployment Notes

This guide outlines deploying the Event Ticket Booking System to managed PostgreSQL (Neon or Render Postgres), a Node.js backend host (Render or Fly.io), and Vercel for the React SPA.

---

## 1. PostgreSQL Database (Neon or Render Postgres)

1. Provision a PostgreSQL 16+ database (on Neon, use the `production` branch).
2. Copy **both** connection strings if using Neon:
   - **Pooled (`-pooler`) connection string** → `DATABASE_URL` (used by the Express API at runtime)
   - **Direct (unpooled) connection string** → `DATABASE_URL_UNPOOLED` (used by Prisma CLI for migrations)
   - _(If using a non-pooled provider like Render Postgres, set both `DATABASE_URL` and `DATABASE_URL_UNPOOLED` to the same connection string with `?sslmode=require`.)_

---

## 2. Backend API (Render or Fly.io)

Use the **repository root** (`.`) as the service root directory so npm workspaces resolve cleanly.

### Environment Variables

Set the following environment variables on the backend service:

- `NODE_ENV=production`
- `PORT=3000` (or platform-injected `PORT`)
- `DATABASE_URL=<pooled-postgres-connection-string>`
- `DATABASE_URL_UNPOOLED=<direct-postgres-connection-string>`
- `JWT_SECRET=<random-64-char-secret>`
- `JWT_EXPIRES_IN=1h`
- `CORS_ORIGIN=https://<your-vercel-app>.vercel.app` (exact origin, no trailing slash)
- `ADMIN_EMAIL=<admin-email>`
- `ADMIN_PASSWORD=<strong-admin-password>`

### Exact Build, Migration & Start Commands

- **Build Command:**

  ```bash
  npm ci --include=dev && npm --workspace=backend run prisma:generate && npm --workspace=backend run build
  ```

  > `--include=dev` is required when `NODE_ENV=production` is set during build so `typescript` and `prisma` CLI (`devDependencies`) are installed.

- **Pre-Deploy / Release Command (Migrations):**

  ```bash
  npx --workspace=backend prisma migrate deploy
  ```

  > Always run `prisma migrate deploy` (never `prisma migrate dev`) in production so schema migrations and SQL `CHECK` constraints apply cleanly and idempotently before traffic switches to the new release.

- **Seed Admin Account (Initial Setup / Idempotent Release Step):**

  ```bash
  npm --workspace=backend run seed:admin
  ```

- **Start Command:**

  ```bash
  npm --workspace=backend run start
  ```

- **Health Check Path:** `/api/health` (`GET /api/health` returns `200 { "status": "ok" }`).

---

## 3. Frontend SPA (Vercel)

`vercel.json` at the repository root is preconfigured for the monorepo workspace layout:

1. Import the repository into Vercel and keep **Root Directory** as `.` (repository root).
2. Build settings (automatically read from [vercel.json](../vercel.json)):
   - **Install Command:** `npm ci`
   - **Build Command:** `npm --workspace=frontend run build`
   - **Output Directory:** `frontend/dist`
3. Set Environment Variable:
   - `VITE_API_URL=https://<your-backend-domain>` (no trailing slash)
4. Client-side routes (`/login`, `/register`, `/bookings`, `/admin`) rewrite cleanly to `/index.html`.
5. After Vercel assigns the production domain, verify `CORS_ORIGIN` on the backend exactly matches the Vercel origin (`https://...vercel.app`).
