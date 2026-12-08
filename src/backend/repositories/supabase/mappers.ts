import {
  ActivityLog,
  Building,
  Course,
  DayOfWeek,
  EventType,
  NotificationCategory,
  PageId,
  Room,
  RoomType,
  Section,
  StudentNotification,
  Subject,
  TimetableEvent,
  UserRole,
} from '../../../types';
import { UserProfile } from '../../types/contracts';
import { Database } from './database.types';

type Tables = Database['public']['Tables'];

export function mapBuildingRow(row: Tables['buildings']['Row']): Building {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    fullName: row.full_name,
    floorsCount: row.floors_count,
    floorLabels: row.floor_labels,
    description: row.description,
  };
}

export function mapRoomRow(row: Tables['rooms']['Row']): Room {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    buildingId: row.building_id,
    buildingCode: row.building_code,
    floorNumber: row.floor_number,
    floorLabel: row.floor_label,
    roomType: row.room_type as RoomType,
    isActive: row.is_active,
    timetableConfigured: row.timetable_configured,
    capacity: row.capacity ?? undefined,
    equipment: row.equipment ?? undefined,
    notes: row.notes ?? undefined,
  };
}

export function mapCourseRow(row: Tables['courses']['Row']): Course {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    category: row.category,
    description: row.description,
    duration: row.duration,
  };
}

export function mapSectionRow(row: Tables['sections']['Row']): Section {
  return {
    id: row.id,
    name: row.name,
    courseId: row.course_id,
    courseCode: row.course_code,
    year: row.year,
    defaultRoomId: row.default_room_id ?? undefined,
  };
}

export function mapSubjectRow(row: Tables['subjects']['Row']): Subject {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    courseCode: row.course_code,
    isLab: row.is_lab,
  };
}

export function mapProfileRow(row: Tables['profiles']['Row']): UserProfile {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role as UserRole,
    department: row.department,
    designation: row.designation,
    isActive: row.is_active,
    createdAt: row.created_at,
    courseCode: row.course_code ?? undefined,
    sectionId: row.section_id ?? undefined,
    sectionName: row.section_name ?? undefined,
    year: row.year ?? undefined,
    studentId: row.student_id ?? undefined,
    phone: row.phone ?? undefined,
    bio: row.bio ?? undefined,
  };
}

export function mapTimetableRow(row: Tables['timetable_events']['Row']): TimetableEvent {
  return {
    id: row.id,
    sectionId: row.section_id,
    sectionName: row.section_name,
    subjectName: row.subject_name,
    subjectCode: row.subject_code ?? undefined,
    facultyId: row.faculty_id ?? undefined,
    facultyName: row.faculty_name ?? undefined,
    day: row.day as DayOfWeek,
    startTime: row.start_time,
    endTime: row.end_time,
    roomId: row.room_id,
    eventType: row.event_type as EventType,
    batch: row.batch ?? undefined,
    source: (row.source as TimetableEvent['source']) ?? undefined,
    createdAt: row.created_at,
  };
}

export function mapNotificationRow(row: Tables['notifications']['Row']): StudentNotification {
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    category: row.category as NotificationCategory,
    sectionId: row.section_id ?? undefined,
    recipientUserId: row.recipient_user_id ?? undefined,
    recipientRole: (row.recipient_role as UserRole | 'ALL') ?? undefined,
    timestamp: row.timestamp,
    readByUserIds: row.read_by_user_ids ?? [],
    relatedRoomId: row.related_room_id ?? undefined,
    relatedPage: (row.related_page as PageId) ?? undefined,
  };
}

export function mapActivityLogRow(row: Tables['activity_logs']['Row']): ActivityLog {
  return {
    id: row.id,
    timestamp: row.timestamp,
    actorEmail: row.actor_email,
    actorName: row.actor_name,
    action: row.action,
    targetType: row.target_type as ActivityLog['targetType'],
    targetLabel: row.target_label,
    details: row.details,
  };
}
