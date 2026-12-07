import { and, desc, eq, type AnyColumn, type SQL } from 'drizzle-orm';
import type { MediSlotDatabase } from './client.js';
import {
  auditLogs,
  doctorBranchAssignments,
  hospitalBranches,
  hospitalDepartments,
  staffMemberships,
  tokenFeePolicies,
} from './schema/index.js';
import { sanitizeAuditMetadata, type HospitalStaffRole } from './validation.js';

export interface TenantContext {
  readonly actorUserId: string;
  readonly hospitalId: string;
  readonly role: HospitalStaffRole;
  readonly branchId?: string | null;
}

export class TenantIsolationError extends Error {
  public readonly code = 'TENANT_ISOLATION_VIOLATION' as const;
  public readonly expectedHospitalId: string;
  public readonly receivedHospitalId: string;

  constructor(expectedHospitalId: string, receivedHospitalId: string) {
    super(
      `Cross-tenant access denied: actor is scoped to hospital ${expectedHospitalId} but attempted access to ${receivedHospitalId}`,
    );
    this.name = 'TenantIsolationError';
    this.expectedHospitalId = expectedHospitalId;
    this.receivedHospitalId = receivedHospitalId;
  }
}

/**
 * Verifies that a resource's owning `hospitalId` matches the verified tenant context.
 */
export function assertTenantOwnership(
  context: Pick<TenantContext, 'hospitalId'>,
  resourceHospitalId: string,
): void {
  if (resourceHospitalId !== context.hospitalId) {
    throw new TenantIsolationError(context.hospitalId, resourceHospitalId);
  }
}

/**
 * Builds a mandatory `hospital_id = context.hospitalId` filter for tenant-owned tables.
 */
export function withHospitalScope(
  hospitalIdColumn: AnyColumn,
  hospitalId: string,
  extraCondition?: SQL,
): SQL {
  const scopeFilter = eq(hospitalIdColumn, hospitalId);
  return extraCondition ? (and(scopeFilter, extraCondition) ?? scopeFilter) : scopeFilter;
}

export interface AppendAuditLogInput {
  readonly actorUserId?: string | null;
  readonly hospitalId?: string | null;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly metadata?: Record<string, unknown>;
  readonly requestId: string;
}

/**
 * Append-only audit log writer. Historical audit rows are never updated or deleted.
 */
export async function appendAuditLog(db: MediSlotDatabase, input: AppendAuditLogInput) {
  const [created] = await db
    .insert(auditLogs)
    .values({
      actorUserId: input.actorUserId ?? null,
      hospitalId: input.hospitalId ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      metadata: sanitizeAuditMetadata(input.metadata ?? {}),
      requestId: input.requestId,
    })
    .returning();

  return created;
}

/**
 * Creates a tenant-isolated query helper bound to a verified `TenantContext`.
 * Every query unconditionally filters by `context.hospitalId`, preventing cross-hospital leakage.
 */
export function createHospitalScopedQueries(db: MediSlotDatabase, context: TenantContext) {
  return {
    async listBranches(activeOnly = true) {
      return db
        .select()
        .from(hospitalBranches)
        .where(
          withHospitalScope(
            hospitalBranches.hospitalId,
            context.hospitalId,
            activeOnly ? eq(hospitalBranches.isActive, true) : undefined,
          ),
        );
    },

    async findBranchById(branchId: string) {
      const [branch] = await db
        .select()
        .from(hospitalBranches)
        .where(
          withHospitalScope(
            hospitalBranches.hospitalId,
            context.hospitalId,
            eq(hospitalBranches.id, branchId),
          ),
        )
        .limit(1);

      return branch ?? null;
    },

    async listDepartments() {
      return db
        .select()
        .from(hospitalDepartments)
        .where(withHospitalScope(hospitalDepartments.hospitalId, context.hospitalId));
    },

    async listDoctorAssignments(activeOnly = true) {
      return db
        .select()
        .from(doctorBranchAssignments)
        .where(
          withHospitalScope(
            doctorBranchAssignments.hospitalId,
            context.hospitalId,
            activeOnly ? eq(doctorBranchAssignments.isActive, true) : undefined,
          ),
        );
    },

    async listStaffMemberships() {
      return db
        .select()
        .from(staffMemberships)
        .where(withHospitalScope(staffMemberships.hospitalId, context.hospitalId));
    },

    async listTokenFeePolicies() {
      return db
        .select()
        .from(tokenFeePolicies)
        .where(withHospitalScope(tokenFeePolicies.hospitalId, context.hospitalId));
    },

    async listAuditLogs(limit = 50) {
      return db
        .select()
        .from(auditLogs)
        .where(withHospitalScope(auditLogs.hospitalId, context.hospitalId))
        .orderBy(desc(auditLogs.createdAt))
        .limit(Math.min(Math.max(limit, 1), 200));
    },

    assertOwnsHospital(targetHospitalId: string): void {
      assertTenantOwnership(context, targetHospitalId);
    },
  };
}
