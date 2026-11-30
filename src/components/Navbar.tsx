import React from 'react';
import { Activity, Gamepad2, LogIn, LogOut, Shield, User as UserIcon } from 'lucide-react';
import type {
  AppRelease,
  AppTab,
  ResolvedTheme,
  ThemePreference,
  WsConnectionStatus,
} from '../types/rover';
import { BusLogoMark } from './BusIcon';
import { InstallAppButton } from './InstallAppButton';
import { ThemeToggle } from './ThemeToggle';

interface NavItem {
  readonly id: AppTab;
  readonly label: string;
  readonly mobileLabel: string;
  readonly icon: React.ReactNode;
}

export interface NavbarProps {
  readonly activeTab: AppTab;
  readonly isAdmin: boolean;
  readonly isDemoMode: boolean;
  readonly wsStatus: WsConnectionStatus;
  readonly themePreference: ThemePreference;
  readonly resolvedTheme: ResolvedTheme;
  readonly androidRelease?: AppRelease | null;
  readonly mobileStatusKey?: number;
  readonly onCycleTheme: () => void;
  readonly onSelectTab: (tab: AppTab) => void;
  readonly onGoogleLogin: () => void;
  readonly onSignOut: () => void;
}

const STATUS_DISPLAY: Record<WsConnectionStatus, { readonly text: string; readonly colorVar: string }> = {
  connected: { text: 'LIVE', colorVar: 'var(--status-ready-text)' },
  connecting: { text: 'SYNC', colorVar: 'var(--status-warn-text)' },
  error: { text: 'ERR', colorVar: 'var(--status-danger-text)' },
  disconnected: { text: 'IDLE', colorVar: 'var(--text-muted)' },
  simulated: { text: 'SIM', colorVar: 'var(--status-ready-text)' },
};

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  isAdmin,
  isDemoMode,
  wsStatus,
  themePreference,
  resolvedTheme,
  androidRelease = null,
  mobileStatusKey = 0,
  onCycleTheme,
  onSelectTab,
  onGoogleLogin,
  onSignOut,
}) => {
  const navItems: readonly NavItem[] = [
    { id: 'cockpit', label: 'Kokpit', mobileLabel: 'Kokpit', icon: <Gamepad2 className="w-5 h-5" /> },
    { id: 'logs', label: 'Log', mobileLabel: 'Log', icon: <Activity className="w-5 h-5" /> },
    { id: 'profile', label: 'Profil', mobileLabel: 'Profil', icon: <UserIcon className="w-5 h-5" /> },
    ...(isAdmin
      ? [
          {
            id: 'admin' as AppTab,
            label: 'Admin',
            mobileLabel: 'Admin',
            icon: <Shield className="w-5 h-5" />,
          },
        ]
      : []),
  ];

  const statusMeta = STATUS_DISPLAY[wsStatus];

  return (
    <>
      {/* Sticky Top Navbar (only element allowed backdrop-blur per Part 4) */}
      <header className="sticky top-0 z-30 h-14 md:h-16 bg-[var(--bg-canvas-nav)] backdrop-blur-md border-b border-[var(--border-hairline)] px-3 sm:px-6 transition-colors duration-200">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
          <a
            href="#kokpit"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('cockpit');
            }}
            className="flex items-center gap-2 font-display text-[15px] sm:text-lg font-bold tracking-[-0.03em] text-[var(--text-primary)] whitespace-nowrap min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] rounded-md px-0.5 sm:px-1"
          >
            <BusLogoMark className="w-6 h-6 shrink-0" />
            <span className="truncate">BusCam Rover</span>
          </a>

          <nav className="hidden md:flex items-center gap-6" aria-label="Navigasi utama">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] ${
                    active
                      ? 'text-[var(--text-primary)] border-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span
              className="hidden sm:inline md:hidden font-mono text-[11px] tracking-[0.02em] font-semibold"
              style={{ color: statusMeta.colorVar }}
            >
              {statusMeta.text}
            </span>
            <InstallAppButton
              compact
              androidRelease={androidRelease}
              statusVersionKey={mobileStatusKey}
            />
            <ThemeToggle
              preference={themePreference}
              resolvedTheme={resolvedTheme}
              onCycle={onCycleTheme}
              compact
            />
            {isDemoMode ? (
              <button
                type="button"
                onClick={onGoogleLogin}
                className="min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-[var(--btn-secondary-text)] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Solid Mobile Bottom Bar (no backdrop-blur per Part 4) */}
      <nav
        aria-label="Navigasi seluler"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-15 bg-[var(--bg-canvas)] border-t border-[var(--border-hairline)] transition-colors duration-200"
      >
        <div
          className={`h-full grid ${
            navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
          } items-center`}
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--border-strong)] ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.icon}
                <span className="text-[11px] font-medium tracking-tight">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
