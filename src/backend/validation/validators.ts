import {
  Building,
  DayOfWeek,
  EventType,
  NotificationCategory,
  RoomType,
  UserRole,
} from '../../types';
import { isValidTimeRange } from '../../services/availabilityEngine';
import { ForbiddenError, UnauthorizedError, ValidationError } from '../errors/BackendError';
import {
  ActorContext,
  AdminUpdateStudentRequest,
  AssignStudentSectionRequest,
  CheckAvailabilityRequest,
  CreateCourseRequest,
  CreateFacultyRequest,
  CreateNotificationRequest,
  CreateRoomBookingRequest,
  CreateRoomRequest,
  CreateSectionRequest,
  CreateStudentRequest,
  CreateSubjectRequest,
  CreateTimetableEventRequest,
  ReviewRoomBookingRequest,
  UpdateBuildingRequest,
  UpdateCourseRequest,
  UpdateFacultyRequest,
  UpdateRoomRequest,
  UpdateSectionRequest,
  UpdateStudentPreferencesRequest,
  UpdateSubjectRequest,
  UpdateTimetableEventRequest,
} from '../types/contracts';

const VALID_ROOM_TYPES: ReadonlySet<RoomType> = new Set([
  'CLASSROOM',
  'LAB',
  'SEMINAR_HALL',
  'STAFF_ROOM',
  'LIBRARY',
  'STORE_ROOM',
  'ENGINEERING_ROOM',
]);

const VALID_DAYS: ReadonlySet<DayOfWeek> = new Set([
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
]);

const VALID_EVENT_TYPES: ReadonlySet<EventType> = new Set([
  'LECTURE',
  'LAB',
  'SEMINAR',
  'TUTORIAL',
]);

const VALID_NOTIFICATION_CATEGORIES: ReadonlySet<NotificationCategory> = new Set([
  'TIMETABLE_CHANGE',
  'ROOM_CHANGE',
  'UPCOMING_CLASS',
  'CAMPUS_NOTICE',
]);

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isStrictTimeFormat(value: string): boolean {
  return HHMM_REGEX.test(value.trim());
}

