import {
  auditLogs,
  closeDatabaseClient,
  createDatabaseClient,
  hospitals,
  staffMemberships,
  userActiveContexts,
  users,
  type DatabaseClient,
} from '@medislot/database';
import { inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppError } from '../middleware/error-handler.js';
import { createDrizzleAuthRepository } from './drizzle-auth-repository.js';

const shouldRunLiveAuthTests =
  Boolean(process.env.DATABASE_URL) && process.env.RUN_LIVE_DB_TESTS === 'true';

describe.runIf(shouldRunLiveAuthTests)('Drizzle Auth Repository Live PostgreSQL Tests', () => {
  let client: DatabaseClient;
  const runSuffix = Date.now().toString(36);
  const createdUserIds: string[] = [];
  const createdHospitalIds: string[] = [];
  const createdStaffIds: string[] = [];
  const createdAuditIds: string[] = [];

  beforeAll(() => {
    client = createDatabaseClient(process.env.DATABASE_URL!, { maxConnections: 5 });
  });

  afterAll(async () => {
    if (!client) return;
    const { db } = client;
    try {
      if (createdUserIds.length > 0) {
        await db
          .delete(userActiveContexts)
          .where(inArray(userActiveContexts.userId, createdUserIds));
        await db.delete(auditLogs).where(inArray(auditLogs.actorUserId, createdUserIds));
      }
      if (createdAuditIds.length > 0) {
        await db.delete(auditLogs).where(inArray(auditLogs.id, createdAuditIds));
      }
      if (createdStaffIds.length > 0) {
        await db.delete(staffMemberships).where(inArray(staffMemberships.id, createdStaffIds));
      }
      if (createdHospitalIds.length > 0) {
        await db.delete(hospitals).where(inArray(hospitals.id, createdHospitalIds));
      }
      if (createdUserIds.length > 0) {
        await db.delete(users).where(inArray(users.id, createdUserIds));
      }
    } finally {
      await closeDatabaseClient(client);
    }
  });

  it('handles concurrent sync, safe linking, unverified email non-merging, and persisted hospital context', async () => {
    const repo = createDrizzleAuthRepository(client.db);

    // 1. Concurrent synchronization for the same new Firebase UID creates exactly 1 user
    const phone = `+9191111${Math.floor(10000 + Math.random() * 89999)}`;
    const uid = `fb-live-concurrent-${runSuffix}`;
    const [firstSync, secondSync] = await Promise.all([
      repo.syncFirebaseUser({
        uid,
        email: null,
        emailVerified: false,
        phoneNumber: phone,
        displayName: null,
        photoUrl: null,
        signInProvider: 'phone',
      }),
      repo.syncFirebaseUser({
        uid,
        email: null,
        emailVerified: false,
        phoneNumber: phone,
        displayName: null,
        photoUrl: null,
        signInProvider: 'phone',
      }),
    ]);
    expect(firstSync.id).toBe(secondSync.id);
    createdUserIds.push(firstSync.id);

    // 2. Pre-provisioned user with verified email links cleanly on first Google sign-in
    const preEmail = `staff-${runSuffix}@medislot.test`;
    const [preUser] = await client.db
      .insert(users)
      .values({
        email: preEmail,
        emailVerified: true,
        displayName: 'Pre-Provisioned Staff',
      })
      .returning();
    createdUserIds.push(preUser!.id);

    // Unverified email with a different UID must NOT link to preUser
    const unverifiedUser = await repo.syncFirebaseUser({
      uid: `fb-unverified-${runSuffix}`,
      email: preEmail,
      emailVerified: false,
      phoneNumber: null,
      displayName: 'Unverified Signin',
      photoUrl: null,
      signInProvider: 'google.com',
    });
    expect(unverifiedUser.id).not.toBe(preUser!.id);
    expect(unverifiedUser.email).toBeNull();
    createdUserIds.push(unverifiedUser.id);

    // Verified email links to preUser
    const linkedStaff = await repo.syncFirebaseUser({
      uid: `fb-linked-${runSuffix}`,
      email: preEmail,
      emailVerified: true,
      phoneNumber: null,
      displayName: 'Pre-Provisioned Staff',
      photoUrl: null,
      signInProvider: 'google.com',
    });
    expect(linkedStaff.id).toBe(preUser!.id);
    expect(linkedStaff.firebaseUid).toBe(`fb-linked-${runSuffix}`);

    // Different UID trying to claim the same verified email is rejected with 409
    await expect(
      repo.syncFirebaseUser({
        uid: `fb-hijack-${runSuffix}`,
        email: preEmail,
        emailVerified: true,
        phoneNumber: null,
        displayName: 'Hijack Attempt',
        photoUrl: null,
        signInProvider: 'google.com',
      }),
    ).rejects.toBeInstanceOf(AppError);

    // 3. Hospital context selection & clearing persisted in user_active_contexts
    const [hospital] = await client.db
      .insert(hospitals)
      .values({
        name: `Auth Context Hospital ${runSuffix}`,
        slug: `auth-context-${runSuffix}`,
        registrationNumber: `REG-AUTH-${runSuffix}`,
        contactEmail: `contact-${runSuffix}@medislot.test`,
        contactPhone: '+918044445555',
        address: '10 Residency Rd',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
      })
      .returning();
    createdHospitalIds.push(hospital!.id);

    const [membership] = await client.db
      .insert(staffMemberships)
      .values({
        userId: preUser!.id,
        hospitalId: hospital!.id,
        role: 'HOSPITAL_MANAGER',
        grantedByUserId: preUser!.id,
      })
      .returning();
    createdStaffIds.push(membership!.id);

    const selected = await repo.setActiveHospitalContext(preUser!.id, hospital!.id, null);
    expect(selected.hospitalId).toBe(hospital!.id);
    expect(selected.role).toBe('HOSPITAL_MANAGER');

    const loaded = await repo.getUserAuthProfile(preUser!.id);
    expect(loaded?.selectedContext?.hospitalId).toBe(hospital!.id);

    await repo.clearActiveHospitalContext(preUser!.id);
    const cleared = await repo.getUserAuthProfile(preUser!.id);
    expect(cleared?.selectedContext).toBeNull();
  });
});
