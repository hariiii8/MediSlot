import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { doctorBranchAssignments } from './doctors.js';
import { scheduleExceptionTypeEnum } from './enums.js';
import { hospitals } from './hospitals.js';

export interface ScheduleBreakPeriod {
  readonly startTime: string;
  readonly endTime: string;
  readonly label?: string;
}

/**
 * Recurring weekly working schedules for a doctor's branch/department assignment.
 * Local HH:MM times are interpreted in the parent branch's configured `timezone`.
 */
export const doctorSchedules = pgTable(
  'doctor_schedules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    doctorBranchAssignmentId: uuid('doctor_branch_assignment_id').notNull(),
    dayOfWeek: integer('day_of_week').notNull(),
    startTime: varchar('start_time', { length: 5 }).notNull(),
    endTime: varchar('end_time', { length: 5 }).notNull(),
    breaks: jsonb('breaks').$type<ScheduleBreakPeriod[]>().notNull().default([]),
    effectiveFrom: date('effective_from'),
    effectiveUntil: date('effective_until'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'doctor_schedules_assignment_hospital_fk',
      columns: [table.doctorBranchAssignmentId, table.hospitalId],
      foreignColumns: [doctorBranchAssignments.id, doctorBranchAssignments.hospitalId],
    }).onDelete('restrict'),
    index('doctor_schedules_assignment_day_idx').on(
      table.doctorBranchAssignmentId,
      table.dayOfWeek,
    ),
    index('doctor_schedules_hospital_id_idx').on(table.hospitalId),
    check(
      'doctor_schedules_day_range_chk',
      sql`${table.dayOfWeek} >= 0 AND ${table.dayOfWeek} <= 6`,
    ),
    check('doctor_schedules_time_order_chk', sql`${table.endTime} > ${table.startTime}`),
  ],
);

/**
 * Date-specific leaves, holidays, unavailability, or temporary hour overrides.
 */
export const doctorScheduleExceptions = pgTable(
  'doctor_schedule_exceptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    doctorBranchAssignmentId: uuid('doctor_branch_assignment_id').notNull(),
    exceptionDate: date('exception_date').notNull(),
    exceptionType: scheduleExceptionTypeEnum('exception_type').notNull(),
    overrideStartTime: varchar('override_start_time', { length: 5 }),
    overrideEndTime: varchar('override_end_time', { length: 5 }),
    reason: text('reason'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'doctor_schedule_exceptions_assignment_hospital_fk',
      columns: [table.doctorBranchAssignmentId, table.hospitalId],
      foreignColumns: [doctorBranchAssignments.id, doctorBranchAssignments.hospitalId],
    }).onDelete('restrict'),
    index('doctor_schedule_exceptions_assignment_date_idx').on(
      table.doctorBranchAssignmentId,
      table.exceptionDate,
    ),
    index('doctor_schedule_exceptions_hospital_id_idx').on(table.hospitalId),
    check(
      'doctor_schedule_exceptions_override_chk',
      sql`${table.exceptionType} <> 'OVERRIDE_HOURS' OR (${table.overrideStartTime} IS NOT NULL AND ${table.overrideEndTime} IS NOT NULL AND ${table.overrideEndTime} > ${table.overrideStartTime})`,
    ),
  ],
);

export type DoctorScheduleRecord = typeof doctorSchedules.$inferSelect;
export type NewDoctorScheduleRecord = typeof doctorSchedules.$inferInsert;
export type DoctorScheduleExceptionRecord = typeof doctorScheduleExceptions.$inferSelect;
export type NewDoctorScheduleExceptionRecord = typeof doctorScheduleExceptions.$inferInsert;
