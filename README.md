# Stagepass — Event Ticket Booking System

Full-stack Event Ticket Booking System built with **Node.js, TypeScript, Express, Prisma, PostgreSQL, React, Vite, and Tailwind CSS** for the Incubyte TDD Kata ([docs/KATA.md](docs/KATA.md)).

- **Live Application URL:** _Pending deployment (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md))_

---

## Architecture & Design Decisions

### 1. Backend Layered Architecture & Dependency Inversion

- **Layers:** `routes` → `controllers` (HTTP parsing/status only) → `services` (all business rules) → `repositories` (Prisma / PostgreSQL persistence).
- **Ports & Adapters:** Services depend on TypeScript repository interfaces (`UserRepository`, `EventRepository`, `BookingRepository`) and an injected `Clock` interface (`SystemClock` in production, `FakeClock` in tests).
  - _Trade-off:_ Slightly more boilerplate than calling `prisma` directly in controllers, but enables deterministic microsecond-fast unit testing of time-boundary rules (`startsAt <= now`) without a live database.

### 2. Concurrency-Safe Booking & Cancellation

- **Booking (`POST /api/events/:id/book`):** Uses a single Prisma `$transaction` executing an atomic conditional SQL `UPDATE` (`WHERE id = $id AND seatsAvailable >= $tickets AND startsAt > $now AND deletedAt IS NULL RETURNING priceCents`), backed by a PostgreSQL `CHECK ("seatsAvailable" >= 0)` constraint. If zero rows update, the transaction inspects the row to throw `NotFoundError` (`404`), `EventStartedError` (`409`), or `SoldOutError` (`409`).
- **Cancellation (`POST /api/bookings/:id/cancel`):** Executes inside one Prisma `$transaction` using a conditional `updateMany` (`WHERE id = $id AND userId = $userId AND status = 'CONFIRMED'`), preventing concurrent double-cancellation from restoring seats twice.
  - _Trade-off:_ Conditional atomic updates avoid long-held `SELECT ... FOR UPDATE` row locks under high contention while eliminating read-then-write race conditions.

### 3. Domain Semantics, Money & Time

- **Money:** Stored and transferred exclusively as integer minor units (`priceCents`, `totalPriceCents`). Bookings snapshot `priceCents * tickets` at booking time so later event price edits never alter historical bookings.
- **Time:** Stored in UTC (`TIMESTAMPTZ(3)`), evaluated against injected UTC `Clock`, and formatted in the browser's local timezone on the frontend.
- **Soft Delete:** `DELETE /api/events/:id` sets `deletedAt` so cancelled listings disappear from upcoming searches while preserving user booking records and historical summaries.
- **Role Security:** Public registration (`POST /api/auth/register`) strictly hardcodes `role: "USER"` server-side. `ADMIN` accounts are provisioned solely via the idempotent `seed:admin` script reading `ADMIN_EMAIL` and `ADMIN_PASSWORD` from environment variables.

### 4. Frontend SPA Architecture

- **Stack:** React 19, TypeScript (strict), Tailwind CSS v4, React Router v7, TanStack Query v5.
- **Auth & Cache Consistency:** `apiClient` attaches Bearer JWTs from `AuthContext` (`localStorage`), maps backend `{ error: { code, message, details? } }` errors into `ApiClientError`, and triggers a central logout on `401`. Booking and cancellation mutations invalidate `["events"]`, `["events-search"]`, and `["bookings", "me"]` so seat counts and booking status remain synchronized.

---

## Local Setup

### Prerequisites

- Node.js 24+ and npm 11+
- Docker & Docker Compose (or PostgreSQL 16 instances on ports `5432` and `5433`)

### 1. Environment & Dependencies

```bash
cp .env.example .env
npm install
```

### 2. Start Databases & Apply Migrations

```bash
docker compose up -d
npm --workspace=backend run prisma:generate
npx --workspace=backend prisma migrate deploy
```

### 3. Seed an Admin User

Ensure `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set in `.env`, then run:

```bash
npm --workspace=backend run seed:admin
```

### 4. Run Backend & Frontend Locally

In two terminals from the repository root:

```bash
# Terminal 1 — Backend API (http://localhost:3000)
npm --workspace=backend run dev

