import type { ApiEnv } from '@medislot/config';
import {
  selectHospitalContextSchema,
  type ApiSuccessResponse,
  type AuthMeResponse,
  type AuthServiceStatusResponse,
} from '@medislot/shared';
import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { toAuthMeResponse, type AuthRepository } from '../auth/auth-repository.js';
import type { FirebaseTokenVerifier } from '../auth/token-verifier.js';
import { requireAuthentication, type AuthenticatedRequest } from '../middleware/auth.js';
import { AppError, buildApiMeta } from '../middleware/error-handler.js';

export interface AuthRouterDeps {
  readonly env: ApiEnv;
  readonly tokenVerifier: FirebaseTokenVerifier;
  readonly authRepository: AuthRepository | null;
}

export function createAuthRouter(deps: AuthRouterDeps) {
  const router = Router();

  const authRateLimiter = rateLimit({
    windowMs: deps.env.AUTH_RATE_LIMIT_WINDOW_MS,
    limit: deps.env.AUTH_RATE_LIMIT_MAX_REQUESTS,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req: Request, res: Response) => {
      const requestId = res.locals.requestId ? String(res.locals.requestId) : 'unknown';
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many authentication requests. Please wait before retrying.',
        },
        meta: buildApiMeta(requestId),
      });
    },
  });

  router.use(authRateLimiter);

  const authenticate = requireAuthentication({
    tokenVerifier: deps.tokenVerifier,
    authRepository: deps.authRepository,
  });

  router.get('/status', (_req, res) => {
    const requestId = res.locals.requestId ? String(res.locals.requestId) : 'unknown';
    const payload: ApiSuccessResponse<AuthServiceStatusResponse> = {
      success: true,
      data: {
        firebaseAdminConfigured: deps.tokenVerifier.isConfigured,
        databaseConfigured: Boolean(deps.authRepository),
        supportedProviders: ['phone_otp', 'google_sign_in'],
      },
      meta: buildApiMeta(requestId),
    };

    res.status(200).json(payload);
  });

  router.get('/me', authenticate, (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
      }

      const requestId = res.locals.requestId ? String(res.locals.requestId) : 'unknown';
      const data: AuthMeResponse = {
        userId: req.auth.userId,
        displayName: req.auth.displayName,
        email: req.auth.email,
        emailVerified: req.auth.emailVerified,
        phoneNumber: req.auth.phoneNumber,
        avatarUrl: req.auth.avatarUrl,
        accountStatus: req.auth.accountStatus,
        isPlatformSuperAdmin: req.auth.isPlatformSuperAdmin,
        availableRoles: req.auth.availableRoles,
        staffMemberships: req.auth.staffMemberships,
        doctorProfile: req.auth.doctorProfile,
        patientProfileId: req.auth.patientProfileId,
        selectedContext: req.auth.selectedContext,
      };

      res.status(200).json({
        success: true,
        data,
        meta: buildApiMeta(requestId),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/context', authenticate, async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.auth || !deps.authRepository) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
      }

      const parsed = selectHospitalContextSchema.parse(req.body);
      const selected = await deps.authRepository.setActiveHospitalContext(
        req.auth.userId,
        parsed.hospitalId,
        parsed.branchId ?? null,
      );

      const requestId = res.locals.requestId ? String(res.locals.requestId) : 'unknown';
      await deps.authRepository.writeAuditEvent({
        actorUserId: req.auth.userId,
        hospitalId: selected.hospitalId,
        action: 'HOSPITAL_CONTEXT_SELECTED',
        resourceType: 'user_active_contexts',
        resourceId: req.auth.userId,
        metadata: {
          hospitalId: selected.hospitalId,
          branchId: selected.branchId,
          contextType: selected.contextType,
          role: selected.role,
        },
        requestId,
      });

      const refreshed = await deps.authRepository.getUserAuthProfile(req.auth.userId);
      if (!refreshed) {
        throw new AppError(404, 'NOT_FOUND', 'User profile not found');
      }

      res.status(200).json({
        success: true,
        data: toAuthMeResponse(refreshed),
        meta: buildApiMeta(requestId),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/context/clear', authenticate, async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.auth || !deps.authRepository) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
      }

      const previousHospitalId = req.auth.selectedContext?.hospitalId ?? null;
      await deps.authRepository.clearActiveHospitalContext(req.auth.userId);

      const requestId = res.locals.requestId ? String(res.locals.requestId) : 'unknown';
      await deps.authRepository.writeAuditEvent({
        actorUserId: req.auth.userId,
        hospitalId: previousHospitalId,
        action: 'HOSPITAL_CONTEXT_CLEARED',
        resourceType: 'user_active_contexts',
        resourceId: req.auth.userId,
        metadata: { previousHospitalId },
        requestId,
      });

      const refreshed = await deps.authRepository.getUserAuthProfile(req.auth.userId);
      if (!refreshed) {
        throw new AppError(404, 'NOT_FOUND', 'User profile not found');
      }

      res.status(200).json({
        success: true,
        data: toAuthMeResponse(refreshed),
        meta: buildApiMeta(requestId),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
