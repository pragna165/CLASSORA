import JSZip from 'jszip';
import { COLLEGE_PERIODS } from '../data/seedData';
import { DayOfWeek, EventType, Room, Section, TimetableEvent } from '../types';
import { isValidTimeRange, validateEventCandidate } from './availabilityEngine';

export interface ParsedImportRow {
  id: string;
  sectionName: string;
  sectionId: string;
  day: DayOfWeek;
  startTime: string;
  endTime: string;
  subjectName: string;
  roomCode: string;
  roomId: string;
  eventType: EventType;
  facultyName?: string;
  rawSnippet?: string;
  warnings: string[];
  selected: boolean;
}

const DAY_PATTERNS: { regex: RegExp; day: DayOfWeek }[] = [
  { regex: /\b(mon|monday)\b/i, day: 'MONDAY' },
  { regex: /\b(tue|tues|tuesday)\b/i, day: 'TUESDAY' },
  { regex: /\b(wed|wednesday)\b/i, day: 'WEDNESDAY' },
  { regex: /\b(thu|thur|thurs|thursday)\b/i, day: 'THURSDAY' },
  { regex: /\b(fri|friday)\b/i, day: 'FRIDAY' },
];

function detectDay(text: string): DayOfWeek | null {
  for (const p of DAY_PATTERNS) {
    if (p.regex.test(text)) return p.day;
  }
  return null;
}

