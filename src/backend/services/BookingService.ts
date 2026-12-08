import { dateToDayOfWeek, eventsOverlap } from '../../services/availabilityEngine';
import { RoomBooking } from '../../types';
import { ConflictError, NotFoundError, ValidationError } from '../errors/BackendError';
import {
  INotificationRepository,
  IRoomBookingRepository,
  IRoomRepository,
  ITimetableRepository,
  IUserProfileRepository,
} from '../repositories/interfaces';
import {
  ActorContext,
  CreateRoomBookingRequest,
  ListRoomBookingsFilter,
  ReviewRoomBookingRequest,
} from '../types/contracts';
import {
  assertActorHasAnyRole,
  assertAdminActor,
  validateCreateBookingInput,
  validateReviewBookingInput,
} from '../validation/validators';
import { ActivityLogService } from './ActivityLogService';

/**
 * Temporary Room Booking Service.
 * - Faculty and Admin can request temporary bookings on active, configured rooms.
 * - Rejects weekend dates, timetable conflicts, and approved-booking overlaps using
 *   CLASSORA's shared overlap rule (existingStart < requestedEnd && existingEnd > requestedStart).
 * - Admin approves or rejects pending requests, triggering re-validation and notifications.
 */
export class BookingService {
  constructor(
    private readonly bookings: IRoomBookingRepository,
    private readonly rooms: IRoomRepository,
    private readonly timetable: ITimetableRepository,
    private readonly profiles: IUserProfileRepository,
    private readonly notifications: INotificationRepository,
    private readonly activityLogs: ActivityLogService
  ) {}

