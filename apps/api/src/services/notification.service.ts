import { desc, eq } from 'drizzle-orm';

import { notifications, userDeviceTokens, type MediSlotDatabase } from '@medislot/database';
import type { RegisterDeviceTokenInput } from '@medislot/shared';

export async function sendInAppNotification(
  db: MediSlotDatabase,
  userId: string,
  payload: {
    title: string;
    body: string;
    category: string;
    metadata?: Record<string, unknown>;
  },
) {
  const [row] = await db
    .insert(notifications)
    .values({
      userId,
      title: payload.title,
      body: payload.body,
      category: payload.category,
      channel: 'IN_APP',
      deliveryStatus: 'SENT',
      metadata: payload.metadata ?? null,
    })
    .returning();

  return row!;
}

export async function listUserNotifications(db: MediSlotDatabase, userId: string) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt));
}

export async function registerUserDeviceToken(
  db: MediSlotDatabase,
  userId: string,
  input: RegisterDeviceTokenInput,
) {
  const [token] = await db
    .insert(userDeviceTokens)
    .values({
      userId,
      fcmToken: input.fcmToken,
      platform: input.platform,
      isActive: true,
    })
    .onConflictDoUpdate({
      target: [userDeviceTokens.fcmToken],
      set: {
        userId,
        platform: input.platform,
        isActive: true,
        updatedAt: new Date(),
      },
    })
    .returning();

  return token!;
}
