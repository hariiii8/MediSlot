import type { MediSlotDatabase } from '@medislot/database';
import { acceptStaffInvitationSchema } from '@medislot/shared';
import { Router } from 'express';
import type { AuthRepository } from '../auth/auth-repository.js';
import type { FirebaseTokenVerifier } from '../auth/token-verifier.js';
import { requireAuthentication, type AuthenticatedRequest } from '../middleware/auth.js';
import { AppError, buildApiMeta } from '../middleware/error-handler.js';
import { acceptStaffInvitation } from '../services/invitation.service.js';

export function createInvitationsRouter(deps: {
  readonly db: MediSlotDatabase | null;
  readonly tokenVerifier: FirebaseTokenVerifier;
  readonly authRepository: AuthRepository | null;
}) {
  const router = Router();
  const authenticate = requireAuthentication({
    tokenVerifier: deps.tokenVerifier,
    authRepository: deps.authRepository,
  });

  router.post('/accept', authenticate, async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!deps.db) {
        throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Database is not configured');
      }
      const parsed = acceptStaffInvitationSchema.parse(req.body);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const accepted = await acceptStaffInvitation(
        deps.db,
        req.auth!,
        parsed.invitationToken,
        requestId,
      );

      res.status(200).json({
        success: true,
        data: accepted,
        meta: buildApiMeta(requestId),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
