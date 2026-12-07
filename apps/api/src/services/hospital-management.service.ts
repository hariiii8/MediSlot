import { randomBytes } from 'node:crypto';
import {
  appendAuditLog,
  branchDepartments,
  branchHolidays,
  createHospitalScopedQueries,
  departmentCatalog,
  doctorBranchAssignments,
  doctorProfiles,
  doctorScheduleExceptions,
  doctorSchedules,
  hospitalBranches,
  hospitalDepartments,
  hospitals,
  staffInvitations,
  staffMemberships,
  tokenFeePolicies,
  users,
  withHospitalScope,
  type MediSlotDatabase,
  type TenantContext,
} from '@medislot/database';
import type {
  assignDoctorBranchSchema,
  createBranchHolidaySchema,
  createBranchSchema,
  createDoctorScheduleSchema,
  createDoctorSchema,
  createHospitalDepartmentSchema,
  createScheduleExceptionSchema,
  createStaffInvitationSchema,
  updateBranchSchema,
  updateDoctorAssignmentSchema,
  updateDoctorProfileSchema,
  updateDoctorScheduleSchema,
  updateHospitalDepartmentSchema,
  updateHospitalSettingsSchema,
  updateStaffMembershipSchema,
} from '@medislot/shared';
import { and, desc, eq, ilike, isNull, ne, or, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { AppError } from '../middleware/error-handler.js';
import { hashInvitationToken } from './invitation.service.js';

export type UpdateHospitalSettingsInput = z.infer<typeof updateHospitalSettingsSchema>;
export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
export type CreateBranchHolidayInput = z.infer<typeof createBranchHolidaySchema>;
export type CreateHospitalDeptInput = z.infer<typeof createHospitalDepartmentSchema>;
export type UpdateHospitalDeptInput = z.infer<typeof updateHospitalDepartmentSchema>;
export type CreateDoctorInput = z.infer<typeof createDoctorSchema>;
export type UpdateDoctorProfileInput = z.infer<typeof updateDoctorProfileSchema>;
export type AssignDoctorBranchInput = z.infer<typeof assignDoctorBranchSchema>;
export type UpdateDoctorAssignmentInput = z.infer<typeof updateDoctorAssignmentSchema>;
export type CreateDoctorScheduleInput = z.infer<typeof createDoctorScheduleSchema>;
export type UpdateDoctorScheduleInput = z.infer<typeof updateDoctorScheduleSchema>;
export type CreateScheduleExceptionInput = z.infer<typeof createScheduleExceptionSchema>;
export type CreateStaffInvitationInput = z.infer<typeof createStaffInvitationSchema>;
export type UpdateStaffMembershipInput = z.infer<typeof updateStaffMembershipSchema>;

export async function requireApprovedHospital(db: MediSlotDatabase, hospitalId: string) {
  const [hospital] = await db.select().from(hospitals).where(eq(hospitals.id, hospitalId)).limit(1);

  if (!hospital) {
    throw new AppError(404, 'NOT_FOUND', 'Hospital not found');
  }
  if (hospital.verificationStatus !== 'APPROVED') {
    throw new AppError(
      403,
      'FORBIDDEN',
      `Hospital operations are blocked while verification status is ${hospital.verificationStatus}`,
    );
  }
  return hospital;
}

export async function getHospitalOverview(db: MediSlotDatabase, tenant: TenantContext) {
  const [hospital] = await db
    .select()
    .from(hospitals)
    .where(eq(hospitals.id, tenant.hospitalId))
    .limit(1);

  if (!hospital) {
    throw new AppError(404, 'NOT_FOUND', 'Hospital not found');
  }

  const scoped = createHospitalScopedQueries(db, tenant);
  const [branches, departments, assignments, staff] = await Promise.all([
    scoped.listBranches(false),
    scoped.listDepartments(),
    scoped.listDoctorAssignments(false),
    scoped.listStaffMemberships(),
  ]);

  const activeSchedules = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(doctorSchedules)
    .where(
      withHospitalScope(
        doctorSchedules.hospitalId,
        tenant.hospitalId,
        eq(doctorSchedules.isActive, true),
      ),
    );

  return {
    hospital,
    counts: {
      totalBranches: branches.length,
      activeBranches: branches.filter((b) => b.isActive).length,
      totalDepartments: departments.length,
      activeDepartments: departments.filter((d) => d.status === 'ACTIVE').length,
      totalDoctorAssignments: assignments.length,
      activeDoctorAssignments: assignments.filter((a) => a.isActive).length,
      activeSchedules: activeSchedules[0]?.count ?? 0,
      activeStaffMembers: staff.filter((s) => s.membershipStatus === 'ACTIVE').length,
    },
  };
}

export async function updateHospitalSettings(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  input: UpdateHospitalSettingsInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [updated] = await db
    .update(hospitals)
    .set({
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail } : {}),
      ...(input.contactPhone !== undefined ? { contactPhone: input.contactPhone } : {}),
      ...(input.websiteUrl !== undefined ? { websiteUrl: input.websiteUrl } : {}),
      ...(input.operationalStatus !== undefined
        ? { operationalStatus: input.operationalStatus }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(hospitals.id, hospitalId))
    .returning();

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'HOSPITAL_SETTINGS_UPDATED',
    resourceType: 'hospitals',
    resourceId: hospitalId,
    metadata: { operationalStatus: updated?.operationalStatus },
    requestId,
  });

  return updated;
}

