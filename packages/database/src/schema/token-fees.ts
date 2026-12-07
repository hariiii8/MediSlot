import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { hospitalBranches } from './branches.js';
import { hospitalDepartments } from './departments.js';
import { doctorProfiles } from './doctors.js';
import { currencyEnum } from './enums.js';
import { hospitals } from './hospitals.js';
import { users } from './users.js';

/**
 * Configurable MediSlot Token Booking Fee policies.
 * Strictly isolated from doctor `consultation_fee_paise`:
 * - `token_booking_fee_paise` is the ONLY amount MediSlot collects via payment integration.
 * - `consultation_fee_paise` is collected separately at the hospital and NEVER added here.
 */
export const tokenFeePolicies = pgTable(
  'token_fee_policies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    hospitalId: uuid('hospital_id').references(() => hospitals.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id'),
    hospitalDepartmentId: uuid('hospital_department_id'),
    doctorId: uuid('doctor_id').references(() => doctorProfiles.id, { onDelete: 'restrict' }),
    policyName: varchar('policy_name', { length: 120 }).notNull(),
    tokenBookingFeePaise: integer('token_booking_fee_paise').notNull(),
    currency: currencyEnum('currency').notNull().default('INR'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull().defaultNow(),
    effectiveUntil: timestamp('effective_until', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'token_fee_policies_branch_hospital_fk',
      columns: [table.branchId, table.hospitalId],
      foreignColumns: [hospitalBranches.id, hospitalBranches.hospitalId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'token_fee_policies_dept_hospital_fk',
      columns: [table.hospitalDepartmentId, table.hospitalId],
      foreignColumns: [hospitalDepartments.id, hospitalDepartments.hospitalId],
    }).onDelete('restrict'),
    index('token_fee_policies_hospital_active_idx').on(table.hospitalId, table.isActive),
    index('token_fee_policies_doctor_idx').on(table.doctorId),
    check('token_fee_policies_amount_nonneg_chk', sql`${table.tokenBookingFeePaise} >= 0`),
    check(
      'token_fee_policies_effective_window_chk',
      sql`${table.effectiveUntil} IS NULL OR ${table.effectiveUntil} > ${table.effectiveFrom}`,
    ),
    check(
      'token_fee_policies_scope_requires_hospital_chk',
      sql`(${table.branchId} IS NULL AND ${table.hospitalDepartmentId} IS NULL) OR ${table.hospitalId} IS NOT NULL`,
    ),
  ],
);

export type TokenFeePolicyRecord = typeof tokenFeePolicies.$inferSelect;
export type NewTokenFeePolicyRecord = typeof tokenFeePolicies.$inferInsert;
