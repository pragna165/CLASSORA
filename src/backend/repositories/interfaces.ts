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
import {
  ActivityLogFilter,
  AuthCredentialRecord,
  ListRoomBookingsFilter,
  ListRoomsFilter,
  ListTimetableFilter,
  UserProfile,
} from '../types/contracts';

export interface IBuildingRepository {
  findAll(): Promise<Building[]>;
  findById(id: string): Promise<Building | null>;
  findByCode(code: string): Promise<Building | null>;
  update(building: Building): Promise<Building>;
}

export interface IRoomRepository {
  findAll(filter?: ListRoomsFilter): Promise<Room[]>;
  findById(id: string): Promise<Room | null>;
  findByCode(code: string): Promise<Room | null>;
  create(room: Omit<Room, 'id'>): Promise<Room>;
  update(room: Room): Promise<Room>;
  delete(id: string): Promise<void>;
  setTimetableConfigured(roomIds: string[], configured: boolean): Promise<void>;
}

export interface ICourseRepository {
  findAll(): Promise<Course[]>;
  findById(id: string): Promise<Course | null>;
  findByCode(code: string): Promise<Course | null>;
  create(course: Omit<Course, 'id'>): Promise<Course>;
  update(course: Course): Promise<Course>;
}

export interface ISectionRepository {
  findAll(): Promise<Section[]>;
  findById(id: string): Promise<Section | null>;
  findByName(name: string): Promise<Section | null>;
  findByCourseId(courseId: string): Promise<Section[]>;
  create(section: Omit<Section, 'id'>): Promise<Section>;
  update(section: Section): Promise<Section>;
  delete(id: string): Promise<void>;
}

export interface ISubjectRepository {
  findAll(): Promise<Subject[]>;
  findById(id: string): Promise<Subject | null>;
  findByCode(code: string): Promise<Subject | null>;
  create(subject: Omit<Subject, 'id'>): Promise<Subject>;
  update(subject: Subject): Promise<Subject>;
  delete(id: string): Promise<void>;
}

export interface ITimetableRepository {
  findAll(filter?: ListTimetableFilter): Promise<TimetableEvent[]>;
  findById(id: string): Promise<TimetableEvent | null>;
  create(event: Omit<TimetableEvent, 'id' | 'createdAt'>): Promise<TimetableEvent>;
  createMany(events: Omit<TimetableEvent, 'id' | 'createdAt'>[]): Promise<TimetableEvent[]>;
  update(event: TimetableEvent): Promise<TimetableEvent>;
  updateSectionNameBySectionId(sectionId: string, sectionName: string): Promise<void>;
  delete(id: string): Promise<void>;
  deleteBySectionId(sectionId: string): Promise<void>;
}

export interface IUserProfileRepository {
  findAll(): Promise<UserProfile[]>;
  findByRole(role: UserProfile['role']): Promise<UserProfile[]>;
  findById(id: string): Promise<UserProfile | null>;
  findByEmail(email: string): Promise<UserProfile | null>;
  create(profile: Omit<UserProfile, 'id' | 'createdAt'>): Promise<UserProfile>;
  update(profile: UserProfile): Promise<UserProfile>;
  syncSectionMetadata(
    sectionId: string,
    sectionName: string,
    courseCode: string,
    year: string
  ): Promise<void>;
}

export interface INotificationRepository {
  findAll(): Promise<StudentNotification[]>;
  findById(id: string): Promise<StudentNotification | null>;
  create(notification: Omit<StudentNotification, 'id' | 'timestamp'>): Promise<StudentNotification>;
  createMany(
    notifications: Omit<StudentNotification, 'id' | 'timestamp'>[]
  ): Promise<StudentNotification[]>;
  markRead(notificationId: string, userId: string): Promise<StudentNotification | null>;
  markAllReadForUser(userId: string, sectionId?: string): Promise<number>;
}

export interface IActivityLogRepository {
  findAll(filter?: ActivityLogFilter): Promise<ActivityLog[]>;
  create(log: Omit<ActivityLog, 'id' | 'timestamp'>): Promise<ActivityLog>;
}

export interface IAuthCredentialRepository {
  findByEmail(email: string): Promise<AuthCredentialRecord | null>;
  findByUserId(userId: string): Promise<AuthCredentialRecord | null>;
  upsert(record: AuthCredentialRecord): Promise<void>;
}

export interface IImportBatchRepository {
  findAll(): Promise<ImportBatch[]>;
  findById(id: string): Promise<ImportBatch | null>;
  create(batch: Omit<ImportBatch, 'id'>): Promise<ImportBatch>;
  update(batch: ImportBatch): Promise<ImportBatch>;
}

export interface IRoomBookingRepository {
  findAll(filter?: ListRoomBookingsFilter): Promise<RoomBooking[]>;
  findById(id: string): Promise<RoomBooking | null>;
  create(booking: Omit<RoomBooking, 'id' | 'createdAt'>): Promise<RoomBooking>;
  update(booking: RoomBooking): Promise<RoomBooking>;
}

export interface IClassoraRepositories {
  buildings: IBuildingRepository;
  rooms: IRoomRepository;
  courses: ICourseRepository;
  sections: ISectionRepository;
  subjects: ISubjectRepository;
  timetable: ITimetableRepository;
  profiles: IUserProfileRepository;
  notifications: INotificationRepository;
  activityLogs: IActivityLogRepository;
  authCredentials?: IAuthCredentialRepository;
  importBatches?: IImportBatchRepository;
  bookings?: IRoomBookingRepository;
}
