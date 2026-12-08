import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { createInitialDatabase } from '../../data/seedData';
import { createApp } from '../http/createApp';
import { createLocalPersistentBackend } from '../localContainer';

interface ApiJson<T = unknown> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string; statusCode: number; details?: unknown };
}

async function startTestServer(dataDir: string, authSecret = 'test-secret-key-for-integration-suite') {
  const ctx = await createLocalPersistentBackend({ dataDir, authSecret });
  const app = createApp(ctx);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind ephemeral HTTP port');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return {
    ctx,
    server,
    baseUrl,
    async close() {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      await ctx.db.flush();
    },
  };
}

async function apiReq<T = unknown>(
  baseUrl: string,
  endpoint: string,
  options: {
    method?: string;
    token?: string;
    cookie?: string;
    body?: unknown;
    formData?: FormData;
  } = {}
): Promise<{ status: number; json: ApiJson<T>; headers: Headers }> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'CLASSORA-SPA',
  };
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
  if (options.cookie) headers['Cookie'] = options.cookie;

  let body: BodyInit | undefined;
  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: options.method ?? 'GET',
    headers,
    body,
  });
  const json = (await res.json()) as ApiJson<T>;
  return { status: res.status, json, headers: res.headers };
}

async function loginAs(baseUrl: string, email: string, password: string): Promise<{ token: string; cookie: string }> {
  const res = await apiReq<{ token: string; user: { id: string; role: string } }>(
    baseUrl,
    '/api/auth/login',
    { method: 'POST', body: { email, password } }
  );
  assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.json)}`);
  assert.equal(res.json.ok, true);
  const token = res.json.data!.token;
  const setCookie = res.headers.get('set-cookie') ?? '';
  const cookiePair = setCookie.split(';')[0] ?? '';
  return { token, cookie: cookiePair };
}

async function buildSampleDocxBuffer(): Promise<Buffer> {
  const zip = new JSZip();
  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:body>
      <w:tbl>
        <w:tr>
          <w:tc><w:p><w:r><w:t>Day / Period</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>8:30-9:25</w:t></w:r></w:p></w:tc>
        </w:tr>
        <w:tr>
          <w:tc><w:p><w:r><w:t>Thursday</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>AIML C Deep Learning Seminar SVB 012</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
    </w:body>
  </w:document>`;
  zip.file('word/document.xml', docXml);
  return zip.generateAsync({ type: 'nodebuffer' });
}

interface IntegrationTest {
  name: string;
  run: (tmpDir: string) => Promise<void>;
}

const tests: IntegrationTest[] = [];
function integrationTest(name: string, run: (tmpDir: string) => Promise<void>) {
  tests.push({ name, run });
}

integrationTest('Health, 404 handling, and non-PII public campus endpoint work cleanly', async (tmpDir) => {
  const srv = await startTestServer(tmpDir);
  try {
    const health = await apiReq<{ counts: { buildings: number; rooms: number; courses: number; sections: number } }>(
      srv.baseUrl,
      '/api/health'
    );
    assert.equal(health.status, 200);
    assert.equal(health.json.data?.counts.buildings, 2);
    assert.equal(health.json.data?.counts.rooms, 31);
    assert.equal(health.json.data?.counts.courses, 3);
    assert.equal(health.json.data?.counts.sections, 7);

    const campus = await apiReq<{ rooms: unknown[]; users?: unknown[] }>(srv.baseUrl, '/api/public/campus');
    assert.equal(campus.status, 200);
    assert.equal(campus.json.data?.rooms.length, 31);
    assert.equal(campus.json.data?.users, undefined);

    const missing = await apiReq(srv.baseUrl, '/api/non-existent-route');
    assert.equal(missing.status, 404);
    assert.equal(missing.json.error?.code, 'NOT_FOUND');
  } finally {
    await srv.close();
  }
});

