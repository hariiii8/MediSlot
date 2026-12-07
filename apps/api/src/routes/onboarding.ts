import type { MediSlotDatabase } from '@medislot/database';
import { createHospitalApplicationSchema, updateHospitalApplicationSchema } from '@medislot/shared';
import { Router } from 'express';
import type { AuthRepository } from '../auth/auth-repository.js';
import type { FirebaseTokenVerifier } from '../auth/token-verifier.js';
import { requireAuthentication, type AuthenticatedRequest } from '../middleware/auth.js';
import { AppError, buildApiMeta } from '../middleware/error-handler.js';
import {
  createHospitalApplication,
  listMyHospitalApplications,
  submitHospitalApplication,
  updateDraftHospitalApplication,
} from '../services/hospital-onboarding.service.js';

export interface RouterAuthDeps {
  readonly db: MediSlotDatabase | null;
  readonly tokenVerifier: FirebaseTokenVerifier;
  readonly authRepository: AuthRepository | null;
}

function requireDb(db: MediSlotDatabase | null): MediSlotDatabase {
  if (!db) {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Database is not configured');
  }
  return db;
}

export function createOnboardingRouter(deps: RouterAuthDeps) {
  const router = Router();
  const authenticate = requireAuthentication({
    tokenVerifier: deps.tokenVerifier,
    authRepository: deps.authRepository,
  });

  router.use(authenticate);

  router.post('/hospitals', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = requireDb(deps.db);
      const parsed = createHospitalApplicationSchema.parse(req.body);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const created = await createHospitalApplication(db, req.auth!.userId, parsed, requestId);

      res.status(201).json({
        success: true,
        data: created,
        meta: buildApiMeta(requestId),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/hospitals/mine', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = requireDb(deps.db);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const rows = await listMyHospitalApplications(db, req.auth!.userId);

      res.status(200).json({
        success: true,
        data: rows,
        meta: buildApiMeta(requestId),
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/hospitals/:hospitalId', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = requireDb(deps.db);
      const parsed = updateHospitalApplicationSchema.parse(req.body);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const updated = await updateDraftHospitalApplication(
        db,
        req.auth!.userId,
        String(req.params.hospitalId),
        parsed,
        requestId,
      );

      res.status(200).json({
        success: true,
        data: updated,
        meta: buildApiMeta(requestId),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/hospitals/:hospitalId/submit', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = requireDb(deps.db);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const submitted = await submitHospitalApplication(
        db,
        req.auth!.userId,
        String(req.params.hospitalId),
        requestId,
      );

      res.status(200).json({
        success: true,
        data: submitted,
        meta: buildApiMeta(requestId),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
