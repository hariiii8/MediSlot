import { sql } from 'drizzle-orm';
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

import { hospitalBranches } from './branches.js';
import { hospitalDepartments } from './departments.js';
import { doctorProfiles } from './doctors.js';
import {
  appointmentReservationStatusEnum,
  appointmentStatusEnum,
  qrPassStatusEnum,
} from './enums.js';
import { hospitals } from './hospitals.js';
import { patientProfiles } from './patients.js';
import { users } from './users.js';

export const appointments = pgTable(
  'appointments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingReference: text('booking_reference').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    patientProfileId: uuid('patient_profile_id')
      .notNull()
      .references(() => patientProfiles.id, { onDelete: 'restrict' }),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => hospitalBranches.id, { onDelete: 'restrict' }),
    hospitalDepartmentId: uuid('hospital_department_id')
      .notNull()
      .references(() => hospitalDepartments.id, { onDelete: 'restrict' }),
    doctorId: uuid('doctor_id')
      .notNull()
      .references(() => doctorProfiles.id, { onDelete: 'restrict' }),
    appointmentDate: text('appointment_date').notNull(), // YYYY-MM-DD in branch local timezone
    slotStartTime: text('slot_start_time').notNull(), // HH:mm in branch local timezone
    slotEndTime: text('slot_end_time').notNull(), // HH:mm in branch local timezone
    slotStartUtc: timestamp('slot_start_utc', { withTimezone: true }).notNull(),
    slotEndUtc: timestamp('slot_end_utc', { withTimezone: true }).notNull(),
    branchTimezone: text('branch_timezone').notNull(),
    tokenNumber: integer('token_number').notNull(),
    status: appointmentStatusEnum('status').notNull().default('CONFIRMED'),
    tokenBookingFeePaise: integer('token_booking_fee_paise').notNull(),
    consultationFeePaise: integer('consultation_fee_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    rescheduledFromAppointmentId: uuid('rescheduled_from_appointment_id'),
    rescheduledToAppointmentId: uuid('rescheduled_to_appointment_id'),
    cancellationReason: text('cancellation_reason'),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    reservationExpiresAt: timestamp('reservation_expires_at', { withTimezone: true }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('appointments_booking_reference_idx').on(table.bookingReference),
    uniqueIndex('appointments_doctor_date_token_idx').on(
      table.doctorId,
      table.appointmentDate,
      table.tokenNumber,
    ),
    index('appointments_user_created_idx').on(table.userId, table.createdAt),
    index('appointments_patient_date_idx').on(table.patientProfileId, table.appointmentDate),
    index('appointments_branch_date_idx').on(table.branchId, table.appointmentDate),
  ],
);

export const appointmentSlotReservations = pgTable(
  'appointment_slot_reservations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appointmentId: uuid('appointment_id')
      .notNull()
      .references(() => appointments.id, { onDelete: 'cascade' }),
    doctorId: uuid('doctor_id')
      .notNull()
      .references(() => doctorProfiles.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => hospitalBranches.id, { onDelete: 'cascade' }),
    appointmentDate: text('appointment_date').notNull(),
    slotStartTime: text('slot_start_time').notNull(),
    slotEndTime: text('slot_end_time').notNull(),
    status: appointmentReservationStatusEnum('status').notNull().default('CONFIRMED'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('appointment_slot_reservations_active_slot_idx')
      .on(table.doctorId, table.branchId, table.appointmentDate, table.slotStartTime)
      .where(sql`${table.status} IN ('HELD', 'CONFIRMED')`),
    index('appointment_slot_reservations_appointment_idx').on(table.appointmentId),
  ],
);

export const appointmentTokenSequences = pgTable(
  'appointment_token_sequences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => hospitalBranches.id, { onDelete: 'cascade' }),
    doctorId: uuid('doctor_id')
      .notNull()
      .references(() => doctorProfiles.id, { onDelete: 'cascade' }),
    appointmentDate: text('appointment_date').notNull(),
    lastTokenNumber: integer('last_token_number').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('appointment_token_sequences_scope_idx').on(
      table.branchId,
      table.doctorId,
      table.appointmentDate,
    ),
  ],
);

export const appointmentStatusHistory = pgTable(
  'appointment_status_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appointmentId: uuid('appointment_id')
      .notNull()
      .references(() => appointments.id, { onDelete: 'cascade' }),
    fromStatus: appointmentStatusEnum('from_status'),
    toStatus: appointmentStatusEnum('to_status').notNull(),
    changedByUserId: uuid('changed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reason: text('reason'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('appointment_status_history_appointment_idx').on(table.appointmentId, table.createdAt),
  ],
);

export const appointmentIdempotencyKeys = pgTable(
  'appointment_idempotency_keys',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    idempotencyKey: text('idempotency_key').notNull(),
    requestHash: text('request_hash').notNull(),
    appointmentId: uuid('appointment_id')
      .notNull()
      .references(() => appointments.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('appointment_idempotency_user_key_idx').on(table.userId, table.idempotencyKey),
  ],
);

export const appointmentQrPasses = pgTable(
  'appointment_qr_passes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appointmentId: uuid('appointment_id')
      .notNull()
      .references(() => appointments.id, { onDelete: 'cascade' }),
    passToken: text('pass_token').notNull(),
    tokenSignature: text('token_signature').notNull(),
    status: qrPassStatusEnum('status').notNull().default('ACTIVE'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    invalidatedAt: timestamp('invalidated_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('appointment_qr_passes_appointment_idx').on(table.appointmentId),
    uniqueIndex('appointment_qr_passes_token_idx').on(table.passToken),
  ],
);
