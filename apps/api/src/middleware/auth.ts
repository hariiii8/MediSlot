import {
  assertTenantOwnership,
  TenantIsolationError,
  type HospitalStaffRole,
  type TenantContext,
} from '@medislot/database';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import {
  toAuthMeResponse,
  type AuthRepository,
  type LoadedAuthProfile,
} from '../auth/auth-repository.js';
import type { FirebaseTokenVerifier } from '../auth/token-verifier.js';
import { AppError } from './error-handler.js';

export interface AuthenticatedRequestContext extends ReturnType<typeof toAuthMeResponse> {
  readonly firebaseUid: string;
  readonly signInProvider: string;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthenticatedRequestContext;
  tenantContext?: TenantContext;
}

export interface AuthMiddlewareDeps {
  readonly tokenVerifier: FirebaseTokenVerifier;
  readonly authRepository: AuthRepository | null;
}

function extractBearerToken(authorizationHeader: string | undefined): string {
  if (!authorizationHeader) {
    throw new AppError(401, 'UNAUTHORIZED', 'Missing Authorization header');
  }
  const match = /^Bearer\s+(\S+)$/i.exec(authorizationHeader.trim());
  if (!match || !match[1]) {
    throw new AppError(
      401,
      'UNAUTHORIZED',
      'Authorization header must follow "Bearer <token>" format',
    );
  }
  return match[1];
}

function toAuthenticatedContext(
  profile: LoadedAuthProfile,
  firebaseUid: string,
  signInProvider: string,
): AuthenticatedRequestContext {
  return {
    ...toAuthMeResponse(profile),
    firebaseUid,
    signInProvider,
  };
}

/**
 * Verifies the Firebase ID token, synchronizes or loads the MediSlot user,
 * enforces ACTIVE account status, and attaches trusted DB-backed context to `req.auth`.
 */
export function requireAuthentication(deps: AuthMiddlewareDeps): RequestHandler {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const idToken = extractBearerToken(req.header('authorization'));
      const verifiedIdentity = await deps.tokenVerifier.verifyIdToken(idToken);

      if (!deps.authRepository) {
        throw new AppError(
          503,
          'SERVICE_UNAVAILABLE',
          'Database repository is not configured for authentication',
        );
      }

      const syncedUser = await deps.authRepository.syncFirebaseUser(verifiedIdentity);

      if (syncedUser.accountStatus !== 'ACTIVE') {
        throw new AppError(
          403,
          'ACCOUNT_DISABLED',
          `MediSlot account is ${syncedUser.accountStatus.toLowerCase()} and cannot access the platform`,
        );
      }

      const profile = await deps.authRepository.getUserAuthProfile(syncedUser.id);
      if (!profile) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authenticated MediSlot user profile not found');
      }

      const authContext = toAuthenticatedContext(
        profile,
        verifiedIdentity.uid,
        verifiedIdentity.signInProvider,
      );

      req.auth = authContext;
      res.locals.auth = authContext;
      next();
    } catch (err) {
      next(err);
    }
  };
}

function requireAuthContext(req: AuthenticatedRequest): AuthenticatedRequestContext {
  if (!req.auth) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
  }
  return req.auth;
}

/**
 * Restricts access strictly to explicitly provisioned Platform Super Admins.
 */
export const requirePlatformSuperAdmin: RequestHandler = (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void => {
  try {
    const auth = requireAuthContext(req);
    if (!auth.isPlatformSuperAdmin) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Platform Super Admin privileges are required for this operation',
      );
    }
    next();
  } catch (err) {
    next(err);
  }
};

export type TargetIdResolver = (req: AuthenticatedRequest) => string | undefined;

function resolveTargetHospitalId(
  auth: AuthenticatedRequestContext,
  req: AuthenticatedRequest,
  resolver?: TargetIdResolver,
): string {
  const fromResolver = resolver?.(req);
  const fromSelected = auth.selectedContext?.hospitalId;
  const targetHospitalId = fromResolver ?? fromSelected;

  if (!targetHospitalId) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'No authorized hospital context is selected or specified for this request',
    );
  }

  return targetHospitalId;
}

