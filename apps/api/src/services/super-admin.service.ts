import { randomBytes } from 'node:crypto';
import {
  appendAuditLog,
  auditLogs,
  departmentCatalog,
  doctorProfiles,
  hospitalBranches,
  hospitals,
  hospitalVerificationEvents,
  staffInvitations,
  staffMemberships,
  tokenFeePolicies,
  users,
  type MediSlotDatabase,
} from '@medislot/database';
import type {
  createCatalogDepartmentSchema,
  HospitalApplicationStatus,
  HospitalVerificationStatus,
  provisionInitialAdminSchema,
  upsertTokenFeePolicySchema,
  verifyHospitalDecisionSchema,
} from '@medislot/shared';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { AppError } from '../middleware/error-handler.js';
import { hashInvitationToken } from './invitation.service.js';

export type VerifyDecisionInput = z.infer<typeof verifyHospitalDecisionSchema>;
export type ProvisionInitialAdminInput = z.infer<typeof provisionInitialAdminSchema>;
export type CreateCatalogDepartmentInput = z.infer<typeof createCatalogDepartmentSchema>;
export type UpsertTokenFeePolicyInput = z.infer<typeof upsertTokenFeePolicySchema>;

export async function getPlatformOverview(db: MediSlotDatabase) {
  const statusRows = await db
    .select({
      verificationStatus: hospitals.verificationStatus,
      count: sql<number>`count(*)::int`,
    })
    .from(hospitals)
    .groupBy(hospitals.verificationStatus);

  const countsByStatus: Record<HospitalVerificationStatus, number> = {
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
    SUSPENDED: 0,
  };
  for (const row of statusRows) {
    countsByStatus[row.verificationStatus] = row.count;
  }

  const [branchCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(hospitalBranches);
  const [catalogCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(departmentCatalog);
  const [doctorCount] = await db.select({ count: sql<number>`count(*)::int` }).from(doctorProfiles);
  const [policyCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(tokenFeePolicies);

  const recentAuditEvents = await db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(10);

  return {
    hospitalCounts: countsByStatus,
    totalHospitals:
      countsByStatus.PENDING +
      countsByStatus.APPROVED +
      countsByStatus.REJECTED +
      countsByStatus.SUSPENDED,
    totalBranches: branchCount?.count ?? 0,
    totalCatalogDepartments: catalogCount?.count ?? 0,
    totalDoctors: doctorCount?.count ?? 0,
    totalTokenFeePolicies: policyCount?.count ?? 0,
    recentAuditEvents,
  };
}

export interface AdminHospitalFilter {
  readonly verificationStatus?: HospitalVerificationStatus;
  readonly applicationStatus?: HospitalApplicationStatus;
  readonly search?: string;
}

export async function listAdminHospitals(db: MediSlotDatabase, filter: AdminHospitalFilter) {
  const conditions = [];
  if (filter.verificationStatus) {
    conditions.push(eq(hospitals.verificationStatus, filter.verificationStatus));
  }
  if (filter.applicationStatus) {
    conditions.push(eq(hospitals.applicationStatus, filter.applicationStatus));
  }
  if (filter.search && filter.search.trim().length > 0) {
    const pattern = `%${filter.search.trim()}%`;
    conditions.push(
      or(
        ilike(hospitals.name, pattern),
        ilike(hospitals.city, pattern),
        ilike(hospitals.registrationNumber, pattern),
      ),
    );
  }

  return db
    .select()
    .from(hospitals)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(hospitals.createdAt));
}

export async function getAdminHospitalDetails(db: MediSlotDatabase, hospitalId: string) {
  const [hospital] = await db.select().from(hospitals).where(eq(hospitals.id, hospitalId)).limit(1);

  if (!hospital) {
    throw new AppError(404, 'NOT_FOUND', 'Hospital application not found');
  }

  const verificationHistory = await db
    .select()
    .from(hospitalVerificationEvents)
    .where(eq(hospitalVerificationEvents.hospitalId, hospitalId))
    .orderBy(desc(hospitalVerificationEvents.createdAt));

  const admins = await db
    .select({
      membershipId: staffMemberships.id,
      userId: users.id,
      displayName: users.displayName,
      email: users.email,
      phoneNumber: users.phoneNumber,
      membershipStatus: staffMemberships.membershipStatus,
      createdAt: staffMemberships.createdAt,
    })
    .from(staffMemberships)
    .innerJoin(users, eq(staffMemberships.userId, users.id))
    .where(
      and(eq(staffMemberships.hospitalId, hospitalId), eq(staffMemberships.role, 'HOSPITAL_ADMIN')),
    );

  const pendingInvitations = await db
    .select({
      id: staffInvitations.id,
      role: staffInvitations.role,
      invitedEmail: staffInvitations.invitedEmail,
      invitedPhoneNumber: staffInvitations.invitedPhoneNumber,
      status: staffInvitations.status,
      expiresAt: staffInvitations.expiresAt,
      createdAt: staffInvitations.createdAt,
    })
    .from(staffInvitations)
    .where(
      and(eq(staffInvitations.hospitalId, hospitalId), eq(staffInvitations.role, 'HOSPITAL_ADMIN')),
    )
    .orderBy(desc(staffInvitations.createdAt));

  return {
    hospital,
    verificationHistory,
    hospitalAdmins: admins,
    adminInvitations: pendingInvitations,
  };
}

export type HospitalVerificationAction = 'APPROVE' | 'REJECT' | 'SUSPEND' | 'REACTIVATE';

export async function verifyHospitalDecision(
  db: MediSlotDatabase,
  superAdminUserId: string,
  hospitalId: string,
  action: HospitalVerificationAction,
  input: VerifyDecisionInput,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    const [hospital] = await tx
      .select()
      .from(hospitals)
      .where(eq(hospitals.id, hospitalId))
      .for('update')
      .limit(1);

    if (!hospital) {
      throw new AppError(404, 'NOT_FOUND', 'Hospital not found');
    }

    if (hospital.applicantUserId === superAdminUserId && action === 'APPROVE') {
      // Safeguard against accidental self-approval even if super admin created a test draft
      throw new AppError(
        403,
        'FORBIDDEN',
        'A user cannot approve a hospital application they submitted themselves',
      );
    }

    const fromStatus = hospital.verificationStatus;
    let toStatus: HospitalVerificationStatus;
    let operationalStatus = hospital.operationalStatus;

    switch (action) {
      case 'APPROVE':
        if (hospital.applicationStatus !== 'SUBMITTED') {
          throw new AppError(
            409,
            'CONFLICT',
            'Draft applications must be submitted before they can be approved',
          );
        }
        if (fromStatus !== 'PENDING') {
          throw new AppError(409, 'CONFLICT', `Cannot approve hospital in ${fromStatus} state`);
        }
        toStatus = 'APPROVED';
        operationalStatus = input.activateOperations ? 'ACTIVE' : 'INACTIVE';
        break;
      case 'REJECT':
        if (fromStatus !== 'PENDING') {
          throw new AppError(409, 'CONFLICT', `Cannot reject hospital in ${fromStatus} state`);
        }
        toStatus = 'REJECTED';
        operationalStatus = 'INACTIVE';
        break;
      case 'SUSPEND':
        if (fromStatus !== 'APPROVED') {
          throw new AppError(409, 'CONFLICT', `Only APPROVED hospitals can be suspended`);
        }
        toStatus = 'SUSPENDED';
        operationalStatus = 'INACTIVE';
        break;
      case 'REACTIVATE':
        if (fromStatus !== 'SUSPENDED') {
          throw new AppError(409, 'CONFLICT', `Only SUSPENDED hospitals can be reactivated`);
        }
        toStatus = 'APPROVED';
        operationalStatus = input.activateOperations ? 'ACTIVE' : 'INACTIVE';
        break;
    }

    const [updated] = await tx
      .update(hospitals)
      .set({
        verificationStatus: toStatus,
        verificationReason: input.reason,
        operationalStatus,
        verifiedByUserId: superAdminUserId,
        verifiedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(hospitals.id, hospitalId))
      .returning();

    await tx.insert(hospitalVerificationEvents).values({
      hospitalId,
      actorUserId: superAdminUserId,
      fromStatus,
      toStatus,
      reason: input.reason,
    });

    await appendAuditLog(tx as unknown as MediSlotDatabase, {
      actorUserId: superAdminUserId,
      hospitalId,
      action: `HOSPITAL_${action}D`,
      resourceType: 'hospitals',
      resourceId: hospitalId,
      metadata: {
        fromStatus,
        toStatus,
        operationalStatus,
        reason: input.reason,
      },
      requestId,
    });

    return updated;
  });
}

export async function provisionInitialHospitalAdmin(
  db: MediSlotDatabase,
  superAdminUserId: string,
  hospitalId: string,
  input: ProvisionInitialAdminInput,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    const [hospital] = await tx
      .select()
      .from(hospitals)
      .where(eq(hospitals.id, hospitalId))
      .limit(1);

    if (!hospital) {
      throw new AppError(404, 'NOT_FOUND', 'Hospital not found');
    }
    if (hospital.verificationStatus !== 'APPROVED') {
      throw new AppError(
        409,
        'CONFLICT',
        'Initial Hospital Admin can only be provisioned after hospital verification is APPROVED',
      );
    }

    const normalizedEmail = input.email ? input.email.toLowerCase().trim() : null;
    const normalizedPhone = input.phoneNumber ?? null;

    if (input.mode === 'INVITATION') {
      const rawToken = randomBytes(24).toString('hex');
      const tokenHash = hashInvitationToken(rawToken);
      const expiresAt = new Date(Date.now() + input.expiresInHours * 3600_000);

      const [invitation] = await tx
        .insert(staffInvitations)
        .values({
          hospitalId,
          branchId: null,
          role: 'HOSPITAL_ADMIN',
          invitedEmail: normalizedEmail,
          invitedPhoneNumber: normalizedPhone,
          tokenHash,
          status: 'PENDING',
          invitedByUserId: superAdminUserId,
          expiresAt,
        })
        .returning();

      await appendAuditLog(tx as unknown as MediSlotDatabase, {
        actorUserId: superAdminUserId,
        hospitalId,
        action: 'HOSPITAL_ADMIN_INVITATION_CREATED',
        resourceType: 'staff_invitations',
        resourceId: invitation!.id,
        metadata: {
          role: 'HOSPITAL_ADMIN',
          expiresAt: expiresAt.toISOString(),
        },
        requestId,
      });

      return {
        mode: 'INVITATION' as const,
        invitationId: invitation!.id,
        role: 'HOSPITAL_ADMIN' as const,
        oneTimeToken: rawToken,
        expiresAt: expiresAt.toISOString(),
      };
    }

    // DIRECT_OR_PREPROVISION: find or pre-provision user, then grant HOSPITAL_ADMIN membership
    let targetUser =
      (normalizedPhone
        ? (await tx.select().from(users).where(eq(users.phoneNumber, normalizedPhone)).limit(1))[0]
        : undefined) ??
      (normalizedEmail
        ? (await tx.select().from(users).where(eq(users.email, normalizedEmail)).limit(1))[0]
        : undefined);

    if (!targetUser) {
      const [createdUser] = await tx
        .insert(users)
        .values({
          email: normalizedEmail,
          emailVerified: Boolean(normalizedEmail),
          phoneNumber: normalizedPhone,
          displayName: input.displayName?.trim() || 'Hospital Administrator',
          accountStatus: 'ACTIVE',
        })
        .returning();
      targetUser = createdUser;
    }

    if (!targetUser || targetUser.accountStatus !== 'ACTIVE') {
      throw new AppError(409, 'CONFLICT', 'Target administrator account is not ACTIVE');
    }

    const [existingMembership] = await tx
      .select()
      .from(staffMemberships)
      .where(
        and(
          eq(staffMemberships.userId, targetUser.id),
          eq(staffMemberships.hospitalId, hospitalId),
          eq(staffMemberships.role, 'HOSPITAL_ADMIN'),
          eq(staffMemberships.membershipStatus, 'ACTIVE'),
        ),
      )
      .limit(1);

    if (existingMembership) {
      throw new AppError(
        409,
        'CONFLICT',
        'User already holds an active HOSPITAL_ADMIN membership for this hospital',
      );
    }

    const [membership] = await tx
      .insert(staffMemberships)
      .values({
        userId: targetUser.id,
        hospitalId,
        branchId: null,
        role: 'HOSPITAL_ADMIN',
        membershipStatus: 'ACTIVE',
        grantedByUserId: superAdminUserId,
      })
      .returning();

    await appendAuditLog(tx as unknown as MediSlotDatabase, {
      actorUserId: superAdminUserId,
      hospitalId,
      action: 'HOSPITAL_ADMIN_PROVISIONED',
      resourceType: 'staff_memberships',
      resourceId: membership!.id,
      metadata: {
        targetUserId: targetUser.id,
        role: 'HOSPITAL_ADMIN',
      },
      requestId,
    });

    return {
      mode: 'DIRECT_OR_PREPROVISION' as const,
      membershipId: membership!.id,
      userId: targetUser.id,
      role: 'HOSPITAL_ADMIN' as const,
    };
  });
}

