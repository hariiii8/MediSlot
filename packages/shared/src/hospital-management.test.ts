import { describe, expect, it } from 'vitest';
import {
  createBranchHolidaySchema,
  createDoctorScheduleSchema,
  createHospitalApplicationSchema,
  createScheduleExceptionSchema,
  upsertTokenFeePolicySchema,
} from './hospital-management.js';

describe('M3 Hospital Management & Scheduling Schemas', () => {
  it('validates hospital onboarding application and normalizes contact phone', () => {
    const parsed = createHospitalApplicationSchema.parse({
      name: 'Apollo Heart Institute',
      slug: 'apollo-heart-institute',
      registrationNumber: 'KA-BLR-9001',
      contactEmail: 'Admin@Apollo.example',
      contactPhone: '9876543210',
      address: '154 Bannerghatta Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560076',
      authorizedRepresentative: {
        name: 'Dr. R. Menon',
        designation: 'Medical Director',
        email: 'menon@apollo.example',
        phoneNumber: '9876501234',
      },
      submitImmediately: false,
    });

    expect(parsed.contactEmail).toBe('admin@apollo.example');
    expect(parsed.contactPhone).toBe('+919876543210');
    expect(parsed.authorizedRepresentative.phoneNumber).toBe('+919876501234');
  });

  it('rejects schedules with invalid time ranges or breaks outside working hours', () => {
    expect(() =>
      createDoctorScheduleSchema.parse({
        dayOfWeek: 1,
        startTime: '14:00',
        endTime: '12:00',
      }),
    ).toThrow();

    expect(() =>
      createDoctorScheduleSchema.parse({
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '13:00',
        breaks: [{ startTime: '12:30', endTime: '13:30' }],
      }),
    ).toThrow();

    const valid = createDoctorScheduleSchema.parse({
      dayOfWeek: 2,
      startTime: '09:00',
      endTime: '17:00',
      breaks: [{ startTime: '13:00', endTime: '14:00', label: 'Lunch' }],
    });
    expect(valid.breaks).toHaveLength(1);
  });

  it('validates holiday and schedule exception rules', () => {
    expect(() =>
      createBranchHolidaySchema.parse({
        holidayDate: '2026-08-15',
        name: 'Independence Day Half Day',
        isFullDay: false,
      }),
    ).toThrow();

    expect(() =>
      createScheduleExceptionSchema.parse({
        exceptionDate: '2026-08-16',
        exceptionType: 'OVERRIDE_HOURS',
      }),
    ).toThrow();
  });

  it('enforces integer paise for token booking fee policies', () => {
    expect(() =>
      upsertTokenFeePolicySchema.parse({
        policyName: 'Invalid Float',
        tokenBookingFeePaise: 30.25,
      }),
    ).toThrow();

    const policy = upsertTokenFeePolicySchema.parse({
      policyName: 'Standard ₹30 Token Fee',
      tokenBookingFeePaise: 3000,
    });
    expect(policy.tokenBookingFeePaise).toBe(3000);
  });
});
