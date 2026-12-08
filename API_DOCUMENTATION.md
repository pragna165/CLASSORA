# CLASSORA REST API Documentation

Base URL (local development): `http://localhost:3000/api` (or `VITE_API_BASE_URL` if hosted separately).

All responses share a consistent JSON envelope:
- Success: `{ "ok": true, "data": ... }`
- Error: `{ "ok": false, "error": { "code": "...", "message": "...", "statusCode": 400 } }`

Authenticated requests accept either `Authorization: Bearer <token>` or the `HttpOnly` `classora_mvp_session` cookie (cookie mutations require `X-Requested-With: CLASSORA-SPA` or same-origin `Origin`).

---

## 1. System & Public Catalog

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Health check, active storage/auth mode, schema version, and entity counts (`2` buildings, `31` rooms, `3` courses, `7` sections). |
| `GET` | `/api/public/campus` | Public | Non-PII campus catalog (`buildings`, `rooms`, `courses`, `sections`, `subjects`, `timetableEvents`). Never returns users, credentials, logs, or notifications. |
| `POST` | `/api/public/availability/search` | Public | Evaluates room availability for `{ day | date, startTime, endTime, buildingCode?, floorNumber?, roomType?, statusFilter? }`. |

---

## 2. Authentication (Local MVP Auth)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Public | Verifies email + `bcryptjs` password hash; returns `{ token, expiresAt, user, authMode }` and sets `HttpOnly` cookie. |
| `POST` | `/api/auth/logout` | Any | Revokes current token ID server-side and clears session cookie. |
| `GET` | `/api/auth/me` | Required | Returns current `UserProfile` and `authMode: "LOCAL_MVP_AUTH"`. |
| `POST` | `/api/auth/forgot-password` | Public | Returns non-enumerating recovery guidance for local MVP mode. |

---

## 3. Buildings, Rooms, Courses, Sections & Subjects

| Method | Endpoint | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/buildings` | Any Auth | List SVB & SMVB buildings. |
| `GET` | `/api/buildings/:id` | Any Auth | Fetch single building metadata. |
| `PUT` | `/api/buildings/:id` | `ADMIN` | Update building `fullName` and `description`. |
| `GET` | `/api/rooms` | Any Auth | List rooms (optional query filters: `buildingCode`, `floorNumber`, `roomType`, `isActive`, `timetableConfigured`, `search`). |
| `GET` | `/api/rooms/:id` | Any Auth | Fetch single room by ID. |
| `POST` | `/api/rooms` | `ADMIN` | Create room (enforces unique code & valid building floor bounds). |
| `PUT` | `/api/rooms/:id` | `ADMIN` | Update room properties. |
| `PATCH` | `/api/rooms/:id/status` | `ADMIN` | `{ isActive: boolean }` — activates or deactivates room (emits `ROOM_CHANGE` notifications to affected sections). |
| `DELETE` | `/api/rooms/:id` | `ADMIN` | Deletes an unscheduled room (`409` if referenced by timetable events). |
| `GET` | `/api/courses` | Any Auth | List course categories (`AIML`, `AIDS`, `PUC`). |
| `POST` / `PUT` | `/api/courses` / `/api/courses/:id` | `ADMIN` | Create or update a course category. |
| `GET` / `GET :id` | `/api/sections` / `/api/sections/:id` | Any Auth | List or inspect academic sections. |
| `POST` / `PUT` / `DELETE` | `/api/sections` / `/api/sections/:id` | `ADMIN` | Create, update (cascading name changes to events/students), or delete a section. |
| `GET` | `/api/subjects` | Any Auth | List curriculum subjects. |
| `POST` / `PUT` / `DELETE` | `/api/subjects` / `/api/subjects/:id` | `ADMIN` | Create, update, or delete a subject. |

---

## 4. Timetable, Availability & Conflict Detection

| Method | Endpoint | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/timetable` | Any Auth | Filterable timetable list (`sectionId`, `roomId`, `facultyId`, `facultyName`, `day`, `eventType`). |
| `GET` | `/api/timetable/section/:sectionId` | Any Auth | Section timetable (`STUDENT` restricted to their own `sectionId`). |
| `GET` | `/api/timetable/faculty/:facultyId` | `ADMIN`, `FACULTY` | Read-only faculty schedule (`FACULTY` restricted to own ID). |
| `POST` / `PUT` / `DELETE` | `/api/timetable` / `/api/timetable/:id` | `ADMIN` | Create, update, or delete timetable slot. Enforces all 6 conflict rules & emits notifications/logs. |
| `POST` | `/api/availability/search` | Any Auth | Full room availability search + top recommendations (`AVAILABLE`, `OCCUPIED`, `NOT_CONFIGURED`, `INACTIVE`). |
| `GET` | `/api/availability/room/:roomId` | Any Auth | Check single room availability (`?day=MONDAY&startTime=10:40&endTime=11:35`). |
| `GET` | `/api/conflicts` | `ADMIN`, `FACULTY` | Run full 6-category timetable conflict audit. |
| `POST` | `/api/conflicts/check` | `ADMIN`, `FACULTY` | Validate a candidate timetable slot without saving. |

