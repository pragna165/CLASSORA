import { Router } from 'express';
import { NotFoundError, ValidationError } from '../../errors/BackendError';
import { ClassoraBackendContainer } from '../../services/ClassoraBackendContainer';
import { RoomType } from '../../../types';
import { requireAuth, requireRole } from '../middleware/authMiddleware';
import { asyncHandler, requireObjectBody } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../types';

export function createAcademicRoutes(backend: ClassoraBackendContainer): Router {
  const router = Router();

  // -------------------------------------------------------------------------
  // Buildings
  // -------------------------------------------------------------------------
  router.get(
    '/buildings',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const buildings = await backend.rooms.listBuildings(req.actor!);
      res.json({ ok: true, data: buildings });
    })
  );

  router.get(
    '/buildings/:id',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const list = await backend.rooms.listBuildings(req.actor!);
      const found = list.find((b) => b.id === req.params.id);
      if (!found) {
        throw new NotFoundError(`Building ${req.params.id} not found.`);
      }
      res.json({ ok: true, data: found });
    })
  );

  router.put(
    '/buildings/:id',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const updated = await backend.rooms.updateBuilding(
        {
          id: String(req.params.id),
          fullName: String(req.body.fullName ?? ''),
          description: String(req.body.description ?? ''),
        },
        req.actor!
      );
      res.json({ ok: true, data: updated });
    })
  );

  // -------------------------------------------------------------------------
  // Rooms
  // -------------------------------------------------------------------------
  router.get(
    '/rooms',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const floorParam = req.query.floorNumber;
      const floorNumber =
        typeof floorParam === 'string' && floorParam !== '' && floorParam !== 'ALL'
          ? Number(floorParam)
          : undefined;
      if (floorNumber !== undefined && !Number.isInteger(floorNumber)) {
        throw new ValidationError('floorNumber query parameter must be an integer.');
      }

      const isActiveParam = req.query.isActive;
      const isActive =
        isActiveParam === 'true' ? true : isActiveParam === 'false' ? false : undefined;

      const cfgParam = req.query.timetableConfigured;
      const timetableConfigured =
        cfgParam === 'true' ? true : cfgParam === 'false' ? false : undefined;

      const rooms = await backend.rooms.listRooms(req.actor!, {
        buildingCode:
          typeof req.query.buildingCode === 'string' ? req.query.buildingCode : undefined,
        floorNumber,
        roomType:
          typeof req.query.roomType === 'string' && req.query.roomType !== 'ALL'
            ? (req.query.roomType as RoomType)
            : undefined,
        isActive,
        timetableConfigured,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
      });
      res.json({ ok: true, data: rooms });
    })
  );

  router.get(
    '/rooms/:id',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const room = await backend.rooms.getRoomById(String(req.params.id), req.actor!);
      res.json({ ok: true, data: room });
    })
  );

  router.post(
    '/rooms',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const created = await backend.rooms.createRoom(req.body, req.actor!);
      res.status(201).json({ ok: true, data: created });
    })
  );

  router.put(
    '/rooms/:id',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const updated = await backend.rooms.updateRoom(
        { ...req.body, id: String(req.params.id) },
        req.actor!
      );
      res.json({ ok: true, data: updated });
    })
  );

  router.patch(
    '/rooms/:id/status',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (typeof req.body.isActive !== 'boolean') {
        throw new ValidationError('Boolean "isActive" field is required.');
      }
      const updated = req.body.isActive
        ? await backend.rooms.activateRoom(String(req.params.id), req.actor!)
        : await backend.rooms.deactivateRoom(String(req.params.id), req.actor!);
      res.json({ ok: true, data: updated });
    })
  );

  router.delete(
    '/rooms/:id',
    requireRole('ADMIN'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      await backend.rooms.deleteRoom(String(req.params.id), req.actor!);
      res.json({ ok: true, data: { deletedId: String(req.params.id) } });
    })
  );

  // -------------------------------------------------------------------------
  // Courses & Sections
  // -------------------------------------------------------------------------
  router.get(
    '/courses',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const courses = await backend.coursesSections.listCourses(req.actor!);
      res.json({ ok: true, data: courses });
    })
  );

  router.post(
    '/courses',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const created = await backend.coursesSections.createCourse(req.body, req.actor!);
      res.status(201).json({ ok: true, data: created });
    })
  );

  router.put(
    '/courses/:id',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const updated = await backend.coursesSections.updateCourse(
        { ...req.body, id: String(req.params.id) },
        req.actor!
      );
      res.json({ ok: true, data: updated });
    })
  );

  router.get(
    '/sections',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const sections = await backend.coursesSections.listSections(req.actor!);
      res.json({ ok: true, data: sections });
    })
  );

  router.get(
    '/sections/:id',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const sections = await backend.coursesSections.listSections(req.actor!);
      const found = sections.find((s) => s.id === req.params.id);
      if (!found) {
        throw new NotFoundError(`Section ${req.params.id} not found.`);
      }
      res.json({ ok: true, data: found });
    })
  );

  router.post(
    '/sections',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const created = await backend.coursesSections.createSection(req.body, req.actor!);
      res.status(201).json({ ok: true, data: created });
    })
  );

  router.put(
    '/sections/:id',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const updated = await backend.coursesSections.updateSection(
        { ...req.body, id: String(req.params.id) },
        req.actor!
      );
      res.json({ ok: true, data: updated });
    })
  );

  router.delete(
    '/sections/:id',
    requireRole('ADMIN'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      await backend.coursesSections.deleteSection(String(req.params.id), req.actor!);
      res.json({ ok: true, data: { deletedId: String(req.params.id) } });
    })
  );

  // -------------------------------------------------------------------------
  // Subjects
  // -------------------------------------------------------------------------
  router.get(
    '/subjects',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const subjects = await backend.coursesSections.listSubjects(req.actor!);
      res.json({ ok: true, data: subjects });
    })
  );

  router.post(
    '/subjects',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const created = await backend.coursesSections.createSubject(req.body, req.actor!);
      res.status(201).json({ ok: true, data: created });
    })
  );

  router.put(
    '/subjects/:id',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const updated = await backend.coursesSections.updateSubject(
        { ...req.body, id: String(req.params.id) },
        req.actor!
      );
      res.json({ ok: true, data: updated });
    })
  );

  router.delete(
    '/subjects/:id',
    requireRole('ADMIN'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      await backend.coursesSections.deleteSubject(String(req.params.id), req.actor!);
      res.json({ ok: true, data: { deletedId: String(req.params.id) } });
    })
  );

  return router;
}
