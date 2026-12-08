import { Router } from 'express';
import { ForbiddenError, NotFoundError, ValidationError } from '../../errors/BackendError';
import { resolveLocalSeedPassword } from '../../local/localDevAuthSeed';
import { ClassoraBackendContainer } from '../../services/ClassoraBackendContainer';
import { ActivityLog } from '../../../types';
import { requireAuth, requireRole } from '../middleware/authMiddleware';
import { asyncHandler, requireObjectBody } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../types';

export function createPeopleAndOpsRoutes(backend: ClassoraBackendContainer): Router {
  const router = Router();

  // -------------------------------------------------------------------------
  // Faculty
  // -------------------------------------------------------------------------
  router.get(
    '/faculty',
    requireRole('ADMIN', 'FACULTY'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const list = await backend.faculty.listFaculty(req.actor!);
      res.json({ ok: true, data: list });
    })
  );

  router.get(
    '/faculty/:id',
    requireRole('ADMIN', 'FACULTY'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const profile = await backend.faculty.getFacultyProfile(String(req.params.id), req.actor!);
      res.json({ ok: true, data: profile });
    })
  );

  router.post(
    '/faculty',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (req.body.role !== undefined && req.body.role !== 'FACULTY') {
        throw new ForbiddenError('Cannot assign non-FACULTY role via faculty creation endpoint.');
      }
      const created = await backend.faculty.createFaculty(req.body, req.actor!);

      const initialPassword =
        typeof req.body.password === 'string' && req.body.password.trim()
          ? req.body.password.trim()
          : resolveLocalSeedPassword('FACULTY');
      if (initialPassword && backend.auth) {
        await backend.auth.setUserPassword(created.id, created.email, initialPassword);
      }

      res.status(201).json({ ok: true, data: created });
    })
  );

  router.put(
    '/faculty/:id',
    requireRole('ADMIN', 'FACULTY'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (req.body.role !== undefined) {
        throw new ForbiddenError('Users cannot modify roles via profile update.');
      }
      const updated = await backend.faculty.updateFacultyProfile(
        {
          id: String(req.params.id),
          name: req.body.name,
          department: req.body.department,
          designation: req.body.designation,
          isActive: req.body.isActive,
        },
        req.actor!
      );
      res.json({ ok: true, data: updated });
    })
  );

  // Also allow Admin to inspect or toggle any user profile cleanly
  router.get(
    '/users',
    requireRole('ADMIN'),
    asyncHandler(async (_req, res) => {
      const all = await backend.repositories.profiles.findAll();
      res.json({ ok: true, data: all });
    })
  );

  router.patch(
    '/users/:id/status',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const id = String(req.params.id);
      if (typeof req.body.isActive !== 'boolean') {
        throw new ValidationError('Boolean "isActive" field is required.');
      }
      if (id === req.actor!.userId && !req.body.isActive) {
        throw new ForbiddenError('Cannot deactivate your own active admin session.');
      }
      const existing = await backend.repositories.profiles.findById(id);
      if (!existing) {
        throw new NotFoundError(`User ${id} not found.`);
      }
      const updated = await backend.repositories.profiles.update({
        ...existing,
        isActive: req.body.isActive,
      });
      await backend.activityLogs.record({
        actor: req.actor!,
        action: req.body.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
        targetType: existing.role === 'STUDENT' ? 'STUDENT' : 'FACULTY',
        targetId: updated.id,
        targetLabel: updated.email,
        details: `${req.body.isActive ? 'Activated' : 'Deactivated'} account for ${updated.name}.`,
      });
      res.json({ ok: true, data: updated });
    })
  );

  // -------------------------------------------------------------------------
  // Students
  // -------------------------------------------------------------------------
  router.get(
    '/students',
    requireRole('ADMIN', 'FACULTY'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const sectionId =
        typeof req.query.sectionId === 'string' ? req.query.sectionId : undefined;
      const students = await backend.students.listStudents(req.actor!, sectionId);
      res.json({ ok: true, data: students });
    })
  );

  router.get(
    '/students/:id',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const student = await backend.students.getStudentProfile(
        String(req.params.id),
        req.actor!
      );
      res.json({ ok: true, data: student });
    })
  );

  router.post(
    '/students',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const created = await backend.students.createStudent(req.body, req.actor!);
      const initialPassword =
        typeof req.body.password === 'string' && req.body.password.trim()
          ? req.body.password.trim()
          : resolveLocalSeedPassword('STUDENT');
      if (initialPassword && backend.auth) {
        await backend.auth.setUserPassword(created.id, created.email, initialPassword);
      }
      res.status(201).json({ ok: true, data: created });
    })
  );

  router.put(
    '/students/:id',
    requireAuth,
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const targetId = String(req.params.id);
      if (req.body.role !== undefined) {
        throw new ForbiddenError('Users cannot change their own or others role.');
      }

      if (req.actor!.role === 'ADMIN') {
        const updated = await backend.students.adminUpdateStudent(
          {
            ...req.body,
            profileId: targetId,
          },
          req.actor!
        );
        res.json({ ok: true, data: updated });
        return;
      }

      if (req.actor!.role === 'STUDENT') {
        if (
          req.body.courseCode !== undefined ||
          req.body.sectionId !== undefined ||
          req.body.year !== undefined ||
          req.body.isActive !== undefined ||
          req.body.studentId !== undefined
        ) {
          throw new ForbiddenError(
            'Students cannot modify course, section, academic year, or account status.'
          );
        }
        const updated = await backend.students.updatePersonalPreferences(
          {
            profileId: targetId,
            name: String(req.body.name ?? req.userProfile?.name ?? ''),
            phone: typeof req.body.phone === 'string' ? req.body.phone : undefined,
            bio: typeof req.body.bio === 'string' ? req.body.bio : undefined,
          },
          req.actor!
        );
        res.json({ ok: true, data: updated });
        return;
      }

      throw new ForbiddenError('Faculty accounts cannot modify student profiles.');
    })
  );

  router.get(
    '/students/:id/timetable',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await backend.students.getStudentTimetable(
        String(req.params.id),
        req.actor!
      );
      res.json({ ok: true, data: result });
    })
  );

  // Self-profile update for Admin and Faculty
  router.put(
    '/profile/me',
    requireRole('ADMIN', 'FACULTY'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (req.body.role !== undefined) {
        throw new ForbiddenError('Role cannot be modified.');
      }
      const existing = await backend.repositories.profiles.findById(req.actor!.userId);
      if (!existing) {
        throw new NotFoundError('Current user profile not found.');
      }
      const name = typeof req.body.name === 'string' ? req.body.name.trim() : existing.name;
      if (!name) {
        throw new ValidationError('Name cannot be empty.');
      }
      const department =
        typeof req.body.department === 'string' ? req.body.department.trim() : existing.department;
      const designation =
        typeof req.body.designation === 'string' ? req.body.designation.trim() : existing.designation;

      const updated = await backend.repositories.profiles.update({
        ...existing,
        name,
        department: department || existing.department,
        designation: designation || existing.designation,
      });

      await backend.activityLogs.record({
        actor: req.actor!,
        action: 'PROFILE_UPDATED',
        targetType: 'SYSTEM',
        targetId: updated.id,
        targetLabel: updated.email,
        details: `Updated profile details for ${updated.name}.`,
      });

      res.json({ ok: true, data: updated });
    })
  );

  // -------------------------------------------------------------------------
  // Notifications
  // -------------------------------------------------------------------------
  router.get(
    '/notifications',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const list = await backend.notifications.listForActor(
        req.actor!,
        req.userProfile?.sectionId
      );
      res.json({ ok: true, data: list });
    })
  );

  router.post(
    '/notifications',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const created = await backend.notifications.createNotice(req.body, req.actor!);
      res.status(201).json({ ok: true, data: created });
    })
  );

  router.patch(
    '/notifications/:id/read',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const updated = await backend.notifications.markAsRead(
        String(req.params.id),
        req.actor!
      );
      res.json({ ok: true, data: updated });
    })
  );

  router.post(
    '/notifications/read-all',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const markedCount = await backend.notifications.markAllAsRead(
        req.actor!,
        req.userProfile?.sectionId
      );
      res.json({ ok: true, data: { markedCount } });
    })
  );

  // -------------------------------------------------------------------------
  // Activity Logs
  // -------------------------------------------------------------------------
  router.get(
    '/activity-logs',
    requireRole('ADMIN', 'FACULTY'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const limitParam = req.query.limit;
      const limit = typeof limitParam === 'string' && limitParam ? Number(limitParam) : undefined;
      const logs = await backend.activityLogs.listLogs(req.actor!, {
        targetType:
          typeof req.query.targetType === 'string'
            ? (req.query.targetType as ActivityLog['targetType'] | 'ALL')
            : undefined,
        actorEmail: typeof req.query.actorEmail === 'string' ? req.query.actorEmail : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        limit: Number.isFinite(limit) ? limit : undefined,
      });
      res.json({ ok: true, data: logs });
    })
  );

  return router;
}
