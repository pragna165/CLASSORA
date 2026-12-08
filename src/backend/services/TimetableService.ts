import { TimetableEvent } from '../../types';
import { validateCandidateWithConflicts } from '../domain/conflictDomain';
import { sortTimetableEventsChronologically } from '../domain/scheduleDomain';
import { ConflictError, NotFoundError, ValidationError } from '../errors/BackendError';
import {
  IRoomRepository,
  ISectionRepository,
  ITimetableRepository,
  IUserProfileRepository,
} from '../repositories/interfaces';
import {
  ActorContext,
  BulkCreateTimetableResponse,
  CreateTimetableEventRequest,
  ListTimetableFilter,
  UpdateTimetableEventRequest,
} from '../types/contracts';
import {
  assertActor,
  assertAdminActor,
  validateCreateTimetableInput,
  validateUpdateTimetableInput,
} from '../validation/validators';
import { ActivityLogService } from './ActivityLogService';
import { NotificationService } from './NotificationService';

/**
 * Module 2: Timetable Management Service (requires DB repository).
 * Enforces conflict prevention, room activity state, multi-period lab support,
 * automatic `timetableConfigured` updates, notifications, and activity logs.
 */
export class TimetableService {
  constructor(
    private readonly timetable: ITimetableRepository,
    private readonly rooms: IRoomRepository,
    private readonly sections: ISectionRepository,
    private readonly profiles: IUserProfileRepository,
    private readonly notifications: NotificationService,
    private readonly activityLogs: ActivityLogService
  ) {}

  async listEvents(actor: ActorContext, filter?: ListTimetableFilter): Promise<TimetableEvent[]> {
    assertActor(actor);
    const list = await this.timetable.findAll(filter);
    return sortTimetableEventsChronologically(list);
  }

  async getEventById(id: string, actor: ActorContext): Promise<TimetableEvent> {
    assertActor(actor);
    const event = await this.timetable.findById(id);
    if (!event) {
      throw new NotFoundError(`Timetable event ${id} not found.`);
    }
    return event;
  }

  private async resolveFacultyFields(
    facultyId?: string | null,
    facultyName?: string | null
  ): Promise<{ facultyId?: string; facultyName?: string }> {
    const cleanId = facultyId?.trim() || undefined;
    const cleanName = facultyName?.trim() || undefined;

    if (cleanId) {
      const profile = await this.profiles.findById(cleanId);
      if (!profile || profile.role !== 'FACULTY') {
        throw new ValidationError(`Referenced faculty profile "${cleanId}" does not exist.`);
      }
      return {
        facultyId: profile.id,
        facultyName: cleanName ?? profile.name,
      };
    }

    if (cleanName) {
      const facultyList = await this.profiles.findByRole('FACULTY');
      const matched = facultyList.find(
        (f) => f.name.trim().toLowerCase() === cleanName.toLowerCase()
      );
      if (matched) {
        return {
          facultyId: matched.id,
          facultyName: matched.name,
        };
      }
    }

    return { facultyId: undefined, facultyName: cleanName };
  }

  async createEvent(
    request: CreateTimetableEventRequest,
    actor: ActorContext
  ): Promise<TimetableEvent> {
    const admin = assertAdminActor(actor);
    validateCreateTimetableInput(request);

    const [section, room, allRooms, existingEvents, facultyInfo] = await Promise.all([
      this.sections.findById(request.sectionId),
      this.rooms.findById(request.roomId),
      this.rooms.findAll(),
      this.timetable.findAll(),
      this.resolveFacultyFields(request.facultyId, request.facultyName),
    ]);

    if (!section) {
      throw new NotFoundError(`Section ${request.sectionId} not found.`);
    }
    if (!room) {
      throw new NotFoundError(`Room ${request.roomId} not found.`);
    }

    const candidate: Omit<TimetableEvent, 'id' | 'createdAt'> = {
      sectionId: section.id,
      sectionName: section.name,
      subjectName: request.subjectName.trim(),
      subjectCode: request.subjectCode?.trim() || undefined,
      facultyId: facultyInfo.facultyId,
      facultyName: facultyInfo.facultyName,
      day: request.day,
      startTime: request.startTime,
      endTime: request.endTime,
      roomId: room.id,
      eventType: request.eventType,
      batch: request.batch?.trim() || undefined,
      source: request.source ?? 'MANUAL',
    };

    const validation = validateCandidateWithConflicts(candidate, existingEvents, allRooms);
    if (!validation.valid) {
      throw new ConflictError(validation.messages.join(' '), {
        conflicts: validation.conflicts,
      });
    }

    const created = await this.timetable.create(candidate);

    if (!room.timetableConfigured) {
      await this.rooms.setTimetableConfigured([room.id], true);
    }

    await this.notifications.notifyTimetableChange({
      action: 'ADDED',
      event: created,
      roomCode: room.code,
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'ADDED_TIMETABLE_EVENT',
      targetType: 'TIMETABLE',
      targetId: created.id,
      targetLabel: `${created.sectionName} · ${created.subjectName}`,
      details: `Scheduled ${created.subjectName} (${created.eventType}) for ${created.sectionName} in ${room.code} on ${created.day} (${created.startTime}–${created.endTime}).`,
    });

    return created;
  }

