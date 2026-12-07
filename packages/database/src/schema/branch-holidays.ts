import {
  boolean,
  date,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { hospitalBranches } from './branches.js';
import { hospitals } from './hospitals.js';

export const branchHolidays = pgTable(
  'branch_holidays',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id').notNull(),
    holidayDate: date('holiday_date').notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    reason: text('reason'),
    isFullDay: boolean('is_full_day').notNull().default(true),
    startTime: varchar('start_time', { length: 5 }),
    endTime: varchar('end_time', { length: 5 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'branch_holidays_branch_hospital_fk',
      columns: [table.branchId, table.hospitalId],
      foreignColumns: [hospitalBranches.id, hospitalBranches.hospitalId],
    }).onDelete('restrict'),
    uniqueIndex('branch_holidays_branch_date_uq').on(table.branchId, table.holidayDate),
    index('branch_holidays_hospital_date_idx').on(table.hospitalId, table.holidayDate),
  ],
);

export type BranchHolidayRecord = typeof branchHolidays.$inferSelect;
export type NewBranchHolidayRecord = typeof branchHolidays.$inferInsert;
