import { parseApiEnv } from '@medislot/config';
import { closeDatabaseClient } from '@medislot/database';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';

const shouldRunLiveHealthTests =
  Boolean(process.env.DATABASE_URL) && process.env.RUN_LIVE_DB_TESTS === 'true';

describe.runIf(shouldRunLiveHealthTests)('MediSlot API Live Database Health Checks', () => {
  it('returns 200 and database status up when connected to live PostgreSQL', async () => {
    const env = parseApiEnv({
      NODE_ENV: 'test',
      API_PORT: '4002',
      API_PREFIX: '/api/v1',
      LOG_LEVEL: 'error',
      DATABASE_URL: process.env.DATABASE_URL,
    });

    const { app, databaseClient } = createApp(env);
    try {
      const healthRes = await request(app).get('/api/v1/health');
      expect(healthRes.status).toBe(200);
      expect(healthRes.body.success).toBe(true);
      expect(healthRes.body.data.database.status).toBe('up');
      expect(typeof healthRes.body.data.database.latencyMs).toBe('number');

      const dbRes = await request(app).get('/api/v1/health/db');
      expect(dbRes.status).toBe(200);
      expect(dbRes.body.success).toBe(true);
      expect(dbRes.body.data.status).toBe('up');
    } finally {
      if (databaseClient) {
        await closeDatabaseClient(databaseClient);
      }
    }
  });

  it('returns 503 with masked connection details when PostgreSQL endpoint is unreachable', async () => {
    const env = parseApiEnv({
      NODE_ENV: 'test',
      API_PORT: '4003',
      API_PREFIX: '/api/v1',
      LOG_LEVEL: 'error',
      DATABASE_URL: 'postgresql://medislot:secret_password@127.0.0.1:5999/medislot_dev',
    });

    const { app, databaseClient } = createApp(env);
    try {
      const dbRes = await request(app).get('/api/v1/health/db');
      expect(dbRes.status).toBe(503);
      expect(dbRes.body.success).toBe(false);
      expect(dbRes.body.data.status).toBe('down');
      expect(JSON.stringify(dbRes.body)).not.toContain('secret_password');
    } finally {
      if (databaseClient) {
        await closeDatabaseClient(databaseClient);
      }
    }
  });
});
