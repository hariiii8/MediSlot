import { useEffect, useState } from 'react';

import { useAuth } from '../auth/AuthContext';

interface PatientProfile {
  id: string;
  fullName: string;
  relationshipToUser: string;
  isPrimaryProfile: boolean;
  dateOfBirth: string | null;
  gender: string | null;
}

export function PatientFamilyPage() {
  const { getIdToken } = useAuth();
  const [profiles, setProfiles] = useState<PatientProfile[]>([]);
  const [fullName, setFullName] = useState('');
  const [relationship, setRelationship] = useState('PARENT');
  const [saving, setSaving] = useState(false);

  async function loadProfiles() {
    const token = await getIdToken();
    const res = await fetch('/api/v1/patients/profiles', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const body = await res.json();
    if (body.success) setProfiles(body.data.profiles ?? []);
  }

  useEffect(() => {
    loadProfiles().catch(() => {});
  }, [getIdToken]);

  async function handleAddDependent(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSaving(true);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/v1/patients/profiles', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          relationshipToUser: relationship,
        }),
      });
      if (res.ok) {
        setFullName('');
        await loadProfiles();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(profileId: string) {
    const token = await getIdToken();
    const res = await fetch(`/api/v1/patients/profiles/${profileId}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (res.ok) await loadProfiles();
  }

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <div className="rounded-3xl border border-amber-200/70 bg-gradient-to-r from-[#FFF6D9]/90 to-[#F5C5A9]/55 p-6 backdrop-blur-md">
        <h1 className="text-2xl font-bold text-[#3D2E22]">Patient &amp; Family Profiles</h1>
        <p className="mt-1 text-sm text-[#5C4638]">
          Manage your primary profile and dependent family members for token booking.
        </p>
      </div>

      <form
        onSubmit={handleAddDependent}
        className="flex flex-col gap-3 rounded-3xl border border-amber-200/70 bg-white/80 p-5 backdrop-blur-md sm:flex-row"
      >
        <input
          type="text"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Dependent full name..."
          className="flex-1 rounded-2xl border border-amber-300 bg-white px-4 py-2 text-sm text-[#3D2E22]"
        />
        <select
          value={relationship}
          onChange={(e) => setRelationship(e.target.value)}
          className="rounded-2xl border border-amber-300 bg-white px-4 py-2 text-sm text-[#3D2E22]"
        >
          <option value="PARENT">Parent</option>
          <option value="SPOUSE">Spouse</option>
          <option value="CHILD">Child</option>
          <option value="OTHER">Other</option>
        </select>
        <button
          type="submit"
          disabled={saving}
          className="rounded-2xl bg-[#3D2E22] px-5 py-2 text-sm font-semibold text-[#FFF6D9]"
        >
          {saving ? 'Adding...' : 'Add Dependent'}
        </button>
      </form>

      <div className="grid gap-4 sm:grid-cols-2">
        {profiles.map((p) => (
          <div
            key={p.id}
            className="flex items-center justify-between rounded-3xl border border-amber-200/70 bg-white/80 p-5 backdrop-blur-md"
          >
            <div>
              <p className="font-bold text-[#3D2E22]">{p.fullName}</p>
              <p className="text-xs text-[#5C4638]">
                {p.relationshipToUser} {p.isPrimaryProfile ? '• Primary' : ''}
              </p>
            </div>
            {!p.isPrimaryProfile && (
              <button
                type="button"
                onClick={() => handleDelete(p.id)}
                className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                Remove
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
