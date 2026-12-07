import type { ReactElement } from 'react';
import { useAuth } from '../auth/AuthContext';

export function AccountSessionPage(): ReactElement {
  const {
    firebaseUser,
    profile,
    isSyncingProfile,
    error,
    refreshProfile,
    selectHospitalContext,
    clearHospitalContext,
    signOut,
  } = useAuth();

  return (
    <main className="mx-auto mt-8 max-w-4xl space-y-6">
      <section className="ms-glass-elevated p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="ms-glass-pill px-3 py-1 text-xs font-semibold">
              Verified Identity Session
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight">
              {profile?.displayName ?? firebaseUser?.displayName ?? 'Authenticated User'}
            </h1>
            <p className="mt-1 text-xs opacity-75">
              Firebase UID: <span className="font-mono">{firebaseUser?.uid}</span>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void refreshProfile(true)}
              disabled={isSyncingProfile}
              className="ms-glass-pill cursor-pointer px-4 py-2 text-xs font-semibold"
            >
              {isSyncingProfile ? 'Refreshing...' : 'Refresh Token & Profile'}
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="cursor-pointer rounded-full bg-[#eda477] px-4 py-2 text-xs font-semibold text-[#2a1e17]"
            >
              Sign Out
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs font-medium"
          >
            {error}
          </div>
        )}

        {profile ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="ms-glass-card p-4 text-xs">
              <p className="font-semibold uppercase tracking-wider opacity-70">
                Backend MediSlot Identity
              </p>
              <dl className="mt-3 space-y-1.5">
                <div>
                  <dt className="inline opacity-70">User ID: </dt>
                  <dd className="inline font-mono">{profile.userId}</dd>
                </div>
                <div>
                  <dt className="inline opacity-70">Account Status: </dt>
                  <dd className="inline font-semibold">{profile.accountStatus}</dd>
                </div>
                <div>
                  <dt className="inline opacity-70">Phone: </dt>
                  <dd className="inline font-mono">{profile.phoneNumber ?? 'Not linked'}</dd>
                </div>
                <div>
                  <dt className="inline opacity-70">Email: </dt>
                  <dd className="inline">
                    {profile.email ?? 'Not linked'}{' '}
                    {profile.email ? (profile.emailVerified ? '(Verified)' : '(Unverified)') : ''}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="ms-glass-card p-4 text-xs">
              <p className="font-semibold uppercase tracking-wider opacity-70">
                Server-Verified Roles &amp; Context
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {profile.availableRoles.length > 0 ? (
                  profile.availableRoles.map((role) => (
                    <span key={role} className="ms-glass-pill px-2.5 py-1 font-mono text-[11px]">
                      {role}
                    </span>
                  ))
                ) : (
                  <span className="opacity-75">
                    No assigned hospital/patient roles yet (M3+ onboarding)
                  </span>
                )}
              </div>

              {profile.selectedContext && (
                <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-black/10 p-2.5">
                  <div>
                    <p className="font-semibold">{profile.selectedContext.hospitalName}</p>
                    <p className="opacity-75">Active Role: {profile.selectedContext.role}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void clearHospitalContext()}
                    className="ms-glass-pill cursor-pointer px-3 py-1 font-medium"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-6 text-xs opacity-75">
            {isSyncingProfile
              ? 'Synchronizing profile with MediSlot API...'
              : 'Backend profile could not be loaded. Ensure apps/api and PostgreSQL are running.'}
          </p>
        )}
      </section>

      {profile && profile.staffMemberships.length > 0 && (
        <section className="ms-glass-card p-6">
          <h2 className="text-base font-bold">Authorized Hospital Memberships</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {profile.staffMemberships.map((membership) => (
              <div
                key={membership.membershipId}
                className="ms-glass-pill flex items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold">{membership.hospitalName}</p>
                  <p className="opacity-75">Role: {membership.role}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void selectHospitalContext(membership.hospitalId, membership.branchId)
                  }
                  className="cursor-pointer rounded-full bg-[#eda477] px-3 py-1.5 font-semibold text-[#2a1e17]"
                >
                  Select
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
