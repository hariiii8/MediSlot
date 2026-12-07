import { SUPPORTED_CURRENCY } from '@medislot/shared';
import { z } from 'zod';

export const HOSPITAL_STAFF_ROLES = [
  'HOSPITAL_ADMIN',
  'HOSPITAL_MANAGER',
  'RECEPTIONIST',
  'QUEUE_MANAGER',
  'BILLING_STAFF',
] as const;

export type HospitalStaffRole = (typeof HOSPITAL_STAFF_ROLES)[number];

export const normalizedEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Invalid email address')
  .max(320);

export const normalizedE164PhoneSchema = z
  .string()
  .trim()
  .regex(
    /^\+[1-9]\d{6,14}$/,
    'Phone number must be in normalized E.164 format (e.g. +919876543210)',
  );

export const createUserInputSchema = z.object({
  firebaseUid: z.string().trim().min(1).max(128).nullable().optional(),
  email: normalizedEmailSchema.nullable().optional(),
  phoneNumber: normalizedE164PhoneSchema.nullable().optional(),
  displayName: z.string().trim().min(1).max(160),
  avatarUrl: z.string().trim().url().nullable().optional(),
});

export const createHospitalInputSchema = z.object({
  name: z.string().trim().min(2).max(200),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens')
    .max(120),
  registrationNumber: z.string().trim().min(3).max(100),
  description: z.string().trim().max(2000).nullable().optional(),
  contactEmail: normalizedEmailSchema,
  contactPhone: normalizedE164PhoneSchema,
  address: z.string().trim().min(5).max(500),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(3).max(20),
});

export const createDoctorBranchAssignmentInputSchema = z.object({
  hospitalId: z.string().uuid(),
  branchId: z.string().uuid(),
  hospitalDepartmentId: z.string().uuid(),
  doctorId: z.string().uuid(),
  consultationFeePaise: z.number().int().nonnegative(),
  consultationFeeCurrency: z.literal(SUPPORTED_CURRENCY).default(SUPPORTED_CURRENCY),
});

export const createTokenFeePolicyInputSchema = z
  .object({
    hospitalId: z.string().uuid().nullable().optional(),
    branchId: z.string().uuid().nullable().optional(),
    hospitalDepartmentId: z.string().uuid().nullable().optional(),
    doctorId: z.string().uuid().nullable().optional(),
    policyName: z.string().trim().min(2).max(120),
    tokenBookingFeePaise: z.number().int().nonnegative(),
    currency: z.literal(SUPPORTED_CURRENCY).default(SUPPORTED_CURRENCY),
    effectiveFrom: z.coerce.date().optional(),
    effectiveUntil: z.coerce.date().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if ((data.branchId || data.hospitalDepartmentId) && !data.hospitalId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['hospitalId'],
        message: 'hospitalId is required when branchId or hospitalDepartmentId is specified',
      });
    }
    if (data.effectiveFrom && data.effectiveUntil && data.effectiveUntil <= data.effectiveFrom) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['effectiveUntil'],
        message: 'effectiveUntil must be strictly after effectiveFrom',
      });
    }
  });

export const createStaffMembershipInputSchema = z
  .object({
    actorUserId: z.string().uuid(),
    userId: z.string().uuid(),
    hospitalId: z.string().uuid(),
    branchId: z.string().uuid().nullable().optional(),
    role: z.enum(HOSPITAL_STAFF_ROLES),
  })
  .superRefine((data, ctx) => {
    if (data.actorUserId === data.userId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['userId'],
        message: 'Users cannot grant staff roles to themselves',
      });
    }
  });

const REDACTED_AUDIT_KEYS = new Set([
  'password',
  'token',
  'idtoken',
  'invitationtoken',
  'tokenhash',
  'secret',
  'privatekey',
  'otp',
  'authorization',
  'cookie',
  'databaseurl',
]);

/**
 * Strips sensitive credential or authentication keys before persisting audit metadata.
 */
export function sanitizeAuditMetadata(metadata: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (REDACTED_AUDIT_KEYS.has(key.toLowerCase())) {
      sanitized[key] = '[REDACTED]';
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      sanitized[key] = sanitizeAuditMetadata(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}
