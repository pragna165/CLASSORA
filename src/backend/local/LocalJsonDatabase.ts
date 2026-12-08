import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createInitialDatabase } from '../../data/seedData';
import {
  ActivityLog,
  Building,
  Course,
  ImportBatch,
  Room,
  RoomBooking,
  Section,
  StudentNotification,
  Subject,
  TimetableEvent,
} from '../../types';
import { ConfigurationError, DatabaseError } from '../errors/BackendError';
import { AuthCredentialRecord, UserProfile } from '../types/contracts';
import { buildLocalAuthSeedRecords, LocalSeedPasswordConfig } from './localDevAuthSeed';

export const CURRENT_LOCAL_SCHEMA_VERSION = 2;

export interface LocalDbSnapshot {
  schemaVersion: number;
  migrationsApplied: string[];
  createdAt: string;
  updatedAt: string;
  buildings: Building[];
  rooms: Room[];
  courses: Course[];
  sections: Section[];
  subjects: Subject[];
  timetableEvents: TimetableEvent[];
  bookings: RoomBooking[];
  profiles: UserProfile[];
  authCredentials: AuthCredentialRecord[];
  notifications: StudentNotification[];
  activityLogs: ActivityLog[];
  importBatches: ImportBatch[];
}

function confinePath(baseDir: string, targetName: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, targetName);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(resolvedBase + path.sep)
  ) {
    throw new ConfigurationError('Refusing filesystem access outside confined data directory.');
  }
  return resolvedTarget;
}

/**
 * Atomic, mutex-serialized local JSON persistence store for CLASSORA.
 * - Survives server restarts
 * - Prevents partial/corrupted JSON writes via temp-file + POSIX rename
 * - Serializes concurrent mutations via an internal async write queue
 * - Supports schema migrations, backups, and seed resets
 */
export class LocalJsonDatabase {
  public readonly dataDir: string;
  public readonly dbFilePath: string;
  public readonly backupsDir: string;
  public readonly tmpDir: string;

  private cache: LocalDbSnapshot | null = null;
  private writeQueue: Promise<unknown> = Promise.resolve();
  private initPromise: Promise<LocalDbSnapshot> | null = null;

  constructor(dataDir?: string, private readonly seedOverrides?: LocalSeedPasswordConfig) {
    const base = dataDir ?? process.env.CLASSORA_DATA_DIR ?? path.resolve(process.cwd(), 'data');
    this.dataDir = path.resolve(base);
    this.dbFilePath = confinePath(this.dataDir, 'classora.db.json');
    this.backupsDir = confinePath(this.dataDir, 'backups');
    this.tmpDir = confinePath(this.dataDir, 'tmp');
  }

  private async ensureDirectories(): Promise<void> {
    await fs.mkdir(this.dataDir, { recursive: true });
    await fs.mkdir(this.backupsDir, { recursive: true });
    await fs.mkdir(this.tmpDir, { recursive: true });
  }

  private async atomicWrite(snapshot: LocalDbSnapshot): Promise<void> {
    await this.ensureDirectories();
    const tmpName = `.classora-${process.pid}-${crypto.randomBytes(6).toString('hex')}.tmp.json`;
    const tmpPath = confinePath(this.dataDir, tmpName);
    const payload = JSON.stringify(snapshot, null, 2);
    await fs.writeFile(tmpPath, payload, { encoding: 'utf8', mode: 0o600 });
    await fs.rename(tmpPath, this.dbFilePath);
  }

  private async buildInitialSnapshot(): Promise<LocalDbSnapshot> {
    const seed = createInitialDatabase();
    const profiles: UserProfile[] = seed.users.map((u) => {
      const { password: _pw, ...profile } = u;
      return profile;
    });
    const authCredentials = await buildLocalAuthSeedRecords(profiles, this.seedOverrides);
    const now = new Date().toISOString();

    return {
      schemaVersion: CURRENT_LOCAL_SCHEMA_VERSION,
      migrationsApplied: [
        '0001_initial_campus_seed',
        '0002_auth_hashes_and_import_batches',
      ],
      createdAt: now,
      updatedAt: now,
      buildings: seed.buildings,
      rooms: seed.rooms,
      courses: seed.courses,
      sections: seed.sections,
      subjects: seed.subjects,
      timetableEvents: seed.timetableEvents,
      bookings: seed.bookings ?? [],
      profiles,
      authCredentials,
      notifications: seed.notifications,
      activityLogs: seed.activityLogs,
      importBatches: [],
    };
  }

