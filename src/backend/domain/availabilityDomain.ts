import {
  dateToDayOfWeek,
  evaluateRoomAvailability,
  eventsOverlap,
  isValidTimeRange,
  searchRoomsAvailability,
} from '../../services/availabilityEngine';
import { DayOfWeek, Room, RoomAvailabilityResult, TimetableEvent } from '../../types';
import { ValidationError } from '../errors/BackendError';
import { AvailabilitySearchResponse, CheckAvailabilityRequest } from '../types/contracts';
import { validateAvailabilityRequest } from '../validation/validators';

/**
 * Pure classroom availability domain logic.
 * Runs completely independent of Supabase DB — operates on arrays of Room and TimetableEvent.
 *
 * Core invariants preserved:
 * 1. Overlap rule: existingStart < requestedEnd AND existingEnd > requestedStart
 * 2. Missing timetable data (timetableConfigured === false && no room events) => NOT_CONFIGURED
 * 3. Deactivated rooms (isActive === false) => INACTIVE
 * 4. Laboratory rooms are evaluated independently of regular classrooms by roomId.
 */
export function resolveRequestedDay(request: CheckAvailabilityRequest): DayOfWeek {
  if (request.day) {
    return request.day;
  }
  if (request.date) {
    const resolved = dateToDayOfWeek(request.date);
    if (resolved === 'WEEKEND') {
      throw new ValidationError(
        `Date ${request.date} falls on a weekend. CLASSORA classes operate Monday through Friday.`
      );
    }
    return resolved;
  }
  throw new ValidationError('Either day or date is required to resolve availability.');
}

export function computeAvailabilitySearch(
  rooms: Room[],
  events: TimetableEvent[],
  request: CheckAvailabilityRequest
): AvailabilitySearchResponse {
  validateAvailabilityRequest(request);
  const day = resolveRequestedDay(request);

  const allMatchingRooms = searchRoomsAvailability(rooms, events, {
    day,
    startTime: request.startTime,
    endTime: request.endTime,
    buildingCode: request.buildingCode ?? 'ALL',
    floorNumber: request.floorNumber ?? 'ALL',
    roomType: request.roomType ?? 'ALL',
    minCapacity: request.minCapacity,
    requiredEquipment: request.requiredEquipment,
  });

  const counts = {
    total: allMatchingRooms.length,
    available: allMatchingRooms.filter((r) => r.status === 'AVAILABLE').length,
    occupied: allMatchingRooms.filter((r) => r.status === 'OCCUPIED').length,
    notConfigured: allMatchingRooms.filter((r) => r.status === 'NOT_CONFIGURED').length,
    inactive: allMatchingRooms.filter((r) => r.status === 'INACTIVE').length,
  };

  const results =
    request.statusFilter && request.statusFilter !== 'ALL'
      ? allMatchingRooms.filter((r) => r.status === request.statusFilter)
      : allMatchingRooms;

  const recommended = allMatchingRooms
    .filter((r) => r.status === 'AVAILABLE')
    .sort((a, b) => b.recommendationScore - a.recommendationScore)
    .slice(0, 5);

  return {
    day,
    startTime: request.startTime,
    endTime: request.endTime,
    counts,
    results,
    recommended,
  };
}

export function computeSingleRoomAvailability(
  room: Room,
  events: TimetableEvent[],
  request: CheckAvailabilityRequest
): RoomAvailabilityResult {
  validateAvailabilityRequest(request);
  const day = resolveRequestedDay(request);
  return evaluateRoomAvailability(room, events, {
    day,
    startTime: request.startTime,
    endTime: request.endTime,
    buildingCode: request.buildingCode,
    floorNumber: request.floorNumber,
    roomType: request.roomType,
    minCapacity: request.minCapacity,
    requiredEquipment: request.requiredEquipment,
  });
}

export { eventsOverlap, isValidTimeRange };
