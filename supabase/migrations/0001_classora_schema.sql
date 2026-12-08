-- CLASSORA PostgreSQL / Supabase Core Schema
-- Phase: Backend Foundation (No Auth/RLS wiring in this phase)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Buildings (SVB, SMVB)
CREATE TABLE IF NOT EXISTS public.buildings (
  id TEXT PRIMARY KEY DEFAULT ('bld-' || replace(gen_random_uuid()::text, '-', '')),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  full_name TEXT NOT NULL,
  floors_count INTEGER NOT NULL CHECK (floors_count >= 1),
  floor_labels TEXT[] NOT NULL DEFAULT '{}',
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Rooms (31 initial spaces across SVB & SMVB)
CREATE TABLE IF NOT EXISTS public.rooms (
  id TEXT PRIMARY KEY DEFAULT ('rm-' || replace(gen_random_uuid()::text, '-', '')),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  building_id TEXT NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  building_code TEXT NOT NULL,
  floor_number INTEGER NOT NULL CHECK (floor_number >= 0),
  floor_label TEXT NOT NULL,
  room_type TEXT NOT NULL CHECK (
    room_type IN (
      'CLASSROOM',
      'LAB',
      'SEMINAR_HALL',
      'STAFF_ROOM',
      'LIBRARY',
      'STORE_ROOM',
      'ENGINEERING_ROOM'
    )
  ),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  timetable_configured BOOLEAN NOT NULL DEFAULT FALSE,
  capacity INTEGER CHECK (capacity IS NULL OR capacity > 0),
  equipment TEXT[],
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_rooms_code_lower_unique
  ON public.rooms (LOWER(TRIM(code)));
CREATE INDEX IF NOT EXISTS idx_rooms_building_floor
  ON public.rooms (building_id, floor_number);

-- 3. Courses (AIML, AIDS, PUC)
CREATE TABLE IF NOT EXISTS public.courses (
  id TEXT PRIMARY KEY DEFAULT ('crs-' || replace(gen_random_uuid()::text, '-', '')),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  duration TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_courses_code_lower_unique
  ON public.courses (LOWER(TRIM(code)));

-- 4. Sections (7 core academic sections)
CREATE TABLE IF NOT EXISTS public.sections (
  id TEXT PRIMARY KEY DEFAULT ('sec-' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT NOT NULL,
  course_id TEXT NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  course_code TEXT NOT NULL,
  year TEXT NOT NULL,
  default_room_id TEXT REFERENCES public.rooms(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_sections_name_lower_unique
  ON public.sections (LOWER(TRIM(name)));
CREATE INDEX IF NOT EXISTS idx_sections_course_id
  ON public.sections (course_id);

-- 5. Subjects
CREATE TABLE IF NOT EXISTS public.subjects (
  id TEXT PRIMARY KEY DEFAULT ('sub-' || replace(gen_random_uuid()::text, '-', '')),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  course_code TEXT NOT NULL,
  is_lab BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_subjects_code_lower_unique
  ON public.subjects (LOWER(TRIM(code)));

-- 6. User Profiles (ADMIN, FACULTY, STUDENT — auth UID integration deferred to Auth phase)
CREATE TABLE IF NOT EXISTS public.profiles (
  id TEXT PRIMARY KEY DEFAULT ('usr-' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'FACULTY', 'STUDENT')),
  department TEXT NOT NULL DEFAULT '',
  designation TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  course_code TEXT,
  section_id TEXT REFERENCES public.sections(id) ON DELETE SET NULL,
  section_name TEXT,
  year TEXT,
  student_id TEXT,
  phone TEXT,
  bio TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_email_lower_unique
  ON public.profiles (LOWER(TRIM(email)));
CREATE INDEX IF NOT EXISTS idx_profiles_role_section
  ON public.profiles (role, section_id);

-- 7. Timetable Events
CREATE TABLE IF NOT EXISTS public.timetable_events (
  id TEXT PRIMARY KEY DEFAULT ('evt-' || replace(gen_random_uuid()::text, '-', '')),
  section_id TEXT NOT NULL REFERENCES public.sections(id) ON DELETE CASCADE,
  section_name TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  subject_code TEXT,
  faculty_id TEXT REFERENCES public.profiles(id) ON DELETE SET NULL,
  faculty_name TEXT,
  day TEXT NOT NULL CHECK (day IN ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY')),
  start_time TEXT NOT NULL CHECK (start_time ~ '^\d{2}:\d{2}$'),
  end_time TEXT NOT NULL CHECK (end_time ~ '^\d{2}:\d{2}$' AND end_time > start_time),
  room_id TEXT NOT NULL REFERENCES public.rooms(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK (event_type IN ('LECTURE', 'LAB', 'SEMINAR', 'TUTORIAL')),
  batch TEXT,
  source TEXT CHECK (source IS NULL OR source IN ('DEMO_STARTER', 'MANUAL', 'DOCX_IMPORT', 'CSV_IMPORT')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_timetable_room_day
  ON public.timetable_events (room_id, day, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_timetable_section_day
  ON public.timetable_events (section_id, day, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_timetable_faculty_day
  ON public.timetable_events (faculty_id, day, start_time, end_time);

-- 8. Notifications (Timetable changes, room changes, section/faculty/campus alerts)
CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY DEFAULT ('notif-' || replace(gen_random_uuid()::text, '-', '')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('TIMETABLE_CHANGE', 'ROOM_CHANGE', 'UPCOMING_CLASS', 'CAMPUS_NOTICE')),
  section_id TEXT REFERENCES public.sections(id) ON DELETE CASCADE,
  recipient_user_id TEXT REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_role TEXT CHECK (recipient_role IS NULL OR recipient_role IN ('ADMIN', 'FACULTY', 'STUDENT', 'ALL')),
  related_room_id TEXT REFERENCES public.rooms(id) ON DELETE SET NULL,
  related_page TEXT,
  read_by_user_ids TEXT[] NOT NULL DEFAULT '{}',
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_section_time
  ON public.notifications (section_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_time
  ON public.notifications (recipient_user_id, timestamp DESC);

-- 9. Administrative Activity Logs
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id TEXT PRIMARY KEY DEFAULT ('log-' || replace(gen_random_uuid()::text, '-', '')),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_user_id TEXT REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT CHECK (actor_role IS NULL OR actor_role IN ('ADMIN', 'FACULTY', 'STUDENT', 'SYSTEM')),
  action TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('ROOM', 'BUILDING', 'COURSE', 'SECTION', 'TIMETABLE', 'FACULTY', 'STUDENT', 'SYSTEM')),
  target_id TEXT,
  target_label TEXT NOT NULL,
  details TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_time
  ON public.activity_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_target
  ON public.activity_logs (target_type, timestamp DESC);