/**
 * Verifies the authenticated user holds an active `staff_memberships` record
 * for the target hospital, and attaches a verified `TenantContext`.
 */
export function requireHospitalMembership(resolveHospitalId?: TargetIdResolver): RequestHandler {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    try {
      const auth = requireAuthContext(req);
      const targetHospitalId = resolveTargetHospitalId(auth, req, resolveHospitalId);

      const membership = auth.staffMemberships.find(
        (m) => m.hospitalId === targetHospitalId && m.membershipStatus === 'ACTIVE',
      );

      if (!membership) {
        const hasOtherHospitalMembership = auth.staffMemberships.some(
          (m) => m.membershipStatus === 'ACTIVE',
        );
        if (hasOtherHospitalMembership) {
          throw new AppError(
            403,
            'TENANT_ISOLATION_VIOLATION',
            'Access denied: user does not belong to the target hospital tenant',
          );
        }
        throw new AppError(
          403,
          'FORBIDDEN',
          'Active hospital staff membership is required for this hospital',
        );
      }

      const tenantContext: TenantContext = {
        actorUserId: auth.userId,
        hospitalId: membership.hospitalId,
        role: membership.role,
        branchId: membership.branchId,
      };

      try {
        assertTenantOwnership(tenantContext, targetHospitalId);
      } catch (err) {
        if (err instanceof TenantIsolationError) {
          throw new AppError(403, 'TENANT_ISOLATION_VIOLATION', err.message);
        }
        throw err;
      }

      req.tenantContext = tenantContext;
      res.locals.tenantContext = tenantContext;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Enforces both active hospital membership and one of the permitted hospital staff roles.
 */
export function requireHospitalRole(
  allowedRoles: ReadonlyArray<HospitalStaffRole>,
  resolveHospitalId?: TargetIdResolver,
): RequestHandler {
  const membershipMiddleware = requireHospitalMembership(resolveHospitalId);

  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    membershipMiddleware(req, res, (err?: unknown) => {
      if (err) {
        next(err);
        return;
      }

      const tenantContext = req.tenantContext;
      if (!tenantContext || !allowedRoles.includes(tenantContext.role)) {
        next(
          new AppError(
            403,
            'FORBIDDEN',
            `Operation requires one of the following hospital roles: ${allowedRoles.join(', ')}`,
          ),
        );
        return;
      }

      next();
    });
  };
}

/**
 * Verifies the user holds an active `doctor_profiles` record and (when hospital-scoped)
 * an active `doctor_branch_assignments` entry for the target hospital.
 */
export function requireDoctorAccess(resolveHospitalId?: TargetIdResolver): RequestHandler {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    try {
      const auth = requireAuthContext(req);
      const doctor = auth.doctorProfile;

      if (!doctor || doctor.professionalStatus !== 'ACTIVE') {
        throw new AppError(403, 'FORBIDDEN', 'Active doctor profile is required');
      }

      const explicitHospitalId = resolveHospitalId?.(req) ?? auth.selectedContext?.hospitalId;
      if (explicitHospitalId) {
        const hasAssignment = doctor.assignments.some(
          (assignment) => assignment.isActive && assignment.hospitalId === explicitHospitalId,
        );
        if (!hasAssignment) {
          throw new AppError(
            403,
            'TENANT_ISOLATION_VIOLATION',
            'Doctor does not have an active assignment at the target hospital',
          );
        }
      } else if (doctor.assignments.length === 0) {
        throw new AppError(403, 'FORBIDDEN', 'Doctor has no active hospital branch assignments');
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Verifies the user holds a primary patient profile and, if a target user ID is supplied,
 * ensures patients can access only their own records.
 */
export function requirePatientAccess(resolveTargetUserId?: TargetIdResolver): RequestHandler {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    try {
      const auth = requireAuthContext(req);

      if (!auth.patientProfileId) {
        throw new AppError(403, 'FORBIDDEN', 'Patient profile is required for this resource');
      }

      const targetUserId = resolveTargetUserId?.(req);
      if (targetUserId && targetUserId !== auth.userId) {
        throw new AppError(403, 'FORBIDDEN', 'Patients may only access their own records');
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
