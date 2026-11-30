import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Save,
  Search,
  Shield,
  Smartphone,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type {
  AppRelease,
  BusConfig,
  FeedbackState,
  MobileServerStatus,
  UserProfile,
  UserRole,
} from '../types/rover';
import {
  BLUEPRINT_CONSTRAINTS,
  formatTimeShort,
  validateIpHost,
  validatePort,
} from '../utils/roverLogic';
import { BusSideIcon } from './BusIcon';

export interface AdminPanelProps {
  readonly currentUserId: string;
  readonly users: readonly UserProfile[];
  readonly busConfig: BusConfig;
  readonly androidRelease?: AppRelease | null;
  readonly onGetIdToken?: () => Promise<string | null>;
  readonly onMobileStatusChanged?: () => void;
  readonly onSaveAndroidRelease?: (release: {
    versionName: string;
    versionCode: number;
    apkUrl: string;
    releaseNotes: string;
  }) => Promise<void>;
  readonly onUpdateUserRole: (
    targetUid: string,
    updates: { role: UserRole; canControlBus: boolean },
  ) => Promise<void>;
  readonly onSaveBusConfig: (config: {
    name: string;
    ipAddress: string;
    streamPort: number;
    wsPort: number;
    streamPath: string;
    notes: string;
    isActive: boolean;
  }) => Promise<void>;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  currentUserId,
  users,
  busConfig,
  androidRelease = null,
  onGetIdToken,
  onMobileStatusChanged,
  onSaveAndroidRelease,
  onUpdateUserRole,
  onSaveBusConfig,
}) => {
  const [busName, setBusName] = useState(busConfig.name);
  const [ipAddress, setIpAddress] = useState(busConfig.ipAddress);
  const [streamPort, setStreamPort] = useState(String(busConfig.streamPort));
  const [wsPort, setWsPort] = useState(String(busConfig.wsPort));
  const [streamPath, setStreamPath] = useState(busConfig.streamPath);
  const [notes, setNotes] = useState(busConfig.notes);
  const [isActive, setIsActive] = useState(busConfig.isActive);
  const [isSavingBus, setIsSavingBus] = useState(false);
  const [busFeedback, setBusFeedback] = useState<FeedbackState | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [userFeedback, setUserFeedback] = useState<string | null>(null);

  const [releaseVersionName, setReleaseVersionName] = useState(
    androidRelease?.versionName || '1.0.0',
  );
  const [releaseVersionCode, setReleaseVersionCode] = useState(
    String(androidRelease?.versionCode || 1),
  );
  const [releaseApkUrl, setReleaseApkUrl] = useState(androidRelease?.apkUrl || '');
  const [releaseNotes, setReleaseNotes] = useState(
    androidRelease?.releaseNotes || 'Sinkron web real-time & mode ringan RAM 2 GB.',
  );
  const [isSavingRelease, setIsSavingRelease] = useState(false);
  const [isUploadingApk, setIsUploadingApk] = useState(false);
  const [apkFile, setApkFile] = useState<File | null>(null);
  const [mobileStatus, setMobileStatus] = useState<MobileServerStatus | null>(null);
  const [releaseFeedback, setReleaseFeedback] = useState<FeedbackState | null>(null);

  useEffect(() => {
    setBusName(busConfig.name);
    setIpAddress(busConfig.ipAddress);
    setStreamPort(String(busConfig.streamPort));
    setWsPort(String(busConfig.wsPort));
    setStreamPath(busConfig.streamPath);
    setNotes(busConfig.notes);
    setIsActive(busConfig.isActive);
  }, [busConfig]);

  useEffect(() => {
    if (!androidRelease) return;
    setReleaseVersionName(androidRelease.versionName);
    setReleaseVersionCode(String(androidRelease.versionCode));
    setReleaseApkUrl(androidRelease.apkUrl);
    setReleaseNotes(androidRelease.releaseNotes);
  }, [androidRelease]);

  const loadMobileStatus = async (): Promise<void> => {
    try {
      const res = await fetch('/api/mobile/status', { cache: 'no-store' });
      if (res.ok) {
        setMobileStatus((await res.json()) as MobileServerStatus);
      }
    } catch {
      // Ignore offline fetch failure
    }
  };

  useEffect(() => {
    void loadMobileStatus();
  }, []);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.callsign.toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, roleFilter]);

  const handleSaveBus = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setBusFeedback(null);

    const ipCheck = validateIpHost(ipAddress);
    if (!ipCheck.valid) {
      setBusFeedback({ type: 'error', text: ipCheck.error ?? 'IP tidak valid.' });
      return;
    }
    const parsedStream = Number(streamPort);
    const parsedWs = Number(wsPort);
    if (!validatePort(parsedStream) || !validatePort(parsedWs)) {
      setBusFeedback({ type: 'error', text: 'Port harus 1 hingga 65535.' });
      return;
    }
    if (!busName.trim()) {
      setBusFeedback({ type: 'error', text: 'Nama unit bus wajib diisi.' });
      return;
    }

    setIsSavingBus(true);
    try {
      await onSaveBusConfig({
        name: busName.trim().slice(0, BLUEPRINT_CONSTRAINTS.MAX_BUS_NAME),
        ipAddress: ipCheck.sanitized,
        streamPort: parsedStream,
        wsPort: parsedWs,
        streamPath: streamPath.trim() || BLUEPRINT_CONSTRAINTS.DEFAULT_STREAM_PATH,
        notes: notes.trim().slice(0, BLUEPRINT_CONSTRAINTS.MAX_NOTES),
        isActive,
      });
      setBusFeedback({
        type: 'success',
        text: 'Konfigurasi bus tersimpan.',
      });
    } catch (err: unknown) {
      setBusFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi.',
      });
    } finally {
      setIsSavingBus(false);
    }
  };

  const handleUserChange = async (
    target: UserProfile,
    nextRole: UserRole,
    nextControl: boolean,
  ): Promise<void> => {
    setUpdatingUid(target.uid);
    setUserFeedback(null);
    try {
      await onUpdateUserRole(target.uid, { role: nextRole, canControlBus: nextControl });
      setUserFeedback(`Hak akses ${target.displayName} diperbarui.`);
    } catch (err: unknown) {
      setUserFeedback(err instanceof Error ? err.message : 'Gagal memperbarui pengguna.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleSaveRelease = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!onSaveAndroidRelease) return;
    setReleaseFeedback(null);
    const parsedCode = Number(releaseVersionCode);
    if (!Number.isInteger(parsedCode) || parsedCode < 1 || parsedCode > 999999) {
      setReleaseFeedback({ type: 'error', text: 'Build Code harus bilangan bulat 1-999999.' });
      return;
    }
    setIsSavingRelease(true);
    try {
      await onSaveAndroidRelease({
        versionName: releaseVersionName,
        versionCode: parsedCode,
        apkUrl: releaseApkUrl,
        releaseNotes,
      });
      setReleaseFeedback({ type: 'success', text: 'Metadata rilis .APK tersinkron di Firestore.' });
      onMobileStatusChanged?.();
    } catch (err: unknown) {
      setReleaseFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan rilis Android.',
      });
    } finally {
      setIsSavingRelease(false);
    }
  };

  const handleUploadApk = async (): Promise<void> => {
    if (!apkFile) {
      setReleaseFeedback({ type: 'error', text: 'Pilih berkas .apk hasil build terlebih dahulu.' });
      return;
    }
    if (!onGetIdToken) {
      setReleaseFeedback({ type: 'error', text: 'Autentikasi Admin diperlukan untuk unggah APK.' });
      return;
    }
    setReleaseFeedback(null);
    setIsUploadingApk(true);
    try {
      const token = await onGetIdToken();
      if (!token) throw new Error('Token sesi Admin tidak tersedia.');
      const res = await fetch('/api/mobile/upload-apk', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/vnd.android.package-archive',
          'X-Apk-Version-Name': releaseVersionName.trim() || '1.0.0',
          'X-Apk-Version-Code': releaseVersionCode.trim() || '1',
        },
        body: apkFile,
      });
      const data = (await res.json()) as { error?: string; versionName?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengunggah berkas .apk.');
      }
      setApkFile(null);
      await loadMobileStatus();
      onMobileStatusChanged?.();
      setReleaseFeedback({
        type: 'success',
        text: `BusCamRover.apk (v${data.versionName ?? releaseVersionName}) berhasil dipublikasikan ke Cloud.`,
      });
    } catch (err: unknown) {
      setReleaseFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengunggah berkas .apk.',
      });
    } finally {
      setIsUploadingApk(false);
    }
  };

  const handleDeleteCloudApk = async (): Promise<void> => {
    if (!onGetIdToken) return;
    setReleaseFeedback(null);
    try {
      const token = await onGetIdToken();
      if (!token) throw new Error('Token Admin tidak tersedia.');
      const res = await fetch('/api/mobile/apk', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Gagal menghapus APK Cloud.');
      await loadMobileStatus();
      onMobileStatusChanged?.();
      setReleaseFeedback({ type: 'success', text: 'Berkas APK lokal di Cloud telah dihapus.' });
    } catch (err: unknown) {
      setReleaseFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus APK.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="font-mono text-xs tracking-[0.02em] text-[var(--text-muted)]">
            00/ADMIN · PRIVILEGED CONSOLE
          </p>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-[-0.03em] text-[var(--text-primary)] flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[var(--status-ready-text)]" />
            <span>Panel Admin</span>
          </h1>
        </div>
        <div className="text-xs text-[var(--text-secondary)] font-mono">
          TOTAL USERS ·{' '}
          <span className="text-[var(--text-primary)] font-semibold tabular-nums">
            {users.length}
          </span>
        </div>
      </div>

      {/* Section 1: Bus Configuration */}
      <form
        onSubmit={(e) => void handleSaveBus(e)}
        className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-mono text-[11px] tracking-[0.02em] text-[var(--text-muted)]">
              01/FLEET CONFIG · HARDWARE ENDPOINTS
            </p>
            <div className="flex items-center gap-2.5">
              <BusSideIcon className="w-5 h-5 shrink-0" />
              <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                Konfigurasi Unit Bus
              </h2>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-mono text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 rounded border-[var(--border-strong)] bg-[var(--bg-canvas)] accent-[#10B981]"
            />
            <span>Unit Aktif</span>
          </label>
        </div>

        {busFeedback && (
          <div
            role="status"
            className={`rounded-md px-4 py-3 text-xs flex items-center gap-2 border ${
              busFeedback.type === 'success'
                ? 'bg-[var(--status-ready-bg)] border-[#10B981]/30 text-[var(--status-ready-text)]'
                : 'bg-[var(--status-danger-bg)] border-[#EF4444]/30 text-[var(--status-danger-text)]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{busFeedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-2">
            <label
              htmlFor="admin-bus-name"
              className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)] mb-1.5"
            >
              Nama Unit Bus
            </label>
            <input
              id="admin-bus-name"
              type="text"
              value={busName}
              maxLength={BLUEPRINT_CONSTRAINTS.MAX_BUS_NAME}
              onChange={(e) => setBusName(e.target.value)}
              className="w-full min-h-[44px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          <div>
            <label
              htmlFor="admin-bus-ip"
              className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)] mb-1.5"
            >
              IP ESP32-CAM
            </label>
            <input
              id="admin-bus-ip"
              type="text"
              value={ipAddress}
              maxLength={BLUEPRINT_CONSTRAINTS.MAX_IP_LENGTH}
              onChange={(e) => setIpAddress(e.target.value)}
              className="w-full min-h-[44px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          <div>
            <label
              htmlFor="admin-stream-port"
              className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)] mb-1.5"
            >
              Port Stream
            </label>
            <input
              id="admin-stream-port"
              type="number"
              min={BLUEPRINT_CONSTRAINTS.MIN_PORT}
              max={BLUEPRINT_CONSTRAINTS.MAX_PORT}
              value={streamPort}
              onChange={(e) => setStreamPort(e.target.value)}
              className="w-full min-h-[44px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          <div>
            <label
              htmlFor="admin-ws-port"
              className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)] mb-1.5"
            >
              Port WebSocket
            </label>
            <input
              id="admin-ws-port"
              type="number"
              min={BLUEPRINT_CONSTRAINTS.MIN_PORT}
              max={BLUEPRINT_CONSTRAINTS.MAX_PORT}
              value={wsPort}
              onChange={(e) => setWsPort(e.target.value)}
              className="w-full min-h-[44px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="admin-stream-path"
              className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)] mb-1.5"
            >
              Path Stream
            </label>
            <input
              id="admin-stream-path"
              type="text"
              value={streamPath}
              maxLength={BLUEPRINT_CONSTRAINTS.MAX_STREAM_PATH}
              onChange={(e) => setStreamPath(e.target.value)}
              className="w-full min-h-[44px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="admin-bus-notes"
              className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)] mb-1.5"
            >
              Catatan Unit
            </label>
            <input
              id="admin-bus-notes"
              type="text"
              value={notes}
              maxLength={BLUEPRINT_CONSTRAINTS.MAX_NOTES}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[44px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSavingBus}
            className="min-h-[44px] px-5 py-2.5 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{isSavingBus ? 'Menyimpan...' : 'Simpan Konfigurasi'}</span>
          </button>
        </div>
      </form>

      {/* Section 2: User Management */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="font-mono text-[11px] tracking-[0.02em] text-[var(--text-muted)]">
              02/USER ACCESS · RBAC DIRECTORY
            </p>
            <div className="flex items-center gap-2.5">
              <Users className="w-5 h-5 text-[var(--text-primary)]" />
              <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                Daftar Pengguna
              </h2>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari pengguna..."
                aria-label="Cari pengguna"
                className="w-full sm:w-56 min-h-[40px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] pl-9 pr-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-md">
              {(['all', 'admin', 'operator', 'viewer'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-mono capitalize whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] ${
                    roleFilter === r
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {r === 'all' ? 'Semua' : r}
                </button>
              ))}
            </div>
          </div>
        </div>

        {userFeedback && (
          <div
            role="status"
            className="rounded-md bg-[var(--status-ready-bg)] border border-[#10B981]/30 px-4 py-2.5 text-xs text-[var(--status-ready-text)]"
          >
            {userFeedback}
          </div>
        )}

        {filteredUsers.length === 0 ? (
          <div className="py-8 text-center text-sm text-[var(--text-muted)] font-mono">
            Tidak ada pengguna ditemukan.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {filteredUsers.map((u) => {
              const isSelf = u.uid === currentUserId;
              const busy = updatingUid === u.uid;
              return (
                <div
                  key={u.uid}
                  className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {u.photoURL ? (
                      <img
                        src={u.photoURL}
                        alt={u.displayName}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-md object-cover border border-[var(--border-strong)] shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-center text-xs font-mono font-bold text-[var(--text-primary)] shrink-0">
                        {u.displayName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {u.displayName}
                        </span>
                        {isSelf && (
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--status-ready-bg)] text-[var(--status-ready-text)] font-medium">
                            ANDA
                          </span>
                        )}
                        {u.controlRequested && !u.canControlBus && (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--status-warn-bg)] text-[var(--status-warn-text)] font-semibold border border-[#F59E0B]/30">
                            MINTA KENDALI
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)] mt-0.5">
                        <span className="truncate">{u.email}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[var(--text-secondary)]">
                          {u.callsign}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{u.preferredIp}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatTimeShort(u.lastActiveAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <select
                      aria-label={`Peran untuk ${u.displayName}`}
                      value={u.role}
                      disabled={busy || isSelf}
                      onChange={(e) =>
                        void handleUserChange(u, e.target.value as UserRole, u.canControlBus)
                      }
                      className="min-h-[40px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)] disabled:opacity-50"
                    >
                      <option value="admin">Admin</option>
                      <option value="operator">Operator</option>
                      <option value="viewer">Viewer</option>
                    </select>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleUserChange(u, u.role, !u.canControlBus)}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-md border text-xs font-mono font-medium transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] ${
                        u.canControlBus
                          ? 'bg-[var(--status-ready-bg)] border-[#10B981]/30 text-[var(--status-ready-text)] hover:opacity-85'
                          : 'bg-[var(--status-danger-bg)] border-[#EF4444]/30 text-[var(--status-danger-text)] hover:opacity-85'
                      }`}
                    >
                      {u.canControlBus ? 'Kendali Aktif' : 'Kendali Dibekukan'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 3: Mobile Android Release & APK Hosting */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="font-mono text-[11px] tracking-[0.02em] text-[var(--text-muted)]">
              03/MOBILE RELEASE · KELOLA .APK ANDROID
            </p>
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-5 h-5 text-[var(--text-primary)]" />
              <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                Publikasi Aplikasi HP (.APK)
              </h2>
            </div>
          </div>

          <a
            href="/api/mobile/android-source.zip"
            download="BusCamRover-Android-Source.zip"
            className="min-h-[38px] px-3.5 py-1.5 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] text-[var(--btn-secondary-text)] text-xs font-medium inline-flex items-center gap-2 shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Source Android (.ZIP)</span>
          </a>
        </div>

        {releaseFeedback && (
          <div
            role="status"
            className={`rounded-md px-4 py-3 text-xs flex items-center gap-2 border ${
              releaseFeedback.type === 'success'
                ? 'bg-[var(--status-ready-bg)] border-[#10B981]/30 text-[var(--status-ready-text)]'
                : 'bg-[var(--status-danger-bg)] border-[#EF4444]/30 text-[var(--status-danger-text)]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{releaseFeedback.text}</span>
          </div>
        )}

        {/* Upload compiled .apk directly to Cloud */}
        <div className="rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Unggah File BusCamRover.apk ke Cloud Server
            </span>
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              {mobileStatus?.hasLocalApk
                ? `TERPASANG (${((mobileStatus.apkSizeBytes ?? 0) / (1024 * 1024)).toFixed(1)} MB)`
                : 'BELUM ADA FILE .APK'}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <input
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              aria-label="Pilih berkas Android .apk"
              onChange={(e) => setApkFile(e.target.files?.[0] ?? null)}
              className="flex-1 text-xs font-mono text-[var(--text-secondary)] file:mr-3 file:py-2 file:px-3 file:rounded-md file:border file:border-[var(--border-hairline)] file:bg-[var(--bg-surface)] file:text-xs file:font-medium file:text-[var(--text-primary)] cursor-pointer"
            />
            <button
              type="button"
              disabled={isUploadingApk || !apkFile}
              onClick={() => void handleUploadApk()}
              className="min-h-[40px] px-4 py-2 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isUploadingApk ? 'Mengunggah...' : 'Unggah .APK'}</span>
            </button>
            {mobileStatus?.hasLocalApk && (
              <button
                type="button"
                onClick={() => void handleDeleteCloudApk()}
                aria-label="Hapus APK dari Cloud"
                className="min-h-[40px] px-3 py-2 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] text-[var(--status-danger-text)] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            )}
          </div>
        </div>

        {/* Persistent Firestore Release Metadata */}
        <form onSubmit={(e) => void handleSaveRelease(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="admin-apk-version"
                className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)] mb-1.5"
              >
                Versi Aplikasi
              </label>
              <input
                id="admin-apk-version"
                type="text"
                value={releaseVersionName}
                maxLength={24}
                onChange={(e) => setReleaseVersionName(e.target.value)}
                className="w-full min-h-[42px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-apk-code"
                className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)] mb-1.5"
              >
                Build Code
              </label>
              <input
                id="admin-apk-code"
                type="number"
                min={1}
                max={999999}
                value={releaseVersionCode}
                onChange={(e) => setReleaseVersionCode(e.target.value)}
                className="w-full min-h-[42px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-apk-url"
                className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)] mb-1.5"
              >
                URL Mirror .APK (HTTPS Opsional)
              </label>
              <input
                id="admin-apk-url"
                type="url"
                value={releaseApkUrl}
                maxLength={512}
                placeholder="https://.../BusCamRover.apk"
                onChange={(e) => setReleaseApkUrl(e.target.value)}
                className="w-full min-h-[42px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-apk-notes"
              className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[var(--text-secondary)] mb-1.5"
            >
              Catatan Rilis Mobile
            </label>
            <input
              id="admin-apk-notes"
              type="text"
              value={releaseNotes}
              maxLength={300}
              onChange={(e) => setReleaseNotes(e.target.value)}
              className="w-full min-h-[42px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSavingRelease}
              className="min-h-[42px] px-5 py-2 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] text-[var(--btn-secondary-text)] disabled:opacity-60 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{isSavingRelease ? 'Menyimpan...' : 'Simpan Metadata Rilis'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
