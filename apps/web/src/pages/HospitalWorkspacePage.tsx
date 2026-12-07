import { HOSPITAL_STAFF_ROLE_LIST, type HospitalStaffRoleType } from '@medislot/shared';
import { useCallback, useEffect, useState, type FormEvent, type ReactElement } from 'react';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import {
  apiRequestJson,
  type AuditLogDto,
  type BranchDto,
  type BranchHolidayDto,
  type CatalogDepartmentDto,
  type DoctorAssignmentViewDto,
  type HospitalDepartmentDto,
  type HospitalSummaryDto,
  type ScheduleDto,
  type ScheduleExceptionDto,
  type StaffInvitationDto,
  type StaffMemberDto,
  type TokenFeePolicyDto,
} from '../lib/api-client';

type HospitalTab =
  'overview' | 'branches' | 'departments' | 'doctors' | 'schedules' | 'staff' | 'fees' | 'audit';

const DAYS_OF_WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface HospitalOverviewDto {
  readonly hospital: HospitalSummaryDto;
  readonly counts: {
    readonly totalBranches: number;
    readonly activeBranches: number;
    readonly totalDepartments: number;
    readonly activeDepartments: number;
    readonly totalDoctorAssignments: number;
    readonly activeDoctorAssignments: number;
    readonly activeSchedules: number;
    readonly activeStaffMembers: number;
  };
}

