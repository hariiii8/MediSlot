import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  jsonb,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { genderEnum } from './enums.js';
import { users } from './users.js';

export interface PatientAddress {
  readonly line1?: string;
  readonly line2?: string;
  readonly city?: string;
  readonly state?: string;
  readonly postalCode?: string;
}

export interface EmergencyContact {
  readonly name: string;
  readonly phoneNumber: string;
  readonly relationship?: string;
}

export const patientProfiles = pgTable(
  'patient_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    fullName: varchar('full_name', { length: 160 }).notNull(),
    relationshipToUser: varchar('relationship_to_user', { length: 40 }).notNull().default('SELF'),
    isPrimaryProfile: boolean('is_primary_profile').notNull().default(true),
    dateOfBirth: date('date_of_birth'),
    gender: genderEnum('gender'),
    address: jsonb('address').$type<PatientAddress>(),
    emergencyContact: jsonb('emergency_contact').$type<EmergencyContact>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('patient_profiles_user_id_idx').on(table.userId),
    uniqueIndex('patient_profiles_primary_user_uq')
      .on(table.userId)
      .where(sql`${table.isPrimaryProfile} = true`),
    check('patient_profiles_full_name_nonempty_chk', sql`char_length(trim(${table.fullName})) > 0`),
  ],
);

export type PatientProfileRecord = typeof patientProfiles.$inferSelect;
export type NewPatientProfileRecord = typeof patientProfiles.$inferInsert;