export function isValidIsoDate(value: string): boolean {
  if (!DATE_REGEX.test(value.trim())) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function assertActor(actor?: ActorContext | null): ActorContext {
  if (!actor || !actor.userId?.trim() || !actor.email?.trim()) {
    throw new UnauthorizedError('Authenticated actor context is required.');
  }
  return actor;
}

export function assertAdminActor(actor?: ActorContext | null): ActorContext {
  const verified = assertActor(actor);
  if (verified.role !== 'ADMIN') {
    throw new ForbiddenError('Only ADMIN actors may perform this management operation.');
  }
  return verified;
}

export function assertActorHasAnyRole(
  actor: ActorContext | null | undefined,
  roles: readonly UserRole[]
): ActorContext {
  const verified = assertActor(actor);
  if (!roles.includes(verified.role)) {
    throw new ForbiddenError(`Role ${verified.role} is not permitted for this operation.`);
  }
  return verified;
}

export function validateBuildingFloor(building: Building, floorNumber: number): string {
  if (!Number.isInteger(floorNumber) || floorNumber < 0 || floorNumber >= building.floorsCount) {
    throw new ValidationError(
      `Invalid floor ${floorNumber} for ${building.code}. Allowed range: 0 to ${building.floorsCount - 1}.`
    );
  }
  return building.floorLabels[floorNumber] ?? (floorNumber === 0 ? 'Ground Floor' : `Floor ${floorNumber}`);
}

export function validateCreateRoomInput(input: CreateRoomRequest): void {
  const errors: string[] = [];
  if (!input.code?.trim()) errors.push('Room code is required.');
  if (!input.name?.trim()) errors.push('Room name is required.');
  if (!input.buildingId?.trim()) errors.push('Building ID is required.');
  if (!VALID_ROOM_TYPES.has(input.roomType)) {
    errors.push(`Unsupported room type: ${String(input.roomType)}.`);
  }
  if (!Number.isInteger(input.floorNumber) || input.floorNumber < 0) {
    errors.push('Floor number must be a non-negative integer.');
  }
  if (input.capacity !== undefined && (!Number.isInteger(input.capacity) || input.capacity <= 0)) {
    errors.push('Room capacity must be a positive integer when provided.');
  }
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateUpdateRoomInput(input: UpdateRoomRequest): void {
  const errors: string[] = [];
  if (!input.id?.trim()) errors.push('Room ID is required.');
  if (input.code !== undefined && !input.code.trim()) errors.push('Room code cannot be empty.');
  if (input.name !== undefined && !input.name.trim()) errors.push('Room name cannot be empty.');
  if (input.roomType !== undefined && !VALID_ROOM_TYPES.has(input.roomType)) {
    errors.push(`Unsupported room type: ${String(input.roomType)}.`);
  }
  if (input.floorNumber !== undefined && (!Number.isInteger(input.floorNumber) || input.floorNumber < 0)) {
    errors.push('Floor number must be a non-negative integer.');
  }
  if (
    input.capacity !== undefined &&
    input.capacity !== null &&
    (!Number.isInteger(input.capacity) || input.capacity <= 0)
  ) {
    errors.push('Room capacity must be a positive integer.');
  }
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateUpdateBuildingInput(input: UpdateBuildingRequest): void {
  const errors: string[] = [];
  if (!input.id?.trim()) errors.push('Building ID is required.');
  if (!input.fullName?.trim()) errors.push('Building full name is required.');
  if (!input.description?.trim()) errors.push('Building description is required.');
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateCreateTimetableInput(input: CreateTimetableEventRequest): void {
  const errors: string[] = [];
  if (!input.sectionId?.trim()) errors.push('Section ID is required.');
  if (!input.subjectName?.trim()) errors.push('Subject name is required.');
  if (!input.roomId?.trim()) errors.push('Room ID is required.');
  if (!VALID_DAYS.has(input.day)) errors.push(`Invalid working day: ${String(input.day)}.`);
  if (!VALID_EVENT_TYPES.has(input.eventType)) {
    errors.push(`Invalid event type: ${String(input.eventType)}.`);
  }
  if (!isStrictTimeFormat(input.startTime ?? '') || !isStrictTimeFormat(input.endTime ?? '')) {
    errors.push('Start and end times must use strict 24-hour HH:MM format.');
  } else if (!isValidTimeRange(input.startTime, input.endTime)) {
    errors.push('Invalid time range: end time must be strictly after start time.');
  }
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateUpdateTimetableInput(input: UpdateTimetableEventRequest): void {
  const errors: string[] = [];
  if (!input.id?.trim()) errors.push('Timetable event ID is required.');
  if (input.subjectName !== undefined && !input.subjectName.trim()) {
    errors.push('Subject name cannot be empty.');
  }
  if (input.day !== undefined && !VALID_DAYS.has(input.day)) {
    errors.push(`Invalid working day: ${String(input.day)}.`);
  }
  if (input.eventType !== undefined && !VALID_EVENT_TYPES.has(input.eventType)) {
    errors.push(`Invalid event type: ${String(input.eventType)}.`);
  }
  if (input.startTime !== undefined && !isStrictTimeFormat(input.startTime)) {
    errors.push('Start time must use strict 24-hour HH:MM format.');
  }
  if (input.endTime !== undefined && !isStrictTimeFormat(input.endTime)) {
    errors.push('End time must use strict 24-hour HH:MM format.');
  }
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateAvailabilityRequest(input: CheckAvailabilityRequest): void {
  const errors: string[] = [];
  if (!input.day && !input.date) {
    errors.push('Either a target date (YYYY-MM-DD) or working day is required.');
  }
  if (input.date && !isValidIsoDate(input.date)) {
    errors.push('Date must be a valid YYYY-MM-DD calendar date.');
  }
  if (input.day && !VALID_DAYS.has(input.day)) {
    errors.push(`Invalid working day: ${String(input.day)}.`);
  }
  if (!isStrictTimeFormat(input.startTime ?? '') || !isStrictTimeFormat(input.endTime ?? '')) {
    errors.push('Start and end times must use strict 24-hour HH:MM format.');
  } else if (!isValidTimeRange(input.startTime, input.endTime)) {
    errors.push('Invalid time range: end time must be strictly after start time.');
  }
  if (input.minCapacity !== undefined && (!Number.isFinite(input.minCapacity) || input.minCapacity < 0)) {
    errors.push('Minimum capacity cannot be negative.');
  }
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateCreateCourseInput(input: CreateCourseRequest): void {
  const errors: string[] = [];
  if (!input.code?.trim()) errors.push('Course code is required.');
  if (!input.name?.trim()) errors.push('Course name is required.');
  if (!input.category?.trim()) errors.push('Course category is required.');
  if (!input.duration?.trim()) errors.push('Course duration is required.');
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateUpdateCourseInput(input: UpdateCourseRequest): void {
  const errors: string[] = [];
  if (!input.id?.trim()) errors.push('Course ID is required.');
  if (input.code !== undefined && !input.code.trim()) errors.push('Course code cannot be empty.');
  if (input.name !== undefined && !input.name.trim()) errors.push('Course name cannot be empty.');
  if (input.category !== undefined && !input.category.trim()) errors.push('Course category cannot be empty.');
  if (input.duration !== undefined && !input.duration.trim()) errors.push('Course duration cannot be empty.');
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateCreateSectionInput(input: CreateSectionRequest): void {
  const errors: string[] = [];
  if (!input.name?.trim()) errors.push('Section name is required.');
  if (!input.courseId?.trim()) errors.push('Course ID is required.');
  if (!input.year?.trim()) errors.push('Academic year is required.');
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateUpdateSectionInput(input: UpdateSectionRequest): void {
  const errors: string[] = [];
  if (!input.id?.trim()) errors.push('Section ID is required.');
  if (input.name !== undefined && !input.name.trim()) errors.push('Section name cannot be empty.');
  if (input.year !== undefined && !input.year.trim()) errors.push('Academic year cannot be empty.');
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateCreateFacultyInput(input: CreateFacultyRequest): void {
  const errors: string[] = [];
  if (!input.name?.trim()) errors.push('Faculty name is required.');
  if (!input.email?.trim() || !EMAIL_REGEX.test(input.email.trim())) {
    errors.push('Valid faculty email address is required.');
  }
  if (!input.department?.trim()) errors.push('Department is required.');
  if (!input.designation?.trim()) errors.push('Designation is required.');
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateCreateStudentInput(input: CreateStudentRequest): void {
  const errors: string[] = [];
  if (!input.name?.trim()) errors.push('Student name is required.');
  if (!input.email?.trim() || !EMAIL_REGEX.test(input.email.trim())) {
    errors.push('Valid student email address is required.');
  }
  if (!input.courseCode?.trim()) errors.push('Course code is required.');
  if (!input.sectionId?.trim()) errors.push('Section ID is required.');
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateAssignStudentSectionInput(input: AssignStudentSectionRequest): void {
  const errors: string[] = [];
  if (!input.profileId?.trim()) errors.push('Student profile ID is required.');
  if (!input.courseCode?.trim()) errors.push('Course code is required.');
  if (!input.sectionId?.trim()) errors.push('Section ID is required.');
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateUpdateStudentPreferencesInput(input: UpdateStudentPreferencesRequest): void {
  const errors: string[] = [];
  if (!input.profileId?.trim()) errors.push('Profile ID is required.');
  if (!input.name?.trim()) errors.push('Name is required.');
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateCreateSubjectInput(input: CreateSubjectRequest): void {
  const errors: string[] = [];
  if (!input.code?.trim()) errors.push('Subject code is required.');
  if (!input.name?.trim()) errors.push('Subject name is required.');
  if (!input.courseCode?.trim()) errors.push('Course code is required.');
  if (typeof input.isLab !== 'boolean') errors.push('isLab boolean flag is required.');
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateUpdateSubjectInput(input: UpdateSubjectRequest): void {
  const errors: string[] = [];
  if (!input.id?.trim()) errors.push('Subject ID is required.');
  if (input.code !== undefined && !input.code.trim()) errors.push('Subject code cannot be empty.');
  if (input.name !== undefined && !input.name.trim()) errors.push('Subject name cannot be empty.');
  if (input.courseCode !== undefined && !input.courseCode.trim()) errors.push('Course code cannot be empty.');
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateUpdateFacultyInput(input: UpdateFacultyRequest): void {
  const errors: string[] = [];
  if (!input.id?.trim()) errors.push('Faculty profile ID is required.');
  if (input.name !== undefined && !input.name.trim()) errors.push('Name cannot be empty.');
  if (input.department !== undefined && !input.department.trim()) errors.push('Department cannot be empty.');
  if (input.designation !== undefined && !input.designation.trim()) errors.push('Designation cannot be empty.');
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateAdminUpdateStudentInput(input: AdminUpdateStudentRequest): void {
  const errors: string[] = [];
  if (!input.profileId?.trim()) errors.push('Student profile ID is required.');
  if (input.name !== undefined && !input.name.trim()) errors.push('Student name cannot be empty.');
  if (input.courseCode !== undefined && !input.courseCode.trim()) errors.push('Course code cannot be empty.');
  if (input.sectionId !== undefined && !input.sectionId.trim()) errors.push('Section ID cannot be empty.');
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateCreateNotificationInput(input: CreateNotificationRequest): void {
  const errors: string[] = [];
  if (!input.title?.trim()) errors.push('Notification title is required.');
  if (!input.message?.trim()) errors.push('Notification message is required.');
  if (!VALID_NOTIFICATION_CATEGORIES.has(input.category)) {
    errors.push(`Unsupported notification category: ${String(input.category)}.`);
  }
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateCreateBookingInput(input: CreateRoomBookingRequest): void {
  const errors: string[] = [];
  if (!input.roomId?.trim()) errors.push('Room selection is required.');
  if (!input.date?.trim() || !isValidIsoDate(input.date)) {
    errors.push('Date must be a valid YYYY-MM-DD calendar date.');
  }
  if (!isStrictTimeFormat(input.startTime ?? '') || !isStrictTimeFormat(input.endTime ?? '')) {
    errors.push('Start and end times must use strict 24-hour HH:MM format.');
  } else if (!isValidTimeRange(input.startTime, input.endTime)) {
    errors.push('Invalid time range: end time must be strictly after start time.');
  }
  if (!input.purpose?.trim() || input.purpose.trim().length < 3) {
    errors.push('Booking purpose must be at least 3 characters.');
  } else if (input.purpose.trim().length > 300) {
    errors.push('Booking purpose cannot exceed 300 characters.');
  }
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}

export function validateReviewBookingInput(input: ReviewRoomBookingRequest): void {
  const errors: string[] = [];
  if (!input.id?.trim()) errors.push('Booking ID is required.');
  if (input.status !== 'APPROVED' && input.status !== 'REJECTED') {
    errors.push('Review status must be APPROVED or REJECTED.');
  }
  if (input.reviewNote !== undefined && input.reviewNote.trim().length > 300) {
    errors.push('Review note cannot exceed 300 characters.');
  }
  if (errors.length > 0) {
    throw new ValidationError(errors.join(' '), { errors });
  }
}
