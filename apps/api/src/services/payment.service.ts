import crypto from 'node:crypto';

import { and, desc, eq } from 'drizzle-orm';

import {
  appointments,
  appointmentSlotReservations,
  appointmentStatusHistory,
  hospitalConsultationBilling,
  paymentOrders,
  paymentRefunds,
  paymentTransactions,
  paymentWebhookEvents,
  type MediSlotDatabase,
} from '@medislot/database';
import type {
  CreatePaymentOrderInput,
  RecordHospitalConsultationFeeInput,
  RequestRefundInput,
  VerifyRazorpayPaymentInput,
} from '@medislot/shared';

export class PaymentError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'PaymentError';
  }
}

const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'rzp_test_medislot_secret';
const RAZORPAY_WEBHOOK_SECRET =
  process.env.RAZORPAY_WEBHOOK_SECRET || 'rzp_test_medislot_webhook_secret';

export async function createRazorpayOrderForAppointment(
  db: MediSlotDatabase,
  userId: string,
  input: CreatePaymentOrderInput,
) {
  const [existingOrder] = await db
    .select()
    .from(paymentOrders)
    .where(
      and(eq(paymentOrders.userId, userId), eq(paymentOrders.idempotencyKey, input.idempotencyKey)),
    )
    .limit(1);

  if (existingOrder) {
    return existingOrder;
  }

  const [appt] = await db
    .select()
    .from(appointments)
    .where(and(eq(appointments.id, input.appointmentId), eq(appointments.userId, userId)))
    .limit(1);

  if (!appt) {
    throw new PaymentError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found.');
  }
  if (appt.status !== 'PENDING_PAYMENT') {
    throw new PaymentError(
      400,
      'INVALID_APPOINTMENT_STATE',
      `Cannot create payment order for appointment in status ${appt.status}.`,
    );
  }
  if (appt.tokenBookingFeePaise <= 0) {
    throw new PaymentError(
      400,
      'ZERO_FEE_APPOINTMENT',
      'Zero-fee appointments do not require a Razorpay order.',
    );
  }

  const razorpayOrderId = `order_test_${crypto.randomBytes(8).toString('hex')}`;
  const receiptNumber = `MS-RCPT-${Date.now()}`;
  const expiresAt = appt.reservationExpiresAt ?? new Date(Date.now() + 10 * 60 * 1000);

  const [order] = await db
    .insert(paymentOrders)
    .values({
      appointmentId: appt.id,
      userId,
      hospitalId: appt.hospitalId,
      razorpayOrderId,
      tokenBookingFeePaise: appt.tokenBookingFeePaise,
      currency: appt.currency,
      status: 'CREATED',
      idempotencyKey: input.idempotencyKey,
      receiptNumber,
      expiresAt,
    })
    .returning();

  return order!;
}

export async function verifyRazorpayPaymentSignature(
  db: MediSlotDatabase,
  userId: string,
  input: VerifyRazorpayPaymentInput,
) {
  const [order] = await db
    .select()
    .from(paymentOrders)
    .where(
      and(
        eq(paymentOrders.razorpayOrderId, input.razorpayOrderId),
        eq(paymentOrders.appointmentId, input.appointmentId),
        eq(paymentOrders.userId, userId),
      ),
    )
    .limit(1);

  if (!order) {
    throw new PaymentError(404, 'PAYMENT_ORDER_NOT_FOUND', 'Payment order not found.');
  }

  const expectedSignature = crypto
    .createHmac('sha256', RAZORPAY_KEY_SECRET)
    .update(`${input.razorpayOrderId}|${input.razorpayPaymentId}`)
    .digest('hex');

  if (expectedSignature !== input.razorpaySignature) {
    throw new PaymentError(
      400,
      'INVALID_PAYMENT_SIGNATURE',
      'Razorpay payment signature verification failed.',
    );
  }

  if (order.expiresAt < new Date()) {
    throw new PaymentError(
      409,
      'PAYMENT_ORDER_EXPIRED',
      'Payment order has expired; cannot confirm expired reservation.',
    );
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(paymentOrders)
      .set({ status: 'CAPTURED', updatedAt: now })
      .where(eq(paymentOrders.id, order.id));

    await tx.insert(paymentTransactions).values({
      paymentOrderId: order.id,
      appointmentId: order.appointmentId,
      razorpayPaymentId: input.razorpayPaymentId,
      razorpaySignature: input.razorpaySignature,
      amountPaise: order.tokenBookingFeePaise,
      status: 'CAPTURED',
    });

    await tx
      .update(appointments)
      .set({ status: 'CONFIRMED', confirmedAt: now, updatedAt: now })
      .where(eq(appointments.id, order.appointmentId));

    await tx
      .update(appointmentSlotReservations)
      .set({ status: 'CONFIRMED', expiresAt: null, updatedAt: now })
      .where(eq(appointmentSlotReservations.appointmentId, order.appointmentId));

    await tx.insert(appointmentStatusHistory).values({
      appointmentId: order.appointmentId,
      fromStatus: 'PENDING_PAYMENT',
      toStatus: 'CONFIRMED',
      changedByUserId: userId,
      reason: 'Razorpay token booking fee captured',
    });
  });

  return { verified: true, orderId: order.id, amountPaise: order.tokenBookingFeePaise };
}