export async function listCatalogDepartments(db: MediSlotDatabase) {
  return db.select().from(departmentCatalog).orderBy(departmentCatalog.name);
}

export async function createCatalogDepartment(
  db: MediSlotDatabase,
  superAdminUserId: string,
  input: CreateCatalogDepartmentInput,
  requestId: string,
) {
  const normalizedCode = input.code.trim().toUpperCase();
  const [existing] = await db
    .select({ id: departmentCatalog.id })
    .from(departmentCatalog)
    .where(eq(departmentCatalog.code, normalizedCode))
    .limit(1);

  if (existing) {
    throw new AppError(409, 'CONFLICT', `Catalog department ${normalizedCode} already exists`);
  }

  const [created] = await db
    .insert(departmentCatalog)
    .values({
      code: normalizedCode,
      name: input.name,
      description: input.description ?? null,
      defaultSpecialties: input.defaultSpecialties,
    })
    .returning();

  await appendAuditLog(db, {
    actorUserId: superAdminUserId,
    hospitalId: null,
    action: 'DEPARTMENT_CATALOG_CREATED',
    resourceType: 'department_catalog',
    resourceId: created!.id,
    metadata: { code: normalizedCode },
    requestId,
  });

  return created;
}

export async function listTokenFeePoliciesAdmin(db: MediSlotDatabase) {
  return db.select().from(tokenFeePolicies).orderBy(desc(tokenFeePolicies.createdAt));
}

