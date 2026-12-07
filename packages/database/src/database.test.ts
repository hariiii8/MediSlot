import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';
import { checkDatabaseHealth, type MediSlotDatabase } from './client.js';
import * as schema from './schema/index.js';
import {
  assertTenantOwnership,
  createHospitalScopedQueries,
  TenantIsolationError,
  withHospitalScope,
} from './tenant.js';
import {
  createDoctorBranchAssignmentInputSchema,
  createHospitalInputSchema,
  createStaffMembershipInputSchema,
  createTokenFeePolicyInputSchema,
  createUserInputSchema,
  sanitizeAuditMetadata,
} from './validation.js';

describe('MediSlot PostgreSQL Schema & Constraints', () => {
  const allTables = [
    schema.users,
    schema.patientProfiles,
    schema.hospitals,
    schema.hospitalVerificationEvents,
    schema.hospitalBranches,
    schema.branchHolidays,
    schema.departmentCatalog,
    schema.hospitalDepartments,
    schema.branchDepartments,
    schema.doctorProfiles,
    schema.doctorBranchAssignments,
    schema.doctorSchedules,
    schema.doctorScheduleExceptions,
    schema.staffMemberships,
    schema.staffInvitations,
    schema.tokenFeePolicies,
    schema.userActiveContexts,
    schema.auditLogs,
  ];

  it('defines all expected core tables with zero generic "fee" columns', () => {
    const tableNames = allTables.map((table) => getTableConfig(table).name);
    expect(tableNames).toEqual([
      'users',
      'patient_profiles',
      'hospitals',
      'hospital_verification_events',
      'hospital_branches',
      'branch_holidays',
      'department_catalog',
      'hospital_departments',
      'branch_departments',
      'doctor_profiles',
      'doctor_branch_assignments',
      'doctor_schedules',
      'doctor_schedule_exceptions',
      'staff_memberships',
      'staff_invitations',
      'token_fee_policies',
      'user_active_contexts',
      'audit_logs',
    ]);

    for (const table of allTables) {
      const columnNames = getTableConfig(table).columns.map((col) => col.name);
      expect(columnNames).not.toContain('fee');
    }
  });

  it('separates tokenBookingFeePaise and consultationFeePaise into distinct tables and columns', () => {
    const tokenFeeCols = getTableConfig(schema.tokenFeePolicies).columns.map((col) => col.name);
    const doctorBranchCols = getTableConfig(schema.doctorBranchAssignments).columns.map(
      (col) => col.name,
    );

    expect(tokenFeeCols).toContain('token_booking_fee_paise');
    expect(tokenFeeCols).not.toContain('consultation_fee_paise');

    expect(doctorBranchCols).toContain('consultation_fee_paise');
    expect(doctorBranchCols).not.toContain('token_booking_fee_paise');
  });

  it('enforces composite foreign keys to prevent cross-hospital branch or department links', () => {
    const branchDeptConfig = getTableConfig(schema.branchDepartments);
    const doctorAssignConfig = getTableConfig(schema.doctorBranchAssignments);
    const staffConfig = getTableConfig(schema.staffMemberships);
    const tokenPolicyConfig = getTableConfig(schema.tokenFeePolicies);

    expect(branchDeptConfig.foreignKeys.map((fk) => fk.getName())).toEqual(
      expect.arrayContaining([
        'branch_departments_branch_hospital_fk',
        'branch_departments_dept_hospital_fk',
      ]),
    );
    expect(doctorAssignConfig.foreignKeys.map((fk) => fk.getName())).toEqual(
      expect.arrayContaining([
        'doctor_branch_assignments_branch_hospital_fk',
        'doctor_branch_assignments_dept_hospital_fk',
      ]),
    );
    expect(staffConfig.foreignKeys.map((fk) => fk.getName())).toContain(
      'staff_memberships_branch_hospital_fk',
    );
    expect(tokenPolicyConfig.foreignKeys.map((fk) => fk.getName())).toEqual(
      expect.arrayContaining([
        'token_fee_policies_branch_hospital_fk',
        'token_fee_policies_dept_hospital_fk',
      ]),
    );

    const branchUniqueNames = getTableConfig(schema.hospitalBranches).uniqueConstraints.map(
      (uq) => uq.name,
    );
    expect(branchUniqueNames).toContain('hospital_branches_id_hospital_uq');

    const deptUniqueNames = getTableConfig(schema.hospitalDepartments).uniqueConstraints.map(
      (uq) => uq.name,
    );
    expect(deptUniqueNames).toContain('hospital_departments_id_hospital_uq');
  });

  it('defines partial unique indexes for nullable user identifiers and active assignments', () => {
    const usersIndexes = getTableConfig(schema.users).indexes.map((idx) => idx.config.name);
    expect(usersIndexes).toEqual(
      expect.arrayContaining(['users_firebase_uid_uq', 'users_email_uq', 'users_phone_number_uq']),
    );

    const doctorAssignIndexes = getTableConfig(schema.doctorBranchAssignments).indexes.map(
      (idx) => idx.config.name,
    );
    expect(doctorAssignIndexes).toContain('doctor_branch_assignments_active_uq');

    const staffIndexes = getTableConfig(schema.staffMemberships).indexes.map(
      (idx) => idx.config.name,
    );
    expect(staffIndexes).toEqual(
      expect.arrayContaining([
        'staff_memberships_active_branch_uq',
        'staff_memberships_active_hospital_uq',
      ]),
    );
  });
});

