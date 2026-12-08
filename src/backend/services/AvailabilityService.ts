import { RoomAvailabilityResult, TimetableEvent } from '../../types';
import {
  computeAvailabilitySearch,
  computeSingleRoomAvailability,
} from '../domain/availabilityDomain';
import { NotFoundError } from '../errors/BackendError';
import {
  IRoomBookingRepository,
  IRoomRepository,
  ITimetableRepository,
} from '../repositories/interfaces';
import {
  ActorContext,
  AvailabilitySearchResponse,
  CheckAvailabilityRequest,
} from '../types/contracts';
import { assertActor, isValidIsoDate } from '../validation/validators';

/**
 * Module 3: Classroom Availability Service (requires DB repository to load live rooms/events;
 * delegates actual calculation to pure `availabilityDomain`).
 */
export class AvailabilityService {
  constructor(
    private readonly rooms: IRoomRepository,
    private readonly timetable: ITimetableRepository,
    private readonly bookings?: IRoomBookingRepository
  ) {}

  private async mergeApprovedBookings(
    baseEvents: TimetableEvent[],
    date?: string,
    roomId?: string
  ): Promise<TimetableEvent[]> {
    if (!date || !isValidIsoDate(date) || !this.bookings) {
      return baseEvents;
    }
    const approvedBookings = await this.bookings.findAll({
      status: 'APPROVED',
      date: date.trim(),
      roomId,
    });
    if (approvedBookings.length === 0) {
      return baseEvents;
    }

    const bookingEvents: TimetableEvent[] = approvedBookings.map((b) => ({
      id: `booking-${b.id}`,
      sectionId: 'temporary-booking',
      sectionName: 'Temporary Booking',
      subjectName: b.purpose,
      subjectCode: 'BOOKING',
      facultyId: b.requestedByUserId,
      facultyName: b.requestedByName,
      day: b.day,
      startTime: b.startTime,
      endTime: b.endTime,
      roomId: b.roomId,
      eventType: 'SEMINAR',
      source: 'MANUAL',
      createdAt: b.createdAt,
    }));

    return [...baseEvents, ...bookingEvents];
  }

  async checkAvailability(
    request: CheckAvailabilityRequest,
    actor: ActorContext
  ): Promise<AvailabilitySearchResponse> {
    assertActor(actor);
    const [allRooms, allEvents] = await Promise.all([
      this.rooms.findAll(),
      this.timetable.findAll(),
    ]);
    const combinedEvents = await this.mergeApprovedBookings(allEvents, request.date);
    return computeAvailabilitySearch(allRooms, combinedEvents, request);
  }

  async checkRoomAvailability(
    roomId: string,
    request: CheckAvailabilityRequest,
    actor: ActorContext
  ): Promise<RoomAvailabilityResult> {
    assertActor(actor);
    const [room, allEvents] = await Promise.all([
      this.rooms.findById(roomId),
      this.timetable.findAll({ roomId }),
    ]);
    if (!room) {
      throw new NotFoundError(`Room ${roomId} not found.`);
    }
    const combinedEvents = await this.mergeApprovedBookings(allEvents, request.date, roomId);
    return computeSingleRoomAvailability(room, combinedEvents, request);
  }
}