# Terminal 2 — Frontend SPA (http://localhost:5173, proxies /api to :3000)
npm --workspace=frontend run dev
```

---

## API Reference

All routes except `/api/health`, `/api/auth/register`, and `/api/auth/login` require `Authorization: Bearer <jwt>`. Errors follow `{ "error": { "code": string, "message": string, "details"?: any } }`.

| Method   | Endpoint                    | Access  | Description                                                                                       | Status Codes                             |
| -------- | --------------------------- | ------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `GET`    | `/api/health`               | Public  | Liveness probe (`{ "status": "ok" }`)                                                             | `200`                                    |
| `POST`   | `/api/auth/register`        | Public  | Register `USER` account & return JWT                                                              | `201`, `400`, `409`, `429`               |
| `POST`   | `/api/auth/login`           | Public  | Authenticate user & return JWT (`1h`)                                                             | `200`, `400`, `401`, `429`               |
| `POST`   | `/api/events`               | `ADMIN` | Create event (future `startsAt`, unique `code`)                                                   | `201`, `400`, `401`, `403`, `409`        |
| `GET`    | `/api/events`               | Auth    | Upcoming events (`startsAt > now`), `page` & `limit`                                              | `200`, `401`                             |
| `GET`    | `/api/events/search`        | Auth    | Filter by `q`, `venue`, `category`, `dateFrom`, `dateTo`, `minPrice`, `maxPrice`, `page`, `limit` | `200`, `400`, `401`                      |
| `GET`    | `/api/events/:id`           | Auth    | Event detail by ID                                                                                | `200`, `401`, `404`                      |
| `PUT`    | `/api/events/:id`           | `ADMIN` | Update event details (never modifies `seatsAvailable`)                                            | `200`, `400`, `401`, `403`, `404`, `409` |
| `DELETE` | `/api/events/:id`           | `ADMIN` | Soft-delete event (preserves bookings)                                                            | `204`, `401`, `403`, `404`               |
| `POST`   | `/api/events/:id/add-seats` | `ADMIN` | Increment `seatsAvailable` (`{ "seats": n }`)                                                     | `200`, `400`, `401`, `403`, `404`        |
| `POST`   | `/api/events/:id/book`      | Auth    | Atomically book tickets (`{ "tickets": n }`)                                                      | `201`, `400`, `401`, `404`, `409`        |
| `GET`    | `/api/bookings/me`          | Auth    | Logged-in user's bookings (newest first)                                                          | `200`, `401`                             |
| `POST`   | `/api/bookings/:id/cancel`  | Auth    | Cancel own `CONFIRMED` booking before start                                                       | `200`, `401`, `403`, `404`, `409`        |

---

## Test Report & Quality Checks

### Latest Verified Run

- **Backend (`npm --workspace=backend run test:coverage`):**
  - **18 passed test files, 67 passed tests** (unit tests with `FakeClock` + in-memory repositories, Supertest HTTP integration tests, security middleware tests).
  - **1 skipped test file, 3 skipped tests** (`tests/integration/db/booking.concurrency.db.test.ts` — skipped locally because Docker/PostgreSQL is not installed on this machine; runs automatically in CI against the `postgres:16-alpine` service).
  - **Backend Service Coverage (v8):** **98.7% Statements / 96% Branches / 100% Functions / 98.7% Lines** (`auth.service.ts` 100%, `booking.service.ts` 100%, `event.service.ts` 97.91%). Overall backend coverage: `69.91%` Stmts (Prisma repositories require live PostgreSQL run).
  - **Reports generated:** `backend/test-results/junit.xml` and `backend/coverage/index.html`.
- **Frontend (`npm --workspace=frontend run test:coverage`):**
  - **3 passed test files, 11 passed tests** (React Testing Library + MSW v3 covering route guards, central `401` logout, Login/Register validation, search filters, sold-out/started disabled tooltips, BookingModal stepper, My Bookings cancel flow, and Admin create/edit/add-seats/delete).
  - **Frontend Coverage (v8):** **81.58% Statements / 75.34% Branches / 71.35% Functions / 83.56% Lines**.
- **Workspace Quality Gates:**
  - `npm run lint` (ESLint + backend/frontend `tsc --noEmit`) — **Passed**
  - `npm run typecheck` — **Passed**
  - `npm run build` (Backend `tsc` + Frontend `vite build`) — **Passed**
  - `npm --workspace=backend run prisma:generate` & `prisma:validate` — **Passed**

---

## Screenshots

_(Capture and add screenshots of the running application in `docs/screenshots/` once PostgreSQL and local dev servers are started.)_

- Upcoming Events Dashboard & Search Bar
- Ticket Booking Modal & Seat Availability Update
- My Bookings & Cancel Confirmation Dialog
- Admin Event Console (Create / Edit / Add Seats)

---

## Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for full instructions on deploying PostgreSQL (Neon/Render), the Express/Prisma backend (Render/Fly.io with `prisma migrate deploy`), and the React SPA (Vercel).

---

## My AI Usage

> **[DRAFT — Please review and rewrite the reflection section in your own words before final submission.]**

- **Tools Used:** ChatGPT, Antigravity (Gemini), and Claude (earlier Slice 1 scaffolding).
- **How They Were Used:**
  - Used **ChatGPT** to break down the kata into 16 incremental vertical slices, define PostgreSQL schema constraints (`CHECK` on `seatsAvailable`, integer minor units, UTC timestamps), and review concurrency and security requirements.
  - Used **Antigravity (Gemini)** as a pair-programming assistant to scaffold the monorepo, write failing unit/integration tests before production logic for core business rules, implement the backend layers (`routes -> controllers -> services -> repositories`) and React + Tailwind frontend, and iterate on ESLint/TypeScript/Vitest verification failures.
- **Reflection on Impact (Draft to Rewrite):**
  - _[Replace with your own authentic reflection: e.g., how writing tests first with an injected `Clock` and repository interfaces kept AI-generated code cleanly structured; where you had to inspect and verify generated code carefully (such as SQL conditional updates for concurrency, Zod v4/MSW v3 API differences, and avoiding `seatsAvailable` updates on `PUT`); and how AI accelerated boilerplate while tests verified behavior.]_
- **Chat History Deliverable:** Complete, unedited AI session exports must be placed in [prompts/](prompts/README.md) prior to submission per [docs/KATA.md](docs/KATA.md).
