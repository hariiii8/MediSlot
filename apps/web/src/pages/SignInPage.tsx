import { useState, type ReactElement } from 'react';
import { Navigate } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';
import { BrandMark } from '../components/BrandMark';

export function SignInPage(): ReactElement {
  const { status, isFirebaseConfigured, error, signInWithGoogle, clearError } = useAuth();

  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  if (status === 'authenticated') {
    return <Navigate to="/account" replace />;
  }

  async function handleGoogleSignIn(): Promise<void> {
    clearError();
    setIsGoogleLoading(true);
    try {
      await signInWithGoogle();
    } finally {
      setIsGoogleLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FFFAF0] px-4 py-12 text-[#594638]">
      <div className="ms-glass-card w-full max-w-md rounded-3xl border border-[#F5C5A9]/70 bg-white/85 p-8 shadow-xl backdrop-blur-md">
        <div className="flex flex-col items-center text-center">
          <BrandMark />
          <h1 className="mt-4 text-2xl font-bold text-[#3D2E22]">Welcome to MediSlot</h1>
          <p className="mt-2 text-sm text-[#594638]/85">
            Sign in with your Google account to book appointment tokens and track live hospital
            queues.
          </p>
        </div>

        {!isFirebaseConfigured ? (
          <div className="mt-6 rounded-2xl border border-amber-300 bg-[#FFF6D9] p-4 text-xs text-[#594638]">
            Firebase Web Configuration Required. Configure your Firebase web environment variables
            to enable Google Sign-In.
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
          >
            {error}
          </div>
        ) : null}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={!isFirebaseConfigured || isGoogleLoading}
          className="mt-6 flex w-full cursor-pointer items-center justify-center gap-3 rounded-2xl border border-[#F5C5A9] bg-[#F8E7A2] px-5 py-3.5 text-sm font-semibold text-[#3D2E22] shadow-md transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-55"
        >
          <span>{isGoogleLoading ? 'Connecting with Google...' : 'Continue with Google'}</span>
        </button>
      </div>
    </div>
  );
}
