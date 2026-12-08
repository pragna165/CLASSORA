import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ApiClientError, apiClient, setAccessTokenInMemory } from '../services/apiClient';
import { CreateRoomBookingRequest, ReviewRoomBookingRequest } from '../backend/types/contracts';
import {
  ActivityLog,
  ClassoraDatabase,
  ConflictItem,
  Course,
  ImportBatch,
  ImportBatchRow,
  PageId,
  Room,
  RoomBooking,
  Section,
  StudentNotification,
  TimetableEvent,
  User,
} from '../types';

export interface ActionResult {
  ok: boolean;
  error?: string;
}

interface ClassoraContextValue {
  db: ClassoraDatabase;
  currentUser: User | null;
  currentPage: PageId;
  selectedRoomIdForModal: string | null;
  isFirebaseActive: boolean;
  isLoading: boolean;
  isSyncing: boolean;
  apiError: string | null;
  conflicts: ConflictItem[];
  importHistory: ImportBatch[];
  setCurrentPage: (page: PageId) => void;
  openRoomModal: (roomId: string | null) => void;
  retryLoad: () => Promise<void>;
  clearApiError: () => void;
  login: (email: string, password: string) => Promise<ActionResult>;
  logout: () => Promise<void>;
  resetDemoData: () => Promise<ActionResult>;
  // Room actions (Admin only)
  addRoom: (room: Omit<Room, 'id'>) => Promise<ActionResult>;
  updateRoom: (room: Room) => Promise<ActionResult>;
  toggleRoomActive: (roomId: string) => Promise<ActionResult>;
  // Building actions (Admin only)
  updateBuildingDescription: (
    buildingId: string,
    fullName: string,
    description: string
  ) => Promise<ActionResult>;
  // Course & Section actions (Admin only)
  addCourse: (course: Omit<Course, 'id'>) => Promise<ActionResult>;
  updateCourse: (course: Course) => Promise<ActionResult>;
  addSection: (section: Omit<Section, 'id'>) => Promise<ActionResult>;
  updateSection: (section: Section) => Promise<ActionResult>;
  deleteSection: (sectionId: string) => Promise<ActionResult>;
  // Faculty management (Admin only)
  addFacultyUser: (user: Omit<User, 'id' | 'createdAt' | 'role'>) => Promise<ActionResult>;
  toggleUserActive: (userId: string) => Promise<ActionResult>;
  // Timetable actions (Admin only)
  addTimetableEvent: (evt: Omit<TimetableEvent, 'id' | 'createdAt'>) => Promise<ActionResult>;
  updateTimetableEvent: (evt: TimetableEvent) => Promise<ActionResult>;
  deleteTimetableEvent: (eventId: string) => Promise<ActionResult>;
  // Backend-driven DOCX/CSV import staging & commit
  stageTimetableUpload: (file: File) => Promise<{ ok: boolean; batch?: ImportBatch; error?: string }>;
  commitTimetableImport: (
    importId: string,
    rows?: ImportBatchRow[]
  ) => Promise<{ ok: boolean; batch?: ImportBatch; error?: string }>;
  // Profile update (current user)
  updateCurrentUserProfile: (
    name: string,
    department: string,
    designation: string
  ) => Promise<ActionResult>;
  // Student-scoped actions
  studentNotifications: StudentNotification[];
  unreadNotificationCount: number;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  updateStudentPersonalProfile: (name: string, phone: string, bio: string) => Promise<ActionResult>;
  // Temporary room bookings (Faculty request, Admin approve/reject)
  createRoomBooking: (
    payload: CreateRoomBookingRequest
  ) => Promise<ActionResult & { booking?: RoomBooking }>;
  reviewRoomBooking: (
    payload: ReviewRoomBookingRequest
  ) => Promise<ActionResult & { booking?: RoomBooking }>;
}

const ClassoraContext = createContext<ClassoraContextValue | null>(null);

