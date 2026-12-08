import { eventsOverlap, isValidTimeRange, timeToMinutes } from '../../services/availabilityEngine';
import { ConflictItem, ConflictType, Room, TimetableEvent } from '../../types';
import { CandidateValidationResponse } from '../types/contracts';
import { isStrictTimeFormat } from '../validation/validators';

function normalizeText(value?: string | null): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function getOverlapWindow(a: TimetableEvent, b: TimetableEvent): { startTime: string; endTime: string } {
  const startTime = timeToMinutes(a.startTime) > timeToMinutes(b.startTime) ? a.startTime : b.startTime;
  const endTime = timeToMinutes(a.endTime) < timeToMinutes(b.endTime) ? a.endTime : b.endTime;
  return { startTime, endTime };
}

function sameFaculty(a: TimetableEvent, b: TimetableEvent): { match: boolean; label: string } {
  const idA = a.facultyId?.trim();
  const idB = b.facultyId?.trim();
  if (idA && idB) {
    return { match: idA === idB, label: a.facultyName?.trim() || idA };
  }
  const nameA = normalizeText(a.facultyName);
  const nameB = normalizeText(b.facultyName);
  if (nameA && nameB && nameA === nameB) {
    return { match: true, label: a.facultyName!.trim() };
  }
  return { match: false, label: '' };
}

function isDuplicateEventPair(a: TimetableEvent, b: TimetableEvent): boolean {
  if (a.day !== b.day) return false;
  if (a.startTime !== b.startTime || a.endTime !== b.endTime) return false;
  if (a.sectionId !== b.sectionId || a.roomId !== b.roomId) return false;
  if (normalizeText(a.subjectName) !== normalizeText(b.subjectName)) return false;
  if (normalizeText(a.batch) !== normalizeText(b.batch)) return false;
  return true;
}

/**
 * Pure conflict auditor implementing all 6 CLASSORA backend conflict categories:
 * - ROOM_DOUBLE_BOOKING
 * - SECTION_OVERLAP
 * - FACULTY_OVERLAP
 * - INACTIVE_ROOM
 * - INVALID_TIME
 * - DUPLICATE_EVENT
 *
 * Runs completely independent of Supabase DB.
 */