// =============================================================================
// Branch & Holiday Management
// =============================================================================

export async function listBranches(db: MediSlotDatabase, tenant: TenantContext) {
  return createHospitalScopedQueries(db, tenant).listBranches(false);
}

export async function getBranchDetails(
  db: MediSlotDatabase,
  tenant: TenantContext,
  branchId: string,
) {
  const branch = await createHospitalScopedQueries(db, tenant).findBranchById(branchId);
  if (!branch) {
    throw new AppError(404, 'NOT_FOUND', 'Hospital branch not found');
  }
  return branch;
}

export async function createBranch(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  input: CreateBranchInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [dup] = await db
    .select({ id: hospitalBranches.id })
    .from(hospitalBranches)
    .where(
      withHospitalScope(
        hospitalBranches.hospitalId,
        hospitalId,
        eq(hospitalBranches.branchCode, input.branchCode),
      ),
    )
    .limit(1);

  if (dup) {
    throw new AppError(409, 'CONFLICT', `Branch code ${input.branchCode} already exists`);
  }

  const [created] = await db
    .insert(hospitalBranches)
    .values({
      hospitalId,
      name: input.name,
      branchCode: input.branchCode,
      address: input.address,
      city: input.city,
      state: input.state,
      postalCode: input.postalCode,
      contactPhone: input.contactPhone,
      timezone: input.timezone,
      operatingConfig: input.operatingConfig,
    })
    .returning();

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'HOSPITAL_BRANCH_CREATED',
    resourceType: 'hospital_branches',
    resourceId: created!.id,
    metadata: { branchCode: created!.branchCode },
    requestId,
  });

  return created;
}

export async function updateBranch(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  branchId: string,
  input: UpdateBranchInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [updated] = await db
    .update(hospitalBranches)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.branchCode !== undefined ? { branchCode: input.branchCode } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.city !== undefined ? { city: input.city } : {}),
      ...(input.state !== undefined ? { state: input.state } : {}),
      ...(input.postalCode !== undefined ? { postalCode: input.postalCode } : {}),
      ...(input.contactPhone !== undefined ? { contactPhone: input.contactPhone } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.operatingConfig !== undefined ? { operatingConfig: input.operatingConfig } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(
      withHospitalScope(hospitalBranches.hospitalId, hospitalId, eq(hospitalBranches.id, branchId)),
    )
    .returning();

  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'Hospital branch not found');
  }

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'HOSPITAL_BRANCH_UPDATED',
    resourceType: 'hospital_branches',
    resourceId: branchId,
    metadata: { isActive: updated.isActive },
    requestId,
  });

  return updated;
}

export async function listBranchHolidays(
  db: MediSlotDatabase,
  hospitalId: string,
  branchId: string,
) {
  return db
    .select()
    .from(branchHolidays)
    .where(
      withHospitalScope(
        branchHolidays.hospitalId,
        hospitalId,
        eq(branchHolidays.branchId, branchId),
      ),
    )
    .orderBy(branchHolidays.holidayDate);
}

export async function createBranchHoliday(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  branchId: string,
  input: CreateBranchHolidayInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [branch] = await db
    .select({ id: hospitalBranches.id })
    .from(hospitalBranches)
    .where(
      withHospitalScope(hospitalBranches.hospitalId, hospitalId, eq(hospitalBranches.id, branchId)),
    )
    .limit(1);

  if (!branch) {
    throw new AppError(404, 'NOT_FOUND', 'Branch not found in this hospital');
  }

  const [dup] = await db
    .select({ id: branchHolidays.id })
    .from(branchHolidays)
    .where(
      and(eq(branchHolidays.branchId, branchId), eq(branchHolidays.holidayDate, input.holidayDate)),
    )
    .limit(1);
  if (dup) {
    throw new AppError(409, 'CONFLICT', `Holiday already configured for ${input.holidayDate}`);
  }

  const [created] = await db
    .insert(branchHolidays)
    .values({
      hospitalId,
      branchId,
      holidayDate: input.holidayDate,
      name: input.name,
      reason: input.reason ?? null,
      isFullDay: input.isFullDay,
      startTime: input.isFullDay ? null : (input.startTime ?? null),
      endTime: input.isFullDay ? null : (input.endTime ?? null),
    })
    .returning();

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'BRANCH_HOLIDAY_CREATED',
    resourceType: 'branch_holidays',
    resourceId: created!.id,
    metadata: { branchId, holidayDate: input.holidayDate },
    requestId,
  });

  return created;
}

export async function deleteBranchHoliday(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  branchId: string,
  holidayId: string,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [deleted] = await db
    .delete(branchHolidays)
    .where(
      and(
        eq(branchHolidays.id, holidayId),
        eq(branchHolidays.branchId, branchId),
        eq(branchHolidays.hospitalId, hospitalId),
      ),
    )
    .returning();

  if (!deleted) {
    throw new AppError(404, 'NOT_FOUND', 'Branch holiday not found');
  }

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'BRANCH_HOLIDAY_DELETED',
    resourceType: 'branch_holidays',
    resourceId: holidayId,
    metadata: { branchId, holidayDate: deleted.holidayDate },
    requestId,
  });

  return deleted;
}

