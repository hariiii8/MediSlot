import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { accountStatusEnum } from './enums.js';

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    firebaseUid: varchar('firebase_uid', { length: 128 }),
    email: varchar('email', { length: 320 }),
    emailVerified: boolean('email_verified').notNull().default(false),
    phoneNumber: varchar('phone_number', { length: 20 }),
    displayName: varchar('display_name', { length: 160 }).notNull(),
    avatarUrl: text('avatar_url'),
    isPlatformSuperAdmin: boolean('is_platform_super_admin').notNull().default(false),
    accountStatus: accountStatusEnum('account_status').notNull().default('ACTIVE'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('users_firebase_uid_uq')
      .on(table.firebaseUid)
      .where(sql`${table.firebaseUid} IS NOT NULL`),
    uniqueIndex('users_email_uq')
      .on(table.email)
      .where(sql`${table.email} IS NOT NULL`),
    uniqueIndex('users_phone_number_uq')
      .on(table.phoneNumber)
      .where(sql`${table.phoneNumber} IS NOT NULL`),
    index('users_account_status_idx').on(table.accountStatus),
    check('users_display_name_nonempty_chk', sql`char_length(trim(${table.displayName})) > 0`),
    check(
      'users_email_normalized_chk',
      sql`${table.email} IS NULL OR ${table.email} = lower(trim(${table.email}))`,
    ),
  ],
);

export type UserRecord = typeof users.$inferSelect;
export type NewUserRecord = typeof users.$inferInsert;
