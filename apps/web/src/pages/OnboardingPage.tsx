import { HOSPITAL_TYPES, type HospitalType } from '@medislot/shared';
import { useCallback, useEffect, useState, type FormEvent, type ReactElement } from 'react';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { apiRequestJson, type HospitalSummaryDto } from '../lib/api-client';

export function OnboardingPage(): ReactElement {
  const { getIdToken } = useAuth();
  const [applications, setApplications] = useState<HospitalSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [hospitalType, setHospitalType] = useState<HospitalType>('MULTI_SPECIALTY');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [repName, setRepName] = useState('');
  const [repDesignation, setRepDesignation] = useState('');
  const [repEmail, setRepEmail] = useState('');
  const [repPhone, setRepPhone] = useState('');
  const [docType, setDocType] = useState('CLINICAL_ESTABLISHMENT_LICENSE');
  const [docFileName, setDocFileName] = useState('');
  const [docUrl, setDocUrl] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');

  const loadMine = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getIdToken();
      if (!token) return;
      const rows = await apiRequestJson<HospitalSummaryDto[]>(
        '/onboarding/hospitals/mine',
        { method: 'GET' },
        token,
      );
      setApplications(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load hospital applications');
    } finally {
      setLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    void loadMine();
  }, [loadMine]);

  async function handleCreate(submitImmediately: boolean, event?: FormEvent): Promise<void> {
    event?.preventDefault();
    setError(null);
    setFeedback(null);

    const token = await getIdToken();
    if (!token) return;

    const supportingDocuments =
      docFileName.trim() && docUrl.trim()
        ? [
            {
              documentType: docType,
              fileName: docFileName.trim(),
              documentUrl: docUrl.trim(),
              uploadedAt: new Date().toISOString(),
            },
          ]
        : [];

    setSubmitting(true);
    try {
      await apiRequestJson<HospitalSummaryDto>(
        '/onboarding/hospitals',
        {
          method: 'POST',
          body: JSON.stringify({
            name,
            slug,
            registrationNumber,
            hospitalType,
            contactEmail,
            contactPhone,
            websiteUrl: websiteUrl.trim() || null,
            address,
            city,
            state: stateName,
            postalCode,
            country: 'India',
            authorizedRepresentative: {
              name: repName,
              designation: repDesignation,
              email: repEmail,
              phoneNumber: repPhone,
            },
            supportingDocuments,
            additionalNotes: additionalNotes.trim() || null,
            submitImmediately,
          }),
        },
        token,
      );
      setFeedback(
        submitImmediately
          ? 'Hospital application submitted for Platform Super Admin verification.'
          : 'Hospital application saved as DRAFT.',
      );
      setName('');
      setSlug('');
      setRegistrationNumber('');
      await loadMine();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save hospital application');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitDraft(hospitalId: string): Promise<void> {
    setError(null);
    setFeedback(null);
    const token = await getIdToken();
    if (!token) return;

    try {
      await apiRequestJson<HospitalSummaryDto>(
        `/onboarding/hospitals/${hospitalId}/submit`,
        { method: 'POST' },
        token,
      );
      setFeedback('Draft application submitted for Platform Super Admin review.');
      await loadMine();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit draft');
    }
  }

  return (
    <div className="space-y-6">
      <section className="ms-glass-elevated p-6">
        <span className="ms-glass-pill px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
          Hospital Onboarding Application
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight">Register a Hospital on MediSlot</h1>
        <p className="mt-1 text-xs opacity-80">
          Submitted applications enter <code>PENDING</code> verification. Only Platform Super Admin
          can approve and activate hospitals.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs font-medium"
          >
            {error}
          </div>
        )}
        {feedback && (
          <div
            role="status"
            className="mt-4 rounded-2xl border border-emerald-600/35 bg-emerald-500/10 p-3.5 text-xs font-medium"
          >
            {feedback}
          </div>
        )}

        <form onSubmit={(e) => void handleCreate(true, e)} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <input
              required
              placeholder="Official Hospital Name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slug) {
                  setSlug(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-|-$/g, ''),
                  );
                }
              }}
              className="ms-glass-card px-4 py-2.5 text-xs outline-none"
            />
            <input
              required
              placeholder="URL Slug (e.g. sunrise-heart-care)"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="ms-glass-card px-4 py-2.5 text-xs outline-none"
            />
            <input
              required
              placeholder="Registration / License Number"
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              className="ms-glass-card px-4 py-2.5 text-xs outline-none"
            />
            <select
              value={hospitalType}
              onChange={(e) => setHospitalType(e.target.value as HospitalType)}
              className="ms-glass-card px-4 py-2.5 text-xs outline-none"
            >
              {HOSPITAL_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            <input
              required
              type="email"
              placeholder="Contact Email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="ms-glass-card px-4 py-2.5 text-xs outline-none"
            />
            <input
              required
              placeholder="Contact Phone (+91...)"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="ms-glass-card px-4 py-2.5 text-xs outline-none"
            />
            <input
              placeholder="Website URL (optional)"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              className="ms-glass-card px-4 py-2.5 text-xs outline-none"
            />
            <input
              required
              placeholder="Registered Street Address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="ms-glass-card px-4 py-2.5 text-xs outline-none"
            />
            <input
              required
              placeholder="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="ms-glass-card px-4 py-2.5 text-xs outline-none"
            />
            <input
              required
              placeholder="State"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="ms-glass-card px-4 py-2.5 text-xs outline-none"
            />
            <input
              required
              placeholder="PIN Code"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              className="ms-glass-card px-4 py-2.5 text-xs outline-none"
            />
          </div>

          <div className="ms-glass-card p-4">
            <p className="text-xs font-bold">Primary Authorized Representative</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Representative Full Name"
                value={repName}
                onChange={(e) => setRepName(e.target.value)}
                className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
              />
              <input
                required
                placeholder="Designation (e.g. Medical Director)"
                value={repDesignation}
                onChange={(e) => setRepDesignation(e.target.value)}
                className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
              />
              <input
                required
                type="email"
                placeholder="Representative Email"
                value={repEmail}
                onChange={(e) => setRepEmail(e.target.value)}
                className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
              />
              <input
                required
                placeholder="Representative Phone (+91...)"
                value={repPhone}
                onChange={(e) => setRepPhone(e.target.value)}
                className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
              />
            </div>
          </div>

          <div className="ms-glass-card p-4">
            <p className="text-xs font-bold">Supporting Verification Document</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <input
                placeholder="Document Type"
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
              />
              <input
                placeholder="File Name (e.g. license.pdf)"
                value={docFileName}
                onChange={(e) => setDocFileName(e.target.value)}
                className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
              />
              <input
                placeholder="Document URL (https://...)"
                value={docUrl}
                onChange={(e) => setDocUrl(e.target.value)}
                className="ms-glass-pill px-3.5 py-2 text-xs outline-none"
              />
            </div>
            <textarea
              placeholder="Additional registration notes (optional)"
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
              rows={2}
              className="ms-glass-pill mt-3 w-full px-3.5 py-2 text-xs outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleCreate(false)}
              className="ms-glass-pill cursor-pointer px-4 py-2.5 text-xs font-semibold"
            >
              Save as Draft
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-2xl bg-[#eda477] px-5 py-2.5 text-xs font-semibold text-[#2a1e17] shadow-sm"
            >
              {submitting ? 'Submitting...' : 'Submit Application'}
            </button>
          </div>
        </form>
      </section>

      <section className="ms-glass-card p-6">
        <h2 className="text-base font-bold">My Hospital Applications</h2>
        {loading ? (
          <p className="mt-3 text-xs opacity-75">Loading applications...</p>
        ) : applications.length === 0 ? (
          <p className="mt-3 text-xs opacity-75">
            No hospital onboarding applications submitted from this account yet.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {applications.map((item) => (
              <div
                key={item.id}
                className="ms-glass-pill flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-bold">{item.name}</p>
                  <p className="opacity-75">
                    Reg: {item.registrationNumber} • {item.city}, {item.state}
                  </p>
                  {item.verificationReason && (
                    <p className="mt-1 text-[11px] opacity-85">Note: {item.verificationReason}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={item.applicationStatus} />
                  <StatusBadge status={item.verificationStatus} />
                  {item.applicationStatus === 'DRAFT' && (
                    <button
                      type="button"
                      onClick={() => void handleSubmitDraft(item.id)}
                      className="cursor-pointer rounded-full bg-[#eda477] px-3 py-1 font-semibold text-[#2a1e17]"
                    >
                      Submit
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
