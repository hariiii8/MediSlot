import { foreignKey, index, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';
import { hospitalBranches } from './branches.js';
import { hospitals } from './hospitals.js';
import { users } from './users.js';

/**
 * Persists a user's currently selected hospital/branch context across API requests
 * and client platforms (web and future mobile). Always re-validated against active
 * `staff_memberships` or `doctor_branch_assignments` on read.
 */
export const userActiveContexts = pgTable(
  'user_active_contexts',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'restrict' }),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'user_active_contexts_branch_hospital_fk',
      columns: [table.branchId, table.hospitalId],
      foreignColumns: [hospitalBranches.id, hospitalBranches.hospitalId],
    }).onDelete('restrict'),
    index('user_active_contexts_hospital_id_idx').on(table.hospitalId),
  ],
);

export type UserActiveContextRecord = typeof userActiveContexts.$inferSelect;
export type NewUserActiveContextRecord = typeof userActiveContexts.$inferInsert;
