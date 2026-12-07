import { describe, expect, it } from 'vitest';
import {
  indianPhoneInputSchema,
  normalizeIndianPhoneToE164,
  selectHospitalContextSchema,
} from './auth.js';

describe('Indian phone normalization & auth contracts', () => {
  it('normalizes valid Indian mobile numbers to E.164 format', () => {
    expect(normalizeIndianPhoneToE164('9876543210')).toBe('+919876543210');
    expect(normalizeIndianPhoneToE164('09876543210')).toBe('+919876543210');
    expect(normalizeIndianPhoneToE164('919876543210')).toBe('+919876543210');
    expect(normalizeIndianPhoneToE164('+91 98765-43210')).toBe('+919876543210');
    expect(indianPhoneInputSchema.parse('9876543210')).toBe('+919876543210');
  });

  it('rejects invalid phone numbers', () => {
    expect(normalizeIndianPhoneToE164('1234567890')).toBeNull();
    expect(normalizeIndianPhoneToE164('98765')).toBeNull();
    expect(() => indianPhoneInputSchema.parse('1234567890')).toThrow();
  });

  it('validates hospital context selection payload', () => {
    const valid = selectHospitalContextSchema.parse({
      hospitalId: '11111111-1111-4111-8111-111111111111',
      branchId: null,
    });
    expect(valid.hospitalId).toBe('11111111-1111-4111-8111-111111111111');
    expect(() => selectHospitalContextSchema.parse({ hospitalId: 'not-a-uuid' })).toThrow();
  });
});
