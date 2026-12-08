import assert from 'node:assert/strict';
import {
  INITIAL_BUILDINGS,
  INITIAL_COURSES,
  INITIAL_ROOMS,
  INITIAL_SECTIONS,
  INITIAL_SUBJECTS,
  INITIAL_TIMETABLE_EVENTS,
  INITIAL_USERS,
} from '../../data/seedData';
import {
  ActorContext,
  ConflictError,
  ConfigurationError,
  DuplicateResourceError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  computeAvailabilitySearch,
  createClassoraBackend,
  createInMemoryRepositories,
  detectBackendConflicts,
  eventsOverlap,
  executeServiceAction,
  getSpannedPeriodIds,
  isMultiPeriodSession,
  mapActivityLogRow,
  mapBuildingRow,
  mapCourseRow,
  mapNotificationRow,
  mapProfileRow,
  mapRoomRow,
  mapSectionRow,
  mapTimetableRow,
  validateCandidateWithConflicts,
} from '../index';
import { getSupabaseServerConfig } from '../config/supabaseEnv';

const ADMIN_ACTOR: ActorContext = {
  userId: 'usr-admin-1',
  email: 'admin@classora.demo',
  name: 'Dr. Kavitha Rao',
  role: 'ADMIN',
};

const FACULTY_ACTOR: ActorContext = {
  userId: 'usr-faculty-1',
  email: 'faculty@classora.demo',
  name: 'Prof. Arvind Menon',
  role: 'FACULTY',
};

const OTHER_FACULTY_ACTOR: ActorContext = {
  userId: 'usr-faculty-2',
  email: 'sneha.kulkarni@classora.demo',
  name: 'Prof. Sneha Kulkarni',
  role: 'FACULTY',
};

const STUDENT_ACTOR: ActorContext = {
  userId: 'usr-student-1',
  email: 'student@classora.demo',
  name: 'Aarav Sharma',
  role: 'STUDENT',
};

function makeBackend() {
  const profilesWithoutPasswords = INITIAL_USERS.map(({ password: _pw, ...rest }) => rest);
  const repos = createInMemoryRepositories({
    buildings: INITIAL_BUILDINGS,
    rooms: INITIAL_ROOMS,
    courses: INITIAL_COURSES,
    sections: INITIAL_SECTIONS,
    subjects: INITIAL_SUBJECTS,
    timetableEvents: INITIAL_TIMETABLE_EVENTS,
    profiles: profilesWithoutPasswords,
  });
  return createClassoraBackend(repos);
}

interface TestCase {
  name: string;
  run: () => Promise<void> | void;
}

const tests: TestCase[] = [];
function test(name: string, run: () => Promise<void> | void) {
  tests.push({ name, run });
}

// ---------------------------------------------------------------------------
// 1. Pure Domain: Availability & Exact Overlap Rule
// ---------------------------------------------------------------------------
test('Exact overlap rule: adjacent slots do not overlap; partial overlap returns true', () => {
  assert.equal(eventsOverlap('08:30', '09:25', '09:25', '10:20'), false);
  assert.equal(eventsOverlap('09:25', '10:20', '08:30', '09:25'), false);
  assert.equal(eventsOverlap('08:30', '09:25', '09:00', '10:00'), true);
  assert.equal(eventsOverlap('10:40', '12:30', '11:35', '12:30'), true);
});

