import {
  ActivityLog,
  Building,
  Course,
  Room,
  Section,
  StudentNotification,
  Subject,
  TimetableEvent,
} from '../../../types';
import { DatabaseError } from '../../errors/BackendError';
import {
  ActivityLogFilter,
  ListRoomsFilter,
  ListTimetableFilter,
  UserProfile,
} from '../../types/contracts';
import {
  IActivityLogRepository,
  IBuildingRepository,
  IClassoraRepositories,
  ICourseRepository,
  INotificationRepository,
  IRoomRepository,
  ISectionRepository,
  ISubjectRepository,
  ITimetableRepository,
  IUserProfileRepository,
} from '../interfaces';
import { TypedSupabaseClient } from './SupabaseClientFactory';
import {
  mapActivityLogRow,
  mapBuildingRow,
  mapCourseRow,
  mapNotificationRow,
  mapProfileRow,
  mapRoomRow,
  mapSectionRow,
  mapSubjectRow,
  mapTimetableRow,
} from './mappers';

function unwrap<T>(result: { data: T | null; error: { message: string } | null }, op: string): T {
  if (result.error) {
    throw new DatabaseError(`Supabase ${op} failed: ${result.error.message}`);
  }
  if (result.data === null) {
    throw new DatabaseError(`Supabase ${op} returned null data.`);
  }
  return result.data;
}

export class SupabaseBuildingRepository implements IBuildingRepository {
  constructor(private readonly client: TypedSupabaseClient) {}

  async findAll(): Promise<Building[]> {
    const res = await this.client.from('buildings').select('*').order('code', { ascending: false });
    return unwrap(res, 'buildings.findAll').map(mapBuildingRow);
  }

  async findById(id: string): Promise<Building | null> {
    const res = await this.client.from('buildings').select('*').eq('id', id).maybeSingle();
    if (res.error) throw new DatabaseError(`buildings.findById failed: ${res.error.message}`);
    return res.data ? mapBuildingRow(res.data) : null;
  }

  async findByCode(code: string): Promise<Building | null> {
    const res = await this.client.from('buildings').select('*').ilike('code', code.trim()).maybeSingle();
    if (res.error) throw new DatabaseError(`buildings.findByCode failed: ${res.error.message}`);
    return res.data ? mapBuildingRow(res.data) : null;
  }

  async update(building: Building): Promise<Building> {
    const res = await this.client
      .from('buildings')
      .update({
        name: building.name,
        full_name: building.fullName,
        floors_count: building.floorsCount,
        floor_labels: building.floorLabels,
        description: building.description,
        updated_at: new Date().toISOString(),
      })
      .eq('id', building.id)
      .select()
      .single();
    return mapBuildingRow(unwrap(res, 'buildings.update'));
  }
}

export class SupabaseRoomRepository implements IRoomRepository {
  constructor(private readonly client: TypedSupabaseClient) {}

  async findAll(filter?: ListRoomsFilter): Promise<Room[]> {
    let query = this.client.from('rooms').select('*').order('code', { ascending: true });
    if (filter?.buildingCode && filter.buildingCode !== 'ALL') {
      query = query.eq('building_code', filter.buildingCode);
    }
    if (filter?.floorNumber !== undefined) {
      query = query.eq('floor_number', filter.floorNumber);
    }
    if (filter?.roomType) {
      query = query.eq('room_type', filter.roomType);
    }
    if (filter?.isActive !== undefined) {
      query = query.eq('is_active', filter.isActive);
    }
    if (filter?.timetableConfigured !== undefined) {
      query = query.eq('timetable_configured', filter.timetableConfigured);
    }
    const res = await query;
    let rooms = unwrap(res, 'rooms.findAll').map(mapRoomRow);
    if (filter?.search && filter.search.trim()) {
      const q = filter.search.trim().toLowerCase();
      rooms = rooms.filter((r) => `${r.code} ${r.name} ${r.floorLabel}`.toLowerCase().includes(q));
    }
    return rooms;
  }

  async findById(id: string): Promise<Room | null> {
    const res = await this.client.from('rooms').select('*').eq('id', id).maybeSingle();
    if (res.error) throw new DatabaseError(`rooms.findById failed: ${res.error.message}`);
    return res.data ? mapRoomRow(res.data) : null;
  }

