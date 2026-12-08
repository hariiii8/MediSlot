import { and, asc, desc, eq } from 'drizzle-orm';

import { patientProfiles, type MediSlotDatabase } from '@medislot/database';
import type { CreatePatientProfileInput, UpdatePatientProfileInput } from '@medislot/shared';

export class PatientProfileError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'PatientProfileError';
  }
}

export async function listPatientProfilesForUser(db: MediSlotDatabase, userId: string) {
  return db
    .select()
    .from(patientProfiles)
    .where(eq(patientProfiles.userId, userId))
    .orderBy(desc(patientProfiles.isPrimaryProfile), asc(patientProfiles.createdAt));
}

export async function getOwnedPatientProfile(
  db: MediSlotDatabase,
  userId: string,
  profileId: string,
) {
  const [profile] = await db
    .select()
    .from(patientProfiles)
    .where(and(eq(patientProfiles.id, profileId), eq(patientProfiles.userId, userId)))
    .limit(1);

  if (!profile) {
    throw new PatientProfileError(
      404,
      'PATIENT_PROFILE_NOT_FOUND',
      'Patient profile not found for the authenticated user.',
    );
  }

  return profile;
}

export async function createPatientProfileForUser(
  db: MediSlotDatabase,
  userId: string,
  input: CreatePatientProfileInput,
) {
  const existing = await listPatientProfilesForUser(db, userId);
  const existingPrimary = existing.find((p) => p.isPrimaryProfile);

  // Idempotent: if creating SELF and primary already exists, update & return it
  if (input.relationshipToUser === 'SELF' && existingPrimary) {
    return updateOwnedPatientProfile(db, userId, existingPrimary.id, input);
  }

  const isPrimaryProfile = !existingPrimary && input.relationshipToUser === 'SELF';

  const [created] = await db
    .insert(patientProfiles)
    .values({
      userId,
      fullName: input.fullName,
      relationshipToUser: input.relationshipToUser,
      isPrimaryProfile,
      dateOfBirth: input.dateOfBirth ?? null,
      gender: input.gender ?? null,
    })
    .returning();

  return created;
}

export async function updateOwnedPatientProfile(
  db: MediSlotDatabase,
  userId: string,
  profileId: string,
  input: UpdatePatientProfileInput,
) {
  const existing = await getOwnedPatientProfile(db, userId, profileId);

  const [updated] = await db
    .update(patientProfiles)
    .set({
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.relationshipToUser !== undefined && !existing.isPrimaryProfile
        ? { relationshipToUser: input.relationshipToUser }
        : {}),
      ...(input.dateOfBirth !== undefined ? { dateOfBirth: input.dateOfBirth } : {}),
      ...(input.gender !== undefined ? { gender: input.gender } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(patientProfiles.id, profileId), eq(patientProfiles.userId, userId)))
    .returning();

  return updated;
}

export async function deleteOwnedDependentProfile(
  db: MediSlotDatabase,
  userId: string,
  profileId: string,
) {
  const existing = await getOwnedPatientProfile(db, userId, profileId);
  if (existing.isPrimaryProfile) {
    throw new PatientProfileError(
      400,
      'CANNOT_DELETE_PRIMARY_PROFILE',
      'Primary patient profile cannot be deleted.',
    );
  }

  await db
    .delete(patientProfiles)
    .where(and(eq(patientProfiles.id, profileId), eq(patientProfiles.userId, userId)));
}
