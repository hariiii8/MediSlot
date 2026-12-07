import { z } from 'zod';
import { indianPhoneInputSchema, HOSPITAL_STAFF_ROLE_LIST } from './auth.js';
import { SUPPORTED_CURRENCY } from './fees.js';

export const HOSPITAL_TYPES = [
  'GENERAL_HOSPITAL',
  'MULTI_SPECIALTY',
  'SPECIALTY_CLINIC',
  'DIAGNOSTIC_CENTER',
  'MEDICAL_COLLEGE',
] as const;

export type HospitalType = (typeof HOSPITAL_TYPES)[number];

export const HOSPITAL_VERIFICATION_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'SUSPENDED',
] as const;

export type HospitalVerificationStatus = (typeof HOSPITAL_VERIFICATION_STATUSES)[number];

export const HOSPITAL_OPERATIONAL_STATUSES = [
  'ACTIVE',
  'INACTIVE',
  'MAINTENANCE',
  'CLOSED',
] as const;

export type HospitalOperationalStatus = (typeof HOSPITAL_OPERATIONAL_STATUSES)[number];

export const HOSPITAL_APPLICATION_STATUSES = ['DRAFT', 'SUBMITTED'] as const;
export type HospitalApplicationStatus = (typeof HOSPITAL_APPLICATION_STATUSES)[number];

export const SCHEDULE_EXCEPTION_TYPES = [
  'LEAVE',
  'HOLIDAY',
  'UNAVAILABLE',
  'OVERRIDE_HOURS',
] as const;
export type ScheduleExceptionType = (typeof SCHEDULE_EXCEPTION_TYPES)[number];

const hhmmSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in 24-hour HH:MM format');

const dateIsoSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

export const authorizedRepresentativeSchema = z.object({
  name: z.string().trim().min(2).max(160),
  designation: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(320),
  phoneNumber: indianPhoneInputSchema,
});

export const supportingDocumentSchema = z.object({
  documentType: z.string().trim().min(2).max(80),
  fileName: z.string().trim().min(1).max(200),
  documentUrl: z.string().trim().url('Document URL must be a valid URL'),
  referenceNumber: z.string().trim().max(100).optional(),
  uploadedAt: z.string().trim().min(1),
});

export const createHospitalApplicationSchema = z.object({
  name: z.string().trim().min(2).max(200),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens')
    .max(120),
  registrationNumber: z.string().trim().min(3).max(100),
  hospitalType: z.enum(HOSPITAL_TYPES).default('MULTI_SPECIALTY'),
  description: z.string().trim().max(2000).nullable().optional(),
  contactEmail: z.string().trim().toLowerCase().email().max(320),
  contactPhone: indianPhoneInputSchema,
  websiteUrl: z.string().trim().url().nullable().optional(),
  address: z.string().trim().min(5).max(500),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(3).max(20),
  country: z.string().trim().min(2).max(100).default('India'),
  authorizedRepresentative: authorizedRepresentativeSchema,
  supportingDocuments: z.array(supportingDocumentSchema).default([]),
  additionalNotes: z.string().trim().max(2000).nullable().optional(),
  submitImmediately: z.boolean().default(false),
});

export const updateHospitalApplicationSchema = createHospitalApplicationSchema
  .omit({ submitImmediately: true })
  .partial();

export const verifyHospitalDecisionSchema = z.object({
  reason: z.string().trim().min(3, 'A clear verification reason is required').max(1000),
  activateOperations: z.boolean().optional().default(true),
});

export const provisionInitialAdminSchema = z
  .object({
    mode: z.enum(['DIRECT_OR_PREPROVISION', 'INVITATION']),
    email: z.string().trim().toLowerCase().email().max(320).nullable().optional(),
    phoneNumber: indianPhoneInputSchema.nullable().optional(),
    displayName: z.string().trim().min(2).max(160).optional(),
    expiresInHours: z.coerce.number().int().min(1).max(168).default(72),
  })
  .superRefine((data, ctx) => {
    if (!data.email && !data.phoneNumber) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['email'],
        message: 'Provide at least an email address or Indian phone number',
      });
    }
  });

export const acceptStaffInvitationSchema = z.object({
  invitationToken: z.string().trim().min(16).max(256),
});

