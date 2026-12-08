import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { appointments } from './appointments.js';
import { hospitalBranches } from './branches.js';
import { hospitalDepartments } from './departments.js';
import { doctorProfiles } from './doctors.js';
import { queueEntryStatusEnum } from './enums.js';
import { hospitals } from './hospitals.js';
import { users } from './users.js';

export const queueEntries = pgTable(
  'queue_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appointmentId: uuid('appointment_id')
      .notNull()
      .references(() => appointments.id, { onDelete: 'cascade' }),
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
    appointmentDate: text('appointment_date').notNull(),
    tokenNumber: integer('token_number').notNull(),
    isWalkIn: boolean('is_walk_in').notNull().default(false),
    status: queueEntryStatusEnum('status').notNull().default('CHECKED_IN'),
    checkedInAt: timestamp('checked_in_at', { withTimezone: true }).defaultNow().notNull(),
    calledAt: timestamp('called_at', { withTimezone: true }),
    servingStartedAt: timestamp('serving_started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('queue_entries_appointment_idx').on(table.appointmentId),
    index('queue_entries_scope_idx').on(
      table.hospitalId,
      table.branchId,
      table.doctorId,
      table.appointmentDate,
      table.status,
    ),
  ],
);

export const queueStateHistory = pgTable(
  'queue_state_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    queueEntryId: uuid('queue_entry_id')
      .notNull()
      .references(() => queueEntries.id, { onDelete: 'cascade' }),
    fromStatus: queueEntryStatusEnum('from_status'),
    toStatus: queueEntryStatusEnum('to_status').notNull(),
    changedByUserId: uuid('changed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('queue_state_history_entry_idx').on(table.queueEntryId, table.createdAt)],
);
