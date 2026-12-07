import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { hospitalVerificationStatusEnum } from './enums.js';
import { hospitals } from './hospitals.js';
import { users } from './users.js';

export const hospitalVerificationEvents = pgTable(
  'hospital_verification_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    hospitalId: uuid('hospital_id')
      .notNull()
      .references(() => hospitals.id, { onDelete: 'restrict' }),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    fromStatus: hospitalVerificationStatusEnum('from_status').notNull(),
    toStatus: hospitalVerificationStatusEnum('to_status').notNull(),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('hospital_verification_events_hospital_idx').on(table.hospitalId, table.createdAt),
  ],
);

export type HospitalVerificationEventRecord = typeof hospitalVerificationEvents.$inferSelect;
export type NewHospitalVerificationEventRecord = typeof hospitalVerificationEvents.$inferInsert;
