import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { hospitalBranches } from './branches.js';
import { hospitalDepartments } from './departments.js';
import { currencyEnum, doctorProfessionalStatusEnum } from './enums.js';
import { hospitals } from './hospitals.js';
import { users } from './users.js';

export const doctorProfiles = pgTable(
  'doctor_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    registrationNumber: varchar('registration_number', { length: 100 }).notNull(),
    qualifications: jsonb('qualifications').$type<string[]>().notNull().default([]),
    specialties: jsonb('specialties').$type<string[]>().notNull().default([]),
    biography: text('biography'),
    experienceYears: integer('experience_years').notNull().default(0),
    profileImageUrl: text('profile_image_url'),
    professionalStatus: doctorProfessionalStatusEnum('professional_status')
      .notNull()
      .default('ACTIVE'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('doctor_profiles_user_id_uq').on(table.userId),
    uniqueIndex('doctor_profiles_registration_number_uq').on(table.registrationNumber),
    index('doctor_profiles_status_idx').on(table.professionalStatus),
    check('doctor_profiles_experience_nonneg_chk', sql`${table.experienceYears} >= 0`),
  ],
);

/**
 * Links doctors to specific hospital branches & departments.
 * Stores `consultation_fee_paise` (hospital charge collected at visit),
 * strictly separate from MediSlot's `token_booking_fee_paise`.
 */
export const doctorBranchAssignments = pgTable(
  'doctor_branch_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id').notNull(),
    hospitalDepartmentId: uuid('hospital_department_id').notNull(),
    doctorId: uuid('doctor_id')
      .notNull()
      .references(() => doctorProfiles.id, { onDelete: 'restrict' }),
    consultationFeePaise: integer('consultation_fee_paise').notNull(),
    consultationFeeCurrency: currencyEnum('consultation_fee_currency').notNull().default('INR'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'doctor_branch_assignments_branch_hospital_fk',
      columns: [table.branchId, table.hospitalId],
      foreignColumns: [hospitalBranches.id, hospitalBranches.hospitalId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'doctor_branch_assignments_dept_hospital_fk',
      columns: [table.hospitalDepartmentId, table.hospitalId],
      foreignColumns: [hospitalDepartments.id, hospitalDepartments.hospitalId],
    }).onDelete('restrict'),
    uniqueIndex('doctor_branch_assignments_active_uq')
      .on(table.doctorId, table.branchId, table.hospitalDepartmentId)
      .where(sql`${table.isActive} = true`),
    index('doctor_branch_assignments_hospital_id_idx').on(table.hospitalId),
    index('doctor_branch_assignments_doctor_id_idx').on(table.doctorId),
    check('doctor_branch_consultation_fee_nonneg_chk', sql`${table.consultationFeePaise} >= 0`),
  ],
);

export type DoctorProfileRecord = typeof doctorProfiles.$inferSelect;
export type NewDoctorProfileRecord = typeof doctorProfiles.$inferInsert;
export type DoctorBranchAssignmentRecord = typeof doctorBranchAssignments.$inferSelect;
export type NewDoctorBranchAssignmentRecord = typeof doctorBranchAssignments.$inferInsert;
