# Event Ticket Booking System

Full-stack Event Ticket Booking System built following strict Red-Green-Refactor TDD.

> **Status:** Slice 2 — Monorepo skeleton, `GET /api/health`, domain error hierarchy, standard `{ error: { code, message, details? } }` middleware, `Clock` abstraction, and Zod-validated environment configuration.

## Repository Layout

- `backend/` — Express + TypeScript + Prisma REST API (`@kata/backend`)
- `frontend/` — React + Vite + Tailwind SPA workspace (`@kata/frontend`, UI slices begin in Slice 9)
- `docs/KATA.md` — Original kata specification
- `prompts/` — AI chat history deliverables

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
4. Generate the Prisma client:
   ```bash
   npm --workspace=backend run prisma:generate
   ```

## Available Scripts

Run from the repository root:

- `npm run lint` — Run ESLint across workspaces
- `npm run format:check` — Verify formatting with Prettier
- `npm run typecheck` — Run strict TypeScript typechecking
- `npm run test` — Run test suites
- `npm run build` — Build workspaces

## My AI Usage

_(To be completed in Slice 15 with full workflow details and personal reflection.)_
