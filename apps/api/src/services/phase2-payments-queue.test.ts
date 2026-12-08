import request from 'supertest';
import { describe, expect, it } from 'vitest';

import {
  createPaymentOrderSchema,
  queueTransitionSchema,
  requestRefundSchema,
} from '@medislot/shared';

import { createApp } from '../app.js';

describe('Phase 2 Payments, Queue & Notifications Security', () => {
  it('validates payment order, refund, and queue transition schemas', () => {
    expect(
      createPaymentOrderSchema.safeParse({
        appointmentId: 'not-a-uuid',
        idempotencyKey: 'short',
      }).success,
    ).toBe(false);

    expect(
      requestRefundSchema.safeParse({
        paymentOrderId: '11111111-1111-4111-8111-111111111111',
        refundAmountPaise: 3000,
        reason: 'Cancelled before visit',
      }).success,
    ).toBe(true);

    expect(
      queueTransitionSchema.safeParse({
        toStatus: 'CALLED',
      }).success,
    ).toBe(true);
  });

  it('rejects unauthenticated access to Phase 2 protected routes', async () => {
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

    expect((await request(app).post('/api/v1/payments/orders').send({})).status).toBe(401);
    expect(
      (await request(app).get('/api/v1/queue/hospitals/11111111-1111-4111-8111-111111111111/board'))
        .status,
    ).toBe(401);
    expect((await request(app).get('/api/v1/notifications')).status).toBe(401);
  });
});
