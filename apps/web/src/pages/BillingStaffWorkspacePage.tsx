import { useState } from 'react';

import { useAuth } from '../auth/AuthContext';

export function BillingStaffWorkspacePage() {
  const { getIdToken, profile } = useAuth();
  const hospitalId = profile?.staffMemberships?.[0]?.hospitalId ?? '';
  const [appointmentId, setAppointmentId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'UPI' | 'CARD' | 'OTHER'>('CASH');
  const [result, setResult] = useState<string | null>(null);

  async function handleRecordConsultationFee(e: React.FormEvent) {
    e.preventDefault();
    if (!hospitalId || !appointmentId.trim()) return;
    const token = await getIdToken();
    const res = await fetch(`/api/v1/payments/hospitals/${hospitalId}/consultation-fee`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        appointmentId: appointmentId.trim(),
        paymentMethod,
      }),
    });
    const body = await res.json();
    setResult(
      body.success
        ? `Recorded hospital consultation fee receipt: ${body.data.record.receiptNumber}`
        : (body.error?.message ?? 'Failed to record consultation fee'),
    );
  }

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <section className="rounded-3xl border border-amber-200/70 bg-gradient-to-r from-[#FFF6D9]/90 to-[#F5C5A9]/55 p-6 backdrop-blur-md">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-900/70">
          Billing Staff Workspace
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#3D2E22]">
          Hospital Consultation Fee &amp; Reconciliation
        </h1>
        <p className="mt-1 text-sm text-[#5C4638]">
          Record hospital-collected consultation fees separately from MediSlot token booking fees.
        </p>
      </section>

      <form
        onSubmit={handleRecordConsultationFee}
        className="space-y-4 rounded-3xl border border-amber-200/70 bg-white/85 p-6 backdrop-blur-md"
      >
        <h2 className="text-lg font-bold text-[#3D2E22]">Record Hospital Consultation Fee</h2>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={appointmentId}
            onChange={(e) => setAppointmentId(e.target.value)}
            placeholder="Appointment UUID"
            className="flex-1 rounded-2xl border border-amber-300 bg-white px-4 py-2.5 text-sm text-[#3D2E22]"
          />
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as 'CASH' | 'UPI' | 'CARD' | 'OTHER')}
            className="rounded-2xl border border-amber-300 bg-white px-4 py-2.5 text-sm text-[#3D2E22]"
          >
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
            <option value="CARD">Card</option>
            <option value="OTHER">Other</option>
          </select>
          <button
            type="submit"
            className="rounded-2xl bg-[#3D2E22] px-5 py-2.5 text-sm font-semibold text-[#FFF6D9]"
          >
            Record Fee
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
