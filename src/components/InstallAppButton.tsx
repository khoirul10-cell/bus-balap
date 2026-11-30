import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FolderArchive,
  PackageCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { AppRelease, MobileServerStatus } from '../types/rover';

export interface InstallAppButtonProps {
  readonly compact?: boolean;
  readonly androidRelease?: AppRelease | null;
  readonly statusVersionKey?: number;
}

function formatBytesMb(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const InstallAppButton: React.FC<InstallAppButtonProps> = ({
  compact = false,
  androidRelease = null,
  statusVersionKey = 0,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);
  const [serverStatus, setServerStatus] = useState<MobileServerStatus | null>(null);

  const fetchStatus = useCallback(async (): Promise<void> => {
    try {
      const res = await fetch('/api/mobile/status', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as MobileServerStatus;
        setServerStatus(data);
      }
    } catch {
      // Non-blocking fallback when offline
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus, statusVersionKey]);

  useEffect(() => {
    if (!isModalOpen) return;
    void fetchStatus();
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, fetchStatus]);

  const appUrl =
    serverStatus?.webAppUrl ||
    (typeof window !== 'undefined' ? `${window.location.origin}/` : 'https://buscam-rover.app/');

  const directApkHref = serverStatus?.hasLocalApk
    ? serverStatus.apkDownloadPath
    : androidRelease?.apkUrl
      ? androidRelease.apkUrl
      : null;

  const activeVersion = androidRelease?.versionName || serverStatus?.versionName || '1.0.0';
  const hasDirectApk = Boolean(directApkHref);

  if (isInstalled) {
    return null;
  }

  const handleDirectInstall = async (): Promise<void> => {
    const ok = await install();
    if (ok) {
      setInstallFeedback('Aplikasi berhasil ditambahkan ke layar utama.');
    } else {
      setInstallFeedback('Pemasangan dibatalkan. Anda dapat mengulang kapan saja.');
    }
  };

  const handleCopyUrl = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      setInstallFeedback('Salin manual tautan di kotak URL di bawah.');
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setInstallFeedback(null);
          setIsModalOpen(true);
        }}
        data-testid="install-apk-trigger"
        aria-label="Unduh aplikasi mobile (.APK) dan source Android"
        className={`min-h-[36px] ${
          compact ? 'px-2.5 sm:px-3' : 'px-3 sm:px-3.5'
        } py-1.5 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-[var(--btn-secondary-text)] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer`}
      >
        <Download className="w-3.5 h-3.5 text-[var(--text-primary)] shrink-0" />
        <span className="hidden sm:inline">Unduh App</span>
        <span className="font-mono text-[10px] tracking-[0.02em] px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--status-ready-text)]">
          {hasDirectApk ? 'APK READY' : '.APK'}
        </span>
      </button>

      {isModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsModalOpen(false);
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="install-modal-title"
              data-testid="install-apk-modal"
              className="w-full max-w-lg rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="font-mono text-[11px] tracking-[0.02em] text-[var(--text-muted)]">
                    01/MOBILE APP · ANDROID .APK &amp; CLOUD SOURCE
                  </p>
                  <h2
                    id="install-modal-title"
                    className="font-display text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)]"
                  >
                    Unduh &amp; Pasang di HP Android
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Tutup dialog unduh aplikasi"
                  className="min-h-[36px] min-w-[36px] rounded-md bg-[var(--bg-canvas)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
                {/* Section 01: Direct .APK Download (if uploaded/published) OR Honest Cloud Status */}
                <div className="rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PackageCheck className="w-4 h-4 text-[var(--text-primary)] shrink-0" />
                      <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        01 · File Installer BusCamRover.apk
                      </span>
                    </div>
                    <span
                      className="font-mono text-[10px] px-2 py-0.5 rounded font-medium"
                      style={{
                        color: hasDirectApk ? 'var(--status-ready-text)' : 'var(--status-warn-text)',
                        backgroundColor: hasDirectApk
                          ? 'var(--status-ready-bg)'
                          : 'var(--status-warn-bg)',
                      }}
                    >
                      {hasDirectApk ? `v${activeVersion} · SIAP` : 'BELUM DI-UPLOAD'}
                    </span>
                  </div>

                  {directApkHref ? (
                    <>
                      <p className="text-xs text-[var(--text-secondary)] leading-[1.55]">
                        Berkas installer <span className="font-mono text-[var(--text-primary)]">.apk</span>{' '}
                        tersedia di Cloud ini. Unduh lalu ketuk file untuk memasang langsung di HP
                        Android{serverStatus?.apkSizeBytes ? ` (${formatBytesMb(serverStatus.apkSizeBytes)})` : ''}.
                      </p>
                      {androidRelease?.releaseNotes && (
                        <p className="font-mono text-[11px] text-[var(--text-muted)]">
                          Catatan: {androidRelease.releaseNotes}
                        </p>
                      )}
                      <a
                        href={directApkHref}
                        download="BusCamRover.apk"
                        target={serverStatus?.hasLocalApk ? undefined : '_blank'}
                        rel={serverStatus?.hasLocalApk ? undefined : 'noopener noreferrer'}
                        data-testid="download-apk-file"
                        className="w-full min-h-[42px] px-4 py-2 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <Download className="w-4 h-4" />
                        <span>Unduh BusCamRover.apk (v{activeVersion})</span>
                      </a>
                    </>
                  ) : (
                    <p className="text-xs text-[var(--text-secondary)] leading-[1.55]">
                      Server Cloud ini menjalankan Node.js (belum memiliki Android SDK untuk compile{' '}
                      <span className="font-mono text-[var(--text-primary)]">.apk</span> otomatis).
                      Admin dapat mengunggah <span className="font-mono text-[var(--text-primary)]">.apk</span>{' '}
                      melalui <strong>Panel Admin</strong>, atau pakai Source Android &amp; WebAPK di
                      bawah ini.
                    </p>
                  )}
                </div>

                {/* Section 02: Cloud-Synced Android Studio Source ZIP */}
                <div className="rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FolderArchive className="w-4 h-4 text-[var(--text-primary)] shrink-0" />
                      <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        02 · Source Khusus HP Android (.ZIP)
                      </span>
                    </div>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-muted)]">
                      {serverStatus?.sourceFilesCount ?? 15} FILES · KOTLIN
                    </span>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)] leading-[1.55]">
                    Tersimpan di Cloud ini &amp; otomatis memuat URL web aktif sehingga setiap
                    pembaruan web langsung tersinkron ke aplikasi HP tanpa rebuild APK.
                  </p>

                  <a
                    href={serverStatus?.androidSourceUrl || '/api/mobile/android-source.zip'}
                    download="BusCamRover-Android-Source.zip"
                    data-testid="download-android-source-zip"
                    className="w-full min-h-[40px] px-4 py-2 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] text-[var(--btn-secondary-text)] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Unduh Source Android (.ZIP) + Auto-Build CI</span>
                  </a>
                </div>

                {/* Section 03: Instant Home-Screen WebAPK (Works immediately right now) */}
                <div className="rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-[var(--text-primary)] shrink-0" />
                      <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        03 · Pasang Instan di HP Sekarang (WebAPK)
                      </span>
                    </div>
                    <span
                      className="font-mono text-[10px] px-2 py-0.5 rounded font-medium"
                      style={{
                        color: 'var(--status-ready-text)',
                        backgroundColor: 'var(--status-ready-bg)',
                      }}
                    >
                      SYNC WEB OTOMATIS
                    </span>
                  </div>

                  {isInstallable ? (
                    <button
                      type="button"
                      onClick={() => void handleDirectInstall()}
                      className="w-full min-h-[42px] px-4 py-2 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Pasang Langsung ke Layar Utama</span>
                    </button>
                  ) : isIOS ? (
                    <ol className="text-xs text-[var(--text-secondary)] space-y-1 list-decimal list-inside leading-[1.55]">
                      <li>
                        Buka di <strong className="text-[var(--text-primary)]">Safari</strong> &rarr;
                        ketuk <strong className="text-[var(--text-primary)]">Bagikan (Share)</strong>.
                      </li>
                      <li>
                        Pilih{' '}
                        <strong className="text-[var(--text-primary)]">Tambah ke Layar Utama</strong>.
                      </li>
                    </ol>
                  ) : (
                    <div className="space-y-2.5">
                      <p className="text-xs text-[var(--text-secondary)] leading-[1.55]">
                        Buka URL di{' '}
                        <strong className="text-[var(--text-primary)]">
                          {isAndroid ? 'Chrome Android' : 'Chrome HP'}
                        </strong>{' '}
                        &rarr; ketuk menu <strong className="text-[var(--text-primary)]">⋮</strong> &rarr;{' '}
                        <strong className="text-[var(--text-primary)]">Pasang Aplikasi</strong>, atau
                        kemas jadi <span className="font-mono text-[var(--text-primary)]">.apk</span>{' '}
                        lewat PWABuilder:
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={appUrl}
                          aria-label="URL Aplikasi untuk pengemasan APK"
                          className="flex-1 min-w-0 min-h-[36px] rounded-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-3 py-1.5 font-mono text-[11px] text-[var(--text-secondary)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl()}
                          className="min-h-[36px] px-3 py-1.5 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] text-xs font-medium text-[var(--btn-secondary-text)] inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                        >
                          {copiedUrl ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[var(--status-ready-text)]" />
                              <span>Tersalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Salin</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <a
                          href={appUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-3 py-2 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] text-[var(--btn-secondary-text)] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Buka Tab Penuh</span>
                        </a>
                        <a
                          href="https://www.pwabuilder.com/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-3 py-2 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] text-[var(--btn-secondary-text)] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>PWABuilder .APK</span>
                        </a>
                      </div>
                    </div>
                  )}

                  {installFeedback && (
                    <p className="font-mono text-[11px] text-[var(--status-ready-text)]">
                      {installFeedback}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)] pt-1">
                  <span>RAM 2 GB READY · LAZY 3D · DPR CAP</span>
                  <span>OTA CLOUD SYNC</span>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
