import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  appointmentSlotReservations,
  appointments,
  branchDepartments,
  createDatabaseClient,
  departmentCatalog,
  doctorBranchAssignments,
  doctorProfiles,
  doctorSchedules,
  hospitalBranches,
  hospitalDepartments,
  hospitals,
  patientProfiles,
  tokenFeePolicies,
  users,
} from '@medislot/database';
import { getMediSlotCheckoutAmountInPaise } from '@medislot/shared';

import {
  cancelAppointmentForUser,
  createAppointment,
  verifyQrPassToken,
} from './booking.service.js';

const RUN_LIVE = process.env.RUN_LIVE_DB_TESTS === 'true' && Boolean(process.env.DATABASE_URL);

describe.skipIf(!RUN_LIVE)('M4 Live PostgreSQL Concurrency & Booking Integrity', () => {
  const client = RUN_LIVE ? createDatabaseClient(process.env.DATABASE_URL!) : null;
  const db = client?.db;

  const testDate = '2026-12-15'; // Tuesday (dayOfWeek = 2)
  let userId = '';
  let patientProfileId = '';
  let hospitalId = '';
  let branchId = '';
  let hospitalDepartmentId = '';
  let doctorId = '';
  let assignmentId = '';
  let catalogDeptId = '';

  beforeAll(async () => {
    if (!db) return;

    const suffix = Date.now().toString(36);
    const [u] = await db
      .insert(users)
      .values({
        firebaseUid: `live-m4-${suffix}`,
        email: `live-m4-${suffix}@medislot.test`,
        displayName: 'Live Test User',
        primaryRole: 'PATIENT',
      })
      .returning({ id: users.id });
    userId = u!.id;

    const [p] = await db
      .insert(patientProfiles)
      .values({
        userId,
        fullName: 'Live Test Patient',
        relationshipToUser: 'SELF',
        isPrimaryProfile: true,
      })
      .returning({ id: patientProfiles.id });
    patientProfileId = p!.id;

    const [h] = await db
      .insert(hospitals)
      .values({
        name: `Live Test Hospital ${suffix}`,
        slug: `live-test-hospital-${suffix}`,
        registrationNumber: `REG-${suffix}`,
        hospitalType: 'MULTI_SPECIALTY',
        contactEmail: `hosp-${suffix}@medislot.test`,
        contactPhone: '+919876543210',
        address: '123 Test St',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
        verificationStatus: 'APPROVED',
        operationalStatus: 'ACTIVE',
      })
      .returning({ id: hospitals.id });
    hospitalId = h!.id;

    const [b] = await db
      .insert(hospitalBranches)
      .values({
        hospitalId,
        name: 'Main Branch',
        branchCode: 'MAIN',
        contactPhone: '+919876543210',
        city: 'Bengaluru',
        state: 'Karnataka',
        address: '123 Test St',
        postalCode: '560001',
        timezone: 'Asia/Kolkata',
        isActive: true,
      })
      .returning({ id: hospitalBranches.id });
    branchId = b!.id;

    const [cat] = await db
      .insert(departmentCatalog)
      .values({
        code: `CARD_${suffix}`,
        name: 'Cardiology',
      })
      .returning({ id: departmentCatalog.id });
    catalogDeptId = cat!.id;

    const [hd] = await db
      .insert(hospitalDepartments)
      .values({
        hospitalId,
        catalogDepartmentId: catalogDeptId,
        code: 'CARD',
        name: 'Cardiology',
      })
      .returning({ id: hospitalDepartments.id });
    hospitalDepartmentId = hd!.id;

    await db.insert(branchDepartments).values({
      hospitalId,
      branchId,
      hospitalDepartmentId,
      isAvailable: true,
    });

    const [doc] = await db
      .insert(doctorProfiles)
      .values({
        userId,
        hospitalId,
        fullName: 'Dr. Live Concurrency',
        registrationNumber: `DOC-${suffix}`,
        qualifications: 'MD, DM',
      })
      .returning({ id: doctorProfiles.id });
    doctorId = doc!.id;

    const [assign] = await db
      .insert(doctorBranchAssignments)
      .values({
        hospitalId,
        branchId,
        hospitalDepartmentId,
        doctorId,
        consultationFeePaise: 50000, // ₹500
        isActive: true,
      })
      .returning({ id: doctorBranchAssignments.id });
    assignmentId = assign!.id;

    await db.insert(doctorSchedules).values({
      hospitalId,
      doctorBranchAssignmentId: assignmentId,
      dayOfWeek: 2, // Tuesday
      startTime: '09:00',
      endTime: '12:00',
      isActive: true,
    });

    await db.insert(tokenFeePolicies).values({
      hospitalId,
      policyName: 'Default Token Fee',
      tokenBookingFeePaise: 3000, // ₹30
      isActive: true,
    });
  });

  afterAll(async () => {
    if (db && hospitalId) {
      await db.delete(appointments).where(eq(appointments.hospitalId, hospitalId));
      await db.delete(doctorSchedules).where(eq(doctorSchedules.hospitalId, hospitalId));
      await db
        .delete(doctorBranchAssignments)
        .where(eq(doctorBranchAssignments.hospitalId, hospitalId));
      await db.delete(branchDepartments).where(eq(branchDepartments.hospitalId, hospitalId));
      await db.delete(tokenFeePolicies).where(eq(tokenFeePolicies.hospitalId, hospitalId));
      await db.delete(doctorProfiles).where(eq(doctorProfiles.id, doctorId));
      await db.delete(hospitalDepartments).where(eq(hospitalDepartments.hospitalId, hospitalId));
      await db.delete(hospitalBranches).where(eq(hospitalBranches.hospitalId, hospitalId));
      await db.delete(hospitals).where(eq(hospitals.id, hospitalId));
    }
    if (db && catalogDeptId) {
      await db.delete(departmentCatalog).where(eq(departmentCatalog.id, catalogDeptId));
    }
    if (db && userId) {
      await db.delete(patientProfiles).where(eq(patientProfiles.userId, userId));
      await db.delete(users).where(eq(users.id, userId));
    }
    await client?.pool.end();
  });

  it('A. Concurrent booking of the same exclusive slot: exactly one succeeds', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        createAppointment(db!, userId, {
          patientProfileId,
          hospitalId,
          branchId,
          hospitalDepartmentId,
          doctorId,
          appointmentDate: testDate,
          slotStartTime: '09:00',
        }),
      ),
    );

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(4);
  });

  it('B. Concurrent token generation: no duplicate token numbers or booking references', async () => {
    const slots = ['09:15', '09:30', '09:45'];
    const created = await Promise.all(
      slots.map((slotStartTime) =>
        createAppointment(db!, userId, {
          patientProfileId,
          hospitalId,
          branchId,
          hospitalDepartmentId,
          doctorId,
          appointmentDate: testDate,
          slotStartTime,
        }),
      ),
    );

    const tokens = created.map((c) => c.tokenNumber);
    const refs = created.map((c) => c.bookingReference);
    expect(new Set(tokens).size).toBe(3);
    expect(new Set(refs).size).toBe(3);
  });

  it('C. Simultaneous idempotency requests: one logical booking', async () => {
    const key = `idem-${Date.now()}`;
    const results = await Promise.allSettled(
      Array.from({ length: 3 }, () =>
        createAppointment(db!, userId, {
          patientProfileId,
          hospitalId,
          branchId,
          hospitalDepartmentId,
          doctorId,
          appointmentDate: testDate,
          slotStartTime: '10:00',
          idempotencyKey: key,
        }),
      ),
    );

    const fulfilled = results.filter(
      (r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof createAppointment>>> =>
        r.status === 'fulfilled',
    );
    expect(fulfilled.length).toBeGreaterThanOrEqual(1);
    const ids = new Set(fulfilled.map((f) => f.value.id));
    expect(ids.size).toBe(1);
  });

  it('D & E & F. Fee separation, cancellation, QR invalidation, and rebooking', async () => {
    const booked = await createAppointment(db!, userId, {
      patientProfileId,
      hospitalId,
      branchId,
      hospitalDepartmentId,
      doctorId,
      appointmentDate: testDate,
      slotStartTime: '10:30',
    });

    // Fee separation: ₹30 MediSlot token fee vs ₹500 hospital consultation fee
    expect(booked.tokenBookingFeePaise).toBe(3000);
    expect(booked.consultationFeePaise).toBe(50000);
    expect(
      getMediSlotCheckoutAmountInPaise({
        tokenBookingFee: { amountInPaise: booked.tokenBookingFeePaise, currency: 'INR' },
        consultationFee: { amountInPaise: booked.consultationFeePaise, currency: 'INR' },
      }),
    ).toBe(3000);

    // QR pass valid before cancellation
    const validQr = await verifyQrPassToken(db!, booked.qrPassToken!);
    expect(validQr.valid).toBe(true);

    // Cancel releases slot & invalidates QR pass
    const cancelled = await cancelAppointmentForUser(db!, userId, booked.id, {
      reason: 'Live test cancel',
    });
    expect(cancelled.status).toBe('CANCELLED');

    const invalidQr = await verifyQrPassToken(db!, booked.qrPassToken!);
    expect(invalidQr.valid).toBe(false);

    // Rebooking the released slot succeeds
    const rebooked = await createAppointment(db!, userId, {
      patientProfileId,
      hospitalId,
      branchId,
      hospitalDepartmentId,
      doctorId,
      appointmentDate: testDate,
      slotStartTime: '10:30',
    });
    expect(rebooked.id).not.toBe(booked.id);
    expect(rebooked.status).toBe('PENDING_PAYMENT');
  });
});
