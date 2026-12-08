import { DOMParser } from '@xmldom/xmldom';
import JSZip from 'jszip';
import { COLLEGE_PERIODS } from '../../data/seedData';
import { isValidTimeRange } from '../../services/availabilityEngine';
import {
  DayOfWeek,
  EventType,
  ImportBatch,
  ImportBatchRow,
  Room,
  Section,
  TimetableEvent,
} from '../../types';
import { validateCandidateWithConflicts } from '../domain/conflictDomain';
import { ConflictError, NotFoundError, ValidationError } from '../errors/BackendError';
import {
  IImportBatchRepository,
  IRoomRepository,
  ISectionRepository,
  ITimetableRepository,
} from '../repositories/interfaces';
import { ActorContext, CreateTimetableEventRequest } from '../types/contracts';
import { assertAdminActor } from '../validation/validators';
import { ActivityLogService } from './ActivityLogService';
import { TimetableService } from './TimetableService';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB limit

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
  if (!meridiem && h >= 1 && h <= 6) h += 12;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function detectTimeSlot(text: string): { startTime: string; endTime: string } | null {
  const rangeMatch = text.match(
    /(\d{1,2}[:.]\d{2}\s*(?:am|pm)?)\s*(?:-|–|—|to)\s*(\d{1,2}[:.]\d{2}\s*(?:am|pm)?)/i
  );
  if (rangeMatch) {
    const start = normalizeTime24(rangeMatch[1]);
    const end = normalizeTime24(rangeMatch[2]);
    if (start && end) return { startTime: start, endTime: end };
  }
  const pMatch = text.match(/\bP([1-4])\b/i);
  if (pMatch) {
    const period = COLLEGE_PERIODS.find((p) => p.id === `P${pMatch[1]}`);
    if (period) return { startTime: period.startTime, endTime: period.endTime };
  }
  return null;
}

function matchRoom(text: string, rooms: Room[]): Room | undefined {
  const normalized = text.toUpperCase().replace(/\s+/g, ' ');
  for (const room of rooms) {
    if (normalized.includes(room.code.toUpperCase())) return room;
  }
  const compact = normalized.replace(/\s+/g, '');
  for (const room of rooms) {
    if (compact.includes(room.code.toUpperCase().replace(/\s+/g, ''))) return room;
  }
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
    if (sec.name.startsWith('PUC ')) {
      const short = sec.name.replace('PUC ', '');
      if (combined.includes(short)) return sec;
    }
  }
  return undefined;
}

function getElementsByLocalName(root: { getElementsByTagNameNS: (ns: string, name: string) => unknown }, localName: string): Element[] {
  const col = root.getElementsByTagNameNS('*', localName) as ArrayLike<Element>;
  const list: Element[] = [];
  for (let i = 0; i < col.length; i++) {
    list.push(col[i]);
  }
  return list;
}

