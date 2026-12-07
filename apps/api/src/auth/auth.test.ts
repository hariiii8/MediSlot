import { parseApiEnv } from '@medislot/config';
import type { SelectedHospitalContext } from '@medislot/shared';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { AppError, createErrorHandler } from '../middleware/error-handler.js';
import {
  requireAuthentication,
  requireDoctorAccess,
  requireHospitalMembership,
  requireHospitalRole,
  requirePatientAccess,
  requirePlatformSuperAdmin,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { createLogger } from '../lib/logger.js';
import type {
  AuditEventInput,
  AuthRepository,
  LoadedAuthProfile,
  SyncedUserRecord,
} from './auth-repository.js';
import type { FirebaseTokenVerifier, VerifiedFirebaseIdentity } from './token-verifier.js';

/**
 * Isolated mock Firebase ID-token verifier for automated unit tests.
 * Never used in production and never performs real SMS/Google network requests.
 */
function createMockTokenVerifier(
  tokenMap: Record<string, VerifiedFirebaseIdentity | Error>,
): FirebaseTokenVerifier {
  return {
    isConfigured: true,
    async verifyIdToken(idToken: string): Promise<VerifiedFirebaseIdentity> {
      const outcome = tokenMap[idToken];
      if (!outcome) {
        throw new AppError(401, 'UNAUTHORIZED', 'Invalid authentication token');
      }
      if (outcome instanceof Error) {
        throw outcome;
      }
      return outcome;
    },
  };
}

function createInMemoryAuthRepository(initialProfiles: LoadedAuthProfile[]): {
  repository: AuthRepository;
  auditEvents: AuditEventInput[];
  usersByUid: Map<string, LoadedAuthProfile>;
} {
  const usersByUid = new Map<string, LoadedAuthProfile>();
  const usersById = new Map<string, LoadedAuthProfile>();
  const auditEvents: AuditEventInput[] = [];

  for (const profile of initialProfiles) {
    if (profile.user.firebaseUid) {
      usersByUid.set(profile.user.firebaseUid, profile);
    }
    usersById.set(profile.user.id, profile);
  }

  let seq = 1;

  const repository: AuthRepository = {
    async syncFirebaseUser(identity: VerifiedFirebaseIdentity): Promise<SyncedUserRecord> {
      const existingByUid = usersByUid.get(identity.uid);
      if (existingByUid) {
        return existingByUid.user;
      }

      if (identity.email && identity.emailVerified) {
        for (const profile of usersById.values()) {
          if (profile.user.email === identity.email.toLowerCase()) {
            if (profile.user.firebaseUid && profile.user.firebaseUid !== identity.uid) {
              throw new AppError(
                409,
                'ACCOUNT_LINKING_CONFLICT',
                'This verified email address is already associated with a different MediSlot account',
              );
            }
          }
        }
      }

      const newUser: SyncedUserRecord = {
        id: `00000000-0000-4000-8000-${String(seq++).padStart(12, '0')}`,
        firebaseUid: identity.uid,
        email: identity.emailVerified ? identity.email : null,
        emailVerified: identity.emailVerified,
        phoneNumber: identity.phoneNumber,
        displayName: identity.displayName ?? 'MediSlot User',
        avatarUrl: identity.photoUrl,
        isPlatformSuperAdmin: false,
        accountStatus: 'ACTIVE',
      };

      const createdProfile: LoadedAuthProfile = {
        user: newUser,
        staffMemberships: [],
        doctorProfile: null,
        patientProfileId: null,
        selectedContext: null,
      };

      usersByUid.set(identity.uid, createdProfile);
      usersById.set(newUser.id, createdProfile);
      return newUser;
    },

    async getUserAuthProfile(userId: string): Promise<LoadedAuthProfile | null> {
      return usersById.get(userId) ?? null;
    },

    async setActiveHospitalContext(
      userId: string,
      hospitalId: string,
      branchId: string | null,
    ): Promise<SelectedHospitalContext> {
      const existing = usersById.get(userId);
      if (!existing) {
        throw new AppError(404, 'NOT_FOUND', 'User not found');
      }

      const membership = existing.staffMemberships.find(
        (m) => m.hospitalId === hospitalId && m.membershipStatus === 'ACTIVE',
      );
      if (!membership) {
        throw new AppError(
          403,
          'TENANT_ISOLATION_VIOLATION',
          'User does not hold an active membership for this hospital context',
        );
      }

      const selected: SelectedHospitalContext = {
        hospitalId: membership.hospitalId,
        hospitalName: membership.hospitalName,
        branchId: branchId ?? membership.branchId,
        contextType: 'STAFF',
        role: membership.role,
      };

      const updated: LoadedAuthProfile = { ...existing, selectedContext: selected };
      usersById.set(userId, updated);
      if (existing.user.firebaseUid) {
        usersByUid.set(existing.user.firebaseUid, updated);
      }

      return selected;
    },

    async clearActiveHospitalContext(userId: string): Promise<void> {
      const existing = usersById.get(userId);
      if (!existing) return;
      const updated: LoadedAuthProfile = { ...existing, selectedContext: null };
      usersById.set(userId, updated);
      if (existing.user.firebaseUid) {
        usersByUid.set(existing.user.firebaseUid, updated);
      }
    },

    async writeAuditEvent(input: AuditEventInput): Promise<void> {
      auditEvents.push(input);
    },
  };

  return { repository, auditEvents, usersByUid };
}

describe('MediSlot Auth API & RBAC Authorization (Mocked Token Verifier)', () => {
  const HOSPITAL_A = '11111111-1111-4111-8111-111111111111';
  const HOSPITAL_B = '22222222-2222-4222-8222-222222222222';
  const BRANCH_A1 = '33333333-3333-4333-8333-333333333333';

  const env = parseApiEnv({
    NODE_ENV: 'test',
    API_PORT: '4010',
    API_PREFIX: '/api/v1',
    LOG_LEVEL: 'error',
  });

  const patientProfile: LoadedAuthProfile = {
    user: {
      id: 'aaaa0001-0000-4000-8000-000000000001',
      firebaseUid: 'fb-patient-1',
      email: null,
      emailVerified: false,
      phoneNumber: '+919876543210',
      displayName: 'Aarav Patient',
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      accountStatus: 'ACTIVE',
    },
    staffMemberships: [],
    doctorProfile: null,
    patientProfileId: 'bbbb0001-0000-4000-8000-000000000001',
    selectedContext: null,
  };

  const hospitalAdminProfile: LoadedAuthProfile = {
    user: {
      id: 'aaaa0002-0000-4000-8000-000000000002',
      firebaseUid: 'fb-admin-a',
      email: 'admin@hospital-a.test',
      emailVerified: true,
      phoneNumber: null,
      displayName: 'Hospital A Admin',
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      accountStatus: 'ACTIVE',
    },
    staffMemberships: [
      {
        membershipId: 'cccc0001-0000-4000-8000-000000000001',
        hospitalId: HOSPITAL_A,
        hospitalName: 'Hospital Alpha',
        branchId: null,
        role: 'HOSPITAL_ADMIN',
        membershipStatus: 'ACTIVE',
      },
    ],
    doctorProfile: null,
    patientProfileId: null,
    selectedContext: null,
  };

  const doctorProfile: LoadedAuthProfile = {
    user: {
      id: 'aaaa0003-0000-4000-8000-000000000003',
      firebaseUid: 'fb-doctor-a',
      email: 'doctor@hospital-a.test',
      emailVerified: true,
      phoneNumber: null,
      displayName: 'Dr. Meera Nair',
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      accountStatus: 'ACTIVE',
    },
    staffMemberships: [],
    doctorProfile: {
      doctorProfileId: 'dddd0001-0000-4000-8000-000000000001',
      registrationNumber: 'MCI-99881',
      professionalStatus: 'ACTIVE',
      assignments: [
        {
          assignmentId: 'eeee0001-0000-4000-8000-000000000001',
          hospitalId: HOSPITAL_A,
          hospitalName: 'Hospital Alpha',
          branchId: BRANCH_A1,
          hospitalDepartmentId: 'ffff0001-0000-4000-8000-000000000001',
          isActive: true,
        },
      ],
    },
    patientProfileId: null,
    selectedContext: null,
  };

  const superAdminProfile: LoadedAuthProfile = {
    user: {
      id: 'aaaa0004-0000-4000-8000-000000000004',
      firebaseUid: 'fb-super-admin',
      email: 'ops@medislot.test',
      emailVerified: true,
      phoneNumber: null,
      displayName: 'Platform Governance Admin',
      avatarUrl: null,
      isPlatformSuperAdmin: true,
      accountStatus: 'ACTIVE',
    },
    staffMemberships: [],
    doctorProfile: null,
    patientProfileId: null,
    selectedContext: null,
  };

  const suspendedProfile: LoadedAuthProfile = {
    user: {
      id: 'aaaa0005-0000-4000-8000-000000000005',
      firebaseUid: 'fb-suspended',
      email: 'suspended@medislot.test',
      emailVerified: true,
      phoneNumber: null,
      displayName: 'Suspended Account',
      avatarUrl: null,
      isPlatformSuperAdmin: false,
      accountStatus: 'SUSPENDED',
    },
    staffMemberships: [],
    doctorProfile: null,
    patientProfileId: null,
    selectedContext: null,
  };

  const tokenVerifier = createMockTokenVerifier({
    'token-patient': {
      uid: 'fb-patient-1',
      email: null,
      emailVerified: false,
      phoneNumber: '+919876543210',
      displayName: null,
      photoUrl: null,
      signInProvider: 'phone',
    },
    'token-admin-a': {
      uid: 'fb-admin-a',
      email: 'admin@hospital-a.test',
      emailVerified: true,
      phoneNumber: null,
      displayName: 'Hospital A Admin',
      photoUrl: null,
      signInProvider: 'google.com',
    },
    'token-doctor-a': {
      uid: 'fb-doctor-a',
      email: 'doctor@hospital-a.test',
      emailVerified: true,
      phoneNumber: null,
      displayName: 'Dr. Meera Nair',
      photoUrl: null,
      signInProvider: 'google.com',
    },
    'token-super-admin': {
      uid: 'fb-super-admin',
      email: 'ops@medislot.test',
      emailVerified: true,
      phoneNumber: null,
      displayName: 'Platform Governance Admin',
      photoUrl: null,
      signInProvider: 'google.com',
    },
    'token-suspended': {
      uid: 'fb-suspended',
      email: 'suspended@medislot.test',
      emailVerified: true,
      phoneNumber: null,
      displayName: 'Suspended Account',
      photoUrl: null,
      signInProvider: 'google.com',
    },
    'token-new-phone': {
      uid: 'fb-brand-new-phone',
      email: null,
      emailVerified: false,
      phoneNumber: '+919988776655',
      displayName: null,
      photoUrl: null,
      signInProvider: 'phone',
    },
    'token-conflict-email': {
      uid: 'fb-different-uid',
      email: 'admin@hospital-a.test',
      emailVerified: true,
      phoneNumber: null,
      displayName: 'Conflict Attacker',
      photoUrl: null,
      signInProvider: 'google.com',
    },
    'token-expired': new AppError(401, 'UNAUTHORIZED', 'Authentication token has expired'),
    'token-revoked': new AppError(401, 'UNAUTHORIZED', 'Authentication session has been revoked'),
  });

  function createTestHarness() {
    const { repository, auditEvents, usersByUid } = createInMemoryAuthRepository([
      patientProfile,
      hospitalAdminProfile,
      doctorProfile,
      superAdminProfile,
      suspendedProfile,
    ]);
    const { app } = createApp(env, {
      databaseClient: null,
      tokenVerifier,
      authRepository: repository,
    });
    return { app, repository, auditEvents, usersByUid };
  }

  it('exposes auth status publicly', async () => {
    const { app } = createTestHarness();
    const res = await request(app).get('/api/v1/auth/status');

    expect(res.status).toBe(200);
    expect(res.body.data.firebaseAdminConfigured).toBe(true);
    expect(res.body.data.supportedProviders).toEqual(['phone_otp', 'google_sign_in']);
  });

  it('rejects missing, malformed, invalid, expired, and revoked tokens', async () => {
    const { app } = createTestHarness();

    expect((await request(app).get('/api/v1/auth/me')).status).toBe(401);
    expect(
      (await request(app).get('/api/v1/auth/me').set('Authorization', 'Basic abc')).status,
    ).toBe(401);
    expect(
      (await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer bad-token')).status,
    ).toBe(401);

    const expiredRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-expired');
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.error.message).toContain('expired');

    const revokedRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-revoked');
    expect(revokedRes.status).toBe(401);
    expect(revokedRes.body.error.message).toContain('revoked');
  });

  it('rejects suspended MediSlot accounts with 403 ACCOUNT_DISABLED', async () => {
    const { app } = createTestHarness();
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-suspended');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_DISABLED');
  });

  it('synchronizes new Firebase identities once without assuming patient role or creating duplicates', async () => {
    const { app, usersByUid } = createTestHarness();
    const initialSize = usersByUid.size;

    const first = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-new-phone');
    expect(first.status).toBe(200);
    expect(first.body.data.phoneNumber).toBe('+919988776655');
    expect(first.body.data.availableRoles).toEqual([]);
    expect(usersByUid.size).toBe(initialSize + 1);

    const second = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-new-phone');
    expect(second.status).toBe(200);
    expect(second.body.data.userId).toBe(first.body.data.userId);
    expect(usersByUid.size).toBe(initialSize + 1);
  });

  it('returns 409 ACCOUNT_LINKING_CONFLICT instead of merging conflicting UIDs', async () => {
    const { app } = createTestHarness();
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-conflict-email');

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ACCOUNT_LINKING_CONFLICT');
  });

  it('validates hospital membership on POST /auth/context and clears on POST /auth/context/clear', async () => {
    const { app, auditEvents } = createTestHarness();

    const forbidden = await request(app)
      .post('/api/v1/auth/context')
      .set('Authorization', 'Bearer token-admin-a')
      .send({ hospitalId: HOSPITAL_B });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('TENANT_ISOLATION_VIOLATION');

    const selected = await request(app)
      .post('/api/v1/auth/context')
      .set('Authorization', 'Bearer token-admin-a')
      .send({ hospitalId: HOSPITAL_A });
    expect(selected.status).toBe(200);
    expect(selected.body.data.selectedContext).toEqual({
      hospitalId: HOSPITAL_A,
      hospitalName: 'Hospital Alpha',
      branchId: null,
      contextType: 'STAFF',
      role: 'HOSPITAL_ADMIN',
    });
    expect(auditEvents.some((e) => e.action === 'HOSPITAL_CONTEXT_SELECTED')).toBe(true);

    const cleared = await request(app)
      .post('/api/v1/auth/context/clear')
      .set('Authorization', 'Bearer token-admin-a');
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.selectedContext).toBeNull();
  });

  it('enforces RBAC middlewares and ignores client-supplied role or super-admin headers', async () => {
    const { repository } = createTestHarness();
    const guardApp = express();
    guardApp.use(express.json());
    const authMiddleware = requireAuthentication({ tokenVerifier, authRepository: repository });

    guardApp.get('/super-admin', authMiddleware, requirePlatformSuperAdmin, (_req, res) =>
      res.json({ ok: true }),
    );
    guardApp.get(
      '/hospitals/:hospitalId/staff',
      authMiddleware,
      requireHospitalMembership((req) => req.params.hospitalId),
      (req: AuthenticatedRequest, res) => res.json({ tenant: req.tenantContext }),
    );
    guardApp.get(
      '/hospitals/:hospitalId/billing-only',
      authMiddleware,
      requireHospitalRole(['BILLING_STAFF'], (req) => req.params.hospitalId),
      (_req, res) => res.json({ ok: true }),
    );
    guardApp.get(
      '/hospitals/:hospitalId/doctor',
      authMiddleware,
      requireDoctorAccess((req) => req.params.hospitalId),
      (_req, res) => res.json({ ok: true }),
    );
    guardApp.get(
      '/patients/:userId',
      authMiddleware,
      requirePatientAccess((req) => req.params.userId),
      (_req, res) => res.json({ ok: true }),
    );
    guardApp.use(createErrorHandler(createLogger('error')));

    // Client-spoofed super-admin headers must be ignored
    const spoofedSuperAdmin = await request(guardApp)
      .get('/super-admin')
      .set('Authorization', 'Bearer token-admin-a')
      .set('x-role', 'PLATFORM_SUPER_ADMIN')
      .set('x-is-super-admin', 'true');
    expect(spoofedSuperAdmin.status).toBe(403);

    const realSuperAdmin = await request(guardApp)
      .get('/super-admin')
      .set('Authorization', 'Bearer token-super-admin');
    expect(realSuperAdmin.status).toBe(200);

    // Cross-hospital access rejected even for Hospital Admin
    const crossTenant = await request(guardApp)
      .get(`/hospitals/${HOSPITAL_B}/staff`)
      .set('Authorization', 'Bearer token-admin-a');
    expect(crossTenant.status).toBe(403);
    expect(crossTenant.body.error.code).toBe('TENANT_ISOLATION_VIOLATION');

    const ownHospital = await request(guardApp)
      .get(`/hospitals/${HOSPITAL_A}/staff`)
      .set('Authorization', 'Bearer token-admin-a');
    expect(ownHospital.status).toBe(200);
    expect(ownHospital.body.tenant.hospitalId).toBe(HOSPITAL_A);

    // Role restriction: HOSPITAL_ADMIN is not BILLING_STAFF
    const wrongRole = await request(guardApp)
      .get(`/hospitals/${HOSPITAL_A}/billing-only`)
      .set('Authorization', 'Bearer token-admin-a');
    expect(wrongRole.status).toBe(403);

    // Doctor assignment enforcement across hospitals
    expect(
      (
        await request(guardApp)
          .get(`/hospitals/${HOSPITAL_A}/doctor`)
          .set('Authorization', 'Bearer token-doctor-a')
      ).status,
    ).toBe(200);
    expect(
      (
        await request(guardApp)
          .get(`/hospitals/${HOSPITAL_B}/doctor`)
          .set('Authorization', 'Bearer token-doctor-a')
      ).status,
    ).toBe(403);

    // Patient access enforcement
    expect(
      (
        await request(guardApp)
          .get(`/patients/${patientProfile.user.id}`)
          .set('Authorization', 'Bearer token-patient')
      ).status,
    ).toBe(200);
    expect(
      (
        await request(guardApp)
          .get(`/patients/${hospitalAdminProfile.user.id}`)
          .set('Authorization', 'Bearer token-patient')
      ).status,
    ).toBe(403);
    expect(
      (
        await request(guardApp)
          .get(`/patients/${patientProfile.user.id}`)
          .set('Authorization', 'Bearer token-admin-a')
      ).status,
    ).toBe(403);
  });
});
