import type { MediSlotDatabase } from '@medislot/database';
import {
  HOSPITAL_APPLICATION_STATUSES,
  HOSPITAL_VERIFICATION_STATUSES,
  createCatalogDepartmentSchema,
  provisionInitialAdminSchema,
  upsertTokenFeePolicySchema,
  verifyHospitalDecisionSchema,
} from '@medislot/shared';
import { Router } from 'express';
import { z } from 'zod';
import {
  requireAuthentication,
  requirePlatformSuperAdmin,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { AppError, buildApiMeta } from '../middleware/error-handler.js';
import {
  createCatalogDepartment,
  createTokenFeePolicyAdmin,
  getAdminHospitalDetails,
  getPlatformOverview,
  listAdminHospitals,
  listCatalogDepartments,
  listPlatformAuditLogs,
  listTokenFeePoliciesAdmin,
  provisionInitialHospitalAdmin,
  updateTokenFeePolicyAdmin,
  verifyHospitalDecision,
} from '../services/super-admin.service.js';
import type { RouterAuthDeps } from './onboarding.js';

function requireDb(db: MediSlotDatabase | null): MediSlotDatabase {
  if (!db) {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Database is not configured');
  }
  return db;
}

const hospitalListQuerySchema = z.object({
  verificationStatus: z.enum(HOSPITAL_VERIFICATION_STATUSES).optional(),
  applicationStatus: z.enum(HOSPITAL_APPLICATION_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
});

export function createAdminRouter(deps: RouterAuthDeps) {
  const router = Router();
  const authenticate = requireAuthentication({
    tokenVerifier: deps.tokenVerifier,
    authRepository: deps.authRepository,
  });

  router.use(authenticate, requirePlatformSuperAdmin);

  router.get('/overview', async (_req, res, next) => {
    try {
      const db = requireDb(deps.db);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const data = await getPlatformOverview(db);
      res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/hospitals', async (req, res, next) => {
    try {
      const db = requireDb(deps.db);
      const filters = hospitalListQuerySchema.parse(req.query);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const data = await listAdminHospitals(db, filters);
      res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/hospitals/:hospitalId', async (req, res, next) => {
    try {
      const db = requireDb(deps.db);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const data = await getAdminHospitalDetails(db, String(req.params.hospitalId));
      res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/hospitals/:hospitalId/approve', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = requireDb(deps.db);
      const parsed = verifyHospitalDecisionSchema.parse(req.body);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const data = await verifyHospitalDecision(
        db,
        req.auth!.userId,
        String(req.params.hospitalId),
        'APPROVE',
        parsed,
        requestId,
      );
      res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/hospitals/:hospitalId/reject', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = requireDb(deps.db);
      const parsed = verifyHospitalDecisionSchema.parse(req.body);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const data = await verifyHospitalDecision(
        db,
        req.auth!.userId,
        String(req.params.hospitalId),
        'REJECT',
        parsed,
        requestId,
      );
      res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/hospitals/:hospitalId/suspend', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = requireDb(deps.db);
      const parsed = verifyHospitalDecisionSchema.parse(req.body);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const data = await verifyHospitalDecision(
        db,
        req.auth!.userId,
        String(req.params.hospitalId),
        'SUSPEND',
        parsed,
        requestId,
      );
      res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/hospitals/:hospitalId/reactivate', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = requireDb(deps.db);
      const parsed = verifyHospitalDecisionSchema.parse(req.body);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const data = await verifyHospitalDecision(
        db,
        req.auth!.userId,
        String(req.params.hospitalId),
        'REACTIVATE',
        parsed,
        requestId,
      );
      res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/hospitals/:hospitalId/provision-admin',
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = provisionInitialAdminSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await provisionInitialHospitalAdmin(
          db,
          req.auth!.userId,
          String(req.params.hospitalId),
          parsed,
          requestId,
        );
        res.status(201).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/department-catalog', async (_req, res, next) => {
    try {
      const db = requireDb(deps.db);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const data = await listCatalogDepartments(db);
      res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/department-catalog', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = requireDb(deps.db);
      const parsed = createCatalogDepartmentSchema.parse(req.body);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const data = await createCatalogDepartment(db, req.auth!.userId, parsed, requestId);
      res.status(201).json({ success: true, data, meta: buildApiMeta(requestId) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/token-fee-policies', async (_req, res, next) => {
    try {
      const db = requireDb(deps.db);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const data = await listTokenFeePoliciesAdmin(db);
      res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/token-fee-policies', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = requireDb(deps.db);
      const parsed = upsertTokenFeePolicySchema.parse(req.body);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const data = await createTokenFeePolicyAdmin(db, req.auth!.userId, parsed, requestId);
      res.status(201).json({ success: true, data, meta: buildApiMeta(requestId) });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/token-fee-policies/:policyId', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = requireDb(deps.db);
      const parsed = upsertTokenFeePolicySchema.partial().parse(req.body);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const data = await updateTokenFeePolicyAdmin(
        db,
        req.auth!.userId,
        String(req.params.policyId),
        parsed,
        requestId,
      );
      res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/audit-logs', async (req, res, next) => {
    try {
      const db = requireDb(deps.db);
      const limit = Number(req.query.limit ?? 100);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const data = await listPlatformAuditLogs(db, Number.isFinite(limit) ? limit : 100);
      res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
