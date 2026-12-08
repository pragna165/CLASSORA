export type UserRole = 'ADMIN' | 'FACULTY' | 'STUDENT';

export interface User {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: UserRole;
  department: string;
  designation: string;
  isActive: boolean;
  createdAt: string;
  // Student-specific academic metadata (read-only to students)
  courseCode?: CourseCategory | string;
  sectionId?: string;
  sectionName?: string;
  year?: string;
  studentId?: string;
  phone?: string;
  bio?: string;
}

export interface Building {
  id: string;
  code: 'SVB' | 'SMVB' | string;
  name: string;
  fullName: string;
  floorsCount: number;
  floorLabels: string[];
  description: string;
}

export type RoomType =
  | 'CLASSROOM'
  | 'LAB'
  | 'SEMINAR_HALL'
  | 'STAFF_ROOM'
  | 'LIBRARY'
  | 'STORE_ROOM'
  | 'ENGINEERING_ROOM';

export interface Room {
  id: string;
  code: string;
  name: string;
  buildingId: string;
  buildingCode: string;
  floorNumber: number;
  floorLabel: string;
  roomType: RoomType;
  isActive: boolean;
  timetableConfigured: boolean;
  capacity?: number;
  equipment?: string[];
  notes?: string;
}

export type CourseCategory = 'AIML' | 'AIDS' | 'PUC';

export interface Course {
  id: string;
  code: CourseCategory | string;
  name: string;
  category: CourseCategory | string;
  description: string;
  duration: string;
}

export interface Section {
  id: string;
  name: string;
  courseId: string;
  courseCode: string;
  year: string;
  defaultRoomId?: string;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  courseCode: string;
  isLab: boolean;
}

export type DayOfWeek = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY';

export type EventType = 'LECTURE' | 'LAB' | 'SEMINAR' | 'TUTORIAL';

export interface TimetableEvent {
  id: string;
  sectionId: string;
  sectionName: string;
  subjectName: string;
  subjectCode?: string;
  facultyId?: string;
  facultyName?: string;
  day: DayOfWeek;
  startTime: string; // "HH:MM" 24-hour format
  endTime: string;   // "HH:MM" 24-hour format
  roomId: string;
  eventType: EventType;
  batch?: string;
  source?: 'DEMO_STARTER' | 'MANUAL' | 'DOCX_IMPORT' | 'CSV_IMPORT';
  createdAt: string;
}

export type BookingStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface RoomBooking {
  id: string;
  roomId: string;
  roomCode: string;
  roomName: string;
  buildingCode: string;
  floorLabel: string;
  date: string; // "YYYY-MM-DD"
  day: DayOfWeek;
  startTime: string; // "HH:MM"
  endTime: string;   // "HH:MM"
  purpose: string;
  requestedByUserId: string;
  requestedByName: string;
  requestedByEmail: string;
  requestedByDepartment: string;
  status: BookingStatus;
  reviewedByUserId?: string;
  reviewedByName?: string;
  reviewNote?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  actorEmail: string;
  actorName: string;
  action: string;
  targetType: 'ROOM' | 'BUILDING' | 'COURSE' | 'SECTION' | 'SUBJECT' | 'TIMETABLE' | 'BOOKING' | 'FACULTY' | 'STUDENT' | 'SYSTEM';
  targetLabel: string;
  details: string;
}

export type AvailabilityStatus = 'AVAILABLE' | 'OCCUPIED' | 'NOT_CONFIGURED' | 'INACTIVE';

export interface RoomAvailabilityResult {
  room: Room;
  status: AvailabilityStatus;
  overlappingEvents: TimetableEvent[];
  dayEvents: TimetableEvent[];
  recommendationScore: number;
  recommendationReasons: string[];
}

export type ConflictType =
  | 'ROOM_DOUBLE_BOOKING'
  | 'SECTION_OVERLAP'
  | 'FACULTY_OVERLAP'
  | 'INACTIVE_ROOM'
  | 'INVALID_TIME'
  | 'DUPLICATE_EVENT';

export interface ConflictItem {
  id: string;
  type: ConflictType;
  severity: 'HIGH' | 'MEDIUM';
  day: DayOfWeek;
  startTime: string;
  endTime: string;
  roomId?: string;
  roomCode?: string;
  sectionId?: string;
  sectionName?: string;
  events: TimetableEvent[];
  message: string;
}

export type NotificationCategory =
  | 'TIMETABLE_CHANGE'
  | 'ROOM_CHANGE'
  | 'UPCOMING_CLASS'
  | 'CAMPUS_NOTICE';

export interface StudentNotification {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  sectionId?: string; // undefined or 'ALL' means campus-wide
  recipientUserId?: string;
  recipientRole?: UserRole | 'ALL';
  timestamp: string;
  readByUserIds: string[];
  relatedRoomId?: string;
  relatedPage?: PageId;
}

export type PageId =
  | 'landing'
  | 'login'
  | 'admin-dashboard'
  | 'faculty-dashboard'
  | 'student-dashboard'
  | 'student-timetable'
  | 'student-find-room'
  | 'student-explorer'
  | 'student-notifications'
  | 'student-profile'
  | 'student-help'
  | 'availability-search'
  | 'smart-room-finder'
  | 'live-floor-map'
  | 'temporary-room-booking'
  | 'room-utilization-analytics'
  | 'room-management'
  | 'building-explorer'
  | 'course-management'
  | 'section-management'
  | 'timetable-management'
  | 'timetable-import'
  | 'conflict-detection'
  | 'faculty-management'
  | 'analytics-reports'
  | 'activity-history'
  | 'profile-settings';

export interface ClassoraDatabase {
  users: User[];
  buildings: Building[];
  rooms: Room[];
  courses: Course[];
  sections: Section[];
  subjects: Subject[];
  timetableEvents: TimetableEvent[];
  bookings?: RoomBooking[];
  activityLogs: ActivityLog[];
  notifications: StudentNotification[];
  demoMode: boolean;
  lastUpdated: string;
}

export type ImportBatchStatus = 'STAGED' | 'COMMITTED' | 'FAILED';

export interface ImportBatchRow {
  id: string;
  sectionName: string;
  sectionId: string;
  day: DayOfWeek;
  startTime: string;
  endTime: string;
  subjectName: string;
  subjectCode?: string;
  roomCode: string;
  roomId: string;
  eventType: EventType;
  facultyName?: string;
  rawSnippet?: string;
  warnings: string[];
  conflictTypes: ConflictType[];
  selected: boolean;
}

export interface ImportBatch {
  id: string;
  filename: string;
  fileType: 'DOCX' | 'CSV';
  fileSizeBytes: number;
  status: ImportBatchStatus;
  uploadedByEmail: string;
  uploadedByName: string;
  uploadedAt: string;
  committedAt?: string;
  rows: ImportBatchRow[];
  addedCount: number;
  skippedCount: number;
  errorReport: string[];
}
