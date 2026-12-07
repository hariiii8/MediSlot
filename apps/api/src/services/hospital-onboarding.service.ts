import { appendAuditLog, hospitals, type MediSlotDatabase } from '@medislot/database';
import type {
  createHospitalApplicationSchema,
  updateHospitalApplicationSchema,
} from '@medislot/shared';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { AppError } from '../middleware/error-handler.js';

export type CreateHospitalApplicationInput = z.infer<typeof createHospitalApplicationSchema>;
export type UpdateHospitalApplicationInput = z.infer<typeof updateHospitalApplicationSchema>;

function isUniqueConstraintError(err: unknown): boolean {
  return Boolean(
    err &&
    typeof err === 'object' &&
    'code' in err &&
    String((err as { code?: unknown }).code) === '23505',
  );
}

export async function createHospitalApplication(
  db: MediSlotDatabase,
  applicantUserId: string,
  input: CreateHospitalApplicationInput,
  requestId: string,
) {
  const normalizedReg = input.registrationNumber.trim().toUpperCase();
  const normalizedSlug = input.slug.trim().toLowerCase();

  if (input.submitImmediately && input.supportingDocuments.length === 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'At least one supporting verification document is required before submitting a hospital application',
    );
  }

  try {
    return await db.transaction(async (tx) => {
      const [duplicate] = await tx
        .select({ id: hospitals.id })
        .from(hospitals)
        .where(
          sql`upper(trim(${hospitals.registrationNumber})) = ${normalizedReg} OR ${hospitals.slug} = ${normalizedSlug}`,
        )
        .limit(1);

      if (duplicate) {
        throw new AppError(
          409,
          'CONFLICT',
          'A hospital registration with this license/registration number or slug already exists',
        );
      }

      const [created] = await tx
        .insert(hospitals)
        .values({
          name: input.name,
          slug: normalizedSlug,
          registrationNumber: input.registrationNumber.trim(),
          hospitalType: input.hospitalType,
          description: input.description ?? null,
          contactEmail: input.contactEmail.toLowerCase(),
          contactPhone: input.contactPhone,
          websiteUrl: input.websiteUrl ?? null,
          address: input.address,
          city: input.city,
          state: input.state,
          postalCode: input.postalCode,
          country: input.country,
          applicantUserId,
          authorizedRepresentative: input.authorizedRepresentative,
          supportingDocuments: input.supportingDocuments,
          additionalNotes: input.additionalNotes ?? null,
          applicationStatus: input.submitImmediately ? 'SUBMITTED' : 'DRAFT',
          submittedAt: input.submitImmediately ? new Date() : null,
          verificationStatus: 'PENDING',
          operationalStatus: 'INACTIVE',
        })
        .returning();

      if (!created) {
        throw new AppError(500, 'INTERNAL_SERVER_ERROR', 'Failed to create hospital application');
      }

      await appendAuditLog(tx as unknown as MediSlotDatabase, {
        actorUserId: applicantUserId,
        hospitalId: created.id,
        action: input.submitImmediately
          ? 'HOSPITAL_APPLICATION_SUBMITTED'
          : 'HOSPITAL_APPLICATION_DRAFT_CREATED',
        resourceType: 'hospitals',
        resourceId: created.id,
        metadata: {
          applicationStatus: created.applicationStatus,
          verificationStatus: created.verificationStatus,
        },
        requestId,
      });

      return created;
    });
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (isUniqueConstraintError(err)) {
      throw new AppError(
        409,
        'CONFLICT',
        'A hospital registration with this registration number or slug already exists',
      );
    }
    throw err;
  }
}

export async function listMyHospitalApplications(db: MediSlotDatabase, applicantUserId: string) {
  return db
    .select()
    .from(hospitals)
    .where(eq(hospitals.applicantUserId, applicantUserId))
    .orderBy(desc(hospitals.createdAt));
}

export async function updateDraftHospitalApplication(
  db: MediSlotDatabase,
  applicantUserId: string,
  hospitalId: string,
  input: UpdateHospitalApplicationInput,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(hospitals)
      .where(and(eq(hospitals.id, hospitalId), eq(hospitals.applicantUserId, applicantUserId)))
      .limit(1);

    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'Hospital application not found');
    }
    if (existing.applicationStatus !== 'DRAFT' || existing.verificationStatus !== 'PENDING') {
      throw new AppError(
        409,
        'CONFLICT',
        'Only draft applications pending verification can be edited',
      );
    }

    const [updated] = await tx
      .update(hospitals)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.slug !== undefined ? { slug: input.slug.toLowerCase() } : {}),
        ...(input.registrationNumber !== undefined
          ? { registrationNumber: input.registrationNumber.trim() }
          : {}),
        ...(input.hospitalType !== undefined ? { hospitalType: input.hospitalType } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.contactEmail !== undefined
          ? { contactEmail: input.contactEmail.toLowerCase() }
          : {}),
        ...(input.contactPhone !== undefined ? { contactPhone: input.contactPhone } : {}),
        ...(input.websiteUrl !== undefined ? { websiteUrl: input.websiteUrl } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.state !== undefined ? { state: input.state } : {}),
        ...(input.postalCode !== undefined ? { postalCode: input.postalCode } : {}),
        ...(input.country !== undefined ? { country: input.country } : {}),
        ...(input.authorizedRepresentative !== undefined
          ? { authorizedRepresentative: input.authorizedRepresentative }
          : {}),
        ...(input.supportingDocuments !== undefined
          ? { supportingDocuments: input.supportingDocuments }
          : {}),
        ...(input.additionalNotes !== undefined ? { additionalNotes: input.additionalNotes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(hospitals.id, hospitalId))
      .returning();

    await appendAuditLog(tx as unknown as MediSlotDatabase, {
      actorUserId: applicantUserId,
      hospitalId,
      action: 'HOSPITAL_APPLICATION_DRAFT_UPDATED',
      resourceType: 'hospitals',
      resourceId: hospitalId,
      requestId,
    });

    return updated;
  });
}

export async function submitHospitalApplication(
  db: MediSlotDatabase,
  applicantUserId: string,
  hospitalId: string,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(hospitals)
      .where(and(eq(hospitals.id, hospitalId), eq(hospitals.applicantUserId, applicantUserId)))
      .limit(1);

    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'Hospital application not found');
    }
    if (existing.applicationStatus === 'SUBMITTED') {
      throw new AppError(409, 'CONFLICT', 'Hospital application has already been submitted');
    }
    if (existing.supportingDocuments.length === 0) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Attach at least one supporting verification document before submitting',
      );
    }

    const [submitted] = await tx
      .update(hospitals)
      .set({
        applicationStatus: 'SUBMITTED',
        submittedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(hospitals.id, hospitalId))
      .returning();

    await appendAuditLog(tx as unknown as MediSlotDatabase, {
      actorUserId: applicantUserId,
      hospitalId,
      action: 'HOSPITAL_APPLICATION_SUBMITTED',
      resourceType: 'hospitals',
      resourceId: hospitalId,
      metadata: { verificationStatus: 'PENDING' },
      requestId,
    });

    return submitted;
  });
}