test('Availability engine: preserves 31 rooms, NOT_CONFIGURED safety, and lab independence', () => {
  assert.equal(INITIAL_ROOMS.length, 31);
  assert.equal(INITIAL_ROOMS.filter((r) => r.buildingCode === 'SVB').length, 16);
  assert.equal(INITIAL_ROOMS.filter((r) => r.buildingCode === 'SMVB').length, 15);

  // Monday 10:40–11:35: AIML A is in SMVB G2 (DBMS Lab, 10:40-12:30).
  // Therefore SMVB G2 is OCCUPIED, SMVB 008 (AIML A classroom) is AVAILABLE, SVB 004 is NOT_CONFIGURED.
  const search = computeAvailabilitySearch(INITIAL_ROOMS, INITIAL_TIMETABLE_EVENTS, {
    day: 'MONDAY',
    startTime: '10:40',
    endTime: '11:35',
  });

  const byCode = new Map(search.results.map((r) => [r.room.code, r]));
  assert.equal(byCode.get('SMVB G2')?.status, 'OCCUPIED');
  assert.equal(byCode.get('SMVB 008')?.status, 'AVAILABLE');
  assert.equal(byCode.get('SVB 004')?.status, 'NOT_CONFIGURED');
  assert.equal(byCode.get('SVB 007')?.status, 'NOT_CONFIGURED');
});

test('Availability engine: rejects weekend date queries with ValidationError', () => {
  assert.throws(
    () =>
      computeAvailabilitySearch(INITIAL_ROOMS, INITIAL_TIMETABLE_EVENTS, {
        date: '2026-10-10', // Saturday
        startTime: '08:30',
        endTime: '09:25',
      }),
    ValidationError
  );
});

// ---------------------------------------------------------------------------
// 2. Pure Domain: All 6 Conflict Types
// ---------------------------------------------------------------------------
test('Conflict detection: detects all 6 conflict categories accurately', () => {
  const baseRooms = [
    {
      id: 'rm-1',
      code: 'SVB 001',
      name: 'Classroom',
      buildingId: 'bld-svb',
      buildingCode: 'SVB',
      floorNumber: 1,
      floorLabel: 'First Floor',
      roomType: 'CLASSROOM' as const,
      isActive: true,
      timetableConfigured: true,
    },
    {
      id: 'rm-2',
      code: 'SVB 003',
      name: 'Classroom',
      buildingId: 'bld-svb',
      buildingCode: 'SVB',
      floorNumber: 1,
      floorLabel: 'First Floor',
      roomType: 'CLASSROOM' as const,
      isActive: true,
      timetableConfigured: true,
    },
    {
      id: 'rm-inactive',
      code: 'SVB 011',
      name: 'Maintenance Room',
      buildingId: 'bld-svb',
      buildingCode: 'SVB',
      floorNumber: 3,
      floorLabel: 'Third Floor',
      roomType: 'CLASSROOM' as const,
      isActive: false,
      timetableConfigured: true,
    },
  ];

  const events = [
    // Event A & B: exact duplicate -> DUPLICATE_EVENT
    {
      id: 'e1',
      sectionId: 'sec-aiml-a',
      sectionName: 'AIML A',
      subjectName: 'DBMS',
      facultyId: 'fac-1',
      facultyName: 'Prof. Arvind Menon',
      day: 'MONDAY' as const,
      startTime: '08:30',
      endTime: '09:25',
      roomId: 'rm-1',
      eventType: 'LECTURE' as const,
      createdAt: '',
    },
    {
      id: 'e2',
      sectionId: 'sec-aiml-a',
      sectionName: 'AIML A',
      subjectName: 'DBMS',
      facultyId: 'fac-1',
      facultyName: 'Prof. Arvind Menon',
      day: 'MONDAY' as const,
      startTime: '08:30',
      endTime: '09:25',
      roomId: 'rm-1',
      eventType: 'LECTURE' as const,
      createdAt: '',
    },
    // Event C: same room (rm-1) different section/faculty at 09:00-09:55 -> ROOM_DOUBLE_BOOKING
    {
      id: 'e3',
      sectionId: 'sec-aiml-b',
      sectionName: 'AIML B',
      subjectName: 'Math',
      facultyId: 'fac-2',
      facultyName: 'Prof. Deepa Shetty',
      day: 'MONDAY' as const,
      startTime: '09:00',
      endTime: '09:55',
      roomId: 'rm-1',
      eventType: 'LECTURE' as const,
      createdAt: '',
    },
    // Event D: same section (sec-aiml-a) in rm-2 at 08:30-09:25, AND same faculty fac-1 -> SECTION_OVERLAP & FACULTY_OVERLAP
    {
      id: 'e4',
      sectionId: 'sec-aiml-a',
      sectionName: 'AIML A',
      subjectName: 'Algorithms',
      facultyId: 'fac-1',
      facultyName: 'Prof. Arvind Menon',
      day: 'MONDAY' as const,
      startTime: '08:30',
      endTime: '09:25',
      roomId: 'rm-2',
      eventType: 'LECTURE' as const,
      createdAt: '',
    },
    // Event E: inactive room -> INACTIVE_ROOM
    {
      id: 'e5',
      sectionId: 'sec-puc-pcmc',
      sectionName: 'PUC PCMC',
      subjectName: 'Physics',
      facultyId: 'fac-3',
      facultyName: 'Dr. Nair',
      day: 'TUESDAY' as const,
      startTime: '08:30',
      endTime: '09:25',
      roomId: 'rm-inactive',
      eventType: 'LECTURE' as const,
      createdAt: '',
    },
    // Event F: invalid time -> INVALID_TIME
    {
      id: 'e6',
      sectionId: 'sec-aids-a',
      sectionName: 'AIDS A',
      subjectName: 'Stats',
      facultyId: 'fac-4',
      facultyName: 'Prof. Sneha',
      day: 'WEDNESDAY' as const,
      startTime: '11:35',
      endTime: '10:40',
      roomId: 'rm-2',
      eventType: 'LECTURE' as const,
      createdAt: '',
    },
  ];

  const detected = detectBackendConflicts(events, baseRooms);
  const types = new Set(detected.map((c) => c.type));
  assert.equal(types.has('DUPLICATE_EVENT'), true);
  assert.equal(types.has('ROOM_DOUBLE_BOOKING'), true);
  assert.equal(types.has('SECTION_OVERLAP'), true);
  assert.equal(types.has('FACULTY_OVERLAP'), true);
  assert.equal(types.has('INACTIVE_ROOM'), true);
  assert.equal(types.has('INVALID_TIME'), true);

  const candCheck = validateCandidateWithConflicts(
    {
      sectionId: 'sec-aiml-c',
      sectionName: 'AIML C',
      subjectName: 'Algorithms',
      facultyId: 'fac-1',
      facultyName: 'Prof. Arvind Menon',
      day: 'MONDAY',
      startTime: '08:30',
      endTime: '09:25',
      roomId: 'rm-2',
      eventType: 'LECTURE',
    },
    events,
    baseRooms
  );
  assert.equal(candCheck.valid, false);
  assert.equal(candCheck.conflicts.some((c) => c.type === 'FACULTY_OVERLAP'), true);
});

