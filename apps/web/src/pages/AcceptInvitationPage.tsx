import { useState, type FormEvent, type ReactElement } from 'react';
import { useAuth } from '../auth/AuthContext';
import { apiRequestJson } from '../lib/api-client';

interface AcceptResponse {
  readonly hospitalId: string;
  readonly hospitalName: string;
  readonly role: string;
  readonly branchId: string | null;
}

export function AcceptInvitationPage(): ReactElement {
  const { getIdToken, refreshProfile } = useAuth();
  const [tokenInput, setTokenInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<AcceptResponse | null>(null);

  async function handleAccept(event: FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    setAccepted(null);
    const idToken = await getIdToken();
    if (!idToken) return;

    setSubmitting(true);
    try {
      const result = await apiRequestJson<AcceptResponse>(
        '/invitations/accept',
        {
          method: 'POST',
          body: JSON.stringify({ invitationToken: tokenInput.trim() }),
        },
        idToken,
      );
      setAccepted(result);
      setTokenInput('');
      await refreshProfile(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept invitation');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="ms-glass-elevated p-6">
      <span className="ms-glass-pill px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
        Staff &amp; Admin Provisioning
      </span>
      <h1 className="mt-3 text-2xl font-bold tracking-tight">Accept Hospital Invitation</h1>
      <p className="mt-1 text-xs opacity-80">
        Paste the one-time provisioning token issued for your verified email or mobile number.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs font-medium"
        >
          {error}
        </div>
      )}

      {accepted && (
        <div
          role="status"
          className="mt-4 rounded-2xl border border-emerald-600/35 bg-emerald-500/10 p-3.5 text-xs font-medium"
        >
          Accepted role <strong>{accepted.role}</strong> at <strong>{accepted.hospitalName}</strong>
          . Your verified memberships have been refreshed.
        </div>
      )}

      <form onSubmit={(e) => void handleAccept(e)} className="mt-5 space-y-4">
        <input
          required
          placeholder="Paste one-time invitation token"
          value={tokenInput}
          onChange={(e) => setTokenInput(e.target.value)}
          className="ms-glass-card w-full px-4 py-2.5 font-mono text-xs outline-none"
        />
        <button
          type="submit"
          disabled={submitting}
          className="cursor-pointer rounded-2xl bg-[#eda477] px-5 py-2.5 text-xs font-semibold text-[#2a1e17]"
        >
          {submitting ? 'Verifying Invitation...' : 'Accept Invitation'}
        </button>
      </form>
    </section>
  );
}