export function detectBackendConflicts(events: TimetableEvent[], rooms: Room[]): ConflictItem[] {
  const conflicts: ConflictItem[] = [];
  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  // 1. Unary checks: INVALID_TIME and INACTIVE_ROOM
  for (const evt of events) {
    const room = roomMap.get(evt.roomId);
    const validTime =
      isStrictTimeFormat(evt.startTime) &&
      isStrictTimeFormat(evt.endTime) &&
      isValidTimeRange(evt.startTime, evt.endTime);

    if (!validTime) {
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

  // 2. Pairwise checks per day using exact overlap rule
  for (let i = 0; i < events.length; i++) {
    for (let j = i + 1; j < events.length; j++) {
      const a = events[i];
      const b = events[j];
      if (a.day !== b.day) continue;

      // Exact duplicate check first
      if (isDuplicateEventPair(a, b)) {
        const room = roomMap.get(a.roomId);
        conflicts.push({
          id: `c-dup-${a.id}-${b.id}`,
          type: 'DUPLICATE_EVENT',
          severity: 'HIGH',
          day: a.day,
          startTime: a.startTime,
          endTime: a.endTime,
          roomId: a.roomId,
          roomCode: room?.code ?? a.roomId,
          sectionId: a.sectionId,
          sectionName: a.sectionName,
          events: [a, b],
          message: `Duplicate timetable event detected for ${a.sectionName} · ${a.subjectName} in ${room?.code ?? a.roomId} (${a.day} ${a.startTime}–${a.endTime}).`,
        });
        continue;
      }

      if (!eventsOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) continue;
      const window = getOverlapWindow(a, b);

      if (a.roomId === b.roomId) {
        const room = roomMap.get(a.roomId);
        conflicts.push({
          id: `c-room-${a.id}-${b.id}`,
          type: 'ROOM_DOUBLE_BOOKING',
          severity: 'HIGH',
          day: a.day,
          startTime: window.startTime,
          endTime: window.endTime,
          roomId: a.roomId,
          roomCode: room?.code ?? a.roomId,
          events: [a, b],
          message: `Room ${room?.code ?? a.roomId} double-booked on ${a.day} (${window.startTime}–${window.endTime}): ${a.sectionName} (${a.subjectName}) overlaps ${b.sectionName} (${b.subjectName}).`,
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
          startTime: window.startTime,
          endTime: window.endTime,
          sectionId: a.sectionId,
          sectionName: a.sectionName,
          events: [a, b],
          message: `Section ${a.sectionName} has overlapping classes on ${a.day} (${window.startTime}–${window.endTime}): ${a.subjectName} (${roomA}) and ${b.subjectName} (${roomB}).`,
        });
      }

      const facultyCheck = sameFaculty(a, b);
      if (facultyCheck.match) {
        const roomA = roomMap.get(a.roomId)?.code ?? a.roomId;
        const roomB = roomMap.get(b.roomId)?.code ?? b.roomId;
        conflicts.push({
          id: `c-fac-${a.id}-${b.id}`,
          type: 'FACULTY_OVERLAP',
          severity: 'HIGH',
          day: a.day,
          startTime: window.startTime,
          endTime: window.endTime,
          events: [a, b],
          message: `Faculty ${facultyCheck.label} has overlapping assignments on ${a.day} (${window.startTime}–${window.endTime}): ${a.sectionName} in ${roomA} and ${b.sectionName} in ${roomB}.`,
        });
      }
    }
  }

  return conflicts;
}

/**
 * Validates a candidate timetable event against existing events and room state,
 * blocking all 6 conflict types before persistence.
 */
export function validateCandidateWithConflicts(
  candidateInput: Omit<TimetableEvent, 'id' | 'createdAt'>,
  existingEvents: TimetableEvent[],
  rooms: Room[],
  excludeEventId?: string
): CandidateValidationResponse {
  const candidate: TimetableEvent = {
    ...candidateInput,
    id: excludeEventId ?? '__candidate__',
    createdAt: '',
  };

  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const room = roomMap.get(candidate.roomId);
  const conflicts: ConflictItem[] = [];

  if (
    !isStrictTimeFormat(candidate.startTime) ||
    !isStrictTimeFormat(candidate.endTime) ||
    !isValidTimeRange(candidate.startTime, candidate.endTime)
  ) {
    conflicts.push({
      id: 'cand-invalid-time',
      type: 'INVALID_TIME',
      severity: 'HIGH',
      day: candidate.day,
      startTime: candidate.startTime,
      endTime: candidate.endTime,
      roomId: candidate.roomId,
      roomCode: room?.code,
      sectionId: candidate.sectionId,
      sectionName: candidate.sectionName,
      events: [candidate],
      message: `Invalid time range (${candidate.startTime}–${candidate.endTime}): end time must be strictly after start time.`,
    });
  }

  if (room && !room.isActive) {
    conflicts.push({
      id: 'cand-inactive-room',
      type: 'INACTIVE_ROOM',
      severity: 'HIGH',
      day: candidate.day,
      startTime: candidate.startTime,
      endTime: candidate.endTime,
      roomId: candidate.roomId,
      roomCode: room.code,
      sectionId: candidate.sectionId,
      sectionName: candidate.sectionName,
      events: [candidate],
      message: `Cannot assign inactive room ${room.code}.`,
    });
  }

  const sameDayOthers = existingEvents.filter(
    (e) => e.id !== excludeEventId && e.day === candidate.day
  );

  for (const existing of sameDayOthers) {
    if (isDuplicateEventPair(candidate, existing)) {
      conflicts.push({
        id: `cand-dup-${existing.id}`,
        type: 'DUPLICATE_EVENT',
        severity: 'HIGH',
        day: candidate.day,
        startTime: candidate.startTime,
        endTime: candidate.endTime,
        roomId: candidate.roomId,
        roomCode: room?.code,
        sectionId: candidate.sectionId,
        sectionName: candidate.sectionName,
        events: [candidate, existing],
        message: `Duplicate event: ${candidate.sectionName} already has ${candidate.subjectName} in ${room?.code ?? candidate.roomId} on ${candidate.day} (${candidate.startTime}–${candidate.endTime}).`,
      });
      continue;
    }

    if (!eventsOverlap(existing.startTime, existing.endTime, candidate.startTime, candidate.endTime)) {
      continue;
    }

    const window = getOverlapWindow(candidate, existing);

    if (existing.roomId === candidate.roomId) {
      conflicts.push({
        id: `cand-room-${existing.id}`,
        type: 'ROOM_DOUBLE_BOOKING',
        severity: 'HIGH',
        day: candidate.day,
        startTime: window.startTime,
        endTime: window.endTime,
        roomId: candidate.roomId,
        roomCode: room?.code,
        events: [candidate, existing],
        message: `Room ${room?.code ?? candidate.roomId} is already booked by ${existing.sectionName} (${existing.subjectName}, ${existing.startTime}–${existing.endTime}).`,
      });
    }

    if (existing.sectionId === candidate.sectionId) {
      const otherRoomCode = roomMap.get(existing.roomId)?.code ?? existing.roomId;
      conflicts.push({
        id: `cand-sec-${existing.id}`,
        type: 'SECTION_OVERLAP',
        severity: 'MEDIUM',
        day: candidate.day,
        startTime: window.startTime,
        endTime: window.endTime,
        sectionId: candidate.sectionId,
        sectionName: candidate.sectionName,
        events: [candidate, existing],
        message: `Section ${candidate.sectionName} already has ${existing.subjectName} in ${otherRoomCode} (${existing.startTime}–${existing.endTime}).`,
      });
    }

    const facultyCheck = sameFaculty(candidate, existing);
    if (facultyCheck.match) {
      const otherRoomCode = roomMap.get(existing.roomId)?.code ?? existing.roomId;
      conflicts.push({
        id: `cand-fac-${existing.id}`,
        type: 'FACULTY_OVERLAP',
        severity: 'HIGH',
        day: candidate.day,
        startTime: window.startTime,
        endTime: window.endTime,
        events: [candidate, existing],
        message: `Faculty ${facultyCheck.label} is already teaching ${existing.sectionName} in ${otherRoomCode} (${existing.startTime}–${existing.endTime}).`,
      });
    }
  }

  return {
    valid: conflicts.length === 0,
    conflicts,
    messages: conflicts.map((c) => c.message),
  };
}

export function summarizeConflictCounts(conflicts: ConflictItem[]): Record<ConflictType, number> {
  const byType: Record<ConflictType, number> = {
    ROOM_DOUBLE_BOOKING: 0,
    SECTION_OVERLAP: 0,
    FACULTY_OVERLAP: 0,
    INACTIVE_ROOM: 0,
    INVALID_TIME: 0,
    DUPLICATE_EVENT: 0,
  };
  for (const c of conflicts) {
    byType[c.type] += 1;
  }
  return byType;
}
