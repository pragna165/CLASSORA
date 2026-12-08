import {
  ActivityLog,
  AvailabilityStatus,
  BookingStatus,
  Building,
  ConflictItem,
  Course,
  DayOfWeek,
  EventType,
  ImportBatch,
  ImportBatchRow,
  NotificationCategory,
  PageId,
  Room,
  RoomAvailabilityResult,
  RoomBooking,
  RoomType,
  Section,
  StudentNotification,
  Subject,
  TimetableEvent,
  User,
  UserRole,
} from '../../types';

/**
 * Represents the caller performing a backend service operation.
 * Note: Authentication verification will populate this from Supabase Auth JWTs in the Auth phase.
 */
export interface ActorContext {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
}

/**
 * Domain user profile stored in PostgreSQL `public.profiles` (without plaintext passwords).
 */
export type UserProfile = Omit<User, 'password'>;

// ---------------------------------------------------------------------------
// 1. Room & Building Contracts
// ---------------------------------------------------------------------------
export interface ListRoomsFilter {
  buildingCode?: string;
  floorNumber?: number;
  roomType?: RoomType;
  isActive?: boolean;
  timetableConfigured?: boolean;
  search?: string;
}

export interface CreateRoomRequest {
  code: string;
  name: string;
  buildingId: string;
  floorNumber: number;
  roomType: RoomType;
  isActive?: boolean;
  timetableConfigured?: boolean;
  capacity?: number;
  equipment?: string[];
  notes?: string;
}

export interface UpdateRoomRequest {
  id: string;
  code?: string;
  name?: string;
  buildingId?: string;
  floorNumber?: number;
  roomType?: RoomType;
  isActive?: boolean;
  timetableConfigured?: boolean;
  capacity?: number | null;
  equipment?: string[] | null;
  notes?: string | null;
}

export interface UpdateBuildingRequest {
  id: string;
  fullName: string;
  description: string;
}

// ---------------------------------------------------------------------------
// 2. Timetable Contracts
// ---------------------------------------------------------------------------
export interface ListTimetableFilter {
  sectionId?: string;
  roomId?: string;
  facultyId?: string;
  facultyName?: string;
  day?: DayOfWeek;
  eventType?: EventType;
}

export interface CreateTimetableEventRequest {
  sectionId: string;
  subjectName: string;
  subjectCode?: string;
  facultyId?: string;
  facultyName?: string;
  day: DayOfWeek;
  startTime: string;
  endTime: string;
  roomId: string;
  eventType: EventType;
  batch?: string;
  source?: TimetableEvent['source'];
}

export interface UpdateTimetableEventRequest {
  id: string;
  sectionId?: string;
  subjectName?: string;
  subjectCode?: string | null;
  facultyId?: string | null;
  facultyName?: string | null;
  day?: DayOfWeek;
  startTime?: string;
  endTime?: string;
  roomId?: string;
  eventType?: EventType;
  batch?: string | null;
}

export interface BulkCreateTimetableResponse {
  added: TimetableEvent[];
  skipped: {
    index: number;
    request: CreateTimetableEventRequest;
    reasons: string[];
  }[];
}

// ---------------------------------------------------------------------------
// 3. Availability Engine Contracts
// ---------------------------------------------------------------------------
export interface CheckAvailabilityRequest {
  date?: string; // YYYY-MM-DD (optional if day is supplied directly)
  day?: DayOfWeek;
  startTime: string;
  endTime: string;
  buildingCode?: string; // 'ALL' | 'SVB' | 'SMVB'
  floorNumber?: number | 'ALL';
  roomType?: RoomType | 'ALL';
  statusFilter?: AvailabilityStatus | 'ALL';
  minCapacity?: number;
  requiredEquipment?: string;
}

export interface AvailabilitySearchResponse {
  day: DayOfWeek;
  startTime: string;
  endTime: string;
  counts: {
    total: number;
    available: number;
    occupied: number;
    notConfigured: number;
    inactive: number;
  };
  results: RoomAvailabilityResult[];
  recommended: RoomAvailabilityResult[];
}

// ---------------------------------------------------------------------------
// 3b. Temporary Room Booking Contracts
// ---------------------------------------------------------------------------
export interface ListRoomBookingsFilter {
  status?: BookingStatus | 'ALL';
  roomId?: string;
  date?: string;
  requestedByUserId?: string;
}

export interface CreateRoomBookingRequest {
  roomId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  purpose: string;
}

export interface ReviewRoomBookingRequest {
  id: string;
  status: 'APPROVED' | 'REJECTED';
  reviewNote?: string;
}

// ---------------------------------------------------------------------------
// 4. Conflict Detection Contracts
// ---------------------------------------------------------------------------
export interface ConflictAuditResponse {
  totalConflicts: number;
  byType: Record<ConflictItem['type'], number>;
  conflicts: ConflictItem[];
}

