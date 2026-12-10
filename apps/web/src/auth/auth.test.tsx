import type { AuthMeResponse } from '@medislot/shared';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Navigate, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { AuthApiClient } from '../lib/api-client';
import type { FirebaseAuthUserSnapshot, WebAuthClient } from '../lib/firebase';
import { AccountSessionPage } from '../pages/AccountSessionPage';
import { SignInPage } from '../pages/SignInPage';
import { AuthProvider, useAuth } from './AuthContext';
import { ProtectedRoute } from './ProtectedRoute';

function createMockUser(
  overrides: Partial<FirebaseAuthUserSnapshot> = {},
): FirebaseAuthUserSnapshot {
  return {
    uid: 'fb-web-user-1',
    displayName: 'Test Web User',
    email: null,
    phoneNumber: '+919876543210',
    photoURL: null,
    getIdToken: vi.fn().mockResolvedValue('mock-firebase-id-token'),
    ...overrides,
  };
}

function createMockProfile(overrides: Partial<AuthMeResponse> = {}): AuthMeResponse {
  return {
    userId: '11111111-1111-4111-8111-111111111111',
    displayName: 'Test Web User',
    email: null,
    emailVerified: false,
    phoneNumber: '+919876543210',
    avatarUrl: null,
    accountStatus: 'ACTIVE',
    isPlatformSuperAdmin: false,
    availableRoles: [],
    staffMemberships: [],
    doctorProfile: null,
    patientProfileId: null,
    selectedContext: null,
    ...overrides,
  };
}

function createMockApiClient(meProfile: AuthMeResponse = createMockProfile()): AuthApiClient {
  return {
    fetchStatus: vi.fn().mockResolvedValue({
      firebaseAdminConfigured: true,
      databaseConfigured: true,
      supportedProviders: ['phone_otp', 'google_sign_in'],
    }),
    fetchMe: vi.fn().mockResolvedValue(meProfile),
    selectContext: vi.fn().mockResolvedValue(meProfile),
    clearContext: vi.fn().mockResolvedValue(meProfile),
  };
}

function TestAuthRoutes() {
  const { status } = useAuth();
  return (
    <Routes>
      <Route
        path="/sign-in"
        element={status === 'authenticated' ? <Navigate to="/account" replace /> : <SignInPage />}
      />
      <Route
        path="/account"
        element={
          <ProtectedRoute>
            <AccountSessionPage />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

function renderAuthApp(
  authClient: WebAuthClient,
  apiClient: AuthApiClient,
  initialPath = '/sign-in',
) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider authClient={authClient} apiClient={apiClient}>
        <TestAuthRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('MediSlot Web Authentication Flows (Mocked Firebase Client)', () => {
  it('shows configuration warning when Firebase web config is missing', () => {
    const unconfiguredClient: WebAuthClient = {
      isConfigured: false,
      onAuthTokenChanged: (cb) => {
        cb(null);
        return () => {};
      },
      sendPhoneOtp: vi.fn(),
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      disposeRecaptcha: vi.fn(),
    };

    renderAuthApp(unconfiguredClient, createMockApiClient());
    expect(screen.getByText(/Firebase Web Configuration Required/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeDisabled();
  });

  it('redirects unauthenticated visitors from protected /account route to /sign-in', async () => {
    const authClient: WebAuthClient = {
      isConfigured: true,
      onAuthTokenChanged: (cb) => {
        cb(null);
        return () => {};
      },
      sendPhoneOtp: vi.fn(),
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      disposeRecaptcha: vi.fn(),
    };

    renderAuthApp(authClient, createMockApiClient(), '/account');
    await waitFor(() => {
      expect(screen.getByText(/Welcome to MediSlot/i)).toBeInTheDocument();
    });
  });

  it('renders Google Sign-In as the primary authentication method', async () => {
    const authClient: WebAuthClient = {
      isConfigured: true,
      onAuthTokenChanged: (cb) => {
        cb(null);
        return () => {};
      },
      sendPhoneOtp: vi.fn(),
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      disposeRecaptcha: vi.fn(),
    };

    renderAuthApp(authClient, createMockApiClient());
    expect(await screen.findByRole('button', { name: /Continue with Google/i })).toBeEnabled();
    expect(
      screen.queryByRole('button', { name: /Send Verification OTP/i }),
    ).not.toBeInTheDocument();
  });

  it('handles Google Sign-In cancellation error and sign-out state clearing', async () => {
    let tokenListener: ((user: FirebaseAuthUserSnapshot | null) => void) | null = null;
    const mockGoogleUser = createMockUser({
      uid: 'fb-google-1',
      displayName: 'Dr. Google User',
      email: 'doctor@medislot.test',
      phoneNumber: null,
    });

    const authClient: WebAuthClient = {
      isConfigured: true,
      onAuthTokenChanged: (cb) => {
        tokenListener = cb;
        cb(null);
        return () => {};
      },
      sendPhoneOtp: vi.fn(),
      signInWithGoogle: vi
        .fn()
        .mockRejectedValueOnce({ code: 'auth/popup-closed-by-user' })
        .mockImplementationOnce(async () => {
          tokenListener?.(mockGoogleUser);
          return mockGoogleUser;
        }),
      signOut: vi.fn().mockImplementation(async () => {
        tokenListener?.(null);
      }),
      disposeRecaptcha: vi.fn(),
    };

    const apiClient = createMockApiClient(
      createMockProfile({
        displayName: 'Dr. Google User',
        email: 'doctor@medislot.test',
        emailVerified: true,
        phoneNumber: null,
      }),
    );

    render(
      <MemoryRouter initialEntries={['/account']}>
        <AuthProvider authClient={authClient} apiClient={apiClient}>
          <TestAuthRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    // Redirected to /sign-in initially
    const googleBtn = await screen.findByRole('button', { name: /Continue with Google/i });
    fireEvent.click(googleBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/cancelled before completion/i);

    // Second click succeeds -> authenticated
    fireEvent.click(googleBtn);
    await waitFor(() => {
      expect(apiClient.fetchMe).toHaveBeenCalledWith('mock-firebase-id-token');
    });

    // Account session page renders and Sign Out clears state back to /sign-in
    const signOutBtn = await screen.findByRole('button', { name: /Sign Out/i });
    fireEvent.click(signOutBtn);
    await waitFor(() => {
      expect(authClient.signOut).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Welcome to MediSlot/i)).toBeInTheDocument();
    });
  });
});