test('Multi-period lab helper spans P3–P4 cleanly', () => {
  const labEvt = INITIAL_TIMETABLE_EVENTS.find((e) => e.id === 'evt-3')!;
  assert.deepEqual(getSpannedPeriodIds(labEvt), ['P3', 'P4']);
  assert.equal(isMultiPeriodSession(labEvt), true);
});

// ---------------------------------------------------------------------------
// 3. Module 1: Room Management Service & RBAC
// ---------------------------------------------------------------------------
test('RoomService: enforces duplicate code validation, floor bounds, deactivation notifications & RBAC', async () => {
  const backend = makeBackend();

  // Non-admin blocked
  await assert.rejects(
    () =>
      backend.rooms.createRoom(
        {
          code: 'SVB 099',
          name: 'New Room',
          buildingId: 'bld-svb',
          floorNumber: 1,
          roomType: 'CLASSROOM',
        },
        FACULTY_ACTOR
      ),
    ForbiddenError
  );

  // Duplicate code rejected case-insensitively
  await assert.rejects(
    () =>
      backend.rooms.createRoom(
        {
          code: 'svb g1',
          name: 'Duplicate',
          buildingId: 'bld-svb',
          floorNumber: 0,
          roomType: 'LAB',
        },
        ADMIN_ACTOR
      ),
    DuplicateResourceError
  );

  // Invalid floor for SMVB (3 floors: 0..2) rejected
  await assert.rejects(
    () =>
      backend.rooms.createRoom(
        {
          code: 'SMVB 301',
          name: 'Invalid Floor',
          buildingId: 'bld-smvb',
          floorNumber: 3,
          roomType: 'CLASSROOM',
        },
        ADMIN_ACTOR
      ),
    ValidationError
  );

  // Valid creation works and writes ActivityLog
  const created = await backend.rooms.createRoom(
    {
      code: 'SVB 015',
      name: 'AI Research Studio',
      buildingId: 'bld-svb',
      floorNumber: 3,
      roomType: 'LAB',
      capacity: 40,
    },
    ADMIN_ACTOR
  );
  assert.equal(created.floorLabel, 'Third Floor');
  assert.equal(created.buildingCode, 'SVB');

  // Deactivating a scheduled room turns availability to INACTIVE & triggers ROOM_CHANGE notification
  await backend.rooms.deactivateRoom('rm-smvb-008', ADMIN_ACTOR);
  const availAfter = await backend.availability.checkRoomAvailability(
    'rm-smvb-008',
    { day: 'MONDAY', startTime: '10:40', endTime: '11:35' },
    STUDENT_ACTOR
  );
  assert.equal(availAfter.status, 'INACTIVE');

  const studentNotifs = await backend.notifications.listForActor(STUDENT_ACTOR, 'sec-aiml-a');
  assert.equal(
    studentNotifs.some((n) => n.category === 'ROOM_CHANGE' && n.relatedRoomId === 'rm-smvb-008'),
    true
  );

  const logs = await backend.activityLogs.listLogs(ADMIN_ACTOR, { targetType: 'ROOM' });
  assert.equal(logs.some((l) => l.action === 'CREATED_ROOM' && l.targetLabel === 'SVB 015'), true);
});

