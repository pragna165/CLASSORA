# CLASSORA — Find Space. Focus on Learning.

CLASSORA is a full-stack academic space and classroom availability management platform built with React, TypeScript, Vite, Node.js, Express, and a persistent atomic JSON database (`data/classora.db.json`) — ready to run locally without requiring external Supabase, Firebase, or paid services.

## Core Capabilities

- **3 Role-Scoped Workspaces:** `ADMIN`, `FACULTY`, and `STUDENT` with RBAC enforcement on both the Express REST API and React Router/Context.
- **Exact Campus Inventory:** 2 academic blocks (`SVB` with 4 floors / 16 rooms, `SMVB` with 3 floors / 15 rooms = **31 rooms**), 3 course categories (`AIML`, `AIDS`, `PUC`), and 7 academic sections.
- **True Availability Engine:** Evaluates `AVAILABLE`, `OCCUPIED`, `NOT_CONFIGURED`, and `INACTIVE` using strict interval overlap (`existingStart < requestedEnd && existingEnd > requestedStart`), keeping laboratory rooms independent from home classrooms.
- **6-Category Conflict Prevention:** Blocks invalid timetable saves across `ROOM_DOUBLE_BOOKING`, `SECTION_OVERLAP`, `FACULTY_OVERLAP`, `INACTIVE_ROOM`, `INVALID_TIME`, and `DUPLICATE_EVENT`.
- **Server-Side DOCX & CSV Import Pipeline:** Upload Word timetable documents (`.docx`) or `.csv` files via `multipart/form-data`, inspect staged rows and inline conflict warnings, and safely commit or roll back while preserving existing schedules.
- **Event-Driven Notifications & Activity Audit:** Automatically generates section/faculty notifications and immutable admin audit entries whenever rooms or timetables change.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Express serves both the `/api/*` REST backend and the Vite React SPA from port `3000`.

## Demo Accounts (Local MVP Auth Only)

| Role | Email | Default Local Password |
| :--- | :--- | :--- |
| Admin | `admin@classora.demo` | `Admin@123` |
| Faculty | `faculty@classora.demo` | `Faculty@123` |
| Student (AIML A) | `student@classora.demo` | `Student@123` |
| Student (AIML C, Unconfigured) | `meera.aimlc@classora.demo` | `Student@123` |

> **Security Note:** Password hashes are stored with `bcryptjs` on the server. Local MVP authentication is intended strictly for local development and staging prior to connecting Supabase Auth.

## Project Documentation

- [`LOCAL_SETUP.md`](./LOCAL_SETUP.md) — Environment variables, server startup, CLI DB commands, and test execution.
- [`BACKEND_ARCHITECTURE.md`](./BACKEND_ARCHITECTURE.md) — Layered architecture, concurrency/atomic persistence, and security model.
- [`API_DOCUMENTATION.md`](./API_DOCUMENTATION.md) — Complete REST endpoint reference and request/response shapes.
- [`DATABASE_MIGRATION_PLAN.md`](./DATABASE_MIGRATION_PLAN.md) — Local schema versioning and zero-rewrite cutover guide to Supabase PostgreSQL.
