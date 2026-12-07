import { useCallback, useEffect, useState, type FormEvent, type ReactElement } from 'react';
import { useAuth } from '../auth/AuthContext';
import { GlassModal } from '../components/GlassModal';
import { StatusBadge } from '../components/StatusBadge';
import {
  apiRequestJson,
  type AuditLogDto,
  type CatalogDepartmentDto,
  type HospitalSummaryDto,
  type TokenFeePolicyDto,
} from '../lib/api-client';

type AdminTab = 'overview' | 'hospitals' | 'catalog' | 'fees' | 'audit';

interface PlatformOverviewDto {
  readonly hospitalCounts: Record<'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED', number>;
  readonly totalHospitals: number;
  readonly totalBranches: number;
  readonly totalCatalogDepartments: number;
  readonly totalDoctors: number;
  readonly totalTokenFeePolicies: number;
  readonly recentAuditEvents: ReadonlyArray<AuditLogDto>;
}

interface HospitalDetailDto {
  readonly hospital: HospitalSummaryDto;
  readonly verificationHistory: ReadonlyArray<{
    readonly id: string;
    readonly fromStatus: string;
    readonly toStatus: string;
    readonly reason: string | null;
    readonly createdAt: string;
  }>;
  readonly hospitalAdmins: ReadonlyArray<{
    readonly membershipId: string;
    readonly displayName: string;
    readonly email: string | null;
    readonly phoneNumber: string | null;
    readonly membershipStatus: string;
  }>;
}

