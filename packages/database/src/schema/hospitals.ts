import { sql } from 'drizzle-orm';
import {
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  hospitalApplicationStatusEnum,
  hospitalOperationalStatusEnum,
  hospitalTypeEnum,
  hospitalVerificationStatusEnum,
} from './enums.js';
import { users } from './users.js';

export interface AuthorizedRepresentativeInfo {
  readonly name: string;
  readonly designation: string;
  readonly email: string;
  readonly phoneNumber: string;
}

export interface SupportingDocumentRecord {
  readonly documentType: string;
  readonly fileName: string;
  readonly documentUrl: string;
  readonly referenceNumber?: string;
  readonly uploadedAt: string;
}

export const hospitals = pgTable(
  'hospitals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 200 }).notNull(),
    slug: varchar('slug', { length: 120 }).notNull(),
    registrationNumber: varchar('registration_number', { length: 100 }).notNull(),
    hospitalType: hospitalTypeEnum('hospital_type').notNull().default('MULTI_SPECIALTY'),
    description: text('description'),
    contactEmail: varchar('contact_email', { length: 320 }).notNull(),
    contactPhone: varchar('contact_phone', { length: 20 }).notNull(),
    websiteUrl: text('website_url'),
    address: text('address').notNull(),
    city: varchar('city', { length: 100 }).notNull(),
    state: varchar('state', { length: 100 }).notNull(),
    postalCode: varchar('postal_code', { length: 20 }).notNull(),
    country: varchar('country', { length: 100 }).notNull().default('India'),
    applicantUserId: uuid('applicant_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    authorizedRepresentative: jsonb('authorized_representative')
      .$type<AuthorizedRepresentativeInfo>()
      .notNull()
      .default({ name: '', designation: '', email: '', phoneNumber: '' }),
    supportingDocuments: jsonb('supporting_documents')
      .$type<SupportingDocumentRecord[]>()
      .notNull()
      .default([]),
    additionalNotes: text('additional_notes'),
    applicationStatus: hospitalApplicationStatusEnum('application_status')
      .notNull()
      .default('SUBMITTED'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    verificationStatus: hospitalVerificationStatusEnum('verification_status')
      .notNull()
      .default('PENDING'),
    verificationReason: text('verification_reason'),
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
    uniqueIndex('hospitals_registration_number_norm_uq').on(
      sql`upper(trim(${table.registrationNumber}))`,
    ),
    index('hospitals_verification_status_idx').on(table.verificationStatus),
    index('hospitals_application_status_idx').on(table.applicationStatus),
    index('hospitals_operational_status_idx').on(table.operationalStatus),
    index('hospitals_applicant_user_id_idx').on(table.applicantUserId),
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
