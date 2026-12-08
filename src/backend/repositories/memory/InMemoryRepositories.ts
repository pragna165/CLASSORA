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
} from '../../../types';
import {
  ActivityLogFilter,
  AuthCredentialRecord,
  ListRoomBookingsFilter,
  ListRoomsFilter,
  ListTimetableFilter,
  UserProfile,
} from '../../types/contracts';
import { IClassoraRepositories } from '../interfaces';

export interface InMemoryStoreSeed {
  buildings?: Building[];
  rooms?: Room[];
  courses?: Course[];
  sections?: Section[];
  subjects?: Subject[];
  timetableEvents?: TimetableEvent[];
  bookings?: RoomBooking[];
  profiles?: UserProfile[];
  notifications?: StudentNotification[];
  activityLogs?: ActivityLog[];
  authCredentials?: AuthCredentialRecord[];
  importBatches?: ImportBatch[];
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Pure in-memory repository adapter implementing IClassoraRepositories.
 * Intended for deterministic unit testing and dry-run business logic verification without live DB.
 */
export function createInMemoryRepositories(seed: InMemoryStoreSeed = {}): IClassoraRepositories {
  const buildings = structuredClone(seed.buildings ?? []);
  let rooms = structuredClone(seed.rooms ?? []);
  const courses = structuredClone(seed.courses ?? []);
  let sections = structuredClone(seed.sections ?? []);
  let subjects = structuredClone(seed.subjects ?? []);
  let events = structuredClone(seed.timetableEvents ?? []);
  const profiles = structuredClone(seed.profiles ?? []);
  const notifications = structuredClone(seed.notifications ?? []);
  const bookings = structuredClone(seed.bookings ?? []);
  const logs = structuredClone(seed.activityLogs ?? []);
  const authCredentials = structuredClone(seed.authCredentials ?? []);
  const importBatches = structuredClone(seed.importBatches ?? []);

  return {
    buildings: {
      async findAll() {
        return structuredClone(buildings);
      },
      async findById(id) {
        return structuredClone(buildings.find((b) => b.id === id) ?? null);
      },
      async findByCode(code) {
        const needle = code.trim().toLowerCase();
        return structuredClone(buildings.find((b) => b.code.toLowerCase() === needle) ?? null);
      },
      async update(building) {
        const idx = buildings.findIndex((b) => b.id === building.id);
        if (idx >= 0) buildings[idx] = structuredClone(building);
        return structuredClone(building);
      },
    },
    rooms: {
      async findAll(filter?: ListRoomsFilter) {
        return structuredClone(
          rooms
            .filter((r) => {
              if (filter?.buildingCode && filter.buildingCode !== 'ALL' && r.buildingCode !== filter.buildingCode) return false;
              if (filter?.floorNumber !== undefined && r.floorNumber !== filter.floorNumber) return false;
              if (filter?.roomType && r.roomType !== filter.roomType) return false;
              if (filter?.isActive !== undefined && r.isActive !== filter.isActive) return false;
              if (filter?.timetableConfigured !== undefined && r.timetableConfigured !== filter.timetableConfigured) return false;
              if (filter?.search?.trim()) {
                const q = filter.search.trim().toLowerCase();
                if (!`${r.code} ${r.name} ${r.floorLabel}`.toLowerCase().includes(q)) return false;
              }
              return true;
            })
            .sort((a, b) => a.code.localeCompare(b.code))
        );
      },
      async findById(id) {
        return structuredClone(rooms.find((r) => r.id === id) ?? null);
      },
      async findByCode(code) {
        const needle = code.trim().toLowerCase();
        return structuredClone(rooms.find((r) => r.code.trim().toLowerCase() === needle) ?? null);
      },
      async create(room) {
        const created: Room = { ...structuredClone(room), id: makeId('rm') };
        rooms.push(created);
        return structuredClone(created);
      },
      async update(room) {
        const idx = rooms.findIndex((r) => r.id === room.id);
        if (idx >= 0) rooms[idx] = structuredClone(room);
        return structuredClone(room);
      },
      async delete(id) {
        rooms = rooms.filter((r) => r.id !== id);
      },
      async setTimetableConfigured(roomIds, configured) {
        const set = new Set(roomIds);
        for (const r of rooms) {
          if (set.has(r.id)) r.timetableConfigured = configured;
        }
      },
    },
    courses: {
      async findAll() {
        return structuredClone(courses);
      },
      async findById(id) {
        return structuredClone(courses.find((c) => c.id === id) ?? null);
      },
      async findByCode(code) {
        const needle = code.trim().toLowerCase();
        return structuredClone(courses.find((c) => c.code.trim().toLowerCase() === needle) ?? null);
      },
      async create(course) {
        const created: Course = { ...structuredClone(course), id: makeId('crs') };
        courses.push(created);
        return structuredClone(created);
      },
      async update(course) {
        const idx = courses.findIndex((c) => c.id === course.id);
        if (idx >= 0) courses[idx] = structuredClone(course);
        return structuredClone(course);
      },
    },
    sections: {
      async findAll() {
        return structuredClone(sections);
      },
      async findById(id) {
        return structuredClone(sections.find((s) => s.id === id) ?? null);
      },
      async findByName(name) {
        const needle = name.trim().toLowerCase();
        return structuredClone(sections.find((s) => s.name.trim().toLowerCase() === needle) ?? null);
      },
      async findByCourseId(courseId) {
        return structuredClone(sections.filter((s) => s.courseId === courseId));
      },
      async create(section) {
        const created: Section = { ...structuredClone(section), id: makeId('sec') };
        sections.push(created);
        return structuredClone(created);
      },
      async update(section) {
        const idx = sections.findIndex((s) => s.id === section.id);
        if (idx >= 0) sections[idx] = structuredClone(section);
        return structuredClone(section);
      },
      async delete(id) {
        sections = sections.filter((s) => s.id !== id);
      },
    },
    subjects: {
      async findAll() {
        return structuredClone(subjects);
      },
      async findById(id) {
        return structuredClone(subjects.find((s) => s.id === id) ?? null);
      },
      async findByCode(code) {
        const needle = code.trim().toLowerCase();
        return structuredClone(subjects.find((s) => s.code.trim().toLowerCase() === needle) ?? null);
      },
      async create(subject) {
        const created: Subject = { ...structuredClone(subject), id: makeId('sub') };
        subjects.push(created);
        return structuredClone(created);
      },
      async update(subject) {
        const idx = subjects.findIndex((s) => s.id === subject.id);
        if (idx >= 0) subjects[idx] = structuredClone(subject);
        return structuredClone(subject);
      },
      async delete(id) {
        subjects = subjects.filter((s) => s.id !== id);
      },
    },
    timetable: {
      async findAll(filter?: ListTimetableFilter) {
        return structuredClone(
          events.filter((e) => {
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
          })
        );
      },
      async findById(id) {
        return structuredClone(events.find((e) => e.id === id) ?? null);
      },
      async create(event) {
        const created: TimetableEvent = {
          ...structuredClone(event),
          id: makeId('evt'),
          createdAt: new Date().toISOString(),
        };
        events.push(created);
        return structuredClone(created);
      },
      async createMany(batch) {
        const created = batch.map((e) => ({
          ...structuredClone(e),
          id: makeId('evt'),
          createdAt: new Date().toISOString(),
        }));
        events.push(...created);
        return structuredClone(created);
      },
      async update(event) {
        const idx = events.findIndex((e) => e.id === event.id);
        if (idx >= 0) events[idx] = structuredClone(event);
        return structuredClone(event);
      },
      async updateSectionNameBySectionId(sectionId, sectionName) {
        for (const e of events) {
          if (e.sectionId === sectionId) e.sectionName = sectionName;
        }
      },
      async delete(id) {
        events = events.filter((e) => e.id !== id);
      },
      async deleteBySectionId(sectionId) {
        events = events.filter((e) => e.sectionId !== sectionId);
      },
    },
    profiles: {
      async findAll() {
        return structuredClone(profiles);
      },
      async findByRole(role) {
        return structuredClone(profiles.filter((p) => p.role === role));
      },
      async findById(id) {
        return structuredClone(profiles.find((p) => p.id === id) ?? null);
      },
      async findByEmail(email) {
        const needle = email.trim().toLowerCase();
        return structuredClone(profiles.find((p) => p.email.trim().toLowerCase() === needle) ?? null);
      },
      async create(profile) {
        const created: UserProfile = {
          ...structuredClone(profile),
          id: makeId('usr'),
          createdAt: new Date().toISOString(),
        };
        profiles.push(created);
        return structuredClone(created);
      },
      async update(profile) {
        const idx = profiles.findIndex((p) => p.id === profile.id);
        if (idx >= 0) profiles[idx] = structuredClone(profile);
        return structuredClone(profile);
      },
      async syncSectionMetadata(sectionId, sectionName, courseCode, year) {
        for (const p of profiles) {
          if (p.sectionId === sectionId) {
            p.sectionName = sectionName;
            p.courseCode = courseCode;
            p.year = year;
          }
        }
      },
    },
    notifications: {
      async findAll() {
        return structuredClone(
          [...notifications].sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        );
      },
      async findById(id) {
        return structuredClone(notifications.find((n) => n.id === id) ?? null);
      },
      async create(notification) {
        const created: StudentNotification = {
          ...structuredClone(notification),
          id: makeId('notif'),
          timestamp: new Date().toISOString(),
        };
        notifications.unshift(created);
        return structuredClone(created);
      },
      async createMany(batch) {
        const created = batch.map((n) => ({
          ...structuredClone(n),
          id: makeId('notif'),
          timestamp: new Date().toISOString(),
        }));
        notifications.unshift(...created);
        return structuredClone(created);
      },
      async markRead(notificationId, userId) {
        const target = notifications.find((n) => n.id === notificationId);
        if (!target) return null;
        if (!target.readByUserIds.includes(userId)) {
          target.readByUserIds.push(userId);
        }
        return structuredClone(target);
      },
      async markAllReadForUser(userId, sectionId) {
        let count = 0;
        for (const n of notifications) {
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
      },
    },
    activityLogs: {
      async findAll(filter?: ActivityLogFilter) {
        const filtered = logs.filter((l) => {
          if (filter?.targetType && filter.targetType !== 'ALL' && l.targetType !== filter.targetType) return false;
          if (filter?.actorEmail && l.actorEmail.toLowerCase() !== filter.actorEmail.trim().toLowerCase()) return false;
          if (filter?.search?.trim()) {
            const q = filter.search.trim().toLowerCase();
            if (!`${l.details} ${l.actorName} ${l.targetLabel} ${l.action}`.toLowerCase().includes(q)) return false;
          }
          return true;
        });
        const sorted = [...filtered].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        return structuredClone(filter?.limit ? sorted.slice(0, filter.limit) : sorted);
      },
      async create(log) {
        const created: ActivityLog = {
          ...structuredClone(log),
          id: makeId('log'),
          timestamp: new Date().toISOString(),
        };
        logs.unshift(created);
        return structuredClone(created);
      },
    },
    authCredentials: {
      async findByEmail(email) {
        const needle = email.trim().toLowerCase();
        return structuredClone(authCredentials.find((c) => c.email.trim().toLowerCase() === needle) ?? null);
      },
      async findByUserId(userId) {
        return structuredClone(authCredentials.find((c) => c.userId === userId) ?? null);
      },
      async upsert(record) {
        const idx = authCredentials.findIndex((c) => c.userId === record.userId);
        if (idx >= 0) {
          authCredentials[idx] = structuredClone(record);
        } else {
          authCredentials.push(structuredClone(record));
        }
      },
    },
    importBatches: {
      async findAll() {
        return structuredClone([...importBatches].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)));
      },
      async findById(id) {
        return structuredClone(importBatches.find((b) => b.id === id) ?? null);
      },
      async create(batch) {
        const created: ImportBatch = { ...structuredClone(batch), id: makeId('impbatch') };
        importBatches.unshift(created);
        return structuredClone(created);
      },
      async update(batch) {
        const idx = importBatches.findIndex((b) => b.id === batch.id);
        if (idx >= 0) importBatches[idx] = structuredClone(batch);
        return structuredClone(batch);
      },
    },
    bookings: {
      async findAll(filter?: ListRoomBookingsFilter) {
        return structuredClone(
          bookings
            .filter((b) => {
              if (filter?.status && filter.status !== 'ALL' && b.status !== filter.status) return false;
              if (filter?.date && b.date !== filter.date) return false;
              if (filter?.roomId && b.roomId !== filter.roomId) return false;
              if (filter?.requestedByUserId && b.requestedByUserId !== filter.requestedByUserId) return false;
              return true;
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      async findById(id) {
        return structuredClone(bookings.find((b) => b.id === id) ?? null);
      },
      async create(booking) {
        const created: RoomBooking = {
          ...structuredClone(booking),
          id: makeId('bkg'),
          createdAt: new Date().toISOString(),
        };
        bookings.unshift(created);
        return structuredClone(created);
      },
      async update(booking) {
        const idx = bookings.findIndex((b) => b.id === booking.id);
        if (idx >= 0) bookings[idx] = structuredClone(booking);
        return structuredClone(booking);
      },
    },
  };
}
