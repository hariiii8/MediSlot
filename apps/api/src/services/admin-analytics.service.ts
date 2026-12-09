import { count, desc, eq, sql } from 'drizzle-orm';

import {
  appointments,
  auditLogs,
  doctorProfiles,
  hospitalBranches,
  hospitalConsultationBilling,
  hospitalDepartments,
  hospitals,
  notifications,
  patientProfiles,
  paymentOrders,
  paymentRefunds,
  queueEntries,
  staffMemberships,
  users,
  type MediSlotDatabase,
} from '@medislot/database';

export async function getPlatformAnalytics(db: MediSlotDatabase) {
  const [hospitalCounts] = await db
    .select({
      total: count(),
      pending: sql<number>`count(*) filter (where ${hospitals.verificationStatus} = 'PENDING')::int`,
      approved: sql<number>`count(*) filter (where ${hospitals.verificationStatus} = 'APPROVED')::int`,
      rejected: sql<number>`count(*) filter (where ${hospitals.verificationStatus} = 'REJECTED')::int`,
      suspended: sql<number>`count(*) filter (where ${hospitals.verificationStatus} = 'SUSPENDED')::int`,
    })
    .from(hospitals);

  const [branchCounts] = await db.select({ total: count() }).from(hospitalBranches);
  const [doctorCounts] = await db.select({ total: count() }).from(doctorProfiles);
  const [staffCounts] = await db.select({ total: count() }).from(staffMemberships);
  const [patientCounts] = await db.select({ total: count() }).from(patientProfiles);

  const [appointmentCounts] = await db
    .select({
      total: count(),
      confirmed: sql<number>`count(*) filter (where ${appointments.status} = 'CONFIRMED')::int`,
      cancelled: sql<number>`count(*) filter (where ${appointments.status} = 'CANCELLED')::int`,
      completed: sql<number>`count(*) filter (where ${appointments.status} = 'COMPLETED')::int`,
    })
    .from(appointments);

  const [revenueRow] = await db
    .select({
      capturedTokenFeePaise: sql<number>`coalesce(sum(${paymentOrders.tokenBookingFeePaise}) filter (where ${paymentOrders.status} = 'CAPTURED'), 0)::int`,
      pendingPaymentsCount: sql<number>`count(*) filter (where ${paymentOrders.status} = 'CREATED')::int`,
    })
    .from(paymentOrders);

  const [refundRow] = await db
    .select({
      totalRefundedPaise: sql<number>`coalesce(sum(${paymentRefunds.refundAmountPaise}) filter (where ${paymentRefunds.status} = 'PROCESSED'), 0)::int`,
    })
    .from(paymentRefunds);

  const [notificationCounts] = await db
    .select({
      total: count(),
      sent: sql<number>`count(*) filter (where ${notifications.deliveryStatus} = 'SENT')::int`,
    })
    .from(notifications);

  const capturedTokenFeePaise = revenueRow?.capturedTokenFeePaise ?? 0;
  const totalRefundedPaise = refundRow?.totalRefundedPaise ?? 0;

  return {
    hospitals: hospitalCounts ?? { total: 0, pending: 0, approved: 0, rejected: 0, suspended: 0 },
    branches: branchCounts?.total ?? 0,
    doctors: doctorCounts?.total ?? 0,
    staff: staffCounts?.total ?? 0,
    patients: patientCounts?.total ?? 0,
    appointments: appointmentCounts ?? { total: 0, confirmed: 0, cancelled: 0, completed: 0 },
    financials: {
      capturedTokenFeePaise,
      totalRefundedPaise,
      netTokenFeeCollectionsPaise: capturedTokenFeePaise - totalRefundedPaise,
      pendingPaymentsCount: revenueRow?.pendingPaymentsCount ?? 0,
    },
    notifications: notificationCounts ?? { total: 0, sent: 0 },
  };
}

