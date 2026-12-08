import { Router } from 'express';

import { registerDeviceTokenSchema } from '@medislot/shared';

import { requireAuthentication, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  listUserNotifications,
  registerUserDeviceToken,
} from '../services/notification.service.js';
import type { RouterAuthDeps } from './onboarding.js';

export function createNotificationsRouter(deps: RouterAuthDeps): Router {
  const router = Router();
  const auth = requireAuthentication(deps);

  router.get('/', auth, async (req, res) => {
    if (!deps.db) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
      });
      return;
    }
    const { auth: userAuth } = req as AuthenticatedRequest;
    const items = await listUserNotifications(deps.db, userAuth!.userId);
    res.json({ success: true, data: { notifications: items } });
  });

  router.post('/device-tokens', auth, async (req, res) => {
    if (!deps.db) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
      });
      return;
    }
    const parsed = registerDeviceTokenSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid device token payload' },
      });
      return;
    }
    const { auth: userAuth } = req as AuthenticatedRequest;
    const token = await registerUserDeviceToken(deps.db, userAuth!.userId, parsed.data);
    res.status(201).json({ success: true, data: { token } });
  });

  return router;
}
