import type { ApplicationRole } from '@medislot/shared';
import type { ReactElement, ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

export interface ProtectedRouteProps {
  readonly children: ReactNode;
  readonly requiredRoles?: ReadonlyArray<ApplicationRole>;
}

/**
 * Supplementary client-side route guard.
 * Authoritative RBAC and tenant isolation are always enforced by apps/api.
 */
export function ProtectedRoute({ children, requiredRoles }: ProtectedRouteProps): ReactElement {
  const { status, profile, isSyncingProfile } = useAuth();
  const location = useLocation();

  if (status === 'initializing') {
    return (
      <div className="mx-auto mt-12 max-w-md px-4">
        <div className="ms-glass-card p-6 text-center" role="status" aria-live="polite">
          <p className="text-sm font-semibold">Verifying your MediSlot session...</p>
          <p className="mt-1 text-xs opacity-75">Checking Firebase authentication state</p>
        </div>
      </div>
    );
  }

  if (status !== 'authenticated') {
    return <Navigate to="/sign-in" state={{ from: location.pathname }} replace />;
  }

  if (requiredRoles && requiredRoles.length > 0) {
    if (isSyncingProfile || !profile) {
      return (
        <div className="mx-auto mt-12 max-w-md px-4">
          <div className="ms-glass-card p-6 text-center" role="status">
            <p className="text-sm font-semibold">Loading authorized permissions...</p>
          </div>
        </div>
      );
    }

    const hasPermittedRole = requiredRoles.some((role) => profile.availableRoles.includes(role));
    if (!hasPermittedRole) {
      return (
        <div className="mx-auto mt-12 max-w-lg px-4">
          <div className="ms-glass-elevated p-6" role="alert">
            <h2 className="text-lg font-bold">Access Restricted</h2>
            <p className="mt-2 text-sm opacity-80">
              Your MediSlot account does not have the required backend-verified permissions to open
              this view.
            </p>
          </div>
        </div>
      );
    }
  }

  return <>{children}</>;
}
