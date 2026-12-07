import { normalizeIndianPhoneToE164 } from '@medislot/shared';
import { useEffect, useState, type FormEvent, type ReactElement } from 'react';
import { useAuth } from '../auth/AuthContext';

const RESEND_COOLDOWN_SECONDS = 30;
const RECAPTCHA_CONTAINER_ID = 'medislot-recaptcha-container';

export function SignInPage(): ReactElement {
  const {
    isFirebaseConfigured,
    error,
    pendingOtpPhone,
    sendPhoneOtp,
    verifyPhoneOtp,
    cancelPhoneOtp,
    signInWithGoogle,
    clearError,
  } = useAuth();

  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [resendSecondsLeft, setResendSecondsLeft] = useState(0);

  useEffect(() => {
    if (resendSecondsLeft <= 0) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setResendSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSecondsLeft]);

  const normalizedPreview = normalizeIndianPhoneToE164(phoneInput);
  const activeError = localError ?? error;

  async function handleSendOtp(event: FormEvent): Promise<void> {
    event.preventDefault();
    setLocalError(null);
    setStatusMessage(null);
    clearError();

    const normalized = normalizeIndianPhoneToE164(phoneInput);
    if (!normalized) {
      setLocalError('Please enter a valid 10-digit Indian mobile number (e.g. 9876543210).');
      return;
    }

    setIsSendingOtp(true);
    const sent = await sendPhoneOtp(normalized, RECAPTCHA_CONTAINER_ID);
    setIsSendingOtp(false);

    if (sent) {
      setOtpInput('');
      setResendSecondsLeft(RESEND_COOLDOWN_SECONDS);
      setStatusMessage(`OTP sent to ${normalized}. Enter the 6-digit code below.`);
    }
  }

  async function handleResendOtp(): Promise<void> {
    if (!pendingOtpPhone || resendSecondsLeft > 0) {
      return;
    }
    setLocalError(null);
    setStatusMessage(null);
    clearError();
    setIsSendingOtp(true);
    const sent = await sendPhoneOtp(pendingOtpPhone, RECAPTCHA_CONTAINER_ID);
    setIsSendingOtp(false);

    if (sent) {
      setResendSecondsLeft(RESEND_COOLDOWN_SECONDS);
      setStatusMessage(`A new OTP was sent to ${pendingOtpPhone}.`);
    }
  }

  async function handleVerifyOtp(event: FormEvent): Promise<void> {
    event.preventDefault();
    setLocalError(null);
    setStatusMessage(null);
    clearError();

    const cleanedOtp = otpInput.trim();
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setLocalError('Enter the 6-digit numeric OTP sent to your mobile.');
      return;
    }

    setIsVerifyingOtp(true);
    const ok = await verifyPhoneOtp(cleanedOtp);
    setIsVerifyingOtp(false);

    if (ok) {
      setStatusMessage('Phone number verified. Signing you in...');
    }
  }

  function handleCancelOtp(): void {
    setOtpInput('');
    setLocalError(null);
    setStatusMessage(null);
    setResendSecondsLeft(0);
    cancelPhoneOtp();
  }

  async function handleGoogleSignIn(): Promise<void> {
    setLocalError(null);
    setStatusMessage(null);
    clearError();
    setIsGoogleLoading(true);
    await signInWithGoogle();
    setIsGoogleLoading(false);
  }

  return (
    <main className="mx-auto mt-8 grid max-w-5xl items-start gap-6 lg:grid-cols-12">
      <section className="ms-glass-card p-6 sm:p-8 lg:col-span-5">
        <span className="ms-glass-pill inline-flex items-center px-3 py-1 text-xs font-semibold tracking-wide">
          Trusted Clinical Access
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight">
          Sign in to reserve your care slot with clarity.
        </h1>
        <p className="mt-3 text-sm leading-relaxed opacity-85">
          Patients, doctors, and hospital teams authenticate securely with Firebase Phone OTP or
          Google Sign-In. Permissions and hospital tenancy are verified strictly by the MediSlot
          backend.
        </p>

        <div className="mt-6 space-y-3">
          <div className="ms-glass-pill px-4 py-3 text-xs">
            <strong className="block font-semibold">Phone OTP (India +91)</strong>
            <span className="opacity-80">
              Fast E.164 verified sign-in protected by Firebase reCAPTCHA.
            </span>
          </div>
          <div className="ms-glass-pill px-4 py-3 text-xs">
            <strong className="block font-semibold">Google Sign-In</strong>
            <span className="opacity-80">
              Verified identity sync without duplicate MediSlot accounts.
            </span>
          </div>
        </div>
      </section>

      <section className="ms-glass-elevated p-6 sm:p-8 lg:col-span-7">
        <h2 className="text-xl font-bold tracking-tight">Welcome to MediSlot</h2>
        <p className="mt-1 text-xs opacity-75">
          Choose Phone OTP or Google Sign-In to establish your verified session.
        </p>

        {!isFirebaseConfigured && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs leading-relaxed"
          >
            <p className="font-semibold">Firebase Web Configuration Required</p>
            <p className="mt-1 opacity-85">
              Supply <code>VITE_FIREBASE_API_KEY</code>, <code>VITE_FIREBASE_AUTH_DOMAIN</code>,{' '}
              <code>VITE_FIREBASE_PROJECT_ID</code>, and <code>VITE_FIREBASE_APP_ID</code> in your
              environment to enable live Phone OTP and Google Sign-In.
            </p>
          </div>
        )}

        {activeError && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs font-medium"
          >
            {activeError}
          </div>
        )}

        {statusMessage && (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 rounded-2xl border border-emerald-600/35 bg-emerald-500/10 p-3.5 text-xs font-medium"
          >
            {statusMessage}
          </div>
        )}

        {!pendingOtpPhone ? (
          <form onSubmit={handleSendOtp} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="phone-input" className="block text-xs font-semibold">
                Indian Mobile Number
              </label>
              <div className="mt-2 flex items-center gap-2">
                <span className="ms-glass-pill px-3.5 py-2.5 text-sm font-semibold">+91</span>
                <input
                  id="phone-input"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="98765 43210"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  disabled={!isFirebaseConfigured || isSendingOtp}
                  className="ms-glass-card w-full px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#eda477]"
                />
              </div>
              {normalizedPreview && (
                <p className="mt-1.5 text-xs opacity-75">
                  E.164 format: <span className="font-mono">{normalizedPreview}</span>
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={!isFirebaseConfigured || isSendingOtp || isGoogleLoading}
              className="w-full cursor-pointer rounded-2xl bg-[#eda477] px-5 py-3 text-sm font-semibold text-[#2a1e17] shadow-md transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-55"
            >
              {isSendingOtp ? 'Sending OTP...' : 'Send Verification OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="otp-input" className="block text-xs font-semibold">
                Enter 6-Digit OTP for <span className="font-mono">{pendingOtpPhone}</span>
              </label>
              <input
                id="otp-input"
                name="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                disabled={isVerifyingOtp}
                className="ms-glass-card mt-2 w-full px-4 py-2.5 text-center font-mono text-lg tracking-[0.35em] outline-none focus:ring-2 focus:ring-[#eda477]"
              />
            </div>

            <button
              type="submit"
              disabled={isVerifyingOtp}
              className="w-full cursor-pointer rounded-2xl bg-[#eda477] px-5 py-3 text-sm font-semibold text-[#2a1e17] shadow-md transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-55"
            >
              {isVerifyingOtp ? 'Verifying OTP...' : 'Verify & Continue'}
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resendSecondsLeft > 0 || isSendingOtp}
                className="ms-glass-pill cursor-pointer px-3.5 py-1.5 font-medium disabled:cursor-not-allowed disabled:opacity-50"
              >
                {resendSecondsLeft > 0
                  ? `Resend OTP in ${resendSecondsLeft}s`
                  : isSendingOtp
                    ? 'Resending...'
                    : 'Resend OTP'}
              </button>

              <button
                type="button"
                onClick={handleCancelOtp}
                disabled={isVerifyingOtp}
                className="ms-glass-pill cursor-pointer px-3.5 py-1.5 font-medium"
              >
                Change Number / Cancel
              </button>
            </div>
          </form>
        )}

        <div className="my-6 flex items-center gap-3 text-xs opacity-60">
          <div className="h-px flex-1 bg-current opacity-25" />
          <span>OR</span>
          <div className="h-px flex-1 bg-current opacity-25" />
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={!isFirebaseConfigured || isGoogleLoading || isSendingOtp || isVerifyingOtp}
          className="ms-glass-card flex w-full cursor-pointer items-center justify-center gap-3 px-5 py-3 text-sm font-semibold transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-55"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.31 0 3.26 2.69 1.29 6.61l3.66 2.84C5.82 6.86 8.66 5 12 5z"
            />
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.52-1.14 2.81-2.4 3.68l3.71 2.88c2.17-2 3.71-4.94 3.71-8.8z"
            />
            <path
              fill="#FBBC05"
              d="M4.95 14.55A7.19 7.19 0 0 1 4.58 12c0-.88.15-1.74.37-2.55L1.29 6.61A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.66-2.84z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.71-2.88c-1.07.72-2.45 1.16-4.22 1.16-3.34 0-6.18-1.86-7.05-4.45l-3.66 2.84C3.26 21.31 7.31 24 12 24z"
            />
          </svg>
          <span>{isGoogleLoading ? 'Connecting with Google...' : 'Continue with Google'}</span>
        </button>

        {/* Managed mount point for Firebase Phone Auth invisible reCAPTCHA */}
        <div id={RECAPTCHA_CONTAINER_ID} />
      </section>
    </main>
  );
}
