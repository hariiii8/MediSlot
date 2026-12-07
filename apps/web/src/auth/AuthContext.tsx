import type { AuthMeResponse } from '@medislot/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { ApiClientError, createAuthApiClient, type AuthApiClient } from '../lib/api-client';
import {
  createFirebaseWebAuthClient,
  mapFirebaseAuthError,
  type FirebaseAuthUserSnapshot,
  type PhoneConfirmationHandle,
  type WebAuthClient,
} from '../lib/firebase';

export type AuthStatus = 'initializing' | 'unauthenticated' | 'authenticated' | 'misconfigured';

export interface AuthContextValue {
  readonly status: AuthStatus;
  readonly isFirebaseConfigured: boolean;
  readonly firebaseUser: FirebaseAuthUserSnapshot | null;
  readonly profile: AuthMeResponse | null;
  readonly isSyncingProfile: boolean;
  readonly error: string | null;
  readonly pendingOtpPhone: string | null;
  getIdToken(forceRefresh?: boolean): Promise<string | null>;
  sendPhoneOtp(e164PhoneNumber: string, recaptchaContainerId: string): Promise<boolean>;
  verifyPhoneOtp(otpCode: string): Promise<boolean>;
  cancelPhoneOtp(): void;
  signInWithGoogle(): Promise<boolean>;
  refreshProfile(forceTokenRefresh?: boolean): Promise<void>;
  selectHospitalContext(hospitalId: string, branchId?: string | null): Promise<boolean>;
  clearHospitalContext(): Promise<boolean>;
  signOut(): Promise<void>;
  clearError(): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  readonly children: ReactNode;
  readonly authClient?: WebAuthClient;
  readonly apiClient?: AuthApiClient;
}