function normalizeTime24(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase().replace(/\./g, ':');
  const match = cleaned.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
  if (!match) return null;
  let h = Number(match[1]);
  const m = Number(match[2]);
  const meridiem = match[3]?.toLowerCase();
  if (meridiem === 'pm' && h < 12) h += 12;
  if (meridiem === 'am' && h === 12) h = 0;
  // College heuristic: hours 1..6 without AM/PM are PM (12:30 - 5:00 PM)
  if (!meridiem && h >= 1 && h <= 6) h += 12;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function detectTimeSlot(text: string): { startTime: string; endTime: string } | null {
  // Check explicit range like 8:30-9:25 or 10:40 to 11:35
  const rangeMatch = text.match(/(\d{1,2}[:.]\d{2}\s*(?:am|pm)?)\s*(?:-|–|—|to)\s*(\d{1,2}[:.]\d{2}\s*(?:am|pm)?)/i);
  if (rangeMatch) {
    const start = normalizeTime24(rangeMatch[1]);
    const end = normalizeTime24(rangeMatch[2]);
    if (start && end) return { startTime: start, endTime: end };
  }
  // Check period codes P1..P4
  const pMatch = text.match(/\bP([1-4])\b/i);
  if (pMatch) {
    const period = COLLEGE_PERIODS.find((p) => p.id === `P${pMatch[1]}`);
    if (period) return { startTime: period.startTime, endTime: period.endTime };
  }
  return null;
}

function matchRoom(text: string, rooms: Room[]): Room | undefined {
  const normalized = text.toUpperCase().replace(/\s+/g, ' ');
  // Exact code match first (e.g. "SMVB G2", "SVB 008")
  for (const room of rooms) {
    if (normalized.includes(room.code.toUpperCase())) return room;
  }
  // Match without space ("SMVBG2", "SVB008")
  const compact = normalized.replace(/\s+/g, '');
  for (const room of rooms) {
    if (compact.includes(room.code.toUpperCase().replace(/\s+/g, ''))) return room;
  }
  // Match by specific lab name ("DBMS Lab", "OOPP Lab", "DS Lab", "WD/PB Lab")
  for (const room of rooms) {
    if (room.name.length > 4 && room.roomType !== 'CLASSROOM') {
      if (normalized.includes(room.name.toUpperCase())) return room;
    }
  }
  return undefined;
}

function matchSection(text: string, sections: Section[], filenameHint = ''): Section | undefined {
  const combined = `${text} ${filenameHint}`
    .toUpperCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
  for (const sec of sections) {
    if (combined.includes(sec.name.toUpperCase())) return sec;
    // Match short PUC names like PCMC, PCMB
    if (sec.name.startsWith('PUC ')) {
      const short = sec.name.replace('PUC ', '');
      if (combined.includes(short)) return sec;
    }
  }
  return undefined;
}

function extractXmlCellText(cellEl: Element): string {
  const texts = Array.from(cellEl.getElementsByTagNameNS('*', 't')).map((t) => t.textContent ?? '');
  return texts.join(' ').replace(/\s+/g, ' ').trim();
}

export async function parseDocxTimetable(
  file: File,
  rooms: Room[],
  sections: Section[],
  existingEvents: TimetableEvent[]
): Promise<ParsedImportRow[]> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) {
    throw new Error('Invalid .docx file: word/document.xml not found.');
  }

  const xmlText = await docXmlFile.async('text');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const tables = Array.from(xmlDoc.getElementsByTagNameNS('*', 'tbl'));

  const parsedRows: ParsedImportRow[] = [];
  const fileSectionHint = matchSection(file.name, sections, file.name);
  let rowCounter = 1;

  for (const table of tables) {
    const trs = Array.from(table.getElementsByTagNameNS('*', 'tr'));
    if (trs.length < 2) continue;

    // Extract matrix of strings
    const matrix: string[][] = trs.map((tr) =>
      Array.from(tr.getElementsByTagNameNS('*', 'tc')).map((tc) => extractXmlCellText(tc))
    );

    // Check if header row contains period time slots
    const headerRow = matrix[0] || [];
    const colTimeSlots: ({ startTime: string; endTime: string } | null)[] = headerRow.map((cell) =>
      detectTimeSlot(cell)
    );
    const hasHeaderTimes = colTimeSlots.some((slot) => slot !== null);

    // Also inspect paragraph context or first row for section hint
    const tableFlatText = matrix.flat().join(' ');
    const tableSection = matchSection(tableFlatText, sections, file.name) || fileSectionHint;

    for (let rIdx = 1; rIdx < matrix.length; rIdx++) {
      const row = matrix[rIdx];
      const rowJoined = row.join(' ');
      const rowDay = detectDay(row[0] || '') || detectDay(rowJoined);

      if (hasHeaderTimes && rowDay) {
        // Matrix timetable: Row = Day, Columns = Periods
        for (let cIdx = 1; cIdx < row.length; cIdx++) {
          const cellText = (row[cIdx] || '').trim();
          const slot = colTimeSlots[cIdx];
          if (!cellText || !slot) continue;
          if (/^(break|lunch|recess|free|-|na)$/i.test(cellText)) continue;

          const matchedRoom = matchRoom(cellText, rooms) || (tableSection?.defaultRoomId ? rooms.find((r) => r.id === tableSection.defaultRoomId) : undefined);
          const matchedSection = matchSection(cellText, sections) || tableSection;
          const isLab = /\blab\b|practical|dbms|oopp|wd\/pb|ds lab/i.test(cellText);

          const warnings: string[] = [];
          if (!matchedSection) warnings.push('Section not detected');
          if (!matchedRoom) warnings.push('Room not detected');

          const rowObj: ParsedImportRow = {
            id: `imp-${Date.now()}-${rowCounter++}`,
            sectionName: matchedSection?.name ?? '',
            sectionId: matchedSection?.id ?? '',
            day: rowDay,
            startTime: slot.startTime,
            endTime: slot.endTime,
            subjectName: cellText.replace(/\b(SVB|SMVB)\s*[A-Z0-9]+\b/gi, '').trim() || cellText,
            roomCode: matchedRoom?.code ?? '',
            roomId: matchedRoom?.id ?? '',
            eventType: isLab ? 'LAB' : /seminar/i.test(cellText) ? 'SEMINAR' : 'LECTURE',
            rawSnippet: cellText,
            warnings,
            selected: warnings.length === 0,
          };

          if (rowObj.roomId && rowObj.sectionId) {
            const validation = validateEventCandidate(
              {
                sectionId: rowObj.sectionId,
                sectionName: rowObj.sectionName,
                subjectName: rowObj.subjectName,
                day: rowObj.day,
                startTime: rowObj.startTime,
                endTime: rowObj.endTime,
                roomId: rowObj.roomId,
                eventType: rowObj.eventType,
              },
              existingEvents,
              rooms
            );
            if (!validation.valid) {
              rowObj.warnings.push(...validation.errors);
              rowObj.selected = false;
            }
          }

          parsedRows.push(rowObj);
        }
      } else {
        // Row-oriented schedule table: Day | Time | Subject | Room | Section
        const rowSlot = detectTimeSlot(rowJoined);
        if (!rowDay || !rowSlot) continue;

        const matchedRoom = matchRoom(rowJoined, rooms);
        const matchedSection = matchSection(rowJoined, sections) || tableSection;
        const isLab = /\blab\b|practical/i.test(rowJoined);

        // Guess subject from non-day/non-time/non-room cell
        const subjectGuess =
          row.find(
            (c) =>
              c.length > 2 &&
              !detectDay(c) &&
              !detectTimeSlot(c) &&
              !(matchedRoom && c.toUpperCase().includes(matchedRoom.code))
          ) || 'Academic Session';

        const warnings: string[] = [];
        if (!matchedSection) warnings.push('Section not detected');
        if (!matchedRoom) warnings.push('Room not detected');

        const rowObj: ParsedImportRow = {
          id: `imp-${Date.now()}-${rowCounter++}`,
          sectionName: matchedSection?.name ?? '',
          sectionId: matchedSection?.id ?? '',
          day: rowDay,
          startTime: rowSlot.startTime,
          endTime: rowSlot.endTime,
          subjectName: subjectGuess,
          roomCode: matchedRoom?.code ?? '',
          roomId: matchedRoom?.id ?? '',
          eventType: isLab ? 'LAB' : 'LECTURE',
          rawSnippet: rowJoined,
          warnings,
          selected: warnings.length === 0,
        };

        if (rowObj.roomId && rowObj.sectionId) {
          const validation = validateEventCandidate(
            {
              sectionId: rowObj.sectionId,
              sectionName: rowObj.sectionName,
              subjectName: rowObj.subjectName,
              day: rowObj.day,
              startTime: rowObj.startTime,
              endTime: rowObj.endTime,
              roomId: rowObj.roomId,
              eventType: rowObj.eventType,
            },
            existingEvents,
            rooms
          );
          if (!validation.valid) {
            rowObj.warnings.push(...validation.errors);
            rowObj.selected = false;
          }
        }

        parsedRows.push(rowObj);
      }
    }
  }

  return parsedRows;
}

