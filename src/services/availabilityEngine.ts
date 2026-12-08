import { COLLEGE_PERIODS, WORKING_DAYS } from '../data/seedData';
import {
  AvailabilityStatus,
  ConflictItem,
  DayOfWeek,
  Room,
  RoomAvailabilityResult,
  RoomType,
  Section,
  TimetableEvent,
} from '../types';

export function timeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

export function minutesToTime(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function isValidTimeRange(startTime: string, endTime: string): boolean {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  return start >= 0 && end > start && end <= 23 * 60 + 59;
}

/**
 * Exact overlap rule mandated by CLASSORA specification:
 * existingStart < requestedEnd AND existingEnd > requestedStart
 */
export function eventsOverlap(
  existingStart: string,
  existingEnd: string,
  requestedStart: string,
  requestedEnd: string
): boolean {
  const eStart = timeToMinutes(existingStart);
  const eEnd = timeToMinutes(existingEnd);
  const rStart = timeToMinutes(requestedStart);
  const rEnd = timeToMinutes(requestedEnd);
  if (eStart < 0 || eEnd < 0 || rStart < 0 || rEnd < 0) return false;
  return eStart < rEnd && eEnd > rStart;
}

export function dateToDayOfWeek(dateStr: string): DayOfWeek | 'WEEKEND' {
  if (!dateStr) return 'MONDAY';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const dayIndex = dt.getDay(); // 0=Sun, 1=Mon ... 6=Sat
  const map: Record<number, DayOfWeek> = {
    1: 'MONDAY',
    2: 'TUESDAY',
    3: 'WEDNESDAY',
    4: 'THURSDAY',
    5: 'FRIDAY',
  };
  return map[dayIndex] ?? 'WEEKEND';
}

export function getDefaultWeekdayDate(): string {
  const now = new Date();
  const day = now.getDay();
  if (day === 0) {
    now.setDate(now.getDate() + 1);
  } else if (day === 6) {
    now.setDate(now.getDate() + 2);
  }
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNextDateForDay(targetDay: DayOfWeek): string {
  const targetMap: Record<DayOfWeek, number> = {
    MONDAY: 1,
    TUESDAY: 2,
    WEDNESDAY: 3,
    THURSDAY: 4,
    FRIDAY: 5,
  };
  const targetIdx = targetMap[targetDay];
  const now = new Date();
  const currentIdx = now.getDay();
  let diff = targetIdx - currentIdx;
  if (diff < 0) diff += 7;
  now.setDate(now.getDate() + diff);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface AvailabilityFilterParams {
  day: DayOfWeek;
  startTime: string;
  endTime: string;
  buildingCode?: string; // 'ALL' | 'SVB' | 'SMVB'
  floorNumber?: number | 'ALL';
  roomType?: RoomType | 'ALL';
  minCapacity?: number;
  requiredEquipment?: string;
}

export function evaluateRoomAvailability(
  room: Room,
  allEvents: TimetableEvent[],
  params: AvailabilityFilterParams
): RoomAvailabilityResult {
  const roomEventsAllDays = allEvents.filter((e) => e.roomId === room.id);
  const dayEvents = roomEventsAllDays
    .filter((e) => e.day === params.day)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  // Rule 1: Inactive rooms are GREY
  if (!room.isActive) {
    return {
      room,
      status: 'INACTIVE',
      overlappingEvents: [],
      dayEvents,
      recommendationScore: 0,
      recommendationReasons: ['Room is currently deactivated'],
    };
  }

  // Rule 2: Missing timetable information is AMBER (never treat missing info as available)
  const hasAnyConfiguredSchedule = room.timetableConfigured || roomEventsAllDays.length > 0;
  if (!hasAnyConfiguredSchedule) {
    return {
      room,
      status: 'NOT_CONFIGURED',
      overlappingEvents: [],
      dayEvents,
      recommendationScore: 0,
      recommendationReasons: ['Timetable not configured for this room'],
    };
  }

  // Rule 3: Check overlapping events using exact rule
  const overlappingEvents = dayEvents.filter((evt) =>
    eventsOverlap(evt.startTime, evt.endTime, params.startTime, params.endTime)
  );

  const status: AvailabilityStatus = overlappingEvents.length > 0 ? 'OCCUPIED' : 'AVAILABLE';

  // Rule 4: Smart Recommendation Score (only for available rooms)
  let recommendationScore = 0;
  const recommendationReasons: string[] = [];

  if (status === 'AVAILABLE') {
    recommendationScore = 50;
    recommendationReasons.push('Confirmed free in configured timetable');

    if (params.roomType && params.roomType !== 'ALL' && room.roomType === params.roomType) {
      recommendationScore += 25;
      recommendationReasons.push('Exact room type match');
    } else if (room.roomType === 'CLASSROOM') {
      recommendationScore += 10;
    }

    if (params.minCapacity && params.minCapacity > 0) {
      if (room.capacity !== undefined) {
        if (room.capacity >= params.minCapacity) {
          recommendationScore += 15;
          recommendationReasons.push(`Fits ${params.minCapacity}+ seats (Capacity: ${room.capacity})`);
        } else {
          recommendationScore -= 30;
        }
      }
    } else if (room.capacity !== undefined) {
      recommendationScore += 5;
    }

    if (params.requiredEquipment && params.requiredEquipment.trim()) {
      const needle = params.requiredEquipment.trim().toLowerCase();
      if (room.equipment?.some((eq) => eq.toLowerCase().includes(needle))) {
        recommendationScore += 20;
        recommendationReasons.push(`Includes ${params.requiredEquipment.trim()}`);
      }
    }

    if (dayEvents.length === 0) {
      recommendationScore += 5;
      recommendationReasons.push('No classes scheduled this day');
    }
  }

  return {
    room,
    status,
    overlappingEvents,
    dayEvents,
    recommendationScore,
    recommendationReasons,
  };
}

export function searchRoomsAvailability(
  rooms: Room[],
  events: TimetableEvent[],
  params: AvailabilityFilterParams
): RoomAvailabilityResult[] {
  const filteredRooms = rooms.filter((room) => {
    if (params.buildingCode && params.buildingCode !== 'ALL' && room.buildingCode !== params.buildingCode) {
      return false;
    }
    if (params.floorNumber !== undefined && params.floorNumber !== 'ALL' && room.floorNumber !== params.floorNumber) {
      return false;
    }
    if (params.roomType && params.roomType !== 'ALL' && room.roomType !== params.roomType) {
      return false;
    }
    return true;
  });

  const results = filteredRooms.map((room) => evaluateRoomAvailability(room, events, params));

  const statusOrder: Record<AvailabilityStatus, number> = {
    AVAILABLE: 0,
    OCCUPIED: 1,
    NOT_CONFIGURED: 2,
    INACTIVE: 3,
  };

  return results.sort((a, b) => {
    if (statusOrder[a.status] !== statusOrder[b.status]) {
      return statusOrder[a.status] - statusOrder[b.status];
    }
    if (a.status === 'AVAILABLE' && b.recommendationScore !== a.recommendationScore) {
      return b.recommendationScore - a.recommendationScore;
    }
    return a.room.code.localeCompare(b.room.code);
  });
}

export interface EventValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateEventCandidate(
  candidate: Omit<TimetableEvent, 'id' | 'createdAt'>,
  existingEvents: TimetableEvent[],
  rooms: Room[],
  excludeEventId?: string
): EventValidationResult {
  const errors: string[] = [];

  if (!candidate.subjectName.trim()) {
    errors.push('Subject name is required.');
  }
  if (!candidate.sectionId) {
    errors.push('Section selection is required.');
  }
  if (!candidate.roomId) {
    errors.push('Assigned room is required.');
  }
  if (!isValidTimeRange(candidate.startTime, candidate.endTime)) {
    errors.push('Invalid time range: end time must be strictly after start time.');
  }

  const room = rooms.find((r) => r.id === candidate.roomId);
  if (!room) {
    errors.push('Selected room does not exist.');
  } else if (!room.isActive) {
    errors.push(`Cannot assign inactive room (${room.code}).`);
  }

  const others = existingEvents.filter((e) => e.id !== excludeEventId && e.day === candidate.day);

  // Room double-booking check
  const roomConflicts = others.filter(
    (e) =>
      e.roomId === candidate.roomId &&
      eventsOverlap(e.startTime, e.endTime, candidate.startTime, candidate.endTime)
  );
  if (roomConflicts.length > 0) {
    const first = roomConflicts[0];
    errors.push(
      `Room ${room?.code ?? ''} is already booked by ${first.sectionName} (${first.subjectName}, ${first.startTime}–${first.endTime}).`
    );
  }

  // Section overlap check
  const sectionConflicts = others.filter(
    (e) =>
      e.sectionId === candidate.sectionId &&
      eventsOverlap(e.startTime, e.endTime, candidate.startTime, candidate.endTime)
  );
  if (sectionConflicts.length > 0) {
    const first = sectionConflicts[0];
    const conflictRoom = rooms.find((r) => r.id === first.roomId);
    errors.push(
      `Section ${candidate.sectionName} already has ${first.subjectName} in ${conflictRoom?.code ?? 'another room'} (${first.startTime}–${first.endTime}).`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function detectAllConflicts(events: TimetableEvent[], rooms: Room[]): ConflictItem[] {
  const conflicts: ConflictItem[] = [];
  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  // 1. Invalid time ranges & inactive rooms
  for (const evt of events) {
    const room = roomMap.get(evt.roomId);
    if (!isValidTimeRange(evt.startTime, evt.endTime)) {
      conflicts.push({
        id: `c-time-${evt.id}`,
        type: 'INVALID_TIME',
        severity: 'HIGH',
        day: evt.day,
        startTime: evt.startTime,
        endTime: evt.endTime,
        roomId: evt.roomId,
        roomCode: room?.code,
        sectionId: evt.sectionId,
        sectionName: evt.sectionName,
        events: [evt],
        message: `Invalid time range (${evt.startTime}–${evt.endTime}) for ${evt.sectionName} · ${evt.subjectName}.`,
      });
    }
    if (room && !room.isActive) {
      conflicts.push({
        id: `c-inactive-${evt.id}`,
        type: 'INACTIVE_ROOM',
        severity: 'HIGH',
        day: evt.day,
        startTime: evt.startTime,
        endTime: evt.endTime,
        roomId: evt.roomId,
        roomCode: room.code,
        sectionId: evt.sectionId,
        sectionName: evt.sectionName,
        events: [evt],
        message: `${evt.sectionName} is scheduled in inactive room ${room.code} (${evt.day} ${evt.startTime}–${evt.endTime}).`,
      });
    }
  }

  // 2. Pairwise room double-bookings & section overlaps per day
  for (let i = 0; i < events.length; i++) {
    for (let j = i + 1; j < events.length; j++) {
      const a = events[i];
      const b = events[j];
      if (a.day !== b.day) continue;
      if (!eventsOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) continue;

      if (a.roomId === b.roomId) {
        const room = roomMap.get(a.roomId);
        conflicts.push({
          id: `c-room-${a.id}-${b.id}`,
          type: 'ROOM_DOUBLE_BOOKING',
          severity: 'HIGH',
          day: a.day,
          startTime: timeToMinutes(a.startTime) > timeToMinutes(b.startTime) ? a.startTime : b.startTime,
          endTime: timeToMinutes(a.endTime) < timeToMinutes(b.endTime) ? a.endTime : b.endTime,
          roomId: a.roomId,
          roomCode: room?.code ?? a.roomId,
          events: [a, b],
          message: `Room ${room?.code ?? a.roomId} double-booked on ${a.day}: ${a.sectionName} (${a.subjectName}) overlaps ${b.sectionName} (${b.subjectName}).`,
        });
      }

      if (a.sectionId === b.sectionId) {
        const roomA = roomMap.get(a.roomId)?.code ?? a.roomId;
        const roomB = roomMap.get(b.roomId)?.code ?? b.roomId;
        conflicts.push({
          id: `c-sec-${a.id}-${b.id}`,
          type: 'SECTION_OVERLAP',
          severity: 'MEDIUM',
          day: a.day,
          startTime: timeToMinutes(a.startTime) > timeToMinutes(b.startTime) ? a.startTime : b.startTime,
          endTime: timeToMinutes(a.endTime) < timeToMinutes(b.endTime) ? a.endTime : b.endTime,
          sectionId: a.sectionId,
          sectionName: a.sectionName,
          events: [a, b],
          message: `Section ${a.sectionName} has overlapping classes on ${a.day}: ${a.subjectName} (${roomA}) and ${b.subjectName} (${roomB}).`,
        });
      }
    }
  }

  return conflicts;
}

export interface RoomUtilizationRow {
  room: Room;
  weeklyEventsCount: number;
  weeklyMinutes: number;
  utilizationPercent: number;
  dailyBreakdown: Record<DayOfWeek, number>;
}

const WEEKLY_INSTRUCTIONAL_MINUTES =
  COLLEGE_PERIODS.filter((p) => !p.isBreak).reduce(
    (sum, p) => sum + (timeToMinutes(p.endTime) - timeToMinutes(p.startTime)),
    0
  ) * WORKING_DAYS.length; // 220 * 5 = 1100 minutes/week

export function calculateRoomUtilization(
  rooms: Room[],
  events: TimetableEvent[]
): RoomUtilizationRow[] {
  return rooms.map((room) => {
    const roomEvents = events.filter((e) => e.roomId === room.id);
    const dailyBreakdown: Record<DayOfWeek, number> = {
      MONDAY: 0,
      TUESDAY: 0,
      WEDNESDAY: 0,
      THURSDAY: 0,
      FRIDAY: 0,
    };
    let weeklyMinutes = 0;

    for (const evt of roomEvents) {
      const mins = Math.max(0, timeToMinutes(evt.endTime) - timeToMinutes(evt.startTime));
      weeklyMinutes += mins;
      dailyBreakdown[evt.day] += mins;
    }

    const utilizationPercent = Math.min(
      100,
      Math.round((weeklyMinutes / WEEKLY_INSTRUCTIONAL_MINUTES) * 100)
    );

    return {
      room,
      weeklyEventsCount: roomEvents.length,
      weeklyMinutes,
      utilizationPercent,
      dailyBreakdown,
    };
  });
}

export interface CompletenessSummary {
  configuredRoomsCount: number;
  unconfiguredRoomsCount: number;
  inactiveRoomsCount: number;
  sectionCoverage: {
    section: Section;
    eventsCount: number;
    daysCovered: number;
    isConfigured: boolean;
  }[];
}

export function calculateCompletenessStats(
  rooms: Room[],
  sections: Section[],
  events: TimetableEvent[]
): CompletenessSummary {
  let configuredRoomsCount = 0;
  let unconfiguredRoomsCount = 0;
  let inactiveRoomsCount = 0;

  for (const room of rooms) {
    if (!room.isActive) {
      inactiveRoomsCount++;
    } else if (room.timetableConfigured || events.some((e) => e.roomId === room.id)) {
      configuredRoomsCount++;
    } else {
      unconfiguredRoomsCount++;
    }
  }

  const sectionCoverage = sections.map((section) => {
    const secEvents = events.filter((e) => e.sectionId === section.id);
    const daysSet = new Set(secEvents.map((e) => e.day));
    return {
      section,
      eventsCount: secEvents.length,
      daysCovered: daysSet.size,
      isConfigured: secEvents.length > 0,
    };
  });

  return {
    configuredRoomsCount,
    unconfiguredRoomsCount,
    inactiveRoomsCount,
    sectionCoverage,
  };
}
