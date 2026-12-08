import { useState } from 'react';

import { useAuth } from '../auth/AuthContext';

export function DoctorWorkspacePage() {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState<'queue' | 'appointments' | 'schedule'>('queue');

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <section className="rounded-3xl border border-amber-200/70 bg-gradient-to-br from-[#FFF6D9]/90 via-[#F8E7A2]/45 to-[#F5C5A9]/55 p-6 shadow-sm backdrop-blur-md">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-900/70">
          Doctor Workspace
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#3D2E22]">Consultation &amp; Queue Control</h1>
        <p className="mt-1 text-sm text-[#5C4638]/85">
          Signed in as {profile?.email ?? 'Doctor'}. Manage today&apos;s queue, call next tokens,
          and complete consultations.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {(['queue', 'appointments', 'schedule'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`rounded-2xl px-4 py-2 text-xs font-semibold capitalize transition ${
                activeTab === tab
                  ? 'bg-[#3D2E22] text-[#FFF6D9]'
                  : 'border border-amber-300 bg-white/70 text-[#3D2E22]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-amber-200/70 bg-white/85 p-6 backdrop-blur-md">
        <h2 className="text-lg font-bold text-[#3D2E22] capitalize">{activeTab}</h2>
        <p className="mt-2 text-sm text-[#5C4638]">
          Select your active hospital branch context to load live queue entries and scheduled
          consultations.
        </p>
      </section>
    </div>
  );
}
