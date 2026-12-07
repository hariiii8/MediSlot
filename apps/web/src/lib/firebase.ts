import { isWebFirebaseConfigured, parseWebEnv, type WebEnv } from '@medislot/config';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  onIdTokenChanged,
  RecaptchaVerifier,
  setPersistence,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as firebaseSignOut,
  type Auth,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';

export interface FirebaseAuthUserSnapshot {
  readonly uid: string;
  readonly displayName: string | null;
  readonly email: string | null;
  readonly phoneNumber: string | null;
  readonly photoURL: string | null;
  getIdToken(forceRefresh?: boolean): Promise<string>;
}

export interface PhoneConfirmationHandle {
  confirm(otpCode: string): Promise<FirebaseAuthUserSnapshot>;
}

export interface WebAuthClient {
  readonly isConfigured: boolean;
  onAuthTokenChanged(callback: (user: FirebaseAuthUserSnapshot | null) => void): () => void;
  sendPhoneOtp(
    e164PhoneNumber: string,
    recaptchaContainerId: string,
  ): Promise<PhoneConfirmationHandle>;
  signInWithGoogle(): Promise<FirebaseAuthUserSnapshot>;
  signOut(): Promise<void>;
  disposeRecaptcha(): void;
}

export const webEnv: WebEnv = parseWebEnv({
  VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
  VITE_APP_ENV: import.meta.env.VITE_APP_ENV,
  VITE_FIREBASE_API_KEY: import.meta.env.VITE_FIREBASE_API_KEY,
  VITE_FIREBASE_AUTH_DOMAIN: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  VITE_FIREBASE_PROJECT_ID: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  VITE_FIREBASE_APP_ID: import.meta.env.VITE_FIREBASE_APP_ID,
  VITE_FIREBASE_MESSAGING_SENDER_ID: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  VITE_FIREBASE_AUTH_EMULATOR_URL: import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_URL,
});

export function mapFirebaseAuthError(err: unknown): string {
  const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';

  switch (code) {
    case 'auth/invalid-phone-number':
      return 'Please enter a valid Indian mobile number in 10-digit or +91 format.';
    case 'auth/missing-phone-number':
      return 'Mobile number is required to send an OTP.';
    case 'auth/invalid-verification-code':
      return 'The OTP code entered is incorrect. Please check and try again.';
    case 'auth/code-expired':
      return 'This OTP has expired. Please request a new OTP.';
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return 'Too many verification attempts. Please wait a few minutes before retrying.';
    case 'auth/captcha-check-failed':
      return 'Security verification (reCAPTCHA) failed. Please refresh and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google Sign-In was cancelled before completion.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google Sign-In popup. Please allow popups for this site.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists using another sign-in method. Sign in with your verified method first.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact MediSlot support for assistance.';
    case 'auth/network-request-failed':
      return 'Network error while contacting authentication services. Check your connection and retry.';
    default:
      return err instanceof Error && err.message
        ? err.message
        : 'Authentication could not be completed. Please try again.';
  }
}

let emulatorConnected = false;

function getConfiguredFirebaseAuth(): Auth | null {
  if (!isWebFirebaseConfigured(webEnv)) {
    return null;
  }

  const app: FirebaseApp = getApps().length
    ? getApp()
    : initializeApp({
        apiKey: webEnv.VITE_FIREBASE_API_KEY,
        authDomain: webEnv.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: webEnv.VITE_FIREBASE_PROJECT_ID,
        appId: webEnv.VITE_FIREBASE_APP_ID,
        ...(webEnv.VITE_FIREBASE_MESSAGING_SENDER_ID
          ? { messagingSenderId: webEnv.VITE_FIREBASE_MESSAGING_SENDER_ID }
          : {}),
      });

  const auth = getAuth(app);
  void setPersistence(auth, browserLocalPersistence).catch(() => {
    // Fallback silently to Firebase default in-memory persistence if browser storage is restricted
  });

  if (webEnv.VITE_FIREBASE_AUTH_EMULATOR_URL && !emulatorConnected) {
    connectAuthEmulator(auth, webEnv.VITE_FIREBASE_AUTH_EMULATOR_URL, { disableWarnings: true });
    emulatorConnected = true;
  }

  return auth;
}

function toUserSnapshot(user: User): FirebaseAuthUserSnapshot {
  return {
    uid: user.uid,
    displayName: user.displayName,
    email: user.email,
    phoneNumber: user.phoneNumber,
    photoURL: user.photoURL,
    getIdToken: (forceRefresh?: boolean) => user.getIdToken(forceRefresh),
  };
}

export function createFirebaseWebAuthClient(): WebAuthClient {
  const auth = getConfiguredFirebaseAuth();

  if (!auth) {
    return {
      isConfigured: false,
      onAuthTokenChanged(callback) {
        callback(null);
        return () => {};
      },
      async sendPhoneOtp() {
        throw new Error(
          'Firebase Authentication is not configured. Supply VITE_FIREBASE_* environment variables.',
        );
      },
      async signInWithGoogle() {
        throw new Error(
          'Firebase Authentication is not configured. Supply VITE_FIREBASE_* environment variables.',
        );
      },
      async signOut() {
        // No-op when Firebase is unconfigured
      },
      disposeRecaptcha() {
        // No-op when Firebase is unconfigured
      },
    };
  }

  let activeRecaptcha: RecaptchaVerifier | null = null;

  const disposeRecaptcha = () => {
    if (activeRecaptcha) {
      activeRecaptcha.clear();
      activeRecaptcha = null;
    }
  };

  return {
    isConfigured: true,
    onAuthTokenChanged(callback) {
      return onIdTokenChanged(auth, (firebaseUser) => {
        callback(firebaseUser ? toUserSnapshot(firebaseUser) : null);
      });
    },
    async sendPhoneOtp(
      e164PhoneNumber: string,
      recaptchaContainerId: string,
    ): Promise<PhoneConfirmationHandle> {
      disposeRecaptcha();
      activeRecaptcha = new RecaptchaVerifier(auth, recaptchaContainerId, {
        size: 'invisible',
      });
      const confirmation: ConfirmationResult = await signInWithPhoneNumber(
        auth,
        e164PhoneNumber,
        activeRecaptcha,
      );

      return {
        async confirm(otpCode: string) {
          const credential = await confirmation.confirm(otpCode);
          return toUserSnapshot(credential.user);
        },
      };
    },
    async signInWithGoogle(): Promise<FirebaseAuthUserSnapshot> {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const credential = await signInWithPopup(auth, provider);
      return toUserSnapshot(credential.user);
    },
    async signOut(): Promise<void> {
      disposeRecaptcha();
      await firebaseSignOut(auth);
    },
    disposeRecaptcha,
  };
}
