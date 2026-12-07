export const APPLICATION_ROLES = [
  'PATIENT',
  'DOCTOR',
  'RECEPTIONIST',
  'QUEUE_MANAGER',
  'BILLING_STAFF',
  'HOSPITAL_MANAGER',
  'HOSPITAL_ADMIN',
  'PLATFORM_SUPER_ADMIN',
] as const;

export type ApplicationRole = (typeof APPLICATION_ROLES)[number];

export type RoleScope = 'PATIENT' | 'HOSPITAL_TENANT' | 'PLATFORM';

export interface RoleDefinition {
  readonly role: ApplicationRole;
  readonly scope: RoleScope;
  readonly label: string;
  readonly description: string;
}

export const ROLE_DEFINITIONS: Readonly<Record<ApplicationRole, RoleDefinition>> = {
  PATIENT: {
    role: 'PATIENT',
    scope: 'PATIENT',
    label: 'Patient',
    description:
      'Discovers hospitals/doctors, books appointment tokens, and tracks live queue status.',
  },
  DOCTOR: {
    role: 'DOCTOR',
    scope: 'HOSPITAL_TENANT',
    label: 'Doctor',
    description:
      'Views assigned appointment queue, updates consultation status, and manages availability.',
  },
  RECEPTIONIST: {
    role: 'RECEPTIONIST',
    scope: 'HOSPITAL_TENANT',
    label: 'Receptionist',
    description: 'Handles patient check-in, walk-in token assistance, and front-desk scheduling.',
  },
  QUEUE_MANAGER: {
    role: 'QUEUE_MANAGER',
    scope: 'HOSPITAL_TENANT',
    label: 'Queue Manager',
    description:
      'Coordinates active department/doctor queues, token call-outs, and no-show handling.',
  },
  BILLING_STAFF: {
    role: 'BILLING_STAFF',
    scope: 'HOSPITAL_TENANT',
    label: 'Billing Staff',
    description:
      'Manages hospital-side consultation fee collection records and views token fee reconciliation.',
  },
  HOSPITAL_MANAGER: {
    role: 'HOSPITAL_MANAGER',
    scope: 'HOSPITAL_TENANT',
    label: 'Hospital Manager',
    description:
      'Oversees branch operations, departments, staff schedules, and operational reports.',
  },
  HOSPITAL_ADMIN: {
    role: 'HOSPITAL_ADMIN',
    scope: 'HOSPITAL_TENANT',
    label: 'Hospital Admin',
    description:
      'Administers a single hospital tenant, its branches, staff roles, and consultation fee metadata.',
  },
  PLATFORM_SUPER_ADMIN: {
    role: 'PLATFORM_SUPER_ADMIN',
    scope: 'PLATFORM',
    label: 'Platform Super Admin',
    description:
      'Sole authority to onboard, approve, reject, suspend, or reactivate hospitals and configure token fee policy.',
  },
};

export function isHospitalScopedRole(role: ApplicationRole): boolean {
  return ROLE_DEFINITIONS[role].scope === 'HOSPITAL_TENANT';
}