  async findByCode(code: string): Promise<Room | null> {
    const res = await this.client.from('rooms').select('*').ilike('code', code.trim()).maybeSingle();
    if (res.error) throw new DatabaseError(`rooms.findByCode failed: ${res.error.message}`);
    return res.data ? mapRoomRow(res.data) : null;
  }

  async create(room: Omit<Room, 'id'>): Promise<Room> {
    const res = await this.client
      .from('rooms')
      .insert({
        code: room.code,
        name: room.name,
        building_id: room.buildingId,
        building_code: room.buildingCode,
        floor_number: room.floorNumber,
        floor_label: room.floorLabel,
        room_type: room.roomType,
        is_active: room.isActive,
        timetable_configured: room.timetableConfigured,
        capacity: room.capacity ?? null,
        equipment: room.equipment ?? null,
        notes: room.notes ?? null,
      })
      .select()
      .single();
    return mapRoomRow(unwrap(res, 'rooms.create'));
  }

  async update(room: Room): Promise<Room> {
    const res = await this.client
      .from('rooms')
      .update({
        code: room.code,
        name: room.name,
        building_id: room.buildingId,
        building_code: room.buildingCode,
        floor_number: room.floorNumber,
        floor_label: room.floorLabel,
        room_type: room.roomType,
        is_active: room.isActive,
        timetable_configured: room.timetableConfigured,
        capacity: room.capacity ?? null,
        equipment: room.equipment ?? null,
        notes: room.notes ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', room.id)
      .select()
      .single();
    return mapRoomRow(unwrap(res, 'rooms.update'));
  }

  async delete(id: string): Promise<void> {
    const res = await this.client.from('rooms').delete().eq('id', id);
    if (res.error) throw new DatabaseError(`rooms.delete failed: ${res.error.message}`);
  }

  async setTimetableConfigured(roomIds: string[], configured: boolean): Promise<void> {
    if (roomIds.length === 0) return;
    const res = await this.client
      .from('rooms')
      .update({ timetable_configured: configured, updated_at: new Date().toISOString() })
      .in('id', roomIds);
    if (res.error) {
      throw new DatabaseError(`rooms.setTimetableConfigured failed: ${res.error.message}`);
    }
  }
}

export class SupabaseCourseRepository implements ICourseRepository {
  constructor(private readonly client: TypedSupabaseClient) {}

  async findAll(): Promise<Course[]> {
    const res = await this.client.from('courses').select('*').order('code', { ascending: true });
    return unwrap(res, 'courses.findAll').map(mapCourseRow);
  }

  async findById(id: string): Promise<Course | null> {
    const res = await this.client.from('courses').select('*').eq('id', id).maybeSingle();
    if (res.error) throw new DatabaseError(`courses.findById failed: ${res.error.message}`);
    return res.data ? mapCourseRow(res.data) : null;
  }

  async findByCode(code: string): Promise<Course | null> {
    const res = await this.client.from('courses').select('*').ilike('code', code.trim()).maybeSingle();
    if (res.error) throw new DatabaseError(`courses.findByCode failed: ${res.error.message}`);
    return res.data ? mapCourseRow(res.data) : null;
  }

  async create(course: Omit<Course, 'id'>): Promise<Course> {
    const res = await this.client
      .from('courses')
      .insert({
        code: course.code,
        name: course.name,
        category: course.category,
        description: course.description,
        duration: course.duration,
      })
      .select()
      .single();
    return mapCourseRow(unwrap(res, 'courses.create'));
  }

  async update(course: Course): Promise<Course> {
    const res = await this.client
      .from('courses')
      .update({
        code: course.code,
        name: course.name,
        category: course.category,
        description: course.description,
        duration: course.duration,
        updated_at: new Date().toISOString(),
      })
      .eq('id', course.id)
      .select()
      .single();
    return mapCourseRow(unwrap(res, 'courses.update'));
  }
}

export class SupabaseSectionRepository implements ISectionRepository {
  constructor(private readonly client: TypedSupabaseClient) {}

  async findAll(): Promise<Section[]> {
    const res = await this.client.from('sections').select('*').order('name', { ascending: true });
    return unwrap(res, 'sections.findAll').map(mapSectionRow);
  }

  async findById(id: string): Promise<Section | null> {
    const res = await this.client.from('sections').select('*').eq('id', id).maybeSingle();
    if (res.error) throw new DatabaseError(`sections.findById failed: ${res.error.message}`);
    return res.data ? mapSectionRow(res.data) : null;
  }

  async findByName(name: string): Promise<Section | null> {
    const res = await this.client.from('sections').select('*').ilike('name', name.trim()).maybeSingle();
    if (res.error) throw new DatabaseError(`sections.findByName failed: ${res.error.message}`);
    return res.data ? mapSectionRow(res.data) : null;
  }

  async findByCourseId(courseId: string): Promise<Section[]> {
    const res = await this.client.from('sections').select('*').eq('course_id', courseId);
    return unwrap(res, 'sections.findByCourseId').map(mapSectionRow);
  }

  async create(section: Omit<Section, 'id'>): Promise<Section> {
    const res = await this.client
      .from('sections')
      .insert({
        name: section.name,
        course_id: section.courseId,
        course_code: section.courseCode,
        year: section.year,
        default_room_id: section.defaultRoomId ?? null,
      })
      .select()
      .single();
    return mapSectionRow(unwrap(res, 'sections.create'));
  }

  async update(section: Section): Promise<Section> {
    const res = await this.client
      .from('sections')
      .update({
        name: section.name,
        course_id: section.courseId,
        course_code: section.courseCode,
        year: section.year,
        default_room_id: section.defaultRoomId ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', section.id)
      .select()
      .single();
    return mapSectionRow(unwrap(res, 'sections.update'));
  }

  async delete(id: string): Promise<void> {
    const res = await this.client.from('sections').delete().eq('id', id);
    if (res.error) throw new DatabaseError(`sections.delete failed: ${res.error.message}`);
  }
}

export class SupabaseSubjectRepository implements ISubjectRepository {
  constructor(private readonly client: TypedSupabaseClient) {}

  async findAll(): Promise<Subject[]> {
    const res = await this.client.from('subjects').select('*').order('code', { ascending: true });
    return unwrap(res, 'subjects.findAll').map(mapSubjectRow);
  }

  async findById(id: string): Promise<Subject | null> {
    const res = await this.client.from('subjects').select('*').eq('id', id).maybeSingle();
    if (res.error) throw new DatabaseError(`subjects.findById failed: ${res.error.message}`);
    return res.data ? mapSubjectRow(res.data) : null;
  }

  async findByCode(code: string): Promise<Subject | null> {
    const res = await this.client.from('subjects').select('*').ilike('code', code.trim()).maybeSingle();
    if (res.error) throw new DatabaseError(`subjects.findByCode failed: ${res.error.message}`);
    return res.data ? mapSubjectRow(res.data) : null;
  }

  async create(subject: Omit<Subject, 'id'>): Promise<Subject> {
    const res = await this.client
      .from('subjects')
      .insert({
        code: subject.code,
        name: subject.name,
        course_code: subject.courseCode,
        is_lab: subject.isLab,
      })
      .select()
      .single();
    return mapSubjectRow(unwrap(res, 'subjects.create'));
  }

  async update(subject: Subject): Promise<Subject> {
    const res = await this.client
      .from('subjects')
      .update({
        code: subject.code,
        name: subject.name,
        course_code: subject.courseCode,
        is_lab: subject.isLab,
      })
      .eq('id', subject.id)
      .select()
      .single();
    return mapSubjectRow(unwrap(res, 'subjects.update'));
  }

  async delete(id: string): Promise<void> {
    const res = await this.client.from('subjects').delete().eq('id', id);
    if (res.error) throw new DatabaseError(`subjects.delete failed: ${res.error.message}`);
  }
}

export class SupabaseTimetableRepository implements ITimetableRepository {
  constructor(private readonly client: TypedSupabaseClient) {}

  async findAll(filter?: ListTimetableFilter): Promise<TimetableEvent[]> {
    let query = this.client.from('timetable_events').select('*');
    if (filter?.sectionId) query = query.eq('section_id', filter.sectionId);
    if (filter?.roomId) query = query.eq('room_id', filter.roomId);
    if (filter?.facultyId) query = query.eq('faculty_id', filter.facultyId);
    if (filter?.day) query = query.eq('day', filter.day);
    if (filter?.eventType) query = query.eq('event_type', filter.eventType);
    const res = await query;
    let list = unwrap(res, 'timetable.findAll').map(mapTimetableRow);
    if (filter?.facultyName) {
      const target = filter.facultyName.trim().toLowerCase();
      list = list.filter((e) => (e.facultyName ?? '').trim().toLowerCase() === target);
    }
    return list;
  }

  async findById(id: string): Promise<TimetableEvent | null> {
    const res = await this.client.from('timetable_events').select('*').eq('id', id).maybeSingle();
    if (res.error) throw new DatabaseError(`timetable.findById failed: ${res.error.message}`);
    return res.data ? mapTimetableRow(res.data) : null;
  }

  async create(event: Omit<TimetableEvent, 'id' | 'createdAt'>): Promise<TimetableEvent> {
    const res = await this.client
      .from('timetable_events')
      .insert({
        section_id: event.sectionId,
        section_name: event.sectionName,
        subject_name: event.subjectName,
        subject_code: event.subjectCode ?? null,
        faculty_id: event.facultyId ?? null,
        faculty_name: event.facultyName ?? null,
        day: event.day,
        start_time: event.startTime,
        end_time: event.endTime,
        room_id: event.roomId,
        event_type: event.eventType,
        batch: event.batch ?? null,
        source: event.source ?? null,
      })
      .select()
      .single();
    return mapTimetableRow(unwrap(res, 'timetable.create'));
  }

  async createMany(events: Omit<TimetableEvent, 'id' | 'createdAt'>[]): Promise<TimetableEvent[]> {
    if (events.length === 0) return [];
    const payload = events.map((event) => ({
      section_id: event.sectionId,
      section_name: event.sectionName,
      subject_name: event.subjectName,
      subject_code: event.subjectCode ?? null,
      faculty_id: event.facultyId ?? null,
      faculty_name: event.facultyName ?? null,
      day: event.day,
      start_time: event.startTime,
      end_time: event.endTime,
      room_id: event.roomId,
      event_type: event.eventType,
      batch: event.batch ?? null,
      source: event.source ?? null,
    }));
    const res = await this.client.from('timetable_events').insert(payload).select();
    return unwrap(res, 'timetable.createMany').map(mapTimetableRow);
  }

  async update(event: TimetableEvent): Promise<TimetableEvent> {
    const res = await this.client
      .from('timetable_events')
      .update({
        section_id: event.sectionId,
        section_name: event.sectionName,
        subject_name: event.subjectName,
        subject_code: event.subjectCode ?? null,
        faculty_id: event.facultyId ?? null,
        faculty_name: event.facultyName ?? null,
        day: event.day,
        start_time: event.startTime,
        end_time: event.endTime,
        room_id: event.roomId,
        event_type: event.eventType,
        batch: event.batch ?? null,
        source: event.source ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', event.id)
      .select()
      .single();
    return mapTimetableRow(unwrap(res, 'timetable.update'));
  }

  async updateSectionNameBySectionId(sectionId: string, sectionName: string): Promise<void> {
    const res = await this.client
      .from('timetable_events')
      .update({ section_name: sectionName, updated_at: new Date().toISOString() })
      .eq('section_id', sectionId);
    if (res.error) {
      throw new DatabaseError(`timetable.updateSectionName failed: ${res.error.message}`);
    }
  }

  async delete(id: string): Promise<void> {
    const res = await this.client.from('timetable_events').delete().eq('id', id);
    if (res.error) throw new DatabaseError(`timetable.delete failed: ${res.error.message}`);
  }

  async deleteBySectionId(sectionId: string): Promise<void> {
    const res = await this.client.from('timetable_events').delete().eq('section_id', sectionId);
    if (res.error) throw new DatabaseError(`timetable.deleteBySectionId failed: ${res.error.message}`);
  }
}

export class SupabaseUserProfileRepository implements IUserProfileRepository {
  constructor(private readonly client: TypedSupabaseClient) {}

  async findAll(): Promise<UserProfile[]> {
    const res = await this.client.from('profiles').select('*').order('name', { ascending: true });
    return unwrap(res, 'profiles.findAll').map(mapProfileRow);
  }

  async findByRole(role: UserProfile['role']): Promise<UserProfile[]> {
    const res = await this.client.from('profiles').select('*').eq('role', role).order('name', { ascending: true });
    return unwrap(res, 'profiles.findByRole').map(mapProfileRow);
  }

  async findById(id: string): Promise<UserProfile | null> {
    const res = await this.client.from('profiles').select('*').eq('id', id).maybeSingle();
    if (res.error) throw new DatabaseError(`profiles.findById failed: ${res.error.message}`);
    return res.data ? mapProfileRow(res.data) : null;
  }

  async findByEmail(email: string): Promise<UserProfile | null> {
    const res = await this.client.from('profiles').select('*').ilike('email', email.trim()).maybeSingle();
    if (res.error) throw new DatabaseError(`profiles.findByEmail failed: ${res.error.message}`);
    return res.data ? mapProfileRow(res.data) : null;
  }

  async create(profile: Omit<UserProfile, 'id' | 'createdAt'>): Promise<UserProfile> {
    const res = await this.client
      .from('profiles')
      .insert({
        name: profile.name,
        email: profile.email,
        role: profile.role,
        department: profile.department,
        designation: profile.designation,
        is_active: profile.isActive,
        course_code: profile.courseCode ?? null,
        section_id: profile.sectionId ?? null,
        section_name: profile.sectionName ?? null,
        year: profile.year ?? null,
        student_id: profile.studentId ?? null,
        phone: profile.phone ?? null,
        bio: profile.bio ?? null,
      })
      .select()
      .single();
    return mapProfileRow(unwrap(res, 'profiles.create'));
  }

  async update(profile: UserProfile): Promise<UserProfile> {
    const res = await this.client
      .from('profiles')
      .update({
        name: profile.name,
        email: profile.email,
        role: profile.role,
        department: profile.department,
        designation: profile.designation,
        is_active: profile.isActive,
        course_code: profile.courseCode ?? null,
        section_id: profile.sectionId ?? null,
        section_name: profile.sectionName ?? null,
        year: profile.year ?? null,
        student_id: profile.studentId ?? null,
        phone: profile.phone ?? null,
        bio: profile.bio ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', profile.id)
      .select()
      .single();
    return mapProfileRow(unwrap(res, 'profiles.update'));
  }

  async syncSectionMetadata(
    sectionId: string,
    sectionName: string,
    courseCode: string,
    year: string
  ): Promise<void> {
    const res = await this.client
      .from('profiles')
      .update({
        section_name: sectionName,
        course_code: courseCode,
        year,
        updated_at: new Date().toISOString(),
      })
      .eq('section_id', sectionId);
    if (res.error) {
      throw new DatabaseError(`profiles.syncSectionMetadata failed: ${res.error.message}`);
    }
  }
}

export class SupabaseNotificationRepository implements INotificationRepository {
  constructor(private readonly client: TypedSupabaseClient) {}

  async findAll(): Promise<StudentNotification[]> {
    const res = await this.client
      .from('notifications')
      .select('*')
      .order('timestamp', { ascending: false });
    return unwrap(res, 'notifications.findAll').map(mapNotificationRow);
  }

  async findById(id: string): Promise<StudentNotification | null> {
    const res = await this.client.from('notifications').select('*').eq('id', id).maybeSingle();
    if (res.error) throw new DatabaseError(`notifications.findById failed: ${res.error.message}`);
    return res.data ? mapNotificationRow(res.data) : null;
  }

  async create(
    notification: Omit<StudentNotification, 'id' | 'timestamp'>
  ): Promise<StudentNotification> {
    const res = await this.client
      .from('notifications')
      .insert({
        title: notification.title,
        message: notification.message,
        category: notification.category,
        section_id: notification.sectionId ?? null,
        recipient_user_id: notification.recipientUserId ?? null,
        recipient_role: notification.recipientRole ?? null,
        related_room_id: notification.relatedRoomId ?? null,
        related_page: notification.relatedPage ?? null,
        read_by_user_ids: notification.readByUserIds ?? [],
      })
      .select()
      .single();
    return mapNotificationRow(unwrap(res, 'notifications.create'));
  }

  async createMany(
    notifications: Omit<StudentNotification, 'id' | 'timestamp'>[]
  ): Promise<StudentNotification[]> {
    if (notifications.length === 0) return [];
    const payload = notifications.map((n) => ({
      title: n.title,
      message: n.message,
      category: n.category,
      section_id: n.sectionId ?? null,
      recipient_user_id: n.recipientUserId ?? null,
      recipient_role: n.recipientRole ?? null,
      related_room_id: n.relatedRoomId ?? null,
      related_page: n.relatedPage ?? null,
      read_by_user_ids: n.readByUserIds ?? [],
    }));
    const res = await this.client.from('notifications').insert(payload).select();
    return unwrap(res, 'notifications.createMany').map(mapNotificationRow);
  }

  async markRead(notificationId: string, userId: string): Promise<StudentNotification | null> {
    const existing = await this.findById(notificationId);
    if (!existing) return null;
    if (existing.readByUserIds.includes(userId)) return existing;
    const nextIds = [...existing.readByUserIds, userId];
    const res = await this.client
      .from('notifications')
      .update({ read_by_user_ids: nextIds })
      .eq('id', notificationId)
      .select()
      .single();
    return mapNotificationRow(unwrap(res, 'notifications.markRead'));
  }

  async markAllReadForUser(userId: string, sectionId?: string): Promise<number> {
    const all = await this.findAll();
    let updatedCount = 0;
    for (const notif of all) {
      const applies =
        notif.recipientUserId === userId ||
        !notif.sectionId ||
        notif.sectionId === 'ALL' ||
        (sectionId !== undefined && notif.sectionId === sectionId);
      if (applies && !notif.readByUserIds.includes(userId)) {
        await this.markRead(notif.id, userId);
        updatedCount++;
      }
    }
    return updatedCount;
  }
}

export class SupabaseActivityLogRepository implements IActivityLogRepository {
  constructor(private readonly client: TypedSupabaseClient) {}

  async findAll(filter?: ActivityLogFilter): Promise<ActivityLog[]> {
    let query = this.client
      .from('activity_logs')
      .select('*')
      .order('timestamp', { ascending: false });
    if (filter?.targetType && filter.targetType !== 'ALL') {
      query = query.eq('target_type', filter.targetType);
    }
    if (filter?.actorEmail) {
      query = query.ilike('actor_email', filter.actorEmail.trim());
    }
    if (filter?.limit && filter.limit > 0) {
      query = query.limit(filter.limit);
    }
    const res = await query;
    let logs = unwrap(res, 'activityLogs.findAll').map(mapActivityLogRow);
    if (filter?.search && filter.search.trim()) {
      const q = filter.search.trim().toLowerCase();
      logs = logs.filter((l) =>
        `${l.details} ${l.actorName} ${l.targetLabel} ${l.action}`.toLowerCase().includes(q)
      );
    }
    return logs;
  }

  async create(log: Omit<ActivityLog, 'id' | 'timestamp'>): Promise<ActivityLog> {
    const res = await this.client
      .from('activity_logs')
      .insert({
        actor_email: log.actorEmail,
        actor_name: log.actorName,
        action: log.action,
        target_type: log.targetType,
        target_label: log.targetLabel,
        details: log.details,
      })
      .select()
      .single();
    return mapActivityLogRow(unwrap(res, 'activityLogs.create'));
  }
}

export function createSupabaseRepositories(client: TypedSupabaseClient): IClassoraRepositories {
  return {
    buildings: new SupabaseBuildingRepository(client),
    rooms: new SupabaseRoomRepository(client),
    courses: new SupabaseCourseRepository(client),
    sections: new SupabaseSectionRepository(client),
    subjects: new SupabaseSubjectRepository(client),
    timetable: new SupabaseTimetableRepository(client),
    profiles: new SupabaseUserProfileRepository(client),
    notifications: new SupabaseNotificationRepository(client),
    activityLogs: new SupabaseActivityLogRepository(client),
  };
}
