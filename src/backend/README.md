# CLASSORA Backend Architecture (Supabase + PostgreSQL)

Modular TypeScript backend foundation for **CLASSORA**, aligned with the existing React domain types (`src/types/index.ts`) and availability engine (`src/services/availabilityEngine.ts`).

---

## 1. Directory Structure

```text
src/backend/
├── config/
│   └── supabaseEnv.ts              # Public vs. server-only Supabase environment configuration
├── domain/                         # Pure, stateless business logic (DB-independent)
│   ├── availabilityDomain.ts       # Room availability search, boundary overlap, recommendations
│   ├── conflictDomain.ts           # All 6 conflict detectors + candidate pre-flight check
│   └── scheduleDomain.ts           # Section/faculty timeline sorting & multi-period lab helpers
├── errors/
│   └── BackendError.ts             # Typed error hierarchy + ServiceResponse wrapper
├── repositories/
│   ├── interfaces.ts               # Repository contracts (IClassoraRepositories)
│   ├── memory/
│   │   └── InMemoryRepositories.ts # Deterministic in-memory adapter for unit tests
│   └── supabase/
│       ├── database.types.ts       # Typed PostgreSQL schema definitions
│       ├── mappers.ts              # snake_case DB row <-> camelCase domain mappers
│       ├── SupabaseClientFactory.ts# Public anon client & server-only service-role client
│       └── SupabaseRepositories.ts # Concrete Supabase PostgREST repository implementations
├── services/                       # Stateful application services (require repositories)
│   ├── ActivityLogService.ts       # Module 9: Administrative audit trail
│   ├── AvailabilityService.ts      # Module 3: Classroom availability queries
│   ├── ClassoraBackendContainer.ts # Dependency-injection wiring container
│   ├── ConflictService.ts          # Module 4: Audit & candidate conflict validation
│   ├── CourseSectionService.ts     # Module 5: AIML/AIDS/PUC & 7 sections management
│   ├── FacultyService.ts           # Module 6: Faculty profiles & read-only timetables
│   ├── NotificationService.ts      # Module 8: Timetable & room change alerts
│   ├── RoomService.ts              # Module 1: SVB/SMVB rooms & buildings management
│   ├── StudentService.ts           # Module 7: Student enrollment, preferences & timetables
│   └── TimetableService.ts         # Module 2: Event CRUD, bulk import & multi-period labs
├── types/
│   └── contracts.ts                # Request/response DTOs & ActorContext
├── validation/
│   └── validators.ts               # Input validation & RBAC role assertions
├── __tests__/
│   └── backend.test.ts             # Unit test suite covering all 9 modules
├── index.ts                        # Browser-safe barrel exports (excludes admin client)
└── serverContainer.ts              # Server-only entrypoint wiring service-role Supabase client
```

PostgreSQL migration schema: `supabase/migrations/0001_classora_schema.sql`

---

## 2. DB-Dependent vs. DB-Independent Matrix

| Component | Requires Supabase DB? | Responsibility & Notes |
| --- | --- | --- |
| `src/backend/validation/validators.ts` | **No (Pure)** | Strict `HH:MM` 24h checks, ISO date check, email check, building floor bounds, RBAC actor checks. |
| `src/backend/domain/availabilityDomain.ts` | **No (Pure)** | Evaluates `AVAILABLE`, `OCCUPIED`, `NOT_CONFIGURED`, `INACTIVE` using `existingStart < requestedEnd && existingEnd > requestedStart`; preserves lab room independence. |
| `src/backend/domain/conflictDomain.ts` | **No (Pure)** | Detects `ROOM_DOUBLE_BOOKING`, `SECTION_OVERLAP`, `FACULTY_OVERLAP`, `INACTIVE_ROOM`, `INVALID_TIME`, `DUPLICATE_EVENT`. |
| `src/backend/domain/scheduleDomain.ts` | **No (Pure)** | Sorts section/faculty schedules, resolves multi-period lab spans (`P3–P4`). |
| `src/backend/errors/BackendError.ts` | **No (Pure)** | Structured errors (`400`, `401`, `403`, `404`, `409`, `500`) and `executeServiceAction()`. |
| `src/backend/repositories/supabase/mappers.ts` | **No (Pure)** | Converts PostgreSQL `snake_case` rows into CLASSORA TypeScript domain models. |
| `src/backend/repositories/memory/InMemoryRepositories.ts` | **No (In-Memory)** | Deterministic test double implementing `IClassoraRepositories`. |
| `src/backend/repositories/supabase/SupabaseRepositories.ts` | **Yes (Supabase)** | Executes typed PostgREST queries against all 9 PostgreSQL tables. |
| `src/backend/services/*` (All 9 services) | **Yes (Via `IClassoraRepositories`)** | Orchestrate authorization, DB reads/writes, cross-entity updates, notifications, and activity logs. |
| `src/backend/serverContainer.ts` | **Yes (Server-Only)** | Instantiates privileged `service_role` Supabase client via `process.env`. |

---

## 3. Core Business Rules & Invariants

1. **Exact Overlap Rule:** Two intervals overlap if and only if `existingStart < requestedEnd && existingEnd > requestedStart`. Adjacent periods (e.g., `08:30–09:25` and `09:25–10:20`) do not conflict.
2. **Missing Timetable Safety:** Rooms where `timetableConfigured === false` and zero timetable events exist always evaluate to `NOT_CONFIGURED`—never `AVAILABLE`.
3. **Laboratory Room Independence:** Lab rooms (`SVB G1`, `SVB G3`, `SVB 004`, `SVB 006`, `SVB 009`, `SMVB G2`, `SMVB G3`, `SMVB 002`) are tracked independently by `roomId`. When a section attends a lab in `SMVB G2`, its home classroom (`SMVB 008`) remains free during that slot.
4. **Conflict Prevention:** `TimetableService` blocks persistence whenever `validateCandidateWithConflicts()` reports any of:
   - `ROOM_DOUBLE_BOOKING`
   - `SECTION_OVERLAP`
   - `FACULTY_OVERLAP`
   - `INACTIVE_ROOM`
   - `INVALID_TIME`
   - `DUPLICATE_EVENT`
5. **Relational Integrity:**
   - Room codes (`SVB G1`, `SMVB 008`, etc.) are unique case-insensitively (`idx_rooms_code_lower`).
   - Floor numbers are validated against `Building.floorsCount` (`SVB`: `0–3`, `SMVB`: `0–2`).
   - Renaming a section propagates `section_name`, `course_code`, and `year` across `timetable_events` and `profiles`.
   - Deactivating a room or changing a timetable automatically generates targeted `ROOM_CHANGE` / `TIMETABLE_CHANGE` notifications and an `ActivityLog` entry.

---

## 4. Environment & Security Boundaries

Configure environment variables in `.env` (see `.env.example`):
- **Client-safe (`VITE_*`):** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- **Server-only (Node / Edge API):** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`

Security guarantees:
- `getSupabaseServerConfig()` explicitly throws `ConfigurationError` if invoked inside a browser context (`typeof window !== 'undefined'`).
- `src/backend/index.ts` never exports `createServerAdminSupabaseClient` or `createSupabaseServerBackend`.
- All role checks (`ADMIN`, `FACULTY`, `STUDENT`) are enforced in backend services via `ActorContext` independent of UI routing.

---

## 5. Dependencies & Verification

- Runtime package: `@supabase/supabase-js`
- Run unit tests: `npx tsx src/backend/__tests__/backend.test.ts`