// ---------------------------------------------------------------------------
// 4. Module 2 & 4: Timetable Management, Conflict Blocking & Bulk Import
// ---------------------------------------------------------------------------
test('TimetableService: blocks double-booking, faculty overlap, inactive rooms; marks room configured & notifies', async () => {
  const backend = makeBackend();

  // Conflict: SMVB G2 is occupied by AIML A on MONDAY 10:40-12:30
  await assert.rejects(
    () =>
      backend.timetable.createEvent(
        {
          sectionId: 'sec-aiml-c',
          subjectName: 'Data Lab',
          facultyId: 'usr-faculty-2',
          day: 'MONDAY',
          startTime: '11:00',
          endTime: '12:00',
          roomId: 'rm-smvb-g2',
          eventType: 'LAB',
        },
        ADMIN_ACTOR
      ),
    ConflictError
  );

  // Conflict: FACULTY_OVERLAP — Dr. Raghavendra Nair teaches PUC PCMC Mon 08:30-09:25
  await assert.rejects(
    () =>
      backend.timetable.createEvent(
        {
          sectionId: 'sec-aiml-c',
          subjectName: 'Physics Special',
          facultyId: 'usr-faculty-3',
          day: 'MONDAY',
          startTime: '08:30',
          endTime: '09:25',
          roomId: 'rm-svb-011',
          eventType: 'LECTURE',
        },
        ADMIN_ACTOR
      ),
    ConflictError
  );

  // Valid assignment to previously unconfigured SVB 011 marks room timetableConfigured=true
  const added = await backend.timetable.createEvent(
    {
      sectionId: 'sec-aiml-c',
      subjectName: 'Python Programming',
      subjectCode: 'CS102',
      facultyId: 'usr-faculty-2',
      day: 'TUESDAY',
      startTime: '08:30',
      endTime: '09:25',
      roomId: 'rm-svb-011',
      eventType: 'LECTURE',
    },
    ADMIN_ACTOR
  );
  const updatedRoom = await backend.rooms.getRoomById('rm-svb-011', ADMIN_ACTOR);
  assert.equal(updatedRoom.timetableConfigured, true);

  // Faculty Sneha Kulkarni receives targeted notification
  const snehaNotifs = await backend.notifications.listForActor(OTHER_FACULTY_ACTOR);
  assert.equal(
    snehaNotifs.some((n) => n.category === 'TIMETABLE_CHANGE' && n.recipientUserId === 'usr-faculty-2'),
    true
  );

  // Bulk create skips intra-batch conflicts while keeping valid rows
  const bulkResult = await backend.timetable.bulkCreateEvents(
    [
      {
        sectionId: 'sec-aids-b',
        subjectName: 'Linear Algebra',
        facultyName: 'Prof. Linear',
        day: 'WEDNESDAY',
        startTime: '08:30',
        endTime: '09:25',
        roomId: 'rm-svb-012',
        eventType: 'LECTURE',
      },
      {
        sectionId: 'sec-puc-pcmb',
        subjectName: 'Biology',
        facultyName: 'Prof. Bio',
        day: 'WEDNESDAY',
        startTime: '08:30',
        endTime: '09:25',
        roomId: 'rm-svb-012', // conflicts with first item in same batch!
        eventType: 'LECTURE',
      },
    ],
    ADMIN_ACTOR
  );
  assert.equal(bulkResult.added.length, 1);
  assert.equal(bulkResult.skipped.length, 1);

  // Update & delete event cleanly
  const moved = await backend.timetable.updateEvent(
    { id: added.id, startTime: '09:25', endTime: '10:20' },
    ADMIN_ACTOR
  );
  assert.equal(moved.startTime, '09:25');
  await backend.timetable.deleteEvent(moved.id, ADMIN_ACTOR);
  await assert.rejects(() => backend.timetable.getEventById(moved.id, ADMIN_ACTOR), NotFoundError);
});

