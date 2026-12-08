import { getSectionTimetable } from '../domain/scheduleDomain';
import {
  DuplicateResourceError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../errors/BackendError';
import {
  ICourseRepository,
  ISectionRepository,
  ITimetableRepository,
  IUserProfileRepository,
} from '../repositories/interfaces';
import {
  ActorContext,
  AdminUpdateStudentRequest,
  AssignStudentSectionRequest,
  CreateStudentRequest,
  StudentTimetableResponse,
  UpdateStudentPreferencesRequest,
  UserProfile,
} from '../types/contracts';
import {
  assertActor,
  assertActorHasAnyRole,
  assertAdminActor,
  validateAdminUpdateStudentInput,
  validateAssignStudentSectionInput,
  validateCreateStudentInput,
  validateUpdateStudentPreferencesInput,
} from '../validation/validators';
import { ActivityLogService } from './ActivityLogService';

/**
 * Module 7: Student Management Service (requires DB repository).
 * Enforces read-only academic assignments for students and section-scoped timetable retrieval.
 */
export class StudentService {
  constructor(
    private readonly profiles: IUserProfileRepository,
    private readonly courses: ICourseRepository,
    private readonly sections: ISectionRepository,
    private readonly timetable: ITimetableRepository,
    private readonly activityLogs: ActivityLogService
  ) {}

  async listStudents(actor: ActorContext, sectionId?: string): Promise<UserProfile[]> {
    assertActorHasAnyRole(actor, ['ADMIN', 'FACULTY']);
    const students = await this.profiles.findByRole('STUDENT');
    if (sectionId) {
      return students.filter((s) => s.sectionId === sectionId);
    }
    return students;
  }

  async getStudentProfile(studentProfileId: string, actor: ActorContext): Promise<UserProfile> {
    const verified = assertActor(actor);
    if (verified.role === 'STUDENT' && verified.userId !== studentProfileId) {
      throw new ForbiddenError('Students may only access their own profile.');
    }

    const student = await this.profiles.findById(studentProfileId);
    if (!student || student.role !== 'STUDENT') {
      throw new NotFoundError(`Student profile ${studentProfileId} not found.`);
    }
    return student;
  }

  async createStudent(request: CreateStudentRequest, actor: ActorContext): Promise<UserProfile> {
    const admin = assertAdminActor(actor);
    validateCreateStudentInput(request);

    const normalizedEmail = request.email.trim().toLowerCase();
    const duplicate = await this.profiles.findByEmail(normalizedEmail);
    if (duplicate) {
      throw new DuplicateResourceError(`Account with email "${normalizedEmail}" already exists.`);
    }

    const [course, section] = await Promise.all([
      this.courses.findByCode(request.courseCode),
      this.sections.findById(request.sectionId),
    ]);
    if (!course) {
      throw new NotFoundError(`Course "${request.courseCode}" not found.`);
    }
    if (!section) {
      throw new NotFoundError(`Section "${request.sectionId}" not found.`);
    }
    if (section.courseId !== course.id && section.courseCode !== course.code) {
      throw new ValidationError(
        `Section ${section.name} belongs to ${section.courseCode}, not ${course.code}.`
      );
    }

    const created = await this.profiles.create({
      name: request.name.trim(),
      email: normalizedEmail,
      role: 'STUDENT',
      department: course.code,
      designation: 'Student',
      isActive: request.isActive ?? true,
      courseCode: course.code,
      sectionId: section.id,
      sectionName: section.name,
      year: request.year?.trim() || section.year,
      studentId: request.studentId?.trim() || undefined,
      phone: request.phone?.trim() || undefined,
      bio: request.bio?.trim() || undefined,
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'CREATED_STUDENT',
      targetType: 'STUDENT',
      targetId: created.id,
      targetLabel: `${created.name} (${section.name})`,
      details: `Enrolled student ${created.name} into ${course.code} · ${section.name}.`,
    });

    return created;
  }

  async assignStudentSection(
    request: AssignStudentSectionRequest,
    actor: ActorContext
  ): Promise<UserProfile> {
    const admin = assertAdminActor(actor);
    validateAssignStudentSectionInput(request);

    const [student, course, section] = await Promise.all([
      this.profiles.findById(request.profileId),
      this.courses.findByCode(request.courseCode),
      this.sections.findById(request.sectionId),
    ]);

    if (!student || student.role !== 'STUDENT') {
      throw new NotFoundError(`Student profile ${request.profileId} not found.`);
    }
    if (!course) {
      throw new NotFoundError(`Course "${request.courseCode}" not found.`);
    }
    if (!section) {
      throw new NotFoundError(`Section "${request.sectionId}" not found.`);
    }
    if (section.courseId !== course.id && section.courseCode !== course.code) {
      throw new ValidationError(
        `Section ${section.name} belongs to ${section.courseCode}, not ${course.code}.`
      );
    }

    const updated = await this.profiles.update({
      ...student,
      department: course.code,
      courseCode: course.code,
      sectionId: section.id,
      sectionName: section.name,
      year: request.year?.trim() || section.year,
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'ASSIGNED_STUDENT_SECTION',
      targetType: 'STUDENT',
      targetId: updated.id,
      targetLabel: `${updated.name} -> ${section.name}`,
      details: `Assigned ${updated.name} to ${course.code} · ${section.name} (${updated.year}).`,
    });

    return updated;
  }

  /**
   * Allows students (or admin) to update only personal preferences (name, phone, bio).
   * Academic assignments (courseCode, sectionId, year, role) remain strictly immutable here.
   */
  async updatePersonalPreferences(
    request: UpdateStudentPreferencesRequest,
    actor: ActorContext
  ): Promise<UserProfile> {
    const verified = assertActor(actor);
    validateUpdateStudentPreferencesInput(request);

    if (verified.role === 'STUDENT' && verified.userId !== request.profileId) {
      throw new ForbiddenError('Students can only update their own profile preferences.');
    }

    const student = await this.profiles.findById(request.profileId);
    if (!student || student.role !== 'STUDENT') {
      throw new NotFoundError(`Student profile ${request.profileId} not found.`);
    }

    return this.profiles.update({
      ...student,
      name: request.name.trim(),
      phone: request.phone?.trim() ?? student.phone,
      bio: request.bio?.trim() ?? student.bio,
    });
  }

  /**
   * Retrieves the timetable scoped strictly to the student's assigned section.
   * Never fabricates records when timetable or section assignment is missing.
   */
  async getStudentTimetable(
    studentProfileId: string,
    actor: ActorContext
  ): Promise<StudentTimetableResponse> {
    const verified = assertActor(actor);
    if (verified.role === 'STUDENT' && verified.userId !== studentProfileId) {
      throw new ForbiddenError('Students may only access their own section timetable.');
    }

    const student = await this.profiles.findById(studentProfileId);
    if (!student || student.role !== 'STUDENT') {
      throw new NotFoundError(`Student profile ${studentProfileId} not found.`);
    }

    const [course, section] = await Promise.all([
      student.courseCode ? this.courses.findByCode(student.courseCode) : Promise.resolve(null),
      student.sectionId ? this.sections.findById(student.sectionId) : Promise.resolve(null),
    ]);

    if (!section) {
      return {
        student,
        course,
        section: null,
        configured: false,
        events: [],
      };
    }

    const sectionEvents = await this.timetable.findAll({ sectionId: section.id });
    const sorted = getSectionTimetable(sectionEvents, section.id);

    return {
      student,
      course,
      section,
      configured: sorted.length > 0,
      events: sorted,
    };
  }

  async adminUpdateStudent(
    request: AdminUpdateStudentRequest,
    actor: ActorContext
  ): Promise<UserProfile> {
    const admin = assertAdminActor(actor);
    validateAdminUpdateStudentInput(request);

    const existing = await this.profiles.findById(request.profileId);
    if (!existing || existing.role !== 'STUDENT') {
      throw new NotFoundError(`Student profile ${request.profileId} not found.`);
    }

    let nextCourseCode = existing.courseCode;
    let nextSectionId = existing.sectionId;
    let nextSectionName = existing.sectionName;
    let nextYear = request.year?.trim() ?? existing.year;

    if (request.courseCode !== undefined || request.sectionId !== undefined) {
      const targetCourseCode = request.courseCode ?? existing.courseCode ?? '';
      const targetSectionId = request.sectionId ?? existing.sectionId ?? '';
      const [course, section] = await Promise.all([
        this.courses.findByCode(targetCourseCode),
        this.sections.findById(targetSectionId),
      ]);
      if (!course) throw new NotFoundError(`Course "${targetCourseCode}" not found.`);
      if (!section) throw new NotFoundError(`Section "${targetSectionId}" not found.`);
      if (section.courseId !== course.id && section.courseCode !== course.code) {
        throw new ValidationError(
          `Section ${section.name} belongs to ${section.courseCode}, not ${course.code}.`
        );
      }
      nextCourseCode = course.code;
      nextSectionId = section.id;
      nextSectionName = section.name;
      nextYear = request.year?.trim() || section.year;
    }

    const updated = await this.profiles.update({
      ...existing,
      name: request.name !== undefined ? request.name.trim() : existing.name,
      department: nextCourseCode ?? existing.department,
      courseCode: nextCourseCode,
      sectionId: nextSectionId,
      sectionName: nextSectionName,
      year: nextYear,
      studentId: request.studentId !== undefined ? request.studentId.trim() : existing.studentId,
      phone: request.phone !== undefined ? request.phone.trim() || undefined : existing.phone,
      bio: request.bio !== undefined ? request.bio.trim() || undefined : existing.bio,
      isActive: request.isActive ?? existing.isActive,
    });

    await this.activityLogs.record({
      actor: admin,
      action: 'UPDATED_STUDENT',
      targetType: 'STUDENT',
      targetId: updated.id,
      targetLabel: updated.name,
      details: `Updated student profile for ${updated.name} (${updated.courseCode ?? ''} · ${updated.sectionName ?? 'Unassigned'}).`,
    });

    return updated;
  }
}
