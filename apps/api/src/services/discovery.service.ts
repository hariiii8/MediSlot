import { and, asc, eq, ilike, or } from 'drizzle-orm';

import {
  branchDepartments,
  departmentCatalog,
  doctorBranchAssignments,
  doctorProfiles,
  hospitalBranches,
  hospitalDepartments,
  hospitals,
  type MediSlotDatabase,
} from '@medislot/database';

export async function discoverApprovedHospitals(
  db: MediSlotDatabase,
  filters: { city?: string; search?: string },
) {
  const conditions = [
    eq(hospitals.verificationStatus, 'APPROVED'),
    eq(hospitals.operationalStatus, 'ACTIVE'),
  ];

  if (filters.city) {
    conditions.push(ilike(hospitals.city, `%${filters.city}%`));
  }

  if (filters.search) {
    const searchCond = or(
      ilike(hospitals.name, `%${filters.search}%`),
      ilike(hospitals.city, `%${filters.search}%`),
    );
    if (searchCond) conditions.push(searchCond);
  }

  return db
    .select({
      id: hospitals.id,
      officialName: hospitals.name,
      hospitalType: hospitals.hospitalType,
      city: hospitals.city,
      state: hospitals.state,
      contactPhone: hospitals.contactPhone,
      websiteUrl: hospitals.websiteUrl,
    })
    .from(hospitals)
    .where(and(...conditions))
    .orderBy(asc(hospitals.name));
}

export async function discoverHospitalDetail(db: MediSlotDatabase, hospitalId: string) {
  const [hospital] = await db
    .select({
      id: hospitals.id,
      officialName: hospitals.name,
      hospitalType: hospitals.hospitalType,
      city: hospitals.city,
      state: hospitals.state,
      contactPhone: hospitals.contactPhone,
      websiteUrl: hospitals.websiteUrl,
    })
    .from(hospitals)
    .where(
      and(
        eq(hospitals.id, hospitalId),
        eq(hospitals.verificationStatus, 'APPROVED'),
        eq(hospitals.operationalStatus, 'ACTIVE'),
      ),
    )
    .limit(1);

  if (!hospital) {
    return null;
  }

  const branches = await db
    .select({
      id: hospitalBranches.id,
      branchName: hospitalBranches.name,
      city: hospitalBranches.city,
      state: hospitalBranches.state,
      timezone: hospitalBranches.timezone,
      operatingConfig: hospitalBranches.operatingConfig,
    })
    .from(hospitalBranches)
    .where(and(eq(hospitalBranches.hospitalId, hospitalId), eq(hospitalBranches.isActive, true)))
    .orderBy(asc(hospitalBranches.name));

  const departments = await db
    .select({
      id: hospitalDepartments.id,
      displayName: departmentCatalog.name,
      catalogCode: departmentCatalog.code,
      catalogName: departmentCatalog.name,
    })
    .from(hospitalDepartments)
    .innerJoin(departmentCatalog, eq(hospitalDepartments.catalogDepartmentId, departmentCatalog.id))
    .where(eq(hospitalDepartments.hospitalId, hospitalId))
    .orderBy(asc(departmentCatalog.name));

  return { hospital, branches, departments };
}

export async function discoverDoctors(
  db: MediSlotDatabase,
  filters: {
    hospitalId?: string;
    branchId?: string;
    hospitalDepartmentId?: string;
    search?: string;
  },
) {
  const conditions = [
    eq(hospitals.verificationStatus, 'APPROVED'),
    eq(hospitals.operationalStatus, 'ACTIVE'),
    eq(hospitalBranches.isActive, true),
    eq(doctorBranchAssignments.isActive, true),
    eq(branchDepartments.isAvailable, true),
  ];

  if (filters.hospitalId) {
    conditions.push(eq(hospitals.id, filters.hospitalId));
  }
  if (filters.branchId) {
    conditions.push(eq(hospitalBranches.id, filters.branchId));
  }
  if (filters.hospitalDepartmentId) {
    conditions.push(eq(hospitalDepartments.id, filters.hospitalDepartmentId));
  }
  if (filters.search) {
    const searchCond = or(
      ilike(doctorProfiles.fullName, `%${filters.search}%`),
      ilike(doctorProfiles.qualifications, `%${filters.search}%`),
    );
    if (searchCond) conditions.push(searchCond);
  }

  return db
    .select({
      doctorId: doctorProfiles.id,
      fullName: doctorProfiles.fullName,
      specialization: doctorProfiles.qualifications,
      qualification: doctorProfiles.qualifications,
      hospitalId: hospitals.id,
      hospitalName: hospitals.name,
      branchId: hospitalBranches.id,
      branchName: hospitalBranches.name,
      branchTimezone: hospitalBranches.timezone,
      hospitalDepartmentId: hospitalDepartments.id,
      departmentName: departmentCatalog.name,
      consultationFeePaise: doctorBranchAssignments.consultationFeePaise,
      consultationFeeCurrency: doctorBranchAssignments.consultationFeeCurrency,
    })
    .from(doctorBranchAssignments)
    .innerJoin(doctorProfiles, eq(doctorBranchAssignments.doctorId, doctorProfiles.id))
    .innerJoin(hospitalBranches, eq(doctorBranchAssignments.branchId, hospitalBranches.id))
    .innerJoin(hospitals, eq(hospitalBranches.hospitalId, hospitals.id))
    .innerJoin(
      hospitalDepartments,
      eq(doctorBranchAssignments.hospitalDepartmentId, hospitalDepartments.id),
    )
    .innerJoin(departmentCatalog, eq(hospitalDepartments.catalogDepartmentId, departmentCatalog.id))
    .innerJoin(
      branchDepartments,
      and(
        eq(branchDepartments.branchId, hospitalBranches.id),
        eq(branchDepartments.hospitalDepartmentId, hospitalDepartments.id),
      ),
    )
    .where(and(...conditions))
    .orderBy(asc(doctorProfiles.fullName));
}
