import { Router } from 'express';
import { ForbiddenError, NotFoundError } from '../../errors/BackendError';
import { ClassoraBackendContainer } from '../../services/ClassoraBackendContainer';
import { BookingStatus, DayOfWeek, EventType } from '../../../types';
import { requireAuth, requireRole } from '../middleware/authMiddleware';
import { asyncHandler, requireObjectBody } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../types';

export function createScheduleRoutes(backend: ClassoraBackendContainer): Router {
  const router = Router();

  // -------------------------------------------------------------------------
  // Timetable
  // -------------------------------------------------------------------------
  router.get(
    '/timetable',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const events = await backend.timetable.listEvents(req.actor!, {
        sectionId: typeof req.query.sectionId === 'string' ? req.query.sectionId : undefined,
        roomId: typeof req.query.roomId === 'string' ? req.query.roomId : undefined,
        facultyId: typeof req.query.facultyId === 'string' ? req.query.facultyId : undefined,
        facultyName: typeof req.query.facultyName === 'string' ? req.query.facultyName : undefined,
        day: typeof req.query.day === 'string' ? (req.query.day as DayOfWeek) : undefined,
        eventType:
          typeof req.query.eventType === 'string' ? (req.query.eventType as EventType) : undefined,
      });
      res.json({ ok: true, data: events });
    })
  );

  router.get(
    '/timetable/section/:sectionId',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const sectionId = String(req.params.sectionId);
      if (req.actor!.role === 'STUDENT' && req.userProfile?.sectionId !== sectionId) {
        throw new ForbiddenError('Students may only inspect their own section timetable.');
      }
      const events = await backend.timetable.listEvents(req.actor!, { sectionId });
      res.json({ ok: true, data: events });
    })
  );

  router.get(
    '/timetable/faculty/:facultyId',
    requireRole('ADMIN', 'FACULTY'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const schedule = await backend.faculty.getFacultyTimetable(
        String(req.params.facultyId),
        req.actor!
      );
      res.json({ ok: true, data: schedule });
    })
  );

  router.post(
    '/timetable',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const created = await backend.timetable.createEvent(req.body, req.actor!);
      res.status(201).json({ ok: true, data: created });
    })
  );

  router.put(
    '/timetable/:id',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const updated = await backend.timetable.updateEvent(
        { ...req.body, id: String(req.params.id) },
        req.actor!
      );
      res.json({ ok: true, data: updated });
    })
  );

  router.delete(
    '/timetable/:id',
    requireRole('ADMIN'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      await backend.timetable.deleteEvent(String(req.params.id), req.actor!);
      res.json({ ok: true, data: { deletedId: String(req.params.id) } });
    })
  );

  // -------------------------------------------------------------------------
  // Availability
  // -------------------------------------------------------------------------
  router.post(
    '/availability/search',
    requireAuth,
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await backend.availability.checkAvailability(req.body, req.actor!);
      res.json({ ok: true, data: result });
    })
  );

  router.get(
    '/availability/room/:roomId',
    requireAuth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await backend.availability.checkRoomAvailability(
        String(req.params.roomId),
        {
          date: typeof req.query.date === 'string' ? req.query.date : undefined,
          day: typeof req.query.day === 'string' ? (req.query.day as DayOfWeek) : undefined,
          startTime: String(req.query.startTime ?? ''),
          endTime: String(req.query.endTime ?? ''),
        },
        req.actor!
      );
      res.json({ ok: true, data: result });
    })
  );

  // -------------------------------------------------------------------------
  // Conflicts
  // -------------------------------------------------------------------------
  router.get(
    '/conflicts',
    requireRole('ADMIN', 'FACULTY'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const audit = await backend.conflicts.auditAllConflicts(req.actor!);
      res.json({ ok: true, data: audit });
    })
  );

  router.post(
    '/conflicts/check',
    requireRole('ADMIN', 'FACULTY'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const candidate = req.body.candidate ?? req.body;
      const excludeEventId =
        typeof req.body.excludeEventId === 'string' ? req.body.excludeEventId : undefined;
      const result = await backend.conflicts.validateCandidate(
        { candidate, excludeEventId },
        req.actor!
      );
      res.json({ ok: true, data: result });
    })
  );

  // -------------------------------------------------------------------------
  // Temporary Room Bookings
  // -------------------------------------------------------------------------
  router.get(
    '/bookings',
    requireRole('ADMIN', 'FACULTY'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!backend.bookings) {
        throw new NotFoundError('Temporary booking service is not enabled.');
      }
      const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined;
      const list = await backend.bookings.listBookings(req.actor!, {
        status:
          statusParam === 'ALL' ||
          statusParam === 'PENDING' ||
          statusParam === 'APPROVED' ||
          statusParam === 'REJECTED'
            ? (statusParam as BookingStatus | 'ALL')
            : undefined,
        date: typeof req.query.date === 'string' ? req.query.date : undefined,
        roomId: typeof req.query.roomId === 'string' ? req.query.roomId : undefined,
      });
      res.json({ ok: true, data: list });
    })
  );

  router.post(
    '/bookings',
    requireRole('ADMIN', 'FACULTY'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!backend.bookings) {
        throw new NotFoundError('Temporary booking service is not enabled.');
      }
      const created = await backend.bookings.createBooking(req.body, req.actor!);
      res.status(201).json({ ok: true, data: created });
    })
  );

  router.patch(
    '/bookings/:id/review',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!backend.bookings) {
        throw new NotFoundError('Temporary booking service is not enabled.');
      }
      const updated = await backend.bookings.reviewBooking(
        {
          id: String(req.params.id),
          status: req.body.status,
          reviewNote: typeof req.body.reviewNote === 'string' ? req.body.reviewNote : undefined,
        },
        req.actor!
      );
      res.json({ ok: true, data: updated });
    })
  );

  return router;
}
