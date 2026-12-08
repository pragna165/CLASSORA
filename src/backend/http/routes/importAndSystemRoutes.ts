import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { ForbiddenError, ValidationError } from '../../errors/BackendError';
import { LocalJsonDatabase } from '../../local/LocalJsonDatabase';
import { ClassoraBackendContainer } from '../../services/ClassoraBackendContainer';
import { ImportBatchRow } from '../../../types';
import { requireRole } from '../middleware/authMiddleware';
import { asyncHandler, requireObjectBody } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../types';

const MAX_UPLOAD_SIZE = 5 * 1024 * 1024; // 5 MB

export function createImportAndSystemRoutes(
  db: LocalJsonDatabase,
  backend: ClassoraBackendContainer
): Router {
  const router = Router();

  const upload = multer({
    dest: db.tmpDir,
    limits: { fileSize: MAX_UPLOAD_SIZE, files: 1 },
    fileFilter: (_req, file, cb) => {
      const lower = file.originalname.toLowerCase();
      if (lower.endsWith('.docx') || lower.endsWith('.csv')) {
        cb(null, true);
      } else {
        cb(new ValidationError('Only .docx and .csv timetable files are permitted.'));
      }
    },
  });

  // -------------------------------------------------------------------------
  // Timetable Imports (Admin staging -> conflict check -> confirmation -> commit)
  // -------------------------------------------------------------------------
  router.get(
    '/imports',
    requireRole('ADMIN'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const history = await backend.imports!.listImportHistory(req.actor!);
      res.json({ ok: true, data: history });
    })
  );

  router.get(
    '/imports/:id',
    requireRole('ADMIN'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const batch = await backend.imports!.getImportBatch(String(req.params.id), req.actor!);
      res.json({ ok: true, data: batch });
    })
  );

  router.post(
    '/imports/upload',
    requireRole('ADMIN'),
    upload.single('file'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!req.file) {
        throw new ValidationError('Multipart file field "file" (.docx or .csv) is required.');
      }

      const resolvedTmp = path.resolve(req.file.path);
      const confinedBase = path.resolve(db.tmpDir);
      if (!resolvedTmp.startsWith(confinedBase + path.sep)) {
        throw new ValidationError('Invalid upload temporary path.');
      }

      try {
        const buffer = await fs.readFile(resolvedTmp);
        const staged = await backend.imports!.stageUpload(
          {
            filename: req.file.originalname,
            buffer,
          },
          req.actor!
        );
        res.status(201).json({ ok: true, data: staged });
      } finally {
        await fs.unlink(resolvedTmp).catch(() => undefined);
      }
    })
  );

  router.post(
    '/imports/:id/commit',
    requireRole('ADMIN'),
    requireObjectBody,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const rows = Array.isArray(req.body.rows) ? (req.body.rows as ImportBatchRow[]) : undefined;
      const committed = await backend.imports!.commitStagedBatch(
        String(req.params.id),
        req.actor!,
        rows
      );
      res.json({ ok: true, data: committed });
    })
  );

  // -------------------------------------------------------------------------
  // Local DB Maintenance (Admin only)
  // -------------------------------------------------------------------------
  router.post(
    '/system/backup',
    requireRole('ADMIN'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const backupPath = await db.createBackup('admin');
      await backend.activityLogs.record({
        actor: req.actor!,
        action: 'DATABASE_BACKUP_CREATED',
        targetType: 'SYSTEM',
        targetLabel: path.basename(backupPath),
        details: `Created atomic backup snapshot (${path.basename(backupPath)}).`,
      });
      res.status(201).json({
        ok: true,
        data: { backupFilename: path.basename(backupPath) },
      });
    })
  );

  router.post(
    '/system/reset',
    requireRole('ADMIN'),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (process.env.NODE_ENV === 'production') {
        throw new ForbiddenError('Demo reset endpoint is disabled in production mode.');
      }
      await db.createBackup('pre-reset');
      const fresh = await db.resetToSeed();
      await backend.activityLogs.record({
        actor: req.actor!,
        action: 'SYSTEM_SEED_RESET',
        targetType: 'SYSTEM',
        targetLabel: 'Campus Seed Database',
        details: 'Reset local persistent database to initial 2-building, 31-room seed state.',
      });
      res.json({
        ok: true,
        data: {
          reset: true,
          schemaVersion: fresh.schemaVersion,
          roomsCount: fresh.rooms.length,
          eventsCount: fresh.timetableEvents.length,
        },
      });
    })
  );

  return router;
}