function extractXmlCellText(cellEl: Element): string {
  const textEls = getElementsByLocalName(cellEl, 't');
  return textEls
    .map((t) => t.textContent ?? '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function parseDocxBuffer(
  buffer: Buffer,
  filename: string,
  rooms: Room[],
  sections: Section[],
  existingEvents: TimetableEvent[]
): Promise<ImportBatchRow[]> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new ValidationError('Uploaded .docx file is corrupted or not a valid Office Open XML archive.');
  }

  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) {
    throw new ValidationError('Invalid .docx file: word/document.xml not found.');
  }

  const xmlText = await docXmlFile.async('text');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const tables = getElementsByLocalName(xmlDoc as unknown as Element, 'tbl');

  const parsedRows: ImportBatchRow[] = [];
  const fileSectionHint = matchSection(filename, sections, filename);
  let counter = 1;

  for (const table of tables) {
    const trs = getElementsByLocalName(table, 'tr');
    if (trs.length < 2) continue;

    const matrix: string[][] = trs.map((tr) =>
      getElementsByLocalName(tr, 'tc').map((tc) => extractXmlCellText(tc))
    );

    const headerRow = matrix[0] || [];
    const colTimeSlots = headerRow.map((cell) => detectTimeSlot(cell));
    const hasHeaderTimes = colTimeSlots.some((slot) => slot !== null);

    const tableFlatText = matrix.flat().join(' ');
    const tableSection = matchSection(tableFlatText, sections, filename) || fileSectionHint;

    for (let rIdx = 1; rIdx < matrix.length; rIdx++) {
      const row = matrix[rIdx];
      const rowJoined = row.join(' ');
      const rowDay = detectDay(row[0] || '') || detectDay(rowJoined);

      if (hasHeaderTimes && rowDay) {
        for (let cIdx = 1; cIdx < row.length; cIdx++) {
          const cellText = (row[cIdx] || '').trim();
          const slot = colTimeSlots[cIdx];
          if (!cellText || !slot) continue;
          if (/^(break|lunch|recess|free|-|na)$/i.test(cellText)) continue;

          const matchedRoom =
            matchRoom(cellText, rooms) ||
            (tableSection?.defaultRoomId
              ? rooms.find((r) => r.id === tableSection.defaultRoomId)
              : undefined);
          const matchedSection = matchSection(cellText, sections) || tableSection;
          const isLab = /\blab\b|practical|dbms|oopp|wd\/pb|ds lab/i.test(cellText);

          const rowObj: ImportBatchRow = {
            id: `imp-${Date.now()}-${counter++}`,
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
            warnings: [],
            conflictTypes: [],
            selected: true,
          };

          annotateRowValidation(rowObj, rooms, existingEvents);
          parsedRows.push(rowObj);
        }
      } else {
        const rowSlot = detectTimeSlot(rowJoined);
        if (!rowDay || !rowSlot) continue;

        const matchedRoom = matchRoom(rowJoined, rooms);
        const matchedSection = matchSection(rowJoined, sections) || tableSection;
        const isLab = /\blab\b|practical/i.test(rowJoined);

        const subjectGuess =
          row.find(
            (c) =>
              c.length > 2 &&
              !detectDay(c) &&
              !detectTimeSlot(c) &&
              !(matchedRoom && c.toUpperCase().includes(matchedRoom.code))
          ) || 'Academic Session';

        const rowObj: ImportBatchRow = {
          id: `imp-${Date.now()}-${counter++}`,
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
          warnings: [],
          conflictTypes: [],
          selected: true,
        };

        annotateRowValidation(rowObj, rooms, existingEvents);
        parsedRows.push(rowObj);
      }
    }
  }

  return parsedRows;
}

export function parseCsvText(
  csvText: string,
  rooms: Room[],
  sections: Section[],
  existingEvents: TimetableEvent[]
): ImportBatchRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const rows: ImportBatchRow[] = [];
  let startIdx = 0;
  if (/section|day|subject|room/i.test(lines[0])) {
    startIdx = 1;
  }

  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    if (cols.length < 5) continue;

    const [
      secRaw,
      dayRaw,
      startRaw,
      endRaw,
      subjectRaw,
      roomRaw = '',
      typeRaw = '',
      facultyRaw = '',
    ] = cols;
    const matchedSection = matchSection(secRaw, sections);
    const day = detectDay(dayRaw);
    const startTime = normalizeTime24(startRaw) || startRaw;
    const endTime = normalizeTime24(endRaw) || endRaw;
    const matchedRoom = matchRoom(roomRaw, rooms);

    const eventType: EventType = /lab/i.test(typeRaw || subjectRaw)
      ? 'LAB'
      : /seminar/i.test(typeRaw || subjectRaw)
        ? 'SEMINAR'
        : /tutorial/i.test(typeRaw)
          ? 'TUTORIAL'
          : 'LECTURE';

    const rowObj: ImportBatchRow = {
      id: `csv-${Date.now()}-${i}`,
      sectionName: matchedSection?.name ?? secRaw,
      sectionId: matchedSection?.id ?? '',
      day: day ?? 'MONDAY',
      startTime,
      endTime,
      subjectName: subjectRaw || 'Untitled Subject',
      roomCode: matchedRoom?.code ?? roomRaw,
      roomId: matchedRoom?.id ?? '',
      eventType,
      facultyName: facultyRaw || undefined,
      rawSnippet: lines[i],
      warnings: [],
      conflictTypes: [],
      selected: true,
    };

    if (!day) {
      rowObj.warnings.push(`Invalid working day "${dayRaw}"`);
      rowObj.selected = false;
    }

    annotateRowValidation(rowObj, rooms, existingEvents);
    rows.push(rowObj);
  }

  return rows;
}