// =============================================================================
// Department Management
// =============================================================================

export async function listDepartmentCatalogForHospital(db: MediSlotDatabase) {
  return db
    .select()
    .from(departmentCatalog)
    .where(eq(departmentCatalog.isActive, true))
    .orderBy(departmentCatalog.name);
}

export async function listHospitalDepartments(
  db: MediSlotDatabase,
  hospitalId: string,
  search?: string,
  status?: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED',
) {
  const conditions = [eq(hospitalDepartments.hospitalId, hospitalId)];
  if (status) {
    conditions.push(eq(hospitalDepartments.status, status));
  }
  if (search && search.trim().length > 0) {
    const pattern = `%${search.trim()}%`;
    conditions.push(
      or(ilike(hospitalDepartments.name, pattern), ilike(hospitalDepartments.code, pattern))!,
    );
  }

  return db
    .select()
    .from(hospitalDepartments)
    .where(and(...conditions))
    .orderBy(hospitalDepartments.name);
}

export async function createHospitalDepartment(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  input: CreateHospitalDeptInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [dup] = await db
    .select({ id: hospitalDepartments.id })
    .from(hospitalDepartments)
    .where(
      withHospitalScope(
        hospitalDepartments.hospitalId,
        hospitalId,
        eq(hospitalDepartments.code, input.code),
      ),
    )
    .limit(1);

  if (dup) {
    throw new AppError(409, 'CONFLICT', `Department code ${input.code} already exists`);
  }

  const [created] = await db
    .insert(hospitalDepartments)
    .values({
      hospitalId,
      catalogDepartmentId: input.catalogDepartmentId ?? null,
      code: input.code,
      name: input.name,
      description: input.description ?? null,
      specialties: input.specialties,
      status: 'ACTIVE',
    })
    .returning();

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'HOSPITAL_DEPARTMENT_CREATED',
    resourceType: 'hospital_departments',
    resourceId: created!.id,
    metadata: { code: created!.code },
    requestId,
  });

  return created;
}

export async function updateHospitalDepartment(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  departmentId: string,
  input: UpdateHospitalDeptInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [updated] = await db
    .update(hospitalDepartments)
    .set({
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.specialties !== undefined ? { specialties: input.specialties } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      updatedAt: new Date(),
    })
    .where(
      withHospitalScope(
        hospitalDepartments.hospitalId,
        hospitalId,
        eq(hospitalDepartments.id, departmentId),
      ),
    )
    .returning();

  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'Hospital department not found');
  }

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'HOSPITAL_DEPARTMENT_UPDATED',
    resourceType: 'hospital_departments',
    resourceId: departmentId,
    metadata: { status: updated.status },
    requestId,
  });

  return updated;
}

export async function listBranchDepartments(
  db: MediSlotDatabase,
  hospitalId: string,
  branchId: string,
) {
  return db
    .select({
      id: branchDepartments.id,
      branchId: branchDepartments.branchId,
      hospitalDepartmentId: branchDepartments.hospitalDepartmentId,
      isAvailable: branchDepartments.isAvailable,
      departmentName: hospitalDepartments.name,
      departmentCode: hospitalDepartments.code,
      departmentStatus: hospitalDepartments.status,
    })
    .from(branchDepartments)
    .innerJoin(
      hospitalDepartments,
      eq(branchDepartments.hospitalDepartmentId, hospitalDepartments.id),
    )
    .where(
      withHospitalScope(
        branchDepartments.hospitalId,
        hospitalId,
        eq(branchDepartments.branchId, branchId),
      ),
    );
}

export async function setBranchDepartmentAvailability(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  branchId: string,
  departmentId: string,
  isAvailable: boolean,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [[branch], [dept]] = await Promise.all([
    db
      .select({ id: hospitalBranches.id })
      .from(hospitalBranches)
      .where(
        withHospitalScope(
          hospitalBranches.hospitalId,
          hospitalId,
          eq(hospitalBranches.id, branchId),
        ),
      )
      .limit(1),
    db
      .select({ id: hospitalDepartments.id })
      .from(hospitalDepartments)
      .where(
        withHospitalScope(
          hospitalDepartments.hospitalId,
          hospitalId,
          eq(hospitalDepartments.id, departmentId),
        ),
      )
      .limit(1),
  ]);

  if (!branch || !dept) {
    throw new AppError(
      403,
      'TENANT_ISOLATION_VIOLATION',
      'Branch and department must both belong to this hospital',
    );
  }

  const [existing] = await db
    .select()
    .from(branchDepartments)
    .where(
      and(
        eq(branchDepartments.branchId, branchId),
        eq(branchDepartments.hospitalDepartmentId, departmentId),
      ),
    )
    .limit(1);

  const [record] = existing
    ? await db
        .update(branchDepartments)
        .set({ isAvailable, updatedAt: new Date() })
        .where(eq(branchDepartments.id, existing.id))
        .returning()
    : await db
        .insert(branchDepartments)
        .values({
          hospitalId,
          branchId,
          hospitalDepartmentId: departmentId,
          isAvailable,
        })
        .returning();

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'BRANCH_DEPARTMENT_AVAILABILITY_UPDATED',
    resourceType: 'branch_departments',
    resourceId: record!.id,
    metadata: { branchId, departmentId, isAvailable },
    requestId,
  });

  return record;
}

