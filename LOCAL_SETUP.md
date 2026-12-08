# CLASSORA Local Setup & Operations Guide

## Prerequisites

- Node.js `v20+` or `v22+` (verified on `v22.23.5`)
- `npm`

## 1. Installation

```bash
npm install
```

## 2. Environment Variables (Optional Overrides)

Copy `.env.example` to `.env` if you want custom values. All defaults work out of the box for local development:

```bash
cp .env.example .env
```

Supported local variables:
- `PORT=3000` — HTTP port for Express API + Vite SPA.
- `CLASSORA_DATA_DIR=./data` — Confined directory for `classora.db.json`, `backups/`, and `tmp/`.
- `CLASSORA_AUTH_SECRET` — Optional HMAC-SHA256 signing secret (when omitted, a 32-byte cryptographically random secret is generated per server boot).
- `CLASSORA_CORS_ORIGINS` — Optional comma-separated list of additional allowed origins.
- `VITE_API_BASE_URL` — Leave empty for same-origin `/api/*` requests.

## 3. Running Locally

### Development Mode (Express API + Vite Middleware on Port 3000)

```bash
npm run dev
```

### Production Build & Start

```bash
npm run build
npm run start
```

## 4. Local Database Management CLI

All database operations use atomic file writes and backups inside `data/`:

```bash
npm run db:status    # Show schema version, entity counts, and file path
npm run db:init      # Initialize data/classora.db.json if absent
npm run db:migrate   # Run pending local schema migrations safely
npm run db:backup    # Create timestamped snapshot under data/backups/
npm run db:seed      # Ensure database exists and seed is populated
npm run db:reset     # Backup current DB and restore clean campus seed
```

## 5. Running Automated Tests & Typechecks

```bash
npm run lint                                               # TypeScript check (tsc --noEmit)
npx tsx src/backend/__tests__/backend.test.ts              # Backend domain, service & RBAC unit tests
npx tsx src/backend/__tests__/fullstack.integration.test.ts  # Full HTTP, persistence, restart, concurrency & import tests
npm run build                                              # Vite production frontend bundle
```