const EMPTY_DB: ClassoraDatabase = {
  buildings: [],
  rooms: [],
  courses: [],
  sections: [],
  subjects: [],
  timetableEvents: [],
  bookings: [],
  users: [],
  activityLogs: [],
  notifications: [],
  demoMode: false,
  lastUpdated: '',
};

const ADMIN_ONLY_PAGES: PageId[] = [
  'admin-dashboard',
  'room-management',
  'course-management',
  'section-management',
  'timetable-management',
  'timetable-import',
  'conflict-detection',
  'faculty-management',
  'analytics-reports',
  'room-utilization-analytics',
  'activity-history',
];

const FACULTY_PAGES: PageId[] = [
  'faculty-dashboard',
  'availability-search',
  'temporary-room-booking',
  'building-explorer',
  'profile-settings',
];

const STUDENT_ONLY_PAGES: PageId[] = [
  'student-dashboard',
  'student-timetable',
  'student-find-room',
  'student-explorer',
  'student-notifications',
  'student-profile',
  'student-help',
];

const SHARED_AUTHENTICATED_PAGES: PageId[] = ['smart-room-finder', 'live-floor-map'];

const ALL_PAGES: PageId[] = [
  'landing',
  'login',
  ...SHARED_AUTHENTICATED_PAGES,
  ...ADMIN_ONLY_PAGES,
  ...FACULTY_PAGES,
  ...STUDENT_ONLY_PAGES,
];

function defaultHomeForUser(user: User | null): PageId {
  if (!user) return 'landing';
  if (user.role === 'ADMIN') return 'admin-dashboard';
  if (user.role === 'STUDENT') return 'student-dashboard';
  return 'faculty-dashboard';
}

function resolveGuardedPage(requested: PageId, user: User | null): PageId {
  if (requested === 'landing' || requested === 'login') return requested;
  if (!user) {
    return requested === 'availability-search' ? 'availability-search' : 'login';
  }
  if (SHARED_AUTHENTICATED_PAGES.includes(requested)) {
    return requested;
  }
  if (user.role === 'STUDENT') {
    return STUDENT_ONLY_PAGES.includes(requested) ? requested : 'student-dashboard';
  }
  if (user.role === 'FACULTY') {
    if (ADMIN_ONLY_PAGES.includes(requested) || STUDENT_ONLY_PAGES.includes(requested)) {
      return 'faculty-dashboard';
    }
    return requested;
  }
  if (STUDENT_ONLY_PAGES.includes(requested)) {
    return 'admin-dashboard';
  }
  return requested;
}

function readPageFromHash(): PageId | null {
  if (typeof window === 'undefined') return null;
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as PageId;
  return ALL_PAGES.includes(raw) ? raw : null;
}

