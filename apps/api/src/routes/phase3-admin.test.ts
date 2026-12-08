import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../app.js';

describe('Phase 3 Administration Platform Security & Authorization', () => {
  const { app } = createApp(
    {
      NODE_ENV: 'test',
      PORT: 4000,
      API_PREFIX: '/api/v1',
      LOG_LEVEL: 'silent',
      DATABASE_SSL: false,
      DATABASE_POOL_MAX: 5,
      CORS_ALLOWED_ORIGINS: ['http://localhost:5173'],
      FIREBASE_PROJECT_ID: 'medislot-test',
    },
    { databaseClient: null, authRepository: null },
  );

  it('rejects unauthenticated access to Super Admin analytics and audit logs', async () => {
    expect((await request(app).get('/api/v1/admin/analytics')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/audit-logs')).status).toBe(401);
  });

  it('rejects unauthenticated access to Hospital analytics and CSV exports', async () => {
    expect(
      (await request(app).get('/api/v1/hospitals/11111111-1111-4111-8111-111111111111/analytics'))
        .status,
    ).toBe(401);
    expect(
      (
        await request(app).get(
          '/api/v1/hospitals/11111111-1111-4111-8111-111111111111/reports/appointments.csv',
        )
      ).status,
    ).toBe(401);
  });
});
