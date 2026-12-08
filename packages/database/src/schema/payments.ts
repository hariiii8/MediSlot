import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { appointments } from './appointments.js';
import { hospitalBranches } from './branches.js';
import { paymentOrderStatusEnum, refundStatusEnum } from './enums.js';
import { hospitals } from './hospitals.js';
import { users } from './users.js';

export const paymentOrders = pgTable(
  'payment_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appointmentId: uuid('appointment_id')
      .notNull()
      .references(() => appointments.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    razorpayOrderId: text('razorpay_order_id').notNull(),
    tokenBookingFeePaise: integer('token_booking_fee_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    status: paymentOrderStatusEnum('status').notNull().default('CREATED'),
    idempotencyKey: text('idempotency_key').notNull(),
    receiptNumber: text('receipt_number').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('payment_orders_razorpay_order_idx').on(table.razorpayOrderId),
    uniqueIndex('payment_orders_idempotency_idx').on(table.userId, table.idempotencyKey),
    index('payment_orders_appointment_idx').on(table.appointmentId),
  ],
);

export const paymentTransactions = pgTable(
  'payment_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    paymentOrderId: uuid('payment_order_id')
      .notNull()
      .references(() => paymentOrders.id, { onDelete: 'cascade' }),
    appointmentId: uuid('appointment_id')
      .notNull()
      .references(() => appointments.id, { onDelete: 'restrict' }),
    razorpayPaymentId: text('razorpay_payment_id').notNull(),
    razorpaySignature: text('razorpay_signature').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    gatewayFeePaise: integer('gateway_fee_paise').notNull().default(0),
    status: paymentOrderStatusEnum('status').notNull(),
    failureReason: text('failure_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('payment_transactions_razorpay_payment_idx').on(table.razorpayPaymentId),
    index('payment_transactions_order_idx').on(table.paymentOrderId),
  ],
);

export const paymentWebhookEvents = pgTable(
  'payment_webhook_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: text('event_id').notNull(),
    eventType: text('event_type').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('payment_webhook_events_event_id_idx').on(table.eventId)],
);

export const paymentRefunds = pgTable(
  'payment_refunds',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    paymentOrderId: uuid('payment_order_id')
      .notNull()
      .references(() => paymentOrders.id, { onDelete: 'restrict' }),
    appointmentId: uuid('appointment_id')
      .notNull()
      .references(() => appointments.id, { onDelete: 'restrict' }),
    razorpayRefundId: text('razorpay_refund_id'),
    refundAmountPaise: integer('refund_amount_paise').notNull(),
    reason: text('reason').notNull(),
    status: refundStatusEnum('status').notNull().default('REQUESTED'),
    requestedByUserId: uuid('requested_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('payment_refunds_order_idx').on(table.paymentOrderId)],
);

export const hospitalConsultationBilling = pgTable(
  'hospital_consultation_billing',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appointmentId: uuid('appointment_id')
      .notNull()
      .references(() => appointments.id, { onDelete: 'restrict' }),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => hospitalBranches.id, { onDelete: 'restrict' }),
    consultationFeePaise: integer('consultation_fee_paise').notNull(),
    collectedByUserId: uuid('collected_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    paymentMethod: text('payment_method').notNull(),
    receiptNumber: text('receipt_number').notNull(),
    collectedAt: timestamp('collected_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('hospital_consultation_billing_appt_idx').on(table.appointmentId),
    index('hospital_consultation_billing_hospital_idx').on(table.hospitalId, table.collectedAt),
  ],
);