  async updateEvent(
    request: UpdateTimetableEventRequest,
    actor: ActorContext
  ): Promise<TimetableEvent> {
    const admin = assertAdminActor(actor);
    validateUpdateTimetableInput(request);

    const existing = await this.timetable.findById(request.id);
    if (!existing) {
      throw new NotFoundError(`Timetable event ${request.id} not found.`);
    }

    const nextSectionId = request.sectionId ?? existing.sectionId;
    const nextRoomId = request.roomId ?? existing.roomId;

    const requestedFacultyId =
      request.facultyId === null ? undefined : (request.facultyId ?? existing.facultyId);
    const requestedFacultyName =
      request.facultyName === null ? undefined : (request.facultyName ?? existing.facultyName);

    const [section, room, allRooms, existingEvents, facultyInfo] = await Promise.all([
      this.sections.findById(nextSectionId),
      this.rooms.findById(nextRoomId),
      this.rooms.findAll(),
      this.timetable.findAll(),
      this.resolveFacultyFields(requestedFacultyId, requestedFacultyName),
    ]);

    if (!section) {
      throw new NotFoundError(`Section ${nextSectionId} not found.`);
    }
    if (!room) {
      throw new NotFoundError(`Room ${nextRoomId} not found.`);
    }

    const candidate: Omit<TimetableEvent, 'id' | 'createdAt'> = {
      sectionId: section.id,
      sectionName: section.name,
      subjectName:
        request.subjectName !== undefined ? request.subjectName.trim() : existing.subjectName,
      subjectCode:
        request.subjectCode === null
          ? undefined
          : (request.subjectCode?.trim() ?? existing.subjectCode),
      facultyId: facultyInfo.facultyId,
      facultyName: facultyInfo.facultyName,
      day: request.day ?? existing.day,
      startTime: request.startTime ?? existing.startTime,
      endTime: request.endTime ?? existing.endTime,
      roomId: room.id,
      eventType: request.eventType ?? existing.eventType,
      batch: request.batch === null ? undefined : (request.batch?.trim() ?? existing.batch),
      source: existing.source ?? 'MANUAL',
    };

    const validation = validateCandidateWithConflicts(
      candidate,
      existingEvents,
      allRooms,
      existing.id
    );
    if (!validation.valid) {
      throw new ConflictError(validation.messages.join(' '), {
        conflicts: validation.conflicts,
      });
    }

    const updated = await this.timetable.update({
      ...existing,
      ...candidate,
    });

    if (!room.timetableConfigured) {
      await this.rooms.setTimetableConfigured([room.id], true);
    }

    await this.notifications.notifyTimetableChange({
      action: 'UPDATED',
      event: updated,
      roomCode: room.code,
      previousFacultyId: existing.facultyId,
      previousFacultyName: existing.facultyName,
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'UPDATED_TIMETABLE_EVENT',
      targetType: 'TIMETABLE',
      targetId: updated.id,
      targetLabel: `${updated.sectionName} · ${updated.subjectName}`,
      details: `Updated ${updated.subjectName} for ${updated.sectionName} to ${room.code} on ${updated.day} (${updated.startTime}–${updated.endTime}).`,
    });

    return updated;
  }

  async deleteEvent(eventId: string, actor: ActorContext): Promise<void> {
    const admin = assertAdminActor(actor);

    const existing = await this.timetable.findById(eventId);
    if (!existing) {
      throw new NotFoundError(`Timetable event ${eventId} not found.`);
    }

    const room = await this.rooms.findById(existing.roomId);
    await this.timetable.delete(existing.id);

    await this.notifications.notifyTimetableChange({
      action: 'REMOVED',
      event: existing,
      roomCode: room?.code ?? existing.roomId,
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'DELETED_TIMETABLE_EVENT',
      targetType: 'TIMETABLE',
      targetId: existing.id,
      targetLabel: `${existing.sectionName} · ${existing.subjectName}`,
      details: `Removed ${existing.subjectName} (${existing.day} ${existing.startTime}–${existing.endTime}) from ${existing.sectionName}.`,
    });
  }

