import { parseApiEnv } from '@medislot/config';
import {
  auditLogs,
  branchDepartments,
  branchHolidays,
  closeDatabaseClient,
  createDatabaseClient,
  departmentCatalog,
  doctorBranchAssignments,
  doctorProfiles,
  doctorScheduleExceptions,
  doctorSchedules,
  hospitalBranches,
  hospitalDepartments,
  hospitals,
  hospitalVerificationEvents,
  patientProfiles,
  staffInvitations,
  staffMemberships,
  tokenFeePolicies,
  userActiveContexts,
  users,
  type DatabaseClient,
} from '@medislot/database';
import { inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type { FirebaseTokenVerifier, VerifiedFirebaseIdentity } from '../auth/token-verifier.js';
import { AppError } from '../middleware/error-handler.js';

const shouldRunLiveM3Tests =
  Boolean(process.env.DATABASE_URL) && process.env.RUN_LIVE_DB_TESTS === 'true';

describe.runIf(shouldRunLiveM3Tests)(
  'M3 Complete Hospital Onboarding, Verification & Management (Live PostgreSQL)',
  () => {
    let client: DatabaseClient;
    const runSuffix = Date.now().toString(36);

    const createdUserIds: string[] = [];
    const createdHospitalIds: string[] = [];
    const createdCatalogIds: string[] = [];
    const createdPolicyIds: string[] = [];

    const mockTokens: Record<string, VerifiedFirebaseIdentity> = {
      'tok-super': {
        uid: `m3-super-${runSuffix}`,
        email: `super-${runSuffix}@medislot.test`,
        emailVerified: true,
        phoneNumber: null,
        displayName: 'Platform Super Admin',
        photoUrl: null,
        signInProvider: 'google.com',
      },
      'tok-applicant-a': {
        uid: `m3-app-a-${runSuffix}`,
        email: `appa-${runSuffix}@medislot.test`,
        emailVerified: true,
        phoneNumber: '+919800011101',
        displayName: 'Applicant Alpha',
        photoUrl: null,
        signInProvider: 'google.com',
      },
      'tok-admin-a': {
        uid: `m3-admin-a-${runSuffix}`,
        email: `admina-${runSuffix}@medislot.test`,
        emailVerified: true,
        phoneNumber: '+919800011102',
        displayName: 'Admin Alpha',
        photoUrl: null,
        signInProvider: 'google.com',
      },
      'tok-manager-a': {
        uid: `m3-mgr-a-${runSuffix}`,
        email: `mgra-${runSuffix}@medislot.test`,
        emailVerified: true,
        phoneNumber: '+919800011103',
        displayName: 'Manager Alpha',
        photoUrl: null,
        signInProvider: 'google.com',
      },
      'tok-admin-b': {
        uid: `m3-admin-b-${runSuffix}`,
        email: `adminb-${runSuffix}@medislot.test`,
        emailVerified: true,
        phoneNumber: '+919800011104',
        displayName: 'Admin Beta',
        photoUrl: null,
        signInProvider: 'google.com',
      },
      'tok-patient': {
        uid: `m3-pat-${runSuffix}`,
        email: `pat-${runSuffix}@medislot.test`,
        emailVerified: true,
        phoneNumber: '+919800011105',
        displayName: 'Patient User',
        photoUrl: null,
        signInProvider: 'phone',
      },
    };

    const verifier: FirebaseTokenVerifier = {
      isConfigured: true,
      async verifyIdToken(token: string) {
        const identity = mockTokens[token];
        if (!identity) {
          throw new AppError(401, 'UNAUTHORIZED', 'Invalid token');
        }
        return identity;
      },
    };

    let app: ReturnType<typeof createApp>['app'];

    beforeAll(async () => {
      client = createDatabaseClient(process.env.DATABASE_URL!, { maxConnections: 5 });
      const env = parseApiEnv({
        NODE_ENV: 'test',
        API_PORT: '4015',
        API_PREFIX: '/api/v1',
        LOG_LEVEL: 'error',
        DATABASE_URL: process.env.DATABASE_URL,
      });

      const created = createApp(env, { databaseClient: client, tokenVerifier: verifier });
      app = created.app;

      // Seed Platform Super Admin + Patient + Users
      const [superUser] = await client.db
        .insert(users)
        .values({
          firebaseUid: mockTokens['tok-super']!.uid,
          email: mockTokens['tok-super']!.email,
          emailVerified: true,
          displayName: 'Platform Super Admin',
          isPlatformSuperAdmin: true,
        })
        .returning();
      createdUserIds.push(superUser!.id);

      const [patUser] = await client.db
        .insert(users)
        .values({
          firebaseUid: mockTokens['tok-patient']!.uid,
          email: mockTokens['tok-patient']!.email,
          emailVerified: true,
          phoneNumber: mockTokens['tok-patient']!.phoneNumber,
          displayName: 'Patient User',
        })
        .returning();
      createdUserIds.push(patUser!.id);

      await client.db.insert(patientProfiles).values({
        userId: patUser!.id,
        fullName: 'Patient User',
        isPrimaryProfile: true,
      });

      for (const key of [
        'tok-applicant-a',
        'tok-admin-a',
        'tok-manager-a',
        'tok-admin-b',
      ] as const) {
        const id = mockTokens[key]!;
        const [u] = await client.db
          .insert(users)
          .values({
            firebaseUid: id.uid,
            email: id.email,
            emailVerified: true,
            phoneNumber: id.phoneNumber,
            displayName: id.displayName!,
          })
          .returning();
        createdUserIds.push(u!.id);
      }
    });

    afterAll(async () => {
      if (!client) return;
      const { db } = client;

      try {
        if (createdHospitalIds.length > 0) {
          await db
            .delete(userActiveContexts)
            .where(inArray(userActiveContexts.hospitalId, createdHospitalIds));
          await db
            .delete(doctorScheduleExceptions)
            .where(inArray(doctorScheduleExceptions.hospitalId, createdHospitalIds));
          await db
            .delete(doctorSchedules)
            .where(inArray(doctorSchedules.hospitalId, createdHospitalIds));
          await db
            .delete(doctorBranchAssignments)
            .where(inArray(doctorBranchAssignments.hospitalId, createdHospitalIds));
          await db
            .delete(branchDepartments)
            .where(inArray(branchDepartments.hospitalId, createdHospitalIds));
          await db
            .delete(hospitalDepartments)
            .where(inArray(hospitalDepartments.hospitalId, createdHospitalIds));
          await db
            .delete(branchHolidays)
            .where(inArray(branchHolidays.hospitalId, createdHospitalIds));
          await db
            .delete(staffInvitations)
            .where(inArray(staffInvitations.hospitalId, createdHospitalIds));
          await db
            .delete(staffMemberships)
            .where(inArray(staffMemberships.hospitalId, createdHospitalIds));
          await db
            .delete(hospitalVerificationEvents)
            .where(inArray(hospitalVerificationEvents.hospitalId, createdHospitalIds));
          await db
            .delete(tokenFeePolicies)
            .where(inArray(tokenFeePolicies.hospitalId, createdHospitalIds));
          await db.delete(auditLogs).where(inArray(auditLogs.hospitalId, createdHospitalIds));
          await db
            .delete(hospitalBranches)
            .where(inArray(hospitalBranches.hospitalId, createdHospitalIds));
          await db.delete(hospitals).where(inArray(hospitals.id, createdHospitalIds));
        }

        if (createdPolicyIds.length > 0) {
          await db.delete(tokenFeePolicies).where(inArray(tokenFeePolicies.id, createdPolicyIds));
        }
        if (createdCatalogIds.length > 0) {
          await db
            .delete(departmentCatalog)
            .where(inArray(departmentCatalog.id, createdCatalogIds));
        }

        if (createdUserIds.length > 0) {
          await db.delete(auditLogs).where(inArray(auditLogs.actorUserId, createdUserIds));
          await db.delete(patientProfiles).where(inArray(patientProfiles.userId, createdUserIds));
          await db.delete(doctorProfiles).where(inArray(doctorProfiles.userId, createdUserIds));
          await db.delete(users).where(inArray(users.id, createdUserIds));
        }
      } finally {
        await closeDatabaseClient(client);
      }
    });

    it('runs complete M3 lifecycle & enforces RBAC, cross-tenant isolation, schedule overlaps, and fee separation', async () => {
      // 1. Hospital Registration (Draft -> Duplicate Rejection -> Submit)
      const draftRes = await request(app)
        .post('/api/v1/onboarding/hospitals')
        .set('Authorization', 'Bearer tok-applicant-a')
        .send({
          name: `Sunrise Heart Care ${runSuffix}`,
          slug: `sunrise-heart-${runSuffix}`,
          registrationNumber: `KA-MED-${runSuffix}`,
          contactEmail: `contact-${runSuffix}@sunrise.test`,
          contactPhone: '+919876543210',
          address: '42 MG Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560001',
          authorizedRepresentative: {
            name: 'Dr. Kavya',
            designation: 'Director',
            email: `kavya-${runSuffix}@sunrise.test`,
            phoneNumber: '+919876500001',
          },
          supportingDocuments: [],
          submitImmediately: false,
        });
      expect(draftRes.status).toBe(201);
      const hospitalAId = draftRes.body.data.id as string;
      createdHospitalIds.push(hospitalAId);
      expect(draftRes.body.data.verificationStatus).toBe('PENDING');

      // Duplicate normalized registration number rejected with 409
      const dupRes = await request(app)
        .post('/api/v1/onboarding/hospitals')
        .set('Authorization', 'Bearer tok-applicant-a')
        .send({
          name: `Duplicate Care ${runSuffix}`,
          slug: `dup-care-${runSuffix}`,
          registrationNumber: `  ka-med-${runSuffix} `,
          contactEmail: `dup-${runSuffix}@sunrise.test`,
          contactPhone: '+919876543210',
          address: '42 MG Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560001',
          authorizedRepresentative: {
            name: 'Dr. Kavya',
            designation: 'Director',
            email: `kavya-${runSuffix}@sunrise.test`,
            phoneNumber: '+919876500001',
          },
          supportingDocuments: [],
        });
      expect(dupRes.status).toBe(409);

      // Cannot submit without supporting documents
      const emptySubmit = await request(app)
        .post(`/api/v1/onboarding/hospitals/${hospitalAId}/submit`)
        .set('Authorization', 'Bearer tok-applicant-a');
      expect(emptySubmit.status).toBe(400);

      // Attach doc & submit
      await request(app)
        .patch(`/api/v1/onboarding/hospitals/${hospitalAId}`)
        .set('Authorization', 'Bearer tok-applicant-a')
        .send({
          supportingDocuments: [
            {
              documentType: 'LICENSE',
              fileName: 'license.pdf',
              documentUrl: 'https://docs.medislot.test/license.pdf',
              uploadedAt: new Date().toISOString(),
            },
          ],
        });

      const submitted = await request(app)
        .post(`/api/v1/onboarding/hospitals/${hospitalAId}/submit`)
        .set('Authorization', 'Bearer tok-applicant-a');
      expect(submitted.status).toBe(200);
      expect(submitted.body.data.applicationStatus).toBe('SUBMITTED');

      // Patient and Applicant CANNOT approve hospital
      expect(
        (
          await request(app)
            .post(`/api/v1/admin/hospitals/${hospitalAId}/approve`)
            .set('Authorization', 'Bearer tok-patient')
            .send({ reason: 'Self approve' })
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .post(`/api/v1/admin/hospitals/${hospitalAId}/approve`)
            .set('Authorization', 'Bearer tok-applicant-a')
            .send({ reason: 'Self approve' })
        ).status,
      ).toBe(403);

      // 2. Super Admin approves Hospital A & creates Hospital B (which will stay rejected)
      const approveRes = await request(app)
        .post(`/api/v1/admin/hospitals/${hospitalAId}/approve`)
        .set('Authorization', 'Bearer tok-super')
        .send({ reason: 'Verified registration documents', activateOperations: true });
      expect(approveRes.status).toBe(200);
      expect(approveRes.body.data.verificationStatus).toBe('APPROVED');

      const hospBRes = await request(app)
        .post('/api/v1/onboarding/hospitals')
        .set('Authorization', 'Bearer tok-admin-b')
        .send({
          name: `Beta Clinic ${runSuffix}`,
          slug: `beta-clinic-${runSuffix}`,
          registrationNumber: `TN-MED-${runSuffix}`,
          contactEmail: `beta-${runSuffix}@medislot.test`,
          contactPhone: '+919876543211',
          address: '10 Anna Salai',
          city: 'Chennai',
          state: 'Tamil Nadu',
          postalCode: '600002',
          authorizedRepresentative: {
            name: 'Dr. B',
            designation: 'Admin',
            email: `adminb-${runSuffix}@medislot.test`,
            phoneNumber: '+919800011104',
          },
          supportingDocuments: [
            {
              documentType: 'LICENSE',
              fileName: 'b.pdf',
              documentUrl: 'https://docs.medislot.test/b.pdf',
              uploadedAt: new Date().toISOString(),
            },
          ],
          submitImmediately: true,
        });
      const hospitalBId = hospBRes.body.data.id as string;
      createdHospitalIds.push(hospitalBId);

      // Approve Hospital B too so we can test cross-tenant rejection between two active hospitals
      await request(app)
        .post(`/api/v1/admin/hospitals/${hospitalBId}/approve`)
        .set('Authorization', 'Bearer tok-super')
        .send({ reason: 'Approved B', activateOperations: true });

      // 3. Provision Initial Hospital Admin A via One-Time Invitation + Accept
      const invAdminRes = await request(app)
        .post(`/api/v1/admin/hospitals/${hospitalAId}/provision-admin`)
        .set('Authorization', 'Bearer tok-super')
        .send({
          mode: 'INVITATION',
          email: mockTokens['tok-admin-a']!.email,
        });
      expect(invAdminRes.status).toBe(201);
      const adminToken = invAdminRes.body.data.oneTimeToken as string;

      const acceptAdminRes = await request(app)
        .post('/api/v1/invitations/accept')
        .set('Authorization', 'Bearer tok-admin-a')
        .send({ invitationToken: adminToken });
      expect(acceptAdminRes.status).toBe(200);
      expect(acceptAdminRes.body.data.role).toBe('HOSPITAL_ADMIN');

      // Direct provision Hospital Admin B
      await request(app)
        .post(`/api/v1/admin/hospitals/${hospitalBId}/provision-admin`)
        .set('Authorization', 'Bearer tok-super')
        .send({
          mode: 'DIRECT_OR_PREPROVISION',
          email: mockTokens['tok-admin-b']!.email,
        });

      // 4. Hospital Admin A invites Hospital Manager A
      const invMgrRes = await request(app)
        .post(`/api/v1/hospitals/${hospitalAId}/staff/invitations`)
        .set('Authorization', 'Bearer tok-admin-a')
        .send({
          role: 'HOSPITAL_MANAGER',
          email: undefined,
          invitedEmail: mockTokens['tok-manager-a']!.email,
        });
      expect(invMgrRes.status).toBe(201);

      await request(app)
        .post('/api/v1/invitations/accept')
        .set('Authorization', 'Bearer tok-manager-a')
        .send({ invitationToken: invMgrRes.body.data.oneTimeToken });

      // SECURITY: Hospital Manager CANNOT invite staff or change roles
      const mgrInviteAttempt = await request(app)
        .post(`/api/v1/hospitals/${hospitalAId}/staff/invitations`)
        .set('Authorization', 'Bearer tok-manager-a')
        .send({
          role: 'RECEPTIONIST',
          invitedEmail: `rec-${runSuffix}@medislot.test`,
        });
      expect(mgrInviteAttempt.status).toBe(403);

      // SECURITY: Patient CANNOT access hospital management APIs
      expect(
        (
          await request(app)
            .get(`/api/v1/hospitals/${hospitalAId}/branches`)
            .set('Authorization', 'Bearer tok-patient')
        ).status,
      ).toBe(403);

      // SECURITY: Hospital Admin A CANNOT access Hospital B
      const crossTenant = await request(app)
        .get(`/api/v1/hospitals/${hospitalBId}/branches`)
        .set('Authorization', 'Bearer tok-admin-a');
      expect(crossTenant.status).toBe(403);
      expect(crossTenant.body.error.code).toBe('TENANT_ISOLATION_VIOLATION');

      // 5. Branch, Holiday, Department Catalog & Branch Availability
      const branchRes = await request(app)
        .post(`/api/v1/hospitals/${hospitalAId}/branches`)
        .set('Authorization', 'Bearer tok-admin-a')
        .send({
          name: 'Indiranagar Branch',
          branchCode: 'INDIRA',
          address: '100 Feet Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560038',
          contactPhone: '+919876543299',
        });
      expect(branchRes.status).toBe(201);
      const branchAId = branchRes.body.data.id as string;

      const holidayRes = await request(app)
        .post(`/api/v1/hospitals/${hospitalAId}/branches/${branchAId}/holidays`)
        .set('Authorization', 'Bearer tok-manager-a')
        .send({ holidayDate: '2026-10-02', name: 'Gandhi Jayanti', isFullDay: true });
      expect(holidayRes.status).toBe(201);

      const catRes = await request(app)
        .post('/api/v1/admin/department-catalog')
        .set('Authorization', 'Bearer tok-super')
        .send({
          code: `CARDIO_${runSuffix.toUpperCase()}`,
          name: 'Cardiology',
        });
      expect(catRes.status).toBe(201);
      createdCatalogIds.push(catRes.body.data.id);

      const deptRes = await request(app)
        .post(`/api/v1/hospitals/${hospitalAId}/departments`)
        .set('Authorization', 'Bearer tok-admin-a')
        .send({
          catalogDepartmentId: catRes.body.data.id,
          code: 'CARDIO',
          name: 'Cardiology Dept',
        });
      expect(deptRes.status).toBe(201);
      const deptAId = deptRes.body.data.id as string;

      const availRes = await request(app)
        .put(`/api/v1/hospitals/${hospitalAId}/branches/${branchAId}/departments/${deptAId}`)
        .set('Authorization', 'Bearer tok-manager-a')
        .send({ isAvailable: true });
      expect(availRes.status).toBe(200);

      // 6. Doctor Creation, Consultation Fee & Overlapping Schedule Rejection
      const docEmail = `dr.heart.${runSuffix}@medislot.test`;
      const docRes = await request(app)
        .post(`/api/v1/hospitals/${hospitalAId}/doctors`)
        .set('Authorization', 'Bearer tok-admin-a')
        .send({
          fullName: 'Dr. Arjun Rao',
          registrationNumber: `KMC-${runSuffix}`,
          qualifications: ['MBBS', 'DM'],
          specialties: ['Cardiology'],
          experienceYears: 10,
          contactEmail: docEmail,
          branchId: branchAId,
          hospitalDepartmentId: deptAId,
          consultationFeePaise: 50000,
        });
      expect(docRes.status).toBe(201);
      const assignmentId = docRes.body.data.assignment.id as string;
      const docUserId = docRes.body.data.doctor.userId as string;
      createdUserIds.push(docUserId);

      const sched1 = await request(app)
        .post(`/api/v1/hospitals/${hospitalAId}/doctors/assignments/${assignmentId}/schedules`)
        .set('Authorization', 'Bearer tok-manager-a')
        .send({
          dayOfWeek: 1,
          startTime: '09:00',
          endTime: '13:00',
          breaks: [{ startTime: '11:00', endTime: '11:15' }],
        });
      expect(sched1.status).toBe(201);

      // Overlapping schedule on same day rejected with 409
      const schedOverlap = await request(app)
        .post(`/api/v1/hospitals/${hospitalAId}/doctors/assignments/${assignmentId}/schedules`)
        .set('Authorization', 'Bearer tok-manager-a')
        .send({
          dayOfWeek: 1,
          startTime: '12:00',
          endTime: '16:00',
        });
      expect(schedOverlap.status).toBe(409);

      // 7. Token Booking Fee Policy (Super Admin only) + Fee Separation
      const tokenPolicyRes = await request(app)
        .post('/api/v1/admin/token-fee-policies')
        .set('Authorization', 'Bearer tok-super')
        .send({
          hospitalId: hospitalAId,
          policyName: 'Sunrise Token Booking Fee',
          tokenBookingFeePaise: 3000,
        });
      expect(tokenPolicyRes.status).toBe(201);
      createdPolicyIds.push(tokenPolicyRes.body.data.id);

      const feesView = await request(app)
        .get(`/api/v1/hospitals/${hospitalAId}/fees`)
        .set('Authorization', 'Bearer tok-admin-a');
      expect(feesView.status).toBe(200);
      expect(feesView.body.data.tokenBookingFeePolicies[0].tokenBookingFeePaise).toBe(3000);
      expect(feesView.body.data.doctorConsultationFees[0].consultationFeePaise).toBe(50000);

      // 8. Self-role modification rejected & Suspended Hospital blocked from operations
      const staffList = await request(app)
        .get(`/api/v1/hospitals/${hospitalAId}/staff`)
        .set('Authorization', 'Bearer tok-admin-a');
      const ownMembership = (
        staffList.body.data as Array<{ membershipId: string; email: string }>
      ).find((m) => m.email === mockTokens['tok-admin-a']!.email);
      const selfChange = await request(app)
        .patch(`/api/v1/hospitals/${hospitalAId}/staff/${ownMembership!.membershipId}`)
        .set('Authorization', 'Bearer tok-admin-a')
        .send({ role: 'HOSPITAL_MANAGER' });
      expect(selfChange.status).toBe(403);

      // Suspend Hospital A -> branch creation blocked, then Reactivate
      await request(app)
        .post(`/api/v1/admin/hospitals/${hospitalAId}/suspend`)
        .set('Authorization', 'Bearer tok-super')
        .send({ reason: 'Compliance review' });

      const suspendedBranchAttempt = await request(app)
        .post(`/api/v1/hospitals/${hospitalAId}/branches`)
        .set('Authorization', 'Bearer tok-admin-a')
        .send({
          name: 'Blocked Branch',
          branchCode: 'BLK',
          address: '1 Test St',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560001',
          contactPhone: '+919876543288',
        });
      expect(suspendedBranchAttempt.status).toBe(403);

      const reactivateRes = await request(app)
        .post(`/api/v1/admin/hospitals/${hospitalAId}/reactivate`)
        .set('Authorization', 'Bearer tok-super')
        .send({ reason: 'Compliance passed', activateOperations: true });
      expect(reactivateRes.status).toBe(200);
      expect(reactivateRes.body.data.verificationStatus).toBe('APPROVED');

      // Audit trail verified
      const auditRes = await request(app)
        .get(`/api/v1/hospitals/${hospitalAId}/audit-logs`)
        .set('Authorization', 'Bearer tok-admin-a');
      expect(auditRes.status).toBe(200);
      expect(auditRes.body.data.length).toBeGreaterThan(0);
    }, 15_000);
  },
);