function annotateRowValidation(
  rowObj: ImportBatchRow,
  rooms: Room[],
  existingEvents: TimetableEvent[]
): void {
  if (!rowObj.sectionId) {
    rowObj.warnings.push(`Unknown or missing section "${rowObj.sectionName}"`);
  }
  if (!rowObj.roomId) {
    rowObj.warnings.push(`Unknown or missing room "${rowObj.roomCode}"`);
  }
  if (!isValidTimeRange(rowObj.startTime, rowObj.endTime)) {
    rowObj.warnings.push(`Invalid time range (${rowObj.startTime}–${rowObj.endTime})`);
    rowObj.conflictTypes.push('INVALID_TIME');
  }

  if (rowObj.roomId && rowObj.sectionId && isValidTimeRange(rowObj.startTime, rowObj.endTime)) {
    const check = validateCandidateWithConflicts(
      {
        sectionId: rowObj.sectionId,
        sectionName: rowObj.sectionName,
        subjectName: rowObj.subjectName,
        facultyName: rowObj.facultyName,
        day: rowObj.day,
        startTime: rowObj.startTime,
        endTime: rowObj.endTime,
        roomId: rowObj.roomId,
        eventType: rowObj.eventType,
      },
      existingEvents,
      rooms
    );
    if (!check.valid) {
      rowObj.warnings.push(...check.messages);
      for (const c of check.conflicts) {
        if (!rowObj.conflictTypes.includes(c.type)) {
          rowObj.conflictTypes.push(c.type);
        }
      }
    }
  }

  rowObj.selected = rowObj.warnings.length === 0;
}

/**
 * Phase 7: Server-side Timetable Import Staging, Validation, Confirmation, and History Service.
 */
export class TimetableImportService {
  constructor(
    private readonly importBatches: IImportBatchRepository,
    private readonly rooms: IRoomRepository,
    private readonly sections: ISectionRepository,
    private readonly timetable: ITimetableRepository,
    private readonly timetableService: TimetableService,
    private readonly activityLogs: ActivityLogService
  ) {}

  async listImportHistory(actor: ActorContext): Promise<ImportBatch[]> {
    assertAdminActor(actor);
    return this.importBatches.findAll();
  }

  async getImportBatch(importId: string, actor: ActorContext): Promise<ImportBatch> {
    assertAdminActor(actor);
    const batch = await this.importBatches.findById(importId);
    if (!batch) {
      throw new NotFoundError(`Import batch ${importId} not found.`);
    }
    return batch;
  }