// =============================================================================
// Doctor Management & Branch Assignments
// =============================================================================

export async function listHospitalDoctors(db: MediSlotDatabase, hospitalId: string) {
  const rows = await db
    .select({
      assignmentId: doctorBranchAssignments.id,
      hospitalId: doctorBranchAssignments.hospitalId,
      branchId: doctorBranchAssignments.branchId,
      branchName: hospitalBranches.name,
      branchTimezone: hospitalBranches.timezone,
      hospitalDepartmentId: doctorBranchAssignments.hospitalDepartmentId,
      departmentName: hospitalDepartments.name,
      consultationFeePaise: doctorBranchAssignments.consultationFeePaise,
      consultationFeeCurrency: doctorBranchAssignments.consultationFeeCurrency,
      assignmentActive: doctorBranchAssignments.isActive,
      doctorId: doctorProfiles.id,
      fullName: doctorProfiles.fullName,
      registrationNumber: doctorProfiles.registrationNumber,
      qualifications: doctorProfiles.qualifications,
      specialties: doctorProfiles.specialties,
      biography: doctorProfiles.biography,
      experienceYears: doctorProfiles.experienceYears,
      profileImageUrl: doctorProfiles.profileImageUrl,
      contactEmail: doctorProfiles.contactEmail,
      contactPhone: doctorProfiles.contactPhone,
      professionalStatus: doctorProfiles.professionalStatus,
    })
    .from(doctorBranchAssignments)
    .innerJoin(doctorProfiles, eq(doctorBranchAssignments.doctorId, doctorProfiles.id))
    .innerJoin(hospitalBranches, eq(doctorBranchAssignments.branchId, hospitalBranches.id))
    .innerJoin(
      hospitalDepartments,
      eq(doctorBranchAssignments.hospitalDepartmentId, hospitalDepartments.id),
    )
    .where(eq(doctorBranchAssignments.hospitalId, hospitalId))
    .orderBy(doctorProfiles.fullName);

  return rows;
}

export async function createDoctorForHospital(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  input: CreateDoctorInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  return db.transaction(async (tx) => {
    const [[branch], [dept]] = await Promise.all([
      tx
        .select({ id: hospitalBranches.id })
        .from(hospitalBranches)
        .where(
          withHospitalScope(
            hospitalBranches.hospitalId,
            hospitalId,
            eq(hospitalBranches.id, input.branchId),
          ),
        )
        .limit(1),
      tx
        .select({ id: hospitalDepartments.id })
        .from(hospitalDepartments)
        .where(
          withHospitalScope(
            hospitalDepartments.hospitalId,
            hospitalId,
            eq(hospitalDepartments.id, input.hospitalDepartmentId),
          ),
        )
        .limit(1),
    ]);

    if (!branch || !dept) {
      throw new AppError(
        403,
        'TENANT_ISOLATION_VIOLATION',
        'Branch and department must both belong to the authorized hospital',
      );
    }

    const normalizedReg = input.registrationNumber.trim().toUpperCase();
    let [doctor] = await tx
      .select()
      .from(doctorProfiles)
      .where(sql`upper(trim(${doctorProfiles.registrationNumber})) = ${normalizedReg}`)
      .limit(1);

    if (!doctor) {
      const normalizedEmail = input.contactEmail ? input.contactEmail.toLowerCase().trim() : null;
      const normalizedPhone = input.contactPhone ?? null;

      let doctorUser =
        (normalizedPhone
          ? (
              await tx.select().from(users).where(eq(users.phoneNumber, normalizedPhone)).limit(1)
            )[0]
          : undefined) ??
        (normalizedEmail
          ? (await tx.select().from(users).where(eq(users.email, normalizedEmail)).limit(1))[0]
          : undefined);

      if (!doctorUser) {
        const [newUser] = await tx
          .insert(users)
          .values({
            email: normalizedEmail,
            emailVerified: Boolean(normalizedEmail),
            phoneNumber: normalizedPhone,
            displayName: input.fullName,
            avatarUrl: input.profileImageUrl ?? null,
            accountStatus: 'ACTIVE',
          })
          .returning();
        doctorUser = newUser;
      }

      const [existingDocForUser] = await tx
        .select({ id: doctorProfiles.id })
        .from(doctorProfiles)
        .where(eq(doctorProfiles.userId, doctorUser!.id))
        .limit(1);

      if (existingDocForUser) {
        throw new AppError(
          409,
          'CONFLICT',
          'This user already has a doctor profile with a different registration number',
        );
      }

      const [createdDoctor] = await tx
        .insert(doctorProfiles)
        .values({
          userId: doctorUser!.id,
          fullName: input.fullName,
          registrationNumber: input.registrationNumber.trim(),
          qualifications: input.qualifications,
          specialties: input.specialties,
          biography: input.biography ?? null,
          experienceYears: input.experienceYears,
          profileImageUrl: input.profileImageUrl ?? null,
          contactEmail: normalizedEmail,
          contactPhone: normalizedPhone,
          verificationNotes: input.verificationNotes ?? null,
          professionalStatus: 'ACTIVE',
        })
        .returning();
      doctor = createdDoctor;
    }

    const [dupAssign] = await tx
      .select({ id: doctorBranchAssignments.id })
      .from(doctorBranchAssignments)
      .where(
        and(
          eq(doctorBranchAssignments.doctorId, doctor!.id),
          eq(doctorBranchAssignments.branchId, input.branchId),
          eq(doctorBranchAssignments.hospitalDepartmentId, input.hospitalDepartmentId),
          eq(doctorBranchAssignments.isActive, true),
        ),
      )
      .limit(1);

    if (dupAssign) {
      throw new AppError(
        409,
        'CONFLICT',
        'Doctor already has an active assignment at this branch and department',
      );
    }

    const [assignment] = await tx
      .insert(doctorBranchAssignments)
      .values({
        hospitalId,
        branchId: input.branchId,
        hospitalDepartmentId: input.hospitalDepartmentId,
        doctorId: doctor!.id,
        consultationFeePaise: input.consultationFeePaise,
        consultationFeeCurrency: 'INR',
        isActive: true,
      })
      .returning();

    await appendAuditLog(tx as unknown as MediSlotDatabase, {
      actorUserId,
      hospitalId,
      action: 'DOCTOR_ASSIGNED_TO_BRANCH',
      resourceType: 'doctor_branch_assignments',
      resourceId: assignment!.id,
      metadata: {
        doctorId: doctor!.id,
        branchId: input.branchId,
        consultationFeePaise: input.consultationFeePaise,
      },
      requestId,
    });

    return { doctor: doctor!, assignment: assignment! };
  });
}