  private async migrateIfNeeded(raw: Partial<LocalDbSnapshot>): Promise<{
    snapshot: LocalDbSnapshot;
    migrated: boolean;
  }> {
    const seed = createInitialDatabase();
    let migrated = false;
    const now = new Date().toISOString();
    const applied = Array.isArray(raw.migrationsApplied) ? [...raw.migrationsApplied] : [];

    // Support migrating legacy v1 or ClassoraDatabase-shaped JSON safely without losing rooms/timetables
    const rawLegacyUsers = (raw as { users?: UserProfile[] }).users;
    const profiles: UserProfile[] = Array.isArray(raw.profiles)
      ? raw.profiles
      : Array.isArray(rawLegacyUsers)
        ? rawLegacyUsers.map((u) => {
            const copy = { ...u } as UserProfile & { password?: string };
            delete copy.password;
            return copy;
          })
        : seed.users.map(({ password: _pw, ...rest }) => rest);

    if (!Array.isArray(raw.profiles)) migrated = true;

    let authCredentials = Array.isArray(raw.authCredentials) ? [...raw.authCredentials] : [];
    if (authCredentials.length === 0) {
      authCredentials = await buildLocalAuthSeedRecords(profiles, this.seedOverrides);
      migrated = true;
    }

    const snapshot: LocalDbSnapshot = {
      schemaVersion: CURRENT_LOCAL_SCHEMA_VERSION,
      migrationsApplied: applied,
      createdAt: raw.createdAt ?? now,
      updatedAt: now,
      buildings: Array.isArray(raw.buildings) && raw.buildings.length > 0 ? raw.buildings : seed.buildings,
      rooms: Array.isArray(raw.rooms) && raw.rooms.length > 0 ? raw.rooms : seed.rooms,
      courses: Array.isArray(raw.courses) && raw.courses.length > 0 ? raw.courses : seed.courses,
      sections: Array.isArray(raw.sections) && raw.sections.length > 0 ? raw.sections : seed.sections,
      subjects: Array.isArray(raw.subjects) ? raw.subjects : seed.subjects,
      timetableEvents: Array.isArray(raw.timetableEvents) ? raw.timetableEvents : seed.timetableEvents,
      bookings: Array.isArray(raw.bookings) ? raw.bookings : [],
      profiles,
      authCredentials,
      notifications: Array.isArray(raw.notifications) ? raw.notifications : seed.notifications,
      activityLogs: Array.isArray(raw.activityLogs) ? raw.activityLogs : seed.activityLogs,
      importBatches: Array.isArray(raw.importBatches) ? raw.importBatches : [],
    };

    if ((raw.schemaVersion ?? 1) < CURRENT_LOCAL_SCHEMA_VERSION) {
      migrated = true;
    }
    if (!snapshot.migrationsApplied.includes('0002_auth_hashes_and_import_batches')) {
      snapshot.migrationsApplied.push('0002_auth_hashes_and_import_batches');
      migrated = true;
    }

    return { snapshot, migrated };
  }

  public async initialize(): Promise<LocalDbSnapshot> {
    if (this.cache) return structuredClone(this.cache);
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      await this.ensureDirectories();
      try {
        const text = await fs.readFile(this.dbFilePath, 'utf8');
        const parsed = JSON.parse(text) as Partial<LocalDbSnapshot>;
        const { snapshot, migrated } = await this.migrateIfNeeded(parsed);
        if (migrated) {
          await this.atomicWrite(snapshot);
        }
        this.cache = snapshot;
        return structuredClone(snapshot);
      } catch (err) {
        const nodeErr = err as NodeJS.ErrnoException;
        if (nodeErr.code === 'ENOENT') {
          const initial = await this.buildInitialSnapshot();
          await this.atomicWrite(initial);
          this.cache = initial;
          return structuredClone(initial);
        }
        throw new DatabaseError(`Failed to load local database at ${this.dbFilePath}: ${nodeErr.message}`);
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  public async readSnapshot(): Promise<LocalDbSnapshot> {
    if (!this.cache) {
      return this.initialize();
    }
    return structuredClone(this.cache);
  }

  /**
   * Serializes read-modify-write transactions safely across concurrent requests.
   */
  public async mutate<T>(
    mutator: (draft: LocalDbSnapshot) => Promise<T> | T
  ): Promise<T> {
    const task = this.writeQueue.then(async () => {
      const current = await this.readSnapshot();
      const result = await mutator(current);
      current.updatedAt = new Date().toISOString();
      await this.atomicWrite(current);
      this.cache = current;
      return result;
    });

    // Keep queue alive even if one transaction throws validation/conflict error
    this.writeQueue = task.then(
      () => undefined,
      () => undefined
    );

    return task;
  }

  public async createBackup(label = 'manual'): Promise<string> {
    const snapshot = await this.readSnapshot();
    await this.ensureDirectories();
    const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'backup';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `classora-${safeLabel}-${stamp}.json`;
    const backupPath = confinePath(this.backupsDir, filename);
    await fs.writeFile(backupPath, JSON.stringify(snapshot, null, 2), { encoding: 'utf8', mode: 0o600 });
    return backupPath;
  }

  public async resetToSeed(): Promise<LocalDbSnapshot> {
    return this.mutate(async (draft) => {
      const fresh = await this.buildInitialSnapshot();
      Object.assign(draft, fresh);
      return structuredClone(fresh);
    });
  }

  public async flush(): Promise<void> {
    await this.writeQueue;
  }
}
