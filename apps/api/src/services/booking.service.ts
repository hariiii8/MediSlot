import crypto from 'node:crypto';

import { and, desc, eq, isNull, sql } from 'drizzle-orm';

import {
  appointmentIdempotencyKeys,
  appointmentQrPasses,
  appointments,
  appointmentSlotReservations,
  appointmentStatusHistory,
  appointmentTokenSequences,
  doctorBranchAssignments,
  doctorProfiles,
  hospitalBranches,
  hospitalDepartments,
  hospitals,
  patientProfiles,
  tokenFeePolicies,
  type MediSlotDatabase,
} from '@medislot/database';
import type {
  CancelAppointmentInput,
  CreateAppointmentInput,
  RescheduleAppointmentInput,
} from '@medislot/shared';

import { getDoctorAvailability } from './availability.service.js';

export class BookingError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'BookingError';
  }
}

const QR_SIGNING_SECRET = process.env.QR_PASS_SIGNING_SECRET || 'medislot-dev-qr-signing-secret';

function generateBookingReference(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `MS-${datePart}-${randPart}`;
}

function generateQrPassToken(appointmentId: string): {
  passToken: string;
  tokenSignature: string;
} {
  const passToken = `MSQR_${crypto.randomBytes(24).toString('hex')}`;
  const tokenSignature = crypto
    .createHmac('sha256', QR_SIGNING_SECRET)
    .update(`${appointmentId}:${passToken}`)
    .digest('hex');
  return { passToken, tokenSignature };
}

function hashBookingRequest(input: CreateAppointmentInput): string {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        patientProfileId: input.patientProfileId,
        hospitalId: input.hospitalId,
        branchId: input.branchId,
        hospitalDepartmentId: input.hospitalDepartmentId,
        doctorId: input.doctorId,
        appointmentDate: input.appointmentDate,
        slotStartTime: input.slotStartTime,
      }),
    )
    .digest('hex');
}

async function resolveTokenBookingFeePaise(
  db: MediSlotDatabase,
  hospitalId: string,
  branchId: string,
  hospitalDepartmentId: string,
  doctorId: string,
): Promise<{ tokenBookingFeePaise: number; currency: string }> {
  const policies = await db
    .select()
    .from(tokenFeePolicies)
    .where(and(eq(tokenFeePolicies.hospitalId, hospitalId), eq(tokenFeePolicies.isActive, true)));

  // Precedence: doctor -> branch -> department -> hospital-wide
  const doctorPolicy = policies.find((p) => p.doctorId === doctorId);
  if (doctorPolicy) {
    return {
      tokenBookingFeePaise: doctorPolicy.tokenBookingFeePaise,
      currency: doctorPolicy.currency,
    };
  }
  const branchPolicy = policies.find((p) => p.branchId === branchId && !p.doctorId);
  if (branchPolicy) {
    return {
      tokenBookingFeePaise: branchPolicy.tokenBookingFeePaise,
      currency: branchPolicy.currency,
    };
  }
  const deptPolicy = policies.find(
    (p) => p.hospitalDepartmentId === hospitalDepartmentId && !p.branchId && !p.doctorId,
  );
  if (deptPolicy) {
    return { tokenBookingFeePaise: deptPolicy.tokenBookingFeePaise, currency: deptPolicy.currency };
  }
  const hospitalPolicy = policies.find(
    (p) => !p.branchId && !p.hospitalDepartmentId && !p.doctorId,
  );
  if (hospitalPolicy) {
    return {
      tokenBookingFeePaise: hospitalPolicy.tokenBookingFeePaise,
      currency: hospitalPolicy.currency,
    };
  }

  return { tokenBookingFeePaise: 0, currency: 'INR' };
}

