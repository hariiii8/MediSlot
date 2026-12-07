import type {
  AccountStatus,
  ApplicationRole,
  AuthMeResponse,
  SelectedHospitalContext,
  VerifiedDoctorSummary,
  VerifiedHospitalMembershipSummary,
} from '@medislot/shared';
import type { VerifiedFirebaseIdentity } from './token-verifier.js';

export interface SyncedUserRecord {
  readonly id: string;
  readonly firebaseUid: string | null;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly phoneNumber: string | null;
  readonly displayName: string;
  readonly avatarUrl: string | null;
  readonly isPlatformSuperAdmin: boolean;
  readonly accountStatus: AccountStatus;
}

export interface LoadedAuthProfile {
  readonly user: SyncedUserRecord;
  readonly staffMemberships: ReadonlyArray<VerifiedHospitalMembershipSummary>;
  readonly doctorProfile: VerifiedDoctorSummary | null;
  readonly patientProfileId: string | null;
  readonly selectedContext: SelectedHospitalContext | null;
}

export interface AuditEventInput {
  readonly actorUserId?: string | null;
  readonly hospitalId?: string | null;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly metadata?: Record<string, unknown>;
  readonly requestId: string;
}

export interface AuthRepository {
  syncFirebaseUser(identity: VerifiedFirebaseIdentity): Promise<SyncedUserRecord>;
  getUserAuthProfile(userId: string): Promise<LoadedAuthProfile | null>;
  setActiveHospitalContext(
    userId: string,
    hospitalId: string,
    branchId: string | null,
  ): Promise<SelectedHospitalContext>;
  clearActiveHospitalContext(userId: string): Promise<void>;
  writeAuditEvent(input: AuditEventInput): Promise<void>;
}

/**
 * Derives available MediSlot application roles strictly from verified database records.
 * Never assumes every authenticated user is a patient unless a patient profile exists.
 */
export function computeAvailableRoles(profile: LoadedAuthProfile): ApplicationRole[] {
  const roles = new Set<ApplicationRole>();

  if (profile.user.isPlatformSuperAdmin) {
    roles.add('PLATFORM_SUPER_ADMIN');
  }
  if (profile.patientProfileId) {
    roles.add('PATIENT');
  }
  if (profile.doctorProfile && profile.doctorProfile.professionalStatus === 'ACTIVE') {
    roles.add('DOCTOR');
  }
  for (const membership of profile.staffMemberships) {
    if (membership.membershipStatus === 'ACTIVE') {
      roles.add(membership.role);
    }
  }

  return Array.from(roles);
}

export function toAuthMeResponse(profile: LoadedAuthProfile): AuthMeResponse {
  return {
    userId: profile.user.id,
    displayName: profile.user.displayName,
    email: profile.user.email,
    emailVerified: profile.user.emailVerified,
    phoneNumber: profile.user.phoneNumber,
    avatarUrl: profile.user.avatarUrl,
    accountStatus: profile.user.accountStatus,
    isPlatformSuperAdmin: profile.user.isPlatformSuperAdmin,
    availableRoles: computeAvailableRoles(profile),
    staffMemberships: profile.staffMemberships,
    doctorProfile: profile.doctorProfile,
    patientProfileId: profile.patientProfileId,
    selectedContext: profile.selectedContext,
  };
}
