import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../app.js';

describe('M7 Platform Super Admin & Hospital Administration RBAC', () => {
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

  it('rejects unauthenticated access to Super Admin user directory and hospital lifecycle routes', async () => {
    expect((await request(app).get('/api/v1/admin/users')).status).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/v1/admin/hospitals/11111111-1111-4111-8111-111111111111/approve')
          .send({})
      ).status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/v1/admin/hospitals/11111111-1111-4111-8111-111111111111/suspend')
          .send({})
      ).status,
    ).toBe(401);
  });
});
