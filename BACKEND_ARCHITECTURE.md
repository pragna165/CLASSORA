# CLASSORA Backend Architecture

CLASSORA uses a clean, repository-backed layered backend built in TypeScript and executed on Node.js + Express (`server.ts`). Business logic never runs inside HTTP route handlers or React state; all validation, conflict detection, availability math, and authorization checks live inside shared domain and service modules.

## Layer Overview

```text
React Frontend (src/services/apiClient.ts + ClassoraContext.tsx)
   │  Bearer Token (memory) + HttpOnly Cookie + X-Requested-With
   ▼
Express HTTP Layer (src/backend/http/)
   ├─ createApp.ts            (Allowlist CORS, JSON limit 1MB, auth middleware, API 404, errorHandler)
   ├─ middleware/authMiddleware.ts (TokenService resolution, CSRF header/origin check, requireAuth, requireRole)
   └─ routes/*.ts             (publicRoutes, authRoutes, academicRoutes, scheduleRoutes, peopleRoutes, importAndSystemRoutes)
   │
   ▼
Domain Services (src/backend/services/ + src/backend/auth/)
   ├─ RoomService             (Building/room CRUD, duplicate code guard, safe delete, deactivation alerts)
   ├─ TimetableService        (CRUD + bulk import + 6-type conflict blocking + notification emission)
   ├─ AvailabilityService     (Interval overlap evaluation + recommendation ranking)
   ├─ ConflictService         (Full schedule audit & candidate pre-validation)
   ├─ CourseSectionService    (Courses, Sections, Subjects CRUD + cascade section rename)
   ├─ FacultyService          (Faculty accounts & read-only faculty schedules)
   ├─ StudentService          (Section-isolated student timetables & preference updates)
   ├─ TimetableImportService  (Multer temp file read -> JSZip/@xmldom DOCX or CSV parser -> STAGED -> COMMITTED/FAILED)
   ├─ NotificationService     (Targeted section/user alerts & read-state tracking)
   ├─ ActivityLogService      (Immutable audit trail)
   └─ LocalAuthService        (bcryptjs verification + HMAC-SHA256 TokenService)
   │
   ▼
Repository Interfaces (src/backend/repositories/interfaces.ts)
   ├─ PersistentJsonRepositories (Active local backend -> LocalJsonDatabase)
   ├─ InMemoryRepositories       (Fast unit test adapter)
   └─ SupabaseRepositories       (Ready for future PostgreSQL cutover)
   │
   ▼
LocalJsonDatabase (src/backend/local/LocalJsonDatabase.ts)
   └─ data/classora.db.json (Atomic temp-file + POSIX rename, mutex write queue, backups/, tmp/)
```

## Persistence & Concurrency Guarantees

1. **Atomic Writes:** Every mutation writes a full JSON snapshot to a unique temporary file inside `data/` (`0o600` permissions) and atomically swaps it over `data/classora.db.json` via `fs.rename()`.
2. **Mutex Write Queue:** `LocalJsonDatabase.mutate()` chains mutations sequentially onto `this.writeQueue`, preventing lost updates during concurrent parallel HTTP requests.
3. **Rollback on Exception:** Because mutators operate on a `structuredClone` draft and only call `atomicWrite` + commit `this.cache` if the mutator resolves without throwing, validation or conflict errors leave persisted state untouched.
4. **Schema Migrations:** Stored snapshots carry `schemaVersion` (`2`) and `migrationsApplied`. Legacy v1 databases missing `profiles`, `authCredentials`, or `importBatches` automatically migrate on startup without losing existing rooms or timetables.

## Local MVP Authentication Boundaries

- **Password Storage:** Seed and newly created accounts store salted `bcryptjs` hashes inside `authCredentials` on disk; `password` is stripped from all `UserProfile` responses and `GET /api/public/*`.
- **Session Transport:** Login returns a short-lived HMAC-SHA256 signed token (kept strictly in browser JS memory by `apiClient.ts`, never `localStorage`) and sets an `HttpOnly` cookie so browser reloads stay authenticated via `GET /api/auth/me`.
- **CSRF Protection:** Cookie-authenticated state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) require either `X-Requested-With: CLASSORA-SPA` or a matching `Origin`/`Host`.
- **Production Disclaimer:** Local MVP Auth is explicitly labeled across `/api/health`, `/api/auth/me`, and the login UI as **not production Supabase Auth**; seed fallback passwords are disabled when `NODE_ENV=production` unless explicitly provided via environment variables.