export async function createAppointment(
  db: MediSlotDatabase,
  userId: string,
  input: CreateAppointmentInput,
) {
  const requestHash = hashBookingRequest(input);

  // 1. Idempotency check
  if (input.idempotencyKey) {
    const [existingKey] = await db
      .select()
      .from(appointmentIdempotencyKeys)
      .where(
        and(
          eq(appointmentIdempotencyKeys.userId, userId),
          eq(appointmentIdempotencyKeys.idempotencyKey, input.idempotencyKey),
        ),
      )
      .limit(1);

    if (existingKey) {
      if (existingKey.requestHash !== requestHash) {
        throw new BookingError(
          409,
          'IDEMPOTENCY_KEY_CONFLICT',
          'Idempotency key already used with different booking parameters.',
        );
      }
      return getAppointmentDetailForUser(db, userId, existingKey.appointmentId);
    }
  }

  // 2. Ownership check on patient profile
  const [profile] = await db
    .select()
    .from(patientProfiles)
    .where(and(eq(patientProfiles.id, input.patientProfileId), eq(patientProfiles.userId, userId)))
    .limit(1);

  if (!profile) {
    throw new BookingError(
      403,
      'PATIENT_PROFILE_FORBIDDEN',
      'Patient profile does not belong to the authenticated user.',
    );
  }

  // 3. Validate active hospital, branch, department, doctor assignment
  const [assignment] = await db
    .select({
      consultationFeePaise: doctorBranchAssignments.consultationFeePaise,
      consultationFeeCurrency: doctorBranchAssignments.consultationFeeCurrency,
      branchTimezone: hospitalBranches.timezone,
    })
    .from(doctorBranchAssignments)
    .innerJoin(hospitals, eq(doctorBranchAssignments.hospitalId, hospitals.id))
    .innerJoin(hospitalBranches, eq(doctorBranchAssignments.branchId, hospitalBranches.id))
    .innerJoin(
      hospitalDepartments,
      eq(doctorBranchAssignments.hospitalDepartmentId, hospitalDepartments.id),
    )
    .innerJoin(doctorProfiles, eq(doctorBranchAssignments.doctorId, doctorProfiles.id))
    .where(
      and(
        eq(doctorBranchAssignments.hospitalId, input.hospitalId),
        eq(doctorBranchAssignments.branchId, input.branchId),
        eq(doctorBranchAssignments.hospitalDepartmentId, input.hospitalDepartmentId),
        eq(doctorBranchAssignments.doctorId, input.doctorId),
        eq(doctorBranchAssignments.isActive, true),
        eq(hospitals.verificationStatus, 'APPROVED'),
        eq(hospitals.operationalStatus, 'ACTIVE'),
        eq(hospitalBranches.isActive, true),
      ),
    )
    .limit(1);

  if (!assignment) {
    throw new BookingError(
      400,
      'INVALID_BOOKING_TARGET',
      'Selected hospital, branch, department, or doctor is not active for booking.',
    );
  }

  // 4. Verify slot availability
  const availability = await getDoctorAvailability(
    db,
    input.doctorId,
    input.branchId,
    input.appointmentDate,
  );
  const targetSlot = availability.slots.find(
    (s) => s.startTime === input.slotStartTime && s.available,
  );
  if (!targetSlot) {
    throw new BookingError(
      409,
      'SLOT_UNAVAILABLE',
      'The selected appointment slot is unavailable or already reserved.',
    );
  }

  // 5. Resolve fees (strictly separated)
  const { tokenBookingFeePaise, currency } = await resolveTokenBookingFeePaise(
    db,
    input.hospitalId,
    input.branchId,
    input.hospitalDepartmentId,
    input.doctorId,
  );
  const consultationFeePaise = assignment.consultationFeePaise;
  const initialStatus = tokenBookingFeePaise > 0 ? 'PENDING_PAYMENT' : 'CONFIRMED';
  const reservationStatus = tokenBookingFeePaise > 0 ? 'HELD' : 'CONFIRMED';
  const now = new Date();
  const reservationExpiresAt =
    tokenBookingFeePaise > 0 ? new Date(now.getTime() + 10 * 60 * 1000) : null;

  // 6. Atomic transaction
  const createdId = await db.transaction(async (tx) => {
    const [seq] = await tx
      .insert(appointmentTokenSequences)
      .values({
        branchId: input.branchId,
        doctorId: input.doctorId,
        appointmentDate: input.appointmentDate,
        lastTokenNumber: 1,
      })
      .onConflictDoUpdate({
        target: [
          appointmentTokenSequences.branchId,
          appointmentTokenSequences.doctorId,
          appointmentTokenSequences.appointmentDate,
        ],
        set: {
          lastTokenNumber: sql`${appointmentTokenSequences.lastTokenNumber} + 1`,
          updatedAt: now,
        },
      })
      .returning({ lastTokenNumber: appointmentTokenSequences.lastTokenNumber });

    const [appt] = await tx
      .insert(appointments)
      .values({
        bookingReference: generateBookingReference(),
        userId,
        patientProfileId: input.patientProfileId,
        hospitalId: input.hospitalId,
        branchId: input.branchId,
        hospitalDepartmentId: input.hospitalDepartmentId,
        doctorId: input.doctorId,
        appointmentDate: input.appointmentDate,
        slotStartTime: targetSlot.startTime,
        slotEndTime: targetSlot.endTime,
        slotStartUtc: new Date(targetSlot.slotStartUtc),
        slotEndUtc: new Date(targetSlot.slotEndUtc),
        branchTimezone: availability.timezone,
        tokenNumber: seq!.lastTokenNumber,
        status: initialStatus,
        tokenBookingFeePaise,
        consultationFeePaise,
        currency,
        reservationExpiresAt,
        confirmedAt: initialStatus === 'CONFIRMED' ? now : null,
      })
      .returning({ id: appointments.id });

    try {
      await tx.insert(appointmentSlotReservations).values({
        appointmentId: appt!.id,
        doctorId: input.doctorId,
        branchId: input.branchId,
        appointmentDate: input.appointmentDate,
        slotStartTime: targetSlot.startTime,
        slotEndTime: targetSlot.endTime,
        status: reservationStatus,
        expiresAt: reservationExpiresAt,
      });
    } catch (err: unknown) {
      const pgErr = err as { code?: string };
      if (pgErr?.code === '23505') {
        throw new BookingError(
          409,
          'SLOT_ALREADY_RESERVED',
          'This slot was just reserved by another patient. Please choose another slot.',
        );
      }
      throw err;
    }

    await tx.insert(appointmentStatusHistory).values({
      appointmentId: appt!.id,
      fromStatus: null,
      toStatus: initialStatus,
      changedByUserId: userId,
      reason: 'Appointment created',
    });

    const { passToken, tokenSignature } = generateQrPassToken(appt!.id);
    await tx.insert(appointmentQrPasses).values({
      appointmentId: appt!.id,
      passToken,
      tokenSignature,
      status: 'ACTIVE',
      expiresAt: new Date(new Date(targetSlot.slotEndUtc).getTime() + 2 * 60 * 60 * 1000),
    });

    if (input.idempotencyKey) {
      await tx.insert(appointmentIdempotencyKeys).values({
        userId,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        appointmentId: appt!.id,
      });
    }

    return appt!.id;
  });

  return getAppointmentDetailForUser(db, userId, createdId);
}

