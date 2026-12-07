import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { hospitals } from './hospitals.js';

export interface BranchOperatingConfig {
  readonly openingTime?: string;
  readonly closingTime?: string;
  readonly workingDays?: ReadonlyArray<string>;
  readonly maxTokensPerSession?: number;
}

export const hospitalBranches = pgTable(
  'hospital_branches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 200 }).notNull(),
    branchCode: varchar('branch_code', { length: 40 }).notNull(),
    address: text('address').notNull(),
    city: varchar('city', { length: 100 }).notNull(),
    state: varchar('state', { length: 100 }).notNull(),
    postalCode: varchar('postal_code', { length: 20 }).notNull(),
    contactPhone: varchar('contact_phone', { length: 20 }).notNull(),
    timezone: varchar('timezone', { length: 64 }).notNull().default('Asia/Kolkata'),
    operatingConfig: jsonb('operating_config').$type<BranchOperatingConfig>().notNull().default({}),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('hospital_branches_hospital_code_uq').on(table.hospitalId, table.branchCode),
    // Composite unique constraint enabling strict tenant-matching composite FKs on child tables
    unique('hospital_branches_id_hospital_uq').on(table.id, table.hospitalId),
    index('hospital_branches_hospital_id_idx').on(table.hospitalId),
    index('hospital_branches_city_idx').on(table.city),
    check('hospital_branches_name_nonempty_chk', sql`char_length(trim(${table.name})) > 0`),
    check('hospital_branches_code_nonempty_chk', sql`char_length(trim(${table.branchCode})) > 0`),
  ],
);

export type HospitalBranchRecord = typeof hospitalBranches.$inferSelect;
export type NewHospitalBranchRecord = typeof hospitalBranches.$inferInsert;
