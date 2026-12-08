import { getFacultyAssignedEvents } from '../domain/scheduleDomain';
import { DuplicateResourceError, ForbiddenError, NotFoundError } from '../errors/BackendError';
import { ITimetableRepository, IUserProfileRepository } from '../repositories/interfaces';
import {
  ActorContext,
  CreateFacultyRequest,
  FacultyTimetableResponse,
  UpdateFacultyRequest,
  UserProfile,
} from '../types/contracts';
import {
  assertActorHasAnyRole,
  assertAdminActor,
  validateCreateFacultyInput,
  validateUpdateFacultyInput,
} from '../validation/validators';
import { ActivityLogService } from './ActivityLogService';

/**
 * Module 6: Faculty Management Service (requires DB repository).
 * Manages faculty profiles and provides strict read-only faculty timetable access.
 */
export class FacultyService {
  constructor(
    private readonly profiles: IUserProfileRepository,
    private readonly timetable: ITimetableRepository,
    private readonly activityLogs: ActivityLogService
  ) {}

  async listFaculty(actor: ActorContext): Promise<UserProfile[]> {
    assertActorHasAnyRole(actor, ['ADMIN', 'FACULTY']);
    return this.profiles.findByRole('FACULTY');
  }

  async getFacultyProfile(facultyId: string, actor: ActorContext): Promise<UserProfile> {
    const verified = assertActorHasAnyRole(actor, ['ADMIN', 'FACULTY']);
    if (verified.role === 'FACULTY' && verified.userId !== facultyId) {
      throw new ForbiddenError('Faculty members can only inspect their own profile details.');
    }
    const profile = await this.profiles.findById(facultyId);
    if (!profile || profile.role !== 'FACULTY') {
      throw new NotFoundError(`Faculty profile ${facultyId} not found.`);
    }
    return profile;
  }

  async createFaculty(request: CreateFacultyRequest, actor: ActorContext): Promise<UserProfile> {
    const admin = assertAdminActor(actor);
    validateCreateFacultyInput(request);

    const normalizedEmail = request.email.trim().toLowerCase();
    const duplicate = await this.profiles.findByEmail(normalizedEmail);
    if (duplicate) {
      throw new DuplicateResourceError(`Account with email "${normalizedEmail}" already exists.`);
    }

    const created = await this.profiles.create({
      name: request.name.trim(),
      email: normalizedEmail,
      role: 'FACULTY',
      department: request.department.trim(),
      designation: request.designation.trim(),
      isActive: request.isActive ?? true,
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'CREATED_FACULTY',
      targetType: 'FACULTY',
      targetId: created.id,
      targetLabel: created.name,
      details: `Added faculty profile ${created.name} (${created.email}, ${created.department}).`,
    });

    return created;
  }

  async setFacultyActive(
    facultyId: string,
    isActive: boolean,
    actor: ActorContext
  ): Promise<UserProfile> {
    const admin = assertAdminActor(actor);
    const existing = await this.profiles.findById(facultyId);
    if (!existing || existing.role !== 'FACULTY') {
      throw new NotFoundError(`Faculty profile ${facultyId} not found.`);
    }

    const updated = await this.profiles.update({
      ...existing,
      isActive,
    });

    await this.activityLogs.record({
      actor: admin,
      action: isActive ? 'ACTIVATED_FACULTY' : 'DEACTIVATED_FACULTY',
      targetType: 'FACULTY',
      targetId: updated.id,
      targetLabel: updated.name,
      details: `${isActive ? 'Activated' : 'Deactivated'} faculty account for ${updated.name}.`,
    });

    return updated;
  }

  /**
   * Read-only faculty timetable view: matches by facultyId or facultyName.
   * Faculty actors can only read their own schedule; Admin can inspect any faculty schedule.
   */
  async getFacultyTimetable(
    facultyId: string,
    actor: ActorContext
  ): Promise<FacultyTimetableResponse> {
    const verified = assertActorHasAnyRole(actor, ['ADMIN', 'FACULTY']);
    if (verified.role === 'FACULTY' && verified.userId !== facultyId) {
      throw new ForbiddenError('Faculty members may only read their own assigned timetable.');
    }

    const faculty = await this.profiles.findById(facultyId);
    if (!faculty || faculty.role !== 'FACULTY') {
      throw new NotFoundError(`Faculty profile ${facultyId} not found.`);
    }

    const allEvents = await this.timetable.findAll();
    const events = getFacultyAssignedEvents(allEvents, faculty);

    return {
      faculty,
      events,
      readOnly: true,
    };
  }

  async updateFacultyProfile(
    request: UpdateFacultyRequest,
    actor: ActorContext
  ): Promise<UserProfile> {
    const verified = assertActorHasAnyRole(actor, ['ADMIN', 'FACULTY']);
    validateUpdateFacultyInput(request);

    if (verified.role === 'FACULTY' && verified.userId !== request.id) {
      throw new ForbiddenError('Faculty members may only update their own profile.');
    }

    const existing = await this.profiles.findById(request.id);
    if (!existing || existing.role !== 'FACULTY') {
      throw new NotFoundError(`Faculty profile ${request.id} not found.`);
    }

    // Only Admin can toggle isActive on faculty accounts
    const nextIsActive =
      verified.role === 'ADMIN' && request.isActive !== undefined
        ? request.isActive
        : existing.isActive;

    const updated = await this.profiles.update({
      ...existing,
      name: request.name !== undefined ? request.name.trim() : existing.name,
      department: request.department !== undefined ? request.department.trim() : existing.department,
      designation:
        request.designation !== undefined ? request.designation.trim() : existing.designation,
      isActive: nextIsActive,
    });

    await this.activityLogs.record({
      actor: verified,
      action: 'UPDATED_FACULTY',
      targetType: 'FACULTY',
      targetId: updated.id,
      targetLabel: updated.name,
      details: `Updated faculty profile for ${updated.name} (${updated.department}, ${updated.designation}).`,
    });

    return updated;
  }
}
