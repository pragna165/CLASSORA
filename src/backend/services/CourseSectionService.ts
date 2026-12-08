import { Course, Section, Subject } from '../../types';
import {
  ConflictError,
  DuplicateResourceError,
  NotFoundError,
} from '../errors/BackendError';
import {
  ICourseRepository,
  IRoomRepository,
  ISectionRepository,
  ISubjectRepository,
  ITimetableRepository,
  IUserProfileRepository,
} from '../repositories/interfaces';
import {
  ActorContext,
  CreateCourseRequest,
  CreateSectionRequest,
  CreateSubjectRequest,
  UpdateCourseRequest,
  UpdateSectionRequest,
  UpdateSubjectRequest,
} from '../types/contracts';
import {
  assertActor,
  assertAdminActor,
  validateCreateCourseInput,
  validateCreateSectionInput,
  validateCreateSubjectInput,
  validateUpdateCourseInput,
  validateUpdateSectionInput,
  validateUpdateSubjectInput,
} from '../validation/validators';
import { ActivityLogService } from './ActivityLogService';

/**
 * Module 5: Course & Section Management Service (requires DB repository).
 * Preserves AIML, AIDS, PUC programs and section relationships across timetables and student profiles.
 */
export class CourseSectionService {
  constructor(
    private readonly courses: ICourseRepository,
    private readonly sections: ISectionRepository,
    private readonly subjects: ISubjectRepository,
    private readonly rooms: IRoomRepository,
    private readonly timetable: ITimetableRepository,
    private readonly profiles: IUserProfileRepository,
    private readonly activityLogs: ActivityLogService
  ) {}

  async listCourses(actor: ActorContext): Promise<Course[]> {
    assertActor(actor);
    return this.courses.findAll();
  }

  async listSections(actor: ActorContext): Promise<Section[]> {
    assertActor(actor);
    return this.sections.findAll();
  }

  async listSubjects(actor: ActorContext): Promise<Subject[]> {
    assertActor(actor);
    return this.subjects.findAll();
  }

  async createCourse(request: CreateCourseRequest, actor: ActorContext): Promise<Course> {
    const admin = assertAdminActor(actor);
    validateCreateCourseInput(request);

    const normalizedCode = request.code.trim().toUpperCase();
    const duplicate = await this.courses.findByCode(normalizedCode);
    if (duplicate) {
      throw new DuplicateResourceError(`Course code "${normalizedCode}" already exists.`);
    }

    const created = await this.courses.create({
      code: normalizedCode,
      name: request.name.trim(),
      category: request.category.trim().toUpperCase(),
      description: request.description?.trim() ?? '',
      duration: request.duration.trim(),
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'CREATED_COURSE',
      targetType: 'COURSE',
      targetId: created.id,
      targetLabel: created.code,
      details: `Added course ${created.code} (${created.name}).`,
    });

    return created;
  }

  async updateCourse(request: UpdateCourseRequest, actor: ActorContext): Promise<Course> {
    const admin = assertAdminActor(actor);
    validateUpdateCourseInput(request);

    const existing = await this.courses.findById(request.id);
    if (!existing) {
      throw new NotFoundError(`Course ${request.id} not found.`);
    }

    const nextCode = request.code ? request.code.trim().toUpperCase() : existing.code;
    if (nextCode.toLowerCase() !== existing.code.trim().toLowerCase()) {
      const collision = await this.courses.findByCode(nextCode);
      if (collision && collision.id !== existing.id) {
        throw new DuplicateResourceError(`Course code "${nextCode}" already exists.`);
      }
    }

    const updated = await this.courses.update({
      ...existing,
      code: nextCode,
      name: request.name !== undefined ? request.name.trim() : existing.name,
      category: request.category !== undefined ? request.category.trim().toUpperCase() : existing.category,
      description: request.description !== undefined ? request.description.trim() : existing.description,
      duration: request.duration !== undefined ? request.duration.trim() : existing.duration,
    });

    // Propagate updated courseCode to linked sections & profiles
    if (updated.code !== existing.code) {
      const childSections = await this.sections.findByCourseId(updated.id);
      for (const sec of childSections) {
        const updatedSec = await this.sections.update({ ...sec, courseCode: updated.code });
        await this.profiles.syncSectionMetadata(
          updatedSec.id,
          updatedSec.name,
          updatedSec.courseCode,
          updatedSec.year
        );
      }
    }

    await this.activityLogs.record({
      actor: admin,
      action: 'UPDATED_COURSE',
      targetType: 'COURSE',
      targetId: updated.id,
      targetLabel: updated.code,
      details: `Updated course ${updated.code} (${updated.name}).`,
    });

    return updated;
  }

