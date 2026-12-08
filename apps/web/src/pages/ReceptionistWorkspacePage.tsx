import { useState } from 'react';

import { useAuth } from '../auth/AuthContext';

export function ReceptionistWorkspacePage() {
  const { getIdToken } = useAuth();
  const [passToken, setPassToken] = useState('');
  const [result, setResult] = useState<string | null>(null);

  async function handleVerifyQr(e: React.FormEvent) {
    e.preventDefault();
    if (!passToken.trim()) return;
    const token = await getIdToken();
    const res = await fetch('/api/v1/appointments/qr/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ passToken: passToken.trim() }),
    });
    const body = await res.json();
    setResult(
      body.data?.valid
        ? `Valid Pass: ${body.data.bookingReference} (Token #${body.data.tokenNumber})`
        : `Invalid: ${body.data?.reason ?? 'Verification failed'}`,
    );
  }

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <section className="rounded-3xl border border-amber-200/70 bg-gradient-to-r from-[#FFF6D9]/90 to-[#F5C5A9]/55 p-6 backdrop-blur-md">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-900/70">
          Receptionist Workspace
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#3D2E22]">QR Check-In &amp; Walk-In Desk</h1>
      </section>

      <form
        onSubmit={handleVerifyQr}
        className="space-y-4 rounded-3xl border border-amber-200/70 bg-white/85 p-6 backdrop-blur-md"
      >
        <h2 className="text-lg font-bold text-[#3D2E22]">Verify Patient QR Pass</h2>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={passToken}
            onChange={(e) => setPassToken(e.target.value)}
            placeholder="Scan or paste MSQR_... token"
            className="flex-1 rounded-2xl border border-amber-300 bg-white px-4 py-2.5 text-sm text-[#3D2E22]"
          />
          <button
            type="submit"
            className="rounded-2xl bg-[#3D2E22] px-5 py-2.5 text-sm font-semibold text-[#FFF6D9]"
          >
            Verify &amp; Check In
          </button>
        </div>
        {result && (
          <p className="rounded-xl bg-[#FFF6D9] px-4 py-2 text-xs font-semibold text-[#3D2E22]">
            {result}
          </p>
        )}
      </form>
    </div>
  );
}
