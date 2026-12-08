import {
  ActivityLog,
  AvailabilitySearchResponse,
  Building,
  CheckAvailabilityRequest,
  ConflictAuditResponse,
  CreateFacultyRequest,
  CreateRoomRequest,
  CreateSectionRequest,
  CreateSubjectRequest,
  CreateTimetableEventRequest,
  UpdateBuildingRequest,
  UpdateCourseRequest,
  UpdateFacultyRequest,
  UpdateRoomRequest,
  UpdateSectionRequest,
  UpdateStudentPreferencesRequest,
  UpdateSubjectRequest,
  UpdateTimetableEventRequest,
  CreateCourseRequest,
  AdminUpdateStudentRequest,
  CreateStudentRequest,
  CreateRoomBookingRequest,
  ListRoomBookingsFilter,
  ReviewRoomBookingRequest,
} from '../backend/types/contracts';
import {
  Course,
  ImportBatch,
  ImportBatchRow,
  Room,
  RoomBooking,
  Section,
  StudentNotification,
  Subject,
  TimetableEvent,
  User,
} from '../types';

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
    statusCode?: number;
    details?: unknown;
  };
}

const rawEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
const API_BASE = (rawEnv?.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');

// Kept strictly in JS runtime memory (never written to localStorage or sessionStorage).
let inMemoryAccessToken: string | null = null;

export function setAccessTokenInMemory(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessTokenInMemory(): string | null {
  return inMemoryAccessToken;
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    isFormData?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'CLASSORA-SPA',
  };

  if (inMemoryAccessToken) {
    headers['Authorization'] = `Bearer ${inMemoryAccessToken}`;
  }

  let bodyPayload: BodyInit | undefined;
  if (options.isFormData && options.body instanceof FormData) {
    bodyPayload = options.body;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    bodyPayload = JSON.stringify(options.body);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: bodyPayload,
      credentials: 'include',
    });
  } catch (err) {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      err instanceof Error
        ? `Unable to reach CLASSORA backend server: ${err.message}`
        : 'Unable to reach CLASSORA backend server.'
    );
  }

  let parsed: ApiEnvelope<T> | null = null;
  try {
    parsed = (await res.json()) as ApiEnvelope<T>;
  } catch {
    parsed = null;
  }

  if (!res.ok || !parsed || !parsed.ok) {
    const errObj = parsed?.error;
    throw new ApiClientError(
      errObj?.statusCode ?? res.status,
      errObj?.code ?? 'HTTP_ERROR',
      errObj?.message ?? `Request failed with status ${res.status}.`,
      errObj?.details
    );
  }

  return parsed.data as T;
}

export interface LoginResponseDto {
  token: string;
  expiresAt: string;
  user: User;
  authMode: 'LOCAL_MVP_AUTH';
  notice: string;
}

export interface PublicCampusResponseDto {
  buildings: Building[];
  rooms: Room[];
  courses: Course[];
  sections: Section[];
  subjects: Subject[];
  timetableEvents: TimetableEvent[];
}

