import crypto from 'node:crypto';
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
import { IClassoraRepositories } from '../repositories/interfaces';
import {
  ActivityLogFilter,
  ListRoomBookingsFilter,
  ListRoomsFilter,
  ListTimetableFilter,
  UserProfile,
} from '../types/contracts';
import { LocalJsonDatabase } from './LocalJsonDatabase';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

/**
 * Persistent local JSON implementation of IClassoraRepositories.
 * Swappable 1:1 with SupabaseRepositories without modifying any domain or service business logic.
 */
export function createPersistentJsonRepositories(db: LocalJsonDatabase): IClassoraRepositories {
  return {
    buildings: {
      async findAll() {
        const snap = await db.readSnapshot();
        return snap.buildings;
      },
      async findById(id) {
        const snap = await db.readSnapshot();
        return snap.buildings.find((b) => b.id === id) ?? null;
      },
      async findByCode(code) {
        const snap = await db.readSnapshot();
        const needle = code.trim().toLowerCase();
        return snap.buildings.find((b) => b.code.trim().toLowerCase() === needle) ?? null;
      },
      async update(building: Building) {
        return db.mutate((draft) => {
          const idx = draft.buildings.findIndex((b) => b.id === building.id);
          if (idx >= 0) draft.buildings[idx] = structuredClone(building);
          return structuredClone(building);
        });
      },
    },

    rooms: {
      async findAll(filter?: ListRoomsFilter) {
        const snap = await db.readSnapshot();
        return snap.rooms
          .filter((r) => {
            if (filter?.buildingCode && filter.buildingCode !== 'ALL' && r.buildingCode !== filter.buildingCode) {
              return false;
            }
            if (filter?.floorNumber !== undefined && r.floorNumber !== filter.floorNumber) return false;
            if (filter?.roomType && r.roomType !== filter.roomType) return false;
            if (filter?.isActive !== undefined && r.isActive !== filter.isActive) return false;
            if (filter?.timetableConfigured !== undefined && r.timetableConfigured !== filter.timetableConfigured) {
              return false;
            }
            if (filter?.search?.trim()) {
              const q = filter.search.trim().toLowerCase();
              if (!`${r.code} ${r.name} ${r.floorLabel}`.toLowerCase().includes(q)) return false;
            }
            return true;
          })
          .sort((a, b) => a.code.localeCompare(b.code));
      },
      async findById(id) {
        const snap = await db.readSnapshot();
        return snap.rooms.find((r) => r.id === id) ?? null;
      },
      async findByCode(code) {
        const snap = await db.readSnapshot();
        const needle = code.trim().toLowerCase();
        return snap.rooms.find((r) => r.code.trim().toLowerCase() === needle) ?? null;
      },
      async create(room) {
        return db.mutate((draft) => {
          const created: Room = { ...structuredClone(room), id: makeId('rm') };
          draft.rooms.push(created);
          return structuredClone(created);
        });
      },
      async update(room) {
        return db.mutate((draft) => {
          const idx = draft.rooms.findIndex((r) => r.id === room.id);
          if (idx >= 0) draft.rooms[idx] = structuredClone(room);
          return structuredClone(room);
        });
      },
      async delete(id) {
        await db.mutate((draft) => {
          draft.rooms = draft.rooms.filter((r) => r.id !== id);
          for (const sec of draft.sections) {
            if (sec.defaultRoomId === id) {
              delete sec.defaultRoomId;
            }
          }
        });
      },
      async setTimetableConfigured(roomIds, configured) {
        if (roomIds.length === 0) return;
        const set = new Set(roomIds);
        await db.mutate((draft) => {
          for (const r of draft.rooms) {
            if (set.has(r.id)) r.timetableConfigured = configured;
          }
        });
      },
    },

    courses: {
      async findAll() {
        const snap = await db.readSnapshot();
        return snap.courses;
      },
      async findById(id) {
        const snap = await db.readSnapshot();
        return snap.courses.find((c) => c.id === id) ?? null;
      },
      async findByCode(code) {
        const snap = await db.readSnapshot();
        const needle = code.trim().toLowerCase();
        return snap.courses.find((c) => c.code.trim().toLowerCase() === needle) ?? null;
      },
      async create(course) {
        return db.mutate((draft) => {
          const created: Course = { ...structuredClone(course), id: makeId('crs') };
          draft.courses.push(created);
          return structuredClone(created);
        });
      },
      async update(course) {
        return db.mutate((draft) => {
          const idx = draft.courses.findIndex((c) => c.id === course.id);
          if (idx >= 0) draft.courses[idx] = structuredClone(course);
          return structuredClone(course);
        });
      },
    },

    sections: {
      async findAll() {
        const snap = await db.readSnapshot();
        return snap.sections;
      },
      async findById(id) {
        const snap = await db.readSnapshot();
        return snap.sections.find((s) => s.id === id) ?? null;
      },
      async findByName(name) {
        const snap = await db.readSnapshot();
        const needle = name.trim().toLowerCase();
        return snap.sections.find((s) => s.name.trim().toLowerCase() === needle) ?? null;
      },
      async findByCourseId(courseId) {
        const snap = await db.readSnapshot();
        return snap.sections.filter((s) => s.courseId === courseId);
      },
      async create(section) {
        return db.mutate((draft) => {
          const created: Section = { ...structuredClone(section), id: makeId('sec') };
          draft.sections.push(created);
          return structuredClone(created);
        });
      },
      async update(section) {
        return db.mutate((draft) => {
          const idx = draft.sections.findIndex((s) => s.id === section.id);
          if (idx >= 0) draft.sections[idx] = structuredClone(section);
          return structuredClone(section);
        });
      },
      async delete(id) {
        await db.mutate((draft) => {
          draft.sections = draft.sections.filter((s) => s.id !== id);
        });
      },
    },

    subjects: {
      async findAll() {
        const snap = await db.readSnapshot();
        return snap.subjects.sort((a, b) => a.code.localeCompare(b.code));
      },
      async findById(id) {
        const snap = await db.readSnapshot();
        return snap.subjects.find((s) => s.id === id) ?? null;
      },
      async findByCode(code) {
        const snap = await db.readSnapshot();
        const needle = code.trim().toLowerCase();
        return snap.subjects.find((s) => s.code.trim().toLowerCase() === needle) ?? null;
      },
      async create(subject) {
        return db.mutate((draft) => {
          const created: Subject = { ...structuredClone(subject), id: makeId('sub') };
          draft.subjects.push(created);
          return structuredClone(created);
        });
      },
      async update(subject) {
        return db.mutate((draft) => {
          const idx = draft.subjects.findIndex((s) => s.id === subject.id);
          if (idx >= 0) draft.subjects[idx] = structuredClone(subject);
          return structuredClone(subject);
        });
      },
      async delete(id) {
        await db.mutate((draft) => {
          draft.subjects = draft.subjects.filter((s) => s.id !== id);
        });
      },
    },

    timetable: {
      async findAll(filter?: ListTimetableFilter) {
        const snap = await db.readSnapshot();
        return snap.timetableEvents.filter((e) => {
          if (filter?.sectionId && e.sectionId !== filter.sectionId) return false;
          if (filter?.roomId && e.roomId !== filter.roomId) return false;
          if (filter?.facultyId && e.facultyId !== filter.facultyId) return false;
          if (filter?.facultyName) {
            if ((e.facultyName ?? '').trim().toLowerCase() !== filter.facultyName.trim().toLowerCase()) {
              return false;
            }
          }
          if (filter?.day && e.day !== filter.day) return false;
          if (filter?.eventType && e.eventType !== filter.eventType) return false;
          return true;
        });
      },
      async findById(id) {
        const snap = await db.readSnapshot();
        return snap.timetableEvents.find((e) => e.id === id) ?? null;
      },
      async create(event) {
        return db.mutate((draft) => {
          const created: TimetableEvent = {
            ...structuredClone(event),
            id: makeId('evt'),
            createdAt: new Date().toISOString(),
          };
          draft.timetableEvents.push(created);
          return structuredClone(created);
        });
      },
      async createMany(events) {
        if (events.length === 0) return [];
        return db.mutate((draft) => {
          const now = new Date().toISOString();
          const created: TimetableEvent[] = events.map((e) => ({
            ...structuredClone(e),
            id: makeId('evt'),
            createdAt: now,
          }));
          draft.timetableEvents.push(...created);
          return structuredClone(created);
        });
      },
      async update(event) {
        return db.mutate((draft) => {
          const idx = draft.timetableEvents.findIndex((e) => e.id === event.id);
          if (idx >= 0) draft.timetableEvents[idx] = structuredClone(event);
          return structuredClone(event);
        });
      },
      async updateSectionNameBySectionId(sectionId, sectionName) {
        await db.mutate((draft) => {
          for (const e of draft.timetableEvents) {
            if (e.sectionId === sectionId) e.sectionName = sectionName;
          }
        });
      },
      async delete(id) {
        await db.mutate((draft) => {
          draft.timetableEvents = draft.timetableEvents.filter((e) => e.id !== id);
        });
      },
      async deleteBySectionId(sectionId) {
        await db.mutate((draft) => {
          draft.timetableEvents = draft.timetableEvents.filter((e) => e.sectionId !== sectionId);
        });
      },
    },

    profiles: {
      async findAll() {
        const snap = await db.readSnapshot();
        return snap.profiles;
      },
      async findByRole(role) {
        const snap = await db.readSnapshot();
        return snap.profiles.filter((p) => p.role === role);
      },
      async findById(id) {
        const snap = await db.readSnapshot();
        return snap.profiles.find((p) => p.id === id) ?? null;
      },
      async findByEmail(email) {
        const snap = await db.readSnapshot();
        const needle = email.trim().toLowerCase();
        return snap.profiles.find((p) => p.email.trim().toLowerCase() === needle) ?? null;
      },
      async create(profile) {
        return db.mutate((draft) => {
          const created: UserProfile = {
            ...structuredClone(profile),
            id: makeId('usr'),
            createdAt: new Date().toISOString(),
          };
          draft.profiles.push(created);
          return structuredClone(created);
        });
      },
      async update(profile) {
        return db.mutate((draft) => {
          const idx = draft.profiles.findIndex((p) => p.id === profile.id);
          if (idx >= 0) draft.profiles[idx] = structuredClone(profile);
          return structuredClone(profile);
        });
      },
      async syncSectionMetadata(sectionId, sectionName, courseCode, year) {
        await db.mutate((draft) => {
          for (const p of draft.profiles) {
            if (p.sectionId === sectionId) {
              p.sectionName = sectionName;
              p.courseCode = courseCode;
              p.year = year;
            }
          }
        });
      },
    },

    notifications: {
      async findAll() {
        const snap = await db.readSnapshot();
        return snap.notifications.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      },
      async findById(id) {
        const snap = await db.readSnapshot();
        return snap.notifications.find((n) => n.id === id) ?? null;
      },
      async create(notification) {
        return db.mutate((draft) => {
          const created: StudentNotification = {
            ...structuredClone(notification),
            id: makeId('notif'),
            timestamp: new Date().toISOString(),
          };
          draft.notifications.unshift(created);
          return structuredClone(created);
        });
      },
      async createMany(batch) {
        if (batch.length === 0) return [];
        return db.mutate((draft) => {
          const now = new Date().toISOString();
          const created: StudentNotification[] = batch.map((n) => ({
            ...structuredClone(n),
            id: makeId('notif'),
            timestamp: now,
          }));
          draft.notifications.unshift(...created);
          return structuredClone(created);
        });
      },
      async markRead(notificationId, userId) {
        return db.mutate((draft) => {
          const target = draft.notifications.find((n) => n.id === notificationId);
          if (!target) return null;
          if (!target.readByUserIds.includes(userId)) {
            target.readByUserIds.push(userId);
          }
          return structuredClone(target);
        });
      },
      async markAllReadForUser(userId, sectionId) {
        return db.mutate((draft) => {
          let count = 0;
          for (const n of draft.notifications) {
            const applies =
              n.recipientUserId === userId ||
              !n.sectionId ||
              n.sectionId === 'ALL' ||
              (sectionId !== undefined && n.sectionId === sectionId);
            if (applies && !n.readByUserIds.includes(userId)) {
              n.readByUserIds.push(userId);
              count++;
            }
          }
          return count;
        });
      },
    },

    activityLogs: {
      async findAll(filter?: ActivityLogFilter) {
        const snap = await db.readSnapshot();
        const filtered = snap.activityLogs.filter((l) => {
          if (filter?.targetType && filter.targetType !== 'ALL' && l.targetType !== filter.targetType) {
            return false;
          }
          if (filter?.actorEmail && l.actorEmail.toLowerCase() !== filter.actorEmail.trim().toLowerCase()) {
            return false;
          }
          if (filter?.search?.trim()) {
            const q = filter.search.trim().toLowerCase();
            if (!`${l.details} ${l.actorName} ${l.targetLabel} ${l.action}`.toLowerCase().includes(q)) {
              return false;
            }
          }
          return true;
        });
        const sorted = [...filtered].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        return filter?.limit ? sorted.slice(0, filter.limit) : sorted;
      },
      async create(log) {
        return db.mutate((draft) => {
          const created: ActivityLog = {
            ...structuredClone(log),
            id: makeId('log'),
            timestamp: new Date().toISOString(),
          };
          draft.activityLogs.unshift(created);
          return structuredClone(created);
        });
      },
    },

    authCredentials: {
      async findByEmail(email) {
        const snap = await db.readSnapshot();
        const needle = email.trim().toLowerCase();
        return snap.authCredentials.find((c) => c.email.trim().toLowerCase() === needle) ?? null;
      },
      async findByUserId(userId) {
        const snap = await db.readSnapshot();
        return snap.authCredentials.find((c) => c.userId === userId) ?? null;
      },
      async upsert(record) {
        await db.mutate((draft) => {
          const idx = draft.authCredentials.findIndex((c) => c.userId === record.userId);
          if (idx >= 0) {
            draft.authCredentials[idx] = structuredClone(record);
          } else {
            draft.authCredentials.push(structuredClone(record));
          }
        });
      },
    },

    importBatches: {
      async findAll() {
        const snap = await db.readSnapshot();
        return snap.importBatches.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
      },
      async findById(id) {
        const snap = await db.readSnapshot();
        return snap.importBatches.find((b) => b.id === id) ?? null;
      },
      async create(batch) {
        return db.mutate((draft) => {
          const created: ImportBatch = { ...structuredClone(batch), id: makeId('impbatch') };
          draft.importBatches.unshift(created);
          return structuredClone(created);
        });
      },
      async update(batch) {
        return db.mutate((draft) => {
          const idx = draft.importBatches.findIndex((b) => b.id === batch.id);
          if (idx >= 0) draft.importBatches[idx] = structuredClone(batch);
          return structuredClone(batch);
        });
      },
    },

    bookings: {
      async findAll(filter?: ListRoomBookingsFilter) {
        const snap = await db.readSnapshot();
        const bookings = Array.isArray(snap.bookings) ? snap.bookings : [];
        return bookings
          .filter((b) => {
            if (filter?.status && filter.status !== 'ALL' && b.status !== filter.status) return false;
            if (filter?.date && b.date !== filter.date) return false;
            if (filter?.roomId && b.roomId !== filter.roomId) return false;
            if (filter?.requestedByUserId && b.requestedByUserId !== filter.requestedByUserId) return false;
            return true;
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      },
      async findById(id) {
        const snap = await db.readSnapshot();
        const bookings = Array.isArray(snap.bookings) ? snap.bookings : [];
        return bookings.find((b) => b.id === id) ?? null;
      },
      async create(booking) {
        return db.mutate((draft) => {
          if (!Array.isArray(draft.bookings)) draft.bookings = [];
          const created: RoomBooking = {
            ...structuredClone(booking),
            id: makeId('bkg'),
            createdAt: new Date().toISOString(),
          };
          draft.bookings.unshift(created);
          return structuredClone(created);
        });
      },
      async update(booking) {
        return db.mutate((draft) => {
          if (!Array.isArray(draft.bookings)) draft.bookings = [];
          const idx = draft.bookings.findIndex((b) => b.id === booking.id);
          if (idx >= 0) draft.bookings[idx] = structuredClone(booking);
          return structuredClone(booking);
        });
      },
    },
  };
}
