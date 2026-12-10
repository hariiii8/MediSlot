import { normalizeIndianPhoneToE164 } from '@medislot/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';

interface PendingFamilyMember {
  fullName: string;
  relationshipToUser: 'PARENT' | 'SPOUSE' | 'CHILD' | 'OTHER';
  gender: 'MALE' | 'FEMALE' | 'OTHER' | 'PREFER_NOT_TO_SAY';
  dateOfBirth: string;
}

export function PatientOnboardingPage() {
  const { getIdToken, profile, firebaseUser } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2>(1);
  const [fullName, setFullName] = useState(
    firebaseUser?.displayName ?? profile?.email?.split('@')[0] ?? '',
  );
  const [gender, setGender] = useState<'MALE' | 'FEMALE' | 'OTHER' | 'PREFER_NOT_TO_SAY'>(
    'PREFER_NOT_TO_SAY',
  );
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [familyMembers, setFamilyMembers] = useState<PendingFamilyMember[]>([]);
  const [memberName, setMemberName] = useState('');
  const [memberRel, setMemberRel] = useState<'PARENT' | 'SPOUSE' | 'CHILD' | 'OTHER'>('PARENT');
  const [memberGender] = useState<'MALE' | 'FEMALE' | 'OTHER' | 'PREFER_NOT_TO_SAY'>(
    'PREFER_NOT_TO_SAY',
  );
  const [memberDob, setMemberDob] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleAddMember() {
    if (!memberName.trim()) return;
    setFamilyMembers((prev) => [
      ...prev,
      {
        fullName: memberName.trim(),
        relationshipToUser: memberRel,
        gender: memberGender,
        dateOfBirth: memberDob,
      },
    ]);
    setMemberName('');
    setMemberDob('');
  }

  async function handleCompleteOnboarding() {
    if (!fullName.trim()) {
      setError('Full name is required.');
      return;
    }
    const normalizedPhone = normalizeIndianPhoneToE164(phoneInput);
    if (!normalizedPhone) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const token = await getIdToken();
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      const res = await fetch('/api/v1/patients/profiles', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          fullName: fullName.trim(),
          relationshipToUser: 'SELF',
          gender,
          ...(dateOfBirth ? { dateOfBirth } : {}),
        }),
      });
      const body = await res.json();
      if (!res.ok || !body.success) {
        setError(body.error?.message ?? 'Failed to save patient profile.');
        return;
      }

      for (const m of familyMembers) {
        await fetch('/api/v1/patients/profiles', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            fullName: m.fullName,
            relationshipToUser: m.relationshipToUser,
            gender: m.gender,
            ...(m.dateOfBirth ? { dateOfBirth: m.dateOfBirth } : {}),
          }),
        });
      }

      navigate('/patient', { replace: true });
    } catch {
      setError('Network error while completing registration.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-20 md:pb-6">
      <section className="rounded-3xl border border-amber-200/70 bg-gradient-to-br from-[#FFF6D9]/90 via-[#F8E7A2]/45 to-[#F5C5A9]/55 p-6 shadow-sm backdrop-blur-md">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-900/70">
          Step {step} of 2 &middot; Patient Registration
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#3D2E22]">Complete Your MediSlot Profile</h1>
        <p className="mt-1 text-sm text-[#5C4638]/85">
          {step === 1
            ? 'Tell us your personal details to activate your patient profile.'
            : 'Optionally add family members you may book appointment tokens for.'}
        </p>
      </section>

      {step === 1 ? (
        <div className="space-y-4 rounded-3xl border border-amber-200/70 bg-white/85 p-6 backdrop-blur-md">
          <div>
            <label className="block text-xs font-semibold uppercase text-[#5C4638]">
              Full Name *
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Enter your full name"
              className="mt-1.5 w-full rounded-2xl border border-amber-300 bg-white px-4 py-2.5 text-sm text-[#3D2E22]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-[#5C4638]">
                Gender *
              </label>
              <select
                value={gender}
                onChange={(e) =>
                  setGender(e.target.value as 'MALE' | 'FEMALE' | 'OTHER' | 'PREFER_NOT_TO_SAY')
                }
                className="mt-1.5 w-full rounded-2xl border border-amber-300 bg-white px-4 py-2.5 text-sm text-[#3D2E22]"
              >
                <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-[#5C4638]">
                Date of Birth
              </label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-amber-300 bg-white px-4 py-2.5 text-sm text-[#3D2E22]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-[#5C4638]">
              Indian Mobile Number *
            </label>
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="+91 98765 43210"
              className="mt-1.5 w-full rounded-2xl border border-amber-300 bg-white px-4 py-2.5 text-sm text-[#3D2E22]"
            />
            <p className="mt-1 text-xs text-[#5C4638]/80">
              Your phone number will be used for appointment-related communication.
            </p>
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-4 py-2 text-xs font-semibold text-red-700">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={() => {
              if (!fullName.trim()) {
                setError('Full name is required.');
                return;
              }
              if (!dateOfBirth) {
                setError('Date of birth is required.');
                return;
              }
              setError(null);
              setStep(2);
            }}
            className="w-full rounded-2xl bg-[#3D2E22] py-3 text-sm font-semibold text-[#FFF6D9] transition hover:bg-[#5C4638]"
          >
            Continue to Family Members
          </button>
        </div>
      ) : (
        <div className="space-y-4 rounded-3xl border border-amber-200/70 bg-white/85 p-6 backdrop-blur-md">
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              placeholder="Family member name"
              className="rounded-2xl border border-amber-300 bg-white px-4 py-2 text-sm text-[#3D2E22]"
            />
            <select
              value={memberRel}
              onChange={(e) =>
                setMemberRel(e.target.value as 'PARENT' | 'SPOUSE' | 'CHILD' | 'OTHER')
              }
              className="rounded-2xl border border-amber-300 bg-white px-4 py-2 text-sm text-[#3D2E22]"
            >
              <option value="PARENT">Parent</option>
              <option value="SPOUSE">Spouse</option>
              <option value="CHILD">Child</option>
              <option value="OTHER">Other</option>
            </select>
            <button
              type="button"
              onClick={handleAddMember}
              className="rounded-2xl border border-[#3D2E22]/30 bg-[#FFF6D9] px-4 py-2 text-sm font-semibold text-[#3D2E22]"
            >
              Add Member
            </button>
          </div>

          {familyMembers.length > 0 && (
            <ul className="space-y-2">
              {familyMembers.map((m, idx) => (
                <li
                  key={`${m.fullName}-${idx}`}
                  className="flex items-center justify-between rounded-xl bg-[#FFF6D9]/60 px-4 py-2 text-sm text-[#3D2E22]"
                >
                  <span>
                    {m.fullName} ({m.relationshipToUser})
                  </span>
                  <button
                    type="button"
                    onClick={() => setFamilyMembers((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-xs font-semibold text-red-700"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          {error && (
            <p className="rounded-xl bg-red-50 px-4 py-2 text-xs font-semibold text-red-700">
              {error}
            </p>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="flex-1 rounded-2xl border border-[#3D2E22]/25 py-3 text-sm font-semibold text-[#3D2E22]"
            >
              Back
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleCompleteOnboarding}
              className="flex-1 rounded-2xl bg-[#3D2E22] py-3 text-sm font-semibold text-[#FFF6D9] disabled:opacity-50"
            >
              {submitting
                ? 'Saving...'
                : familyMembers.length === 0
                  ? 'Skip Family & Complete'
                  : 'Complete Registration'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