export function parseCsvTimetable(
  csvText: string,
  rooms: Room[],
  sections: Section[],
  existingEvents: TimetableEvent[]
): ParsedImportRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const rows: ParsedImportRow[] = [];
  let startIdx = 0;
  if (/section|day|subject|room/i.test(lines[0])) {
    startIdx = 1;
  }

  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    if (cols.length < 5) continue;

    const [secRaw, dayRaw, startRaw, endRaw, subjectRaw, roomRaw = '', typeRaw = '', facultyRaw = ''] = cols;
    const matchedSection = matchSection(secRaw, sections);
    const day = detectDay(dayRaw) || 'MONDAY';
    const startTime = normalizeTime24(startRaw) || startRaw;
    const endTime = normalizeTime24(endRaw) || endRaw;
    const matchedRoom = matchRoom(roomRaw, rooms);

    const warnings: string[] = [];
    if (!matchedSection) warnings.push(`Unknown section "${secRaw}"`);
    if (!matchedRoom) warnings.push(`Unknown room "${roomRaw}"`);
    if (!isValidTimeRange(startTime, endTime)) warnings.push('Invalid time range');

    const eventType: EventType = /lab/i.test(typeRaw || subjectRaw)
      ? 'LAB'
      : /seminar/i.test(typeRaw || subjectRaw)
        ? 'SEMINAR'
        : /tutorial/i.test(typeRaw)
          ? 'TUTORIAL'
          : 'LECTURE';

    const rowObj: ParsedImportRow = {
      id: `csv-${Date.now()}-${i}`,
      sectionName: matchedSection?.name ?? secRaw,
      sectionId: matchedSection?.id ?? '',
      day,
      startTime,
      endTime,
      subjectName: subjectRaw || 'Untitled Subject',
      roomCode: matchedRoom?.code ?? roomRaw,
      roomId: matchedRoom?.id ?? '',
      eventType,
      facultyName: facultyRaw || undefined,
      rawSnippet: lines[i],
      warnings,
      selected: warnings.length === 0,
    };

    if (rowObj.roomId && rowObj.sectionId && warnings.length === 0) {
      const validation = validateEventCandidate(
        {
          sectionId: rowObj.sectionId,
          sectionName: rowObj.sectionName,
          subjectName: rowObj.subjectName,
          day: rowObj.day,
          startTime: rowObj.startTime,
          endTime: rowObj.endTime,
          roomId: rowObj.roomId,
          eventType: rowObj.eventType,
        },
        existingEvents,
        rooms
      );
      if (!validation.valid) {
        rowObj.warnings.push(...validation.errors);
        rowObj.selected = false;
      }
    }

    rows.push(rowObj);
  }

  return rows;
}

export const SAMPLE_CSV_TEMPLATE = `Section,Day,StartTime,EndTime,Subject,Room,EventType,Faculty
AIML C,Monday,08:30,09:25,Data Structures,SMVB 001,LECTURE,Prof. Arvind Menon
AIML C,Monday,10:40,12:30,DS Lab,SVB G1,LAB,Prof. Arvind Menon
AIDS B,Tuesday,09:25,10:20,Probability & Statistics,SVB 010,LECTURE,Prof. Sneha Kulkarni
PUC PCMB,Wednesday,08:30,10:20,Biology Lab,SVB 004,LAB,Dr. Raghavendra Nair`;
