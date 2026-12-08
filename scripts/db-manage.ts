import 'dotenv/config';
import { LocalJsonDatabase } from '../src/backend/local/LocalJsonDatabase';

async function main() {
  const command = (process.argv[2] ?? 'status').toLowerCase();
  const db = new LocalJsonDatabase();

  if (command === 'init' || command === 'migrate' || command === 'seed') {
    const snap = await db.initialize();
    console.log(
      `[CLASSORA DB] Initialized & migrated (schema v${snap.schemaVersion}): ${snap.buildings.length} buildings, ${snap.rooms.length} rooms, ${snap.courses.length} courses, ${snap.sections.length} sections, ${snap.timetableEvents.length} timetable events, ${snap.profiles.length} profiles.`
    );
    return;
  }

  if (command === 'backup') {
    const label = process.argv[3] ?? 'cli';
    const backupFile = await db.createBackup(label);
    console.log(`[CLASSORA DB] Backup written atomically to: ${backupFile}`);
    return;
  }

  if (command === 'reset') {
    const backupBefore = await db.createBackup('pre-reset');
    const fresh = await db.resetToSeed();
    console.log(`[CLASSORA DB] Pre-reset backup saved: ${backupBefore}`);
    console.log(
      `[CLASSORA DB] Reset complete (schema v${fresh.schemaVersion}): ${fresh.rooms.length} rooms, ${fresh.timetableEvents.length} timetable events.`
    );
    return;
  }

  if (command === 'status') {
    const snap = await db.initialize();
    console.log(
      JSON.stringify(
        {
          dbFilePath: db.dbFilePath,
          schemaVersion: snap.schemaVersion,
          migrationsApplied: snap.migrationsApplied,
          updatedAt: snap.updatedAt,
          counts: {
            buildings: snap.buildings.length,
            rooms: snap.rooms.length,
            courses: snap.courses.length,
            sections: snap.sections.length,
            subjects: snap.subjects.length,
            timetableEvents: snap.timetableEvents.length,
            profiles: snap.profiles.length,
            notifications: snap.notifications.length,
            activityLogs: snap.activityLogs.length,
            importBatches: snap.importBatches.length,
          },
        },
        null,
        2
      )
    );
    return;
  }

  console.error(`Unknown db command "${command}". Use: status | init | migrate | seed | backup | reset`);
  process.exit(1);
}

main().catch((err) => {
  console.error('[CLASSORA DB] Error:', err);
  process.exit(1);
});