export async function createTokenFeePolicyAdmin(
  db: MediSlotDatabase,
  superAdminUserId: string,
  input: UpsertTokenFeePolicyInput,
  requestId: string,
) {
  if (input.hospitalId) {
    const [hospital] = await db
      .select({ id: hospitals.id })
      .from(hospitals)
      .where(eq(hospitals.id, input.hospitalId))
      .limit(1);
    if (!hospital) {
      throw new AppError(404, 'NOT_FOUND', 'Target hospital not found for token fee policy');
    }
  }

  const [created] = await db
    .insert(tokenFeePolicies)
    .values({
      hospitalId: input.hospitalId ?? null,
      branchId: input.branchId ?? null,
      hospitalDepartmentId: input.hospitalDepartmentId ?? null,
      doctorId: input.doctorId ?? null,
      policyName: input.policyName,
      tokenBookingFeePaise: input.tokenBookingFeePaise,
      currency: input.currency,
      isActive: input.isActive,
      createdByUserId: superAdminUserId,
    })
    .returning();

  await appendAuditLog(db, {
    actorUserId: superAdminUserId,
    hospitalId: input.hospitalId ?? null,
    action: 'TOKEN_BOOKING_FEE_POLICY_CREATED',
    resourceType: 'token_fee_policies',
    resourceId: created!.id,
    metadata: {
      tokenBookingFeePaise: created!.tokenBookingFeePaise,
      currency: created!.currency,
      isActive: created!.isActive,
    },
    requestId,
  });

  return created;
}

