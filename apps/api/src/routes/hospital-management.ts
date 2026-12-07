import type { MediSlotDatabase } from '@medislot/database';
import {
  assignDoctorBranchSchema,
  createBranchHolidaySchema,
  createBranchSchema,
  createDoctorScheduleSchema,
  createDoctorSchema,
  createHospitalDepartmentSchema,
  createScheduleExceptionSchema,
  createStaffInvitationSchema,
  updateBranchSchema,
  updateDoctorAssignmentSchema,
  updateDoctorProfileSchema,
  updateDoctorScheduleSchema,
  updateHospitalDepartmentSchema,
  updateHospitalSettingsSchema,
  updateStaffMembershipSchema,
} from '@medislot/shared';
import { Router } from 'express';
import { z } from 'zod';
import {
  requireAuthentication,
  requireHospitalRole,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { AppError, buildApiMeta } from '../middleware/error-handler.js';
import {
  assignDoctorToBranch,
  createAssignmentException,
  createAssignmentSchedule,
  createBranch,
  createBranchHoliday,
  createDoctorForHospital,
  createHospitalDepartment,
  createHospitalStaffInvitation,
  deleteBranchHoliday,
  getBranchDetails,
  getHospitalOverview,
  listAssignmentExceptions,
  listAssignmentSchedules,
  listBranchDepartments,
  listBranches,
  listBranchHolidays,
  listDepartmentCatalogForHospital,
  listHospitalAuditLogs,
  listHospitalDepartments,
  listHospitalDoctors,
  listHospitalFeeConfiguration,
  listHospitalInvitations,
  listHospitalStaff,
  revokeHospitalStaffInvitation,
  revokeHospitalStaffMembership,
  setBranchDepartmentAvailability,
  updateBranch,
  updateDoctorBranchAssignment,
  updateDoctorProfile,
  updateDoctorSchedule,
  updateHospitalDepartment,
  updateHospitalSettings,
  updateHospitalStaffMembership,
} from '../services/hospital-management.service.js';
import type { RouterAuthDeps } from './onboarding.js';

function requireDb(db: MediSlotDatabase | null): MediSlotDatabase {
  if (!db) {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Database is not configured');
  }
  return db;
}

const hospitalParam = (req: AuthenticatedRequest): string | undefined =>
  typeof req.params.hospitalId === 'string' ? req.params.hospitalId : undefined;

export function createHospitalManagementRouter(deps: RouterAuthDeps) {
  const router = Router();
  const authenticate = requireAuthentication({
    tokenVerifier: deps.tokenVerifier,
    authRepository: deps.authRepository,
  });

  const requireAdminOrManager = requireHospitalRole(
    ['HOSPITAL_ADMIN', 'HOSPITAL_MANAGER'],
    hospitalParam,
  );
  const requireAdminOnly = requireHospitalRole(['HOSPITAL_ADMIN'], hospitalParam);

  router.use(authenticate);

  // Overview & Settings
  router.get(
    '/:hospitalId/overview',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await getHospitalOverview(db, req.tenantContext!);
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:hospitalId/settings',
    requireAdminOnly,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = updateHospitalSettingsSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await updateHospitalSettings(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          parsed,
          requestId,
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  // Branches & Holidays
  router.get(
    '/:hospitalId/branches',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await listBranches(db, req.tenantContext!);
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:hospitalId/branches/:branchId',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await getBranchDetails(db, req.tenantContext!, String(req.params.branchId));
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:hospitalId/branches',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = createBranchSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await createBranch(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          parsed,
          requestId,
        );
        res.status(201).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:hospitalId/branches/:branchId',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = updateBranchSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await updateBranch(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          String(req.params.branchId),
          parsed,
          requestId,
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:hospitalId/branches/:branchId/holidays',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await listBranchHolidays(
          db,
          req.tenantContext!.hospitalId,
          String(req.params.branchId),
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:hospitalId/branches/:branchId/holidays',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = createBranchHolidaySchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await createBranchHoliday(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          String(req.params.branchId),
          parsed,
          requestId,
        );
        res.status(201).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/:hospitalId/branches/:branchId/holidays/:holidayId',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await deleteBranchHoliday(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          String(req.params.branchId),
          String(req.params.holidayId),
          requestId,
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  // Departments & Branch Availability
  router.get('/:hospitalId/department-catalog', requireAdminOrManager, async (_req, res, next) => {
    try {
      const db = requireDb(deps.db);
      const requestId = String(res.locals.requestId ?? 'unknown');
      const data = await listDepartmentCatalogForHospital(db);
      res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/:hospitalId/departments',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const querySchema = z.object({
          search: z.string().trim().max(120).optional(),
          status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).optional(),
        });
        const q = querySchema.parse(req.query);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await listHospitalDepartments(
          db,
          req.tenantContext!.hospitalId,
          q.search,
          q.status,
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:hospitalId/departments',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = createHospitalDepartmentSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await createHospitalDepartment(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          parsed,
          requestId,
        );
        res.status(201).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:hospitalId/departments/:departmentId',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = updateHospitalDepartmentSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await updateHospitalDepartment(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          String(req.params.departmentId),
          parsed,
          requestId,
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:hospitalId/branches/:branchId/departments',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await listBranchDepartments(
          db,
          req.tenantContext!.hospitalId,
          String(req.params.branchId),
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.put(
    '/:hospitalId/branches/:branchId/departments/:departmentId',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const { isAvailable } = z.object({ isAvailable: z.boolean() }).parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await setBranchDepartmentAvailability(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          String(req.params.branchId),
          String(req.params.departmentId),
          isAvailable,
          requestId,
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  // Doctors & Assignments
  router.get(
    '/:hospitalId/doctors',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await listHospitalDoctors(db, req.tenantContext!.hospitalId);
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:hospitalId/doctors',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = createDoctorSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await createDoctorForHospital(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          parsed,
          requestId,
        );
        res.status(201).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:hospitalId/doctors/:doctorId',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = updateDoctorProfileSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await updateDoctorProfile(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          String(req.params.doctorId),
          parsed,
          requestId,
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:hospitalId/doctors/:doctorId/assignments',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = assignDoctorBranchSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await assignDoctorToBranch(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          String(req.params.doctorId),
          parsed,
          requestId,
        );
        res.status(201).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:hospitalId/doctors/assignments/:assignmentId',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = updateDoctorAssignmentSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await updateDoctorBranchAssignment(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          String(req.params.assignmentId),
          parsed,
          requestId,
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  // Doctor Schedules & Exceptions
  router.get(
    '/:hospitalId/doctors/assignments/:assignmentId/schedules',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await listAssignmentSchedules(
          db,
          req.tenantContext!.hospitalId,
          String(req.params.assignmentId),
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:hospitalId/doctors/assignments/:assignmentId/schedules',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = createDoctorScheduleSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await createAssignmentSchedule(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          String(req.params.assignmentId),
          parsed,
          requestId,
        );
        res.status(201).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:hospitalId/schedules/:scheduleId',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = updateDoctorScheduleSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await updateDoctorSchedule(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          String(req.params.scheduleId),
          parsed,
          requestId,
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:hospitalId/doctors/assignments/:assignmentId/exceptions',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await listAssignmentExceptions(
          db,
          req.tenantContext!.hospitalId,
          String(req.params.assignmentId),
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:hospitalId/doctors/assignments/:assignmentId/exceptions',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = createScheduleExceptionSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await createAssignmentException(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          String(req.params.assignmentId),
          parsed,
          requestId,
        );
        res.status(201).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  // Staff & Invitations (mutations strictly HOSPITAL_ADMIN only)
  router.get(
    '/:hospitalId/staff',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await listHospitalStaff(db, req.tenantContext!.hospitalId);
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:hospitalId/staff/invitations',
    requireAdminOnly,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await listHospitalInvitations(db, req.tenantContext!.hospitalId);
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:hospitalId/staff/invitations',
    requireAdminOnly,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = createStaffInvitationSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await createHospitalStaffInvitation(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          parsed,
          requestId,
        );
        res.status(201).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:hospitalId/staff/invitations/:invitationId/revoke',
    requireAdminOnly,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await revokeHospitalStaffInvitation(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          String(req.params.invitationId),
          requestId,
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:hospitalId/staff/:membershipId',
    requireAdminOnly,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const parsed = updateStaffMembershipSchema.parse(req.body);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await updateHospitalStaffMembership(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          String(req.params.membershipId),
          parsed,
          requestId,
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/:hospitalId/staff/:membershipId',
    requireAdminOnly,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await revokeHospitalStaffMembership(
          db,
          req.auth!.userId,
          req.tenantContext!.hospitalId,
          String(req.params.membershipId),
          requestId,
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  // Fees Configuration View & Audit Logs
  router.get(
    '/:hospitalId/fees',
    requireAdminOrManager,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await listHospitalFeeConfiguration(db, req.tenantContext!.hospitalId);
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:hospitalId/audit-logs',
    requireAdminOnly,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const db = requireDb(deps.db);
        const limit = Number(req.query.limit ?? 100);
        const requestId = String(res.locals.requestId ?? 'unknown');
        const data = await listHospitalAuditLogs(
          db,
          req.tenantContext!,
          Number.isFinite(limit) ? limit : 100,
        );
        res.status(200).json({ success: true, data, meta: buildApiMeta(requestId) });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
