import { describe, expect, it } from 'vitest';

import { getMediSlotCheckoutAmountInPaise } from '@medislot/shared';

describe('MediSlot Mobile Financial Invariant', () => {
  it('collects only tokenBookingFeePaise (₹30) and never consultationFeePaise (₹500)', () => {
    const checkoutPaise = getMediSlotCheckoutAmountInPaise({
      tokenBookingFee: { amountInPaise: 3000, currency: 'INR', collectedBy: 'MEDISLOT' },
      consultationFee: {
        amountInPaise: 50000,
        currency: 'INR',
        collectedBy: 'HOSPITAL_AT_VISIT',
      },
    });
    expect(checkoutPaise).toBe(3000);
  });
});