export function AuthProvider({
  children,
  authClient: injectedAuthClient,
  apiClient: injectedApiClient,
}: AuthProviderProps): ReactElement {
  const authClient = useMemo(
    () => injectedAuthClient ?? createFirebaseWebAuthClient(),
    [injectedAuthClient],
  );
  const apiClient = useMemo(() => injectedApiClient ?? createAuthApiClient(), [injectedApiClient]);

  const [status, setStatus] = useState<AuthStatus>(
    authClient.isConfigured ? 'initializing' : 'misconfigured',
  );
  const [firebaseUser, setFirebaseUser] = useState<FirebaseAuthUserSnapshot | null>(null);
  const [profile, setProfile] = useState<AuthMeResponse | null>(null);
  const [isSyncingProfile, setIsSyncingProfile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingOtpPhone, setPendingOtpPhone] = useState<string | null>(null);

  const confirmationRef = useRef<PhoneConfirmationHandle | null>(null);
  const firebaseUserRef = useRef<FirebaseAuthUserSnapshot | null>(null);
  firebaseUserRef.current = firebaseUser;

  const syncBackendProfile = useCallback(
    async (user: FirebaseAuthUserSnapshot, forceRefresh = false) => {
      setIsSyncingProfile(true);
      try {
        const idToken = await user.getIdToken(forceRefresh);
        const me = await apiClient.fetchMe(idToken);
        setProfile(me);
        setError(null);
      } catch (err) {
        if (err instanceof ApiClientError) {
          setError(err.message);
        } else {
          setError('Unable to verify session with MediSlot backend API.');
        }
        setProfile(null);
      } finally {
        setIsSyncingProfile(false);
      }
    },
    [apiClient],
  );

  useEffect(() => {
    if (!authClient.isConfigured) {
      setStatus('misconfigured');
      setFirebaseUser(null);
      setProfile(null);
      return;
    }

    const unsubscribe = authClient.onAuthTokenChanged((nextUser) => {
      setFirebaseUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setStatus('unauthenticated');
        return;
      }

      setStatus('authenticated');
      void syncBackendProfile(nextUser, false);
    });

    return () => {
      unsubscribe();
      authClient.disposeRecaptcha();
    };
  }, [authClient, syncBackendProfile]);

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    const activeUser = firebaseUserRef.current;
    if (!activeUser) {
      return null;
    }
    return activeUser.getIdToken(forceRefresh);
  }, []);

  const sendPhoneOtp = useCallback(
    async (e164PhoneNumber: string, recaptchaContainerId: string): Promise<boolean> => {
      if (!authClient.isConfigured) {
        setError(
          'Firebase Authentication is not configured. Supply VITE_FIREBASE_* environment variables.',
        );
        return false;
      }

      setError(null);
      try {
        const handle = await authClient.sendPhoneOtp(e164PhoneNumber, recaptchaContainerId);
        confirmationRef.current = handle;
        setPendingOtpPhone(e164PhoneNumber);
        return true;
      } catch (err) {
        confirmationRef.current = null;
        setPendingOtpPhone(null);
        setError(mapFirebaseAuthError(err));
        return false;
      }
    },
    [authClient],
  );

  const verifyPhoneOtp = useCallback(async (otpCode: string): Promise<boolean> => {
    const handle = confirmationRef.current;
    if (!handle) {
      setError('No active OTP verification session found. Please request a new OTP.');
      return false;
    }

    setError(null);
    try {
      const signedInUser = await handle.confirm(otpCode);
      confirmationRef.current = null;
      setPendingOtpPhone(null);
      setFirebaseUser(signedInUser);
      setStatus('authenticated');
      return true;
    } catch (err) {
      setError(mapFirebaseAuthError(err));
      return false;
    }
  }, []);

  const cancelPhoneOtp = useCallback(() => {
    confirmationRef.current = null;
    setPendingOtpPhone(null);
    setError(null);
    authClient.disposeRecaptcha();
  }, [authClient]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    if (!authClient.isConfigured) {
      setError(
        'Firebase Authentication is not configured. Supply VITE_FIREBASE_* environment variables.',
      );
      return false;
    }

    setError(null);
    try {
      const signedInUser = await authClient.signInWithGoogle();
      setFirebaseUser(signedInUser);
      setStatus('authenticated');
      return true;
    } catch (err) {
      setError(mapFirebaseAuthError(err));
      return false;
    }
  }, [authClient]);

  const refreshProfile = useCallback(
    async (forceTokenRefresh = false): Promise<void> => {
      const activeUser = firebaseUserRef.current;
      if (!activeUser) {
        return;
      }
      await syncBackendProfile(activeUser, forceTokenRefresh);
    },
    [syncBackendProfile],
  );

  const selectHospitalContext = useCallback(
    async (hospitalId: string, branchId: string | null = null): Promise<boolean> => {
      const activeUser = firebaseUserRef.current;
      if (!activeUser) {
        setError('You must be signed in to select a hospital context.');
        return false;
      }

      setError(null);
      try {
        const idToken = await activeUser.getIdToken(false);
        const updated = await apiClient.selectContext(idToken, { hospitalId, branchId });
        setProfile(updated);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to select hospital context.');
        return false;
      }
    },
    [apiClient],
  );

  const clearHospitalContext = useCallback(async (): Promise<boolean> => {
    const activeUser = firebaseUserRef.current;
    if (!activeUser) {
      return false;
    }

    setError(null);
    try {
      const idToken = await activeUser.getIdToken(false);
      const updated = await apiClient.clearContext(idToken);
      setProfile(updated);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear hospital context.');
      return false;
    }
  }, [apiClient]);

  const signOut = useCallback(async (): Promise<void> => {
    confirmationRef.current = null;
    setPendingOtpPhone(null);
    setError(null);
    await authClient.signOut();
    setFirebaseUser(null);
    setProfile(null);
    setStatus(authClient.isConfigured ? 'unauthenticated' : 'misconfigured');
  }, [authClient]);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      isFirebaseConfigured: authClient.isConfigured,
      firebaseUser,
      profile,
      isSyncingProfile,
      error,
      pendingOtpPhone,
      getIdToken,
      sendPhoneOtp,
      verifyPhoneOtp,
      cancelPhoneOtp,
      signInWithGoogle,
      refreshProfile,
      selectHospitalContext,
      clearHospitalContext,
      signOut,
      clearError,
    }),
    [
      status,
      authClient.isConfigured,
      firebaseUser,
      profile,
      isSyncingProfile,
      error,
      pendingOtpPhone,
      getIdToken,
      sendPhoneOtp,
      verifyPhoneOtp,
      cancelPhoneOtp,
      signInWithGoogle,
      refreshProfile,
      selectHospitalContext,
      clearHospitalContext,
      signOut,
      clearError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
