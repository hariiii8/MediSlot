import { z } from 'zod';

/**
 * MediSlot strictly separates platform token booking fees from hospital consultation fees.
 * - `tokenBookingFee`: Charged/managed by MediSlot for reserving an appointment token.
 * - `consultationFee`: Charged separately by the hospital/doctor at the hospital; NEVER collected
 *   by MediSlot, NEVER included in MediSlot checkout, and NEVER included in MediSlot revenue.
 *
 * All monetary amounts are stored as non-negative integer minor units (paise for INR) to avoid
 * floating-point rounding defects.
 */

export const SUPPORTED_CURRENCY = 'INR' as const;

export const tokenBookingFeeSchema = z.object({
  amountInPaise: z.number().int().nonnegative(),
  currency: z.literal(SUPPORTED_CURRENCY),
  collectedBy: z.literal('MEDISLOT'),
  policyId: z.string().min(1).optional(),
  waivedReason: z.string().min(1).optional(),
});

export const consultationFeeSchema = z.object({
  amountInPaise: z.number().int().nonnegative(),
  currency: z.literal(SUPPORTED_CURRENCY),
  collectedBy: z.literal('HOSPITAL_AT_VISIT'),
  note: z.string().min(1).optional(),
});

export const appointmentFeeBreakdownSchema = z.object({
  tokenBookingFee: tokenBookingFeeSchema,
  consultationFee: consultationFeeSchema,
});

export type TokenBookingFee = z.infer<typeof tokenBookingFeeSchema>;
export type ConsultationFee = z.infer<typeof consultationFeeSchema>;
export type AppointmentFeeBreakdown = z.infer<typeof appointmentFeeBreakdownSchema>;

/**
 * Computes the exact amount MediSlot is permitted to collect at token booking checkout.
 * Intentionally ignores `consultationFee`, which is settled directly at the hospital.
 */
export function getMediSlotCheckoutAmountInPaise(breakdown: AppointmentFeeBreakdown): number {
  return breakdown.tokenBookingFee.amountInPaise;
}
