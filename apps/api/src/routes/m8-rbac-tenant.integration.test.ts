import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  createDatabaseClient,
  hospitalBranches,
  hospitals,
  staffMemberships,
  userActiveContexts,
  users,
} from '@medislot/database';

import { createApp } from '../app.js';

const RUN_LIVE = process.env.RUN_LIVE_DB_TESTS === 'true' && Boolean(process.env.DATABASE_URL);

vi.mock('../auth/firebase-admin.js', () => ({
  verifyFirebaseIdToken: vi.fn(async (token: string) => {
    if (!token.startsWith('mock-uid:')) {
      throw new Error('Invalid token');
    }
    const uid = token.replace('mock-uid:', '');
    return {
      uid,
      email: `${uid}@medislot.test`,
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    };
  }),
  getFirebaseAuth: vi.fn(),
}));

describe.skipIf(!RUN_LIVE)('M8 Scenarios G & I: Tenant Isolation and Authenticated RBAC', () => {
  const client = RUN_LIVE ? createDatabaseClient(process.env.DATABASE_URL!) : null;
  const db = client?.db;
  const app = RUN_LIVE
    ? createApp(
        {
          NODE_ENV: 'test',
          PORT: 4000,
          HOST: '127.0.0.1',
          LOG_LEVEL: 'silent',
          API_PREFIX: '/api/v1',
          CORS_ORIGIN: 'http://localhost:5173',
          DATABASE_URL: process.env.DATABASE_URL,
        },
        {
          databaseClient: client!,
          tokenVerifier: {
            verifyIdToken: async (token: string) => {
              if (!token.startsWith('mock-uid:')) {
                throw new Error('Invalid token');
              }
              const uid = token.replace('mock-uid:', '');
              return {
                uid,
                email: `${uid}@medislot.test`,
                emailVerified: true,
                signInProvider: 'google.com',
              };
            },
          },
        },
      ).app
    : null;

  const suffix = `m8_rbac_${Date.now().toString(36)}`;
  let hospitalAId = '';
  let hospitalBId = '';
  let branchAId = '';
  let branchBId = '';

  const roleUsers: Record<string, { id: string; uid: string }> = {};

  beforeAll(async () => {
    if (!db) return;

    const [hA] = await db
      .insert(hospitals)
      .values({
        name: `M8 Hosp A ${suffix}`,
        slug: `m8-hosp-a-${suffix}`,
        registrationNumber: `M8-REGA-${suffix}`,
        hospitalType: 'MULTI_SPECIALTY',
        contactEmail: `ha-${suffix}@hosp.test`,
        contactPhone: '+919876543211',
        address: '101 Alpha St',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
        verificationStatus: 'APPROVED',
        operationalStatus: 'ACTIVE',
      })
      .returning({ id: hospitals.id });
    hospitalAId = hA!.id;

    const [hB] = await db
      .insert(hospitals)
      .values({
        name: `M8 Hosp B ${suffix}`,
        slug: `m8-hosp-b-${suffix}`,
        registrationNumber: `M8-REGB-${suffix}`,
        hospitalType: 'MULTI_SPECIALTY',
        contactEmail: `hb-${suffix}@hosp.test`,
        contactPhone: '+919876543212',
        address: '202 Beta St',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560002',
        verificationStatus: 'APPROVED',
        operationalStatus: 'ACTIVE',
      })
      .returning({ id: hospitals.id });
    hospitalBId = hB!.id;

    const [bA] = await db
      .insert(hospitalBranches)
      .values({
        hospitalId: hospitalAId,
        name: 'Branch A',
        branchCode: 'BRA',
        contactPhone: '+919876543211',
        address: '101 Alpha St',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
        isMainBranch: true,
      })
      .returning({ id: hospitalBranches.id });
    branchAId = bA!.id;

    const [bB] = await db
      .insert(hospitalBranches)
      .values({
        hospitalId: hospitalBId,
        name: 'Branch B',
        branchCode: 'BRB',
        contactPhone: '+919876543212',
        address: '202 Beta St',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560002',
        isMainBranch: true,
      })
      .returning({ id: hospitalBranches.id });
    branchBId = bB!.id;

    const roles = [
      'PATIENT',
      'DOCTOR',
      'RECEPTIONIST',
      'QUEUE_MANAGER',
      'BILLING_STAFF',
      'HOSPITAL_MANAGER',
      'HOSPITAL_ADMIN',
      'PLATFORM_SUPER_ADMIN',
    ] as const;

    for (const role of roles) {
      const uid = `${role.toLowerCase()}-${suffix}`;
      const [u] = await db
        .insert(users)
        .values({
          firebaseUid: uid,
          email: `${uid}@medislot.test`,
          displayName: `M8 ${role}`,
          primaryRole: role,
          isPlatformSuperAdmin: role === 'PLATFORM_SUPER_ADMIN',
        })
        .returning({ id: users.id });
      roleUsers[role] = { id: u!.id, uid };

      if (role !== 'PATIENT' && role !== 'DOCTOR' && role !== 'PLATFORM_SUPER_ADMIN') {
        await db.insert(staffMemberships).values({
          userId: u!.id,
          hospitalId: hospitalAId,
          branchId: branchAId,
          role,
          membershipStatus: 'ACTIVE',
        });

        await db.insert(userActiveContexts).values({
          userId: u!.id,
          activeRole: role,
          hospitalId: hospitalAId,
          branchId: branchAId,
        });
      }
    }
  });

  afterAll(async () => {
    if (!db || !client) return;
    await db.delete(staffMemberships).where(eq(staffMemberships.hospitalId, hospitalAId));
    for (const u of Object.values(roleUsers)) {
      await db.delete(userActiveContexts).where(eq(userActiveContexts.userId, u.id));
      await db.delete(users).where(eq(users.id, u.id));
    }
    if (branchAId) await db.delete(hospitalBranches).where(eq(hospitalBranches.id, branchAId));
    if (branchBId) await db.delete(hospitalBranches).where(eq(hospitalBranches.id, branchBId));
    if (hospitalAId) await db.delete(hospitals).where(eq(hospitals.id, hospitalAId));
    if (hospitalBId) await db.delete(hospitals).where(eq(hospitals.id, hospitalBId));
    await client.pool.end();
  });

  it('Scenario G: enforces strict tenant isolation across Hospital A and Hospital B', async () => {
    const adminAToken = `mock-uid:${roleUsers['HOSPITAL_ADMIN']!.uid}`;
    const staffAToken = `mock-uid:${roleUsers['RECEPTIONIST']!.uid}`;
    const billingAToken = `mock-uid:${roleUsers['BILLING_STAFF']!.uid}`;

    // Hospital A Admin can access Hospital A analytics, but is 403 Forbidden on Hospital B
    const ownAnalytics = await request(app!)
      .get(`/api/v1/hospitals/${hospitalAId}/analytics`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .set('x-hospital-id', hospitalAId);
    expect(ownAnalytics.status, JSON.stringify(ownAnalytics.body)).toBe(200);

    const crossHospAnalytics = await request(app!)
      .get(`/api/v1/hospitals/${hospitalBId}/analytics`)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(crossHospAnalytics.status).toBe(403);

    // Hospital A Receptionist cannot access Hospital B analytics
    const crossHospReceptionist = await request(app!)
      .get(`/api/v1/hospitals/${hospitalBId}/analytics`)
      .set('Authorization', `Bearer ${staffAToken}`);
    expect(crossHospReceptionist.status).toBe(403);

    // Hospital A Billing Staff cannot access Hospital B analytics
    const crossHospBilling = await request(app!)
      .get(`/api/v1/hospitals/${hospitalBId}/analytics`)
      .set('Authorization', `Bearer ${billingAToken}`);
    expect(crossHospBilling.status).toBe(403);
  });

  it('Scenario I: enforces authenticated RBAC across all 8 roles with 403 and 200 checks', async () => {
    const nonSuperAdmins = [
      'PATIENT',
      'DOCTOR',
      'RECEPTIONIST',
      'QUEUE_MANAGER',
      'BILLING_STAFF',
      'HOSPITAL_MANAGER',
      'HOSPITAL_ADMIN',
    ] as const;

    for (const role of nonSuperAdmins) {
      const token = `mock-uid:${roleUsers[role]!.uid}`;
      const res = await request(app!)
        .get('/api/v1/admin/analytics')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(403);
    }

    // Platform Super Admin succeeds
    const superToken = `mock-uid:${roleUsers['PLATFORM_SUPER_ADMIN']!.uid}`;
    const superRes = await request(app!)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${superToken}`);
    expect(superRes.status).toBe(200);

    // Patient cannot access Hospital A analytics
    const patientHospRes = await request(app!)
      .get(`/api/v1/hospitals/${hospitalAId}/analytics`)
      .set('Authorization', `Bearer mock-uid:${roleUsers['PATIENT']!.uid}`);
    expect(patientHospRes.status).toBe(403);

    // Hospital Manager can access Hospital A analytics
    const hmHospRes = await request(app!)
      .get(`/api/v1/hospitals/${hospitalAId}/analytics`)
      .set('Authorization', `Bearer mock-uid:${roleUsers['HOSPITAL_MANAGER']!.uid}`)
      .set('x-hospital-id', hospitalAId);
    expect(hmHospRes.status).toBe(200);

    // Authenticated patient can access their own queue status
    const myQueueRes = await request(app!)
      .get('/api/v1/queue/my')
      .set('Authorization', `Bearer mock-uid:${roleUsers['PATIENT']!.uid}`);
    expect(myQueueRes.status).toBe(200);
    expect(Array.isArray(myQueueRes.body.data.entries)).toBe(true);
  });
});