export async function updateDoctorProfile(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  doctorId: string,
  input: UpdateDoctorProfileInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [assignment] = await db
    .select({ id: doctorBranchAssignments.id })
    .from(doctorBranchAssignments)
    .where(
      withHospitalScope(
        doctorBranchAssignments.hospitalId,
        hospitalId,
        eq(doctorBranchAssignments.doctorId, doctorId),
      ),
    )
    .limit(1);

  if (!assignment) {
    throw new AppError(404, 'NOT_FOUND', 'Doctor is not assigned to this hospital');
  }

  const [updated] = await db
    .update(doctorProfiles)
    .set({
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.qualifications !== undefined ? { qualifications: input.qualifications } : {}),
      ...(input.specialties !== undefined ? { specialties: input.specialties } : {}),
      ...(input.biography !== undefined ? { biography: input.biography } : {}),
      ...(input.experienceYears !== undefined ? { experienceYears: input.experienceYears } : {}),
      ...(input.profileImageUrl !== undefined ? { profileImageUrl: input.profileImageUrl } : {}),
      ...(input.verificationNotes !== undefined
        ? { verificationNotes: input.verificationNotes }
        : {}),
      ...(input.professionalStatus !== undefined
        ? { professionalStatus: input.professionalStatus }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(doctorProfiles.id, doctorId))
    .returning();

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'DOCTOR_PROFILE_UPDATED',
    resourceType: 'doctor_profiles',
    resourceId: doctorId,
    metadata: { professionalStatus: updated?.professionalStatus },
    requestId,
  });

  return updated;
}

export async function assignDoctorToBranch(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  doctorId: string,
  input: AssignDoctorBranchInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [[doctor], [branch], [dept]] = await Promise.all([
    db
      .select({ id: doctorProfiles.id })
      .from(doctorProfiles)
      .where(eq(doctorProfiles.id, doctorId))
      .limit(1),
    db
      .select({ id: hospitalBranches.id })
      .from(hospitalBranches)
      .where(
        withHospitalScope(
          hospitalBranches.hospitalId,
          hospitalId,
          eq(hospitalBranches.id, input.branchId),
        ),
      )
      .limit(1),
    db
      .select({ id: hospitalDepartments.id })
      .from(hospitalDepartments)
      .where(
        withHospitalScope(
          hospitalDepartments.hospitalId,
          hospitalId,
          eq(hospitalDepartments.id, input.hospitalDepartmentId),
        ),
      )
      .limit(1),
  ]);

  if (!doctor) {
    throw new AppError(404, 'NOT_FOUND', 'Doctor profile not found');
  }
  if (!branch || !dept) {
    throw new AppError(
      403,
      'TENANT_ISOLATION_VIOLATION',
      'Branch and department must both belong to the authorized hospital',
    );
  }

  const [dup] = await db
    .select({ id: doctorBranchAssignments.id })
    .from(doctorBranchAssignments)
    .where(
      and(
        eq(doctorBranchAssignments.doctorId, doctorId),
        eq(doctorBranchAssignments.branchId, input.branchId),
        eq(doctorBranchAssignments.hospitalDepartmentId, input.hospitalDepartmentId),
        eq(doctorBranchAssignments.isActive, true),
      ),
    )
    .limit(1);

  if (dup) {
    throw new AppError(409, 'CONFLICT', 'Doctor already has an active assignment here');
  }

  const [created] = await db
    .insert(doctorBranchAssignments)
    .values({
      hospitalId,
      branchId: input.branchId,
      hospitalDepartmentId: input.hospitalDepartmentId,
      doctorId,
      consultationFeePaise: input.consultationFeePaise,
      consultationFeeCurrency: 'INR',
      isActive: true,
    })
    .returning();

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'DOCTOR_ASSIGNED_TO_BRANCH',
    resourceType: 'doctor_branch_assignments',
    resourceId: created!.id,
    metadata: {
      doctorId,
      branchId: input.branchId,
      consultationFeePaise: input.consultationFeePaise,
    },
    requestId,
  });

  return created;
}