export async function listAppointmentsForUser(db: MediSlotDatabase, userId: string) {
  return db
    .select({
      id: appointments.id,
      bookingReference: appointments.bookingReference,
      patientProfileId: appointments.patientProfileId,
      patientName: patientProfiles.fullName,
      hospitalId: appointments.hospitalId,
      hospitalName: hospitals.name,
      branchId: appointments.branchId,
      branchName: hospitalBranches.name,
      doctorId: appointments.doctorId,
      doctorName: doctorProfiles.fullName,
      doctorSpecialization: doctorProfiles.qualifications,
      appointmentDate: appointments.appointmentDate,
      slotStartTime: appointments.slotStartTime,
      slotEndTime: appointments.slotEndTime,
      branchTimezone: appointments.branchTimezone,
      tokenNumber: appointments.tokenNumber,
      status: appointments.status,
      tokenBookingFeePaise: appointments.tokenBookingFeePaise,
      consultationFeePaise: appointments.consultationFeePaise,
      currency: appointments.currency,
      qrPassToken: appointmentQrPasses.passToken,
      qrPassStatus: appointmentQrPasses.status,
      createdAt: appointments.createdAt,
    })
    .from(appointments)
    .innerJoin(patientProfiles, eq(appointments.patientProfileId, patientProfiles.id))
    .innerJoin(hospitals, eq(appointments.hospitalId, hospitals.id))
    .innerJoin(hospitalBranches, eq(appointments.branchId, hospitalBranches.id))
    .innerJoin(doctorProfiles, eq(appointments.doctorId, doctorProfiles.id))
    .leftJoin(appointmentQrPasses, eq(appointments.id, appointmentQrPasses.appointmentId))
    .where(eq(appointments.userId, userId))
    .orderBy(desc(appointments.createdAt));
}

