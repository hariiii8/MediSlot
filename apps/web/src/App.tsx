import { useState, type ReactElement } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { BrandMark } from './components/BrandMark';
import { AccountSessionPage } from './pages/AccountSessionPage';
import { SignInPage } from './pages/SignInPage';

function AppRoutes(): ReactElement {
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
      <Route
        path="*"
        element={<Navigate to={status === 'authenticated' ? '/account' : '/sign-in'} replace />}
      />
    </Routes>
  );
}

export function AppShell(): ReactElement {
  const [darkMode, setDarkMode] = useState(false);

  return (
    <div className="ms-canvas px-4 py-6 sm:px-8" data-theme={darkMode ? 'dark' : 'light'}>
      <header className="ms-glass-nav mx-auto flex max-w-5xl items-center justify-between px-5 py-3.5">
        <div className="flex items-center gap-3">
          <BrandMark size={34} />
          <div>
            <span className="text-lg font-bold tracking-tight">MediSlot</span>
            <span className="ml-2 text-xs opacity-75">Milestone 2 Auth</span>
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
