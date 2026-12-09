import crypto from 'node:crypto';

import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  appointments,
  branchDepartments,
  createDatabaseClient,
  departmentCatalog,
  doctorBranchAssignments,
  doctorProfiles,
  doctorSchedules,
  hospitalBranches,
  hospitalConsultationBilling,
  hospitalDepartments,
  hospitals,
  patientProfiles,
  paymentOrders,
  queueEntries,
  tokenFeePolicies,
  users,
} from '@medislot/database';

import { getPlatformAnalytics } from './admin-analytics.service.js';
import { createAppointment } from './booking.service.js';
import {
  createRazorpayOrderForAppointment,
  handleRazorpayWebhook,
  recordHospitalConsultationFee,
  requestTokenFeeRefund,
  verifyRazorpayPaymentSignature,
} from './payment.service.js';
import { checkInToQueue, transitionQueueEntry } from './queue.service.js';

const RUN_LIVE = process.env.RUN_LIVE_DB_TESTS === 'true' && Boolean(process.env.DATABASE_URL);

describe.skipIf(!RUN_LIVE)('M8 End-to-End MediSlot Platform Integration', () => {
  const client = RUN_LIVE ? createDatabaseClient(process.env.DATABASE_URL!) : null;
  const db = client?.db;

  const testDate = '2026-12-22'; // Tuesday
  let userId = '';
  let patientProfileId = '';
  let hospitalId = '';
  let branchId = '';
  let hospitalDepartmentId = '';
  let doctorId = '';
  let catalogDeptId = '';

  beforeAll(async () => {
    if (!db) return;
    const suffix = `m8_${Date.now().toString(36)}`;

    const [u] = await db
      .insert(users)
      .values({
        firebaseUid: `uid-${suffix}`,
        email: `${suffix}@medislot.test`,
        displayName: 'M8 E2E User',
        primaryRole: 'PATIENT',
      })
      .returning({ id: users.id });
    userId = u!.id;

    const [p] = await db
      .insert(patientProfiles)
      .values({
        userId,
        fullName: 'M8 E2E Patient',
        relationshipToUser: 'SELF',
        isPrimaryProfile: true,
      })
      .returning({ id: patientProfiles.id });
    patientProfileId = p!.id;

    const [h] = await db
      .insert(hospitals)
      .values({
        name: `M8 E2E Hospital ${suffix}`,
        slug: `m8-hosp-${suffix}`,
        registrationNumber: `M8-REG-${suffix}`,
        hospitalType: 'MULTI_SPECIALTY',
        contactEmail: `${suffix}@hosp.test`,
        contactPhone: '+919876543210',
        address: '100 E2E Ave',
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
        name: 'M8 Main Branch',
        branchCode: 'MAIN',
        contactPhone: '+919876543210',
        city: 'Bengaluru',
        state: 'Karnataka',
        address: '100 E2E Ave',
        postalCode: '560001',
        timezone: 'Asia/Kolkata',
        isActive: true,
      })
      .returning({ id: hospitalBranches.id });
    branchId = b!.id;

    const [cat] = await db
      .insert(departmentCatalog)
      .values({ code: `M8_${suffix}`, name: 'General Medicine' })
      .returning({ id: departmentCatalog.id });
    catalogDeptId = cat!.id;

    const [hd] = await db
      .insert(hospitalDepartments)
      .values({
        hospitalId,
        catalogDepartmentId: catalogDeptId,
        code: 'GEN',
        name: 'General Medicine',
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
        fullName: 'Dr. M8 E2E',
        registrationNumber: `DOC-${suffix}`,
        qualifications: 'MBBS, MD',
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
        consultationFeePaise: 50000, // ₹500 (never exposed to patient)
        isActive: true,
      })
      .returning({ id: doctorBranchAssignments.id });

    await db.insert(doctorSchedules).values({
      hospitalId,
      doctorBranchAssignmentId: assign!.id,
      dayOfWeek: 2,
      startTime: '10:00',
      endTime: '12:00',
      isActive: true,
    });

    await db.insert(tokenFeePolicies).values({
      hospitalId,
      policyName: 'M8 Token Fee',
      tokenBookingFeePaise: 3000, // ₹30
      isActive: true,
    });
  });

  afterAll(async () => {
    if (db && hospitalId) {
      await db
        .delete(hospitalConsultationBilling)
        .where(eq(hospitalConsultationBilling.hospitalId, hospitalId));
      await db.delete(queueEntries).where(eq(queueEntries.hospitalId, hospitalId));
      await db.delete(paymentOrders).where(eq(paymentOrders.hospitalId, hospitalId));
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

  it('executes Scenarios A, B, C, E, and H end-to-end with strict fee separation', async () => {
    // Scenario A: Booking -> Razorpay Token Order -> Signature Verification -> Confirmed + QR
    const booked = await createAppointment(db!, userId, {
      patientProfileId,
      hospitalId,
      branchId,
      hospitalDepartmentId,
      doctorId,
      appointmentDate: testDate,
      slotStartTime: '10:00',
    });
    expect(booked.status).toBe('PENDING_PAYMENT');
    expect(booked.tokenBookingFeePaise).toBe(3000);
    expect('consultationFeePaise' in booked).toBe(false);

    const order = await createRazorpayOrderForAppointment(db!, userId, {
      appointmentId: booked.id,
      idempotencyKey: `m8-pay-${booked.id}`,
    });
    expect(order.tokenBookingFeePaise).toBe(3000);

    const razorpayPaymentId = `pay_test_${Date.now()}`;
    const sig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || 'rzp_test_medislot_secret')
      .update(`${order.razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    const verified = await verifyRazorpayPaymentSignature(db!, userId, {
      appointmentId: booked.id,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature: sig,
    });
    expect(verified.verified).toBe(true);
    expect(verified.amountPaise).toBe(3000);

    // Scenario B: QR Check-In & Duplicate Prevention
    const entry = await checkInToQueue(db!, hospitalId, userId, {
      passToken: booked.qrPassToken!,
    });
    expect(entry.status).toBe('WAITING');

    await expect(
      checkInToQueue(db!, hospitalId, userId, { passToken: booked.qrPassToken! }),
    ).rejects.toThrow();

    // Scenario C: Queue Manager / Doctor Transitions
    const called = await transitionQueueEntry(db!, hospitalId, entry.id, userId, {
      toStatus: 'CALLED',
    });
    expect(called.status).toBe('CALLED');

    const serving = await transitionQueueEntry(db!, hospitalId, entry.id, userId, {
      toStatus: 'SERVING',
    });
    expect(serving.status).toBe('SERVING');

    const completed = await transitionQueueEntry(db!, hospitalId, entry.id, userId, {
      toStatus: 'COMPLETED',
    });
    expect(completed.status).toBe('COMPLETED');

    // Scenario H: Hospital Consultation Billing (₹500) separate from MediSlot Revenue (₹30)
    const hospBill = await recordHospitalConsultationFee(db!, hospitalId, userId, {
      appointmentId: booked.id,
      paymentMethod: 'UPI',
    });
    expect(hospBill.consultationFeePaise).toBe(50000);

    const platformStats = await getPlatformAnalytics(db!);
    expect(platformStats.financials.capturedTokenFeePaise).toBeGreaterThanOrEqual(3000);

    // Scenario E: Refund cannot exceed tokenBookingFeePaise (₹30)
    await expect(
      requestTokenFeeRefund(db!, userId, {
        paymentOrderId: order.id,
        refundAmountPaise: 50000,
        reason: 'Attempted over-refund',
      }),
    ).rejects.toThrow();
  });

  it('Scenario D: handles payment verification failure, safe retry, and webhook idempotency', async () => {
    const booked = await createAppointment(db!, userId, {
      patientProfileId,
      hospitalId,
      branchId,
      hospitalDepartmentId,
      doctorId,
      appointmentDate: testDate,
      slotStartTime: '10:30',
      slotEndTime: '10:45',
      idempotencyKey: `m8-scen-d-${Date.now()}`,
    });

    const order = await createRazorpayOrderForAppointment(db!, userId, {
      appointmentId: booked.id,
      idempotencyKey: `m8-pay-d-${Date.now()}`,
    });

    // 1. Simulate failed payment verification (invalid signature)
    await expect(
      verifyRazorpayPaymentSignature(db!, userId, {
        appointmentId: booked.id,
        razorpayOrderId: order.razorpayOrderId,
        razorpayPaymentId: `pay_fail_${Date.now()}`,
        razorpaySignature: 'invalid_signature_hex',
      }),
    ).rejects.toThrow();

    // Confirm appointment is still PENDING_PAYMENT / not CONFIRMED
    const [afterFail] = await db!
      .select({ status: appointments.status })
      .from(appointments)
      .where(eq(appointments.id, booked.id));
    expect(afterFail?.status).not.toBe('CONFIRMED');

    // 2. Retry payment safely with valid signature
    const secret = process.env.RAZORPAY_KEY_SECRET || 'rzp_test_medislot_secret';
    const razorpayPaymentId = `pay_retry_${Date.now()}`;
    const validSig = crypto
      .createHmac('sha256', secret)
      .update(`${order.razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    const verified = await verifyRazorpayPaymentSignature(db!, userId, {
      appointmentId: booked.id,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature: validSig,
    });
    expect(verified.verified).toBe(true);
    expect(verified.amountPaise).toBe(3000);

    // 3. Prevent duplicate charges / idempotent webhook replay
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || 'rzp_test_medislot_webhook_secret';
    const eventId = `evt_m8_${Date.now()}`;
    const payloadObj = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: razorpayPaymentId,
            order_id: order.razorpayOrderId,
            amount: 3000,
          },
        },
      },
    };
    const rawBody = JSON.stringify(payloadObj);
    const webhookSig = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

    const firstWebhook = await handleRazorpayWebhook(
      db!,
      rawBody,
      webhookSig,
      eventId,
      'payment.captured',
      payloadObj,
    );
    expect(firstWebhook.duplicate).toBe(false);

    const duplicateWebhook = await handleRazorpayWebhook(
      db!,
      rawBody,
      webhookSig,
      eventId,
      'payment.captured',
      payloadObj,
    );
    expect(duplicateWebhook.duplicate).toBe(true);
  });

  it('Scenario F: enforces concurrent booking exclusivity for the same doctor and slot', async () => {
    const suffix = `conc_${Date.now().toString(36)}`;
    const [u2] = await db!
      .insert(users)
      .values({
        firebaseUid: `uid-${suffix}`,
        email: `${suffix}@medislot.test`,
        displayName: 'M8 Concurrent User 2',
        primaryRole: 'PATIENT',
      })
      .returning({ id: users.id });

    const [p2] = await db!
      .insert(patientProfiles)
      .values({
        userId: u2!.id,
        fullName: 'M8 Concurrent Patient 2',
        relationshipToUser: 'SELF',
        isPrimaryProfile: true,
      })
      .returning({ id: patientProfiles.id });

    try {
      const results = await Promise.allSettled([
        createAppointment(db!, userId, {
          patientProfileId,
          hospitalId,
          branchId,
          hospitalDepartmentId,
          doctorId,
          appointmentDate: testDate,
          slotStartTime: '11:00',
          slotEndTime: '11:15',
          idempotencyKey: `m8-conc-1-${suffix}`,
        }),
        createAppointment(db!, u2!.id, {
          patientProfileId: p2!.id,
          hospitalId,
          branchId,
          hospitalDepartmentId,
          doctorId,
          appointmentDate: testDate,
          slotStartTime: '11:00',
          slotEndTime: '11:15',
          idempotencyKey: `m8-conc-2-${suffix}`,
        }),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
    } finally {
      await db!.delete(appointments).where(eq(appointments.patientProfileId, p2!.id));
      await db!.delete(patientProfiles).where(eq(patientProfiles.id, p2!.id));
      await db!.delete(users).where(eq(users.id, u2!.id));
    }
  });
});
