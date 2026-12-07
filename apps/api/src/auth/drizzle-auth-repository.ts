import {
  appendAuditLog,
  doctorBranchAssignments,
  doctorProfiles,
  hospitalBranches,
  hospitals,
  patientProfiles,
  staffMemberships,
  userActiveContexts,
  users,
  type MediSlotDatabase,
  type UserRecord,
} from '@medislot/database';
import type {
  SelectedHospitalContext,
  VerifiedDoctorSummary,
  VerifiedHospitalMembershipSummary,
} from '@medislot/shared';
import { and, eq } from 'drizzle-orm';
import { AppError } from '../middleware/error-handler.js';
import type {
  AuditEventInput,
  AuthRepository,
  LoadedAuthProfile,
  SyncedUserRecord,
} from './auth-repository.js';
import type { VerifiedFirebaseIdentity } from './token-verifier.js';

function toSyncedUserRecord(row: UserRecord): SyncedUserRecord {
  return {
    id: row.id,
    firebaseUid: row.firebaseUid,
    email: row.email,
    emailVerified: row.emailVerified,
    phoneNumber: row.phoneNumber,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl,
    isPlatformSuperAdmin: row.isPlatformSuperAdmin,
    accountStatus: row.accountStatus,
  };
}

function getPgErrorInfo(err: unknown): { code?: string; constraint?: string } {
  if (!err || typeof err !== 'object') {
    return {};
  }
  const record = err as { code?: unknown; constraint?: unknown };
  return {
    code: typeof record.code === 'string' ? record.code : undefined,
    constraint: typeof record.constraint === 'string' ? record.constraint : undefined,
  };
}

function resolveFallbackDisplayName(identity: VerifiedFirebaseIdentity): string {
  if (identity.displayName && identity.displayName.trim().length > 0) {
    return identity.displayName.trim().slice(0, 160);
  }
  if (identity.phoneNumber) {
    return 'MediSlot User';
  }
  return 'MediSlot Member';
}

function validateContextAgainstMemberships(
  hospitalId: string,
  branchId: string | null,
  staffRows: ReadonlyArray<VerifiedHospitalMembershipSummary>,
  doctorSummary: VerifiedDoctorSummary | null,
): SelectedHospitalContext | null {
  const matchingStaff = staffRows.find((membership) => {
    if (membership.membershipStatus !== 'ACTIVE' || membership.hospitalId !== hospitalId) {
      return false;
    }
    if (membership.branchId !== null) {
      // Branch-scoped staff member can only select their assigned branch (or default to it)
      return branchId === null || branchId === membership.branchId;
    }
    return true;
  });

  if (matchingStaff) {
    return {
      hospitalId: matchingStaff.hospitalId,
      hospitalName: matchingStaff.hospitalName,
      branchId: branchId ?? matchingStaff.branchId,
      contextType: 'STAFF',
      role: matchingStaff.role,
    };
  }

  if (doctorSummary && doctorSummary.professionalStatus === 'ACTIVE') {
    const matchingDoctorAssignment = doctorSummary.assignments.find((assignment) => {
      if (!assignment.isActive || assignment.hospitalId !== hospitalId) {
        return false;
      }
      return branchId === null || branchId === assignment.branchId;
    });

    if (matchingDoctorAssignment) {
      return {
        hospitalId: matchingDoctorAssignment.hospitalId,
        hospitalName: matchingDoctorAssignment.hospitalName,
        branchId: branchId ?? matchingDoctorAssignment.branchId,
        contextType: 'DOCTOR',
        role: 'DOCTOR',
      };
    }
  }

  return null;
}

