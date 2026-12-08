import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';

interface AppointmentSummary {
  id: string;
  bookingReference: string;
  patientName: string;
  hospitalName: string;
  branchName: string;
  doctorName: string;
  appointmentDate: string;
  slotStartTime: string;
  tokenNumber: number;
  status: string;
  tokenBookingFeePaise: number;
  consultationFeePaise: number;
}

export function PatientDashboardPage() {
  const { getIdToken, profile } = useAuth();
  const [appointments, setAppointments] = useState<AppointmentSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getIdToken()
      .then((token) =>
        fetch('/api/v1/appointments', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }),
      )
      .then((res: Response) => res.json())
      .then((body: { success?: boolean; data?: { appointments?: AppointmentSummary[] } }) => {
        if (active && body.success) {
          setAppointments(body.data?.appointments ?? []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [getIdToken]);

  const upcoming = appointments.filter(
    (a) => a.status === 'CONFIRMED' || a.status === 'PENDING_PAYMENT',
  );

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <section className="rounded-3xl border border-amber-200/70 bg-gradient-to-br from-[#FFF6D9]/90 via-[#F8E7A2]/45 to-[#F5C5A9]/55 p-6 shadow-sm backdrop-blur-md">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-900/70">
              Patient Portal
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#3D2E22]">
              Welcome{profile?.email ? `, ${profile.email}` : ''}
            </h1>
            <p className="mt-1 text-sm text-[#5C4638]/85">
              Book verified hospital appointment tokens, manage family profiles, and access your
              digital QR pass.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/patient/discover"
              className="rounded-2xl bg-[#3D2E22] px-5 py-2.5 text-sm font-semibold text-[#FFF6D9] shadow-sm transition hover:bg-[#5C4638]"
            >
              Book Token
            </Link>
            <Link
              to="/patient/family"
              className="rounded-2xl border border-[#3D2E22]/20 bg-white/70 px-4 py-2.5 text-sm font-semibold text-[#3D2E22] backdrop-blur-sm transition hover:bg-white"
            >
              Family Profiles
            </Link>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-amber-200/60 bg-white/75 p-5 backdrop-blur-md">
          <p className="text-xs font-medium text-[#5C4638]/75">Upcoming Tokens</p>
          <p className="mt-2 text-3xl font-bold text-[#3D2E22]">{upcoming.length}</p>
        </div>
        <div className="rounded-2xl border border-amber-200/60 bg-white/75 p-5 backdrop-blur-md">
          <p className="text-xs font-medium text-[#5C4638]/75">Total Bookings</p>
          <p className="mt-2 text-3xl font-bold text-[#3D2E22]">{appointments.length}</p>
        </div>
        <div className="rounded-2xl border border-amber-200/60 bg-white/75 p-5 backdrop-blur-md">
          <p className="text-xs font-medium text-[#5C4638]/75">Fee Policy</p>
          <p className="mt-2 text-sm font-semibold text-[#3D2E22]">
            Token Fee (MediSlot) &amp; Consultation Fee (Hospital) kept separate
          </p>
        </div>
      </section>

      <section className="rounded-3xl border border-amber-200/60 bg-white/80 p-6 backdrop-blur-md">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#3D2E22]">Upcoming Appointments</h2>
          <Link
            to="/patient/appointments"
            className="text-sm font-semibold text-amber-900 hover:underline"
          >
            View all
          </Link>
        </div>

        {loading ? (
          <p className="mt-4 text-sm text-[#5C4638]/75">Loading appointments...</p>
        ) : upcoming.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-amber-300 bg-[#FFF6D9]/40 p-6 text-center">
            <p className="text-sm text-[#5C4638]">
              No upcoming appointments yet. Discover approved hospitals to reserve your token.
            </p>
            <Link
              to="/patient/discover"
              className="mt-3 inline-block rounded-xl bg-[#EDA477] px-4 py-2 text-sm font-semibold text-[#3D2E22]"
            >
              Explore Hospitals
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {upcoming.slice(0, 4).map((appt) => (
              <div
                key={appt.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200/70 bg-[#FFF6D9]/40 p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-[#F8E7A2] px-2.5 py-0.5 text-xs font-bold text-[#3D2E22]">
                      Token #{appt.tokenNumber}
                    </span>
                    <span className="text-xs font-semibold text-[#5C4638]">
                      {appt.bookingReference}
                    </span>
                  </div>
                  <p className="mt-1 font-semibold text-[#3D2E22]">
                    {appt.doctorName} &middot; {appt.hospitalName}
                  </p>
                  <p className="text-xs text-[#5C4638]/80">
                    {appt.branchName} &middot; {appt.appointmentDate} at {appt.slotStartTime}{' '}
                    &middot; Patient: {appt.patientName}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                    {appt.status}
                  </span>
                  <p className="mt-1 text-xs text-[#5C4638]/80">
                    Token Fee: ₹{(appt.tokenBookingFeePaise / 100).toFixed(2)} | Hospital
                    Consultation: ₹{(appt.consultationFeePaise / 100).toFixed(2)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