export async function getHospitalOperationalAnalytics(db: MediSlotDatabase, hospitalId: string) {
  const [branchCounts] = await db
    .select({ total: count() })
    .from(hospitalBranches)
    .where(eq(hospitalBranches.hospitalId, hospitalId));

  const [deptCounts] = await db
    .select({ total: count() })
    .from(hospitalDepartments)
    .where(eq(hospitalDepartments.hospitalId, hospitalId));

  const [staffCounts] = await db
    .select({ total: count() })
    .from(staffMemberships)
    .where(eq(staffMemberships.hospitalId, hospitalId));

  const [appointmentCounts] = await db
    .select({
      total: count(),
      confirmed: sql<number>`count(*) filter (where ${appointments.status} = 'CONFIRMED')::int`,
      completed: sql<number>`count(*) filter (where ${appointments.status} = 'COMPLETED')::int`,
      cancelled: sql<number>`count(*) filter (where ${appointments.status} = 'CANCELLED')::int`,
    })
    .from(appointments)
    .where(eq(appointments.hospitalId, hospitalId));

  const [queueCounts] = await db
    .select({
      waiting: sql<number>`count(*) filter (where ${queueEntries.status} = 'WAITING')::int`,
      serving: sql<number>`count(*) filter (where ${queueEntries.status} = 'SERVING')::int`,
      completed: sql<number>`count(*) filter (where ${queueEntries.status} = 'COMPLETED')::int`,
    })
    .from(queueEntries)
    .where(eq(queueEntries.hospitalId, hospitalId));

  const [consultationBilling] = await db
    .select({
      hospitalCollectedConsultationFeePaise: sql<number>`coalesce(sum(${hospitalConsultationBilling.consultationFeePaise}), 0)::int`,
    })
    .from(hospitalConsultationBilling)
    .where(eq(hospitalConsultationBilling.hospitalId, hospitalId));

  return {
    hospitalId,
    branches: branchCounts?.total ?? 0,
    departments: deptCounts?.total ?? 0,
    staff: staffCounts?.total ?? 0,
    appointments: appointmentCounts ?? { total: 0, confirmed: 0, completed: 0, cancelled: 0 },
    queue: queueCounts ?? { waiting: 0, serving: 0, completed: 0 },
    hospitalCollectedConsultationFeePaise:
      consultationBilling?.hospitalCollectedConsultationFeePaise ?? 0,
  };
}

export async function listPlatformAuditLogs(db: MediSlotDatabase, limit = 50) {
  return db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(limit);
}

export async function listPlatformUsers(db: MediSlotDatabase, limit = 100) {
  return db
    .select({
      id: users.id,
      displayName: users.displayName,
      email: users.email,
      isPlatformSuperAdmin: users.isPlatformSuperAdmin,
      accountStatus: users.accountStatus,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(limit);
}

export async function exportHospitalAppointmentsCsv(
  db: MediSlotDatabase,
  hospitalId: string,
): Promise<string> {
  const rows = await db
    .select({
      bookingReference: appointments.bookingReference,
      appointmentDate: appointments.appointmentDate,
      slotStartTime: appointments.slotStartTime,
      tokenNumber: appointments.tokenNumber,
      status: appointments.status,
      tokenBookingFeePaise: appointments.tokenBookingFeePaise,
      consultationFeePaise: appointments.consultationFeePaise,
    })
    .from(appointments)
    .where(eq(appointments.hospitalId, hospitalId))
    .orderBy(desc(appointments.createdAt))
    .limit(500);

  const header =
    'bookingReference,appointmentDate,slotStartTime,tokenNumber,status,tokenBookingFeePaise,consultationFeePaise';
  const lines = rows.map((r) =>
    [
      r.bookingReference,
      r.appointmentDate,
      r.slotStartTime,
      r.tokenNumber,
      r.status,
      r.tokenBookingFeePaise,
      r.consultationFeePaise,
    ].join(','),
  );
  return [header, ...lines].join('\n');
}