export const branchOperatingConfigSchema = z.object({
  openingTime: hhmmSchema.optional(),
  closingTime: hhmmSchema.optional(),
  workingDays: z.array(z.string().trim().min(2).max(16)).optional(),
  maxTokensPerSession: z.coerce.number().int().min(1).max(1000).optional(),
});

export const createBranchSchema = z.object({
  name: z.string().trim().min(2).max(200),
  branchCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,40}$/, 'Branch code must be 2-40 uppercase alphanumeric characters'),
  address: z.string().trim().min(5).max(500),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(3).max(20),
  contactPhone: indianPhoneInputSchema,
  timezone: z.string().trim().min(3).max(64).default('Asia/Kolkata'),
  operatingConfig: branchOperatingConfigSchema.default({}),
});

export const updateBranchSchema = createBranchSchema
  .partial()
  .extend({ isActive: z.boolean().optional() });

export const createBranchHolidaySchema = z
  .object({
    holidayDate: dateIsoSchema,
    name: z.string().trim().min(2).max(160),
    reason: z.string().trim().max(500).nullable().optional(),
    isFullDay: z.boolean().default(true),
    startTime: hhmmSchema.nullable().optional(),
    endTime: hhmmSchema.nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.isFullDay && (!data.startTime || !data.endTime || data.endTime <= data.startTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['startTime'],
        message: 'Partial-day holidays require valid startTime and endTime (endTime > startTime)',
      });
    }
  });

export const createCatalogDepartmentSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,60}$/, 'Code must be uppercase alphanumeric/underscore/hyphen'),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).nullable().optional(),
  defaultSpecialties: z.array(z.string().trim().min(1).max(100)).default([]),
});

export const createHospitalDepartmentSchema = z.object({
  catalogDepartmentId: z.string().uuid().nullable().optional(),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,60}$/, 'Department code must be uppercase alphanumeric'),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).nullable().optional(),
  specialties: z.array(z.string().trim().min(1).max(100)).default([]),
});

export const updateHospitalDepartmentSchema = createHospitalDepartmentSchema
  .omit({ catalogDepartmentId: true })
  .partial()
  .extend({
    status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).optional(),
  });

export const createDoctorSchema = z
  .object({
    fullName: z.string().trim().min(2).max(160),
    registrationNumber: z.string().trim().min(3).max(100),
    qualifications: z.array(z.string().trim().min(1).max(80)).default([]),
    specialties: z.array(z.string().trim().min(1).max(80)).default([]),
    biography: z.string().trim().max(2000).nullable().optional(),
    experienceYears: z.coerce.number().int().min(0).max(80).default(0),
    profileImageUrl: z.string().trim().url().nullable().optional(),
    contactEmail: z.string().trim().toLowerCase().email().max(320).nullable().optional(),
    contactPhone: indianPhoneInputSchema.nullable().optional(),
    verificationNotes: z.string().trim().max(1000).nullable().optional(),
    branchId: z.string().uuid(),
    hospitalDepartmentId: z.string().uuid(),
    consultationFeePaise: z.coerce.number().int().nonnegative(),
  })
  .superRefine((data, ctx) => {
    if (!data.contactEmail && !data.contactPhone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['contactEmail'],
        message: 'Doctor requires at least a contact email or Indian mobile number',
      });
    }
  });

export const updateDoctorProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  qualifications: z.array(z.string().trim().min(1).max(80)).optional(),
  specialties: z.array(z.string().trim().min(1).max(80)).optional(),
  biography: z.string().trim().max(2000).nullable().optional(),
  experienceYears: z.coerce.number().int().min(0).max(80).optional(),
  profileImageUrl: z.string().trim().url().nullable().optional(),
  verificationNotes: z.string().trim().max(1000).nullable().optional(),
  professionalStatus: z.enum(['ACTIVE', 'ON_LEAVE', 'INACTIVE', 'SUSPENDED']).optional(),
});

export const assignDoctorBranchSchema = z.object({
  branchId: z.string().uuid(),
  hospitalDepartmentId: z.string().uuid(),
  consultationFeePaise: z.coerce.number().int().nonnegative(),
});