integrationTest('Authentication (3 roles, bcryptjs, token revocation) & strict RBAC boundaries', async (tmpDir) => {
  const srv = await startTestServer(tmpDir);
  try {
    // Unauthenticated private route -> 401
    const unauthRooms = await apiReq(srv.baseUrl, '/api/rooms');
    assert.equal(unauthRooms.status, 401);

    // Wrong password -> 401
    const badLogin = await apiReq(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@classora.demo', password: 'WrongPassword!' },
    });
    assert.equal(badLogin.status, 401);

    // Verify no plaintext passwords exist in persisted DB file
    const rawDiskDb = await fs.readFile(srv.ctx.db.dbFilePath, 'utf8');
    assert.equal(rawDiskDb.includes('Admin@123'), false);
    assert.equal(rawDiskDb.includes('Faculty@123'), false);
    assert.equal(rawDiskDb.includes('Student@123'), false);

    // Login all 3 roles
    const admin = await loginAs(srv.baseUrl, 'admin@classora.demo', 'Admin@123');
    const faculty = await loginAs(srv.baseUrl, 'faculty@classora.demo', 'Faculty@123');
    const student = await loginAs(srv.baseUrl, 'student@classora.demo', 'Student@123');

    // Cookie auth works for /api/auth/me
    const meByCookie = await apiReq<{ user: { role: string } }>(srv.baseUrl, '/api/auth/me', {
      cookie: student.cookie,
    });
    assert.equal(meByCookie.status, 200);
    assert.equal(meByCookie.json.data?.user.role, 'STUDENT');

    // Student cannot call Admin or Faculty endpoints
    assert.equal((await apiReq(srv.baseUrl, '/api/users', { token: student.token })).status, 403);
    assert.equal((await apiReq(srv.baseUrl, '/api/faculty', { token: student.token })).status, 403);
    assert.equal((await apiReq(srv.baseUrl, '/api/conflicts', { token: student.token })).status, 403);
    assert.equal(
      (await apiReq(srv.baseUrl, '/api/timetable/section/sec-aids-a', { token: student.token })).status,
      403
    );
    assert.equal(
      (
        await apiReq(srv.baseUrl, '/api/students/usr-student-1', {
          method: 'PUT',
          token: student.token,
          body: { name: 'Aarav', sectionId: 'sec-aids-a' },
        })
      ).status,
      403
    );

    // Faculty cannot mutate rooms, timetable, or courses
    assert.equal(
      (
        await apiReq(srv.baseUrl, '/api/rooms', {
          method: 'POST',
          token: faculty.token,
          body: { code: 'SVB 999', name: 'Hack', buildingId: 'bld-svb', floorNumber: 1, roomType: 'CLASSROOM' },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await apiReq(srv.baseUrl, '/api/timetable', {
          method: 'POST',
          token: faculty.token,
          body: {
            sectionId: 'sec-aiml-c',
            subjectName: 'Math',
            day: 'THURSDAY',
            startTime: '08:30',
            endTime: '09:25',
            roomId: 'rm-svb-011',
            eventType: 'LECTURE',
          },
        })
      ).status,
      403
    );

    // Logout revokes bearer token immediately
    await apiReq(srv.baseUrl, '/api/auth/logout', { method: 'POST', token: admin.token });
    const afterLogout = await apiReq(srv.baseUrl, '/api/auth/me', { token: admin.token });
    assert.equal(afterLogout.status, 401);
  } finally {
    await srv.close();
  }
});

integrationTest('Full CRUD (Rooms, Subjects, Timetable), Availability, Lab Independence & All 6 Conflicts', async (tmpDir) => {
  const srv = await startTestServer(tmpDir);
  try {
    const admin = await loginAs(srv.baseUrl, 'admin@classora.demo', 'Admin@123');
    const faculty = await loginAs(srv.baseUrl, 'faculty@classora.demo', 'Faculty@123');

    // 1. Room CRUD + DELETE guard
    const newRoomRes = await apiReq<{ id: string; code: string }>(srv.baseUrl, '/api/rooms', {
      method: 'POST',
      token: admin.token,
      body: {
        code: 'SVB 090',
        name: 'Research Seminar Room',
        buildingId: 'bld-svb',
        floorNumber: 2,
        roomType: 'SEMINAR_HALL',
        capacity: 45,
      },
    });
    assert.equal(newRoomRes.status, 201);
    const createdRoomId = newRoomRes.json.data!.id;

    // Cannot delete a room that has scheduled timetable events
    const deleteOccupiedRoom = await apiReq(srv.baseUrl, '/api/rooms/rm-smvb-g2', {
      method: 'DELETE',
      token: admin.token,
    });
    assert.equal(deleteOccupiedRoom.status, 409);

    // Can delete unscheduled newly created room
    const deleteUnusedRoom = await apiReq(srv.baseUrl, `/api/rooms/${createdRoomId}`, {
      method: 'DELETE',
      token: admin.token,
    });
    assert.equal(deleteUnusedRoom.status, 200);

    // 2. Subject CRUD
    const subRes = await apiReq<{ id: string; code: string }>(srv.baseUrl, '/api/subjects', {
      method: 'POST',
      token: admin.token,
      body: { code: 'AI499', name: 'Edge AI Systems', courseCode: 'AIML', isLab: false },
    });
    assert.equal(subRes.status, 201);
    const subId = subRes.json.data!.id;
    const delSub = await apiReq(srv.baseUrl, `/api/subjects/${subId}`, {
      method: 'DELETE',
      token: admin.token,
    });
    assert.equal(delSub.status, 200);

    // 3. Availability & Lab Independence (Monday 10:40-11:35 -> SMVB G2 OCCUPIED, SMVB 008 AVAILABLE, SVB 004 NOT_CONFIGURED)
    const availRes = await apiReq<{ results: Array<{ room: { code: string }; status: string }> }>(
      srv.baseUrl,
      '/api/availability/search',
      {
        method: 'POST',
        token: faculty.token,
        body: { day: 'MONDAY', startTime: '10:40', endTime: '11:35' },
      }
    );
    assert.equal(availRes.status, 200);
    const map = new Map(availRes.json.data!.results.map((r) => [r.room.code, r.status]));
    assert.equal(map.get('SMVB G2'), 'OCCUPIED');
    assert.equal(map.get('SMVB 008'), 'AVAILABLE');
    assert.equal(map.get('SVB 004'), 'NOT_CONFIGURED');

    // 4. All 6 Conflict Types blocked by POST /api/timetable
    // (a) INVALID_TIME
    const invalidTime = await apiReq(srv.baseUrl, '/api/timetable', {
      method: 'POST',
      token: admin.token,
      body: {
        sectionId: 'sec-aiml-c',
        subjectName: 'Test',
        day: 'FRIDAY',
        startTime: '11:35',
        endTime: '10:40',
        roomId: 'rm-svb-011',
        eventType: 'LECTURE',
      },
    });
    assert.equal(invalidTime.status, 400);

    // (b) INACTIVE_ROOM (deactivate rm-svb-011 temporarily)
    await apiReq(srv.baseUrl, '/api/rooms/rm-svb-011/status', {
      method: 'PATCH',
      token: admin.token,
      body: { isActive: false },
    });
    const inactiveRoomEvt = await apiReq(srv.baseUrl, '/api/timetable', {
      method: 'POST',
      token: admin.token,
      body: {
        sectionId: 'sec-aiml-c',
        subjectName: 'Test',
        day: 'FRIDAY',
        startTime: '08:30',
        endTime: '09:25',
        roomId: 'rm-svb-011',
        eventType: 'LECTURE',
      },
    });
    assert.equal(inactiveRoomEvt.status, 409);
    await apiReq(srv.baseUrl, '/api/rooms/rm-svb-011/status', {
      method: 'PATCH',
      token: admin.token,
      body: { isActive: true },
    });

    // (c) DUPLICATE_EVENT (exact match to evt-1: AIML A Mon 08:30-09:25 rm-smvb-008)
    const dupEvt = await apiReq(srv.baseUrl, '/api/timetable', {
      method: 'POST',
      token: admin.token,
      body: {
        sectionId: 'sec-aiml-a',
        subjectName: 'DBMS',
        day: 'MONDAY',
        startTime: '08:30',
        endTime: '09:25',
        roomId: 'rm-smvb-008',
        eventType: 'LECTURE',
      },
    });
    assert.equal(dupEvt.status, 409);

    // (d) ROOM_DOUBLE_BOOKING (SMVB G2 occupied Mon 10:40-12:30)
    const doubleBook = await apiReq(srv.baseUrl, '/api/timetable', {
      method: 'POST',
      token: admin.token,
      body: {
        sectionId: 'sec-aiml-c',
        subjectName: 'Python Lab',
        day: 'MONDAY',
        startTime: '11:00',
        endTime: '12:00',
        roomId: 'rm-smvb-g2',
        eventType: 'LAB',
      },
    });
    assert.equal(doubleBook.status, 409);

    // (e) SECTION_OVERLAP (AIML A already has class Mon 08:30-09:25 in rm-smvb-008)
    const secOverlap = await apiReq(srv.baseUrl, '/api/timetable', {
      method: 'POST',
      token: admin.token,
      body: {
        sectionId: 'sec-aiml-a',
        subjectName: 'Extra Lecture',
        day: 'MONDAY',
        startTime: '08:30',
        endTime: '09:25',
        roomId: 'rm-svb-011',
        eventType: 'LECTURE',
      },
    });
    assert.equal(secOverlap.status, 409);

    // (f) FACULTY_OVERLAP (Dr. Raghavendra Nair teaches Mon 08:30-09:25 for PUC PCMC)
    const facOverlap = await apiReq(srv.baseUrl, '/api/timetable', {
      method: 'POST',
      token: admin.token,
      body: {
        sectionId: 'sec-aiml-c',
        subjectName: 'Physics',
        facultyId: 'usr-faculty-3',
        day: 'MONDAY',
        startTime: '08:30',
        endTime: '09:25',
        roomId: 'rm-svb-011',
        eventType: 'LECTURE',
      },
    });
    assert.equal(facOverlap.status, 409);
  } finally {
    await srv.close();
  }
});

integrationTest('Server-side DOCX & CSV upload staging, safe failure preservation, commit & notifications', async (tmpDir) => {
  const srv = await startTestServer(tmpDir);
  try {
    const admin = await loginAs(srv.baseUrl, 'admin@classora.demo', 'Admin@123');
    const studentAimlc = await loginAs(srv.baseUrl, 'meera.aimlc@classora.demo', 'Student@123');

    // 1. Upload real DOCX file
    const docxBuffer = await buildSampleDocxBuffer();
    const docxForm = new FormData();
    docxForm.append(
      'file',
      new Blob([new Uint8Array(docxBuffer)], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
      'AIML_C_TT.docx'
    );
    const stagedDocx = await apiReq<{ id: string; status: string; rows: Array<{ sectionId: string; roomId: string }> }>(
      srv.baseUrl,
      '/api/imports/upload',
      { method: 'POST', token: admin.token, formData: docxForm }
    );
    assert.equal(stagedDocx.status, 201);
    assert.equal(stagedDocx.json.data?.status, 'STAGED');
    assert.equal(stagedDocx.json.data?.rows.length, 1);

    // Commit DOCX batch
    const commitDocx = await apiReq<{ status: string; addedCount: number }>(
      srv.baseUrl,
      `/api/imports/${stagedDocx.json.data!.id}/commit`,
      { method: 'POST', token: admin.token, body: {} }
    );
    assert.equal(commitDocx.status, 200);
    assert.equal(commitDocx.json.data?.status, 'COMMITTED');
    assert.equal(commitDocx.json.data?.addedCount, 1);

    // Meera (AIML C) receives timetable notification automatically
    const meeraNotifs = await apiReq<Array<{ category: string; sectionId?: string }>>(
      srv.baseUrl,
      '/api/notifications',
      { token: studentAimlc.token }
    );
    assert.equal(meeraNotifs.status, 200);
    assert.equal(
      meeraNotifs.json.data?.some((n) => n.category === 'TIMETABLE_CHANGE' && n.sectionId === 'sec-aiml-c'),
      true
    );

    // 2. Upload conflicting CSV and confirm failing commit preserves existing timetable untouched
    const eventsBeforeFail = (
      await apiReq<unknown[]>(srv.baseUrl, '/api/timetable', { token: admin.token })
    ).json.data!.length;

    const badCsv = `Section,Day,StartTime,EndTime,Subject,Room,EventType\nAIML A,Monday,08:30,09:25,Duplicate,SMVB 008,LECTURE`;
    const csvForm = new FormData();
    csvForm.append('file', new Blob([badCsv], { type: 'text/csv' }), 'conflicting.csv');
    const stagedCsv = await apiReq<{ id: string; rows: Array<{ selected: boolean }> }>(
      srv.baseUrl,
      '/api/imports/upload',
      { method: 'POST', token: admin.token, formData: csvForm }
    );
    assert.equal(stagedCsv.status, 201);

    // Force-select the conflicting row on commit -> commit fails (409) & DB preserves prior count
    const forcedRows = stagedCsv.json.data!.rows.map((r) => ({ ...r, selected: true }));
    const failedCommit = await apiReq(
      srv.baseUrl,
      `/api/imports/${stagedCsv.json.data!.id}/commit`,
      { method: 'POST', token: admin.token, body: { rows: forcedRows } }
    );
    assert.equal(failedCommit.status, 409);

    const eventsAfterFail = (
      await apiReq<unknown[]>(srv.baseUrl, '/api/timetable', { token: admin.token })
    ).json.data!.length;
    assert.equal(eventsAfterFail, eventsBeforeFail);

    // History records both batches cleanly
    const history = await apiReq<Array<{ id: string; status: string }>>(
      srv.baseUrl,
      '/api/imports',
      { token: admin.token }
    );
    assert.equal(history.status, 200);
    assert.equal(history.json.data!.length, 2);
  } finally {
    await srv.close();
  }
});

integrationTest('Persistence across server restart, concurrent write serialization & v1 schema migration', async (tmpDir) => {
  // Part A: Create room + timetable event + parallel concurrent room writes, then shut down server completely
  const srv1 = await startTestServer(tmpDir);
  let createdEventId = '';
  try {
    const admin = await loginAs(srv1.baseUrl, 'admin@classora.demo', 'Admin@123');

    // Concurrent parallel creations (stress write mutex)
    const parallelCreations = await Promise.all([
      apiReq<{ id: string }>(srv1.baseUrl, '/api/rooms', {
        method: 'POST',
        token: admin.token,
        body: { code: 'SVB 901', name: 'Parallel Room 1', buildingId: 'bld-svb', floorNumber: 1, roomType: 'CLASSROOM' },
      }),
      apiReq<{ id: string }>(srv1.baseUrl, '/api/rooms', {
        method: 'POST',
        token: admin.token,
        body: { code: 'SVB 902', name: 'Parallel Room 2', buildingId: 'bld-svb', floorNumber: 1, roomType: 'CLASSROOM' },
      }),
      apiReq<{ id: string }>(srv1.baseUrl, '/api/rooms', {
        method: 'POST',
        token: admin.token,
        body: { code: 'SVB 903', name: 'Parallel Room 3', buildingId: 'bld-svb', floorNumber: 1, roomType: 'CLASSROOM' },
      }),
    ]);
    for (const res of parallelCreations) {
      assert.equal(res.status, 201);
    }

    const evtRes = await apiReq<{ id: string }>(srv1.baseUrl, '/api/timetable', {
      method: 'POST',
      token: admin.token,
      body: {
        sectionId: 'sec-aiml-c',
        subjectName: 'Persisted Course',
        day: 'FRIDAY',
        startTime: '08:30',
        endTime: '09:25',
        roomId: parallelCreations[0].json.data!.id,
        eventType: 'LECTURE',
      },
    });
    assert.equal(evtRes.status, 201);
    createdEventId = evtRes.json.data!.id;
  } finally {
    await srv1.close();
  }

  // Part B: Start a fresh Express + LocalJsonDatabase instance from the same dataDir
  const srv2 = await startTestServer(tmpDir);
  try {
    const admin2 = await loginAs(srv2.baseUrl, 'admin@classora.demo', 'Admin@123');
    const roomsAfterRestart = await apiReq<Array<{ code: string }>>(srv2.baseUrl, '/api/rooms', {
      token: admin2.token,
    });
    assert.equal(roomsAfterRestart.json.data!.length, 34); // 31 seed + 3 parallel rooms
    assert.equal(roomsAfterRestart.json.data!.some((r) => r.code === 'SVB 901'), true);
    assert.equal(roomsAfterRestart.json.data!.some((r) => r.code === 'SVB 902'), true);
    assert.equal(roomsAfterRestart.json.data!.some((r) => r.code === 'SVB 903'), true);

    const eventsAfterRestart = await apiReq<Array<{ id: string; subjectName: string }>>(
      srv2.baseUrl,
      '/api/timetable',
      { token: admin2.token }
    );
    assert.equal(
      eventsAfterRestart.json.data!.some((e) => e.id === createdEventId && e.subjectName === 'Persisted Course'),
      true
    );
  } finally {
    await srv2.close();
  }

  // Part C: Schema v1 legacy migration test on an isolated directory
  const legacyDir = await fs.mkdtemp(path.join(os.tmpdir(), 'classora-v1-migration-'));
  try {
    const seed = createInitialDatabase();
    const legacyPayload = {
      schemaVersion: 1,
      users: seed.users,
      buildings: seed.buildings,
      rooms: seed.rooms,
      courses: seed.courses,
      sections: seed.sections,
      subjects: seed.subjects,
      timetableEvents: seed.timetableEvents,
      activityLogs: seed.activityLogs,
      notifications: seed.notifications,
    };
    await fs.writeFile(path.join(legacyDir, 'classora.db.json'), JSON.stringify(legacyPayload), 'utf8');

    const migratedSrv = await startTestServer(legacyDir);
    try {
      const snap = await migratedSrv.ctx.db.readSnapshot();
      assert.equal(snap.schemaVersion, 2);
      assert.equal(snap.authCredentials.length, seed.users.length);
      assert.equal(snap.rooms.length, 31);
      // Login works immediately after automatic v1 -> v2 migration
      await loginAs(migratedSrv.baseUrl, 'faculty@classora.demo', 'Faculty@123');
    } finally {
      await migratedSrv.close();
    }
  } finally {
    await fs.rm(legacyDir, { recursive: true, force: true });
  }
});

async function main() {
  let passed = 0;
  for (const t of tests) {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'classora-fullstack-test-'));
    try {
      await t.run(tmpDir);
      passed++;
      console.log(`PASS: ${t.name}`);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  }
  console.log(`\n${passed}/${tests.length} CLASSORA full-stack integration tests passed.`);
}

main().catch((err) => {
  console.error('INTEGRATION TEST FAILURE:', err);
  process.exit(1);
});