---

## 5. Faculty, Students, Profiles, Notifications & Activity Logs

| Method | Endpoint | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` / `GET :id` | `/api/faculty` / `/api/faculty/:id` | `ADMIN`, `FACULTY` | List or view faculty profiles (`FACULTY` restricted to self for `:id`). |
| `POST` | `/api/faculty` | `ADMIN` | Create faculty profile + hashed login credential. |
| `PUT` | `/api/faculty/:id` | `ADMIN`, `FACULTY` | Update faculty details (`FACULTY` limited to own name/dept/designation; cannot change `isActive` or `role`). |
| `GET` | `/api/users` | `ADMIN` | List all user profiles (Admin/Faculty/Student). |
| `PATCH` | `/api/users/:id/status` | `ADMIN` | `{ isActive: boolean }` — enable/disable user account. |
| `PUT` | `/api/profile/me` | `ADMIN`, `FACULTY` | Update current user's name, department, and designation. |
| `GET` | `/api/students` | `ADMIN`, `FACULTY` | List student profiles (optional `?sectionId=...`). |
| `GET` | `/api/students/:id` | Any Auth | Fetch student profile (`STUDENT` restricted to self). |
| `POST` | `/api/students` | `ADMIN` | Create student account linked to course & section. |
| `PUT` | `/api/students/:id` | `ADMIN` or Self `STUDENT` | Admin may update academic assignment; Student may update only `name`, `phone`, and `bio`. |
| `GET` | `/api/students/:id/timetable` | `ADMIN`, `FACULTY`, Self `STUDENT` | Section-scoped timetable payload with `configured` boolean. |
| `GET` | `/api/notifications` | Any Auth | List notifications scoped to caller role/section. |
| `POST` | `/api/notifications` | `ADMIN` | Publish a custom notice. |
| `PATCH` | `/api/notifications/:id/read` | Any Auth | Mark single notification read for caller. |
| `POST` | `/api/notifications/read-all` | Any Auth | Mark all visible notifications read for caller. |
| `GET` | `/api/activity-logs` | `ADMIN`, `FACULTY` | Query audit logs (`targetType`, `actorEmail`, `search`, `limit`). |

---

## 6. Timetable Document Imports & Local System Maintenance

| Method | Endpoint | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/imports` | `ADMIN` | List staged, committed, and failed import batches. |
| `GET` | `/api/imports/:id` | `ADMIN` | Retrieve details of a single import batch. |
| `POST` | `/api/imports/upload` | `ADMIN` | `multipart/form-data` with field `file` (`.docx` or `.csv`, max 5 MB). Parses & validates into `STAGED` batch. |
| `POST` | `/api/imports/:id/commit` | `ADMIN` | Validates & commits selected staged rows (`{ rows?: ImportBatchRow[] }`). Preserves prior timetable on conflict. |
| `POST` | `/api/system/backup` | `ADMIN` | Write atomic timestamped snapshot inside `data/backups/`. |
| `POST` | `/api/system/reset` | `ADMIN` (non-prod) | Create pre-reset backup and restore default campus seed (`403` when `NODE_ENV=production`). |
