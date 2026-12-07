import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { parseApiEnv } from '@medislot/config';
import type { DatabaseClient } from '@medislot/database';
import { createApp } from './app.js';

describe('MediSlot API foundation', () => {
  const env = parseApiEnv({
    NODE_ENV: 'test',
    API_PORT: '4001',
    API_PREFIX: '/api/v1',
    LOG_LEVEL: 'error',
  });
  const { app } = createApp(env, { databaseClient: null });

  it('responds with standardized health payload at GET /api/v1/health', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.service).toBe('medislot-api');
    expect(response.body.data.status).toBe('ok');
    expect(response.body.data.environment).toBe('test');
    expect(response.body.data.database.status).toBe('not_configured');
    expect(response.body.meta.apiVersion).toBe('v1');
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('returns 503 on GET /api/v1/health/db when database is not configured', async () => {
    const response = await request(app).get('/api/v1/health/db');

    expect(response.status).toBe(503);
    expect(response.body.success).toBe(false);
    expect(response.body.data.status).toBe('not_configured');
  });

  it('returns 200 on GET /api/v1/health/db when database pool responds', async () => {
    const mockDbClient = {
      pool: { query: vi.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }) },
      db: {},
    } as unknown as DatabaseClient;

    const { app: healthyApp } = createApp(env, { databaseClient: mockDbClient });
    const response = await request(healthyApp).get('/api/v1/health/db');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('up');
    expect(typeof response.body.data.latencyMs).toBe('number');
  });

  it('returns standardized 404 JSON envelope for unknown routes', async () => {
    const response = await request(app).get('/api/v1/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(response.body.meta.apiVersion).toBe('v1');
  });
});
