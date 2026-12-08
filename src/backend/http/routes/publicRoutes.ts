import { Router } from 'express';
import { TimetableEvent } from '../../../types';
import { computeAvailabilitySearch } from '../../domain/availabilityDomain';
import { LocalJsonDatabase } from '../../local/LocalJsonDatabase';
import { ClassoraBackendContainer } from '../../services/ClassoraBackendContainer';
import { CheckAvailabilityRequest } from '../../types/contracts';
import { isValidIsoDate } from '../../validation/validators';
import { asyncHandler, requireObjectBody } from '../middleware/errorHandler';

export function createPublicRoutes(
  db: LocalJsonDatabase,
  backend: ClassoraBackendContainer
): Router {
  const router = Router();

  router.get(
    '/health',
    asyncHandler(async (_req, res) => {
      const snap = await db.readSnapshot();
      res.json({
        ok: true,
        data: {
          status: 'healthy',
          service: 'CLASSORA Backend API',
          storageMode: 'LOCAL_JSON_PERSISTENT',
          authMode: 'LOCAL_MVP_AUTH',
          supabaseConnected: false,
          schemaVersion: snap.schemaVersion,
          updatedAt: snap.updatedAt,
          counts: {
            buildings: snap.buildings.length,
            rooms: snap.rooms.length,
            courses: snap.courses.length,
            sections: snap.sections.length,
            subjects: snap.subjects.length,
            timetableEvents: snap.timetableEvents.length,
          },
        },
      });
    })
  );

  // Public non-PII campus catalog and timetable preview for LandingPage / guest search
  router.get(
    '/public/campus',
    asyncHandler(async (_req, res) => {
      const [buildings, rooms, courses, sections, subjects, timetableEvents] = await Promise.all([
        backend.repositories.buildings.findAll(),
        backend.repositories.rooms.findAll(),
        backend.repositories.courses.findAll(),
        backend.repositories.sections.findAll(),
        backend.repositories.subjects.findAll(),
        backend.repositories.timetable.findAll(),
      ]);

      res.json({
        ok: true,
        data: {
          buildings,
          rooms,
          courses,
          sections,
          subjects,
          timetableEvents,
        },
      });
    })
  );

  router.post(
    '/public/availability/search',
    requireObjectBody,
    asyncHandler(async (req, res) => {
      const payload = req.body as CheckAvailabilityRequest;
      const [rooms, events, approvedBookings] = await Promise.all([
        backend.repositories.rooms.findAll(),
        backend.repositories.timetable.findAll(),
        payload.date && isValidIsoDate(payload.date) && backend.repositories.bookings
          ? backend.repositories.bookings.findAll({ status: 'APPROVED', date: payload.date.trim() })
          : Promise.resolve([]),
      ]);
      const bookingEvents: TimetableEvent[] = approvedBookings.map((b) => ({
        id: `booking-${b.id}`,
        sectionId: 'temporary-booking',
        sectionName: 'Temporary Booking',
        subjectName: 'Reserved (Approved Booking)',
        subjectCode: 'BOOKING',
        day: b.day,
        startTime: b.startTime,
        endTime: b.endTime,
        roomId: b.roomId,
        eventType: 'SEMINAR',
        source: 'MANUAL',
        createdAt: b.createdAt,
      }));
      const result = computeAvailabilitySearch(rooms, [...events, ...bookingEvents], payload);
      res.json({ ok: true, data: result });
    })
  );

  return router;
}