export function createDrizzleAuthRepository(db: MediSlotDatabase): AuthRepository {
  async function loadUserMembershipsAndContext(userRow: UserRecord): Promise<LoadedAuthProfile> {
    const staffQueryRows = await db
      .select({
        membershipId: staffMemberships.id,
        hospitalId: staffMemberships.hospitalId,
        hospitalName: hospitals.name,
        branchId: staffMemberships.branchId,
        role: staffMemberships.role,
        membershipStatus: staffMemberships.membershipStatus,
      })
      .from(staffMemberships)
      .innerJoin(hospitals, eq(staffMemberships.hospitalId, hospitals.id))
      .where(
        and(
          eq(staffMemberships.userId, userRow.id),
          eq(staffMemberships.membershipStatus, 'ACTIVE'),
        ),
      );

    const staffList: VerifiedHospitalMembershipSummary[] = staffQueryRows;

    const [doctorRow] = await db
      .select()
      .from(doctorProfiles)
      .where(eq(doctorProfiles.userId, userRow.id))
      .limit(1);

    let doctorSummary: VerifiedDoctorSummary | null = null;
    if (doctorRow) {
      const assignments = await db
        .select({
          assignmentId: doctorBranchAssignments.id,
          hospitalId: doctorBranchAssignments.hospitalId,
          hospitalName: hospitals.name,
          branchId: doctorBranchAssignments.branchId,
          hospitalDepartmentId: doctorBranchAssignments.hospitalDepartmentId,
          isActive: doctorBranchAssignments.isActive,
        })
        .from(doctorBranchAssignments)
        .innerJoin(hospitals, eq(doctorBranchAssignments.hospitalId, hospitals.id))
        .where(
          and(
            eq(doctorBranchAssignments.doctorId, doctorRow.id),
            eq(doctorBranchAssignments.isActive, true),
          ),
        );

      doctorSummary = {
        doctorProfileId: doctorRow.id,
        registrationNumber: doctorRow.registrationNumber,
        professionalStatus: doctorRow.professionalStatus,
        assignments,
      };
    }

    const [primaryPatient] = await db
      .select({ id: patientProfiles.id })
      .from(patientProfiles)
      .where(
        and(eq(patientProfiles.userId, userRow.id), eq(patientProfiles.isPrimaryProfile, true)),
      )
      .limit(1);

    const [savedContext] = await db
      .select()
      .from(userActiveContexts)
      .where(eq(userActiveContexts.userId, userRow.id))
      .limit(1);

    const selectedContext = savedContext
      ? validateContextAgainstMemberships(
          savedContext.hospitalId,
          savedContext.branchId,
          staffList,
          doctorSummary,
        )
      : null;

    return {
      user: toSyncedUserRecord(userRow),
      staffMemberships: staffList,
      doctorProfile: doctorSummary,
      patientProfileId: primaryPatient?.id ?? null,
      selectedContext,
    };
  }

  return {
    async syncFirebaseUser(identity: VerifiedFirebaseIdentity): Promise<SyncedUserRecord> {
      const normalizedEmail = identity.email ? identity.email.trim().toLowerCase() : null;
      const normalizedPhone = identity.phoneNumber ? identity.phoneNumber.trim() : null;

      try {
        return await db.transaction(async (tx) => {
          const [existingByUid] = await tx
            .select()
            .from(users)
            .where(eq(users.firebaseUid, identity.uid))
            .limit(1);

          if (existingByUid) {
            if (normalizedPhone && existingByUid.phoneNumber !== normalizedPhone) {
              const [phoneOwner] = await tx
                .select({ id: users.id })
                .from(users)
                .where(eq(users.phoneNumber, normalizedPhone))
                .limit(1);
              if (phoneOwner && phoneOwner.id !== existingByUid.id) {
                throw new AppError(
                  409,
                  'ACCOUNT_LINKING_CONFLICT',
                  'This phone number is already associated with a different MediSlot account',
                );
              }
            }

            if (
              normalizedEmail &&
              identity.emailVerified &&
              existingByUid.email !== normalizedEmail
            ) {
              const [emailOwner] = await tx
                .select({ id: users.id })
                .from(users)
                .where(eq(users.email, normalizedEmail))
                .limit(1);
              if (emailOwner && emailOwner.id !== existingByUid.id) {
                throw new AppError(
                  409,
                  'ACCOUNT_LINKING_CONFLICT',
                  'This verified email address is already associated with a different MediSlot account',
                );
              }
            }

            const updates: Partial<typeof users.$inferInsert> = {};
            if (!existingByUid.phoneNumber && normalizedPhone) {
              updates.phoneNumber = normalizedPhone;
            }
            if (!existingByUid.email && normalizedEmail && identity.emailVerified) {
              updates.email = normalizedEmail;
              updates.emailVerified = true;
            } else if (
              existingByUid.email === normalizedEmail &&
              identity.emailVerified &&
              !existingByUid.emailVerified
            ) {
              updates.emailVerified = true;
            }
            if (!existingByUid.avatarUrl && identity.photoUrl) {
              updates.avatarUrl = identity.photoUrl;
            }
            if (
              (existingByUid.displayName === 'MediSlot User' ||
                existingByUid.displayName === 'MediSlot Member') &&
              identity.displayName
            ) {
              updates.displayName = identity.displayName.slice(0, 160);
            }

            if (Object.keys(updates).length > 0 && existingByUid.accountStatus === 'ACTIVE') {
              updates.updatedAt = new Date();
              const [updated] = await tx
                .update(users)
                .set(updates)
                .where(eq(users.id, existingByUid.id))
                .returning();
              return toSyncedUserRecord(updated ?? existingByUid);
            }

            return toSyncedUserRecord(existingByUid);
          }

          // Safe account-linking check ONLY on verified phone number or verified email
          const [phoneCandidate] = normalizedPhone
            ? await tx.select().from(users).where(eq(users.phoneNumber, normalizedPhone)).limit(1)
            : [undefined];

          const [emailCandidate] =
            normalizedEmail && identity.emailVerified
              ? await tx.select().from(users).where(eq(users.email, normalizedEmail)).limit(1)
              : [undefined];

          if (phoneCandidate && emailCandidate && phoneCandidate.id !== emailCandidate.id) {
            throw new AppError(
              409,
              'ACCOUNT_LINKING_CONFLICT',
              'Verified phone number and email belong to two separate MediSlot accounts',
            );
          }

          const linkCandidate = phoneCandidate ?? emailCandidate;

          if (linkCandidate) {
            if (linkCandidate.firebaseUid && linkCandidate.firebaseUid !== identity.uid) {
              throw new AppError(
                409,
                'ACCOUNT_LINKING_CONFLICT',
                'An existing MediSlot account is already linked to a different authentication identity',
              );
            }

            if (linkCandidate.accountStatus !== 'ACTIVE') {
              return toSyncedUserRecord(linkCandidate);
            }

            const [linked] = await tx
              .update(users)
              .set({
                firebaseUid: identity.uid,
                ...(normalizedPhone && !linkCandidate.phoneNumber
                  ? { phoneNumber: normalizedPhone }
                  : {}),
                ...(normalizedEmail && identity.emailVerified && !linkCandidate.email
                  ? { email: normalizedEmail, emailVerified: true }
                  : {}),
                ...(identity.emailVerified && linkCandidate.email === normalizedEmail
                  ? { emailVerified: true }
                  : {}),
                ...(identity.photoUrl && !linkCandidate.avatarUrl
                  ? { avatarUrl: identity.photoUrl }
                  : {}),
                updatedAt: new Date(),
              })
              .where(eq(users.id, linkCandidate.id))
              .returning();

            return toSyncedUserRecord(linked ?? linkCandidate);
          }

          // No existing user matched — create new MediSlot account (store verified email only)
          const [inserted] = await tx
            .insert(users)
            .values({
              firebaseUid: identity.uid,
              email: normalizedEmail && identity.emailVerified ? normalizedEmail : null,
              emailVerified: Boolean(normalizedEmail && identity.emailVerified),
              phoneNumber: normalizedPhone,
              displayName: resolveFallbackDisplayName(identity),
              avatarUrl: identity.photoUrl,
              accountStatus: 'ACTIVE',
            })
            .returning();

          if (!inserted) {
            throw new AppError(500, 'INTERNAL_SERVER_ERROR', 'Failed to synchronize user account');
          }

          return toSyncedUserRecord(inserted);
        });
      } catch (err) {
        if (err instanceof AppError) {
          throw err;
        }
        const pgInfo = getPgErrorInfo(err);
        if (pgInfo.code === '23505') {
          if (pgInfo.constraint === 'users_firebase_uid_uq') {
            const [existing] = await db
              .select()
              .from(users)
              .where(eq(users.firebaseUid, identity.uid))
              .limit(1);
            if (existing) {
              return toSyncedUserRecord(existing);
            }
          }
          throw new AppError(
            409,
            'ACCOUNT_LINKING_CONFLICT',
            'Account synchronization conflicted with an existing verified contact',
          );
        }
        throw err;
      }
    },

    async getUserAuthProfile(userId: string): Promise<LoadedAuthProfile | null> {
      const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!userRow) {
        return null;
      }
      return loadUserMembershipsAndContext(userRow);
    },

    async setActiveHospitalContext(
      userId: string,
      hospitalId: string,
      branchId: string | null,
    ): Promise<SelectedHospitalContext> {
      const profile = await this.getUserAuthProfile(userId);
      if (!profile) {
        throw new AppError(404, 'NOT_FOUND', 'User profile not found');
      }

      if (branchId) {
        const [branch] = await db
          .select({ id: hospitalBranches.id })
          .from(hospitalBranches)
          .where(
            and(
              eq(hospitalBranches.id, branchId),
              eq(hospitalBranches.hospitalId, hospitalId),
              eq(hospitalBranches.isActive, true),
            ),
          )
          .limit(1);

        if (!branch) {
          throw new AppError(
            403,
            'TENANT_ISOLATION_VIOLATION',
            'Branch does not belong to the requested hospital or is inactive',
          );
        }
      }

      const validatedContext = validateContextAgainstMemberships(
        hospitalId,
        branchId,
        profile.staffMemberships,
        profile.doctorProfile,
      );

      if (!validatedContext) {
        throw new AppError(
          403,
          'TENANT_ISOLATION_VIOLATION',
          'User does not hold an active membership or doctor assignment for this hospital context',
        );
      }

      await db
        .insert(userActiveContexts)
        .values({
          userId,
          hospitalId: validatedContext.hospitalId,
          branchId: validatedContext.branchId,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: userActiveContexts.userId,
          set: {
            hospitalId: validatedContext.hospitalId,
            branchId: validatedContext.branchId,
            updatedAt: new Date(),
          },
        });

      return validatedContext;
    },

    async clearActiveHospitalContext(userId: string): Promise<void> {
      await db.delete(userActiveContexts).where(eq(userActiveContexts.userId, userId));
    },

    async writeAuditEvent(input: AuditEventInput): Promise<void> {
      await appendAuditLog(db, input);
    },
  };
}