export async function updateTokenFeePolicyAdmin(
  db: MediSlotDatabase,
  superAdminUserId: string,
  policyId: string,
  input: Partial<UpsertTokenFeePolicyInput>,
  requestId: string,
) {
  const [existing] = await db
    .select()
    .from(tokenFeePolicies)
    .where(eq(tokenFeePolicies.id, policyId))
    .limit(1);

  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Token fee policy not found');
  }

  const [updated] = await db
    .update(tokenFeePolicies)
    .set({
      ...(input.policyName !== undefined ? { policyName: input.policyName } : {}),
      ...(input.tokenBookingFeePaise !== undefined
        ? { tokenBookingFeePaise: input.tokenBookingFeePaise }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(tokenFeePolicies.id, policyId))
    .returning();

  await appendAuditLog(db, {
    actorUserId: superAdminUserId,
    hospitalId: existing.hospitalId,
    action: 'TOKEN_BOOKING_FEE_POLICY_UPDATED',
    resourceType: 'token_fee_policies',
    resourceId: policyId,
    metadata: {
      previousTokenBookingFeePaise: existing.tokenBookingFeePaise,
      newTokenBookingFeePaise: updated!.tokenBookingFeePaise,
      isActive: updated!.isActive,
    },
    requestId,
  });

  return updated;
}

export async function listPlatformAuditLogs(db: MediSlotDatabase, limit = 100) {
  return db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(Math.min(Math.max(limit, 1), 250));
}
