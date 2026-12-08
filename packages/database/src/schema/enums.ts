import { pgEnum } from 'drizzle-orm/pg-core';

export const accountStatusEnum = pgEnum('account_status', [
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
  'PENDING_VERIFICATION',
]);

export const genderEnum = pgEnum('gender', ['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']);

export const hospitalVerificationStatusEnum = pgEnum('hospital_verification_status', [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'SUSPENDED',
]);

export const hospitalOperationalStatusEnum = pgEnum('hospital_operational_status', [
  'ACTIVE',
  'INACTIVE',
  'MAINTENANCE',
  'CLOSED',
]);

export const departmentStatusEnum = pgEnum('department_status', ['ACTIVE', 'INACTIVE', 'ARCHIVED']);

export const doctorProfessionalStatusEnum = pgEnum('doctor_professional_status', [
  'ACTIVE',
  'ON_LEAVE',
  'INACTIVE',
  'SUSPENDED',
]);

export const staffRoleEnum = pgEnum('staff_role', [
  'HOSPITAL_ADMIN',
  'HOSPITAL_MANAGER',
  'RECEPTIONIST',
  'QUEUE_MANAGER',
  'BILLING_STAFF',
]);

export const membershipStatusEnum = pgEnum('membership_status', [
  'ACTIVE',
  'INVITED',
  'SUSPENDED',
  'REVOKED',
]);

export const currencyEnum = pgEnum('currency_code', ['INR']);

export const hospitalApplicationStatusEnum = pgEnum('hospital_application_status', [
  'DRAFT',
  'SUBMITTED',
]);

export const hospitalTypeEnum = pgEnum('hospital_type', [
  'GENERAL_HOSPITAL',
  'MULTI_SPECIALTY',
  'SPECIALTY_CLINIC',
  'DIAGNOSTIC_CENTER',
  'MEDICAL_COLLEGE',
]);

export const invitationStatusEnum = pgEnum('invitation_status', [
  'PENDING',
  'ACCEPTED',
  'REVOKED',
  'EXPIRED',
]);

export const scheduleExceptionTypeEnum = pgEnum('schedule_exception_type', [
  'LEAVE',
  'HOLIDAY',
  'UNAVAILABLE',
  'OVERRIDE_HOURS',
]);

export const appointmentStatusEnum = pgEnum('appointment_status', [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'CANCELLED',
  'RESCHEDULED',
  'COMPLETED',
  'NO_SHOW',
  'EXPIRED',
]);

export const appointmentReservationStatusEnum = pgEnum('appointment_reservation_status', [
  'HELD',
  'CONFIRMED',
  'RELEASED',
  'EXPIRED',
]);

export const qrPassStatusEnum = pgEnum('qr_pass_status', [
  'ACTIVE',
  'INVALIDATED',
  'EXPIRED',
  'USED',
]);

export const paymentOrderStatusEnum = pgEnum('payment_order_status', [
  'CREATED',
  'AUTHORIZED',
  'CAPTURED',
  'FAILED',
  'EXPIRED',
  'REFUNDED',
]);

export const refundStatusEnum = pgEnum('refund_status', ['REQUESTED', 'PROCESSED', 'FAILED']);

export const queueEntryStatusEnum = pgEnum('queue_entry_status', [
  'CHECKED_IN',
  'WAITING',
  'CALLED',
  'SERVING',
  'COMPLETED',
  'SKIPPED',
  'CANCELLED',
  'NO_SHOW',
]);

export const notificationChannelEnum = pgEnum('notification_channel', ['IN_APP', 'PUSH']);

export const notificationDeliveryStatusEnum = pgEnum('notification_delivery_status', [
  'PENDING',
  'SENT',
  'FAILED',
]);
