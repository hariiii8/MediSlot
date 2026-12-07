import { describe, expect, it } from 'vitest';
import {
  appointmentFeeBreakdownSchema,
  getMediSlotCheckoutAmountInPaise,
  type AppointmentFeeBreakdown,
} from './fees.js';

describe('Token booking fee vs consultation fee separation', () => {
  it('returns only tokenBookingFee for MediSlot checkout and never includes consultationFee', () => {
    const breakdown: AppointmentFeeBreakdown = {
      tokenBookingFee: {
        amountInPaise: 3000, // ₹30
        currency: 'INR',
        collectedBy: 'MEDISLOT',
        policyId: 'standard-token-policy',
      },
      consultationFee: {
        amountInPaise: 50000, // ₹500
        currency: 'INR',
        collectedBy: 'HOSPITAL_AT_VISIT',
        note: 'Payable directly at hospital reception',
      },
    };

    const parsed = appointmentFeeBreakdownSchema.parse(breakdown);
    expect(getMediSlotCheckoutAmountInPaise(parsed)).toBe(3000);
    expect(parsed.consultationFee.amountInPaise).toBe(50000);
  });

  it('rejects negative fee amounts', () => {
    expect(() =>
      appointmentFeeBreakdownSchema.parse({
        tokenBookingFee: {
          amountInPaise: -100,
          currency: 'INR',
          collectedBy: 'MEDISLOT',
        },
        consultationFee: {
          amountInPaise: 50000,
          currency: 'INR',
          collectedBy: 'HOSPITAL_AT_VISIT',
        },
      }),
    ).toThrow();
  });
});
