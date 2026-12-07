import { useState, type ReactElement } from 'react';
import { Route, Routes } from 'react-router-dom';
import { parseWebEnv } from '@medislot/config';
import { BRAND_PALETTE } from '@medislot/design-system';
import { BrandMark } from './components/BrandMark';

const webEnv = parseWebEnv({
  VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
  VITE_APP_ENV: import.meta.env.VITE_APP_ENV,
});

function FoundationShell(): ReactElement {
  const [darkMode, setDarkMode] = useState(false);

  return (
    <div className="ms-canvas px-4 py-6 sm:px-8" data-theme={darkMode ? 'dark' : 'light'}>
      <header className="ms-glass-nav mx-auto flex max-w-5xl items-center justify-between px-5 py-3.5">
        <div className="flex items-center gap-3">
          <BrandMark size={34} />
          <div>
            <span className="text-lg font-bold tracking-tight">MediSlot</span>
            <span className="ml-2 text-xs opacity-75">Milestone 0 Foundation</span>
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

      <main className="mx-auto mt-8 grid max-w-5xl gap-6 md:grid-cols-2">
        <section className="ms-glass-card p-6">
          <p className="text-xs font-semibold uppercase tracking-wider opacity-70">
            Platform Foundation
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">
            Multi-Hospital Token Booking Architecture
          </h1>
          <p className="mt-3 text-sm leading-relaxed opacity-85">
            Milestone 0 establishes the TypeScript monorepo, frosted glass design tokens, strict
            environment validation, and architectural boundaries. Feature workspaces arrive in M1+.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs">
            <span className="ms-glass-pill px-3 py-1">Env: {webEnv.VITE_APP_ENV}</span>
            <span className="ms-glass-pill px-3 py-1">API: {webEnv.VITE_API_BASE_URL}</span>
          </div>
        </section>

        <section className="ms-glass-card p-6">
          <p className="text-xs font-semibold uppercase tracking-wider opacity-70">
            Official Frosted Glass Palette
          </p>
          <div className="mt-4 grid grid-cols-3 gap-3">
            {Object.entries(BRAND_PALETTE).map(([name, hex]) => (
              <div key={name} className="ms-glass-pill flex items-center gap-2 px-3 py-2 text-xs">
                <span
                  className="inline-block h-4 w-4 shrink-0 rounded-full border border-black/15"
                  style={{ backgroundColor: hex }}
                />
                <span className="truncate font-mono">{hex}</span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

export function App(): ReactElement {
  return (
    <Routes>
      <Route path="*" element={<FoundationShell />} />
    </Routes>
  );
}