export function SuperAdminPage(): ReactElement {
  const { getIdToken } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<PlatformOverviewDto | null>(null);
  const [hospitals, setHospitals] = useState<HospitalSummaryDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDetail, setSelectedDetail] = useState<HospitalDetailDto | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminMode, setAdminMode] = useState<'DIRECT_OR_PREPROVISION' | 'INVITATION'>('INVITATION');
  const [provisionedToken, setProvisionedToken] = useState<string | null>(null);

  const [catalog, setCatalog] = useState<CatalogDepartmentDto[]>([]);
  const [catCode, setCatCode] = useState('');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  const [policies, setPolicies] = useState<TokenFeePolicyDto[]>([]);
  const [policyName, setPolicyName] = useState('');
  const [policyFeePaise, setPolicyFeePaise] = useState('3000');
  const [policyHospitalId, setPolicyHospitalId] = useState('');

  const [auditLogs, setAuditLogs] = useState<AuditLogDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    const token = await getIdToken();
    if (!token) return;

    try {
      if (activeTab === 'overview') {
        const data = await apiRequestJson<PlatformOverviewDto>(
          '/admin/overview',
          { method: 'GET' },
          token,
        );
        setOverview(data);
      } else if (activeTab === 'hospitals') {
        const params = new URLSearchParams();
        if (statusFilter) params.set('verificationStatus', statusFilter);
        if (searchQuery.trim()) params.set('search', searchQuery.trim());
        const data = await apiRequestJson<HospitalSummaryDto[]>(
          `/admin/hospitals?${params.toString()}`,
          { method: 'GET' },
          token,
        );
        setHospitals(data);
      } else if (activeTab === 'catalog') {
        const data = await apiRequestJson<CatalogDepartmentDto[]>(
          '/admin/department-catalog',
          { method: 'GET' },
          token,
        );
        setCatalog(data);
      } else if (activeTab === 'fees') {
        const [feeRows, hospRows] = await Promise.all([
          apiRequestJson<TokenFeePolicyDto[]>(
            '/admin/token-fee-policies',
            { method: 'GET' },
            token,
          ),
          apiRequestJson<HospitalSummaryDto[]>('/admin/hospitals', { method: 'GET' }, token),
        ]);
        setPolicies(feeRows);
        setHospitals(hospRows);
      } else if (activeTab === 'audit') {
        const data = await apiRequestJson<AuditLogDto[]>(
          '/admin/audit-logs',
          { method: 'GET' },
          token,
        );
        setAuditLogs(data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Platform Super Admin data');
    }
  }, [activeTab, getIdToken, searchQuery, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function openHospitalDetail(hospitalId: string): Promise<void> {
    const token = await getIdToken();
    if (!token) return;
    setProvisionedToken(null);
    setDecisionReason('');
    try {
      const detail = await apiRequestJson<HospitalDetailDto>(
        `/admin/hospitals/${hospitalId}`,
        { method: 'GET' },
        token,
      );
      setSelectedDetail(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load hospital details');
    }
  }

  async function handleVerifyDecision(
    action: 'approve' | 'reject' | 'suspend' | 'reactivate',
  ): Promise<void> {
    if (!selectedDetail) return;
    const token = await getIdToken();
    if (!token) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequestJson(
        `/admin/hospitals/${selectedDetail.hospital.id}/${action}`,
        {
          method: 'POST',
          body: JSON.stringify({
            reason: decisionReason.trim() || `Platform Super Admin ${action}`,
            activateOperations: true,
          }),
        },
        token,
      );
      setNotice(`Hospital ${action} action completed.`);
      await openHospitalDetail(selectedDetail.hospital.id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} hospital`);
    }
  }

  async function handleProvisionAdmin(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!selectedDetail) return;
    const token = await getIdToken();
    if (!token) return;
    setError(null);
    setProvisionedToken(null);

    try {
      const res = await apiRequestJson<{
        mode: string;
        oneTimeToken?: string;
        membershipId?: string;
      }>(
        `/admin/hospitals/${selectedDetail.hospital.id}/provision-admin`,
        {
          method: 'POST',
          body: JSON.stringify({
            mode: adminMode,
            email: adminEmail.trim() || null,
            phoneNumber: adminPhone.trim() || null,
          }),
        },
        token,
      );
      if (res.oneTimeToken) {
        setProvisionedToken(res.oneTimeToken);
      }
      setNotice('Hospital Admin provisioned cleanly.');
      setAdminEmail('');
      setAdminPhone('');
      await openHospitalDetail(selectedDetail.hospital.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to provision Hospital Admin');
    }
  }

  async function handleCreateCatalog(event: FormEvent): Promise<void> {
    event.preventDefault();
    const token = await getIdToken();
    if (!token) return;
    setError(null);
    try {
      await apiRequestJson(
        '/admin/department-catalog',
        {
          method: 'POST',
          body: JSON.stringify({
            code: catCode.toUpperCase(),
            name: catName,
            description: catDesc || null,
            defaultSpecialties: [],
          }),
        },
        token,
      );
      setCatCode('');
      setCatName('');
      setCatDesc('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create catalog department');
    }
  }

  async function handleCreatePolicy(event: FormEvent): Promise<void> {
    event.preventDefault();
    const token = await getIdToken();
    if (!token) return;
    setError(null);
    try {
      await apiRequestJson(
        '/admin/token-fee-policies',
        {
          method: 'POST',
          body: JSON.stringify({
            hospitalId: policyHospitalId || null,
            policyName,
            tokenBookingFeePaise: Number(policyFeePaise),
            currency: 'INR',
            isActive: true,
          }),
        },
        token,
      );
      setPolicyName('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create token booking fee policy');
    }
  }

  return (
    <div className="space-y-6">
      <section className="ms-glass-elevated border border-[#f8e7a2]/45 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="ms-glass-pill border-[#f8e7a2]/60 px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
              Platform Super Admin Console
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">
              Hospital Verification &amp; Platform Governance
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['overview', 'Overview'],
                ['hospitals', 'Verification Queue'],
                ['catalog', 'Dept Catalog'],
                ['fees', 'Token Fee Policies'],
                ['audit', 'Audit Trail'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  activeTab === key ? 'bg-[#f8e7a2] text-[#2a1e17]' : 'ms-glass-pill'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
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

      {activeTab === 'overview' && overview && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="ms-glass-card p-5">
            <p className="text-xs opacity-70">Pending Verification</p>
            <p className="mt-2 text-3xl font-bold">{overview.hospitalCounts.PENDING}</p>
          </div>
          <div className="ms-glass-card p-5">
            <p className="text-xs opacity-70">Approved Hospitals</p>
            <p className="mt-2 text-3xl font-bold">{overview.hospitalCounts.APPROVED}</p>
          </div>
          <div className="ms-glass-card p-5">
            <p className="text-xs opacity-70">Branches Registered</p>
            <p className="mt-2 text-3xl font-bold">{overview.totalBranches}</p>
          </div>
          <div className="ms-glass-card p-5">
            <p className="text-xs opacity-70">Token Fee Policies</p>
            <p className="mt-2 text-3xl font-bold">{overview.totalTokenFeePolicies}</p>
          </div>
        </section>
      )}

      {activeTab === 'hospitals' && (
        <section className="ms-glass-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              placeholder="Search hospital name, city, or registration #"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="ms-glass-pill w-full max-w-sm px-4 py-2 text-xs outline-none"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="ms-glass-pill px-4 py-2 text-xs outline-none"
            >
              <option value="">All Verification States</option>
              <option value="PENDING">PENDING</option>
              <option value="APPROVED">APPROVED</option>
              <option value="REJECTED">REJECTED</option>
              <option value="SUSPENDED">SUSPENDED</option>
            </select>
          </div>

          {hospitals.length === 0 ? (
            <p className="mt-5 text-xs opacity-75">
              No hospital applications match the current filters.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-black/10 opacity-70">
                  <tr>
                    <th className="py-2 pr-3">Hospital</th>
                    <th className="py-2 pr-3">Reg #</th>
                    <th className="py-2 pr-3">Application</th>
                    <th className="py-2 pr-3">Verification</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10">
                  {hospitals.map((h) => (
                    <tr key={h.id}>
                      <td className="py-3 pr-3 font-semibold">
                        {h.name}
                        <span className="block text-[11px] font-normal opacity-70">
                          {h.city}, {h.state}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-mono">{h.registrationNumber}</td>
                      <td className="py-3 pr-3">
                        <StatusBadge status={h.applicationStatus} />
                      </td>
                      <td className="py-3 pr-3">
                        <StatusBadge status={h.verificationStatus} />
                      </td>
                      <td className="py-3">
                        <button
                          type="button"
                          onClick={() => void openHospitalDetail(h.id)}
                          className="ms-glass-pill cursor-pointer px-3 py-1 font-semibold"
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'catalog' && (
        <section className="ms-glass-card space-y-5 p-6">
          <form onSubmit={(e) => void handleCreateCatalog(e)} className="grid gap-3 sm:grid-cols-4">
            <input
              required
              placeholder="Code (CARDIOLOGY)"
              value={catCode}
              onChange={(e) => setCatCode(e.target.value)}
              className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
            />
            <input
              required
              placeholder="Canonical Name"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
            />
            <input
              placeholder="Description"
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
            />
            <button
              type="submit"
              className="cursor-pointer rounded-full bg-[#f8e7a2] px-4 py-2 text-xs font-semibold text-[#2a1e17]"
            >
              Add Catalog Dept
            </button>
          </form>

          {catalog.length === 0 ? (
            <p className="text-xs opacity-75">No canonical departments configured yet.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {catalog.map((c) => (
                <div key={c.id} className="ms-glass-pill px-4 py-3 text-xs">
                  <p className="font-bold">
                    {c.name} <span className="font-mono opacity-65">({c.code})</span>
                  </p>
                  {c.description && <p className="mt-1 opacity-75">{c.description}</p>}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === 'fees' && (
        <section className="ms-glass-card space-y-5 p-6">
          <div>
            <h2 className="text-base font-bold">MediSlot Token Booking Fee Policies</h2>
            <p className="mt-1 text-xs opacity-75">
              These policies govern <code>tokenBookingFeePaise</code> collected by MediSlot only —
              completely separate from doctor <code>consultationFeePaise</code>.
            </p>
          </div>

          <form onSubmit={(e) => void handleCreatePolicy(e)} className="grid gap-3 sm:grid-cols-4">
            <input
              required
              placeholder="Policy Name"
              value={policyName}
              onChange={(e) => setPolicyName(e.target.value)}
              className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
            />
            <input
              required
              type="number"
              min={0}
              placeholder="Token Fee (Paise)"
              value={policyFeePaise}
              onChange={(e) => setPolicyFeePaise(e.target.value)}
              className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
            />
            <select
              value={policyHospitalId}
              onChange={(e) => setPolicyHospitalId(e.target.value)}
              className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
            >
              <option value="">Platform-Wide Default</option>
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="cursor-pointer rounded-full bg-[#f8e7a2] px-4 py-2 text-xs font-semibold text-[#2a1e17]"
            >
              Save Policy
            </button>
          </form>

          {policies.length === 0 ? (
            <p className="text-xs opacity-75">No token booking fee policies configured yet.</p>
          ) : (
            <div className="space-y-2">
              {policies.map((p) => (
                <div
                  key={p.id}
                  className="ms-glass-pill flex items-center justify-between px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-bold">{p.policyName}</p>
                    <p className="opacity-75">
                      {p.hospitalId ? `Hospital ID: ${p.hospitalId}` : 'Platform Default'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-bold">
                      ₹{(p.tokenBookingFeePaise / 100).toFixed(2)} ({p.tokenBookingFeePaise} paise)
                    </p>
                    <StatusBadge status={p.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === 'audit' && (
        <section className="ms-glass-card p-6">
          <h2 className="text-base font-bold">Platform Audit Trail</h2>
          {auditLogs.length === 0 ? (
            <p className="mt-3 text-xs opacity-75">No audit events recorded yet.</p>
          ) : (
            <div className="mt-4 space-y-2 text-xs">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="ms-glass-pill flex flex-wrap justify-between px-4 py-2.5"
                >
                  <div>
                    <span className="font-mono font-bold">{log.action}</span>{' '}
                    <span className="opacity-75">
                      on {log.resourceType} ({log.resourceId})
                    </span>
                  </div>
                  <span className="opacity-65">{new Date(log.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <GlassModal
        isOpen={Boolean(selectedDetail)}
        title={selectedDetail?.hospital.name ?? 'Hospital Review'}
        subtitle={
          selectedDetail
            ? `Reg: ${selectedDetail.hospital.registrationNumber} • ${selectedDetail.hospital.city}, ${selectedDetail.hospital.state}`
            : undefined
        }
        onClose={() => setSelectedDetail(null)}
      >
        {selectedDetail && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={selectedDetail.hospital.applicationStatus} />
              <StatusBadge status={selectedDetail.hospital.verificationStatus} />
              <StatusBadge status={selectedDetail.hospital.operationalStatus} />
            </div>

            <div className="ms-glass-card p-3.5">
              <p className="font-bold">Authorized Representative &amp; Supporting Documents</p>
              <p className="mt-1">
                {selectedDetail.hospital.authorizedRepresentative.name} (
                {selectedDetail.hospital.authorizedRepresentative.designation}) —{' '}
                {selectedDetail.hospital.authorizedRepresentative.email}
              </p>
              <ul className="mt-2 list-disc pl-4 opacity-80">
                {selectedDetail.hospital.supportingDocuments.length === 0 ? (
                  <li>No supporting documents attached.</li>
                ) : (
                  selectedDetail.hospital.supportingDocuments.map((doc, idx) => (
                    <li key={idx}>
                      {doc.documentType}: {doc.fileName}
                    </li>
                  ))
                )}
              </ul>
            </div>

            <div className="space-y-2">
              <input
                placeholder="Mandatory verification/suspension reason"
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                className="ms-glass-pill w-full px-3.5 py-2 outline-none"
              />
              <div className="flex flex-wrap gap-2">
                {selectedDetail.hospital.verificationStatus === 'PENDING' && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleVerifyDecision('approve')}
                      className="cursor-pointer rounded-full bg-emerald-600 px-4 py-1.5 font-semibold text-white"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleVerifyDecision('reject')}
                      className="cursor-pointer rounded-full bg-red-600 px-4 py-1.5 font-semibold text-white"
                    >
                      Reject
                    </button>
                  </>
                )}
                {selectedDetail.hospital.verificationStatus === 'APPROVED' && (
                  <button
                    type="button"
                    onClick={() => void handleVerifyDecision('suspend')}
                    className="cursor-pointer rounded-full bg-red-600 px-4 py-1.5 font-semibold text-white"
                  >
                    Suspend
                  </button>
                )}
                {selectedDetail.hospital.verificationStatus === 'SUSPENDED' && (
                  <button
                    type="button"
                    onClick={() => void handleVerifyDecision('reactivate')}
                    className="cursor-pointer rounded-full bg-emerald-600 px-4 py-1.5 font-semibold text-white"
                  >
                    Reactivate
                  </button>
                )}
              </div>
            </div>

            {selectedDetail.hospital.verificationStatus === 'APPROVED' && (
              <form
                onSubmit={(e) => void handleProvisionAdmin(e)}
                className="ms-glass-card space-y-3 p-4"
              >
                <p className="font-bold">Provision Initial Hospital Admin</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <select
                    value={adminMode}
                    onChange={(e) =>
                      setAdminMode(e.target.value as 'DIRECT_OR_PREPROVISION' | 'INVITATION')
                    }
                    className="ms-glass-pill px-3 py-2 outline-none"
                  >
                    <option value="INVITATION">One-Time Invitation Token</option>
                    <option value="DIRECT_OR_PREPROVISION">Direct / Pre-Provision User</option>
                  </select>
                  <input
                    placeholder="Admin Email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    className="ms-glass-pill px-3 py-2 outline-none"
                  />
                  <input
                    placeholder="Admin Phone (+91...)"
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    className="ms-glass-pill px-3 py-2 outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="cursor-pointer rounded-full bg-[#eda477] px-4 py-1.5 font-semibold text-[#2a1e17]"
                >
                  Provision HOSPITAL_ADMIN
                </button>
                {provisionedToken && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
                    <p className="font-semibold">
                      One-Time Invitation Token (copy now — shown once):
                    </p>
                    <p className="mt-1 break-all font-mono">{provisionedToken}</p>
                  </div>
                )}
              </form>
            )}

            <div>
              <p className="font-bold">Verification History</p>
              {selectedDetail.verificationHistory.length === 0 ? (
                <p className="mt-1 opacity-75">No verification transitions recorded yet.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {selectedDetail.verificationHistory.map((ev) => (
                    <li key={ev.id} className="ms-glass-pill px-3 py-2">
                      {ev.fromStatus} → <strong>{ev.toStatus}</strong>{' '}
                      {ev.reason ? `— ${ev.reason}` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </GlassModal>
    </div>
  );
}