export async function handleRazorpayWebhook(
  db: MediSlotDatabase,
  rawBody: string,
  signature: string,
  eventId: string,
  eventType: string,
  payload: Record<string, unknown>,
) {
  const expectedSig = crypto
    .createHmac('sha256', RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');

  if (expectedSig !== signature) {
    throw new PaymentError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid webhook signature.');
  }

  const [existing] = await db
    .select()
    .from(paymentWebhookEvents)
    .where(eq(paymentWebhookEvents.eventId, eventId))
    .limit(1);

  if (existing) {
    return { duplicate: true, eventId };
  }

  await db.insert(paymentWebhookEvents).values({
    eventId,
    eventType,
    payload,
  });

  return { duplicate: false, eventId, eventType };
}

export async function requestTokenFeeRefund(
  db: MediSlotDatabase,
  userId: string,
  input: RequestRefundInput,
) {
  const [order] = await db
    .select()
    .from(paymentOrders)
    .where(and(eq(paymentOrders.id, input.paymentOrderId), eq(paymentOrders.userId, userId)))
    .limit(1);

  if (!order) {
    throw new PaymentError(404, 'PAYMENT_ORDER_NOT_FOUND', 'Payment order not found.');
  }
  if (order.status !== 'CAPTURED') {
    throw new PaymentError(400, 'ORDER_NOT_CAPTURED', 'Only captured orders can be refunded.');
  }

  const refundAmountPaise = input.refundAmountPaise ?? order.tokenBookingFeePaise;
  if (refundAmountPaise > order.tokenBookingFeePaise) {
    throw new PaymentError(
      400,
      'REFUND_EXCEEDS_TOKEN_FEE',
      'Refund amount cannot exceed MediSlot token booking fee.',
    );
  }

  const [refund] = await db
    .insert(paymentRefunds)
    .values({
      paymentOrderId: order.id,
      appointmentId: order.appointmentId,
      razorpayRefundId: `rfnd_test_${crypto.randomBytes(6).toString('hex')}`,
      refundAmountPaise,
      reason: input.reason,
      status: 'PROCESSED',
      requestedByUserId: userId,
    })
    .returning();

  await db
    .update(paymentOrders)
    .set({ status: 'REFUNDED', updatedAt: new Date() })
    .where(eq(paymentOrders.id, order.id));

  return refund!;
}

export async function recordHospitalConsultationFee(
  db: MediSlotDatabase,
  hospitalId: string,
  staffUserId: string,
  input: RecordHospitalConsultationFeeInput,
) {
  const [appt] = await db
    .select()
    .from(appointments)
    .where(and(eq(appointments.id, input.appointmentId), eq(appointments.hospitalId, hospitalId)))
    .limit(1);

  if (!appt) {
    throw new PaymentError(404, 'APPOINTMENT_NOT_FOUND', 'Hospital appointment not found.');
  }

  const [record] = await db
    .insert(hospitalConsultationBilling)
    .values({
      appointmentId: appt.id,
      hospitalId,
      branchId: appt.branchId,
      consultationFeePaise: appt.consultationFeePaise,
      collectedByUserId: staffUserId,
      paymentMethod: input.paymentMethod,
      receiptNumber: `HOSP-RCPT-${Date.now()}`,
    })
    .returning();

  return record!;
}

export async function listUserPaymentHistory(db: MediSlotDatabase, userId: string) {
  return db
    .select()
    .from(paymentOrders)
    .where(eq(paymentOrders.userId, userId))
    .orderBy(desc(paymentOrders.createdAt));
}