  async listBookings(
    actor: ActorContext,
    filter?: ListRoomBookingsFilter
  ): Promise<RoomBooking[]> {
    const verified = assertActorHasAnyRole(actor, ['ADMIN', 'FACULTY']);

    const effectiveFilter: ListRoomBookingsFilter = {
      ...filter,
      requestedByUserId:
        verified.role === 'FACULTY' ? verified.userId : filter?.requestedByUserId,
    };

    const items = await this.bookings.findAll(effectiveFilter);
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createBooking(
    request: CreateRoomBookingRequest,
    actor: ActorContext
  ): Promise<RoomBooking> {
    const verified = assertActorHasAnyRole(actor, ['ADMIN', 'FACULTY']);
    validateCreateBookingInput(request);

    const day = dateToDayOfWeek(request.date);
    if (day === 'WEEKEND') {
      throw new ValidationError(
        `Date ${request.date} falls on a weekend. CLASSORA classes and bookings operate Monday through Friday.`
      );
    }

    const [room, requesterProfile, dayTimetableEvents, roomDateBookings] = await Promise.all([
      this.rooms.findById(request.roomId),
      this.profiles.findById(verified.userId),
      this.timetable.findAll({ roomId: request.roomId, day }),
      this.bookings.findAll({ roomId: request.roomId, date: request.date }),
    ]);

    if (!room) {
      throw new NotFoundError(`Room ${request.roomId} was not found.`);
    }
    if (!room.isActive) {
      throw new ConflictError(`Room ${room.code} is currently inactive and cannot be booked.`);
    }
    if (!room.timetableConfigured) {
      throw new ConflictError(
        `Room ${room.code} has incomplete timetable configuration and cannot be booked.`
      );
    }

    const conflictingEvent = dayTimetableEvents.find((evt) =>
      eventsOverlap(evt.startTime, evt.endTime, request.startTime, request.endTime)
    );
    if (conflictingEvent) {
      throw new ConflictError(
        `Room ${room.code} already has a scheduled ${conflictingEvent.subjectName} (${conflictingEvent.sectionName}) session from ${conflictingEvent.startTime} to ${conflictingEvent.endTime} on ${day}.`
      );
    }

    const conflictingApprovedBooking = roomDateBookings.find(
      (b) =>
        b.status === 'APPROVED' &&
        eventsOverlap(b.startTime, b.endTime, request.startTime, request.endTime)
    );
    if (conflictingApprovedBooking) {
      throw new ConflictError(
        `Room ${room.code} already has an approved temporary booking (${conflictingApprovedBooking.startTime}–${conflictingApprovedBooking.endTime}) on ${request.date}.`
      );
    }

    const duplicatePendingByUser = roomDateBookings.find(
      (b) =>
        b.status === 'PENDING' &&
        b.requestedByUserId === verified.userId &&
        eventsOverlap(b.startTime, b.endTime, request.startTime, request.endTime)
    );
    if (duplicatePendingByUser) {
      throw new ConflictError(
        `You already have a pending booking request for ${room.code} overlapping ${request.startTime}–${request.endTime} on ${request.date}.`
      );
    }

    const created = await this.bookings.create({
      roomId: room.id,
      roomCode: room.code,
      roomName: room.name,
      buildingCode: room.buildingCode,
      floorLabel: room.floorLabel,
      date: request.date.trim(),
      day,
      startTime: request.startTime.trim(),
      endTime: request.endTime.trim(),
      purpose: request.purpose.trim(),
      requestedByUserId: verified.userId,
      requestedByName: requesterProfile?.name ?? verified.name,
      requestedByEmail: requesterProfile?.email ?? verified.email,
      requestedByDepartment: requesterProfile?.department ?? 'Academic Faculty',
      status: 'PENDING',
    });

    await this.activityLogs.record({
      actor: verified,
      action: 'REQUESTED_ROOM_BOOKING',
      targetType: 'BOOKING',
      targetLabel: `${created.roomCode} · ${created.date} (${created.startTime}–${created.endTime})`,
      details: `${created.requestedByName} requested ${created.roomCode} on ${created.date} (${created.startTime}–${created.endTime}) for "${created.purpose}".`,
    });

    const admins = await this.profiles.findByRole('ADMIN');
    if (admins.length > 0) {
      await this.notifications.createMany(
        admins.map((adminProfile) => ({
          title: `New Booking Request: ${created.roomCode}`,
          message: `${created.requestedByName} requested ${created.roomCode} on ${created.date} (${created.startTime}–${created.endTime}) — ${created.purpose}.`,
          category: 'ROOM_CHANGE' as const,
          recipientUserId: adminProfile.id,
          recipientRole: 'ADMIN' as const,
          relatedRoomId: created.roomId,
          relatedPage: 'temporary-room-booking' as const,
          readByUserIds: [],
        }))
      );
    }

    return created;
  }

  async reviewBooking(
    request: ReviewRoomBookingRequest,
    actor: ActorContext
  ): Promise<RoomBooking> {
    const admin = assertAdminActor(actor);
    validateReviewBookingInput(request);

    const existing = await this.bookings.findById(request.id);
    if (!existing) {
      throw new NotFoundError(`Booking request ${request.id} was not found.`);
    }
    if (existing.status !== 'PENDING') {
      throw new ConflictError(
        `Booking request ${existing.id} has already been ${existing.status.toLowerCase()}.`
      );
    }

    if (request.status === 'APPROVED') {
      const [room, dayTimetableEvents, roomDateBookings] = await Promise.all([
        this.rooms.findById(existing.roomId),
        this.timetable.findAll({ roomId: existing.roomId, day: existing.day }),
        this.bookings.findAll({ roomId: existing.roomId, date: existing.date }),
      ]);

      if (!room || !room.isActive || !room.timetableConfigured) {
        throw new ConflictError(
          `Cannot approve booking: room ${existing.roomCode} is no longer active or configured.`
        );
      }

      const conflictingEvent = dayTimetableEvents.find((evt) =>
        eventsOverlap(evt.startTime, evt.endTime, existing.startTime, existing.endTime)
      );
      if (conflictingEvent) {
        throw new ConflictError(
          `Cannot approve: ${existing.roomCode} now has a scheduled ${conflictingEvent.subjectName} session (${conflictingEvent.startTime}–${conflictingEvent.endTime}) on ${existing.day}.`
        );
      }

      const conflictingApprovedBooking = roomDateBookings.find(
        (b) =>
          b.id !== existing.id &&
          b.status === 'APPROVED' &&
          eventsOverlap(b.startTime, b.endTime, existing.startTime, existing.endTime)
      );
      if (conflictingApprovedBooking) {
        throw new ConflictError(
          `Cannot approve: another booking for ${existing.roomCode} (${conflictingApprovedBooking.startTime}–${conflictingApprovedBooking.endTime}) on ${existing.date} has already been approved.`
        );
      }
    }

    const updated = await this.bookings.update({
      ...existing,
      status: request.status,
      reviewedByUserId: admin.userId,
      reviewedByName: admin.name,
      reviewNote: request.reviewNote?.trim() || undefined,
      reviewedAt: new Date().toISOString(),
    });

    await this.activityLogs.record({
      actor: admin,
      action: request.status === 'APPROVED' ? 'APPROVED_ROOM_BOOKING' : 'REJECTED_ROOM_BOOKING',
      targetType: 'BOOKING',
      targetLabel: `${updated.roomCode} · ${updated.date} (${updated.startTime}–${updated.endTime})`,
      details: `${admin.name} ${request.status.toLowerCase()} booking request by ${updated.requestedByName} for ${updated.roomCode} on ${updated.date} (${updated.startTime}–${updated.endTime})${updated.reviewNote ? ` — "${updated.reviewNote}"` : ''}.`,
    });

    await this.notifications.create({
      title: `Booking ${request.status === 'APPROVED' ? 'Approved' : 'Rejected'}: ${updated.roomCode}`,
      message: `Your request for ${updated.roomCode} on ${updated.date} (${updated.startTime}–${updated.endTime}) was ${request.status.toLowerCase()} by ${admin.name}${updated.reviewNote ? ` (${updated.reviewNote})` : ''}.`,
      category: 'ROOM_CHANGE',
      recipientUserId: updated.requestedByUserId,
      recipientRole: 'FACULTY',
      relatedRoomId: updated.roomId,
      relatedPage: 'temporary-room-booking',
      readByUserIds: [],
    });

    return updated;
  }
}