export const updateDoctorAssignmentSchema = z.object({
  consultationFeePaise: z.coerce.number().int().nonnegative().optional(),
  isActive: z.boolean().optional(),
});

export const scheduleBreakSchema = z
  .object({
    startTime: hhmmSchema,
    endTime: hhmmSchema,
    label: z.string().trim().max(80).optional(),
  })
  .refine((b) => b.endTime > b.startTime, 'Break endTime must be after startTime');

export const createDoctorScheduleSchema = z
  .object({
    dayOfWeek: z.coerce.number().int().min(0).max(6),
    startTime: hhmmSchema,
    endTime: hhmmSchema,
    breaks: z.array(scheduleBreakSchema).default([]),
    effectiveFrom: dateIsoSchema.nullable().optional(),
    effectiveUntil: dateIsoSchema.nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.endTime <= data.startTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endTime'],
        message: 'Schedule endTime must be after startTime',
      });
    }
    for (const brk of data.breaks) {
      if (brk.startTime < data.startTime || brk.endTime > data.endTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['breaks'],
          message: 'Every break period must fall strictly within the working start and end times',
        });
      }
    }
    if (data.effectiveFrom && data.effectiveUntil && data.effectiveUntil < data.effectiveFrom) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['effectiveUntil'],
        message: 'effectiveUntil must be on or after effectiveFrom',
      });
    }
  });

export const updateDoctorScheduleSchema = z.object({
  startTime: hhmmSchema.optional(),
  endTime: hhmmSchema.optional(),
  breaks: z.array(scheduleBreakSchema).optional(),
  isActive: z.boolean().optional(),
});

export const createScheduleExceptionSchema = z
  .object({
    exceptionDate: dateIsoSchema,
    exceptionType: z.enum(SCHEDULE_EXCEPTION_TYPES),
    overrideStartTime: hhmmSchema.nullable().optional(),
    overrideEndTime: hhmmSchema.nullable().optional(),
    reason: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.exceptionType === 'OVERRIDE_HOURS' &&
      (!data.overrideStartTime ||
        !data.overrideEndTime ||
        data.overrideEndTime <= data.overrideStartTime)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['overrideStartTime'],
        message: 'OVERRIDE_HOURS requires overrideEndTime > overrideStartTime',
      });
    }
  });

export const createStaffInvitationSchema = z
  .object({
    role: z.enum(HOSPITAL_STAFF_ROLE_LIST),
    branchId: z.string().uuid().nullable().optional(),
    invitedEmail: z.string().trim().toLowerCase().email().max(320).nullable().optional(),
    invitedPhoneNumber: indianPhoneInputSchema.nullable().optional(),
    expiresInHours: z.coerce.number().int().min(1).max(168).default(72),
  })
  .superRefine((data, ctx) => {
    if (!data.invitedEmail && !data.invitedPhoneNumber) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['invitedEmail'],
        message: 'Provide at least an email or Indian mobile number',
      });
    }
  });

export const updateStaffMembershipSchema = z.object({
  role: z.enum(HOSPITAL_STAFF_ROLE_LIST).optional(),
  branchId: z.string().uuid().nullable().optional(),
  membershipStatus: z.enum(['ACTIVE', 'SUSPENDED', 'REVOKED']).optional(),
});

export const upsertTokenFeePolicySchema = z.object({
  hospitalId: z.string().uuid().nullable().optional(),
  branchId: z.string().uuid().nullable().optional(),
  hospitalDepartmentId: z.string().uuid().nullable().optional(),
  doctorId: z.string().uuid().nullable().optional(),
  policyName: z.string().trim().min(2).max(120),
  tokenBookingFeePaise: z.coerce.number().int().nonnegative(),
  currency: z.literal(SUPPORTED_CURRENCY).default(SUPPORTED_CURRENCY),
  isActive: z.boolean().default(true),
});

export const updateHospitalSettingsSchema = z.object({
  description: z.string().trim().max(2000).nullable().optional(),
  contactEmail: z.string().trim().toLowerCase().email().max(320).optional(),
  contactPhone: indianPhoneInputSchema.optional(),
  websiteUrl: z.string().trim().url().nullable().optional(),
  operationalStatus: z.enum(['ACTIVE', 'INACTIVE', 'MAINTENANCE']).optional(),
});
