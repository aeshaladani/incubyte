# Event Ticket Booking System

Full-stack Event Ticket Booking System built with TypeScript, Express, Prisma, PostgreSQL, and React following practical TDD.

> **Status:** Backend Complete (Slices 1–8) — Monorepo skeleton, domain error handling, `Clock` abstraction, Zod config, JWT authentication & role guards, admin seed script, Events CRUD with soft delete & case-insensitive unique event codes, combinable event search & pagination, seat additions, transaction-atomic ticket booking & cancellation with concurrency protection, and security hardening (Helmet, CORS allowlist, auth rate limiting, payload size limit).

## Repository Layout

- `backend/` — Express + TypeScript + Prisma REST API (`@kata/backend`)
- `frontend/` — React + Vite + Tailwind SPA workspace (`@kata/frontend`, UI slices begin in Slice 9)
- `docs/KATA.md` — Original kata specification
- `prompts/` — Complete, unedited AI chat history deliverables

## Prerequisites

- Node.js 24+ and npm 11+
- Docker & Docker Compose (or a PostgreSQL 16 instance for dev and test databases)

## Local Setup

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Install workspace dependencies:
   ```bash
   npm install
   ```
3. Start PostgreSQL (development on port `5432`, test on port `5433`) once Docker is available:
   ```bash
   docker compose up -d
   ```
4. Generate the Prisma client and apply migrations:
   ```bash
   npm --workspace=backend run prisma:generate
   npx --workspace=backend prisma migrate deploy
   ```
5. Seed the initial ADMIN user (reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`):
   ```bash
   npm --workspace=backend run seed:admin
   ```

## Implemented Backend Endpoints (Slices 1–8)

- `GET /api/health` — Liveness probe (`200 { "status": "ok" }`)
- `POST /api/auth/register` — Register a `USER` account (returns user without password hash + JWT)
- `POST /api/auth/login` — Authenticate and receive JWT (`1h`)
- `POST /api/events` _(ADMIN)_ — Create event (future `startsAt`, unique uppercased `code`)
- `GET /api/events` _(Auth)_ — List upcoming non-deleted events sorted by `startsAt` ascending with pagination
- `GET /api/events/search` _(Auth)_ — Search upcoming events by `q`, `venue`, `category`, `dateFrom`, `dateTo`, `minPrice`, `maxPrice`, `page`, `limit`
- `GET /api/events/:id` _(Auth)_ — Get event details
- `PUT /api/events/:id` _(ADMIN)_ — Update event details without altering `seatsAvailable`
- `DELETE /api/events/:id` _(ADMIN)_ — Soft-delete an event while preserving existing bookings
- `POST /api/events/:id/add-seats` _(ADMIN)_ — Add positive whole-number seats to an event
- `POST /api/events/:id/book` _(Auth)_ — Atomically reserve seats and create a `CONFIRMED` booking with snapshot pricing
- `GET /api/bookings/me` _(Auth)_ — View the logged-in user's bookings with event summaries, newest first
- `POST /api/bookings/:id/cancel` _(Auth)_ — Atomically cancel own `CONFIRMED` booking before event start and restore seats

## Available Scripts

Run from the repository root:

- `npm run lint` — Run ESLint across workspaces
- `npm run format:check` — Verify formatting with Prettier
- `npm run typecheck` — Run strict TypeScript typechecking
- `npm run test` — Run test suites
- `npm run test:coverage` — Run backend tests with v8 coverage
- `npm run build` — Build workspaces

## My AI Usage

_(Draft — to be finalized with personal reflection in Slice 15)_

- **Tools used:** ChatGPT and Antigravity (Gemini)
- **How they were used:**
  - Used ChatGPT to plan vertical slices, database schema constraints, and API contract alignment.
  - Used Antigravity to scaffold workspaces, write failing tests first (Red-Green-Refactor) for domain rules, implement repository/service/controller/route layers, and verify lint, typecheck, and coverage checks.
- **Own decisions & learning:**
  - _(To be completed in your own words in Slice 15.)_
