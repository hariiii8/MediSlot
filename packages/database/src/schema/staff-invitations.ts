import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { hospitalBranches } from './branches.js';
import { invitationStatusEnum, staffRoleEnum } from './enums.js';
import { hospitals } from './hospitals.js';
import { users } from './users.js';

/**
 * Stores SHA-256 hashed one-time invitation tokens for Hospital Admin provisioning
 * and hospital staff invitations. Plaintext tokens are never persisted or logged.
 */
export const staffInvitations = pgTable(
  'staff_invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id'),
    role: staffRoleEnum('role').notNull(),
    invitedEmail: varchar('invited_email', { length: 320 }),
    invitedPhoneNumber: varchar('invited_phone_number', { length: 20 }),
    tokenHash: varchar('token_hash', { length: 128 }).notNull(),
    status: invitationStatusEnum('status').notNull().default('PENDING'),
    invitedByUserId: uuid('invited_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    acceptedByUserId: uuid('accepted_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'staff_invitations_branch_hospital_fk',
      columns: [table.branchId, table.hospitalId],
      foreignColumns: [hospitalBranches.id, hospitalBranches.hospitalId],
    }).onDelete('restrict'),
    uniqueIndex('staff_invitations_token_hash_uq').on(table.tokenHash),
    index('staff_invitations_hospital_status_idx').on(table.hospitalId, table.status),
    check(
      'staff_invitations_contact_present_chk',
      sql`${table.invitedEmail} IS NOT NULL OR ${table.invitedPhoneNumber} IS NOT NULL`,
    ),
  ],
);

export type StaffInvitationRecord = typeof staffInvitations.$inferSelect;
export type NewStaffInvitationRecord = typeof staffInvitations.$inferInsert;
