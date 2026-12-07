import { createHash } from 'node:crypto';
import {
  appendAuditLog,
  hospitals,
  staffInvitations,
  staffMemberships,
  type MediSlotDatabase,
} from '@medislot/database';
import { and, eq } from 'drizzle-orm';
import type { AuthenticatedRequestContext } from '../middleware/auth.js';
import { AppError } from '../middleware/error-handler.js';

export function hashInvitationToken(rawToken: string): string {
  return createHash('sha256').update(rawToken.trim()).digest('hex');
}

export async function acceptStaffInvitation(
  db: MediSlotDatabase,
  actor: AuthenticatedRequestContext,
  rawToken: string,
  requestId: string,
) {
  const tokenHash = hashInvitationToken(rawToken);

  return db.transaction(async (tx) => {
    const [invitation] = await tx
      .select()
      .from(staffInvitations)
      .where(eq(staffInvitations.tokenHash, tokenHash))
      .limit(1);

    if (!invitation) {
      throw new AppError(404, 'NOT_FOUND', 'Invitation token is invalid or unrecognized');
    }

    if (invitation.status !== 'PENDING') {
      throw new AppError(
        409,
        'CONFLICT',
        `Invitation has already been ${invitation.status.toLowerCase()}`,
      );
    }

    if (invitation.expiresAt <= new Date()) {
      await tx
        .update(staffInvitations)
        .set({ status: 'EXPIRED', updatedAt: new Date() })
        .where(eq(staffInvitations.id, invitation.id));
      throw new AppError(409, 'CONFLICT', 'This invitation token has expired');
    }

    const [hospital] = await tx
      .select({
        id: hospitals.id,
        name: hospitals.name,
        verificationStatus: hospitals.verificationStatus,
      })
      .from(hospitals)
      .where(eq(hospitals.id, invitation.hospitalId))
      .limit(1);

    if (!hospital || hospital.verificationStatus !== 'APPROVED') {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Invitations can only be accepted for approved hospitals',
      );
    }

    // Enforce verified identity match
    const emailMatches =
      Boolean(invitation.invitedEmail) &&
      actor.emailVerified &&
      actor.email?.toLowerCase() === invitation.invitedEmail?.toLowerCase();
    const phoneMatches =
      Boolean(invitation.invitedPhoneNumber) && actor.phoneNumber === invitation.invitedPhoneNumber;

    if (!emailMatches && !phoneMatches) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Your verified sign-in email or phone number does not match this invitation',
      );
    }

    const [existingMembership] = await tx
      .select()
      .from(staffMemberships)
      .where(
        and(
          eq(staffMemberships.userId, actor.userId),
          eq(staffMemberships.hospitalId, invitation.hospitalId),
          eq(staffMemberships.role, invitation.role),
          eq(staffMemberships.membershipStatus, 'ACTIVE'),
        ),
      )
      .limit(1);

    let membership = existingMembership;
    if (!membership) {
      const [created] = await tx
        .insert(staffMemberships)
        .values({
          userId: actor.userId,
          hospitalId: invitation.hospitalId,
          branchId: invitation.branchId,
          role: invitation.role,
          membershipStatus: 'ACTIVE',
          grantedByUserId: invitation.invitedByUserId,
        })
        .returning();
      membership = created;
    }

    await tx
      .update(staffInvitations)
      .set({
        status: 'ACCEPTED',
        acceptedByUserId: actor.userId,
        acceptedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(staffInvitations.id, invitation.id));

    await appendAuditLog(tx as unknown as MediSlotDatabase, {
      actorUserId: actor.userId,
      hospitalId: invitation.hospitalId,
      action: 'STAFF_INVITATION_ACCEPTED',
      resourceType: 'staff_memberships',
      resourceId: membership?.id ?? invitation.id,
      metadata: {
        invitationId: invitation.id,
        role: invitation.role,
        branchId: invitation.branchId,
      },
      requestId,
    });

    return {
      hospitalId: hospital.id,
      hospitalName: hospital.name,
      role: invitation.role,
      branchId: invitation.branchId,
      membershipId: membership?.id ?? null,
    };
  });
}
