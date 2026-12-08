export {
  APPLICATION_ROLES,
  ROLE_DEFINITIONS,
  isHospitalScopedRole,
  type ApplicationRole,
  type RoleDefinition,
  type RoleScope,
} from './roles.js';

export {
  SUPPORTED_CURRENCY,
  appointmentFeeBreakdownSchema,
  consultationFeeSchema,
  getMediSlotCheckoutAmountInPaise,
  tokenBookingFeeSchema,
  type AppointmentFeeBreakdown,
  type ConsultationFee,
  type TokenBookingFee,
} from './fees.js';

export {
  type ApiErrorDetail,
  type ApiErrorResponse,
  type ApiMeta,
  type ApiResponse,
  type ApiSuccessResponse,
  type DatabaseHealthSummary,
  type ErrorCode,
  type HealthCheckData,
} from './api.js';

export {
  ACCOUNT_STATUSES,
  HOSPITAL_STAFF_ROLE_LIST,
  MEMBERSHIP_STATUSES,
  indianPhoneInputSchema,
  normalizeIndianPhoneToE164,
  selectHospitalContextSchema,
  type AccountStatus,
  type AuthMeResponse,
  type AuthServiceStatusResponse,
  type HospitalStaffRoleType,
  type MembershipStatus,
  type SelectHospitalContextInput,
  type SelectedHospitalContext,
  type VerifiedDoctorAssignmentSummary,
  type VerifiedDoctorSummary,
  type VerifiedHospitalMembershipSummary,
} from './auth.js';

export * from './hospital-management.js';
export * from './patient-booking.js';
export * from './phase2.js';
