import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createPatientProfileSchema, updatePatientProfileSchema } from '@medislot/shared';

import { createApp } from '../app.js';

describe('M5.2 Patient Registration, Family Management & Ownership', () => {
  it('validates primary SELF profile and all family relationship types', () => {
    for (const rel of ['SELF', 'PARENT', 'SPOUSE', 'CHILD', 'OTHER'] as const) {
      const res = createPatientProfileSchema.safeParse({
        fullName: 'Test Member',
        relationshipToUser: rel,
        gender: 'FEMALE',
        dateOfBirth: '1995-04-12',
      });
      expect(res.success).toBe(true);
    }

    expect(
      updatePatientProfileSchema.safeParse({
        fullName: 'Updated Name',
        dateOfBirth: '1995-04-12',
      }).success,
    ).toBe(true);
  });

  it('rejects unauthenticated access to patient profile create, update, and delete', async () => {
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

    expect((await request(app).post('/api/v1/patients/profiles').send({})).status).toBe(401);
    expect(
      (
        await request(app)
          .patch('/api/v1/patients/profiles/11111111-1111-4111-8111-111111111111')
          .send({})
      ).status,
    ).toBe(401);
    expect(
      (await request(app).delete('/api/v1/patients/profiles/11111111-1111-4111-8111-111111111111'))
        .status,
    ).toBe(401);
  });
});