export async function updateDoctorBranchAssignment(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  assignmentId: string,
  input: UpdateDoctorAssignmentInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [existing] = await db
    .select()
    .from(doctorBranchAssignments)
    .where(
      withHospitalScope(
        doctorBranchAssignments.hospitalId,
        hospitalId,
        eq(doctorBranchAssignments.id, assignmentId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Doctor branch assignment not found');
  }

  const [updated] = await db
    .update(doctorBranchAssignments)
    .set({
      ...(input.consultationFeePaise !== undefined
        ? { consultationFeePaise: input.consultationFeePaise }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(doctorBranchAssignments.id, assignmentId))
    .returning();

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action:
      input.consultationFeePaise !== undefined
        ? 'CONSULTATION_FEE_UPDATED'
        : 'DOCTOR_ASSIGNMENT_UPDATED',
    resourceType: 'doctor_branch_assignments',
    resourceId: assignmentId,
    metadata: {
      previousConsultationFeePaise: existing.consultationFeePaise,
      newConsultationFeePaise: updated!.consultationFeePaise,
      isActive: updated!.isActive,
    },
    requestId,
  });

  return updated;
}

// =============================================================================
// Doctor Scheduling & Availability
// =============================================================================

function intervalsOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA < endB && endA > startB;
}

export async function listAssignmentSchedules(
  db: MediSlotDatabase,
  hospitalId: string,
  assignmentId: string,
) {
  return db
    .select()
    .from(doctorSchedules)
    .where(
      withHospitalScope(
        doctorSchedules.hospitalId,
        hospitalId,
        eq(doctorSchedules.doctorBranchAssignmentId, assignmentId),
      ),
    )
    .orderBy(doctorSchedules.dayOfWeek, doctorSchedules.startTime);
}

export async function createAssignmentSchedule(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  assignmentId: string,
  input: CreateDoctorScheduleInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  return db.transaction(async (tx) => {
    const [assignment] = await tx
      .select()
      .from(doctorBranchAssignments)
      .where(
        withHospitalScope(
          doctorBranchAssignments.hospitalId,
          hospitalId,
          eq(doctorBranchAssignments.id, assignmentId),
        ),
      )
      .limit(1);

    if (!assignment) {
      throw new AppError(404, 'NOT_FOUND', 'Doctor branch assignment not found in this hospital');
    }

    // Check overlapping breaks internally
    for (let i = 0; i < input.breaks.length; i++) {
      for (let j = i + 1; j < input.breaks.length; j++) {
        const a = input.breaks[i]!;
        const b = input.breaks[j]!;
        if (intervalsOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) {
          throw new AppError(
            400,
            'VALIDATION_ERROR',
            'Break periods within a schedule cannot overlap',
          );
        }
      }
    }

    // Prevent overlapping schedules on the same day across this doctor's active assignments in this hospital
    const existingDaySchedules = await tx
      .select({
        scheduleId: doctorSchedules.id,
        startTime: doctorSchedules.startTime,
        endTime: doctorSchedules.endTime,
      })
      .from(doctorSchedules)
      .innerJoin(
        doctorBranchAssignments,
        eq(doctorSchedules.doctorBranchAssignmentId, doctorBranchAssignments.id),
      )
      .where(
        and(
          eq(doctorBranchAssignments.doctorId, assignment.doctorId),
          eq(doctorSchedules.hospitalId, hospitalId),
          eq(doctorSchedules.dayOfWeek, input.dayOfWeek),
          eq(doctorSchedules.isActive, true),
        ),
      );

    for (const existing of existingDaySchedules) {
      if (intervalsOverlap(input.startTime, input.endTime, existing.startTime, existing.endTime)) {
        throw new AppError(
          409,
          'CONFLICT',
          `Schedule overlaps with existing active window (${existing.startTime}–${existing.endTime}) on day ${input.dayOfWeek}`,
        );
      }
    }

    const [created] = await tx
      .insert(doctorSchedules)
      .values({
        hospitalId,
        doctorBranchAssignmentId: assignmentId,
        dayOfWeek: input.dayOfWeek,
        startTime: input.startTime,
        endTime: input.endTime,
        breaks: input.breaks,
        effectiveFrom: input.effectiveFrom ?? null,
        effectiveUntil: input.effectiveUntil ?? null,
        isActive: true,
      })
      .returning();

    await appendAuditLog(tx as unknown as MediSlotDatabase, {
      actorUserId,
      hospitalId,
      action: 'DOCTOR_SCHEDULE_CREATED',
      resourceType: 'doctor_schedules',
      resourceId: created!.id,
      metadata: { assignmentId, dayOfWeek: input.dayOfWeek },
      requestId,
    });

    return created;
  });
}

export async function updateDoctorSchedule(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  scheduleId: string,
  input: UpdateDoctorScheduleInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [existing] = await db
    .select()
    .from(doctorSchedules)
    .where(
      withHospitalScope(doctorSchedules.hospitalId, hospitalId, eq(doctorSchedules.id, scheduleId)),
    )
    .limit(1);

  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Doctor schedule not found');
  }

  const nextStart = input.startTime ?? existing.startTime;
  const nextEnd = input.endTime ?? existing.endTime;
  if (nextEnd <= nextStart) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Schedule endTime must be after startTime');
  }

  const nextIsActive = input.isActive ?? existing.isActive;
  if (nextIsActive) {
    const siblings = await db
      .select()
      .from(doctorSchedules)
      .where(
        and(
          eq(doctorSchedules.doctorBranchAssignmentId, existing.doctorBranchAssignmentId),
          eq(doctorSchedules.dayOfWeek, existing.dayOfWeek),
          eq(doctorSchedules.isActive, true),
          ne(doctorSchedules.id, scheduleId),
        ),
      );
    for (const sibling of siblings) {
      if (intervalsOverlap(nextStart, nextEnd, sibling.startTime, sibling.endTime)) {
        throw new AppError(409, 'CONFLICT', 'Updated schedule overlaps another active schedule');
      }
    }
  }

  const [updated] = await db
    .update(doctorSchedules)
    .set({
      startTime: nextStart,
      endTime: nextEnd,
      ...(input.breaks !== undefined ? { breaks: input.breaks } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(doctorSchedules.id, scheduleId))
    .returning();

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'DOCTOR_SCHEDULE_UPDATED',
    resourceType: 'doctor_schedules',
    resourceId: scheduleId,
    metadata: { isActive: updated!.isActive },
    requestId,
  });

  return updated;
}