  async createSection(request: CreateSectionRequest, actor: ActorContext): Promise<Section> {
    const admin = assertAdminActor(actor);
    validateCreateSectionInput(request);

    const course = await this.courses.findById(request.courseId);
    if (!course) {
      throw new NotFoundError(`Course ${request.courseId} not found.`);
    }

    const trimmedName = request.name.trim();
    const duplicate = await this.sections.findByName(trimmedName);
    if (duplicate) {
      throw new DuplicateResourceError(`Section "${trimmedName}" already exists.`);
    }

    if (request.defaultRoomId) {
      const room = await this.rooms.findById(request.defaultRoomId);
      if (!room) {
        throw new NotFoundError(`Default room ${request.defaultRoomId} not found.`);
      }
    }

    const created = await this.sections.create({
      name: trimmedName,
      courseId: course.id,
      courseCode: course.code,
      year: request.year.trim(),
      defaultRoomId: request.defaultRoomId,
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'CREATED_SECTION',
      targetType: 'SECTION',
      targetId: created.id,
      targetLabel: created.name,
      details: `Created section ${created.name} under ${course.code} (${created.year}).`,
    });

    return created;
  }

  async updateSection(request: UpdateSectionRequest, actor: ActorContext): Promise<Section> {
    const admin = assertAdminActor(actor);
    validateUpdateSectionInput(request);

    const existing = await this.sections.findById(request.id);
    if (!existing) {
      throw new NotFoundError(`Section ${request.id} not found.`);
    }

    const targetCourseId = request.courseId ?? existing.courseId;
    const course = await this.courses.findById(targetCourseId);
    if (!course) {
      throw new NotFoundError(`Course ${targetCourseId} not found.`);
    }

    const nextName = request.name !== undefined ? request.name.trim() : existing.name;
    if (nextName.toLowerCase() !== existing.name.trim().toLowerCase()) {
      const collision = await this.sections.findByName(nextName);
      if (collision && collision.id !== existing.id) {
        throw new DuplicateResourceError(`Section "${nextName}" already exists.`);
      }
    }

    const nextDefaultRoomId =
      request.defaultRoomId === null
        ? undefined
        : (request.defaultRoomId ?? existing.defaultRoomId);

    if (nextDefaultRoomId) {
      const room = await this.rooms.findById(nextDefaultRoomId);
      if (!room) {
        throw new NotFoundError(`Default room ${nextDefaultRoomId} not found.`);
      }
    }

    const updated = await this.sections.update({
      ...existing,
      name: nextName,
      courseId: course.id,
      courseCode: course.code,
      year: request.year !== undefined ? request.year.trim() : existing.year,
      defaultRoomId: nextDefaultRoomId,
    });

    await this.timetable.updateSectionNameBySectionId(updated.id, updated.name);
    await this.profiles.syncSectionMetadata(
      updated.id,
      updated.name,
      updated.courseCode,
      updated.year
    );

    await this.activityLogs.record({
      actor: admin,
      action: 'UPDATED_SECTION',
      targetType: 'SECTION',
      targetId: updated.id,
      targetLabel: updated.name,
      details: `Updated section ${updated.name} (${updated.courseCode}, ${updated.year}).`,
    });

    return updated;
  }

