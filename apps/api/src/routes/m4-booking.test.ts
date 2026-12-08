import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createAppointmentSchema, createPatientProfileSchema } from '@medislot/shared';

import { createApp } from '../app.js';
import { localDateTimeToUtc } from '../services/availability.service.js';

describe('M4 Patient Application & Appointment Booking', () => {
  it('converts Asia/Kolkata local time to UTC accurately', () => {
    const utc = localDateTimeToUtc('2026-12-10', '09:30', 'Asia/Kolkata');
    expect(utc.toISOString()).toBe('2026-12-10T04:00:00.000Z');
  });

  it('validates patient profile and appointment booking payloads', () => {
    const profileResult = createPatientProfileSchema.safeParse({
      fullName: 'Aarav Sharma',
      relationshipToUser: 'CHILD',
    });
    expect(profileResult.success).toBe(true);

    const badBooking = createAppointmentSchema.safeParse({
      patientProfileId: 'not-a-uuid',
    });
    expect(badBooking.success).toBe(false);
  });

  it('rejects unauthenticated requests to /api/v1/patients/profiles and /api/v1/appointments', async () => {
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

    const patientsRes = await request(app).get('/api/v1/patients/profiles');
    expect(patientsRes.status).toBe(401);

    const apptsRes = await request(app).get('/api/v1/appointments');
    expect(apptsRes.status).toBe(401);
  });
});