export async function listAssignmentExceptions(
  db: MediSlotDatabase,
  hospitalId: string,
  assignmentId: string,
) {
  return db
    .select()
    .from(doctorScheduleExceptions)
    .where(
      withHospitalScope(
        doctorScheduleExceptions.hospitalId,
        hospitalId,
        eq(doctorScheduleExceptions.doctorBranchAssignmentId, assignmentId),
      ),
    )
    .orderBy(doctorScheduleExceptions.exceptionDate);
}

export async function createAssignmentException(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  assignmentId: string,
  input: CreateScheduleExceptionInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [assignment] = await db
    .select({ id: doctorBranchAssignments.id })
    .from(doctorBranchAssignments)
    .where(
      withHospitalScope(
        doctorBranchAssignments.hospitalId,
        hospitalId,
        eq(doctorBranchAssignments.id, assignmentId),
      ),
    )
    .limit(1);

  if (!assignment) {
    throw new AppError(404, 'NOT_FOUND', 'Doctor branch assignment not found');
  }

  const [created] = await db
    .insert(doctorScheduleExceptions)
    .values({
      hospitalId,
      doctorBranchAssignmentId: assignmentId,
      exceptionDate: input.exceptionDate,
      exceptionType: input.exceptionType,
      overrideStartTime: input.overrideStartTime ?? null,
      overrideEndTime: input.overrideEndTime ?? null,
      reason: input.reason ?? null,
      isActive: true,
    })
    .returning();

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'DOCTOR_SCHEDULE_EXCEPTION_CREATED',
    resourceType: 'doctor_schedule_exceptions',
    resourceId: created!.id,
    metadata: {
      assignmentId,
      exceptionDate: input.exceptionDate,
      exceptionType: input.exceptionType,
    },
    requestId,
  });

  return created;
}

// =============================================================================
// Staff Management & Invitations
// =============================================================================

export async function listHospitalStaff(db: MediSlotDatabase, hospitalId: string) {
  return db
    .select({
      membershipId: staffMemberships.id,
      userId: staffMemberships.userId,
      displayName: users.displayName,
      email: users.email,
      phoneNumber: users.phoneNumber,
      branchId: staffMemberships.branchId,
      branchName: hospitalBranches.name,
      role: staffMemberships.role,
      membershipStatus: staffMemberships.membershipStatus,
      createdAt: staffMemberships.createdAt,
      updatedAt: staffMemberships.updatedAt,
    })
    .from(staffMemberships)
    .innerJoin(users, eq(staffMemberships.userId, users.id))
    .leftJoin(hospitalBranches, eq(staffMemberships.branchId, hospitalBranches.id))
    .where(eq(staffMemberships.hospitalId, hospitalId))
    .orderBy(desc(staffMemberships.createdAt));
}

export async function listHospitalInvitations(db: MediSlotDatabase, hospitalId: string) {
  return db
    .select({
      id: staffInvitations.id,
      hospitalId: staffInvitations.hospitalId,
      branchId: staffInvitations.branchId,
      role: staffInvitations.role,
      invitedEmail: staffInvitations.invitedEmail,
      invitedPhoneNumber: staffInvitations.invitedPhoneNumber,
      status: staffInvitations.status,
      expiresAt: staffInvitations.expiresAt,
      acceptedAt: staffInvitations.acceptedAt,
      createdAt: staffInvitations.createdAt,
    })
    .from(staffInvitations)
    .where(eq(staffInvitations.hospitalId, hospitalId))
    .orderBy(desc(staffInvitations.createdAt));
}