// ---------------------------------------------------------------------------
// 5. Module 5: Course & Section Management
// ---------------------------------------------------------------------------
test('CourseSectionService: maintains 3 courses / 7 sections, cascades section renames, protects enrolled students', async () => {
  const backend = makeBackend();
  const courses = await backend.coursesSections.listCourses(STUDENT_ACTOR);
  const sections = await backend.coursesSections.listSections(STUDENT_ACTOR);
  assert.equal(courses.length, 3);
  assert.equal(sections.length, 7);

  // Cannot delete AIML A while Aarav Sharma is enrolled
  await assert.rejects(
    () => backend.coursesSections.deleteSection('sec-aiml-a', ADMIN_ACTOR),
    ConflictError
  );

  // Renaming AIML A syncs to timetable events and Aarav's profile
  await backend.coursesSections.updateSection(
    { id: 'sec-aiml-a', name: 'AIML Alpha' },
    ADMIN_ACTOR
  );
  const studentProfile = await backend.students.getStudentProfile('usr-student-1', ADMIN_ACTOR);
  assert.equal(studentProfile.sectionName, 'AIML Alpha');
  const aimlEvents = await backend.timetable.listEvents(ADMIN_ACTOR, { sectionId: 'sec-aiml-a' });
  assert.equal(aimlEvents.every((e) => e.sectionName === 'AIML Alpha'), true);
});