  async bulkCreateEvents(
    requests: CreateTimetableEventRequest[],
    actor: ActorContext
  ): Promise<BulkCreateTimetableResponse> {
    const admin = assertAdminActor(actor);

    const [allRooms, allSections, existingEvents, facultyProfiles] = await Promise.all([
      this.rooms.findAll(),
      this.sections.findAll(),
      this.timetable.findAll(),
      this.profiles.findByRole('FACULTY'),
    ]);

    const roomMap = new Map(allRooms.map((r) => [r.id, r]));
    const sectionMap = new Map(allSections.map((s) => [s.id, s]));
    const facultyById = new Map(facultyProfiles.map((f) => [f.id, f]));
    const facultyByName = new Map(facultyProfiles.map((f) => [f.name.trim().toLowerCase(), f]));

    const runningPool: TimetableEvent[] = [...existingEvents];
    const acceptedPayloads: Omit<TimetableEvent, 'id' | 'createdAt'>[] = [];
    const skipped: BulkCreateTimetableResponse['skipped'] = [];
    const touchedRoomIds = new Set<string>();

    for (let idx = 0; idx < requests.length; idx++) {
      const req = requests[idx];
      try {
        validateCreateTimetableInput(req);
      } catch (err) {
        skipped.push({
          index: idx,
          request: req,
          reasons: [err instanceof Error ? err.message : 'Invalid timetable payload'],
        });
        continue;
      }

      const section = sectionMap.get(req.sectionId);
      const room = roomMap.get(req.roomId);
      const reasons: string[] = [];
      if (!section) reasons.push(`Section ${req.sectionId} not found.`);
      if (!room) reasons.push(`Room ${req.roomId} not found.`);

      let resolvedFacultyId = req.facultyId?.trim() || undefined;
      let resolvedFacultyName = req.facultyName?.trim() || undefined;

      if (resolvedFacultyId) {
        const matched = facultyById.get(resolvedFacultyId);
        if (!matched) {
          reasons.push(`Faculty ${resolvedFacultyId} not found.`);
        } else {
          resolvedFacultyName = resolvedFacultyName ?? matched.name;
        }
      } else if (resolvedFacultyName) {
        const matched = facultyByName.get(resolvedFacultyName.toLowerCase());
        if (matched) {
          resolvedFacultyId = matched.id;
          resolvedFacultyName = matched.name;
        }
      }

      if (reasons.length > 0 || !section || !room) {
        skipped.push({ index: idx, request: req, reasons });
        continue;
      }

      const candidate: Omit<TimetableEvent, 'id' | 'createdAt'> = {
        sectionId: section.id,
        sectionName: section.name,
        subjectName: req.subjectName.trim(),
        subjectCode: req.subjectCode?.trim() || undefined,
        facultyId: resolvedFacultyId,
        facultyName: resolvedFacultyName,
        day: req.day,
        startTime: req.startTime,
        endTime: req.endTime,
        roomId: room.id,
        eventType: req.eventType,
        batch: req.batch?.trim() || undefined,
        source: req.source ?? 'CSV_IMPORT',
      };

      const check = validateCandidateWithConflicts(candidate, runningPool, allRooms);
      if (!check.valid) {
        skipped.push({
          index: idx,
          request: req,
          reasons: check.messages,
        });
        continue;
      }

      acceptedPayloads.push(candidate);
      touchedRoomIds.add(room.id);
      runningPool.push({
        ...candidate,
        id: `batch-staged-${idx}`,
        createdAt: '',
      });
    }

    const added = await this.timetable.createMany(acceptedPayloads);

    const roomsToMark = Array.from(touchedRoomIds).filter((id) => !roomMap.get(id)?.timetableConfigured);
    if (roomsToMark.length > 0) {
      await this.rooms.setTimetableConfigured(roomsToMark, true);
    }

    if (added.length > 0) {
      const sectionIds = Array.from(new Set(added.map((e) => e.sectionId)));
      for (const secId of sectionIds) {
        const sample = added.find((e) => e.sectionId === secId)!;
        const count = added.filter((e) => e.sectionId === secId).length;
        await this.notifications.createNotice(
          {
            title: `Timetable Batch Updated (${sample.sectionName})`,
            message: `${count} new class/lab session(s) have been added to ${sample.sectionName}'s timetable.`,
            category: 'TIMETABLE_CHANGE',
            sectionId: secId,
            recipientRole: 'STUDENT',
            relatedPage: 'student-timetable',
          },
          admin
        );
      }

      await this.activityLogs.record({
        actor: admin,
        action: 'BULK_IMPORTED_TIMETABLE',
        targetType: 'TIMETABLE',
        targetLabel: `${added.length} events imported`,
        details: `Bulk-created ${added.length} timetable event(s); skipped ${skipped.length} conflicting/invalid row(s).`,
      });
    }

    return { added, skipped };
  }
}
