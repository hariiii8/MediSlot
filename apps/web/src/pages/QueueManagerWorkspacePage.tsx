import { useState } from 'react';

import { useAuth } from '../auth/AuthContext';
import { useQueuePolling } from '../hooks/useQueuePolling';

interface QueueEntry {
  id: string;
  tokenNumber: number;
  status: string;
}

export function QueueManagerWorkspacePage() {
  const { getIdToken, profile } = useAuth();
  const hospitalId = profile?.staffMemberships?.[0]?.hospitalId ?? '';
  const [branchId, setBranchId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function loadBoard() {
    if (!hospitalId || !branchId || !doctorId) return;
    const token = await getIdToken();
    const res = await fetch(
      `/api/v1/queue/hospitals/${hospitalId}/board?branchId=${branchId}&doctorId=${doctorId}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} },
    );
    const body = await res.json();
    if (body.success) setEntries(body.data.entries ?? []);
  }

  useQueuePolling(loadBoard, Boolean(hospitalId && branchId && doctorId), 4000);

  async function handleTransition(entryId: string, toStatus: string) {
    if (!hospitalId) return;
    const token = await getIdToken();
    const res = await fetch(`/api/v1/queue/hospitals/${hospitalId}/entries/${entryId}/transition`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ toStatus }),
    });
    const body = await res.json();
    setStatusMsg(body.success ? `Updated to ${toStatus}` : (body.error?.message ?? 'Error'));
    await loadBoard();
  }

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <section className="rounded-3xl border border-amber-200/70 bg-gradient-to-r from-[#FFF6D9]/90 to-[#F5C5A9]/55 p-6 backdrop-blur-md">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-900/70">
          Queue Manager Workspace
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#3D2E22]">Live Branch Queue Orchestration</h1>
        <div className="mt-4 flex flex-wrap gap-2">
          <input
            type="text"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            placeholder="Branch UUID"
            className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs text-[#3D2E22]"
          />
          <input
            type="text"
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
            placeholder="Doctor UUID"
            className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs text-[#3D2E22]"
          />
          <button
            type="button"
            onClick={loadBoard}
            className="rounded-xl bg-[#3D2E22] px-4 py-2 text-xs font-semibold text-[#FFF6D9]"
          >
            Load Queue
          </button>
        </div>
        {statusMsg && <p className="mt-2 text-xs font-semibold text-[#3D2E22]">{statusMsg}</p>}
      </section>

      <section className="space-y-2">
        {entries.map((e) => (
          <div
            key={e.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-white/85 p-4"
          >
            <span className="font-bold text-[#3D2E22]">
              Token #{e.tokenNumber} &middot; {e.status}
            </span>
            <div className="flex gap-2">
              {(['CALLED', 'SERVING', 'COMPLETED', 'SKIPPED', 'NO_SHOW'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleTransition(e.id, st)}
                  className="rounded-lg border border-amber-300 bg-[#FFF6D9] px-2.5 py-1 text-xs font-semibold text-[#3D2E22]"
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
