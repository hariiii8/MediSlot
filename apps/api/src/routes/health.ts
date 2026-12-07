import { Router } from 'express';
import type { ApiEnv } from '@medislot/config';
import type { ApiSuccessResponse, HealthCheckData } from '@medislot/shared';
import { buildApiMeta } from '../middleware/error-handler.js';

export function createHealthRouter(env: ApiEnv) {
  const router = Router();

  router.get('/health', (_req, res) => {
    const requestId = res.locals.requestId ? String(res.locals.requestId) : 'unknown';
    const payload: ApiSuccessResponse<HealthCheckData> = {
      success: true,
      data: {
        service: 'medislot-api',
        status: 'ok',
        environment: env.NODE_ENV,
        version: '0.1.0',
        uptimeSeconds: Math.floor(process.uptime()),
      },
      meta: buildApiMeta(requestId),
    };

    res.status(200).json(payload);
  });

  return router;
}
