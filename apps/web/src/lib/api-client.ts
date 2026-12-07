import type {
  ApiResponse,
  AuthMeResponse,
  AuthServiceStatusResponse,
  SelectHospitalContextInput,
} from '@medislot/shared';
import { webEnv } from './firebase';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface AuthApiClient {
  fetchStatus(): Promise<AuthServiceStatusResponse>;
  fetchMe(idToken: string): Promise<AuthMeResponse>;
  selectContext(idToken: string, input: SelectHospitalContextInput): Promise<AuthMeResponse>;
  clearContext(idToken: string): Promise<AuthMeResponse>;
}

export async function apiRequestJson<T>(
  path: string,
  init: RequestInit,
  idToken?: string | null,
): Promise<T> {
  const response = await fetch(`${webEnv.VITE_API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      ...(init.headers ?? {}),
    },
  });

  const body = (await response.json()) as ApiResponse<T>;
  if (!response.ok || !body.success) {
    const errorCode = body.success ? 'UNKNOWN_ERROR' : body.error.code;
    const errorMessage = body.success
      ? `Request failed with status ${response.status}`
      : body.error.message;
    throw new ApiClientError(response.status, errorCode, errorMessage);
  }

  return body.data;
}

export function createAuthApiClient(): AuthApiClient {
  return {
    fetchStatus() {
      return apiRequestJson<AuthServiceStatusResponse>('/auth/status', { method: 'GET' });
    },
    fetchMe(idToken: string) {
      return apiRequestJson<AuthMeResponse>('/auth/me', { method: 'GET' }, idToken);
    },
    selectContext(idToken: string, input: SelectHospitalContextInput) {
      return apiRequestJson<AuthMeResponse>(
        '/auth/context',
        { method: 'POST', body: JSON.stringify(input) },
        idToken,
      );
    },
    clearContext(idToken: string) {
      return apiRequestJson<AuthMeResponse>('/auth/context/clear', { method: 'POST' }, idToken);
    },
  };
}

export interface HospitalSummaryDto {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly registrationNumber: string;
  readonly hospitalType: string;
  readonly description: string | null;
  readonly contactEmail: string;
  readonly contactPhone: string;
  readonly websiteUrl: string | null;
  readonly address: string;
  readonly city: string;
  readonly state: string;
  readonly postalCode: string;
  readonly country: string;
  readonly applicationStatus: 'DRAFT' | 'SUBMITTED';
  readonly verificationStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  readonly verificationReason: string | null;
  readonly operationalStatus: 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE' | 'CLOSED';
  readonly authorizedRepresentative: {
    readonly name: string;
    readonly designation: string;
    readonly email: string;
    readonly phoneNumber: string;
  };
  readonly supportingDocuments: ReadonlyArray<{
    readonly documentType: string;
    readonly fileName: string;
    readonly documentUrl: string;
    readonly referenceNumber?: string;
    readonly uploadedAt: string;
  }>;
  readonly createdAt: string;
}

export interface AuditLogDto {
  readonly id: string;
  readonly actorUserId: string | null;
  readonly hospitalId: string | null;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly metadata: Record<string, unknown>;
  readonly requestId: string;
  readonly createdAt: string;
}

export interface BranchDto {
  readonly id: string;
  readonly hospitalId: string;
  readonly name: string;
  readonly branchCode: string;
  readonly address: string;
  readonly city: string;
  readonly state: string;
  readonly postalCode: string;
  readonly contactPhone: string;
  readonly timezone: string;
  readonly operatingConfig: {
    readonly openingTime?: string;
    readonly closingTime?: string;
    readonly workingDays?: ReadonlyArray<string>;
    readonly maxTokensPerSession?: number;
  };
  readonly isActive: boolean;
}

export interface BranchHolidayDto {
  readonly id: string;
  readonly branchId: string;
  readonly holidayDate: string;
  readonly name: string;
  readonly reason: string | null;
  readonly isFullDay: boolean;
}

export interface CatalogDepartmentDto {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly defaultSpecialties: ReadonlyArray<string>;
  readonly isActive: boolean;
}

export interface HospitalDepartmentDto {
  readonly id: string;
  readonly hospitalId: string;
  readonly catalogDepartmentId: string | null;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly specialties: ReadonlyArray<string>;
  readonly status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
}

export interface DoctorAssignmentViewDto {
  readonly assignmentId: string;
  readonly hospitalId: string;
  readonly branchId: string;
  readonly branchName: string;
  readonly branchTimezone: string;
  readonly hospitalDepartmentId: string;
  readonly departmentName: string;
  readonly consultationFeePaise: number;
  readonly consultationFeeCurrency: 'INR';
  readonly assignmentActive: boolean;
  readonly doctorId: string;
  readonly fullName: string;
  readonly registrationNumber: string;
  readonly qualifications: ReadonlyArray<string>;
  readonly specialties: ReadonlyArray<string>;
  readonly biography: string | null;
  readonly experienceYears: number;
  readonly contactEmail: string | null;
  readonly contactPhone: string | null;
  readonly professionalStatus: 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE' | 'SUSPENDED';
}

export interface ScheduleDto {
  readonly id: string;
  readonly doctorBranchAssignmentId: string;
  readonly dayOfWeek: number;
  readonly startTime: string;
  readonly endTime: string;
  readonly breaks: ReadonlyArray<{ startTime: string; endTime: string; label?: string }>;
  readonly isActive: boolean;
}

export interface ScheduleExceptionDto {
  readonly id: string;
  readonly exceptionDate: string;
  readonly exceptionType: 'LEAVE' | 'HOLIDAY' | 'UNAVAILABLE' | 'OVERRIDE_HOURS';
  readonly overrideStartTime: string | null;
  readonly overrideEndTime: string | null;
  readonly reason: string | null;
}

export interface StaffMemberDto {
  readonly membershipId: string;
  readonly userId: string;
  readonly displayName: string;
  readonly email: string | null;
  readonly phoneNumber: string | null;
  readonly branchId: string | null;
  readonly branchName: string | null;
  readonly role: string;
  readonly membershipStatus: string;
}

export interface StaffInvitationDto {
  readonly id: string;
  readonly role: string;
  readonly branchId: string | null;
  readonly invitedEmail: string | null;
  readonly invitedPhoneNumber: string | null;
  readonly status: string;
  readonly expiresAt: string;
}

export interface TokenFeePolicyDto {
  readonly id: string;
  readonly hospitalId: string | null;
  readonly policyName: string;
  readonly tokenBookingFeePaise: number;
  readonly currency: 'INR';
  readonly isActive: boolean;
  readonly createdAt: string;
}
