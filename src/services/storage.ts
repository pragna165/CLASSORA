import { createInitialDatabase } from '../data/seedData';
import { ClassoraDatabase } from '../types';

const DB_STORAGE_KEY = 'classora_db_v1';
const SESSION_STORAGE_KEY = 'classora_session_v1';

export function isFirebaseConfigured(): boolean {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return Boolean(env?.VITE_FIREBASE_API_KEY && env?.VITE_FIREBASE_PROJECT_ID);
}

export function loadDatabase(): ClassoraDatabase {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) {
      const seed = createInitialDatabase();
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as ClassoraDatabase;
    if (!parsed || !Array.isArray(parsed.rooms) || parsed.rooms.length === 0) {
      const seed = createInitialDatabase();
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    // Preserve all existing rooms/timetables/logs while seamlessly migrating Student accounts & notifications
    const seed = createInitialDatabase();
    let migrated = false;
    if (!Array.isArray(parsed.users)) {
      parsed.users = seed.users;
      migrated = true;
    }
    if (!Array.isArray(parsed.activityLogs)) {
      parsed.activityLogs = seed.activityLogs;
      migrated = true;
    }
    if (!Array.isArray(parsed.notifications)) {
      parsed.notifications = seed.notifications;
      migrated = true;
    }
    const existingEmails = new Set(parsed.users.map((u) => u.email.toLowerCase()));
    for (const seedUser of seed.users) {
      if (!existingEmails.has(seedUser.email.toLowerCase())) {
        parsed.users.push(seedUser);
        migrated = true;
      }
    }
    if (migrated) {
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    const seed = createInitialDatabase();
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }
}

export function saveDatabase(db: ClassoraDatabase): void {
  const updated: ClassoraDatabase = {
    ...db,
    lastUpdated: new Date().toISOString(),
  };
  localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(updated));
}

export function resetDatabaseToSeed(): ClassoraDatabase {
  const seed = createInitialDatabase();
  localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(seed));
  return seed;
}

export function loadSessionUserId(): string | null {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveSessionUserId(userId: string | null): void {
  try {
    if (userId) {
      localStorage.setItem(SESSION_STORAGE_KEY, userId);
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escape).join(','),
    ...rows.map((row) => row.map(escape).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