export async function createHospitalStaffInvitation(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  input: CreateStaffInvitationInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  if (input.branchId) {
    const [branch] = await db
      .select({ id: hospitalBranches.id })
      .from(hospitalBranches)
      .where(
        withHospitalScope(
          hospitalBranches.hospitalId,
          hospitalId,
          eq(hospitalBranches.id, input.branchId),
        ),
      )
      .limit(1);
    if (!branch) {
      throw new AppError(
        403,
        'TENANT_ISOLATION_VIOLATION',
        'Target branch does not belong to this hospital',
      );
    }
  }

  const rawToken = randomBytes(24).toString('hex');
  const tokenHash = hashInvitationToken(rawToken);
  const expiresAt = new Date(Date.now() + input.expiresInHours * 3600_000);

  const [created] = await db
    .insert(staffInvitations)
    .values({
      hospitalId,
      branchId: input.branchId ?? null,
      role: input.role,
      invitedEmail: input.invitedEmail?.toLowerCase().trim() ?? null,
      invitedPhoneNumber: input.invitedPhoneNumber ?? null,
      tokenHash,
      status: 'PENDING',
      invitedByUserId: actorUserId,
      expiresAt,
    })
    .returning();

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'STAFF_INVITATION_CREATED',
    resourceType: 'staff_invitations',
    resourceId: created!.id,
    metadata: {
      role: created!.role,
      branchId: created!.branchId,
      expiresAt: expiresAt.toISOString(),
    },
    requestId,
  });

  return {
    invitationId: created!.id,
    role: created!.role,
    branchId: created!.branchId,
    oneTimeToken: rawToken,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function revokeHospitalStaffInvitation(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  invitationId: string,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [updated] = await db
    .update(staffInvitations)
    .set({ status: 'REVOKED', updatedAt: new Date() })
    .where(
      and(
        eq(staffInvitations.id, invitationId),
        eq(staffInvitations.hospitalId, hospitalId),
        eq(staffInvitations.status, 'PENDING'),
      ),
    )
    .returning({ id: staffInvitations.id, status: staffInvitations.status });

  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'Pending staff invitation not found');
  }

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'STAFF_INVITATION_REVOKED',
    resourceType: 'staff_invitations',
    resourceId: invitationId,
    requestId,
  });

  return updated;
}

export async function updateHospitalStaffMembership(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  membershipId: string,
  input: UpdateStaffMembershipInput,
  requestId: string,
) {
  await requireApprovedHospital(db, hospitalId);

  const [existing] = await db
    .select()
    .from(staffMemberships)
    .where(
      withHospitalScope(
        staffMemberships.hospitalId,
        hospitalId,
        eq(staffMemberships.id, membershipId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Staff membership not found in this hospital');
  }

  if (existing.userId === actorUserId) {
    throw new AppError(403, 'FORBIDDEN', 'Staff members cannot modify or elevate their own role');
  }

  if (input.branchId) {
    const [branch] = await db
      .select({ id: hospitalBranches.id })
      .from(hospitalBranches)
      .where(
        withHospitalScope(
          hospitalBranches.hospitalId,
          hospitalId,
          eq(hospitalBranches.id, input.branchId),
        ),
      )
      .limit(1);
    if (!branch) {
      throw new AppError(
        403,
        'TENANT_ISOLATION_VIOLATION',
        'Branch does not belong to this hospital',
      );
    }
  }

  const [updated] = await db
    .update(staffMemberships)
    .set({
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.branchId !== undefined ? { branchId: input.branchId } : {}),
      ...(input.membershipStatus !== undefined ? { membershipStatus: input.membershipStatus } : {}),
      updatedAt: new Date(),
    })
    .where(eq(staffMemberships.id, membershipId))
    .returning();

  await appendAuditLog(db, {
    actorUserId,
    hospitalId,
    action: 'STAFF_MEMBERSHIP_UPDATED',
    resourceType: 'staff_memberships',
    resourceId: membershipId,
    metadata: {
      previousRole: existing.role,
      newRole: updated!.role,
      previousStatus: existing.membershipStatus,
      newStatus: updated!.membershipStatus,
    },
    requestId,
  });

  return updated;
}

export async function revokeHospitalStaffMembership(
  db: MediSlotDatabase,
  actorUserId: string,
  hospitalId: string,
  membershipId: string,
  requestId: string,
) {
  return updateHospitalStaffMembership(
    db,
    actorUserId,
    hospitalId,
    membershipId,
    { membershipStatus: 'REVOKED' },
    requestId,
  );
}

// =============================================================================
// Fees Configuration View & Hospital Audit Logs
// =============================================================================

export async function listHospitalFeeConfiguration(db: MediSlotDatabase, hospitalId: string) {
  const [tokenPolicies, doctorConsultationFees] = await Promise.all([
    db
      .select()
      .from(tokenFeePolicies)
      .where(or(eq(tokenFeePolicies.hospitalId, hospitalId), isNull(tokenFeePolicies.hospitalId)))
      .orderBy(desc(tokenFeePolicies.createdAt)),
    listHospitalDoctors(db, hospitalId),
  ]);

  return {
    tokenBookingFeePolicies: tokenPolicies,
    doctorConsultationFees: doctorConsultationFees.map((d) => ({
      assignmentId: d.assignmentId,
      doctorId: d.doctorId,
      doctorName: d.fullName,
      branchName: d.branchName,
      departmentName: d.departmentName,
      consultationFeePaise: d.consultationFeePaise,
      consultationFeeCurrency: d.consultationFeeCurrency,
      collectedBy: 'HOSPITAL_AT_VISIT' as const,
      isActive: d.assignmentActive,
    })),
  };
}

export async function listHospitalAuditLogs(
  db: MediSlotDatabase,
  tenant: TenantContext,
  limit = 100,
) {
  return createHospitalScopedQueries(db, tenant).listAuditLogs(limit);
}