// ---------------------------------------------------------------------------
// 6. Module 6 & 7: Faculty Read-Only & Student Section Isolation
// ---------------------------------------------------------------------------
test('FacultyService & StudentService: enforce access scoping, read-only schedules, and unconfigured sections', async () => {
  const backend = makeBackend();

  // Faculty gets read-only timetable; cannot peek at another faculty's timetable
  const facultySchedule = await backend.faculty.getFacultyTimetable('usr-faculty-1', FACULTY_ACTOR);
  assert.equal(facultySchedule.readOnly, true);
  assert.equal(facultySchedule.events.length > 0, true);
  await assert.rejects(
    () => backend.faculty.getFacultyTimetable('usr-faculty-2', FACULTY_ACTOR),
    ForbiddenError
  );

  // Student gets only their section timetable (AIML A) and cannot read another student's
  const aaravSchedule = await backend.students.getStudentTimetable('usr-student-1', STUDENT_ACTOR);
  assert.equal(aaravSchedule.configured, true);
  assert.equal(
    aaravSchedule.events.every((e) => e.sectionId === 'sec-aiml-a'),
    true
  );
  await assert.rejects(
    () => backend.students.getStudentTimetable('usr-student-2', STUDENT_ACTOR),
    ForbiddenError
  );

  // Student in unconfigured AIML C sees configured:false and empty events
  const meeraActor: ActorContext = {
    userId: 'usr-student-4',
    email: 'meera.aimlc@classora.demo',
    name: 'Meera Iyer',
    role: 'STUDENT',
  };
  const meeraSchedule = await backend.students.getStudentTimetable('usr-student-4', meeraActor);
  assert.equal(meeraSchedule.configured, false);
  assert.equal(meeraSchedule.events.length, 0);

  // Student preference update works without altering academic fields
  const updatedPrefs = await backend.students.updatePersonalPreferences(
    { profileId: 'usr-student-1', name: 'Aarav S.', phone: '+91-9000011111', bio: 'ML enthusiast' },
    STUDENT_ACTOR
  );
  assert.equal(updatedPrefs.name, 'Aarav S.');
  assert.equal(updatedPrefs.sectionId, 'sec-aiml-a');
  assert.equal(updatedPrefs.courseCode, 'AIML');

  // Enrolling student with mismatched courseCode & sectionId fails validation
  await assert.rejects(
    () =>
      backend.students.createStudent(
        {
          name: 'Test Student',
          email: 'mismatch@classora.demo',
          courseCode: 'PUC',
          sectionId: 'sec-aiml-a',
        },
        ADMIN_ACTOR
      ),
    ValidationError
  );
});

// ---------------------------------------------------------------------------
// 7. Module 8 & 9: Notification Read Tracking & ServiceResponse Wrapper
// ---------------------------------------------------------------------------
test('Notifications & executeServiceAction wrapper work consistently', async () => {
  const backend = makeBackend();
  const notice = await backend.notifications.createNotice(
    {
      title: 'Exam Seating Notice',
      message: 'Mid-semester seating posted for SVB rooms.',
      category: 'CAMPUS_NOTICE',
      sectionId: 'sec-aiml-a',
      recipientRole: 'STUDENT',
    },
    ADMIN_ACTOR
  );
  const read = await backend.notifications.markAsRead(notice.id, STUDENT_ACTOR);
  assert.equal(read.readByUserIds.includes('usr-student-1'), true);

  const wrappedError = await executeServiceAction(() =>
    backend.rooms.deactivateRoom('rm-missing', ADMIN_ACTOR)
  );
  assert.equal(wrappedError.ok, false);
  if (!wrappedError.ok) {
    assert.equal(wrappedError.error.code, 'NOT_FOUND');
    assert.equal(wrappedError.error.statusCode, 404);
  }
});

