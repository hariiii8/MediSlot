import { and, asc, eq } from 'drizzle-orm';

import {
  appointments,
  queueEntries,
  queueStateHistory,
  type MediSlotDatabase,
} from '@medislot/database';
import type { QueueCheckInInput, QueueTransitionInput } from '@medislot/shared';

import { verifyQrPassToken } from './booking.service.js';

export class QueueError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'QueueError';
  }
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  CHECKED_IN: ['WAITING', 'CALLED', 'CANCELLED'],
  WAITING: ['CALLED', 'SKIPPED', 'NO_SHOW', 'CANCELLED'],
  CALLED: ['SERVING', 'SKIPPED', 'NO_SHOW', 'WAITING'],
  SERVING: ['COMPLETED', 'SKIPPED'],
  SKIPPED: ['WAITING', 'CALLED', 'NO_SHOW'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export async function checkInToQueue(
  db: MediSlotDatabase,
  hospitalId: string,
  actorUserId: string,
  input: QueueCheckInInput,
) {
  let appointmentId = input.appointmentId;

  if (input.passToken) {
    const qrResult = await verifyQrPassToken(db, input.passToken);
    if (!qrResult.valid || !qrResult.appointmentId) {
      throw new QueueError(400, 'INVALID_QR_PASS', qrResult.reason ?? 'Invalid QR pass.');
    }
    appointmentId = qrResult.appointmentId;
  }

  if (!appointmentId) {
    throw new QueueError(400, 'MISSING_IDENTIFIER', 'passToken or appointmentId is required.');
  }

  const [appt] = await db
    .select()
    .from(appointments)
    .where(and(eq(appointments.id, appointmentId), eq(appointments.hospitalId, hospitalId)))
    .limit(1);

  if (!appt) {
    throw new QueueError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found for this hospital.');
  }

  if (appt.status !== 'CONFIRMED') {
    throw new QueueError(
      400,
      'APPOINTMENT_NOT_CONFIRMED',
      `Cannot check in appointment with status ${appt.status}.`,
    );
  }

  const [existing] = await db
    .select()
    .from(queueEntries)
    .where(eq(queueEntries.appointmentId, appt.id))
    .limit(1);

  if (existing) {
    throw new QueueError(409, 'DUPLICATE_CHECK_IN', 'Appointment is already checked in.');
  }

  const [entry] = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(queueEntries)
      .values({
        appointmentId: appt.id,
        hospitalId: appt.hospitalId,
        branchId: appt.branchId,
        hospitalDepartmentId: appt.hospitalDepartmentId,
        doctorId: appt.doctorId,
        appointmentDate: appt.appointmentDate,
        tokenNumber: appt.tokenNumber,
        status: 'WAITING',
      })
      .returning();

    await tx.insert(queueStateHistory).values({
      queueEntryId: created!.id,
      fromStatus: null,
      toStatus: 'WAITING',
      changedByUserId: actorUserId,
      reason: 'Patient checked in',
    });

    return [created!];
  });

  return entry;
}

export async function transitionQueueEntry(
  db: MediSlotDatabase,
  hospitalId: string,
  queueEntryId: string,
  actorUserId: string,
  input: QueueTransitionInput,
) {
  const [entry] = await db
    .select()
    .from(queueEntries)
    .where(and(eq(queueEntries.id, queueEntryId), eq(queueEntries.hospitalId, hospitalId)))
    .limit(1);

  if (!entry) {
    throw new QueueError(404, 'QUEUE_ENTRY_NOT_FOUND', 'Queue entry not found.');
  }

  const allowed = VALID_TRANSITIONS[entry.status] ?? [];
  if (!allowed.includes(input.toStatus)) {
    throw new QueueError(
      400,
      'INVALID_QUEUE_TRANSITION',
      `Cannot transition queue entry from ${entry.status} to ${input.toStatus}.`,
    );
  }

  const now = new Date();
  const [updated] = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(queueEntries)
      .set({
        status: input.toStatus,
        ...(input.toStatus === 'CALLED' ? { calledAt: now } : {}),
        ...(input.toStatus === 'SERVING' ? { servingStartedAt: now } : {}),
        ...(input.toStatus === 'COMPLETED' ? { completedAt: now } : {}),
        updatedAt: now,
      })
      .where(eq(queueEntries.id, entry.id))
      .returning();

    await tx.insert(queueStateHistory).values({
      queueEntryId: entry.id,
      fromStatus: entry.status,
      toStatus: input.toStatus,
      changedByUserId: actorUserId,
      reason: input.reason ?? `Transitioned to ${input.toStatus}`,
    });

    return [row!];
  });

  return updated;
}

export async function getLiveQueueBoard(
  db: MediSlotDatabase,
  hospitalId: string,
  branchId: string,
  doctorId: string,
  appointmentDate: string,
) {
  const entries = await db
    .select()
    .from(queueEntries)
    .where(
      and(
        eq(queueEntries.hospitalId, hospitalId),
        eq(queueEntries.branchId, branchId),
        eq(queueEntries.doctorId, doctorId),
        eq(queueEntries.appointmentDate, appointmentDate),
      ),
    )
    .orderBy(asc(queueEntries.tokenNumber));

  const serving = entries.find((e) => e.status === 'SERVING') ?? null;
  const called = entries.find((e) => e.status === 'CALLED') ?? null;
  const waiting = entries.filter((e) => e.status === 'WAITING');

  return {
    hospitalId,
    branchId,
    doctorId,
    appointmentDate,
    currentlyServingToken: serving?.tokenNumber ?? called?.tokenNumber ?? null,
    waitingCount: waiting.length,
    estimatedWaitMinutes: waiting.length * 15,
    entries,
  };
}
