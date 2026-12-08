import { COLLEGE_PERIODS, WORKING_DAYS } from '../data/seedData';
import { DayOfWeek, TimetableEvent } from '../types';
import { eventsOverlap, timeToMinutes } from './availabilityEngine';

export function getTodayWeekday(): DayOfWeek | 'WEEKEND' {
  const idx = new Date().getDay();
  const map: Record<number, DayOfWeek> = {
    1: 'MONDAY',
    2: 'TUESDAY',
    3: 'WEDNESDAY',
    4: 'THURSDAY',
    5: 'FRIDAY',
  };
  return map[idx] ?? 'WEEKEND';
}

export function getCurrentMinutesOfDay(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export function formatDisplayDate(date = new Date()): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function getDayLabel(day: DayOfWeek): string {
  return WORKING_DAYS.find((d) => d.id === day)?.label ?? day;
}

export function getActiveSearchWindow(): {
  day: DayOfWeek;
  startTime: string;
  endTime: string;
  label: string;
  isLiveWindow: boolean;
} {
  const today = getTodayWeekday();
  const nowMins = getCurrentMinutesOfDay();

  if (today !== 'WEEKEND') {
    const activeOrNextPeriod = COLLEGE_PERIODS.filter((p) => !p.isBreak).find(
      (p) => timeToMinutes(p.endTime) > nowMins
    );
    if (activeOrNextPeriod) {
      const isOngoing =
        timeToMinutes(activeOrNextPeriod.startTime) <= nowMins &&
        timeToMinutes(activeOrNextPeriod.endTime) > nowMins;
      return {
        day: today,
        startTime: activeOrNextPeriod.startTime,
        endTime: activeOrNextPeriod.endTime,
        label: isOngoing
          ? `Live · ${activeOrNextPeriod.id} (${activeOrNextPeriod.startTime}–${activeOrNextPeriod.endTime})`
          : `Next · ${activeOrNextPeriod.id} (${activeOrNextPeriod.startTime}–${activeOrNextPeriod.endTime})`,
        isLiveWindow: isOngoing,
      };
    }
  }

  return {
    day: 'MONDAY',
    startTime: '08:30',
    endTime: '09:25',
    label: 'Next Slot · Monday P1 (08:30–09:25)',
    isLiveWindow: false,
  };
}

export function getSectionTimetable(
  allEvents: TimetableEvent[],
  sectionId?: string
): TimetableEvent[] {
  if (!sectionId) return [];
  return allEvents
    .filter((e) => e.sectionId === sectionId)
    .sort((a, b) => {
      const da = WORKING_DAYS.findIndex((d) => d.id === a.day);
      const db = WORKING_DAYS.findIndex((d) => d.id === b.day);
      if (da !== db) return da - db;
      return timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
    });
}

export interface NextClassInfo {
  event: TimetableEvent;
  isToday: boolean;
  isOngoing: boolean;
}

export function findNextUpcomingClass(
  sectionEvents: TimetableEvent[]
): NextClassInfo | null {
  if (sectionEvents.length === 0) return null;

  const today = getTodayWeekday();
  const nowMins = getCurrentMinutesOfDay();

  if (today !== 'WEEKEND') {
    const todayRemaining = sectionEvents
      .filter((e) => e.day === today && timeToMinutes(e.endTime) > nowMins)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

    if (todayRemaining.length > 0) {
      const nextEvt = todayRemaining[0];
      const isOngoing =
        timeToMinutes(nextEvt.startTime) <= nowMins &&
        timeToMinutes(nextEvt.endTime) > nowMins;
      return { event: nextEvt, isToday: true, isOngoing };
    }
  }

  // Otherwise look ahead across working days starting after today
  const todayOrder =
    today === 'WEEKEND' ? -1 : WORKING_DAYS.findIndex((d) => d.id === today);

  for (let offset = 1; offset <= 5; offset++) {
    const dayIdx = (todayOrder + offset) % 5;
    const targetDay = WORKING_DAYS[dayIdx].id;
    const dayEvts = sectionEvents
      .filter((e) => e.day === targetDay)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
    if (dayEvts.length > 0) {
      return { event: dayEvts[0], isToday: false, isOngoing: false };
    }
  }

  return null;
}

export function countRemainingWeeklyClasses(sectionEvents: TimetableEvent[]): number {
  if (sectionEvents.length === 0) return 0;
  const today = getTodayWeekday();
  if (today === 'WEEKEND') return sectionEvents.length;

  const nowMins = getCurrentMinutesOfDay();
  const todayIdx = WORKING_DAYS.findIndex((d) => d.id === today);

  return sectionEvents.filter((evt) => {
    const evtDayIdx = WORKING_DAYS.findIndex((d) => d.id === evt.day);
    if (evtDayIdx > todayIdx) return true;
    if (evtDayIdx === todayIdx) return timeToMinutes(evt.endTime) > nowMins;
    return false;
  }).length;
}

export interface TimelineSlot {
  id: string;
  periodLabel: string;
  startTime: string;
  endTime: string;
  kind: 'CLASS' | 'FREE' | 'BREAK';
  event?: TimetableEvent;
}

export function buildDayTimeline(dayEvents: TimetableEvent[]): TimelineSlot[] {
  const sortedEvents = [...dayEvents].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
  );
  const renderedEventIds = new Set<string>();
  const slots: TimelineSlot[] = [];

  for (const period of COLLEGE_PERIODS) {
    if (period.isBreak) {
      slots.push({
        id: `slot-${period.id}`,
        periodLabel: 'BREAK',
        startTime: period.startTime,
        endTime: period.endTime,
        kind: 'BREAK',
      });
      continue;
    }

    const overlapping = sortedEvents.find((evt) =>
      eventsOverlap(evt.startTime, evt.endTime, period.startTime, period.endTime)
    );

    if (overlapping) {
      if (!renderedEventIds.has(overlapping.id)) {
        renderedEventIds.add(overlapping.id);
        // Determine spanning label if lab covers multiple periods
        const coveredPeriods = COLLEGE_PERIODS.filter(
          (p) =>
            !p.isBreak &&
            eventsOverlap(overlapping.startTime, overlapping.endTime, p.startTime, p.endTime)
        ).map((p) => p.id);

        slots.push({
          id: `slot-${overlapping.id}`,
          periodLabel: coveredPeriods.join('–') || period.id,
          startTime: overlapping.startTime,
          endTime: overlapping.endTime,
          kind: 'CLASS',
          event: overlapping,
        });
      }
    } else {
      slots.push({
        id: `free-${period.id}`,
        periodLabel: period.id,
        startTime: period.startTime,
        endTime: period.endTime,
        kind: 'FREE',
      });
    }
  }

  // Include any custom-time classes outside standard P1-P4 hours
  for (const evt of sortedEvents) {
    if (!renderedEventIds.has(evt.id)) {
      slots.push({
        id: `extra-${evt.id}`,
        periodLabel: 'EXTRA',
        startTime: evt.startTime,
        endTime: evt.endTime,
        kind: 'CLASS',
        event: evt,
      });
    }
  }

  return slots.sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
}
