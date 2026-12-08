import { Router } from 'express';

import {
  createPaymentOrderSchema,
  recordHospitalConsultationFeeSchema,
  requestRefundSchema,
  verifyRazorpayPaymentSchema,
} from '@medislot/shared';

import {
  requireAuthentication,
  requireHospitalRole,
  requirePatientAccess,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import {
  PaymentError,
  createRazorpayOrderForAppointment,
  handleRazorpayWebhook,
  listUserPaymentHistory,
  recordHospitalConsultationFee,
  requestTokenFeeRefund,
  verifyRazorpayPaymentSignature,
} from '../services/payment.service.js';
import type { RouterAuthDeps } from './onboarding.js';

export function createPaymentsRouter(deps: RouterAuthDeps): Router {
  const router = Router();
  const auth = requireAuthentication(deps);
  const patientOnly = requirePatientAccess();

  router.get('/history', auth, patientOnly, async (req, res) => {
    if (!deps.db) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
      });
      return;
    }
    const { auth: userAuth } = req as AuthenticatedRequest;
    const orders = await listUserPaymentHistory(deps.db, userAuth!.userId);
    res.json({ success: true, data: { orders } });
  });

  router.post('/orders', auth, patientOnly, async (req, res) => {
    if (!deps.db) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
      });
      return;
    }
    const parsed = createPaymentOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid payment order payload',
          details: parsed.error.issues,
        },
      });
      return;
    }
    try {
      const { auth: userAuth } = req as AuthenticatedRequest;
      const order = await createRazorpayOrderForAppointment(deps.db, userAuth!.userId, parsed.data);
      res.status(201).json({ success: true, data: { order } });
    } catch (err) {
      if (err instanceof PaymentError) {
        res
          .status(err.statusCode)
          .json({ success: false, error: { code: err.code, message: err.message } });
        return;
      }
      throw err;
    }
  });

  router.post('/verify', auth, patientOnly, async (req, res) => {
    if (!deps.db) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
      });
      return;
    }
    const parsed = verifyRazorpayPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid payment verification payload' },
      });
      return;
    }
    try {
      const { auth: userAuth } = req as AuthenticatedRequest;
      const result = await verifyRazorpayPaymentSignature(deps.db, userAuth!.userId, parsed.data);
      res.json({ success: true, data: result });
    } catch (err) {
      if (err instanceof PaymentError) {
        res
          .status(err.statusCode)
          .json({ success: false, error: { code: err.code, message: err.message } });
        return;
      }
      throw err;
    }
  });

  router.post('/refunds', auth, patientOnly, async (req, res) => {
    if (!deps.db) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
      });
      return;
    }
    const parsed = requestRefundSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid refund payload' },
      });
      return;
    }
    try {
      const { auth: userAuth } = req as AuthenticatedRequest;
      const refund = await requestTokenFeeRefund(deps.db, userAuth!.userId, parsed.data);
      res.status(201).json({ success: true, data: { refund } });
    } catch (err) {
      if (err instanceof PaymentError) {
        res
          .status(err.statusCode)
          .json({ success: false, error: { code: err.code, message: err.message } });
        return;
      }
      throw err;
    }
  });

  router.post('/webhooks/razorpay', async (req, res) => {
    if (!deps.db) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
      });
      return;
    }
    const signature = String(req.headers['x-razorpay-signature'] ?? '');
    const eventId = String(req.headers['x-razorpay-event-id'] ?? req.body?.id ?? '');
    const eventType = String(req.body?.event ?? 'unknown');
    try {
      const result = await handleRazorpayWebhook(
        deps.db,
        JSON.stringify(req.body ?? {}),
        signature,
        eventId,
        eventType,
        (req.body ?? {}) as Record<string, unknown>,
      );
      res.json({ success: true, data: result });
    } catch (err) {
      if (err instanceof PaymentError) {
        res
          .status(err.statusCode)
          .json({ success: false, error: { code: err.code, message: err.message } });
        return;
      }
      throw err;
    }
  });

  router.post(
    '/hospitals/:hospitalId/consultation-fee',
    auth,
    requireHospitalRole(['BILLING_STAFF', 'HOSPITAL_ADMIN', 'HOSPITAL_MANAGER']),
    async (req, res) => {
      if (!deps.db) {
        res.status(503).json({
          success: false,
          error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
        });
        return;
      }
      const parsed = recordHospitalConsultationFeeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Invalid consultation fee payload' },
        });
        return;
      }
      try {
        const { auth: userAuth } = req as AuthenticatedRequest;
        const record = await recordHospitalConsultationFee(
          deps.db,
          String(req.params.hospitalId),
          userAuth!.userId,
          parsed.data,
        );
        res.status(201).json({ success: true, data: { record } });
      } catch (err) {
        if (err instanceof PaymentError) {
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
