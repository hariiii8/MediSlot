import { parseApiEnv } from '@medislot/config';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type {
  AuthRepository,
  LoadedAuthProfile,
  SyncedUserRecord,
} from '../auth/auth-repository.js';
import type { FirebaseTokenVerifier, VerifiedFirebaseIdentity } from '../auth/token-verifier.js';
import { AppError } from '../middleware/error-handler.js';

describe('M3 Route Authorization & Cross-Tenant Guards (Offline Unit Tests)', () => {
  const HOSPITAL_A = '11111111-1111-4111-8111-111111111111';
  const HOSPITAL_B = '22222222-2222-4222-8222-222222222222';
  const MEMBER_A = '33333333-3333-4333-8333-333333333333';

  const profiles: Record<string, LoadedAuthProfile> = {
    'uid-patient': {
      user: {
        id: 'aaaa0001-0000-4000-8000-000000000001',
        firebaseUid: 'uid-patient',
        email: 'patient@test.local',
        emailVerified: true,
        phoneNumber: '+919876543210',
        displayName: 'Patient',
        avatarUrl: null,
        isPlatformSuperAdmin: false,
        accountStatus: 'ACTIVE',
      },
      staffMemberships: [],
      doctorProfile: null,
      patientProfileId: 'bbbb0001-0000-4000-8000-000000000001',
      selectedContext: null,
    },
    'uid-admin-a': {
      user: {
        id: 'aaaa0002-0000-4000-8000-000000000002',
        firebaseUid: 'uid-admin-a',
        email: 'admin-a@test.local',
        emailVerified: true,
        phoneNumber: null,
        displayName: 'Admin A',
        avatarUrl: null,
        isPlatformSuperAdmin: false,
        accountStatus: 'ACTIVE',
      },
      staffMemberships: [
        {
          membershipId: 'cccc0001-0000-4000-8000-000000000001',
          hospitalId: HOSPITAL_A,
          hospitalName: 'Hospital A',
          branchId: null,
          role: 'HOSPITAL_ADMIN',
          membershipStatus: 'ACTIVE',
        },
      ],
      doctorProfile: null,
      patientProfileId: null,
      selectedContext: null,
    },
    'uid-manager-a': {
      user: {
        id: 'aaaa0003-0000-4000-8000-000000000003',
        firebaseUid: 'uid-manager-a',
        email: 'mgr-a@test.local',
        emailVerified: true,
        phoneNumber: null,
        displayName: 'Manager A',
        avatarUrl: null,
        isPlatformSuperAdmin: false,
        accountStatus: 'ACTIVE',
      },
      staffMemberships: [
        {
          membershipId: 'cccc0002-0000-4000-8000-000000000002',
          hospitalId: HOSPITAL_A,
          hospitalName: 'Hospital A',
          branchId: null,
          role: 'HOSPITAL_MANAGER',
          membershipStatus: 'ACTIVE',
        },
      ],
      doctorProfile: null,
      patientProfileId: null,
      selectedContext: null,
    },
  };

  const verifier: FirebaseTokenVerifier = {
    isConfigured: true,
    async verifyIdToken(token: string): Promise<VerifiedFirebaseIdentity> {
      const profile = profiles[token];
      if (!profile) {
        throw new AppError(401, 'UNAUTHORIZED', 'Invalid token');
      }
      return {
        uid: token,
        email: profile.user.email,
        emailVerified: profile.user.emailVerified,
        phoneNumber: profile.user.phoneNumber,
        displayName: profile.user.displayName,
        photoUrl: null,
        signInProvider: 'google.com',
      };
    },
  };

  const authRepository: AuthRepository = {
    async syncFirebaseUser(identity): Promise<SyncedUserRecord> {
      return profiles[identity.uid]!.user;
    },
    async getUserAuthProfile(userId: string) {
      return Object.values(profiles).find((p) => p.user.id === userId) ?? null;
    },
    async setActiveHospitalContext() {
      throw new Error('Not used');
    },
    async clearActiveHospitalContext() {},
    async writeAuditEvent() {},
  };

  const env = parseApiEnv({
    NODE_ENV: 'test',
    API_PORT: '4016',
    API_PREFIX: '/api/v1',
    LOG_LEVEL: 'error',
  });
  const { app } = createApp(env, {
    databaseClient: null,
    tokenVerifier: verifier,
    authRepository,
  });

  it('denies patients from accessing Super Admin and Hospital Management endpoints', async () => {
    expect(
      (await request(app).get('/api/v1/admin/overview').set('Authorization', 'Bearer uid-patient'))
        .status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/v1/hospitals/${HOSPITAL_A}/branches`)
          .set('Authorization', 'Bearer uid-patient')
      ).status,
    ).toBe(403);
  });

  it('denies Hospital Admin from Super Admin endpoints and cross-tenant hospitals', async () => {
    expect(
      (
        await request(app)
          .post(`/api/v1/admin/hospitals/${HOSPITAL_A}/approve`)
          .set('Authorization', 'Bearer uid-admin-a')
          .send({ reason: 'Self approve' })
      ).status,
    ).toBe(403);

    const crossTenant = await request(app)
      .get(`/api/v1/hospitals/${HOSPITAL_B}/branches`)
      .set('Authorization', 'Bearer uid-admin-a');
    expect(crossTenant.status).toBe(403);
    expect(crossTenant.body.error.code).toBe('TENANT_ISOLATION_VIOLATION');
  });

  it('restricts Hospital Manager from staff role changes, settings, and hospital audit logs', async () => {
    expect(
      (
        await request(app)
          .patch(`/api/v1/hospitals/${HOSPITAL_A}/settings`)
          .set('Authorization', 'Bearer uid-manager-a')
          .send({ operationalStatus: 'ACTIVE' })
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app)
          .post(`/api/v1/hospitals/${HOSPITAL_A}/staff/invitations`)
          .set('Authorization', 'Bearer uid-manager-a')
          .send({ role: 'RECEPTIONIST', invitedEmail: 'rec@test.local' })
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app)
          .patch(`/api/v1/hospitals/${HOSPITAL_A}/staff/${MEMBER_A}`)
          .set('Authorization', 'Bearer uid-manager-a')
          .send({ role: 'HOSPITAL_ADMIN' })
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app)
          .get(`/api/v1/hospitals/${HOSPITAL_A}/audit-logs`)
          .set('Authorization', 'Bearer uid-manager-a')
      ).status,
    ).toBe(403);
  });
});
