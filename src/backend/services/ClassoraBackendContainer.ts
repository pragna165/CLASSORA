import { LocalAuthService } from '../auth/LocalAuthService';
import { TokenService } from '../auth/TokenService';
import { IClassoraRepositories } from '../repositories/interfaces';
import { ActivityLogService } from './ActivityLogService';
import { AvailabilityService } from './AvailabilityService';
import { BookingService } from './BookingService';
import { ConflictService } from './ConflictService';
import { CourseSectionService } from './CourseSectionService';
import { FacultyService } from './FacultyService';
import { NotificationService } from './NotificationService';
import { RoomService } from './RoomService';
import { StudentService } from './StudentService';
import { TimetableImportService } from './TimetableImportService';
import { TimetableService } from './TimetableService';

export interface ClassoraBackendContainer {
  repositories: IClassoraRepositories;
  rooms: RoomService;
  timetable: TimetableService;
  availability: AvailabilityService;
  conflicts: ConflictService;
  coursesSections: CourseSectionService;
  faculty: FacultyService;
  students: StudentService;
  notifications: NotificationService;
  activityLogs: ActivityLogService;
  auth?: LocalAuthService;
  imports?: TimetableImportService;
  bookings?: BookingService;
}

export interface CreateBackendOptions {
  tokenService?: TokenService;
}

/**
 * Dependency-injection container wiring all CLASSORA backend services
 * against any IClassoraRepositories implementation (Local JSON, InMemory, or Supabase).
 */
export function createClassoraBackend(
  repositories: IClassoraRepositories,
  options: CreateBackendOptions = {}
): ClassoraBackendContainer {
  const activityLogs = new ActivityLogService(repositories.activityLogs);
  const notifications = new NotificationService(
    repositories.notifications,
    repositories.profiles
  );
  const rooms = new RoomService(
    repositories.buildings,
    repositories.rooms,
    repositories.timetable,
    notifications,
    activityLogs
  );
  const coursesSections = new CourseSectionService(
    repositories.courses,
    repositories.sections,
    repositories.subjects,
    repositories.rooms,
    repositories.timetable,
    repositories.profiles,
    activityLogs
  );
  const timetable = new TimetableService(
    repositories.timetable,
    repositories.rooms,
    repositories.sections,
    repositories.profiles,
    notifications,
    activityLogs
  );
  const availability = new AvailabilityService(
    repositories.rooms,
    repositories.timetable,
    repositories.bookings
  );
  const conflicts = new ConflictService(repositories.rooms, repositories.timetable);
  const faculty = new FacultyService(
    repositories.profiles,
    repositories.timetable,
    activityLogs
  );
  const students = new StudentService(
    repositories.profiles,
    repositories.courses,
    repositories.sections,
    repositories.timetable,
    activityLogs
  );

  const auth = repositories.authCredentials
    ? new LocalAuthService(
        repositories.profiles,
        repositories.authCredentials,
        options.tokenService ?? new TokenService(),
        activityLogs
      )
    : undefined;

  const imports = repositories.importBatches
    ? new TimetableImportService(
        repositories.importBatches,
        repositories.rooms,
        repositories.sections,
        repositories.timetable,
        timetable,
        activityLogs
      )
    : undefined;

  const bookings = repositories.bookings
    ? new BookingService(
        repositories.bookings,
        repositories.rooms,
        repositories.timetable,
        repositories.profiles,
        repositories.notifications,
        activityLogs
      )
    : undefined;

  return {
    repositories,
    rooms,
    timetable,
    availability,
    conflicts,
    coursesSections,
    faculty,
    students,
    notifications,
    activityLogs,
    auth,
    imports,
    bookings,
  };
}