export async function getAppointmentDetailForUser(
  db: MediSlotDatabase,
  userId: string,
  appointmentId: string,
) {
  const [appt] = await db
    .select({
      id: appointments.id,
      bookingReference: appointments.bookingReference,
      patientProfileId: appointments.patientProfileId,
      patientName: patientProfiles.fullName,
      hospitalId: appointments.hospitalId,
      hospitalName: hospitals.name,
      branchId: appointments.branchId,
      branchName: hospitalBranches.name,
      hospitalDepartmentId: appointments.hospitalDepartmentId,
      doctorId: appointments.doctorId,
      doctorName: doctorProfiles.fullName,
      doctorSpecialization: doctorProfiles.qualifications,
      appointmentDate: appointments.appointmentDate,
      slotStartTime: appointments.slotStartTime,
      slotEndTime: appointments.slotEndTime,
      slotStartUtc: appointments.slotStartUtc,
      slotEndUtc: appointments.slotEndUtc,
      branchTimezone: appointments.branchTimezone,
      tokenNumber: appointments.tokenNumber,
      status: appointments.status,
      tokenBookingFeePaise: appointments.tokenBookingFeePaise,
      consultationFeePaise: appointments.consultationFeePaise,
      currency: appointments.currency,
      cancellationReason: appointments.cancellationReason,
      qrPassToken: appointmentQrPasses.passToken,
      qrPassStatus: appointmentQrPasses.status,
      createdAt: appointments.createdAt,
    })
    .from(appointments)
    .innerJoin(patientProfiles, eq(appointments.patientProfileId, patientProfiles.id))
    .innerJoin(hospitals, eq(appointments.hospitalId, hospitals.id))
    .innerJoin(hospitalBranches, eq(appointments.branchId, hospitalBranches.id))
    .innerJoin(doctorProfiles, eq(appointments.doctorId, doctorProfiles.id))
    .leftJoin(appointmentQrPasses, eq(appointments.id, appointmentQrPasses.appointmentId))
    .where(and(eq(appointments.id, appointmentId), eq(appointments.userId, userId)))
    .limit(1);

  if (!appt) {
    throw new BookingError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found.');
  }
  return appt;
}

export async function cancelAppointmentForUser(
  db: MediSlotDatabase,
  userId: string,
  appointmentId: string,
  input: CancelAppointmentInput,
) {
  const existing = await getAppointmentDetailForUser(db, userId, appointmentId);

  if (
    existing.status === 'COMPLETED' ||
    existing.status === 'NO_SHOW' ||
    existing.status === 'CANCELLED'
  ) {
    throw new BookingError(
      400,
      'CANNOT_CANCEL_APPOINTMENT',
      `Cannot cancel an appointment with status ${existing.status}.`,
    );
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(appointments)
      .set({
        status: 'CANCELLED',
        cancellationReason: input.reason ?? 'Cancelled by patient',
        cancelledAt: now,
        updatedAt: now,
      })
      .where(and(eq(appointments.id, appointmentId), eq(appointments.userId, userId)));

    await tx
      .update(appointmentSlotReservations)
      .set({ status: 'RELEASED', updatedAt: now })
      .where(eq(appointmentSlotReservations.appointmentId, appointmentId));

    await tx
      .update(appointmentQrPasses)
      .set({ status: 'INVALIDATED', invalidatedAt: now })
      .where(eq(appointmentQrPasses.appointmentId, appointmentId));

    await tx.insert(appointmentStatusHistory).values({
      appointmentId,
      fromStatus: existing.status,
      toStatus: 'CANCELLED',
      changedByUserId: userId,
      reason: input.reason ?? 'Cancelled by patient',
    });
  });

  return getAppointmentDetailForUser(db, userId, appointmentId);
}

