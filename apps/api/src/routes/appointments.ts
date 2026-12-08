import { Router } from 'express';

import {
  cancelAppointmentSchema,
  createAppointmentSchema,
  rescheduleAppointmentSchema,
  verifyQrPassSchema,
} from '@medislot/shared';

import {
  requireAuthentication,
  requirePatientAccess,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import type { RouterAuthDeps } from './onboarding.js';
import {
  BookingError,
  cancelAppointmentForUser,
  createAppointment,
  getAppointmentDetailForUser,
  listAppointmentsForUser,
  rescheduleAppointmentForUser,
  verifyQrPassToken,
} from '../services/booking.service.js';

export function createAppointmentsRouter(deps: RouterAuthDeps): Router {
  const router = Router();
  const auth = requireAuthentication(deps);
  const patientOnly = requirePatientAccess();

  router.get('/', auth, patientOnly, async (req, res) => {
    if (!deps.db) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
      return;
    }
    const { auth: userAuth } = req as AuthenticatedRequest;
    const items = await listAppointmentsForUser(deps.db, userAuth!.userId);
    res.json({ success: true, data: { appointments: items } });
  });

  router.post('/', auth, patientOnly, async (req, res) => {
    if (!deps.db) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
      return;
    }
    const parsed = createAppointmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid appointment payload',
          details: parsed.error.issues,
        },
      });
      return;
    }
    try {
      const { auth: userAuth } = req as AuthenticatedRequest;
      const appointment = await createAppointment(deps.db, userAuth!.userId, parsed.data);
      res.status(201).json({ success: true, data: { appointment } });
    } catch (err) {
      if (err instanceof BookingError) {
        res
          .status(err.statusCode)
          .json({ success: false, error: { code: err.code, message: err.message } });
        return;
      }
      throw err;
    }
  });

  router.get('/:appointmentId', auth, patientOnly, async (req, res) => {
    if (!deps.db) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
      return;
    }
    try {
      const { auth: userAuth } = req as AuthenticatedRequest;
      const appointment = await getAppointmentDetailForUser(
        deps.db,
        userAuth!.userId,
        String(req.params.appointmentId),
      );
      res.json({ success: true, data: { appointment } });
    } catch (err) {
      if (err instanceof BookingError) {
        res
          .status(err.statusCode)
          .json({ success: false, error: { code: err.code, message: err.message } });
        return;
      }
      throw err;
    }
  });

  router.post('/:appointmentId/cancel', auth, patientOnly, async (req, res) => {
    if (!deps.db) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
      return;
    }
    const parsed = cancelAppointmentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid cancellation payload' },
      });
      return;
    }
    try {
      const { auth: userAuth } = req as AuthenticatedRequest;
      const appointment = await cancelAppointmentForUser(
        deps.db,
        userAuth!.userId,
        String(req.params.appointmentId),
        parsed.data,
      );
      res.json({ success: true, data: { appointment } });
    } catch (err) {
      if (err instanceof BookingError) {
        res
          .status(err.statusCode)
          .json({ success: false, error: { code: err.code, message: err.message } });
        return;
      }
      throw err;
    }
  });

  router.post('/:appointmentId/reschedule', auth, patientOnly, async (req, res) => {
    if (!deps.db) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
      return;
    }
    const parsed = rescheduleAppointmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid reschedule payload',
          details: parsed.error.issues,
        },
      });
      return;
    }
    try {
      const { auth: userAuth } = req as AuthenticatedRequest;
      const appointment = await rescheduleAppointmentForUser(
        deps.db,
        userAuth!.userId,
        String(req.params.appointmentId),
        parsed.data,
      );
      res.json({ success: true, data: { appointment } });
    } catch (err) {
      if (err instanceof BookingError) {
        res
          .status(err.statusCode)
          .json({ success: false, error: { code: err.code, message: err.message } });
        return;
      }
      throw err;
    }
  });

  router.post('/qr/verify', auth, async (req, res) => {
    if (!deps.db) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
      return;
    }
    const parsed = verifyQrPassSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'passToken is required' },
      });
      return;
    }
    const result = await verifyQrPassToken(deps.db, parsed.data.passToken);
    res.json({ success: true, data: result });
  });

  return router;
}
