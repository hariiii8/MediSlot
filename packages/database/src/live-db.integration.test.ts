import { getMediSlotCheckoutAmountInPaise } from '@medislot/shared';
import { inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDatabaseClient, createDatabaseClient, type DatabaseClient } from './client.js';
import {
  auditLogs,
  branchDepartments,
  departmentCatalog,
  doctorBranchAssignments,
  doctorProfiles,
  hospitalBranches,
  hospitalDepartments,
  hospitals,
  patientProfiles,
  staffMemberships,
  tokenFeePolicies,
  users,
} from './schema/index.js';
import {
  appendAuditLog,
  assertTenantOwnership,
  createHospitalScopedQueries,
  TenantIsolationError,
} from './tenant.js';

const shouldRunLiveDbTests =
  Boolean(process.env.DATABASE_URL) && process.env.RUN_LIVE_DB_TESTS === 'true';

describe.runIf(shouldRunLiveDbTests)('MediSlot Live PostgreSQL Integration Tests', () => {
  let client: DatabaseClient;

  const runSuffix = Date.now().toString(36);
  const createdUserIds: string[] = [];
  const createdPatientIds: string[] = [];
  const createdHospitalIds: string[] = [];
  const createdBranchIds: string[] = [];
  const createdCatalogIds: string[] = [];
  const createdHospitalDeptIds: string[] = [];
  const createdBranchDeptIds: string[] = [];
  const createdDoctorIds: string[] = [];
  const createdDoctorAssignIds: string[] = [];
  const createdStaffIds: string[] = [];
  const createdPolicyIds: string[] = [];
  const createdAuditIds: string[] = [];

  beforeAll(() => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('DATABASE_URL is required for live DB tests');
    }
    client = createDatabaseClient(databaseUrl, { maxConnections: 5 });
  });

  afterAll(async () => {
    if (!client) return;
    const { db } = client;

    try {
      if (createdAuditIds.length > 0) {
        await db.delete(auditLogs).where(inArray(auditLogs.id, createdAuditIds));
      }
      if (createdPolicyIds.length > 0) {
        await db.delete(tokenFeePolicies).where(inArray(tokenFeePolicies.id, createdPolicyIds));
      }
      if (createdStaffIds.length > 0) {
        await db.delete(staffMemberships).where(inArray(staffMemberships.id, createdStaffIds));
      }
      if (createdDoctorAssignIds.length > 0) {
        await db
          .delete(doctorBranchAssignments)
          .where(inArray(doctorBranchAssignments.id, createdDoctorAssignIds));
      }
      if (createdDoctorIds.length > 0) {
        await db.delete(doctorProfiles).where(inArray(doctorProfiles.id, createdDoctorIds));
      }
      if (createdBranchDeptIds.length > 0) {
        await db
          .delete(branchDepartments)
          .where(inArray(branchDepartments.id, createdBranchDeptIds));
      }
      if (createdHospitalDeptIds.length > 0) {
        await db
          .delete(hospitalDepartments)
          .where(inArray(hospitalDepartments.id, createdHospitalDeptIds));
      }
      if (createdCatalogIds.length > 0) {
        await db.delete(departmentCatalog).where(inArray(departmentCatalog.id, createdCatalogIds));
      }
      if (createdBranchIds.length > 0) {
        await db.delete(hospitalBranches).where(inArray(hospitalBranches.id, createdBranchIds));
      }
      if (createdHospitalIds.length > 0) {
        await db.delete(auditLogs).where(inArray(auditLogs.hospitalId, createdHospitalIds));
        await db.delete(hospitals).where(inArray(hospitals.id, createdHospitalIds));
      }
      if (createdPatientIds.length > 0) {
        await db.delete(patientProfiles).where(inArray(patientProfiles.id, createdPatientIds));
      }
      if (createdUserIds.length > 0) {
        await db.delete(users).where(inArray(users.id, createdUserIds));
      }
    } finally {
      await closeDatabaseClient(client);
    }
  });

  it('creates all core entities, enforces cross-hospital FK isolation, preserves fee separation, and records audit logs', async () => {
    const { db } = client;

    // 1. Users (Patient, Doctor, Staff Admin)
    const [patientUser] = await db
      .insert(users)
      .values({
        email: `patient-${runSuffix}@medislot.test`,
        phoneNumber: `+9190000${Math.floor(10000 + Math.random() * 89999)}`,
        displayName: 'Test Patient',
      })
      .returning();
    expect(patientUser).toBeDefined();
    createdUserIds.push(patientUser!.id);

    const [doctorUser] = await db
      .insert(users)
      .values({
        email: `doctor-${runSuffix}@medislot.test`,
        displayName: 'Dr. Test Cardiologist',
      })
      .returning();
    createdUserIds.push(doctorUser!.id);

    const [adminUser] = await db
      .insert(users)
      .values({
        email: `admin-${runSuffix}@medislot.test`,
        displayName: 'Hospital Admin User',
      })
      .returning();
    createdUserIds.push(adminUser!.id);

    // Duplicate normalized email must be rejected by unique index
    await expect(
      db.insert(users).values({
        email: `patient-${runSuffix}@medislot.test`,
        displayName: 'Duplicate Email User',
      }),
    ).rejects.toThrow();

    // 2. Patient Profile (primary + dependent)
    const [primaryPatient] = await db
      .insert(patientProfiles)
      .values({
        userId: patientUser!.id,
        fullName: 'Test Patient',
        relationshipToUser: 'SELF',
        isPrimaryProfile: true,
      })
      .returning();
    createdPatientIds.push(primaryPatient!.id);

    const [dependentPatient] = await db
      .insert(patientProfiles)
      .values({
        userId: patientUser!.id,
        fullName: 'Test Dependent',
        relationshipToUser: 'CHILD',
        isPrimaryProfile: false,
      })
      .returning();
    createdPatientIds.push(dependentPatient!.id);

    // 3. Two Hospitals (Tenant A and Tenant B)
    const [hospitalA] = await db
      .insert(hospitals)
      .values({
        name: `Hospital Alpha ${runSuffix}`,
        slug: `hospital-alpha-${runSuffix}`,
        registrationNumber: `REG-A-${runSuffix}`,
        contactEmail: `contact-a-${runSuffix}@medislot.test`,
        contactPhone: '+918011112222',
        address: '100 Health Ave',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
      })
      .returning();
    createdHospitalIds.push(hospitalA!.id);

    const [hospitalB] = await db
      .insert(hospitals)
      .values({
        name: `Hospital Beta ${runSuffix}`,
        slug: `hospital-beta-${runSuffix}`,
        registrationNumber: `REG-B-${runSuffix}`,
        contactEmail: `contact-b-${runSuffix}@medislot.test`,
        contactPhone: '+918033334444',
        address: '200 Care Rd',
        city: 'Chennai',
        state: 'Tamil Nadu',
        postalCode: '600001',
      })
      .returning();
    createdHospitalIds.push(hospitalB!.id);

    // 4. Branches for Hospital A and Hospital B
    const [branchA] = await db
      .insert(hospitalBranches)
      .values({
        hospitalId: hospitalA!.id,
        name: 'Alpha Main Branch',
        branchCode: 'MAIN',
        address: '100 Health Ave',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
        contactPhone: '+918011112223',
      })
      .returning();
    createdBranchIds.push(branchA!.id);

    const [branchB] = await db
      .insert(hospitalBranches)
      .values({
        hospitalId: hospitalB!.id,
        name: 'Beta Main Branch',
        branchCode: 'MAIN',
        address: '200 Care Rd',
        city: 'Chennai',
        state: 'Tamil Nadu',
        postalCode: '600001',
        contactPhone: '+918033334445',
      })
      .returning();
    createdBranchIds.push(branchB!.id);

    // 5. Department Catalog, Hospital Departments, and Branch Availability
    const [catalogCardio] = await db
      .insert(departmentCatalog)
      .values({
        code: `CARDIO-${runSuffix}`,
        name: 'Cardiology',
        defaultSpecialties: ['Interventional Cardiology'],
      })
      .returning();
    createdCatalogIds.push(catalogCardio!.id);

    const [deptA] = await db
      .insert(hospitalDepartments)
      .values({
        hospitalId: hospitalA!.id,
        catalogDepartmentId: catalogCardio!.id,
        code: 'CARDIO',
        name: 'Alpha Cardiology',
        specialties: ['Adult Cardiology'],
      })
      .returning();
    createdHospitalDeptIds.push(deptA!.id);

    const [deptB] = await db
      .insert(hospitalDepartments)
      .values({
        hospitalId: hospitalB!.id,
        catalogDepartmentId: catalogCardio!.id,
        code: 'CARDIO',
        name: 'Beta Cardiology',
        specialties: ['Pediatric Cardiology'],
      })
      .returning();
    createdHospitalDeptIds.push(deptB!.id);

    const [branchDeptA] = await db
      .insert(branchDepartments)
      .values({
        hospitalId: hospitalA!.id,
        branchId: branchA!.id,
        hospitalDepartmentId: deptA!.id,
      })
      .returning();
    createdBranchDeptIds.push(branchDeptA!.id);

    // 6. Doctor Profile + Branch Assignment (consultationFee = ₹500 => 50000 paise)
    const [doctorProfile] = await db
      .insert(doctorProfiles)
      .values({
        userId: doctorUser!.id,
        registrationNumber: `MCI-${runSuffix}`,
        qualifications: ['MBBS', 'MD', 'DM'],
        specialties: ['Cardiology'],
        experienceYears: 12,
      })
      .returning();
    createdDoctorIds.push(doctorProfile!.id);

    const [doctorAssignA] = await db
      .insert(doctorBranchAssignments)
      .values({
        hospitalId: hospitalA!.id,
        branchId: branchA!.id,
        hospitalDepartmentId: deptA!.id,
        doctorId: doctorProfile!.id,
        consultationFeePaise: 50000,
        consultationFeeCurrency: 'INR',
      })
      .returning();
    createdDoctorAssignIds.push(doctorAssignA!.id);

    // 7. Staff Membership
    const [staffAdminA] = await db
      .insert(staffMemberships)
      .values({
        userId: adminUser!.id,
        hospitalId: hospitalA!.id,
        branchId: branchA!.id,
        role: 'HOSPITAL_ADMIN',
        grantedByUserId: adminUser!.id,
      })
      .returning();
    createdStaffIds.push(staffAdminA!.id);

    // 8. Token Fee Policy (tokenBookingFee = ₹30 => 3000 paise)
    const [tokenPolicyA] = await db
      .insert(tokenFeePolicies)
      .values({
        hospitalId: hospitalA!.id,
        branchId: branchA!.id,
        hospitalDepartmentId: deptA!.id,
        doctorId: doctorProfile!.id,
        policyName: 'Standard Token Booking Policy',
        tokenBookingFeePaise: 3000,
        currency: 'INR',
        createdByUserId: adminUser!.id,
      })
      .returning();
    createdPolicyIds.push(tokenPolicyA!.id);

    // Verify strict fee separation (₹30 MediSlot checkout vs ₹500 hospital consultation)
    const checkoutAmount = getMediSlotCheckoutAmountInPaise({
      tokenBookingFee: {
        amountInPaise: tokenPolicyA!.tokenBookingFeePaise,
        currency: tokenPolicyA!.currency,
        collectedBy: 'MEDISLOT',
        policyId: tokenPolicyA!.id,
      },
      consultationFee: {
        amountInPaise: doctorAssignA!.consultationFeePaise,
        currency: doctorAssignA!.consultationFeeCurrency,
        collectedBy: 'HOSPITAL_AT_VISIT',
      },
    });
    expect(checkoutAmount).toBe(3000);
    expect(doctorAssignA!.consultationFeePaise).toBe(50000);

    // 9. Audit Log Recording (with automatic secret redaction)
    const auditRow = await appendAuditLog(db, {
      actorUserId: adminUser!.id,
      hospitalId: hospitalA!.id,
      action: 'TOKEN_FEE_POLICY_CREATED',
      resourceType: 'token_fee_policies',
      resourceId: tokenPolicyA!.id,
      metadata: {
        tokenBookingFeePaise: 3000,
        secret: 'do-not-persist',
      },
      requestId: `req-${runSuffix}`,
    });
    expect(auditRow).toBeDefined();
    createdAuditIds.push(auditRow!.id);
    expect(auditRow!.metadata).toEqual({
      tokenBookingFeePaise: 3000,
      secret: '[REDACTED]',
    });

    // 10. Reject Invalid Cross-Hospital Relationships at PostgreSQL Constraint Layer
    await expect(
      db.insert(branchDepartments).values({
        hospitalId: hospitalA!.id,
        branchId: branchA!.id,
        hospitalDepartmentId: deptB!.id, // Belongs to Hospital B!
      }),
    ).rejects.toThrow();

    await expect(
      db.insert(doctorBranchAssignments).values({
        hospitalId: hospitalA!.id,
        branchId: branchB!.id, // Belongs to Hospital B!
        hospitalDepartmentId: deptA!.id,
        doctorId: doctorProfile!.id,
        consultationFeePaise: 50000,
      }),
    ).rejects.toThrow();

    await expect(
      db.insert(staffMemberships).values({
        userId: doctorUser!.id,
        hospitalId: hospitalA!.id,
        branchId: branchB!.id, // Belongs to Hospital B!
        role: 'RECEPTIONIST',
      }),
    ).rejects.toThrow();

    // 11. Verify Tenant-Scoped Query Helpers Isolate Hospital A from Hospital B
    const scopedA = createHospitalScopedQueries(db, {
      actorUserId: adminUser!.id,
      hospitalId: hospitalA!.id,
      role: 'HOSPITAL_ADMIN',
    });

    const aBranches = await scopedA.listBranches();
    expect(aBranches.map((b) => b.id)).toEqual([branchA!.id]);
    expect(await scopedA.findBranchById(branchB!.id)).toBeNull();
    expect(() => assertTenantOwnership({ hospitalId: hospitalA!.id }, hospitalB!.id)).toThrow(
      TenantIsolationError,
    );
  });
});
