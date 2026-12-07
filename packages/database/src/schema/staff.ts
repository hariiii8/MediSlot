import { sql } from 'drizzle-orm';
import { foreignKey, index, pgTable, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { hospitalBranches } from './branches.js';
import { membershipStatusEnum, staffRoleEnum } from './enums.js';
import { hospitals } from './hospitals.js';
import { users } from './users.js';

export const staffMemberships = pgTable(
  'staff_memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id'),
    role: staffRoleEnum('role').notNull(),
    membershipStatus: membershipStatusEnum('membership_status').notNull().default('ACTIVE'),
    grantedByUserId: uuid('granted_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Enforces that when branchId is provided, it MUST belong to the exact same hospitalId
    foreignKey({
      name: 'staff_memberships_branch_hospital_fk',
      columns: [table.branchId, table.hospitalId],
      foreignColumns: [hospitalBranches.id, hospitalBranches.hospitalId],
    }).onDelete('restrict'),
    uniqueIndex('staff_memberships_active_branch_uq')
      .on(table.userId, table.hospitalId, table.branchId, table.role)
      .where(sql`${table.membershipStatus} = 'ACTIVE' AND ${table.branchId} IS NOT NULL`),
    uniqueIndex('staff_memberships_active_hospital_uq')
      .on(table.userId, table.hospitalId, table.role)
      .where(sql`${table.membershipStatus} = 'ACTIVE' AND ${table.branchId} IS NULL`),
    index('staff_memberships_hospital_id_idx').on(table.hospitalId),
    index('staff_memberships_user_id_idx').on(table.userId),
  ],
);

export type StaffMembershipRecord = typeof staffMemberships.$inferSelect;
export type NewStaffMembershipRecord = typeof staffMemberships.$inferInsert;