// ---------------------------------------------------------------------------
// 8. Supabase Mappers & Server Key Guard
// ---------------------------------------------------------------------------
test('Supabase row mappers convert snake_case DB rows cleanly & server config guards secrets', () => {
  const bld = mapBuildingRow({
    id: 'bld-svb',
    code: 'SVB',
    name: 'SVB',
    full_name: 'SVB Academic Block',
    floors_count: 4,
    floor_labels: ['Ground Floor', 'First Floor', 'Second Floor', 'Third Floor'],
    description: 'Four floors',
    created_at: '',
    updated_at: '',
  });
  assert.equal(bld.floorsCount, 4);

  const room = mapRoomRow({
    id: 'rm-svb-g1',
    code: 'SVB G1',
    name: 'DS Lab',
    building_id: 'bld-svb',
    building_code: 'SVB',
    floor_number: 0,
    floor_label: 'Ground Floor',
    room_type: 'LAB',
    is_active: true,
    timetable_configured: true,
    capacity: 60,
    equipment: ['Projector'],
    notes: null,
    created_at: '',
    updated_at: '',
  });
  assert.equal(room.roomType, 'LAB');
  assert.equal(room.notes, undefined);

  const crs = mapCourseRow({
    id: 'crs-aiml',
    code: 'AIML',
    name: 'AI & ML',
    category: 'AIML',
    description: 'Desc',
    duration: '4 Years',
    created_at: '',
    updated_at: '',
  });
  assert.equal(crs.code, 'AIML');

  const sec = mapSectionRow({
    id: 'sec-aiml-a',
    name: 'AIML A',
    course_id: 'crs-aiml',
    course_code: 'AIML',
    year: '2nd Year',
    default_room_id: 'rm-smvb-008',
    created_at: '',
    updated_at: '',
  });
  assert.equal(sec.defaultRoomId, 'rm-smvb-008');

  const evt = mapTimetableRow({
    id: 'evt-1',
    section_id: 'sec-aiml-a',
    section_name: 'AIML A',
    subject_name: 'DBMS',
    subject_code: 'CS301',
    faculty_id: 'usr-faculty-1',
    faculty_name: 'Prof. Arvind Menon',
    day: 'MONDAY',
    start_time: '08:30',
    end_time: '09:25',
    room_id: 'rm-smvb-008',
    event_type: 'LECTURE',
    batch: null,
    source: 'MANUAL',
    created_at: '2026-09-01T08:00:00.000Z',
    updated_at: '2026-09-01T08:00:00.000Z',
  });
  assert.equal(evt.facultyId, 'usr-faculty-1');
  assert.equal(evt.batch, undefined);

  const prof = mapProfileRow({
    id: 'usr-student-1',
    name: 'Aarav',
    email: 'student@classora.demo',
    role: 'STUDENT',
    department: 'AIML',
    designation: 'Student',
    is_active: true,
    course_code: 'AIML',
    section_id: 'sec-aiml-a',
    section_name: 'AIML A',
    year: '2nd Year',
    student_id: 'CL24AI001',
    phone: null,
    bio: null,
    created_at: '2026-08-15T09:00:00.000Z',
    updated_at: '2026-08-15T09:00:00.000Z',
  });
  assert.equal(prof.studentId, 'CL24AI001');

  const notif = mapNotificationRow({
    id: 'n-1',
    title: 'Update',
    message: 'Changed',
    category: 'TIMETABLE_CHANGE',
    section_id: 'sec-aiml-a',
    recipient_user_id: null,
    recipient_role: 'STUDENT',
    related_room_id: 'rm-smvb-008',
    related_page: 'student-timetable',
    read_by_user_ids: ['usr-student-1'],
    timestamp: '2026-09-01T08:00:00.000Z',
  });
  assert.deepEqual(notif.readByUserIds, ['usr-student-1']);

  const log = mapActivityLogRow({
    id: 'l-1',
    timestamp: '2026-09-01T08:00:00.000Z',
    actor_user_id: 'usr-admin-1',
    actor_email: 'admin@classora.demo',
    actor_name: 'Dr. Kavitha Rao',
    actor_role: 'ADMIN',
    action: 'UPDATED_ROOM',
    target_type: 'ROOM',
    target_id: 'rm-svb-g1',
    target_label: 'SVB G1',
    details: 'Updated',
    metadata: {},
  });
  assert.equal(log.targetType, 'ROOM');

  // Server env fails fast when server env variables are absent
  assert.throws(() => getSupabaseServerConfig(), ConfigurationError);
});

async function runAll() {
  let passed = 0;
  for (const t of tests) {
    await t.run();
    passed++;
    console.log(`PASS: ${t.name}`);
  }
  console.log(`\n${passed}/${tests.length} CLASSORA backend unit tests passed.`);
}

runAll().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