export const apiClient = {
  auth: {
    async login(email: string, password: string): Promise<LoginResponseDto> {
      const data = await request<LoginResponseDto>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setAccessTokenInMemory(data.token);
      return data;
    },
    async logout(): Promise<void> {
      try {
        await request<{ loggedOut: boolean }>('/api/auth/logout', { method: 'POST' });
      } finally {
        setAccessTokenInMemory(null);
      }
    },
    async me(): Promise<{ user: User; authMode: string }> {
      return request<{ user: User; authMode: string }>('/api/auth/me');
    },
    async forgotPassword(email: string): Promise<{ message: string; authMode: string }> {
      return request<{ message: string; authMode: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: { email },
      });
    },
  },

  public: {
    getCampusCatalog(): Promise<PublicCampusResponseDto> {
      return request<PublicCampusResponseDto>('/api/public/campus');
    },
    searchAvailability(payload: CheckAvailabilityRequest): Promise<AvailabilitySearchResponse> {
      return request<AvailabilitySearchResponse>('/api/public/availability/search', {
        method: 'POST',
        body: payload,
      });
    },
  },

  buildings: {
    list(): Promise<Building[]> {
      return request<Building[]>('/api/buildings');
    },
    update(id: string, payload: Omit<UpdateBuildingRequest, 'id'>): Promise<Building> {
      return request<Building>(`/api/buildings/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: payload,
      });
    },
  },

  rooms: {
    list(): Promise<Room[]> {
      return request<Room[]>('/api/rooms');
    },
    create(payload: CreateRoomRequest): Promise<Room> {
      return request<Room>('/api/rooms', { method: 'POST', body: payload });
    },
    update(id: string, payload: UpdateRoomRequest): Promise<Room> {
      return request<Room>(`/api/rooms/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: payload,
      });
    },
    setStatus(id: string, isActive: boolean): Promise<Room> {
      return request<Room>(`/api/rooms/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: { isActive },
      });
    },
    delete(id: string): Promise<{ deletedId: string }> {
      return request<{ deletedId: string }>(`/api/rooms/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
  },

  courses: {
    list(): Promise<Course[]> {
      return request<Course[]>('/api/courses');
    },
    create(payload: CreateCourseRequest): Promise<Course> {
      return request<Course>('/api/courses', { method: 'POST', body: payload });
    },
    update(id: string, payload: UpdateCourseRequest): Promise<Course> {
      return request<Course>(`/api/courses/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: payload,
      });
    },
  },

  sections: {
    list(): Promise<Section[]> {
      return request<Section[]>('/api/sections');
    },
    create(payload: CreateSectionRequest): Promise<Section> {
      return request<Section>('/api/sections', { method: 'POST', body: payload });
    },
    update(id: string, payload: UpdateSectionRequest): Promise<Section> {
      return request<Section>(`/api/sections/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: payload,
      });
    },
    delete(id: string): Promise<{ deletedId: string }> {
      return request<{ deletedId: string }>(`/api/sections/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
  },

  subjects: {
    list(): Promise<Subject[]> {
      return request<Subject[]>('/api/subjects');
    },
    create(payload: CreateSubjectRequest): Promise<Subject> {
      return request<Subject>('/api/subjects', { method: 'POST', body: payload });
    },
    update(id: string, payload: UpdateSubjectRequest): Promise<Subject> {
      return request<Subject>(`/api/subjects/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: payload,
      });
    },
    delete(id: string): Promise<{ deletedId: string }> {
      return request<{ deletedId: string }>(`/api/subjects/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
  },

  timetable: {
    list(): Promise<TimetableEvent[]> {
      return request<TimetableEvent[]>('/api/timetable');
    },
    create(payload: CreateTimetableEventRequest): Promise<TimetableEvent> {
      return request<TimetableEvent>('/api/timetable', { method: 'POST', body: payload });
    },
    update(id: string, payload: UpdateTimetableEventRequest): Promise<TimetableEvent> {
      return request<TimetableEvent>(`/api/timetable/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: payload,
      });
    },
    delete(id: string): Promise<{ deletedId: string }> {
      return request<{ deletedId: string }>(`/api/timetable/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
  },

  availability: {
    search(payload: CheckAvailabilityRequest): Promise<AvailabilitySearchResponse> {
      return request<AvailabilitySearchResponse>('/api/availability/search', {
        method: 'POST',
        body: payload,
      });
    },
  },

  bookings: {
    list(filter?: ListRoomBookingsFilter): Promise<RoomBooking[]> {
      const params = new URLSearchParams();
      if (filter?.status) params.set('status', filter.status);
      if (filter?.date) params.set('date', filter.date);
      if (filter?.roomId) params.set('roomId', filter.roomId);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return request<RoomBooking[]>(`/api/bookings${qs}`);
    },
    create(payload: CreateRoomBookingRequest): Promise<RoomBooking> {
      return request<RoomBooking>('/api/bookings', {
        method: 'POST',
        body: payload,
      });
    },
    review(id: string, payload: Omit<ReviewRoomBookingRequest, 'id'>): Promise<RoomBooking> {
      return request<RoomBooking>(`/api/bookings/${encodeURIComponent(id)}/review`, {
        method: 'PATCH',
        body: payload,
      });
    },
  },

  conflicts: {
    audit(): Promise<ConflictAuditResponse> {
      return request<ConflictAuditResponse>('/api/conflicts');
    },
  },

  faculty: {
    list(): Promise<User[]> {
      return request<User[]>('/api/faculty');
    },
    create(payload: CreateFacultyRequest & { password?: string }): Promise<User> {
      return request<User>('/api/faculty', { method: 'POST', body: payload });
    },
    update(id: string, payload: Omit<UpdateFacultyRequest, 'id'>): Promise<User> {
      return request<User>(`/api/faculty/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: payload,
      });
    },
  },

  students: {
    list(sectionId?: string): Promise<User[]> {
      const qs = sectionId ? `?sectionId=${encodeURIComponent(sectionId)}` : '';
      return request<User[]>(`/api/students${qs}`);
    },
    create(payload: CreateStudentRequest & { password?: string }): Promise<User> {
      return request<User>('/api/students', { method: 'POST', body: payload });
    },
    adminUpdate(id: string, payload: Omit<AdminUpdateStudentRequest, 'profileId'>): Promise<User> {
      return request<User>(`/api/students/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: payload,
      });
    },
    updatePersonalPreferences(
      id: string,
      payload: Omit<UpdateStudentPreferencesRequest, 'profileId'>
    ): Promise<User> {
      return request<User>(`/api/students/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: payload,
      });
    },
  },

  users: {
    list(): Promise<User[]> {
      return request<User[]>('/api/users');
    },
    setStatus(id: string, isActive: boolean): Promise<User> {
      return request<User>(`/api/users/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: { isActive },
      });
    },
    updateMe(payload: { name: string; department: string; designation: string }): Promise<User> {
      return request<User>('/api/profile/me', { method: 'PUT', body: payload });
    },
  },

  notifications: {
    list(): Promise<StudentNotification[]> {
      return request<StudentNotification[]>('/api/notifications');
    },
    markRead(id: string): Promise<StudentNotification> {
      return request<StudentNotification>(`/api/notifications/${encodeURIComponent(id)}/read`, {
        method: 'PATCH',
      });
    },
    markAllRead(): Promise<{ markedCount: number }> {
      return request<{ markedCount: number }>('/api/notifications/read-all', {
        method: 'POST',
      });
    },
  },

  activityLogs: {
    list(limit?: number): Promise<ActivityLog[]> {
      const qs = limit ? `?limit=${limit}` : '';
      return request<ActivityLog[]>(`/api/activity-logs${qs}`);
    },
  },

  imports: {
    listHistory(): Promise<ImportBatch[]> {
      return request<ImportBatch[]>('/api/imports');
    },
    getBatch(id: string): Promise<ImportBatch> {
      return request<ImportBatch>(`/api/imports/${encodeURIComponent(id)}`);
    },
    uploadFile(file: File): Promise<ImportBatch> {
      const form = new FormData();
      form.append('file', file);
      return request<ImportBatch>('/api/imports/upload', {
        method: 'POST',
        body: form,
        isFormData: true,
      });
    },
    commitBatch(id: string, rows?: ImportBatchRow[]): Promise<ImportBatch> {
      return request<ImportBatch>(`/api/imports/${encodeURIComponent(id)}/commit`, {
        method: 'POST',
        body: rows ? { rows } : {},
      });
    },
  },

  system: {
    backup(): Promise<{ backupFilename: string }> {
      return request<{ backupFilename: string }>('/api/system/backup', { method: 'POST' });
    },
    resetDemo(): Promise<{ reset: boolean }> {
      return request<{ reset: boolean }>('/api/system/reset', { method: 'POST' });
    },
  },
};
