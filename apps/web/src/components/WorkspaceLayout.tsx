import { useState, type ReactElement, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

interface NavItem {
  readonly to: string;
  readonly label: string;
  readonly badge?: string;
}

interface WorkspaceLayoutProps {
  readonly children: ReactNode;
}

export function WorkspaceLayout({ children }: WorkspaceLayoutProps): ReactElement {
  const { status, profile } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (status !== 'authenticated') {
    return <div className="mx-auto max-w-6xl">{children}</div>;
  }

  const canAccessHospital = Boolean(
    profile?.staffMemberships.some(
      (m) =>
        m.membershipStatus === 'ACTIVE' &&
        (m.role === 'HOSPITAL_ADMIN' || m.role === 'HOSPITAL_MANAGER'),
    ),
  );

  const navGroups: Array<{ title: string; accentClass: string; items: NavItem[] }> = [
    {
      title: 'Identity & Onboarding',
      accentClass: 'opacity-70',
      items: [
        { to: '/account', label: 'Session & Context' },
        { to: '/onboarding', label: 'Hospital Onboarding' },
        { to: '/invitations/accept', label: 'Accept Invitation' },
      ],
    },
  ];

  if (profile?.isPlatformSuperAdmin) {
    navGroups.push({
      title: 'Platform Governance',
      accentClass: 'text-[#b57a1c] dark:text-[#f8e7a2]',
      items: [{ to: '/admin', label: 'Super Admin Console', badge: 'ROOT' }],
    });
  }

  if (canAccessHospital) {
    navGroups.push({
      title: 'Hospital Operations',
      accentClass: 'text-[#b65a2a] dark:text-[#eda477]',
      items: [{ to: '/hospital', label: 'Hospital Workspace', badge: 'TENANT' }],
    });
  }

  const renderLinks = () => (
    <nav className="space-y-5" aria-label="Workspace navigation">
      {navGroups.map((group) => (
        <div key={group.title}>
          <p className={`px-2 text-[11px] font-bold uppercase tracking-wider ${group.accentClass}`}>
            {group.title}
          </p>
          <ul className="mt-2 space-y-1.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-semibold transition ${
                      isActive
                        ? 'bg-[#eda477] text-[#2a1e17] shadow-sm'
                        : 'ms-glass-pill hover:brightness-105'
                    }`
                  }
                >
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className="rounded-full bg-black/10 px-2 py-0.5 text-[10px]">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="mx-auto mt-6 max-w-6xl">
      <div className="mb-4 flex items-center justify-between lg:hidden">
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="ms-glass-pill cursor-pointer px-4 py-2 text-xs font-semibold"
        >
          {mobileMenuOpen ? 'Hide Workspace Menu' : 'Open Workspace Menu'}
        </button>
        {profile?.selectedContext && (
          <span className="ms-glass-pill px-3 py-1.5 text-xs font-medium">
            {profile.selectedContext.hospitalName} ({profile.selectedContext.role})
          </span>
        )}
      </div>

      {mobileMenuOpen && <aside className="ms-glass-nav mb-4 p-4 lg:hidden">{renderLinks()}</aside>}

      <div className="grid gap-6 lg:grid-cols-12">
        <aside className="ms-glass-nav hidden h-fit p-4 lg:col-span-3 lg:block">
          {renderLinks()}
        </aside>
        <div className="min-w-0 lg:col-span-9">{children}</div>
      </div>
    </div>
  );
}