export async function rescheduleAppointmentForUser(
  db: MediSlotDatabase,
  userId: string,
  appointmentId: string,
  input: RescheduleAppointmentInput,
) {
  const existing = await getAppointmentDetailForUser(db, userId, appointmentId);
  if (existing.status !== 'CONFIRMED' && existing.status !== 'PENDING_PAYMENT') {
    throw new BookingError(
      400,
      'CANNOT_RESCHEDULE_APPOINTMENT',
      `Cannot reschedule an appointment with status ${existing.status}.`,
    );
  }

  const newAppt = await createAppointment(db, userId, {
    patientProfileId: existing.patientProfileId,
    hospitalId: existing.hospitalId,
    branchId: input.branchId ?? existing.branchId,
    hospitalDepartmentId: existing.hospitalDepartmentId,
    doctorId: existing.doctorId,
    appointmentDate: input.appointmentDate,
    slotStartTime: input.slotStartTime,
  });

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(appointments)
      .set({
        status: 'RESCHEDULED',
        rescheduledToAppointmentId: newAppt.id,
        updatedAt: now,
      })
      .where(eq(appointments.id, appointmentId));

    await tx
      .update(appointments)
      .set({ rescheduledFromAppointmentId: appointmentId, updatedAt: now })
      .where(eq(appointments.id, newAppt.id));

    await tx
      .update(appointmentSlotReservations)
      .set({ status: 'RELEASED', updatedAt: now })
      .where(eq(appointmentSlotReservations.appointmentId, appointmentId));

    await tx
      .update(appointmentQrPasses)
      .set({ status: 'INVALIDATED', invalidatedAt: now })
      .where(eq(appointmentQrPasses.appointmentId, appointmentId));

    await tx.insert(appointmentStatusHistory).values({
      appointmentId,
      fromStatus: existing.status,
      toStatus: 'RESCHEDULED',
      changedByUserId: userId,
      reason: input.reason ?? 'Rescheduled by patient',
    });
  });

  return getAppointmentDetailForUser(db, userId, newAppt.id);
}

export async function verifyQrPassToken(db: MediSlotDatabase, passToken: string) {
  const [pass] = await db
    .select({
      passId: appointmentQrPasses.id,
      appointmentId: appointmentQrPasses.appointmentId,
      tokenSignature: appointmentQrPasses.tokenSignature,
      passStatus: appointmentQrPasses.status,
      expiresAt: appointmentQrPasses.expiresAt,
      bookingReference: appointments.bookingReference,
      tokenNumber: appointments.tokenNumber,
      appointmentStatus: appointments.status,
      appointmentDate: appointments.appointmentDate,
      slotStartTime: appointments.slotStartTime,
      hospitalId: appointments.hospitalId,
      branchId: appointments.branchId,
    })
    .from(appointmentQrPasses)
    .innerJoin(appointments, eq(appointmentQrPasses.appointmentId, appointments.id))
    .where(
      and(eq(appointmentQrPasses.passToken, passToken), isNull(appointmentQrPasses.invalidatedAt)),
    )
    .limit(1);

  if (!pass) {
    return { valid: false, reason: 'QR pass not found or invalidated.' };
  }

  const expectedSig = crypto
    .createHmac('sha256', QR_SIGNING_SECRET)
    .update(`${pass.appointmentId}:${passToken}`)
    .digest('hex');

  if (pass.tokenSignature !== expectedSig) {
    return { valid: false, reason: 'Invalid QR pass signature.' };
  }

  if (pass.passStatus !== 'ACTIVE' || pass.expiresAt < new Date()) {
    return { valid: false, reason: 'QR pass is expired or inactive.' };
  }

  return {
    valid: true,
    appointmentId: pass.appointmentId,
    bookingReference: pass.bookingReference,
    tokenNumber: pass.tokenNumber,
    appointmentStatus: pass.appointmentStatus,
    appointmentDate: pass.appointmentDate,
    slotStartTime: pass.slotStartTime,
    hospitalId: pass.hospitalId,
    branchId: pass.branchId,
  };
}
