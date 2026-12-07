import { relations } from 'drizzle-orm';
import {
  auditLogs,
  branchDepartments,
  departmentCatalog,
  doctorBranchAssignments,
  doctorProfiles,
  hospitalBranches,
  hospitalDepartments,
  hospitals,
  patientProfiles,
  staffMemberships,
  tokenFeePolicies,
  userActiveContexts,
  users,
} from './schema/index.js';

export const usersRelations = relations(users, ({ one, many }) => ({
  patientProfiles: many(patientProfiles),
  doctorProfile: one(doctorProfiles, {
    fields: [users.id],
    references: [doctorProfiles.userId],
  }),
  activeContext: one(userActiveContexts, {
    fields: [users.id],
    references: [userActiveContexts.userId],
  }),
  staffMemberships: many(staffMemberships, { relationName: 'staff_user' }),
  grantedStaffMemberships: many(staffMemberships, { relationName: 'staff_granter' }),
  verifiedHospitals: many(hospitals),
  createdTokenFeePolicies: many(tokenFeePolicies),
  auditEvents: many(auditLogs),
}));

export const patientProfilesRelations = relations(patientProfiles, ({ one }) => ({
  user: one(users, {
    fields: [patientProfiles.userId],
    references: [users.id],
  }),
}));

export const hospitalsRelations = relations(hospitals, ({ one, many }) => ({
  verifiedBy: one(users, {
    fields: [hospitals.verifiedByUserId],
    references: [users.id],
  }),
  branches: many(hospitalBranches),
  departments: many(hospitalDepartments),
  branchDepartments: many(branchDepartments),
  doctorAssignments: many(doctorBranchAssignments),
  staffMemberships: many(staffMemberships),
  tokenFeePolicies: many(tokenFeePolicies),
  auditLogs: many(auditLogs),
}));

export const hospitalBranchesRelations = relations(hospitalBranches, ({ one, many }) => ({
  hospital: one(hospitals, {
    fields: [hospitalBranches.hospitalId],
    references: [hospitals.id],
  }),
  branchDepartments: many(branchDepartments),
  doctorAssignments: many(doctorBranchAssignments),
  staffMemberships: many(staffMemberships),
  tokenFeePolicies: many(tokenFeePolicies),
}));

export const departmentCatalogRelations = relations(departmentCatalog, ({ many }) => ({
  hospitalDepartments: many(hospitalDepartments),
}));

export const hospitalDepartmentsRelations = relations(hospitalDepartments, ({ one, many }) => ({
  hospital: one(hospitals, {
    fields: [hospitalDepartments.hospitalId],
    references: [hospitals.id],
  }),
  catalogDepartment: one(departmentCatalog, {
    fields: [hospitalDepartments.catalogDepartmentId],
    references: [departmentCatalog.id],
  }),
  branchAvailability: many(branchDepartments),
  doctorAssignments: many(doctorBranchAssignments),
  tokenFeePolicies: many(tokenFeePolicies),
}));

export const branchDepartmentsRelations = relations(branchDepartments, ({ one }) => ({
  hospital: one(hospitals, {
    fields: [branchDepartments.hospitalId],
    references: [hospitals.id],
  }),
  branch: one(hospitalBranches, {
    fields: [branchDepartments.branchId],
    references: [hospitalBranches.id],
  }),
  hospitalDepartment: one(hospitalDepartments, {
    fields: [branchDepartments.hospitalDepartmentId],
    references: [hospitalDepartments.id],
  }),
}));

export const doctorProfilesRelations = relations(doctorProfiles, ({ one, many }) => ({
  user: one(users, {
    fields: [doctorProfiles.userId],
    references: [users.id],
  }),
  branchAssignments: many(doctorBranchAssignments),
  tokenFeePolicies: many(tokenFeePolicies),
}));

export const doctorBranchAssignmentsRelations = relations(doctorBranchAssignments, ({ one }) => ({
  hospital: one(hospitals, {
    fields: [doctorBranchAssignments.hospitalId],
    references: [hospitals.id],
  }),
  branch: one(hospitalBranches, {
    fields: [doctorBranchAssignments.branchId],
    references: [hospitalBranches.id],
  }),
  hospitalDepartment: one(hospitalDepartments, {
    fields: [doctorBranchAssignments.hospitalDepartmentId],
    references: [hospitalDepartments.id],
  }),
  doctor: one(doctorProfiles, {
    fields: [doctorBranchAssignments.doctorId],
    references: [doctorProfiles.id],
  }),
}));

export const staffMembershipsRelations = relations(staffMemberships, ({ one }) => ({
  user: one(users, {
    fields: [staffMemberships.userId],
    references: [users.id],
    relationName: 'staff_user',
  }),
  grantedBy: one(users, {
    fields: [staffMemberships.grantedByUserId],
    references: [users.id],
    relationName: 'staff_granter',
  }),
  hospital: one(hospitals, {
    fields: [staffMemberships.hospitalId],
    references: [hospitals.id],
  }),
  branch: one(hospitalBranches, {
    fields: [staffMemberships.branchId],
    references: [hospitalBranches.id],
  }),
}));

export const tokenFeePoliciesRelations = relations(tokenFeePolicies, ({ one }) => ({
  hospital: one(hospitals, {
    fields: [tokenFeePolicies.hospitalId],
    references: [hospitals.id],
  }),
  branch: one(hospitalBranches, {
    fields: [tokenFeePolicies.branchId],
    references: [hospitalBranches.id],
  }),
  hospitalDepartment: one(hospitalDepartments, {
    fields: [tokenFeePolicies.hospitalDepartmentId],
    references: [hospitalDepartments.id],
  }),
  doctor: one(doctorProfiles, {
    fields: [tokenFeePolicies.doctorId],
    references: [doctorProfiles.id],
  }),
  createdBy: one(users, {
    fields: [tokenFeePolicies.createdByUserId],
    references: [users.id],
  }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  actorUser: one(users, {
    fields: [auditLogs.actorUserId],
    references: [users.id],
  }),
  hospital: one(hospitals, {
    fields: [auditLogs.hospitalId],
    references: [hospitals.id],
  }),
}));

export const userActiveContextsRelations = relations(userActiveContexts, ({ one }) => ({
  user: one(users, {
    fields: [userActiveContexts.userId],
    references: [users.id],
  }),
  hospital: one(hospitals, {
    fields: [userActiveContexts.hospitalId],
    references: [hospitals.id],
  }),
  branch: one(hospitalBranches, {
    fields: [userActiveContexts.branchId],
    references: [hospitalBranches.id],
  }),
}));
