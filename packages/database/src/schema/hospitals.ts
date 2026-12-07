import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { hospitalOperationalStatusEnum, hospitalVerificationStatusEnum } from './enums.js';
import { users } from './users.js';

export const hospitals = pgTable(
  'hospitals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 200 }).notNull(),
    slug: varchar('slug', { length: 120 }).notNull(),
    registrationNumber: varchar('registration_number', { length: 100 }).notNull(),
    description: text('description'),
    contactEmail: varchar('contact_email', { length: 320 }).notNull(),
    contactPhone: varchar('contact_phone', { length: 20 }).notNull(),
    address: text('address').notNull(),
    city: varchar('city', { length: 100 }).notNull(),
    state: varchar('state', { length: 100 }).notNull(),
    postalCode: varchar('postal_code', { length: 20 }).notNull(),
    verificationStatus: hospitalVerificationStatusEnum('verification_status')
      .notNull()
      .default('PENDING'),
    operationalStatus: hospitalOperationalStatusEnum('operational_status')
      .notNull()
      .default('INACTIVE'),
    verifiedByUserId: uuid('verified_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('hospitals_slug_uq').on(table.slug),
    uniqueIndex('hospitals_registration_number_uq').on(table.registrationNumber),
    index('hospitals_verification_status_idx').on(table.verificationStatus),
    index('hospitals_operational_status_idx').on(table.operationalStatus),
    index('hospitals_city_idx').on(table.city),
    check('hospitals_name_nonempty_chk', sql`char_length(trim(${table.name})) > 0`),
    check(
      'hospitals_slug_lowercase_chk',
      sql`${table.slug} = lower(trim(${table.slug})) AND char_length(${table.slug}) > 0`,
    ),
  ],
);

export type HospitalRecord = typeof hospitals.$inferSelect;
export type NewHospitalRecord = typeof hospitals.$inferInsert;
