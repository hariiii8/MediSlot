import { z } from 'zod';

export const relationshipToUserSchema = z.enum(['SELF', 'PARENT', 'SPOUSE', 'CHILD', 'OTHER']);

export const patientGenderSchema = z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']);

export const createPatientProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  relationshipToUser: relationshipToUserSchema.default('OTHER'),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be YYYY-MM-DD')
    .optional(),
  gender: patientGenderSchema.optional(),
  phoneNumber: z.string().trim().min(7).max(20).optional(),
  address: z.string().trim().max(300).optional(),
  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactPhone: z.string().trim().max(20).optional(),
  medicalNotesSummary: z.string().trim().max(500).optional(),
});

export const updatePatientProfileSchema = createPatientProfileSchema.partial();

export const appointmentStatusSchema = z.enum([
  'PENDING_PAYMENT',
  'CONFIRMED',
  'CANCELLED',
  'RESCHEDULED',
  'COMPLETED',
  'NO_SHOW',
  'EXPIRED',
]);

export const discoveryHospitalsQuerySchema = z.object({
  city: z.string().trim().max(100).optional(),
  search: z.string().trim().max(120).optional(),
  departmentCode: z.string().trim().max(64).optional(),
});

export const discoveryDoctorsQuerySchema = z.object({
  hospitalId: z.string().uuid().optional(),
  branchId: z.string().uuid().optional(),
  hospitalDepartmentId: z.string().uuid().optional(),
  search: z.string().trim().max(120).optional(),
});

export const doctorAvailabilityQuerySchema = z.object({
  branchId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
});

export const createAppointmentSchema = z.object({
  patientProfileId: z.string().uuid(),
  hospitalId: z.string().uuid(),
  branchId: z.string().uuid(),
  hospitalDepartmentId: z.string().uuid(),
  doctorId: z.string().uuid(),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  slotStartTime: z.string().regex(/^\d{2}:\d{2}$/, 'Time must be HH:mm'),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export const cancelAppointmentSchema = z.object({
  reason: z.string().trim().min(3).max(300).optional(),
});

export const rescheduleAppointmentSchema = z.object({
  branchId: z.string().uuid().optional(),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  slotStartTime: z.string().regex(/^\d{2}:\d{2}$/, 'Time must be HH:mm'),
  reason: z.string().trim().max(300).optional(),
});

export const verifyQrPassSchema = z.object({
  passToken: z.string().trim().min(16).max(256),
});

export type CreatePatientProfileInput = z.infer<typeof createPatientProfileSchema>;
export type UpdatePatientProfileInput = z.infer<typeof updatePatientProfileSchema>;
export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;
export type CancelAppointmentInput = z.infer<typeof cancelAppointmentSchema>;
export type RescheduleAppointmentInput = z.infer<typeof rescheduleAppointmentSchema>;
