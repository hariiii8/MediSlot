import { useState, type ReactElement } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { BrandMark } from './components/BrandMark';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { AcceptInvitationPage } from './pages/AcceptInvitationPage';
import { AccountSessionPage } from './pages/AccountSessionPage';
import { HospitalWorkspacePage } from './pages/HospitalWorkspacePage';
import { OnboardingPage } from './pages/OnboardingPage';
import { SignInPage } from './pages/SignInPage';
import { SuperAdminPage } from './pages/SuperAdminPage';
import { PatientDashboardPage } from './pages/PatientDashboardPage';
import { DiscoveryPage } from './pages/DiscoveryPage';
import { BookingFlowPage } from './pages/BookingFlowPage';
import { PatientFamilyPage } from './pages/PatientFamilyPage';
import { PatientOnboardingPage } from './pages/PatientOnboardingPage';
import { AppointmentsPage } from './pages/AppointmentsPage';
import { BillingStaffWorkspacePage } from './pages/BillingStaffWorkspacePage';
import { DoctorWorkspacePage } from './pages/DoctorWorkspacePage';
import { HospitalManagerWorkspacePage } from './pages/HospitalManagerWorkspacePage';
import { QueueManagerWorkspacePage } from './pages/QueueManagerWorkspacePage';
import { ReceptionistWorkspacePage } from './pages/ReceptionistWorkspacePage';

function AppRoutes(): ReactElement {
  const { status } = useAuth();

  return (
    <WorkspaceLayout>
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
        <Route
          path="/onboarding"
          element={
            <ProtectedRoute>
              <OnboardingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/invitations/accept"
          element={
            <ProtectedRoute>
              <AcceptInvitationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute requiredRoles={['PLATFORM_SUPER_ADMIN']}>
              <SuperAdminPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/hospital"
          element={
            <ProtectedRoute requiredRoles={['HOSPITAL_ADMIN', 'HOSPITAL_MANAGER']}>
              <HospitalWorkspacePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/onboarding/patient"
          element={
            <ProtectedRoute>
              <PatientOnboardingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient"
          element={
            <ProtectedRoute>
              <PatientDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/discover"
          element={
            <ProtectedRoute>
              <DiscoveryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/book"
          element={
            <ProtectedRoute>
              <BookingFlowPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/family"
          element={
            <ProtectedRoute>
              <PatientFamilyPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/appointments"
          element={
            <ProtectedRoute>
              <AppointmentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctor"
          element={
            <ProtectedRoute requiredRoles={['DOCTOR']}>
              <DoctorWorkspacePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/receptionist"
          element={
            <ProtectedRoute requiredRoles={['RECEPTIONIST', 'HOSPITAL_ADMIN', 'HOSPITAL_MANAGER']}>
              <ReceptionistWorkspacePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/queue-manager"
          element={
            <ProtectedRoute requiredRoles={['QUEUE_MANAGER', 'HOSPITAL_ADMIN', 'HOSPITAL_MANAGER']}>
              <QueueManagerWorkspacePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/hospital-manager"
          element={
            <ProtectedRoute requiredRoles={['HOSPITAL_MANAGER', 'HOSPITAL_ADMIN']}>
              <HospitalManagerWorkspacePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/billing"
          element={
            <ProtectedRoute requiredRoles={['BILLING_STAFF', 'HOSPITAL_ADMIN', 'HOSPITAL_MANAGER']}>
              <BillingStaffWorkspacePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="*"
          element={<Navigate to={status === 'authenticated' ? '/account' : '/sign-in'} replace />}
        />
      </Routes>
    </WorkspaceLayout>
  );
}

export function AppShell(): ReactElement {
  const [darkMode, setDarkMode] = useState(false);

  return (
    <div className="ms-canvas px-4 py-6 sm:px-8" data-theme={darkMode ? 'dark' : 'light'}>
      <header className="ms-glass-nav mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
        <div className="flex items-center gap-3">
          <BrandMark size={34} />
          <div>
            <span className="text-lg font-bold tracking-tight">MediSlot</span>
            <span className="ml-2 text-xs opacity-75">Hospital Management Platform</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDarkMode((prev) => !prev)}
          className="ms-glass-pill cursor-pointer px-4 py-1.5 text-sm font-medium"
        >
          {darkMode ? 'Warm Ivory Mode' : 'Deep Cocoa Mode'}
        </button>
      </header>

      <AppRoutes />
    </div>
  );
}

export function App(): ReactElement {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
