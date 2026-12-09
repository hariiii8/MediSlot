import { useEffect, useState } from 'react';

import { useAuth } from '../auth/AuthContext';
import { useQueuePolling } from '../hooks/useQueuePolling';

interface PatientQueueEntry {
  id: string;
  appointmentId: string;
  bookingReference: string;
  tokenNumber: number;
  status: string;
  queuePosition: number;
}

interface AppointmentItem {
  id: string;
  bookingReference: string;
  patientName: string;
  hospitalName: string;
  branchName: string;
  doctorName: string;
  doctorSpecialization: string;
  appointmentDate: string;
  slotStartTime: string;
  slotEndTime: string;
  tokenNumber: number;
  status: string;
  tokenBookingFeePaise: number;
  qrPassToken: string | null;
  qrPassStatus: string | null;
}

export function AppointmentsPage() {
  const { getIdToken } = useAuth();
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [queueByAppointment, setQueueByAppointment] = useState<Record<string, PatientQueueEntry>>(
    {},
  );
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadMyQueue() {
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await fetch('/api/v1/queue/my', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await res.json();
      if (body.success && Array.isArray(body.data?.entries)) {
        const map: Record<string, PatientQueueEntry> = {};
        for (const entry of body.data.entries as PatientQueueEntry[]) {
          map[entry.appointmentId] = entry;
        }
        setQueueByAppointment(map);
        setLastRefreshed(new Date().toLocaleTimeString());
      }
    } catch {
      // Preserve last known queue state on transient network errors
    }
  }

  async function loadAppointments() {
    setLoading(true);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/v1/appointments', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const body = await res.json();
      if (body.success) setAppointments(body.data.appointments ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAppointments().catch(() => {});
    loadMyQueue().catch(() => {});
  }, [getIdToken]);

  useQueuePolling(loadMyQueue, appointments.length > 0, 4000);

  async function handleCancel(appointmentId: string) {
    const token = await getIdToken();
    const res = await fetch(`/api/v1/appointments/${appointmentId}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ reason: 'Cancelled by patient from portal' }),
    });
    if (res.ok) await loadAppointments();
  }

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <div className="rounded-3xl border border-amber-200/70 bg-gradient-to-r from-[#FFF6D9]/90 to-[#F5C5A9]/55 p-6 backdrop-blur-md">
        <h1 className="text-2xl font-bold text-[#3D2E22]">My Appointments &amp; QR Passes</h1>
        <p className="mt-1 text-sm text-[#5C4638]">
          View upcoming tokens, digital QR passes, and booking history.
          {lastRefreshed ? ` · Queue refreshed at ${lastRefreshed}` : ''}
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-[#5C4638]">Loading appointments...</p>
      ) : appointments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-amber-300 bg-white/75 p-8 text-center text-sm text-[#5C4638]">
          No appointments found.
        </div>
      ) : (
        <div className="space-y-4">
          {appointments.map((appt) => (
            <div
              key={appt.id}
              className="rounded-3xl border border-amber-200/70 bg-white/85 p-5 shadow-sm backdrop-blur-md"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-[#F8E7A2] px-2.5 py-0.5 text-xs font-bold text-[#3D2E22]">
                      Token #{appt.tokenNumber}
                    </span>
                    {queueByAppointment[appt.id] ? (
                      <span className="rounded-lg bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
                        Queue: {queueByAppointment[appt.id]!.status} (Pos{' '}
                        {queueByAppointment[appt.id]!.queuePosition})
                      </span>
                    ) : null}
                    <span className="text-xs font-semibold text-[#5C4638]">
                      {appt.bookingReference}
                    </span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                      {appt.status}
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-[#3D2E22]">
                    {appt.doctorName} ({appt.doctorSpecialization})
                  </h2>
                  <p className="text-sm text-[#5C4638]">
                    {appt.hospitalName} &middot; {appt.branchName}
                  </p>
                  <p className="mt-1 text-xs text-[#5C4638]/85">
                    {appt.appointmentDate} &middot; {appt.slotStartTime}–{appt.slotEndTime} &middot;
                    Patient: {appt.patientName}
                  </p>
                </div>

                <div className="space-y-2 text-left sm:text-right">
                  <p className="text-xs text-[#5C4638]">
                    Token Booking Fee (MediSlot):{' '}
                    <strong>₹{(appt.tokenBookingFeePaise / 100).toFixed(2)}</strong>
                  </p>
                  {appt.qrPassToken && appt.qrPassStatus === 'ACTIVE' && (
                    <div className="inline-block rounded-xl border border-amber-300 bg-[#FFF6D9] px-3 py-1.5 text-xs font-mono text-[#3D2E22]">
                      QR Pass: {appt.qrPassToken.slice(0, 18)}...
                    </div>
                  )}
                  {(appt.status === 'CONFIRMED' || appt.status === 'PENDING_PAYMENT') && (
                    <div>
                      <button
                        type="button"
                        onClick={() => handleCancel(appt.id)}
                        className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        Cancel Appointment
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
