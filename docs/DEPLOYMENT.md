# Deployment Notes

This guide outlines deploying the Event Ticket Booking System to managed PostgreSQL (Neon or Render Postgres), a Node.js backend host (Render or Fly.io), and Vercel for the React SPA.

---

## 1. PostgreSQL Database (Neon or Render Postgres)

1. Provision a PostgreSQL 16 database.
2. Copy the pooled/direct connection string (include `?sslmode=require` if required by the provider).
3. Keep `DATABASE_URL` secret in your backend host's environment variables.

---

## 2. Backend API (Render or Fly.io)

### Environment Variables

Set the following environment variables on the backend service:

- `NODE_ENV=production`
- `PORT=3000` (or platform-injected `PORT`)
- `DATABASE_URL=<managed-postgres-connection-string>`
- `JWT_SECRET=<random-64-char-secret>`
- `JWT_EXPIRES_IN=1h`
- `CORS_ORIGIN=https://<your-vercel-app>.vercel.app`
- `ADMIN_EMAIL=<admin-email>`
- `ADMIN_PASSWORD=<strong-admin-password>`

### Build & Migration Commands

- **Install & Build:**
  ```bash
  npm ci
  npm --workspace=backend run prisma:generate
  npm --workspace=backend run build
  ```
- **Run Migrations on Deploy (Pre-Deploy / Release Command):**
  ```bash
  npx --workspace=backend prisma migrate deploy
  ```
  > Always run `prisma migrate deploy` (never `prisma migrate dev`) in production so schema migrations and `CHECK` constraints apply cleanly and idempotently before traffic switches to the new release.
- **Seed Admin Account (One-Time or Idempotent Release Step):**
  ```bash
  npm --workspace=backend run seed:admin
  ```
- **Start Command:**
  ```bash
  npm --workspace=backend run start
  ```
- **Health Check Path:** `GET /api/health` (returns `200 { "status": "ok" }`).

---

## 3. Frontend SPA (Vercel)

1. Import the repository into Vercel and set the **Root Directory** to `frontend` (or build from root with workspace output `frontend/dist`).
2. Set build settings:
   - **Build Command:** `npm run build` (from `frontend/`) or `npm --workspace=frontend run build` (from repo root)
   - **Output Directory:** `dist`
3. Set Environment Variable:
   - `VITE_API_URL=https://<your-backend-domain>` (no trailing slash)
4. `frontend/vercel.json` is already configured with a catch-all rewrite to `/index.html` so React Router client-side routes (`/login`, `/bookings`, `/admin`) work on direct page reloads.
5. After Vercel assigns the production domain, verify `CORS_ORIGIN` on the backend exactly matches the Vercel origin (`https://...vercel.app`).
