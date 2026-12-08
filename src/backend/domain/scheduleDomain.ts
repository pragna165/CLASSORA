import { COLLEGE_PERIODS, WORKING_DAYS } from '../../data/seedData';
import { eventsOverlap, timeToMinutes } from '../../services/availabilityEngine';
import { buildDayTimeline, getSectionTimetable } from '../../services/studentSchedule';
import { DayOfWeek, Room, TimetableEvent } from '../../types';
import { UserProfile } from '../types/contracts';

const DAY_ORDER = new Map<DayOfWeek, number>(WORKING_DAYS.map((d, idx) => [d.id, idx]));

export function sortTimetableEventsChronologically(events: TimetableEvent[]): TimetableEvent[] {
  return [...events].sort((a, b) => {
    const dayDiff = (DAY_ORDER.get(a.day) ?? 99) - (DAY_ORDER.get(b.day) ?? 99);
    if (dayDiff !== 0) return dayDiff;
    return timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
  });
}

export function getFacultyAssignedEvents(
  allEvents: TimetableEvent[],
  faculty: Pick<UserProfile, 'id' | 'name'>
): TimetableEvent[] {
  const normalizedName = faculty.name.trim().toLowerCase();
  const filtered = allEvents.filter((evt) => {
    if (evt.facultyId && evt.facultyId === faculty.id) return true;
    if (evt.facultyName && evt.facultyName.trim().toLowerCase() === normalizedName) return true;
    return false;
  });
  return sortTimetableEventsChronologically(filtered);
}

export function getSpannedPeriodIds(event: Pick<TimetableEvent, 'startTime' | 'endTime'>): string[] {
  return COLLEGE_PERIODS.filter(
    (p) => !p.isBreak && eventsOverlap(event.startTime, event.endTime, p.startTime, p.endTime)
  ).map((p) => p.id);
}

export function isMultiPeriodSession(event: Pick<TimetableEvent, 'startTime' | 'endTime'>): boolean {
  return getSpannedPeriodIds(event).length > 1;
}

export function isLaboratoryRoom(room?: Pick<Room, 'roomType'> | null): boolean {
  return room?.roomType === 'LAB';
}

export { buildDayTimeline, getSectionTimetable };