export function HospitalWorkspacePage(): ReactElement {
  const { profile, getIdToken, selectHospitalContext } = useAuth();
  const memberships = (profile?.staffMemberships ?? []).filter(
    (m) =>
      m.membershipStatus === 'ACTIVE' &&
      (m.role === 'HOSPITAL_ADMIN' || m.role === 'HOSPITAL_MANAGER'),
  );

  const activeMembership =
    memberships.find((m) => m.hospitalId === profile?.selectedContext?.hospitalId) ??
    memberships[0];
  const hospitalId = activeMembership?.hospitalId ?? null;
  const isAdmin = activeMembership?.role === 'HOSPITAL_ADMIN';

  const [tab, setTab] = useState<HospitalTab>('overview');
  const [overview, setOverview] = useState<HospitalOverviewDto | null>(null);
  const [branches, setBranches] = useState<BranchDto[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [holidays, setHolidays] = useState<BranchHolidayDto[]>([]);
  const [catalogDepts, setCatalogDepts] = useState<CatalogDepartmentDto[]>([]);
  const [departments, setDepartments] = useState<HospitalDepartmentDto[]>([]);
  const [doctors, setDoctors] = useState<DoctorAssignmentViewDto[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>('');
  const [schedules, setSchedules] = useState<ScheduleDto[]>([]);
  const [exceptions, setExceptions] = useState<ScheduleExceptionDto[]>([]);
  const [staff, setStaff] = useState<StaffMemberDto[]>([]);
  const [invitations, setInvitations] = useState<StaffInvitationDto[]>([]);
  const [feeData, setFeeData] = useState<{
    tokenBookingFeePolicies: TokenFeePolicyDto[];
    doctorConsultationFees: Array<{
      assignmentId: string;
      doctorName: string;
      branchName: string;
      consultationFeePaise: number;
    }>;
  } | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogDto[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Branch form
  const [branchName, setBranchName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [branchState, setBranchState] = useState('');
  const [branchPin, setBranchPin] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayName, setHolidayName] = useState('');

  // Department form
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [deptCatalogId, setDeptCatalogId] = useState('');

  // Doctor form
  const [docFullName, setDocFullName] = useState('');
  const [docRegNo, setDocRegNo] = useState('');
  const [docEmail, setDocEmail] = useState('');
  const [docBranchId, setDocBranchId] = useState('');
  const [docDeptId, setDocDeptId] = useState('');
  const [docFeePaise, setDocFeePaise] = useState('50000');

  // Schedule form
  const [schedDay, setSchedDay] = useState('1');
  const [schedStart, setSchedStart] = useState('09:00');
  const [schedEnd, setSchedEnd] = useState('13:00');
  const [excDate, setExcDate] = useState('');
  const [excType, setExcType] = useState<'LEAVE' | 'HOLIDAY' | 'UNAVAILABLE'>('LEAVE');

  // Staff Invite form
  const [inviteRole, setInviteRole] = useState<HospitalStaffRoleType>('RECEPTIONIST');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [issuedInviteToken, setIssuedInviteToken] = useState<string | null>(null);

  const loadTab = useCallback(async () => {
    if (!hospitalId) return;
    setError(null);
    const token = await getIdToken();
    if (!token) return;

    try {
      if (tab === 'overview') {
        const data = await apiRequestJson<HospitalOverviewDto>(
          `/hospitals/${hospitalId}/overview`,
          { method: 'GET' },
          token,
        );
        setOverview(data);
      } else if (tab === 'branches') {
        const rows = await apiRequestJson<BranchDto[]>(
          `/hospitals/${hospitalId}/branches`,
          { method: 'GET' },
          token,
        );
        setBranches(rows);
        const targetBranch = selectedBranchId || rows[0]?.id || '';
        if (targetBranch && targetBranch !== selectedBranchId) setSelectedBranchId(targetBranch);
        if (targetBranch) {
          const hRows = await apiRequestJson<BranchHolidayDto[]>(
            `/hospitals/${hospitalId}/branches/${targetBranch}/holidays`,
            { method: 'GET' },
            token,
          );
          setHolidays(hRows);
        }
      } else if (tab === 'departments') {
        const [cat, depts, brs] = await Promise.all([
          apiRequestJson<CatalogDepartmentDto[]>(
            `/hospitals/${hospitalId}/department-catalog`,
            { method: 'GET' },
            token,
          ),
          apiRequestJson<HospitalDepartmentDto[]>(
            `/hospitals/${hospitalId}/departments`,
            { method: 'GET' },
            token,
          ),
          apiRequestJson<BranchDto[]>(
            `/hospitals/${hospitalId}/branches`,
            { method: 'GET' },
            token,
          ),
        ]);
        setCatalogDepts(cat);
        setDepartments(depts);
        setBranches(brs);
      } else if (tab === 'doctors') {
        const [docs, brs, depts] = await Promise.all([
          apiRequestJson<DoctorAssignmentViewDto[]>(
            `/hospitals/${hospitalId}/doctors`,
            { method: 'GET' },
            token,
          ),
          apiRequestJson<BranchDto[]>(
            `/hospitals/${hospitalId}/branches`,
            { method: 'GET' },
            token,
          ),
          apiRequestJson<HospitalDepartmentDto[]>(
            `/hospitals/${hospitalId}/departments`,
            { method: 'GET' },
            token,
          ),
        ]);
        setDoctors(docs);
        setBranches(brs);
        setDepartments(depts);
      } else if (tab === 'schedules') {
        const docs = await apiRequestJson<DoctorAssignmentViewDto[]>(
          `/hospitals/${hospitalId}/doctors`,
          { method: 'GET' },
          token,
        );
        setDoctors(docs);
        const targetAssign = selectedAssignmentId || docs[0]?.assignmentId || '';
        if (targetAssign && targetAssign !== selectedAssignmentId) {
          setSelectedAssignmentId(targetAssign);
        }
        if (targetAssign) {
          const [scheds, excs] = await Promise.all([
            apiRequestJson<ScheduleDto[]>(
              `/hospitals/${hospitalId}/doctors/assignments/${targetAssign}/schedules`,
              { method: 'GET' },
              token,
            ),
            apiRequestJson<ScheduleExceptionDto[]>(
              `/hospitals/${hospitalId}/doctors/assignments/${targetAssign}/exceptions`,
              { method: 'GET' },
              token,
            ),
          ]);
          setSchedules(scheds);
          setExceptions(excs);
        }
      } else if (tab === 'staff') {
        const staffRows = await apiRequestJson<StaffMemberDto[]>(
          `/hospitals/${hospitalId}/staff`,
          { method: 'GET' },
          token,
        );
        setStaff(staffRows);
        if (isAdmin) {
          const invRows = await apiRequestJson<StaffInvitationDto[]>(
            `/hospitals/${hospitalId}/staff/invitations`,
            { method: 'GET' },
            token,
          );
          setInvitations(invRows);
        }
      } else if (tab === 'fees') {
        const data = await apiRequestJson<typeof feeData>(
          `/hospitals/${hospitalId}/fees`,
          { method: 'GET' },
          token,
        );
        setFeeData(data);
      } else if (tab === 'audit' && isAdmin) {
        const logs = await apiRequestJson<AuditLogDto[]>(
          `/hospitals/${hospitalId}/audit-logs`,
          { method: 'GET' },
          token,
        );
        setAuditLogs(logs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load hospital workspace data');
    }
  }, [getIdToken, hospitalId, isAdmin, selectedAssignmentId, selectedBranchId, tab]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  if (!activeMembership || !hospitalId) {
    return (
      <section className="ms-glass-card p-6">
        <h1 className="text-xl font-bold">No Active Hospital Management Membership</h1>
        <p className="mt-2 text-xs opacity-80">
          Submit a hospital onboarding application or accept a Hospital Admin / Manager invitation
          to manage a hospital tenant.
        </p>
      </section>
    );
  }

  async function handleCreateBranch(event: FormEvent): Promise<void> {
    event.preventDefault();
    const token = await getIdToken();
    if (!token || !hospitalId) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequestJson(
        `/hospitals/${hospitalId}/branches`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: branchName,
            branchCode,
            address: branchAddress,
            city: branchCity,
            state: branchState,
            postalCode: branchPin,
            contactPhone: branchPhone,
          }),
        },
        token,
      );
      setBranchName('');
      setBranchCode('');
      setNotice('Hospital branch created.');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create branch');
    }
  }

  async function handleAddHoliday(event: FormEvent): Promise<void> {
    event.preventDefault();
    const token = await getIdToken();
    if (!token || !hospitalId || !selectedBranchId) return;
    setError(null);
    try {
      await apiRequestJson(
        `/hospitals/${hospitalId}/branches/${selectedBranchId}/holidays`,
        {
          method: 'POST',
          body: JSON.stringify({ holidayDate, name: holidayName, isFullDay: true }),
        },
        token,
      );
      setHolidayDate('');
      setHolidayName('');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add branch holiday');
    }
  }

  async function handleCreateDepartment(event: FormEvent): Promise<void> {
    event.preventDefault();
    const token = await getIdToken();
    if (!token || !hospitalId) return;
    setError(null);
    try {
      await apiRequestJson(
        `/hospitals/${hospitalId}/departments`,
        {
          method: 'POST',
          body: JSON.stringify({
            catalogDepartmentId: deptCatalogId || null,
            code: deptCode.toUpperCase(),
            name: deptName,
            specialties: [],
          }),
        },
        token,
      );
      setDeptCode('');
      setDeptName('');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create hospital department');
    }
  }

  async function handleCreateDoctor(event: FormEvent): Promise<void> {
    event.preventDefault();
    const token = await getIdToken();
    if (!token || !hospitalId) return;
    setError(null);
    try {
      await apiRequestJson(
        `/hospitals/${hospitalId}/doctors`,
        {
          method: 'POST',
          body: JSON.stringify({
            fullName: docFullName,
            registrationNumber: docRegNo,
            contactEmail: docEmail,
            branchId: docBranchId || branches[0]?.id,
            hospitalDepartmentId: docDeptId || departments[0]?.id,
            consultationFeePaise: Number(docFeePaise),
          }),
        },
        token,
      );
      setDocFullName('');
      setDocRegNo('');
      setDocEmail('');
      setNotice('Doctor profile and branch consultation fee created.');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create doctor');
    }
  }

  async function handleAddSchedule(event: FormEvent): Promise<void> {
    event.preventDefault();
    const token = await getIdToken();
    if (!token || !hospitalId || !selectedAssignmentId) return;
    setError(null);
    try {
      await apiRequestJson(
        `/hospitals/${hospitalId}/doctors/assignments/${selectedAssignmentId}/schedules`,
        {
          method: 'POST',
          body: JSON.stringify({
            dayOfWeek: Number(schedDay),
            startTime: schedStart,
            endTime: schedEnd,
            breaks: [],
          }),
        },
        token,
      );
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create weekly schedule');
    }
  }

  async function handleAddException(event: FormEvent): Promise<void> {
    event.preventDefault();
    const token = await getIdToken();
    if (!token || !hospitalId || !selectedAssignmentId) return;
    setError(null);
    try {
      await apiRequestJson(
        `/hospitals/${hospitalId}/doctors/assignments/${selectedAssignmentId}/exceptions`,
        {
          method: 'POST',
          body: JSON.stringify({ exceptionDate: excDate, exceptionType: excType }),
        },
        token,
      );
      setExcDate('');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create schedule exception');
    }
  }

  async function handleInviteStaff(event: FormEvent): Promise<void> {
    event.preventDefault();
    const token = await getIdToken();
    if (!token || !hospitalId) return;
    setError(null);
    setIssuedInviteToken(null);
    try {
      const res = await apiRequestJson<{ oneTimeToken: string }>(
        `/hospitals/${hospitalId}/staff/invitations`,
        {
          method: 'POST',
          body: JSON.stringify({
            role: inviteRole,
            invitedEmail: inviteEmail.trim() || null,
            invitedPhoneNumber: invitePhone.trim() || null,
          }),
        },
        token,
      );
      setIssuedInviteToken(res.oneTimeToken);
      setInviteEmail('');
      setInvitePhone('');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to invite staff member');
    }
  }

  return (
    <div className="space-y-6">
      <section className="ms-glass-elevated border border-[#eda477]/45 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="ms-glass-pill border-[#eda477]/55 px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
              {activeMembership.role} • {activeMembership.hospitalName}
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">Hospital Management Console</h1>
          </div>

          {memberships.length > 1 && (
            <select
              value={hospitalId}
              onChange={(e) => void selectHospitalContext(e.target.value)}
              className="ms-glass-pill px-4 py-2 text-xs font-semibold outline-none"
            >
              {memberships.map((m) => (
                <option key={m.membershipId} value={m.hospitalId}>
                  {m.hospitalName} ({m.role})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              ['overview', 'Overview'],
              ['branches', 'Branches & Holidays'],
              ['departments', 'Departments'],
              ['doctors', 'Doctors'],
              ['schedules', 'Schedules'],
              ['staff', 'Staff'],
              ['fees', 'Fee Separation'],
              ...(isAdmin ? ([['audit', 'Audit Log']] as const) : []),
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === key ? 'bg-[#eda477] text-[#2a1e17]' : 'ms-glass-pill'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/10 p-3 text-xs font-medium"
          >
            {error}
          </div>
        )}
        {notice && (
          <div
            role="status"
            className="mt-4 rounded-2xl border border-emerald-600/35 bg-emerald-500/10 p-3 text-xs font-medium"
          >
            {notice}
          </div>
        )}
      </section>

      {tab === 'overview' && overview && (
        <section className="space-y-4">
          <div className="ms-glass-card flex flex-wrap items-center justify-between gap-3 p-5 text-xs">
            <div>
              <p className="text-base font-bold">{overview.hospital.name}</p>
              <p className="opacity-75">
                {overview.hospital.address}, {overview.hospital.city}
              </p>
            </div>
            <div className="flex gap-2">
              <StatusBadge status={overview.hospital.verificationStatus} />
              <StatusBadge status={overview.hospital.operationalStatus} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="ms-glass-card p-5">
              <p className="text-xs opacity-70">Active Branches</p>
              <p className="mt-2 text-3xl font-bold">{overview.counts.activeBranches}</p>
            </div>
            <div className="ms-glass-card p-5">
              <p className="text-xs opacity-70">Active Departments</p>
              <p className="mt-2 text-3xl font-bold">{overview.counts.activeDepartments}</p>
            </div>
            <div className="ms-glass-card p-5">
              <p className="text-xs opacity-70">Doctor Assignments</p>
              <p className="mt-2 text-3xl font-bold">{overview.counts.activeDoctorAssignments}</p>
            </div>
            <div className="ms-glass-card p-5">
              <p className="text-xs opacity-70">Active Schedules</p>
              <p className="mt-2 text-3xl font-bold">{overview.counts.activeSchedules}</p>
            </div>
          </div>
        </section>
      )}

      {tab === 'branches' && (
        <section className="space-y-5">
          <form
            onSubmit={(e) => void handleCreateBranch(e)}
            className="ms-glass-card space-y-3 p-6"
          >
            <h2 className="text-base font-bold">Add Hospital Branch</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                required
                placeholder="Branch Name"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
              />
              <input
                required
                placeholder="Branch Code (MAIN)"
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value)}
                className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
              />
              <input
                required
                placeholder="Contact Phone (+91...)"
                value={branchPhone}
                onChange={(e) => setBranchPhone(e.target.value)}
                className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
              />
              <input
                required
                placeholder="Address"
                value={branchAddress}
                onChange={(e) => setBranchAddress(e.target.value)}
                className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
              />
              <input
                required
                placeholder="City"
                value={branchCity}
                onChange={(e) => setBranchCity(e.target.value)}
                className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
              />
              <input
                required
                placeholder="State"
                value={branchState}
                onChange={(e) => setBranchState(e.target.value)}
                className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
              />
              <input
                required
                placeholder="PIN Code"
                value={branchPin}
                onChange={(e) => setBranchPin(e.target.value)}
                className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
              />
            </div>
            <button
              type="submit"
              className="cursor-pointer rounded-full bg-[#eda477] px-4 py-2 text-xs font-semibold text-[#2a1e17]"
            >
              Create Branch
            </button>
          </form>

          <div className="ms-glass-card p-6 text-xs">
            <h3 className="text-sm font-bold">Configured Branches &amp; Holidays</h3>
            {branches.length === 0 ? (
              <p className="mt-2 opacity-75">No branches added yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {branches.map((b) => (
                  <div
                    key={b.id}
                    className="ms-glass-pill flex flex-wrap items-center justify-between px-4 py-2.5"
                  >
                    <div>
                      <strong>{b.name}</strong> ({b.branchCode}) — {b.city} [{b.timezone}]
                    </div>
                    <StatusBadge status={b.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </div>
                ))}

                <form
                  onSubmit={(e) => void handleAddHoliday(e)}
                  className="mt-4 flex flex-wrap gap-2"
                >
                  <select
                    value={selectedBranchId}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    className="ms-glass-pill px-3 py-2 outline-none"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    type="date"
                    value={holidayDate}
                    onChange={(e) => setHolidayDate(e.target.value)}
                    className="ms-glass-pill px-3 py-2 outline-none"
                  />
                  <input
                    required
                    placeholder="Holiday Name"
                    value={holidayName}
                    onChange={(e) => setHolidayName(e.target.value)}
                    className="ms-glass-pill px-3 py-2 outline-none"
                  />
                  <button
                    type="submit"
                    className="cursor-pointer rounded-full bg-[#eda477] px-4 py-2 font-semibold text-[#2a1e17]"
                  >
                    Add Holiday
                  </button>
                </form>

                {holidays.length > 0 && (
                  <ul className="space-y-1">
                    {holidays.map((h) => (
                      <li key={h.id} className="opacity-80">
                        {h.holidayDate}: {h.name}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {tab === 'departments' && (
        <section className="ms-glass-card space-y-5 p-6 text-xs">
          <form
            onSubmit={(e) => void handleCreateDepartment(e)}
            className="grid gap-3 sm:grid-cols-4"
          >
            <select
              value={deptCatalogId}
              onChange={(e) => {
                setDeptCatalogId(e.target.value);
                const match = catalogDepts.find((c) => c.id === e.target.value);
                if (match) {
                  setDeptCode(match.code);
                  setDeptName(match.name);
                }
              }}
              className="ms-glass-pill px-3 py-2 outline-none"
            >
              <option value="">Custom Department</option>
              {catalogDepts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Code (CARDIO)"
              value={deptCode}
              onChange={(e) => setDeptCode(e.target.value)}
              className="ms-glass-pill px-3 py-2 outline-none"
            />
            <input
              required
              placeholder="Department Name"
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              className="ms-glass-pill px-3 py-2 outline-none"
            />
            <button
              type="submit"
              className="cursor-pointer rounded-full bg-[#eda477] px-4 py-2 font-semibold text-[#2a1e17]"
            >
              Add Department
            </button>
          </form>

          {departments.length === 0 ? (
            <p className="opacity-75">No hospital departments configured yet.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {departments.map((d) => (
                <div
                  key={d.id}
                  className="ms-glass-pill flex items-center justify-between px-4 py-2.5"
                >
                  <div>
                    <strong>{d.name}</strong> <span className="font-mono">({d.code})</span>
                  </div>
                  <StatusBadge status={d.status} />
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'doctors' && (
        <section className="space-y-5 text-xs">
          <form
            onSubmit={(e) => void handleCreateDoctor(e)}
            className="ms-glass-card space-y-3 p-6"
          >
            <h2 className="text-base font-bold">Add Doctor &amp; Branch Consultation Fee</h2>
            <p className="opacity-75">
              <code>consultationFeePaise</code> is collected separately by the hospital at visit.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                required
                placeholder="Doctor Full Name"
                value={docFullName}
                onChange={(e) => setDocFullName(e.target.value)}
                className="ms-glass-pill px-3 py-2 outline-none"
              />
              <input
                required
                placeholder="Medical Reg #"
                value={docRegNo}
                onChange={(e) => setDocRegNo(e.target.value)}
                className="ms-glass-pill px-3 py-2 outline-none"
              />
              <input
                required
                type="email"
                placeholder="Contact Email"
                value={docEmail}
                onChange={(e) => setDocEmail(e.target.value)}
                className="ms-glass-pill px-3 py-2 outline-none"
              />
              <select
                value={docBranchId || branches[0]?.id || ''}
                onChange={(e) => setDocBranchId(e.target.value)}
                className="ms-glass-pill px-3 py-2 outline-none"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <select
                value={docDeptId || departments[0]?.id || ''}
                onChange={(e) => setDocDeptId(e.target.value)}
                className="ms-glass-pill px-3 py-2 outline-none"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <input
                required
                type="number"
                min={0}
                placeholder="Consultation Fee (Paise)"
                value={docFeePaise}
                onChange={(e) => setDocFeePaise(e.target.value)}
                className="ms-glass-pill px-3 py-2 outline-none"
              />
            </div>
            <button
              type="submit"
              className="cursor-pointer rounded-full bg-[#eda477] px-4 py-2 font-semibold text-[#2a1e17]"
            >
              Add Doctor Assignment
            </button>
          </form>

          <div className="ms-glass-card p-6">
            <h3 className="text-sm font-bold">Doctor Branch Assignments</h3>
            {doctors.length === 0 ? (
              <p className="mt-2 opacity-75">No doctors assigned yet.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {doctors.map((d) => (
                  <div
                    key={d.assignmentId}
                    className="ms-glass-pill flex flex-wrap items-center justify-between px-4 py-2.5"
                  >
                    <div>
                      <strong>{d.fullName}</strong> ({d.registrationNumber}) — {d.branchName} /{' '}
                      {d.departmentName}
                    </div>
                    <span className="font-mono font-bold">
                      Consultation: ₹{(d.consultationFeePaise / 100).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {tab === 'schedules' && (
        <section className="ms-glass-card space-y-5 p-6 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold">Weekly Schedules &amp; Leave Exceptions</h2>
            <select
              value={selectedAssignmentId}
              onChange={(e) => setSelectedAssignmentId(e.target.value)}
              className="ms-glass-pill px-3.5 py-2 outline-none"
            >
              {doctors.map((d) => (
                <option key={d.assignmentId} value={d.assignmentId}>
                  {d.fullName} — {d.branchName} ({d.branchTimezone})
                </option>
              ))}
            </select>
          </div>

          {!selectedAssignmentId ? (
            <p className="opacity-75">Assign a doctor to a branch first to configure schedules.</p>
          ) : (
            <>
              <form onSubmit={(e) => void handleAddSchedule(e)} className="flex flex-wrap gap-2">
                <select
                  value={schedDay}
                  onChange={(e) => setSchedDay(e.target.value)}
                  className="ms-glass-pill px-3 py-2 outline-none"
                >
                  {DAYS_OF_WEEK.map((day, idx) => (
                    <option key={day} value={idx}>
                      {day}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  value={schedStart}
                  onChange={(e) => setSchedStart(e.target.value)}
                  className="ms-glass-pill px-3 py-2 outline-none"
                />
                <input
                  type="time"
                  value={schedEnd}
                  onChange={(e) => setSchedEnd(e.target.value)}
                  className="ms-glass-pill px-3 py-2 outline-none"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-full bg-[#eda477] px-4 py-2 font-semibold text-[#2a1e17]"
                >
                  Add Weekly Shift
                </button>
              </form>

              <div className="space-y-2">
                {schedules.map((s) => (
                  <div key={s.id} className="ms-glass-pill flex justify-between px-4 py-2">
                    <span>
                      {DAYS_OF_WEEK[s.dayOfWeek]}: {s.startTime} – {s.endTime}
                    </span>
                    <StatusBadge status={s.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => void handleAddException(e)}
                className="flex flex-wrap gap-2 pt-3"
              >
                <input
                  required
                  type="date"
                  value={excDate}
                  onChange={(e) => setExcDate(e.target.value)}
                  className="ms-glass-pill px-3 py-2 outline-none"
                />
                <select
                  value={excType}
                  onChange={(e) =>
                    setExcType(e.target.value as 'LEAVE' | 'HOLIDAY' | 'UNAVAILABLE')
                  }
                  className="ms-glass-pill px-3 py-2 outline-none"
                >
                  <option value="LEAVE">LEAVE</option>
                  <option value="HOLIDAY">HOLIDAY</option>
                  <option value="UNAVAILABLE">UNAVAILABLE</option>
                </select>
                <button
                  type="submit"
                  className="ms-glass-pill cursor-pointer px-4 py-2 font-semibold"
                >
                  Add Leave / Exception
                </button>
              </form>

              {exceptions.length > 0 && (
                <ul className="space-y-1 opacity-80">
                  {exceptions.map((ex) => (
                    <li key={ex.id}>
                      {ex.exceptionDate} — {ex.exceptionType}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      )}

      {tab === 'staff' && (
        <section className="space-y-5 text-xs">
          {isAdmin ? (
            <form
              onSubmit={(e) => void handleInviteStaff(e)}
              className="ms-glass-card space-y-3 p-6"
            >
              <h2 className="text-base font-bold">Invite Hospital Staff</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as HospitalStaffRoleType)}
                  className="ms-glass-pill px-3 py-2 outline-none"
                >
                  {HOSPITAL_STAFF_ROLE_LIST.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="Staff Email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="ms-glass-pill px-3 py-2 outline-none"
                />
                <input
                  placeholder="Staff Phone (+91...)"
                  value={invitePhone}
                  onChange={(e) => setInvitePhone(e.target.value)}
                  className="ms-glass-pill px-3 py-2 outline-none"
                />
              </div>
              <button
                type="submit"
                className="cursor-pointer rounded-full bg-[#eda477] px-4 py-2 font-semibold text-[#2a1e17]"
              >
                Create Staff Invitation
              </button>
              {issuedInviteToken && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
                  <p className="font-semibold">One-Time Invitation Token (copy now):</p>
                  <p className="mt-1 break-all font-mono">{issuedInviteToken}</p>
                </div>
              )}
            </form>
          ) : (
            <div className="ms-glass-card p-4">
              <p className="font-semibold">
                Read-Only Staff Directory (Hospital Manager cannot grant or modify staff roles)
              </p>
            </div>
          )}

          <div className="ms-glass-card p-6">
            <h3 className="text-sm font-bold">Staff Memberships</h3>
            <div className="mt-3 space-y-2">
              {staff.map((s) => (
                <div
                  key={s.membershipId}
                  className="ms-glass-pill flex flex-wrap items-center justify-between px-4 py-2.5"
                >
                  <div>
                    <strong>{s.displayName}</strong> — {s.role}{' '}
                    {s.branchName ? `(${s.branchName})` : '(Hospital-wide)'}
                  </div>
                  <StatusBadge status={s.membershipStatus} />
                </div>
              ))}
            </div>
            {isAdmin && invitations.length > 0 && (
              <div className="mt-5">
                <h4 className="font-bold">Invitations History</h4>
                <div className="mt-2 space-y-1.5">
                  {invitations.map((inv) => (
                    <div key={inv.id} className="ms-glass-pill flex justify-between px-3 py-2">
                      <span>
                        {inv.role} — {inv.invitedEmail ?? inv.invitedPhoneNumber}
                      </span>
                      <StatusBadge status={inv.status} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {tab === 'fees' && feeData && (
        <section className="grid gap-5 md:grid-cols-2 text-xs">
          <div className="ms-glass-card p-6">
            <h2 className="text-base font-bold">MediSlot Token Booking Fee Policies</h2>
            <p className="mt-1 opacity-75">
              Configured by Platform Super Admin; collected by MediSlot only.
            </p>
            <div className="mt-4 space-y-2">
              {feeData.tokenBookingFeePolicies.length === 0 ? (
                <p className="opacity-75">No token booking fee policies configured.</p>
              ) : (
                feeData.tokenBookingFeePolicies.map((p) => (
                  <div key={p.id} className="ms-glass-pill flex justify-between px-4 py-2.5">
                    <span>{p.policyName}</span>
                    <strong className="font-mono">
                      ₹{(p.tokenBookingFeePaise / 100).toFixed(2)}
                    </strong>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="ms-glass-card p-6">
            <h2 className="text-base font-bold">Doctor Consultation Fees (Hospital Visit)</h2>
            <p className="mt-1 opacity-75">
              Collected separately by the hospital/doctor. Never added to MediSlot checkout.
            </p>
            <div className="mt-4 space-y-2">
              {feeData.doctorConsultationFees.length === 0 ? (
                <p className="opacity-75">No doctor consultation fees configured.</p>
              ) : (
                feeData.doctorConsultationFees.map((c) => (
                  <div
                    key={c.assignmentId}
                    className="ms-glass-pill flex justify-between px-4 py-2.5"
                  >
                    <span>
                      {c.doctorName} ({c.branchName})
                    </span>
                    <strong className="font-mono">
                      ₹{(c.consultationFeePaise / 100).toFixed(2)}
                    </strong>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      {tab === 'audit' && isAdmin && (
        <section className="ms-glass-card p-6 text-xs">
          <h2 className="text-base font-bold">Hospital Audit Trail</h2>
          {auditLogs.length === 0 ? (
            <p className="mt-3 opacity-75">No hospital audit events recorded yet.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {auditLogs.map((log) => (
                <div key={log.id} className="ms-glass-pill flex justify-between px-4 py-2">
                  <span className="font-mono font-bold">{log.action}</span>
                  <span className="opacity-70">{new Date(log.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
