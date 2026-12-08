import { useEffect, useState } from 'react';

import { useAuth } from '../auth/AuthContext';

interface HospitalAnalytics {
  branches: number;
  departments: number;
  staff: number;
  appointments: {
    total: number;
    confirmed: number;
    completed: number;
    cancelled: number;
  };
  queue: {
    waiting: number;
    serving: number;
    completed: number;
  };
  hospitalCollectedConsultationFeePaise: number;
}

export function HospitalManagerWorkspacePage() {
  const { getIdToken, profile } = useAuth();
  const hospitalId = profile?.staffMemberships?.[0]?.hospitalId ?? '';
  const [analytics, setAnalytics] = useState<HospitalAnalytics | null>(null);

  useEffect(() => {
    if (!hospitalId) return;
    let active = true;
    getIdToken()
      .then((token) =>
        fetch(`/api/v1/hospitals/${hospitalId}/analytics`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }),
      )
      .then((r: Response) => r.json())
      .then((b: { success?: boolean; data?: HospitalAnalytics }) => {
        if (active && b.success && b.data) setAnalytics(b.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [getIdToken, hospitalId]);

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <section className="rounded-3xl border border-amber-200/70 bg-gradient-to-br from-[#FFF6D9]/90 via-[#F8E7A2]/45 to-[#F5C5A9]/55 p-6 shadow-sm backdrop-blur-md">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-900/70">
          Hospital Manager Workspace
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#3D2E22]">
          Operational Overview &amp; Branch Performance
        </h1>
        <p className="mt-1 text-sm text-[#5C4638]/85">
          Monitor branch activity, queue throughput, staff coordination, and hospital-collected
          consultation fees.
        </p>
      </section>

      {analytics ? (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-amber-200/60 bg-white/80 p-5 backdrop-blur-md">
            <p className="text-xs text-[#5C4638]/75">Branches / Departments</p>
            <p className="mt-2 text-2xl font-bold text-[#3D2E22]">
              {analytics.branches} / {analytics.departments}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200/60 bg-white/80 p-5 backdrop-blur-md">
            <p className="text-xs text-[#5C4638]/75">Total Appointments</p>
            <p className="mt-2 text-2xl font-bold text-[#3D2E22]">{analytics.appointments.total}</p>
          </div>
          <div className="rounded-2xl border border-amber-200/60 bg-white/80 p-5 backdrop-blur-md">
            <p className="text-xs text-[#5C4638]/75">Live Queue (Waiting / Serving)</p>
            <p className="mt-2 text-2xl font-bold text-[#3D2E22]">
              {analytics.queue.waiting} / {analytics.queue.serving}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200/60 bg-white/80 p-5 backdrop-blur-md">
            <p className="text-xs text-[#5C4638]/75">
              Hospital Consultation Fees (Separate from MediSlot)
            </p>
            <p className="mt-2 text-2xl font-bold text-[#3D2E22]">
              ₹{(analytics.hospitalCollectedConsultationFeePaise / 100).toFixed(2)}
            </p>
          </div>
        </section>
      ) : (
        <div className="rounded-2xl border border-dashed border-amber-300 bg-white/75 p-6 text-sm text-[#5C4638]">
          Select an active hospital context to view operational analytics.
        </div>
      )}
    </div>
  );
}
