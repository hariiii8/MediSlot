import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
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
import { hospitalBranches } from './branches.js';
import { departmentStatusEnum } from './enums.js';
import { hospitals } from './hospitals.js';

/**
 * Reusable canonical department definitions (platform-wide templates).
 * Hospitals instantiate their own isolated `hospital_departments` records.
 */
export const departmentCatalog = pgTable(
  'department_catalog',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 60 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    description: text('description'),
    defaultSpecialties: jsonb('default_specialties').$type<string[]>().notNull().default([]),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('department_catalog_code_uq').on(table.code),
    check('department_catalog_name_nonempty_chk', sql`char_length(trim(${table.name})) > 0`),
  ],
);

/**
 * Hospital-owned department configurations. Isolated strictly per `hospital_id`.
 */
export const hospitalDepartments = pgTable(
  'hospital_departments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    catalogDepartmentId: uuid('catalog_department_id').references(() => departmentCatalog.id, {
      onDelete: 'set null',
    }),
    code: varchar('code', { length: 60 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    description: text('description'),
    specialties: jsonb('specialties').$type<string[]>().notNull().default([]),
    status: departmentStatusEnum('status').notNull().default('ACTIVE'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('hospital_departments_hospital_code_uq').on(table.hospitalId, table.code),
    // Composite unique constraint enabling strict tenant-matching composite FKs on child tables
    unique('hospital_departments_id_hospital_uq').on(table.id, table.hospitalId),
    index('hospital_departments_hospital_id_idx').on(table.hospitalId),
    index('hospital_departments_status_idx').on(table.status),
    check('hospital_departments_name_nonempty_chk', sql`char_length(trim(${table.name})) > 0`),
  ],
);

/**
 * Branch availability for a hospital department.
 * Composite FKs guarantee both branch and department belong to the exact same hospitalId.
 */
export const branchDepartments = pgTable(
  'branch_departments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id').notNull(),
    hospitalDepartmentId: uuid('hospital_department_id').notNull(),
    isAvailable: boolean('is_available').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'branch_departments_branch_hospital_fk',
      columns: [table.branchId, table.hospitalId],
      foreignColumns: [hospitalBranches.id, hospitalBranches.hospitalId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'branch_departments_dept_hospital_fk',
      columns: [table.hospitalDepartmentId, table.hospitalId],
      foreignColumns: [hospitalDepartments.id, hospitalDepartments.hospitalId],
    }).onDelete('restrict'),
    uniqueIndex('branch_departments_branch_dept_uq').on(table.branchId, table.hospitalDepartmentId),
    index('branch_departments_hospital_id_idx').on(table.hospitalId),
  ],
);

export type DepartmentCatalogRecord = typeof departmentCatalog.$inferSelect;
export type NewDepartmentCatalogRecord = typeof departmentCatalog.$inferInsert;
export type HospitalDepartmentRecord = typeof hospitalDepartments.$inferSelect;
export type NewHospitalDepartmentRecord = typeof hospitalDepartments.$inferInsert;
export type BranchDepartmentRecord = typeof branchDepartments.$inferSelect;
export type NewBranchDepartmentRecord = typeof branchDepartments.$inferInsert;
