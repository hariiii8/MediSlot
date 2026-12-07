import { relations } from 'drizzle-orm';
import {
  auditLogs,
  branchDepartments,
  branchHolidays,
  departmentCatalog,
  doctorBranchAssignments,
  doctorProfiles,
  doctorScheduleExceptions,
  doctorSchedules,
  hospitalBranches,
  hospitalDepartments,
  hospitals,
  hospitalVerificationEvents,
  patientProfiles,
  staffInvitations,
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
  verifiedHospitals: many(hospitals, { relationName: 'hospital_verifier' }),
  submittedHospitals: many(hospitals, { relationName: 'hospital_applicant' }),
  hospitalVerificationEvents: many(hospitalVerificationEvents),
  sentInvitations: many(staffInvitations, { relationName: 'invitation_sender' }),
  acceptedInvitations: many(staffInvitations, { relationName: 'invitation_acceptor' }),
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
  applicant: one(users, {
    fields: [hospitals.applicantUserId],
    references: [users.id],
    relationName: 'hospital_applicant',
  }),
  verifiedBy: one(users, {
    fields: [hospitals.verifiedByUserId],
    references: [users.id],
    relationName: 'hospital_verifier',
  }),
  verificationEvents: many(hospitalVerificationEvents),
  branches: many(hospitalBranches),
  branchHolidays: many(branchHolidays),
  departments: many(hospitalDepartments),
  branchDepartments: many(branchDepartments),
  doctorAssignments: many(doctorBranchAssignments),
  doctorSchedules: many(doctorSchedules),
  doctorScheduleExceptions: many(doctorScheduleExceptions),
  staffMemberships: many(staffMemberships),
  staffInvitations: many(staffInvitations),
  tokenFeePolicies: many(tokenFeePolicies),
  auditLogs: many(auditLogs),
}));

export const hospitalBranchesRelations = relations(hospitalBranches, ({ one, many }) => ({
  hospital: one(hospitals, {
    fields: [hospitalBranches.hospitalId],
    references: [hospitals.id],
  }),
  holidays: many(branchHolidays),
  branchDepartments: many(branchDepartments),
  doctorAssignments: many(doctorBranchAssignments),
  staffMemberships: many(staffMemberships),
  staffInvitations: many(staffInvitations),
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

export const doctorBranchAssignmentsRelations = relations(
  doctorBranchAssignments,
  ({ one, many }) => ({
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
    schedules: many(doctorSchedules),
    scheduleExceptions: many(doctorScheduleExceptions),
  }),
);

export const branchHolidaysRelations = relations(branchHolidays, ({ one }) => ({
  hospital: one(hospitals, {
    fields: [branchHolidays.hospitalId],
    references: [hospitals.id],
  }),
  branch: one(hospitalBranches, {
    fields: [branchHolidays.branchId],
    references: [hospitalBranches.id],
  }),
}));

export const doctorSchedulesRelations = relations(doctorSchedules, ({ one }) => ({
  hospital: one(hospitals, {
    fields: [doctorSchedules.hospitalId],
    references: [hospitals.id],
  }),
  assignment: one(doctorBranchAssignments, {
    fields: [doctorSchedules.doctorBranchAssignmentId],
    references: [doctorBranchAssignments.id],
  }),
}));

export const doctorScheduleExceptionsRelations = relations(doctorScheduleExceptions, ({ one }) => ({
  hospital: one(hospitals, {
    fields: [doctorScheduleExceptions.hospitalId],
    references: [hospitals.id],
  }),
  assignment: one(doctorBranchAssignments, {
    fields: [doctorScheduleExceptions.doctorBranchAssignmentId],
    references: [doctorBranchAssignments.id],
  }),
}));

export const hospitalVerificationEventsRelations = relations(
  hospitalVerificationEvents,
  ({ one }) => ({
    hospital: one(hospitals, {
      fields: [hospitalVerificationEvents.hospitalId],
      references: [hospitals.id],
    }),
    actor: one(users, {
      fields: [hospitalVerificationEvents.actorUserId],
      references: [users.id],
    }),
  }),
);

export const staffInvitationsRelations = relations(staffInvitations, ({ one }) => ({
  hospital: one(hospitals, {
    fields: [staffInvitations.hospitalId],
    references: [hospitals.id],
  }),
  branch: one(hospitalBranches, {
    fields: [staffInvitations.branchId],
    references: [hospitalBranches.id],
  }),
  invitedBy: one(users, {
    fields: [staffInvitations.invitedByUserId],
    references: [users.id],
    relationName: 'invitation_sender',
  }),
  acceptedBy: one(users, {
    fields: [staffInvitations.acceptedByUserId],
    references: [users.id],
    relationName: 'invitation_acceptor',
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
