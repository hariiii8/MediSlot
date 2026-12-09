import { Router } from 'express';
import type { ApiEnv } from '@medislot/config';
import { checkDatabaseHealth, type DatabaseClient } from '@medislot/database';
import type { ApiSuccessResponse, DatabaseHealthSummary, HealthCheckData } from '@medislot/shared';
import { buildApiMeta } from '../middleware/error-handler.js';

export function createHealthRouter(env: ApiEnv, databaseClient: DatabaseClient | null) {
  const router = Router();

  router.get('/health', async (_req, res) => {
    const requestId = res.locals.requestId ? String(res.locals.requestId) : 'unknown';
    const dbCheck = await checkDatabaseHealth(databaseClient?.pool);
    const database: DatabaseHealthSummary = {
      status: dbCheck.status,
      ...(dbCheck.latencyMs !== undefined ? { latencyMs: dbCheck.latencyMs } : {}),
    };

    const payload: ApiSuccessResponse<HealthCheckData> = {
      success: true,
      data: {
        service: 'medislot-api',
        status: 'ok',
        environment: env.NODE_ENV,
        version: '0.1.0',
        uptimeSeconds: Math.floor(process.uptime()),
        database,
      },
      meta: buildApiMeta(requestId),
    };

    res.status(200).json(payload);
  });

  router.get('/health/db', async (_req, res) => {
    const requestId = res.locals.requestId ? String(res.locals.requestId) : 'unknown';
    const dbCheck = await checkDatabaseHealth(databaseClient?.pool);
    const statusCode = dbCheck.status === 'up' ? 200 : 503;

    res.status(statusCode).json({
      success: dbCheck.status === 'up',
      data: dbCheck,
      meta: buildApiMeta(requestId),
    });
  });

  router.get('/ready', async (_req, res) => {
    const requestId = res.locals.requestId ? String(res.locals.requestId) : 'unknown';
    const dbCheck = await checkDatabaseHealth(databaseClient?.pool);
    const ready = dbCheck.status === 'up';

    res.status(ready ? 200 : 503).json({
      success: ready,
      data: {
        ready,
        service: 'medislot-api',
        database: { status: dbCheck.status },
      },
      meta: buildApiMeta(requestId),
    });
  });

  return router;
}
