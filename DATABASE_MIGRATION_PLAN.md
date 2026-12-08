# CLASSORA Database & Supabase Migration Plan

CLASSORA currently runs against `PersistentJsonRepositories` (`src/backend/local/PersistentJsonRepositories.ts`) backed by `LocalJsonDatabase` (`data/classora.db.json`). Because every backend service depends strictly on repository interfaces (`src/backend/repositories/interfaces.ts`), migrating from local JSON persistence to Supabase PostgreSQL requires **zero rewrites** to business services, conflict rules, availability calculations, or React UI components.

## Current Local Schema Versions

- **v1 (`0001_initial_campus_seed`):** Initial campus structure (`2` buildings, `31` rooms, `7` floors, `3` courses, `7` sections, `11` subjects, `19` timetable events, `8` user profiles, notifications, and activity logs).
- **v2 (`0002_auth_hashes_and_import_batches`):** Strips any legacy plaintext `password` fields from user profiles, stores `bcryptjs` password hashes in `authCredentials`, and adds `importBatches` for staged `.docx`/`.csv` timetable imports.

`LocalJsonDatabase` automatically upgrades any v1 snapshot on startup without discarding existing rooms or timetable schedules.

## Cutover Steps to Supabase PostgreSQL

1. **Provision Database Schema:** Apply `src/backend/database/schema.sql` (plus an `import_batches` table matching `ImportBatch`) and Row-Level Security policies (`src/backend/database/rls_policies.sql`) in your Supabase project.
2. **Replace Local Auth Adapter:** Configure Supabase Auth (`auth.users` + `public.profiles` linked by `user_id`) instead of `LocalAuthService` / `TokenService`. Verify Supabase JWTs in `authMiddleware.ts` on the Node.js server.
3. **Swap Repository Adapter:** Switch `createLocalPersistentBackend()` in `server.ts` to `createSupabaseServerBackend()` (`src/backend/repositories/supabase/SupabaseRepositories.ts`) using server-side `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
4. **Migrate Existing Local Records:** Export `data/classora.db.json` (or create a backup via `npm run db:backup`) and upsert `buildings`, `rooms`, `courses`, `sections`, `subjects`, `timetableEvents`, `profiles`, `notifications`, and `activityLogs` into PostgreSQL via the Supabase row mappers (`src/backend/repositories/supabase/mappers.ts`).
5. **Security Verification:** Confirm `SUPABASE_SERVICE_ROLE_KEY` remains strictly inside server-side `process.env` and is never exposed in any `VITE_*` browser variable.