export interface CandidateValidationRequest {
  candidate: Omit<TimetableEvent, 'id' | 'createdAt'>;
  excludeEventId?: string;
}

export interface CandidateValidationResponse {
  valid: boolean;
  conflicts: ConflictItem[];
  messages: string[];
}

// ---------------------------------------------------------------------------
// 5. Course & Section Contracts
// ---------------------------------------------------------------------------
export interface CreateCourseRequest {
  code: string;
  name: string;
  category: string;
  description?: string;
  duration: string;
}

export interface UpdateCourseRequest {
  id: string;
  code?: string;
  name?: string;
  category?: string;
  description?: string;
  duration?: string;
}

export interface CreateSectionRequest {
  name: string;
  courseId: string;
  year: string;
  defaultRoomId?: string;
}

export interface UpdateSectionRequest {
  id: string;
  name?: string;
  courseId?: string;
  year?: string;
  defaultRoomId?: string | null;
}

export interface CreateSubjectRequest {
  code: string;
  name: string;
  courseCode: string;
  isLab: boolean;
}

export interface UpdateSubjectRequest {
  id: string;
  code?: string;
  name?: string;
  courseCode?: string;
  isLab?: boolean;
}

// ---------------------------------------------------------------------------
// 6 & 7. Faculty & Student Profile Contracts
// ---------------------------------------------------------------------------
export interface CreateFacultyRequest {
  name: string;
  email: string;
  department: string;
  designation: string;
  isActive?: boolean;
}

export interface UpdateFacultyRequest {
  id: string;
  name?: string;
  department?: string;
  designation?: string;
  isActive?: boolean;
}

export interface CreateStudentRequest {
  name: string;
  email: string;
  courseCode: string;
  sectionId: string;
  year?: string;
  studentId?: string;
  phone?: string;
  bio?: string;
  isActive?: boolean;
}

export interface AssignStudentSectionRequest {
  profileId: string;
  courseCode: string;
  sectionId: string;
  year?: string;
}

export interface AdminUpdateStudentRequest {
  profileId: string;
  name?: string;
  courseCode?: string;
  sectionId?: string;
  year?: string;
  studentId?: string;
  phone?: string;
  bio?: string;
  isActive?: boolean;
}

export interface UpdateStudentPreferencesRequest {
  profileId: string;
  name: string;
  phone?: string;
  bio?: string;
}

export interface StudentTimetableResponse {
  student: UserProfile;
  course: Course | null;
  section: Section | null;
  configured: boolean;
  events: TimetableEvent[];
}

export interface FacultyTimetableResponse {
  faculty: UserProfile;
  events: TimetableEvent[];
  readOnly: true;
}

// ---------------------------------------------------------------------------
// Local MVP Auth & Import Contracts
// ---------------------------------------------------------------------------
export interface AuthCredentialRecord {
  userId: string;
  email: string;
  passwordHash: string;
}

export interface AuthLoginRequest {
  email: string;
  password: string;
}

export interface AuthSessionResponse {
  token: string;
  user: UserProfile;
  authMode: 'LOCAL_MVP_AUTH';
  expiresAt: string;
}

export interface CommitImportBatchRequest {
  importId: string;
  rows?: ImportBatchRow[];
}

// ---------------------------------------------------------------------------
// 8. Notification Contracts
// ---------------------------------------------------------------------------
export interface CreateNotificationRequest {
  title: string;
  message: string;
  category: NotificationCategory;
  sectionId?: string;
  recipientUserId?: string;
  recipientRole?: UserRole | 'ALL';
  relatedRoomId?: string;
  relatedPage?: PageId;
}

// ---------------------------------------------------------------------------
// 9. Activity Log Contracts
// ---------------------------------------------------------------------------
export interface RecordActivityRequest {
  actor: Pick<ActorContext, 'userId' | 'email' | 'name' | 'role'>;
  action: string;
  targetType: ActivityLog['targetType'];
  targetId?: string;
  targetLabel: string;
  details: string;
  metadata?: Record<string, unknown>;
}

export interface ActivityLogFilter {
  targetType?: ActivityLog['targetType'] | 'ALL';
  actorEmail?: string;
  search?: string;
  limit?: number;
}

export type {
  ActivityLog,
  AvailabilityStatus,
  BookingStatus,
  Building,
  ConflictItem,
  Course,
  DayOfWeek,
  EventType,
  ImportBatch,
  ImportBatchRow,
  Room,
  RoomAvailabilityResult,
  RoomBooking,
  RoomType,
  Section,
  StudentNotification,
  Subject,
  TimetableEvent,
  UserRole,
};
