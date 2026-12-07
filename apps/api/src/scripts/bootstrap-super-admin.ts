import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { parseApiEnv } from '@medislot/config';
import {
  appendAuditLog,
  closeDatabaseClient,
  createDatabaseClient,
  users,
} from '@medislot/database';
import { eq } from 'drizzle-orm';
import { createLogger } from '../lib/logger.js';

/**
 * Explicit server-side CLI script to provision an initial Platform Super Admin.
 * Never exposed as an HTTP endpoint. Requires DATABASE_URL and
 * PLATFORM_SUPER_ADMIN_BOOTSTRAP_FIREBASE_UID to be supplied by the operator.
 */
async function main(): Promise<void> {
  const env = parseApiEnv(process.env);
  const logger = createLogger(env.LOG_LEVEL, 'medislot-bootstrap');

  const targetFirebaseUid = env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_FIREBASE_UID;
  if (!targetFirebaseUid) {
    throw new Error(
      'PLATFORM_SUPER_ADMIN_BOOTSTRAP_FIREBASE_UID must be set to provision a Platform Super Admin',
    );
  }
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required to provision a Platform Super Admin');
  }

  const client = createDatabaseClient(env.DATABASE_URL, {
    maxConnections: 2,
    ssl: env.DATABASE_SSL,
  });

  try {
    await client.db.transaction(async (tx) => {
      const [existingUser] = await tx
        .select()
        .from(users)
        .where(eq(users.firebaseUid, targetFirebaseUid))
        .limit(1);

      if (!existingUser) {
        throw new Error(
          'Target user must sign in via Firebase once before Platform Super Admin provisioning',
        );
      }

      if (existingUser.accountStatus !== 'ACTIVE') {
        throw new Error('Cannot grant Platform Super Admin privileges to a non-ACTIVE account');
      }

      if (!existingUser.isPlatformSuperAdmin) {
        await tx
          .update(users)
          .set({ isPlatformSuperAdmin: true, updatedAt: new Date() })
          .where(eq(users.id, existingUser.id));
      }

      await appendAuditLog(tx as unknown as typeof client.db, {
        actorUserId: existingUser.id,
        hospitalId: null,
        action: 'PLATFORM_SUPER_ADMIN_PROVISIONED',
        resourceType: 'users',
        resourceId: existingUser.id,
        metadata: {
          provisionedVia: 'server-cli-bootstrap',
        },
        requestId: randomUUID(),
      });

      logger.info({ userId: existingUser.id }, 'Platform Super Admin verified/provisioned');
    });
  } finally {
    await closeDatabaseClient(client);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : 'Bootstrap failed');
  process.exit(1);
});
