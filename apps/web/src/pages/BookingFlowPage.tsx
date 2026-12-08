import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';

interface PatientProfile {
  id: string;
  fullName: string;
  relationshipToUser: string;
  isPrimaryProfile: boolean;
}

interface SlotItem {
  startTime: string;
  endTime: string;
  available: boolean;
}

export function BookingFlowPage() {
  const { getIdToken } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const hospitalId = params.get('hospitalId') ?? '';
  const branchId = params.get('branchId') ?? '';
  const hospitalDepartmentId = params.get('hospitalDepartmentId') ?? '';
  const doctorId = params.get('doctorId') ?? '';
  const doctorName = params.get('doctorName') ?? 'Doctor';
  const consultationFeePaise = Number(params.get('consultationFeePaise') ?? '0');

  const [profiles, setProfiles] = useState<PatientProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getIdToken()
      .then((token) =>
        fetch('/api/v1/patients/profiles', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }),
      )
      .then((r: Response) => r.json())
      .then((b: { success?: boolean; data?: { profiles?: PatientProfile[] } }) => {
        if (b.success && b.data?.profiles && b.data.profiles.length > 0) {
          setProfiles(b.data.profiles);
          setSelectedProfileId(b.data.profiles[0]!.id);
        }
      })
      .catch(() => {});
  }, [getIdToken]);

  useEffect(() => {
    if (!doctorId || !branchId || !date) return;
    getIdToken()
      .then((token) =>
        fetch(
          `/api/v1/discovery/doctors/${doctorId}/availability?branchId=${branchId}&date=${date}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          },
        ),
      )
      .then((r: Response) => r.json())
      .then((b: { success?: boolean; data?: { slots?: SlotItem[] } }) => {
        if (b.success) {
          setSlots(b.data?.slots ?? []);
          setSelectedSlot('');
        }
      })
      .catch(() => {});
  }, [getIdToken, doctorId, branchId, date]);

  async function handleConfirmBooking() {
    if (!selectedProfileId || !selectedSlot) return;
    setSubmitting(true);
    setError(null);
    try {
      const token = await getIdToken();
      const idempotencyKey = `book-${doctorId}-${date}-${selectedSlot}-${Date.now()}`;
      const res = await fetch('/api/v1/appointments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          patientProfileId: selectedProfileId,
          hospitalId,
          branchId,
          hospitalDepartmentId,
          doctorId,
          appointmentDate: date,
          slotStartTime: selectedSlot,
          idempotencyKey,
        }),
      });
      const body = await res.json();
      if (!res.ok || !body.success) {
        setError(body.error?.message ?? 'Failed to reserve appointment');
        return;
      }
      navigate('/patient/appointments');
    } catch {
      setError('Network error while reserving appointment');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-20 md:pb-6">
      <div className="rounded-3xl border border-amber-200/70 bg-gradient-to-r from-[#FFF6D9]/90 to-[#F5C5A9]/55 p-6 backdrop-blur-md">
        <h1 className="text-2xl font-bold text-[#3D2E22]">Reserve Appointment Token</h1>
        <p className="mt-1 text-sm text-[#5C4638]">Doctor: {doctorName}</p>
      </div>

      <div className="space-y-5 rounded-3xl border border-amber-200/70 bg-white/85 p-6 backdrop-blur-md">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-[#5C4638]">
            1. Select Patient / Family Member
          </label>
          <select
            value={selectedProfileId}
            onChange={(e) => setSelectedProfileId(e.target.value)}
            className="mt-2 w-full rounded-2xl border border-amber-300 bg-white px-4 py-2.5 text-sm text-[#3D2E22]"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName} ({p.relationshipToUser})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-[#5C4638]">
            2. Select Date
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-2 w-full rounded-2xl border border-amber-300 bg-white px-4 py-2.5 text-sm text-[#3D2E22]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-[#5C4638]">
            3. Available Time Slots
          </label>
          {slots.length === 0 ? (
            <p className="mt-2 text-sm text-[#5C4638]/75">No slots available for this date.</p>
          ) : (
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {slots.map((slot) => (
                <button
                  key={slot.startTime}
                  type="button"
                  disabled={!slot.available}
                  onClick={() => setSelectedSlot(slot.startTime)}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    !slot.available
                      ? 'cursor-not-allowed bg-stone-100 text-stone-400 line-through'
                      : selectedSlot === slot.startTime
                        ? 'bg-[#3D2E22] text-[#FFF6D9]'
                        : 'border border-amber-300 bg-[#FFF6D9]/60 text-[#3D2E22] hover:bg-[#F8E7A2]'
                  }`}
                >
                  {slot.startTime}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-amber-200 bg-[#FFF6D9]/60 p-4 text-sm">
          <p className="font-bold text-[#3D2E22]">Fee Breakdown (Strictly Separated)</p>
          <div className="mt-2 flex justify-between text-[#5C4638]">
            <span>MediSlot Token Booking Fee:</span>
            <span className="font-semibold">Calculated at confirmation</span>
          </div>
          <div className="mt-1 flex justify-between text-[#5C4638]">
            <span>Hospital Consultation Fee (Payable at Hospital):</span>
            <span className="font-semibold">₹{(consultationFeePaise / 100).toFixed(2)}</span>
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-red-50 px-4 py-2 text-xs font-semibold text-red-700">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={submitting || !selectedProfileId || !selectedSlot}
          onClick={handleConfirmBooking}
          className="w-full rounded-2xl bg-[#3D2E22] py-3 text-sm font-semibold text-[#FFF6D9] transition hover:bg-[#5C4638] disabled:opacity-50"
        >
          {submitting ? 'Reserving Token...' : 'Confirm Token Reservation'}
        </button>
      </div>
    </div>
  );
}
