import { COLLEGE_PERIODS } from '../data/seedData';
import { DayOfWeek, RoomType } from '../types';
import { getNextDateForDay } from './availabilityEngine';

export interface ParsedNaturalQuery {
  buildingCode: string; // 'ALL' | 'SVB' | 'SMVB'
  floorNumber: number | 'ALL';
  roomType: RoomType | 'ALL';
  day: DayOfWeek;
  date: string;
  startTime: string;
  endTime: string;
  interpretedSummary: string;
}

function to24h(hStr: string, mStr: string, meridiem?: string): string {
  let h = Number(hStr);
  const m = Number(mStr);
  if (meridiem) {
    const mer = meridiem.toLowerCase();
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
  } else if (h >= 1 && h <= 6) {
    h += 12;
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseNaturalLanguageSearch(query: string): ParsedNaturalQuery {
  const q = query.trim();
  const lower = q.toLowerCase();

  // Building detection
  let buildingCode = 'ALL';
  if (/\bsmvb\b/i.test(q)) buildingCode = 'SMVB';
  else if (/\bsvb\b/i.test(q)) buildingCode = 'SVB';

  // Floor detection
  let floorNumber: number | 'ALL' = 'ALL';
  if (/ground\s*floor|\bg\b/i.test(lower)) floorNumber = 0;
  else if (/first\s*floor|1st\s*floor/i.test(lower)) floorNumber = 1;
  else if (/second\s*floor|2nd\s*floor/i.test(lower)) floorNumber = 2;
  else if (/third\s*floor|3rd\s*floor/i.test(lower)) floorNumber = 3;

  // Room type detection
  let roomType: RoomType | 'ALL' = 'ALL';
  if (/\blab\b|\blaboratory\b/i.test(lower)) roomType = 'LAB';
  else if (/\bseminar\b|\bhall\b/i.test(lower)) roomType = 'SEMINAR_HALL';
  else if (/\bclassroom\b|\bclass\b|\bc\.r\.\b/i.test(lower)) roomType = 'CLASSROOM';
  else if (/\blibrary\b/i.test(lower)) roomType = 'LIBRARY';
  else if (/\bengineering\b/i.test(lower)) roomType = 'ENGINEERING_ROOM';

  // Day detection
  let day: DayOfWeek = 'MONDAY';
  if (/\btuesday\b|\btue\b/i.test(lower)) day = 'TUESDAY';
  else if (/\bwednesday\b|\bwed\b/i.test(lower)) day = 'WEDNESDAY';
  else if (/\bthursday\b|\bthu\b/i.test(lower)) day = 'THURSDAY';
  else if (/\bfriday\b|\bfri\b/i.test(lower)) day = 'FRIDAY';
  else if (/\bmonday\b|\bmon\b/i.test(lower)) day = 'MONDAY';

  // Time detection
  let startTime = '10:40';
  let endTime = '11:35';

  const rangeMatch = q.match(/(\d{1,2}):(\d{2})\s*(am|pm)?\s*(?:to|-|–|until)\s*(\d{1,2}):(\d{2})\s*(am|pm)?/i);
  if (rangeMatch) {
    startTime = to24h(rangeMatch[1], rangeMatch[2], rangeMatch[3]);
    endTime = to24h(rangeMatch[4], rangeMatch[5], rangeMatch[6]);
  } else {
    const pMatch = q.match(/\bp([1-4])\b|\bperiod\s*([1-4])\b/i);
    if (pMatch) {
      const idx = pMatch[1] || pMatch[2];
      const period = COLLEGE_PERIODS.find((p) => p.id === `P${idx}`);
      if (period) {
        startTime = period.startTime;
        endTime = period.endTime;
      }
    }
  }

  const date = getNextDateForDay(day);
  const parts = [
    roomType === 'ALL' ? 'All room types' : roomType.replace('_', ' ').toLowerCase(),
    buildingCode === 'ALL' ? 'both blocks' : buildingCode,
    floorNumber === 'ALL' ? 'all floors' : floorNumber === 0 ? 'Ground Floor' : `Floor ${floorNumber}`,
    `${day.charAt(0)}${day.slice(1).toLowerCase()}`,
    `${startTime}–${endTime}`,
  ];

  return {
    buildingCode,
    floorNumber,
    roomType,
    day,
    date,
    startTime,
    endTime,
    interpretedSummary: parts.join(' · '),
  };
}