  async deleteSection(sectionId: string, actor: ActorContext): Promise<void> {
    const admin = assertAdminActor(actor);

    const existing = await this.sections.findById(sectionId);
    if (!existing) {
      throw new NotFoundError(`Section ${sectionId} not found.`);
    }

    const students = await this.profiles.findByRole('STUDENT');
    const enrolled = students.filter((s) => s.sectionId === sectionId);
    if (enrolled.length > 0) {
      throw new ConflictError(
        `Cannot delete section ${existing.name} while ${enrolled.length} student(s) remain assigned to it. Reassign students first.`
      );
    }

    await this.timetable.deleteBySectionId(sectionId);
    await this.sections.delete(sectionId);

    await this.activityLogs.record({
      actor: admin,
      action: 'DELETED_SECTION',
      targetType: 'SECTION',
      targetId: existing.id,
      targetLabel: existing.name,
      details: `Deleted section ${existing.name} and removed its associated timetable events.`,
    });
  }

  async createSubject(request: CreateSubjectRequest, actor: ActorContext): Promise<Subject> {
    const admin = assertAdminActor(actor);
    validateCreateSubjectInput(request);

    const code = request.code.trim().toUpperCase();
    const courseCode = request.courseCode.trim().toUpperCase();

    const [dup, course] = await Promise.all([
      this.subjects.findByCode(code),
      this.courses.findByCode(courseCode),
    ]);
    if (dup) {
      throw new DuplicateResourceError(`Subject code "${code}" already exists.`);
    }
    if (!course) {
      throw new NotFoundError(`Course "${courseCode}" not found.`);
    }

    const created = await this.subjects.create({
      code,
      name: request.name.trim(),
      courseCode: course.code,
      isLab: request.isLab,
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'CREATED_SUBJECT',
      targetType: 'SUBJECT',
      targetId: created.id,
      targetLabel: `${created.code} · ${created.name}`,
      details: `Created subject ${created.code} (${created.name}) under ${created.courseCode}.`,
    });

    return created;
  }

  async updateSubject(request: UpdateSubjectRequest, actor: ActorContext): Promise<Subject> {
    const admin = assertAdminActor(actor);
    validateUpdateSubjectInput(request);

    const existing = await this.subjects.findById(request.id);
    if (!existing) {
      throw new NotFoundError(`Subject ${request.id} not found.`);
    }

    const nextCode = request.code !== undefined ? request.code.trim().toUpperCase() : existing.code;
    if (nextCode.toLowerCase() !== existing.code.trim().toLowerCase()) {
      const collision = await this.subjects.findByCode(nextCode);
      if (collision && collision.id !== existing.id) {
        throw new DuplicateResourceError(`Subject code "${nextCode}" already exists.`);
      }
    }

    let nextCourseCode = existing.courseCode;
    if (request.courseCode !== undefined) {
      const course = await this.courses.findByCode(request.courseCode);
      if (!course) {
        throw new NotFoundError(`Course "${request.courseCode}" not found.`);
      }
      nextCourseCode = course.code;
    }

    const updated = await this.subjects.update({
      ...existing,
      code: nextCode,
      name: request.name !== undefined ? request.name.trim() : existing.name,
      courseCode: nextCourseCode,
      isLab: request.isLab ?? existing.isLab,
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'UPDATED_SUBJECT',
      targetType: 'SUBJECT',
      targetId: updated.id,
      targetLabel: `${updated.code} · ${updated.name}`,
      details: `Updated subject ${updated.code} (${updated.name}, ${updated.courseCode}).`,
    });

    return updated;
  }

  async deleteSubject(subjectId: string, actor: ActorContext): Promise<void> {
    const admin = assertAdminActor(actor);
    const existing = await this.subjects.findById(subjectId);
    if (!existing) {
      throw new NotFoundError(`Subject ${subjectId} not found.`);
    }

    await this.subjects.delete(subjectId);

    await this.activityLogs.record({
      actor: admin,
      action: 'DELETED_SUBJECT',
      targetType: 'SUBJECT',
      targetId: existing.id,
      targetLabel: `${existing.code} · ${existing.name}`,
      details: `Deleted subject ${existing.code} (${existing.name}).`,
    });
  }
}
