import { desc, eq } from 'drizzle-orm';
import { Router } from 'express';

import { appointments, queueEntries } from '@medislot/database';
import { queueCheckInSchema, queueTransitionSchema } from '@medislot/shared';

import {
  requireAuthentication,
  requireHospitalRole,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import {
  QueueError,
  checkInToQueue,
  getLiveQueueBoard,
  transitionQueueEntry,
} from '../services/queue.service.js';
import type { RouterAuthDeps } from './onboarding.js';

export function createQueueRouter(deps: RouterAuthDeps): Router {
  const router = Router();
  const auth = requireAuthentication(deps);
  const staffOrDoctor = requireHospitalRole([
    'RECEPTIONIST',
    'QUEUE_MANAGER',
    'HOSPITAL_ADMIN',
    'HOSPITAL_MANAGER',
  ]);

  router.get('/my', auth, async (req: AuthenticatedRequest, res) => {
    if (!deps.db || !req.auth) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
      });
      return;
    }

    const rows = await deps.db
      .select({
        id: queueEntries.id,
        appointmentId: queueEntries.appointmentId,
        bookingReference: appointments.bookingReference,
        tokenNumber: queueEntries.tokenNumber,
        status: queueEntries.status,
        queuePosition: queueEntries.tokenNumber,
        appointmentStatus: appointments.status,
        appointmentDate: appointments.appointmentDate,
        calledAt: queueEntries.calledAt,
        servingStartedAt: queueEntries.servingStartedAt,
        completedAt: queueEntries.completedAt,
      })
      .from(queueEntries)
      .innerJoin(appointments, eq(queueEntries.appointmentId, appointments.id))
      .where(eq(appointments.userId, req.auth.userId))
      .orderBy(desc(queueEntries.createdAt));

    res.json({ success: true, data: { entries: rows } });
  });

  router.get('/hospitals/:hospitalId/board', auth, staffOrDoctor, async (req, res) => {
    if (!deps.db) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
      });
      return;
    }
    const branchId = String(req.query.branchId ?? '');
    const doctorId = String(req.query.doctorId ?? '');
    const date = String(req.query.date ?? new Date().toISOString().slice(0, 10));
    if (!branchId || !doctorId) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'branchId and doctorId are required' },
      });
      return;
    }
    const board = await getLiveQueueBoard(
      deps.db,
      String(req.params.hospitalId),
      branchId,
      doctorId,
      date,
    );
    res.json({ success: true, data: board });
  });

  router.post('/hospitals/:hospitalId/check-in', auth, staffOrDoctor, async (req, res) => {
    if (!deps.db) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
      });
      return;
    }
    const parsed = queueCheckInSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid check-in payload' },
      });
      return;
    }
    try {
      const { auth: userAuth } = req as AuthenticatedRequest;
      const entry = await checkInToQueue(
        deps.db,
        String(req.params.hospitalId),
        userAuth!.userId,
        parsed.data,
      );
      res.status(201).json({ success: true, data: { entry } });
    } catch (err) {
      if (err instanceof QueueError) {
        res
          .status(err.statusCode)
          .json({ success: false, error: { code: err.code, message: err.message } });
        return;
      }
      throw err;
    }
  });

  router.post(
    '/hospitals/:hospitalId/entries/:queueEntryId/transition',
    auth,
    staffOrDoctor,
    async (req, res) => {
      if (!deps.db) {
        res.status(503).json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
        return;
      }
      const parsed = queueTransitionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Invalid queue transition payload' },
        });
        return;
      }
      try {
        const { auth: userAuth } = req as AuthenticatedRequest;
        const entry = await transitionQueueEntry(
          deps.db,
          String(req.params.hospitalId),
          String(req.params.queueEntryId),
          userAuth!.userId,
          parsed.data,
        );
        res.json({ success: true, data: { entry } });
      } catch (err) {
        if (err instanceof QueueError) {
          res
            .status(err.statusCode)
            .json({ success: false, error: { code: err.code, message: err.message } });
          return;
        }
        throw err;
      }
    },
  );

  return router;
}
