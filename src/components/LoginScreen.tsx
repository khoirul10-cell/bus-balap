import React from 'react';
import { ArrowRight, Wifi } from 'lucide-react';
import type { AppRelease, ResolvedTheme, ThemePreference } from '../types/rover';
import { BusLogoMark } from './BusIcon';
import { InstallAppButton } from './InstallAppButton';
import { ThemeToggle } from './ThemeToggle';

export interface LoginScreenProps {
  readonly onGoogleLogin: () => void;
  readonly onEnterDemo: () => void;
  readonly isLoading: boolean;
  readonly errorMessage: string | null;
  readonly themePreference: ThemePreference;
  readonly resolvedTheme: ResolvedTheme;
  readonly androidRelease?: AppRelease | null;
  readonly onCycleTheme: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onGoogleLogin,
  onEnterDemo,
  isLoading,
  errorMessage,
  themePreference,
  resolvedTheme,
  androidRelease = null,
  onCycleTheme,
}) => {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] bg-precision-grid text-[var(--text-primary)] flex flex-col justify-between transition-colors duration-200">
      <header className="sticky top-0 z-30 h-14 bg-[var(--bg-canvas-nav)] backdrop-blur-md border-b border-[var(--border-hairline)] px-4 sm:px-8">
        <div className="max-w-6xl mx-auto h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center">
              <BusLogoMark className="w-6 h-6" />
            </div>
            <span className="font-display text-base font-bold tracking-[-0.03em] text-[var(--text-primary)] whitespace-nowrap">
              BusCam Rover
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <InstallAppButton compact androidRelease={androidRelease} />
            <ThemeToggle
              preference={themePreference}
              resolvedTheme={resolvedTheme}
              onCycle={onCycleTheme}
            />
          </div>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto my-auto px-4 sm:px-8 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <p className="font-mono text-xs tracking-[0.02em] text-[var(--text-muted)]">
              01/OVERVIEW · ESP32-CAM · L298N · WEBSOCKET
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[var(--text-primary)] leading-[1.08] [text-wrap:balance]">
              Kendalikan Bus & Kamera ESP32-CAM Real-Time
            </h1>
            <p className="text-[15px] sm:text-base text-[var(--text-secondary)] max-w-xl leading-[1.6]">
              Video MJPEG langsung dan kendali motor WebSocket dari laptop maupun ponsel.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <article className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-lg p-5 flex flex-col justify-between gap-4 transition-colors">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs tracking-[0.02em] text-[var(--text-muted)]">
                    01 · VIDEO FEED
                  </span>
                  <span
                    className="font-mono text-[11px] px-2 py-0.5 rounded-md font-medium"
                    style={{
                      color: 'var(--status-ready-text)',
                      backgroundColor: 'var(--status-ready-bg)',
                    }}
                  >
                    PORT 80
                  </span>
                </div>
                <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                  Stream MJPEG
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-[1.55] line-clamp-2">
                  Tampilan kamera langsung dengan tangkapan foto instan dan layar penuh.
                </p>
              </div>
              <button
                type="button"
                onClick={onEnterDemo}
                className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--text-primary)] hover:text-[var(--text-secondary)] w-fit cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] rounded"
              >
                <span>Buka Simulasi POV</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </article>

            <article className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-lg p-5 flex flex-col justify-between gap-4 transition-colors">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs tracking-[0.02em] text-[var(--text-muted)]">
                    02 · MOTOR DRIVE
                  </span>
                  <span
                    className="font-mono text-[11px] px-2 py-0.5 rounded-md font-medium"
                    style={{
                      color: 'var(--status-ready-text)',
                      backgroundColor: 'var(--status-ready-bg)',
                    }}
                  >
                    PORT 81
                  </span>
                </div>
                <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                  Sentuh & WASD
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-[1.55] line-clamp-2">
                  D-Pad ergonomis di ponsel dan kontrol keyboard via WebSocket real-time.
                </p>
              </div>
              <button
                type="button"
                onClick={onEnterDemo}
                className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--text-primary)] hover:text-[var(--text-secondary)] w-fit cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] rounded"
              >
                <span>Uji Kendali Motor</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </article>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg p-6 sm:p-7 space-y-6">
            <div className="space-y-1.5">
              <p className="font-mono text-xs tracking-[0.02em] text-[var(--text-muted)]">
                02/ACCESS · AUTHENTICATION
              </p>
              <h2 className="font-display text-xl font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
                Masuk ke Dashboard
              </h2>
              <p className="text-sm text-[var(--text-secondary)] leading-[1.6]">
                Sinkronkan profil dan koneksi bus via akun Google.
              </p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-md px-3.5 py-2.5 text-xs border border-[#EF4444]/40"
                style={{
                  color: 'var(--status-danger-text)',
                  backgroundColor: 'var(--status-danger-bg)',
                }}
              >
                {errorMessage}
              </div>
            )}

            <div className="space-y-3">
              <button
                type="button"
                onClick={onGoogleLogin}
                disabled={isLoading}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] font-semibold text-sm flex items-center justify-center gap-3 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81"
                  />
                </svg>
                <span>{isLoading ? 'Menghubungkan Google...' : 'Masuk dengan Akun Google'}</span>
              </button>

              <button
                type="button"
                onClick={onEnterDemo}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-[var(--btn-secondary-text)] text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Wifi className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>Mode Pratinjau</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      <div className="h-4" aria-hidden="true" />
    </div>
  );
};
