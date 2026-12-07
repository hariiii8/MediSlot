import type { AuthMeResponse } from '@medislot/shared';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../auth/AuthContext';
import { AppShell } from '../App';
import type { AuthApiClient } from '../lib/api-client';
import type { FirebaseAuthUserSnapshot, WebAuthClient } from '../lib/firebase';

function createAuthedClient(user: FirebaseAuthUserSnapshot): WebAuthClient {
  return {
    isConfigured: true,
    onAuthTokenChanged: (cb) => {
      cb(user);
      return () => {};
    },
    sendPhoneOtp: vi.fn(),
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
    disposeRecaptcha: vi.fn(),
  };
}

function createApiMock(profile: AuthMeResponse): AuthApiClient {
  return {
    fetchStatus: vi.fn().mockResolvedValue({
      firebaseAdminConfigured: true,
      databaseConfigured: true,
      supportedProviders: ['phone_otp', 'google_sign_in'],
    }),
    fetchMe: vi.fn().mockResolvedValue(profile),
    selectContext: vi.fn().mockResolvedValue(profile),
    clearContext: vi.fn().mockResolvedValue(profile),
  };
}

describe('M3 Role-Based Navigation & Access Guard UI', () => {
  const mockUser: FirebaseAuthUserSnapshot = {
    uid: 'fb-ui-user',
    displayName: 'UI Tester',
    email: 'ui@medislot.test',
    phoneNumber: null,
    photoURL: null,
    getIdToken: vi.fn().mockResolvedValue('tok'),
  };

  it('shows Super Admin navigation only when backend profile is PLATFORM_SUPER_ADMIN', async () => {
    const superProfile: AuthMeResponse = {
      userId: '11111111-1111-4111-8111-111111111111',
      displayName: 'Super Admin',
      email: 'super@medislot.test',
      emailVerified: true,
      phoneNumber: null,
      avatarUrl: null,
      accountStatus: 'ACTIVE',
      isPlatformSuperAdmin: true,
      availableRoles: ['PLATFORM_SUPER_ADMIN'],
      staffMemberships: [],
      doctorProfile: null,
      patientProfileId: null,
      selectedContext: null,
    };

    render(
      <MemoryRouter initialEntries={['/account']}>
        <AuthProvider
          authClient={createAuthedClient(mockUser)}
          apiClient={createApiMock(superProfile)}
        >
          <AppShell />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Super Admin Console/i)).toBeInTheDocument();
    expect(screen.queryByText(/Hospital Workspace/i)).not.toBeInTheDocument();
  });

  it('blocks Hospital Admin from /admin and displays Hospital Workspace nav', async () => {
    const hospitalAdminProfile: AuthMeResponse = {
      userId: '22222222-2222-4222-8222-222222222222',
      displayName: 'Hospital Admin',
      email: 'admin@hospital.test',
      emailVerified: true,
      phoneNumber: null,
      avatarUrl: null,
      accountStatus: 'ACTIVE',
      isPlatformSuperAdmin: false,
      availableRoles: ['HOSPITAL_ADMIN'],
      staffMemberships: [
        {
          membershipId: '33333333-3333-4333-8333-333333333333',
          hospitalId: '44444444-4444-4444-8444-444444444444',
          hospitalName: 'Sunrise Care',
          branchId: null,
          role: 'HOSPITAL_ADMIN',
          membershipStatus: 'ACTIVE',
        },
      ],
      doctorProfile: null,
      patientProfileId: null,
      selectedContext: null,
    };

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AuthProvider
          authClient={createAuthedClient(mockUser)}
          apiClient={createApiMock(hospitalAdminProfile)}
        >
          <AppShell />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Access Restricted/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Hospital Workspace/i)).toBeInTheDocument();
    expect(screen.queryByText(/Super Admin Console/i)).not.toBeInTheDocument();
  });
});