function formatError(err: unknown, fallback: string): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function ClassoraProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<ClassoraDatabase>(EMPTY_DB);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [conflicts, setConflicts] = useState<ConflictItem[]>([]);
  const [importHistory, setImportHistory] = useState<ImportBatch[]>([]);
  const [selectedRoomIdForModal, setSelectedRoomIdForModal] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [currentPage, setCurrentPageState] = useState<PageId>(() => {
    const h = readPageFromHash();
    return h === 'login' || h === 'landing' || h === 'availability-search' ? h : 'landing';
  });

  const pendingHashRef = useRef<PageId | null>(readPageFromHash());
  const bootstrappedRef = useRef<boolean>(false);

  const loadWorkspaceForUser = useCallback(async (user: User | null) => {
    if (!user) {
      const catalog = await apiClient.public.getCampusCatalog();
      setDb({
        buildings: catalog.buildings,
        rooms: catalog.rooms,
        courses: catalog.courses,
        sections: catalog.sections,
        subjects: catalog.subjects,
        timetableEvents: catalog.timetableEvents,
        bookings: [],
        users: [],
        activityLogs: [],
        notifications: [],
        demoMode: false,
        lastUpdated: new Date().toISOString(),
      });
      setConflicts([]);
      setImportHistory([]);
      return;
    }

    const [buildings, rooms, courses, sections, subjects, timetableEvents, notifications] =
      await Promise.all([
        apiClient.buildings.list(),
        apiClient.rooms.list(),
        apiClient.courses.list(),
        apiClient.sections.list(),
        apiClient.subjects.list(),
        apiClient.timetable.list(),
        apiClient.notifications.list(),
      ]);

    let users: User[] = [user];
    let activityLogs: ActivityLog[] = [];
    let nextConflicts: ConflictItem[] = [];
    let nextImports: ImportBatch[] = [];
    let nextBookings: RoomBooking[] = [];

    if (user.role === 'ADMIN') {
      const [allUsers, logs, audit, history, bookings] = await Promise.all([
        apiClient.users.list(),
        apiClient.activityLogs.list(),
        apiClient.conflicts.audit(),
        apiClient.imports.listHistory(),
        apiClient.bookings.list(),
      ]);
      users = allUsers;
      activityLogs = logs;
      nextConflicts = audit.conflicts;
      nextImports = history;
      nextBookings = bookings;
    } else if (user.role === 'FACULTY') {
      const [facultyList, logs, audit, bookings] = await Promise.all([
        apiClient.faculty.list(),
        apiClient.activityLogs.list(),
        apiClient.conflicts.audit(),
        apiClient.bookings.list(),
      ]);
      users = facultyList;
      activityLogs = logs;
      nextConflicts = audit.conflicts;
      nextImports = [];
      nextBookings = bookings;
    } else {
      users = [user];
      activityLogs = [];
      nextConflicts = [];
      nextImports = [];
      nextBookings = [];
    }

    setDb({
      buildings,
      rooms,
      courses,
      sections,
      subjects,
      timetableEvents,
      bookings: nextBookings,
      users,
      activityLogs,
      notifications,
      demoMode: false,
      lastUpdated: new Date().toISOString(),
    });
    setConflicts(nextConflicts);
    setImportHistory(nextImports);
  }, []);

  const bootstrap = useCallback(async () => {
    setIsLoading(true);
    setApiError(null);
    try {
      let resolvedUser: User | null = null;
      try {
        const meRes = await apiClient.auth.me();
        resolvedUser = meRes.user;
      } catch (err) {
        if (err instanceof ApiClientError && err.statusCode === 401) {
          resolvedUser = null;
        } else {
          throw err;
        }
      }

      setCurrentUser(resolvedUser);
      await loadWorkspaceForUser(resolvedUser);

      if (!bootstrappedRef.current) {
        bootstrappedRef.current = true;
        const requested = pendingHashRef.current;
        const target = requested
          ? resolveGuardedPage(requested, resolvedUser)
          : defaultHomeForUser(resolvedUser);
        setCurrentPageState(target);
      }
    } catch (err) {
      setApiError(formatError(err, 'Unable to load workspace from CLASSORA backend server.'));
    } finally {
      setIsLoading(false);
    }
  }, [loadWorkspaceForUser]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Sync URL hash and enforce RBAC whenever URL hash is edited manually
  useEffect(() => {
    if (isLoading) return;
    const expectedHash = `#/${currentPage}`;
    if (window.location.hash !== expectedHash) {
      window.history.replaceState(null, '', expectedHash);
    }
  }, [currentPage, isLoading]);

  useEffect(() => {
    const onHashChange = () => {
      if (isLoading) return;
      const requested = readPageFromHash();
      if (!requested) {
        window.history.replaceState(null, '', `#/${currentPage}`);
        return;
      }
      const guarded = resolveGuardedPage(requested, currentUser);
      setCurrentPageState(guarded);
      if (guarded !== requested) {
        window.history.replaceState(null, '', `#/${guarded}`);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [currentPage, currentUser, isLoading]);

  const setCurrentPage = useCallback(
    (page: PageId) => {
      const guarded = resolveGuardedPage(page, currentUser);
      setCurrentPageState(guarded);
    },
    [currentUser]
  );

  const runMutation = useCallback(
    async <T,>(
      fn: () => Promise<T>,
      fallbackError: string,
      activeUserOverride?: User | null
    ): Promise<{ ok: true; data: T } | { ok: false; error: string }> => {
      setIsSyncing(true);
      try {
        const data = await fn();
        const userToLoad = activeUserOverride !== undefined ? activeUserOverride : currentUser;
        await loadWorkspaceForUser(userToLoad);
        return { ok: true, data };
      } catch (err) {
        const msg = formatError(err, fallbackError);
        return { ok: false, error: msg };
      } finally {
        setIsSyncing(false);
      }
    },
    [currentUser, loadWorkspaceForUser]
  );

  const login = useCallback(
    async (email: string, password: string): Promise<ActionResult> => {
      setIsSyncing(true);
      setApiError(null);
      try {
        const session = await apiClient.auth.login(email, password);
        setCurrentUser(session.user);
        await loadWorkspaceForUser(session.user);
        setCurrentPageState(defaultHomeForUser(session.user));
        return { ok: true };
      } catch (err) {
        return { ok: false, error: formatError(err, 'Unable to sign in.') };
      } finally {
        setIsSyncing(false);
      }
    },
    [loadWorkspaceForUser]
  );

  const logout = useCallback(async () => {
    setIsSyncing(true);
    try {
      await apiClient.auth.logout();
    } catch {
      setAccessTokenInMemory(null);
    } finally {
      setCurrentUser(null);
      setCurrentPageState('landing');
      await loadWorkspaceForUser(null).catch(() => undefined);
      setIsSyncing(false);
    }
  }, [loadWorkspaceForUser]);

  const resetDemoData = useCallback(async (): Promise<ActionResult> => {
    const res = await runMutation(() => apiClient.system.resetDemo(), 'Failed to reset database.');
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  }, [runMutation]);

  const addRoom = useCallback(
    async (room: Omit<Room, 'id'>): Promise<ActionResult> => {
      const res = await runMutation(
        () =>
          apiClient.rooms.create({
            code: room.code,
            name: room.name,
            buildingId: room.buildingId,
            floorNumber: room.floorNumber,
            roomType: room.roomType,
            capacity: room.capacity,
            equipment: room.equipment,
            notes: room.notes,
            timetableConfigured: room.timetableConfigured,
          }),
        'Could not create room.'
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },
    [runMutation]
  );

  const updateRoom = useCallback(
    async (room: Room): Promise<ActionResult> => {
      const res = await runMutation(
        () => apiClient.rooms.update(room.id, room),
        'Could not update room.'
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },
    [runMutation]
  );

  const toggleRoomActive = useCallback(
    async (roomId: string): Promise<ActionResult> => {
      const target = db.rooms.find((r) => r.id === roomId);
      if (!target) return { ok: false, error: 'Room not found.' };
      const res = await runMutation(
        () => apiClient.rooms.setStatus(roomId, !target.isActive),
        'Could not update room status.'
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },
    [db.rooms, runMutation]
  );

  const updateBuildingDescription = useCallback(
    async (buildingId: string, fullName: string, description: string): Promise<ActionResult> => {
      const res = await runMutation(
        () => apiClient.buildings.update(buildingId, { fullName, description }),
        'Could not update building information.'
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },
    [runMutation]
  );

  const addCourse = useCallback(
    async (course: Omit<Course, 'id'>): Promise<ActionResult> => {
      const res = await runMutation(
        () => apiClient.courses.create(course),
        'Could not add course.'
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },
    [runMutation]
  );

  const updateCourse = useCallback(
    async (course: Course): Promise<ActionResult> => {
      const res = await runMutation(
        () => apiClient.courses.update(course.id, course),
        'Could not update course.'
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },
    [runMutation]
  );

  const addSection = useCallback(
    async (section: Omit<Section, 'id'>): Promise<ActionResult> => {
      const res = await runMutation(
        () => apiClient.sections.create(section),
        'Could not add section.'
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },
    [runMutation]
  );

  const updateSection = useCallback(
    async (section: Section): Promise<ActionResult> => {
      const res = await runMutation(
        () => apiClient.sections.update(section.id, section),
        'Could not update section.'
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },
    [runMutation]
  );

  const deleteSection = useCallback(
    async (sectionId: string): Promise<ActionResult> => {
      const res = await runMutation(
        () => apiClient.sections.delete(sectionId),
        'Could not delete section.'
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },
    [runMutation]
  );

  const addFacultyUser = useCallback(
    async (userInput: Omit<User, 'id' | 'createdAt' | 'role'>): Promise<ActionResult> => {
      const res = await runMutation(
        () =>
          apiClient.faculty.create({
            name: userInput.name,
            email: userInput.email,
            department: userInput.department,
            designation: userInput.designation,
            password: userInput.password,
          }),
        'Could not create faculty account.'
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },
    [runMutation]
  );

  const toggleUserActive = useCallback(
    async (userId: string): Promise<ActionResult> => {
      const target = db.users.find((u) => u.id === userId);
      if (!target) return { ok: false, error: 'User not found.' };
      const res = await runMutation(
        () => apiClient.users.setStatus(userId, !target.isActive),
        'Could not change account status.'
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },
    [db.users, runMutation]
  );

  const addTimetableEvent = useCallback(
    async (evt: Omit<TimetableEvent, 'id' | 'createdAt'>): Promise<ActionResult> => {
      const res = await runMutation(
        () => apiClient.timetable.create(evt),
        'Could not schedule timetable session.'
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },
    [runMutation]
  );

  const updateTimetableEvent = useCallback(
    async (evt: TimetableEvent): Promise<ActionResult> => {
      const res = await runMutation(
        () => apiClient.timetable.update(evt.id, evt),
        'Could not update timetable session.'
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },
    [runMutation]
  );

  const deleteTimetableEvent = useCallback(
    async (eventId: string): Promise<ActionResult> => {
      const res = await runMutation(
        () => apiClient.timetable.delete(eventId),
        'Could not remove timetable session.'
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },
    [runMutation]
  );

  const stageTimetableUpload = useCallback(
    async (file: File): Promise<{ ok: boolean; batch?: ImportBatch; error?: string }> => {
      setIsSyncing(true);
      try {
        const batch = await apiClient.imports.uploadFile(file);
        const history = await apiClient.imports.listHistory();
        setImportHistory(history);
        return { ok: true, batch };
      } catch (err) {
        return { ok: false, error: formatError(err, 'Failed to upload timetable document.') };
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  const commitTimetableImport = useCallback(
    async (
      importId: string,
      rows?: ImportBatchRow[]
    ): Promise<{ ok: boolean; batch?: ImportBatch; error?: string }> => {
      const res = await runMutation(
        () => apiClient.imports.commitBatch(importId, rows),
        'Failed to commit staged timetable import.'
      );
      if (!res.ok) return { ok: false, error: res.error };
      return { ok: true, batch: res.data };
    },
    [runMutation]
  );

  const updateCurrentUserProfile = useCallback(
    async (name: string, department: string, designation: string): Promise<ActionResult> => {
      if (!currentUser) return { ok: false, error: 'Not authenticated.' };
      setIsSyncing(true);
      try {
        const updated = await apiClient.users.updateMe({ name, department, designation });
        setCurrentUser(updated);
        await loadWorkspaceForUser(updated);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: formatError(err, 'Failed to update profile.') };
      } finally {
        setIsSyncing(false);
      }
    },
    [currentUser, loadWorkspaceForUser]
  );

  const studentNotifications = useMemo(() => {
    if (!currentUser) return [];
    const list = db.notifications ?? [];
    if (currentUser.role !== 'STUDENT') return list;
    return list.filter(
      (n) => !n.sectionId || n.sectionId === 'ALL' || n.sectionId === currentUser.sectionId
    );
  }, [currentUser, db.notifications]);

  const unreadNotificationCount = useMemo(() => {
    if (!currentUser) return 0;
    return studentNotifications.filter((n) => !n.readByUserIds.includes(currentUser.id)).length;
  }, [currentUser, studentNotifications]);

  const markNotificationRead = useCallback(
    async (notificationId: string): Promise<void> => {
      if (!currentUser) return;
      await runMutation(
        () => apiClient.notifications.markRead(notificationId),
        'Could not mark notification as read.'
      );
    },
    [currentUser, runMutation]
  );

  const markAllNotificationsRead = useCallback(async (): Promise<void> => {
    if (!currentUser) return;
    await runMutation(
      () => apiClient.notifications.markAllRead(),
      'Could not mark notifications as read.'
    );
  }, [currentUser, runMutation]);

  const updateStudentPersonalProfile = useCallback(
    async (name: string, phone: string, bio: string): Promise<ActionResult> => {
      if (!currentUser || currentUser.role !== 'STUDENT') {
        return { ok: false, error: 'Student session required.' };
      }
      setIsSyncing(true);
      try {
        const updated = await apiClient.students.updatePersonalPreferences(currentUser.id, {
          name,
          phone: phone.trim() || undefined,
          bio: bio.trim() || undefined,
        });
        setCurrentUser(updated);
        await loadWorkspaceForUser(updated);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: formatError(err, 'Could not save student profile.') };
      } finally {
        setIsSyncing(false);
      }
    },
    [currentUser, loadWorkspaceForUser]
  );

  const createRoomBooking = useCallback(
    async (
      payload: CreateRoomBookingRequest
    ): Promise<ActionResult & { booking?: RoomBooking }> => {
      const res = await runMutation(
        () => apiClient.bookings.create(payload),
        'Could not submit temporary room booking request.'
      );
      if (!res.ok) return { ok: false, error: res.error };
      return { ok: true, booking: res.data };
    },
    [runMutation]
  );

  const reviewRoomBooking = useCallback(
    async (
      payload: ReviewRoomBookingRequest
    ): Promise<ActionResult & { booking?: RoomBooking }> => {
      const res = await runMutation(
        () => apiClient.bookings.review(payload.id, { status: payload.status, reviewNote: payload.reviewNote }),
        'Could not review temporary room booking request.'
      );
      if (!res.ok) return { ok: false, error: res.error };
      return { ok: true, booking: res.data };
    },
    [runMutation]
  );

  const value: ClassoraContextValue = {
    db,
    currentUser,
    currentPage,
    selectedRoomIdForModal,
    isFirebaseActive: false,
    isLoading,
    isSyncing,
    apiError,
    conflicts,
    importHistory,
    setCurrentPage,
    openRoomModal: setSelectedRoomIdForModal,
    retryLoad: bootstrap,
    clearApiError: () => setApiError(null),
    login,
    logout,
    resetDemoData,
    addRoom,
    updateRoom,
    toggleRoomActive,
    updateBuildingDescription,
    addCourse,
    updateCourse,
    addSection,
    updateSection,
    deleteSection,
    addFacultyUser,
    toggleUserActive,
    addTimetableEvent,
    updateTimetableEvent,
    deleteTimetableEvent,
    stageTimetableUpload,
    commitTimetableImport,
    updateCurrentUserProfile,
    studentNotifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    updateStudentPersonalProfile,
    createRoomBooking,
    reviewRoomBooking,
  };

  return <ClassoraContext.Provider value={value}>{children}</ClassoraContext.Provider>;
}

export function useClassora(): ClassoraContextValue {
  const ctx = useContext(ClassoraContext);
  if (!ctx) throw new Error('useClassora must be used inside ClassoraProvider');
  return ctx;
}
