import { z } from 'zod';
import type { ApplicationRole } from './roles.js';

export const ACCOUNT_STATUSES = [
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
  'PENDING_VERIFICATION',
] as const;

export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const HOSPITAL_STAFF_ROLE_LIST = [
  'HOSPITAL_ADMIN',
  'HOSPITAL_MANAGER',
  'RECEPTIONIST',
  'QUEUE_MANAGER',
  'BILLING_STAFF',
] as const;

export type HospitalStaffRoleType = (typeof HOSPITAL_STAFF_ROLE_LIST)[number];

export const MEMBERSHIP_STATUSES = ['ACTIVE', 'INVITED', 'SUSPENDED', 'REVOKED'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

/**
 * Normalizes an Indian mobile phone number into E.164 format (`+91XXXXXXXXXX`).
 * Accepts 10-digit numbers starting with 6-9, with optional `0`, `91`, or `+91` prefixes
 * and common spaces/hyphens.
 */
export function normalizeIndianPhoneToE164(rawInput: string): string | null {
  const cleaned = rawInput.replace(/[\s\-().]/g, '');

  let nationalTenDigits: string | null = null;
  if (/^\+91[6-9]\d{9}$/.test(cleaned)) {
    nationalTenDigits = cleaned.slice(3);
  } else if (/^91[6-9]\d{9}$/.test(cleaned)) {
    nationalTenDigits = cleaned.slice(2);
  } else if (/^0[6-9]\d{9}$/.test(cleaned)) {
    nationalTenDigits = cleaned.slice(1);
  } else if (/^[6-9]\d{9}$/.test(cleaned)) {
    nationalTenDigits = cleaned;
  }

  return nationalTenDigits ? `+91${nationalTenDigits}` : null;
}

export const indianPhoneInputSchema = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const normalized = normalizeIndianPhoneToE164(value);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a valid 10-digit Indian mobile number (e.g. +91 9876543210)',
      });
      return z.NEVER;
    }
    return normalized;
  });

export const selectHospitalContextSchema = z.object({
  hospitalId: z.string().uuid('hospitalId must be a valid UUID'),
  branchId: z.string().uuid('branchId must be a valid UUID').nullable().optional(),
});

export type SelectHospitalContextInput = z.infer<typeof selectHospitalContextSchema>;

export interface VerifiedHospitalMembershipSummary {
  readonly membershipId: string;
  readonly hospitalId: string;
  readonly hospitalName: string;
  readonly branchId: string | null;
  readonly role: HospitalStaffRoleType;
  readonly membershipStatus: MembershipStatus;
}

export interface VerifiedDoctorAssignmentSummary {
  readonly assignmentId: string;
  readonly hospitalId: string;
  readonly hospitalName: string;
  readonly branchId: string;
  readonly hospitalDepartmentId: string;
  readonly isActive: boolean;
}

export interface VerifiedDoctorSummary {
  readonly doctorProfileId: string;
  readonly registrationNumber: string;
  readonly professionalStatus: 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE' | 'SUSPENDED';
  readonly assignments: ReadonlyArray<VerifiedDoctorAssignmentSummary>;
}

export interface SelectedHospitalContext {
  readonly hospitalId: string;
  readonly hospitalName: string;
  readonly branchId: string | null;
  readonly contextType: 'STAFF' | 'DOCTOR';
  readonly role: HospitalStaffRoleType | 'DOCTOR';
}

export interface AuthMeResponse {
  readonly userId: string;
  readonly displayName: string;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly phoneNumber: string | null;
  readonly avatarUrl: string | null;
  readonly accountStatus: AccountStatus;
  readonly isPlatformSuperAdmin: boolean;
  readonly availableRoles: ReadonlyArray<ApplicationRole>;
  readonly staffMemberships: ReadonlyArray<VerifiedHospitalMembershipSummary>;
  readonly doctorProfile: VerifiedDoctorSummary | null;
  readonly patientProfileId: string | null;
  readonly selectedContext: SelectedHospitalContext | null;
}

export interface AuthServiceStatusResponse {
  readonly firebaseAdminConfigured: boolean;
  readonly databaseConfigured: boolean;
  readonly supportedProviders: ReadonlyArray<'phone_otp' | 'google_sign_in'>;
}
