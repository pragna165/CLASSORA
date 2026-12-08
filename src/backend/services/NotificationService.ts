import { StudentNotification, TimetableEvent } from '../../types';
import { NotFoundError } from '../errors/BackendError';
import { INotificationRepository, IUserProfileRepository } from '../repositories/interfaces';
import { ActorContext, CreateNotificationRequest } from '../types/contracts';
import {
  assertActor,
  assertAdminActor,
  validateCreateNotificationInput,
} from '../validation/validators';

/**
 * Module 8: Notification Service (requires DB repository).
 * Handles campus notices, timetable change alerts, and room status change alerts
 * for relevant students (section-scoped) and faculty members.
 */
export class NotificationService {
  constructor(
    private readonly notifications: INotificationRepository,
    private readonly profiles: IUserProfileRepository
  ) {}

  async listForActor(
    actor: ActorContext,
    sectionId?: string
  ): Promise<StudentNotification[]> {
    const verified = assertActor(actor);
    const all = await this.notifications.findAll();

    if (verified.role === 'ADMIN') {
      return all;
    }

    return all.filter((n) => {
      if (n.recipientUserId) {
        return n.recipientUserId === verified.userId;
      }
      if (n.recipientRole && n.recipientRole !== 'ALL' && n.recipientRole !== verified.role) {
        return false;
      }
      if (verified.role === 'STUDENT') {
        if (!n.sectionId || n.sectionId === 'ALL') return true;
        return sectionId !== undefined && n.sectionId === sectionId;
      }
      return true;
    });
  }

  async createNotice(
    request: CreateNotificationRequest,
    actor: ActorContext
  ): Promise<StudentNotification> {
    assertAdminActor(actor);
    validateCreateNotificationInput(request);

    return this.notifications.create({
      title: request.title.trim(),
      message: request.message.trim(),
      category: request.category,
      sectionId: request.sectionId ?? 'ALL',
      recipientUserId: request.recipientUserId,
      recipientRole: request.recipientRole ?? 'ALL',
      relatedRoomId: request.relatedRoomId,
      relatedPage: request.relatedPage,
      readByUserIds: [],
    });
  }

  async markAsRead(notificationId: string, actor: ActorContext): Promise<StudentNotification> {
    const verified = assertActor(actor);
    const updated = await this.notifications.markRead(notificationId, verified.userId);
    if (!updated) {
      throw new NotFoundError(`Notification ${notificationId} was not found.`);
    }
    return updated;
  }

  async markAllAsRead(actor: ActorContext, sectionId?: string): Promise<number> {
    const verified = assertActor(actor);
    return this.notifications.markAllReadForUser(verified.userId, sectionId);
  }

  async notifyTimetableChange(params: {
    action: 'ADDED' | 'UPDATED' | 'REMOVED';
    event: TimetableEvent;
    roomCode: string;
    previousFacultyId?: string;
    previousFacultyName?: string;
  }): Promise<StudentNotification[]> {
    const { action, event, roomCode } = params;
    const verb =
      action === 'ADDED' ? 'Scheduled' : action === 'UPDATED' ? 'Updated' : 'Cancelled';

    const toCreate: Omit<StudentNotification, 'id' | 'timestamp'>[] = [
      {
        title: `${event.subjectName} (${verb})`,
        message: `${event.sectionName}: ${event.subjectName} on ${event.day} (${event.startTime}–${event.endTime}) in ${roomCode}.`,
        category: 'TIMETABLE_CHANGE',
        sectionId: event.sectionId,
        recipientRole: 'STUDENT',
        relatedRoomId: event.roomId,
        relatedPage: 'student-timetable',
        readByUserIds: [],
      },
    ];

    const facultyRecipients = new Set<string>();
    if (event.facultyId) {
      facultyRecipients.add(event.facultyId);
    } else if (event.facultyName?.trim()) {
      const facultyList = await this.profiles.findByRole('FACULTY');
      const matched = facultyList.find(
        (f) => f.name.trim().toLowerCase() === event.facultyName!.trim().toLowerCase()
      );
      if (matched) facultyRecipients.add(matched.id);
    }

    if (params.previousFacultyId && !facultyRecipients.has(params.previousFacultyId)) {
      facultyRecipients.add(params.previousFacultyId);
    }

    for (const facultyUserId of facultyRecipients) {
      toCreate.push({
        title: `Faculty Schedule ${verb}: ${event.subjectName}`,
        message: `${event.sectionName} · ${event.day} (${event.startTime}–${event.endTime}) in ${roomCode}.`,
        category: 'TIMETABLE_CHANGE',
        sectionId: event.sectionId,
        recipientUserId: facultyUserId,
        recipientRole: 'FACULTY',
        relatedRoomId: event.roomId,
        relatedPage: 'faculty-dashboard',
        readByUserIds: [],
      });
    }

    return this.notifications.createMany(toCreate);
  }

  async notifyRoomStatusChange(params: {
    roomCode: string;
    roomId: string;
    isActive: boolean;
    affectedEvents: TimetableEvent[];
  }): Promise<StudentNotification[]> {
    const { roomCode, roomId, isActive, affectedEvents } = params;
    const statusLabel = isActive ? 'Re-activated' : 'Deactivated';
    const sectionIds = Array.from(new Set(affectedEvents.map((e) => e.sectionId)));
    const facultyIds = Array.from(
      new Set(affectedEvents.map((e) => e.facultyId).filter((id): id is string => Boolean(id)))
    );

    const payloads: Omit<StudentNotification, 'id' | 'timestamp'>[] = [];

    if (sectionIds.length === 0) {
      payloads.push({
        title: `Room ${roomCode} ${statusLabel}`,
        message: isActive
          ? `Room ${roomCode} is active again and available for scheduling.`
          : `Room ${roomCode} has been deactivated for maintenance or administrative hold.`,
        category: 'ROOM_CHANGE',
        sectionId: 'ALL',
        recipientRole: 'ALL',
        relatedRoomId: roomId,
        relatedPage: 'student-explorer',
        readByUserIds: [],
      });
    } else {
      for (const sectionId of sectionIds) {
        payloads.push({
          title: `Room ${roomCode} ${statusLabel}`,
          message: isActive
            ? `Room ${roomCode} used by your section is active again.`
            : `Room ${roomCode} scheduled for your section is now inactive. Check your timetable for updates.`,
          category: 'ROOM_CHANGE',
          sectionId,
          recipientRole: 'STUDENT',
          relatedRoomId: roomId,
          relatedPage: 'student-timetable',
          readByUserIds: [],
        });
      }
      for (const facultyId of facultyIds) {
        payloads.push({
          title: `Assigned Room ${roomCode} ${statusLabel}`,
          message: isActive
            ? `Room ${roomCode} for your assigned sessions is active again.`
            : `Room ${roomCode} where you have scheduled sessions has been deactivated.`,
          category: 'ROOM_CHANGE',
          recipientUserId: facultyId,
          recipientRole: 'FACULTY',
          relatedRoomId: roomId,
          relatedPage: 'faculty-dashboard',
          readByUserIds: [],
        });
      }
    }

    return this.notifications.createMany(payloads);
  }
}