describe('Domain Input Validation & Fee Separation', () => {
  it('validates normalized user email and E.164 phone number', () => {
    const parsed = createUserInputSchema.parse({
      email: '  Doctor.One@Example.COM ',
      phoneNumber: '+919876543210',
      displayName: 'Dr. Ananya Rao',
    });
    expect(parsed.email).toBe('doctor.one@example.com');
    expect(parsed.phoneNumber).toBe('+919876543210');

    expect(() =>
      createUserInputSchema.parse({
        phoneNumber: '9876543210',
        displayName: 'Invalid Phone',
      }),
    ).toThrow();
  });

  it('validates hospital slug and required fields', () => {
    const hospital = createHospitalInputSchema.parse({
      name: 'Sunrise Heart Care',
      slug: 'sunrise-heart-care',
      registrationNumber: 'KA-HOSP-2026-001',
      contactEmail: 'admin@sunrise.example',
      contactPhone: '+918012345678',
      address: '42 Residency Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560025',
    });
    expect(hospital.slug).toBe('sunrise-heart-care');
  });

  it('requires integer paise for tokenBookingFeePaise and consultationFeePaise', () => {
    const hospitalId = '11111111-1111-4111-8111-111111111111';
    const branchId = '22222222-2222-4222-8222-222222222222';
    const deptId = '33333333-3333-4333-8333-333333333333';
    const doctorId = '44444444-4444-4444-8444-444444444444';

    const validPolicy = createTokenFeePolicyInputSchema.parse({
      hospitalId,
      policyName: 'Standard Token Fee',
      tokenBookingFeePaise: 3000,
    });
    expect(validPolicy.tokenBookingFeePaise).toBe(3000);

    expect(() =>
      createTokenFeePolicyInputSchema.parse({
        hospitalId,
        policyName: 'Float Fee Invalid',
        tokenBookingFeePaise: 30.5,
      }),
    ).toThrow();

    expect(() =>
      createTokenFeePolicyInputSchema.parse({
        branchId,
        policyName: 'Missing Hospital Scope',
        tokenBookingFeePaise: 3000,
      }),
    ).toThrow();

    expect(() =>
      createDoctorBranchAssignmentInputSchema.parse({
        hospitalId,
        branchId,
        hospitalDepartmentId: deptId,
        doctorId,
        consultationFeePaise: 500.75,
      }),
    ).toThrow();
  });

  it('prevents users from granting themselves staff roles', () => {
    const sameUserId = '11111111-1111-4111-8111-111111111111';
    expect(() =>
      createStaffMembershipInputSchema.parse({
        actorUserId: sameUserId,
        userId: sameUserId,
        hospitalId: '22222222-2222-4222-8222-222222222222',
        role: 'HOSPITAL_ADMIN',
      }),
    ).toThrow();
  });

  it('redacts sensitive keys from audit metadata', () => {
    const sanitized = sanitizeAuditMetadata({
      previousStatus: 'PENDING',
      nextStatus: 'APPROVED',
      token: 'should-be-masked',
      nested: {
        secret: 'hidden',
        reason: 'Verified registration',
      },
    });
    expect(sanitized).toEqual({
      previousStatus: 'PENDING',
      nextStatus: 'APPROVED',
      token: '[REDACTED]',
      nested: {
        secret: '[REDACTED]',
        reason: 'Verified registration',
      },
    });
  });
});

describe('Tenant Isolation Helpers', () => {
  const hospitalA = '11111111-1111-4111-8111-111111111111';
  const hospitalB = '99999999-9999-4999-8999-999999999999';

  it('allows matching hospital ownership and rejects cross-hospital access', () => {
    expect(() => assertTenantOwnership({ hospitalId: hospitalA }, hospitalA)).not.toThrow();
    expect(() => assertTenantOwnership({ hospitalId: hospitalA }, hospitalB)).toThrow(
      TenantIsolationError,
    );
  });

  it('builds SQL scope filters and enforces tenant boundary in scoped queries', async () => {
    const scopeSql = withHospitalScope(schema.hospitalBranches.hospitalId, hospitalA);
    expect(scopeSql).toBeDefined();

    const whereSpy = vi.fn().mockResolvedValue([]);
    const fromSpy = vi.fn().mockReturnValue({ where: whereSpy });
    const selectSpy = vi.fn().mockReturnValue({ from: fromSpy });
    const mockDb = { select: selectSpy } as unknown as MediSlotDatabase;

    const queries = createHospitalScopedQueries(mockDb, {
      actorUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      hospitalId: hospitalA,
      role: 'HOSPITAL_ADMIN',
    });

    await queries.listBranches();
    expect(selectSpy).toHaveBeenCalledTimes(1);
    expect(whereSpy).toHaveBeenCalledTimes(1);
    expect(() => queries.assertOwnsHospital(hospitalB)).toThrow(TenantIsolationError);
  });
});

describe('Database Connection Health Handling', () => {
  it('returns not_configured when pool is null or undefined', async () => {
    const result = await checkDatabaseHealth(null);
    expect(result.status).toBe('not_configured');
  });

  it('returns up with latency when SELECT 1 succeeds', async () => {
    const mockPool = { query: vi.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }) };
    const result = await checkDatabaseHealth(mockPool as never);
    expect(result.status).toBe('up');
    expect(typeof result.latencyMs).toBe('number');
  });

  it('returns down and masks connection strings if database connection fails', async () => {
    const mockPool = {
      query: vi
        .fn()
        .mockRejectedValue(
          new Error('connect ECONNREFUSED postgresql://secret_user:secret_pass@localhost:5432/db'),
        ),
    };
    const result = await checkDatabaseHealth(mockPool as never);
    expect(result.status).toBe('down');
    expect(result.message).toContain('postgresql://[REDACTED]');
    expect(result.message).not.toContain('secret_pass');
  });
});