  async stageUpload(
    params: {
      filename: string;
      buffer: Buffer;
    },
    actor: ActorContext
  ): Promise<ImportBatch> {
    const admin = assertAdminActor(actor);
    const lower = params.filename.toLowerCase();

    if (!lower.endsWith('.docx') && !lower.endsWith('.csv')) {
      throw new ValidationError('Only .docx and .csv timetable files are supported.');
    }
    if (params.buffer.byteLength === 0) {
      throw new ValidationError('Uploaded timetable file is empty.');
    }
    if (params.buffer.byteLength > MAX_UPLOAD_BYTES) {
      throw new ValidationError('File exceeds maximum allowed size of 5 MB.');
    }

    const [allRooms, allSections, existingEvents] = await Promise.all([
      this.rooms.findAll(),
      this.sections.findAll(),
      this.timetable.findAll(),
    ]);

    const fileType = lower.endsWith('.docx') ? 'DOCX' : 'CSV';
    const rows =
      fileType === 'DOCX'
        ? await parseDocxBuffer(params.buffer, params.filename, allRooms, allSections, existingEvents)
        : parseCsvText(params.buffer.toString('utf8'), allRooms, allSections, existingEvents);

    if (rows.length === 0) {
      throw new ValidationError(
        `No valid timetable tables or rows were extracted from "${params.filename}".`
      );
    }

    const errorReport = rows.flatMap((r, idx) =>
      r.warnings.map((w) => `Row ${idx + 1} (${r.subjectName}): ${w}`)
    );

    const staged = await this.importBatches.create({
      filename: params.filename,
      fileType,
      fileSizeBytes: params.buffer.byteLength,
      status: 'STAGED',
      uploadedByEmail: admin.email,
      uploadedByName: admin.name,
      uploadedAt: new Date().toISOString(),
      rows,
      addedCount: 0,
      skippedCount: 0,
      errorReport,
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'TIMETABLE_IMPORT_STAGED',
      targetType: 'TIMETABLE',
      targetId: staged.id,
      targetLabel: staged.filename,
      details: `Staged ${rows.length} parsed row(s) from ${staged.filename} (${errorReport.length} warning(s)).`,
    });

    return staged;
  }

  async commitStagedBatch(
    importId: string,
    actor: ActorContext,
    overrideRows?: ImportBatchRow[]
  ): Promise<ImportBatch> {
    const admin = assertAdminActor(actor);
    const batch = await this.importBatches.findById(importId);
    if (!batch) {
      throw new NotFoundError(`Import batch ${importId} not found.`);
    }
    if (batch.status === 'COMMITTED') {
      throw new ConflictError(`Import batch ${batch.id} has already been committed.`);
    }

    const sourceRows = overrideRows && overrideRows.length > 0 ? overrideRows : batch.rows;
    const selectedRows = sourceRows.filter((r) => r.selected);

    if (selectedRows.length === 0) {
      const failed = await this.importBatches.update({
        ...batch,
        status: 'FAILED',
        rows: sourceRows,
        errorReport: ['No rows selected for commit; previous timetable preserved unchanged.'],
      });
      throw new ValidationError('Select at least one valid row before committing import.', {
        batch: failed,
      });
    }

    const requests: CreateTimetableEventRequest[] = selectedRows.map((r) => ({
      sectionId: r.sectionId,
      subjectName: r.subjectName,
      subjectCode: r.subjectCode,
      facultyName: r.facultyName,
      day: r.day,
      startTime: r.startTime,
      endTime: r.endTime,
      roomId: r.roomId,
      eventType: r.eventType,
      source: batch.fileType === 'DOCX' ? 'DOCX_IMPORT' : 'CSV_IMPORT',
    }));

    const result = await this.timetableService.bulkCreateEvents(requests, admin);
    const commitErrors = result.skipped.map(
      (s) => `Row "${s.request.subjectName}" (${s.request.day} ${s.request.startTime}–${s.request.endTime}): ${s.reasons.join(' ')}`
    );

    if (result.added.length === 0) {
      const failed = await this.importBatches.update({
        ...batch,
        status: 'FAILED',
        rows: sourceRows,
        addedCount: 0,
        skippedCount: result.skipped.length,
        errorReport: commitErrors,
      });
      throw new ConflictError(
        `Import aborted: all ${result.skipped.length} selected row(s) failed validation or conflicted with existing schedules. Previous timetable preserved.`,
        { batch: failed, errors: commitErrors }
      );
    }

    const committed = await this.importBatches.update({
      ...batch,
      status: 'COMMITTED',
      committedAt: new Date().toISOString(),
      rows: sourceRows,
      addedCount: result.added.length,
      skippedCount: result.skipped.length,
      errorReport: commitErrors,
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'TIMETABLE_IMPORT_COMMITTED',
      targetType: 'TIMETABLE',
      targetId: committed.id,
      targetLabel: committed.filename,
      details: `Committed ${committed.addedCount} imported event(s) from ${committed.filename} (${committed.skippedCount} skipped).`,
    });

    return committed;
  }
}
