import { z } from 'zod';

export const createPaymentOrderSchema = z.object({
  appointmentId: z.string().uuid(),
  idempotencyKey: z.string().trim().min(8).max(128),
});

export const verifyRazorpayPaymentSchema = z.object({
  appointmentId: z.string().uuid(),
  razorpayOrderId: z.string().trim().min(4),
  razorpayPaymentId: z.string().trim().min(4),
  razorpaySignature: z.string().trim().min(8),
});

export const requestRefundSchema = z.object({
  paymentOrderId: z.string().uuid(),
  refundAmountPaise: z.number().int().positive().optional(),
  reason: z.string().trim().min(3).max(300),
});

export const recordHospitalConsultationFeeSchema = z.object({
  appointmentId: z.string().uuid(),
  paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'OTHER']),
});

export const queueCheckInSchema = z.object({
  passToken: z.string().trim().min(16).max(256).optional(),
  appointmentId: z.string().uuid().optional(),
});

export const walkInRegistrationSchema = z.object({
  branchId: z.string().uuid(),
  hospitalDepartmentId: z.string().uuid(),
  doctorId: z.string().uuid(),
  patientName: z.string().trim().min(2).max(120),
  phoneNumber: z.string().trim().min(7).max(20).optional(),
});

export const queueTransitionSchema = z.object({
  toStatus: z.enum([
    'WAITING',
    'CALLED',
    'SERVING',
    'COMPLETED',
    'SKIPPED',
    'CANCELLED',
    'NO_SHOW',
  ]),
  reason: z.string().trim().max(300).optional(),
});

export const registerDeviceTokenSchema = z.object({
  fcmToken: z.string().trim().min(10).max(512),
  platform: z.enum(['WEB', 'ANDROID', 'IOS']).default('WEB'),
});

export type CreatePaymentOrderInput = z.infer<typeof createPaymentOrderSchema>;
export type VerifyRazorpayPaymentInput = z.infer<typeof verifyRazorpayPaymentSchema>;
export type RequestRefundInput = z.infer<typeof requestRefundSchema>;
export type RecordHospitalConsultationFeeInput = z.infer<
  typeof recordHospitalConsultationFeeSchema
>;
export type QueueCheckInInput = z.infer<typeof queueCheckInSchema>;
export type QueueTransitionInput = z.infer<typeof queueTransitionSchema>;
export type RegisterDeviceTokenInput = z.infer<typeof registerDeviceTokenSchema>;
