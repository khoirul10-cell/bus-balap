import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Globe, Plug, PlugZap, RotateCcw, Wifi } from 'lucide-react';
import { ActivityLogView } from './components/ActivityLogView';
import { AdminPanel } from './components/AdminPanel';
import { ControlDeck } from './components/ControlDeck';
import { LoginScreen } from './components/LoginScreen';
import { Navbar } from './components/Navbar';
import { ProfileView } from './components/ProfileView';
import { StreamViewport } from './components/StreamViewport';
import { auth, googleProvider } from './firebase/config';
import {
  adminSaveAndroidRelease,
  adminSaveBusConfig,
  adminUpdateUser,
  ensureUserProfile,
  logControlEvent,
  requestBusControl,
  subscribeAdminMarker,
  subscribeAllUsers,
  subscribeAndroidRelease,
  subscribeBusConfig,
  subscribeControlLogs,
  subscribeUserProfile,
  updateOwnProfile,
} from './firebase/firestoreService';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { useRoverController } from './hooks/useRoverController';
import { useThemeMode } from './hooks/useThemeMode';
import type {
  AppRelease,
  AppTab,
  BusConfig,
  ConnectionSettings,
  ControlLog,
  ControlLogEventType,
  UserProfile,
  UserRole,
  WsConnectionStatus,
} from './types/rover';
import {
  BLUEPRINT_CONSTRAINTS,
  BUSCAM_STORAGE_KEYS,
  canAccessAdminPanel,
  generateLogId,
  loadConnectionSettings,
  resolveConnectionEndpoints,
  resolveSafeActiveTab,
  saveConnectionSettings,
  validateIpHost,
  validateTunnelUrl,
} from './utils/roverLogic';

const TOAST_DURATION_MS = 4500;

const DEMO_PROFILE: UserProfile = {
  uid: 'demo-operator-01',
  email: 'operator.pratinjau@buscam.local',
  displayName: 'Operator Pratinjau',
  callsign: 'KING-01',
  role: 'operator',
  canControlBus: true,
  preferredIp: BLUEPRINT_CONSTRAINTS.DEFAULT_ESP32_IP,
  lastActiveAt: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
};

const DEFAULT_BUS_CONFIG: BusConfig = {
  busId: BLUEPRINT_CONSTRAINTS.DEFAULT_BUS_ID,
  name: BLUEPRINT_CONSTRAINTS.DEFAULT_BUS_NAME,
  ipAddress: BLUEPRINT_CONSTRAINTS.DEFAULT_ESP32_IP,
  streamPort: BLUEPRINT_CONSTRAINTS.DEFAULT_STREAM_PORT,
  wsPort: BLUEPRINT_CONSTRAINTS.DEFAULT_WS_PORT,
  streamPath: BLUEPRINT_CONSTRAINTS.DEFAULT_STREAM_PATH,
  notes: 'ESP32-CAM AI-Thinker · Driver L298N (IN1-IN4: 14,15,13,12) · Telegram /foto',
  isActive: true,
  updatedBy: 'system',
  createdAt: new Date(),
  updatedAt: new Date(),
};

const STATUS_LABELS: Record<WsConnectionStatus, { readonly text: string; readonly colorClass: string }> = {
  connected: { text: 'TERHUBUNG', colorClass: 'text-[var(--status-ready-text)]' },
  connecting: { text: 'MENGHUBUNGKAN...', colorClass: 'text-[var(--status-warn-text)]' },
  error: { text: 'GAGAL KONEKSI', colorClass: 'text-[var(--status-danger-text)]' },
  disconnected: { text: 'TERPUTUS', colorClass: 'text-[var(--text-muted)]' },
  simulated: { text: 'SIMULASI AKTIF', colorClass: 'text-[var(--status-ready-text)]' },
};

export default function App() {
  const { preference: themePreference, resolvedTheme, cycleTheme } = useThemeMode();
  const isOnline = useOnlineStatus();

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  });

  const [activeTab, setActiveTab] = useState<AppTab>('cockpit');

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [hasAdminMarker, setHasAdminMarker] = useState(false);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [busConfig, setBusConfig] = useState<BusConfig>(DEFAULT_BUS_CONFIG);
  const [androidRelease, setAndroidRelease] = useState<AppRelease | null>(null);
  const [mobileStatusKey, setMobileStatusKey] = useState(0);
  const [controlLogs, setControlLogs] = useState<ControlLog[]>([]);

  const [demoProfile, setDemoProfile] = useState<UserProfile>(DEMO_PROFILE);
  const [demoLogs, setDemoLogs] = useState<ControlLog[]>([
    {
      logId: 'demo-log-1',
      userId: DEMO_PROFILE.uid,
      userName: DEMO_PROFILE.displayName,
      busIp: BLUEPRINT_CONSTRAINTS.DEFAULT_ESP32_IP,
      eventType: 'connect',
      detail: 'Mode Simulasi aktif · siap menerima perintah W A S D',
      createdAt: new Date(),
    },
  ]);

  const [initialConn] = useState<ConnectionSettings>(() => loadConnectionSettings());
  const [connectionSettings, setConnectionSettings] = useState<ConnectionSettings>(initialConn);
  const [streamVideoInput, setStreamVideoInput] = useState<string>(initialConn.streamVideoUrl);
  const [websocketInput, setWebsocketInput] = useState<string>(initialConn.websocketUrl);
  const [isSimulated, setIsSimulated] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [invertFB, setInvertFB] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = localStorage.getItem(BUSCAM_STORAGE_KEYS.INVERT_FB);
    return saved !== null ? saved === 'true' : true;
  });
  const [invertLR, setInvertLR] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = localStorage.getItem(BUSCAM_STORAGE_KEYS.INVERT_LR);
    return saved !== null ? saved === 'true' : true;
  });

  const handleToggleInvertFB = useCallback((next: boolean) => {
    setInvertFB(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem(BUSCAM_STORAGE_KEYS.INVERT_FB, String(next));
    }
  }, []);

  const handleToggleInvertLR = useCallback((next: boolean) => {
    setInvertLR(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem(BUSCAM_STORAGE_KEYS.INVERT_LR, String(next));
    }
  }, []);

  const effectiveProfile = isDemoMode ? demoProfile : userProfile;
  const effectiveBusConfig = busConfig;
  const effectiveUsers = isDemoMode ? [] : allUsers;
  const effectiveLogs = isDemoMode ? demoLogs : controlLogs;

  const resolvedEndpoints = useMemo(
    () => resolveConnectionEndpoints(connectionSettings),
    [connectionSettings],
  );

  const isAdmin = useMemo(
    () =>
      canAccessAdminPanel({
        isDemoMode,
        email: firebaseUser?.email,
        emailVerified: Boolean(firebaseUser?.emailVerified),
        profileRole: userProfile?.role,
        hasAdminMarker,
      }),
    [isDemoMode, firebaseUser?.email, firebaseUser?.emailVerified, userProfile?.role, hasAdminMarker],
  );

  useEffect(() => {
    setActiveTab((prev) => resolveSafeActiveTab(prev, isAdmin, 'cockpit'));
  }, [isAdmin]);

  const canControlBus = useMemo(() => {
    if (!effectiveProfile) return false;
    return effectiveProfile.canControlBus && effectiveProfile.role !== 'viewer';
  }, [effectiveProfile]);

  const showNotice = useCallback((msg: string): void => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), TOAST_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const recordLog = useCallback(
    async (eventType: ControlLogEventType, detail: string): Promise<void> => {
      const actorName = effectiveProfile?.displayName ?? 'Operator';
      const actorId = effectiveProfile?.uid ?? 'anon';
      if (isDemoMode) {
        setDemoLogs((prev) => [
          {
            logId: generateLogId(),
            userId: actorId,
            userName: actorName,
            busIp: resolvedEndpoints.targetDisplay,
            eventType,
            detail,
            createdAt: new Date(),
          },
          ...prev,
        ]);
        return;
      }
      if (firebaseUser) {
        try {
          await logControlEvent(
            firebaseUser.uid,
            actorName,
            resolvedEndpoints.targetDisplay,
            eventType,
            detail,
          );
        } catch {
          // Non-blocking audit log error
        }
      }
    },
    [effectiveProfile, isDemoMode, resolvedEndpoints.targetDisplay, firebaseUser],
  );

  const {
    wsStatus,
    signalQuality,
    activeCommand,
    setWsStatus,
    connectWebSocket,
    disconnectWebSocket,
    sendMotorCommand,
    triggerEmergencyStop,
  } = useRoverController({
    wsUrl: resolvedEndpoints.wsUrl,
    targetDisplay: resolvedEndpoints.targetDisplay,
    isSimulated,
    canControlBus,
    isCockpitActive: activeTab === 'cockpit',
    isAuthenticatedOrDemo: Boolean(firebaseUser || isDemoMode),
    invertFB,
    invertLR,
    onNotice: showNotice,
    onRecordLog: recordLog,
  });

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setIsDemoMode(false);
        try {
          await ensureUserProfile(user);
        } catch (err: unknown) {
          setAuthError(err instanceof Error ? err.message : 'Gagal memuat profil.');
        }
      } else {
        setUserProfile(null);
        setHasAdminMarker(false);
        setAllUsers([]);
        setControlLogs([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsubRelease = subscribeAndroidRelease(setAndroidRelease);
    return () => unsubRelease();
  }, []);

  useEffect(() => {
    if (!firebaseUser || isDemoMode) return;

    const unsubProfile = subscribeUserProfile(firebaseUser.uid, (prof) => {
      setUserProfile(prof);
    });

    const unsubAdminMarker = subscribeAdminMarker(firebaseUser.uid, setHasAdminMarker);

    const unsubBus = subscribeBusConfig(BLUEPRINT_CONSTRAINTS.DEFAULT_BUS_ID, (cfg) => {
      if (cfg) {
        setBusConfig(cfg);
      }
    });

    return () => {
      unsubProfile();
      unsubAdminMarker();
      unsubBus();
    };
  }, [firebaseUser, isDemoMode]);

  useEffect(() => {
    if (!firebaseUser || isDemoMode) return;
    const unsubLogs = subscribeControlLogs(firebaseUser.uid, isAdmin, setControlLogs);
    let unsubUsers: (() => void) | undefined;
    if (isAdmin) {
      unsubUsers = subscribeAllUsers(setAllUsers);
    } else {
      setAllUsers([]);
    }
    return () => {
      unsubLogs();
      if (unsubUsers) unsubUsers();
    };
  }, [firebaseUser, isDemoMode, isAdmin]);

  const handleGoogleLogin = async (): Promise<void> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Login Google dibatalkan atau gagal.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async (): Promise<void> => {
    disconnectWebSocket();
    if (isDemoMode) {
      setIsDemoMode(false);
      setActiveTab('cockpit');
      return;
    }
    await signOut(auth);
    setActiveTab('cockpit');
  };

  const handleApplyConnection = (e: React.FormEvent): void => {
    e.preventDefault();
    const cleanVideo =
      streamVideoInput.trim() || BLUEPRINT_CONSTRAINTS.DEFAULT_STREAM_VIDEO_URL;
    const cleanWs =
      websocketInput.trim() || BLUEPRINT_CONSTRAINTS.DEFAULT_WEBSOCKET_URL;

    const nextSettings: ConnectionSettings = {
      streamVideoUrl: cleanVideo,
      websocketUrl: cleanWs,
    };

    setConnectionSettings(nextSettings);
    saveConnectionSettings(nextSettings);

    const nextResolved = resolveConnectionEndpoints(nextSettings);

    if (!isSimulated) {
      connectWebSocket(nextResolved.wsUrl);
      showNotice(`Pengaturan disimpan · Menghubungkan ke ${nextResolved.targetDisplay}...`);
    } else {
      showNotice('Pengaturan jaringan disimpan ke browser.');
    }
  };

  const handleResetDefaultConnection = (): void => {
    const defaultVideo = BLUEPRINT_CONSTRAINTS.DEFAULT_STREAM_VIDEO_URL;
    const defaultWs = BLUEPRINT_CONSTRAINTS.DEFAULT_WEBSOCKET_URL;
    setStreamVideoInput(defaultVideo);
    setWebsocketInput(defaultWs);
    const resetSettings: ConnectionSettings = {
      streamVideoUrl: defaultVideo,
      websocketUrl: defaultWs,
    };
    setConnectionSettings(resetSettings);
    saveConnectionSettings(resetSettings);
    showNotice('Pengaturan jaringan dikembalikan ke default.');
  };

  const handleSaveOwnProfile = async (updates: {
    displayName: string;
    callsign: string;
    preferredIp: string;
  }): Promise<void> => {
    if (isDemoMode) {
      setDemoProfile((prev) => ({
        ...prev,
        ...updates,
        updatedAt: new Date(),
      }));
      return;
    }
    if (!firebaseUser) return;
    await updateOwnProfile(firebaseUser.uid, updates);
  };

  const handleAdminUpdateUser = async (
    targetUid: string,
    updates: { role: UserRole; canControlBus: boolean },
  ): Promise<void> => {
    if (!isAdmin || !firebaseUser) {
      throw new Error('Akses ditolak: hanya akun Admin yang dapat mengubah peran pengguna.');
    }
    await adminUpdateUser(targetUid, firebaseUser.uid, updates);
    await recordLog('config_update', `Admin memperbarui izin pengguna ${targetUid}`);
  };

  const handleAdminSaveBusConfig = async (cfg: {
    name: string;
    ipAddress: string;
    streamPort: number;
    wsPort: number;
    streamPath: string;
    notes: string;
    isActive: boolean;
  }): Promise<void> => {
    if (!isAdmin || !firebaseUser) {
      throw new Error('Akses ditolak: hanya akun Admin yang dapat mengubah konfigurasi armada.');
    }
    await adminSaveBusConfig(firebaseUser.uid, cfg);
    await recordLog('config_update', `Admin memperbarui konfigurasi bus (${cfg.ipAddress})`);
  };

  const handleAdminSaveAndroidRelease = async (rel: {
    versionName: string;
    versionCode: number;
    apkUrl: string;
    releaseNotes: string;
  }): Promise<void> => {
    if (!isAdmin || !firebaseUser) {
      throw new Error('Akses ditolak: hanya akun Admin yang dapat memperbarui rilis APK.');
    }
    await adminSaveAndroidRelease(firebaseUser.uid, rel);
    await recordLog('config_update', `Admin memperbarui rilis Android v${rel.versionName}`);
  };

  if (!authReady && !isDemoMode) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-secondary)] flex items-center justify-center p-6">
        <div className="font-mono text-xs tracking-[0.02em] text-[var(--text-muted)]">
          INITIALIZING SESSION...
        </div>
      </div>
    );
  }

  if (!firebaseUser && !isDemoMode) {
    return (
      <LoginScreen
        onGoogleLogin={() => void handleGoogleLogin()}
        onEnterDemo={() => {
          setIsDemoMode(true);
          setIsSimulated(true);
        }}
        isLoading={authLoading}
        errorMessage={authError}
        themePreference={themePreference}
        resolvedTheme={resolvedTheme}
        androidRelease={androidRelease}
        onCycleTheme={cycleTheme}
      />
    );
  }

  const { streamUrl, wsUrl, targetDisplay } = resolvedEndpoints;
  const isConnectedOrSimulated = isSimulated || wsStatus === 'connected';
  const activeStatus = STATUS_LABELS[wsStatus];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] bg-precision-grid text-[var(--text-primary)] flex flex-col pb-20 md:pb-6 transition-colors duration-200">
      <Navbar
        activeTab={activeTab}
        isAdmin={isAdmin}
        isDemoMode={isDemoMode}
        wsStatus={wsStatus}
        themePreference={themePreference}
        resolvedTheme={resolvedTheme}
        androidRelease={androidRelease}
        mobileStatusKey={mobileStatusKey}
        onCycleTheme={cycleTheme}
        onSelectTab={(tab) => setActiveTab(resolveSafeActiveTab(tab, isAdmin, 'cockpit'))}
        onGoogleLogin={() => void handleGoogleLogin()}
        onSignOut={() => void handleSignOut()}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
        {!isOnline && (
          <div
            role="status"
            className="rounded-md bg-[var(--bg-surface)] border border-[#F59E0B]/40 px-4 py-2 text-xs font-mono text-[var(--status-warn-text)] flex items-center justify-between gap-2"
          >
            <span>MODE OFFLINE · CACHE PWA AKTIF (SIMULASI & KONTROL LOKAL TETAP BERJALAN)</span>
          </div>
        )}

        {toastMessage && (
          <div
            role="status"
            className="rounded-md bg-[var(--bg-surface)] border border-[var(--border-strong)] px-4 py-2.5 text-xs sm:text-sm text-[var(--text-primary)] flex items-center justify-between gap-3"
          >
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="font-mono text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] rounded px-1.5 py-0.5"
            >
              Tutup
            </button>
          </div>
        )}

        {activeTab === 'cockpit' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
            <div className="lg:col-span-8">
              <StreamViewport
                busName={effectiveBusConfig.name}
                ipAddress={targetDisplay}
                streamUrl={streamUrl}
                activeCommand={activeCommand}
                wsStatus={wsStatus}
                signalQuality={signalQuality}
                isSimulated={isSimulated}
                resolvedTheme={resolvedTheme}
                canControl={canControlBus}
                onToggleSimulation={(next) => {
                  setIsSimulated(next);
                  if (!next) {
                    setWsStatus('connecting');
                  }
                }}
                onCaptureSnapshot={(msg) => {
                  showNotice(msg);
                  void recordLog('snapshot', msg);
                }}
              />
            </div>

            <div className="lg:col-span-4 lg:row-span-2 space-y-4">
              <ControlDeck
                activeCommand={activeCommand}
                canControl={canControlBus}
                isConnectedOrSimulated={isConnectedOrSimulated}
                controlRequested={effectiveProfile?.controlRequested}
                isDemoMode={isDemoMode}
                invertFB={invertFB}
                invertLR={invertLR}
                onToggleInvertFB={handleToggleInvertFB}
                onToggleInvertLR={handleToggleInvertLR}
                onCommandStart={(cmd) => sendMotorCommand(cmd)}
                onCommandStop={() => sendMotorCommand('S', true)}
                onEmergencyStop={triggerEmergencyStop}
                onRequestControl={async () => {
                  if (firebaseUser) {
                    await requestBusControl(firebaseUser.uid);
                    showNotice('Permintaan kendali dikirim ke Admin.');
                  }
                }}
              />

              <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg p-4 space-y-2.5 text-xs">
                <p className="font-mono text-[11px] tracking-[0.02em] text-[var(--text-muted)]">
                  03/TELEMETRY · LINK STATE
                </p>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[var(--text-secondary)]">Status WebSocket</span>
                  <span className={`font-mono font-semibold ${activeStatus.colorClass}`}>
                    {activeStatus.text}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Operator</span>
                  <span className="font-mono font-medium text-[var(--text-primary)] truncate max-w-[180px]">
                    {effectiveProfile?.callsign ?? 'Operator'}
                  </span>
                </div>
                <div className="pt-2 border-t border-[var(--border-hairline)] text-[var(--text-muted)]">
                  Telegram:{' '}
                  <span className="font-mono text-[var(--text-primary)]">/foto</span> untuk tangkap
                  kamera.
                </div>
              </div>
            </div>

            {/* Separate URL_STREAM_VIDEO and URL_WEBSOCKET Controls */}
            <form
              onSubmit={handleApplyConnection}
              className="lg:col-span-8 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[11px] tracking-[0.02em] text-[var(--text-muted)]">
                  04/NETWORK · URL_STREAM_VIDEO & URL_WEBSOCKET {isAdmin ? '' : '· (LIHAT SAJA)'}
                </p>
                <div className="text-xs font-mono text-[var(--text-secondary)]">
                  Auto-reconnect WebSocket: <span className="text-[var(--text-primary)] font-semibold">2s</span>
                </div>
              </div>

              {!isAdmin && (
                <div className="text-[11px] font-mono text-[var(--status-warn-text)] bg-[var(--status-warn-bg)] border border-[#F59E0B]/30 rounded px-3 py-1.5">
                  Pengaturan URL_STREAM_VIDEO & URL_WEBSOCKET hanya dapat diubah oleh Admin. Anda dalam mode lihat saja.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="url-stream-video-input"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    URL_STREAM_VIDEO (Tag &lt;img src="..."&gt;)
                  </label>
                  <input
                    id="url-stream-video-input"
                    type="url"
                    disabled={!isAdmin}
                    value={streamVideoInput}
                    onChange={(e) => setStreamVideoInput(e.target.value)}
                    placeholder="https://keen-shape-given-bailey.trycloudflare.com/stream"
                    className="w-full min-h-[44px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-xs sm:text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)] disabled:opacity-50"
                  />
                </div>
                <div>
                  <label
                    htmlFor="url-websocket-input"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    URL_WEBSOCKET (ws:// atau wss://)
                  </label>
                  <input
                    id="url-websocket-input"
                    type="text"
                    disabled={!isAdmin}
                    value={websocketInput}
                    onChange={(e) => setWebsocketInput(e.target.value)}
                    placeholder="ws://192.168.221.206:81"
                    className="w-full min-h-[44px] rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-3.5 py-2 text-xs sm:text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)] disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                {isAdmin && (
                  <button
                    type="submit"
                    data-testid="save-connection-btn"
                    className="min-h-[44px] px-4 py-2 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <PlugZap className="w-4 h-4" />
                    <span>{wsStatus === 'connected' ? 'Hubungkan Ulang' : 'Hubungkan Bus'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetDefaultConnection}
                  disabled={!isAdmin}
                  aria-label="Reset ke koneksi default"
                  title="Reset ke koneksi default"
                  className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-[var(--btn-secondary-text)] text-xs inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                {wsStatus === 'connected' && (
                  <button
                    type="button"
                    onClick={disconnectWebSocket}
                    className="min-h-[44px] px-3.5 py-2 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-[var(--btn-secondary-text)] text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plug className="w-4 h-4" />
                    <span>Putuskan</span>
                  </button>
                )}
              </div>
            </form>
          </div>
        )}

        {activeTab === 'logs' && (
          <ActivityLogView logs={effectiveLogs} isDemoMode={isDemoMode} />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            profile={effectiveProfile}
            isDemoMode={isDemoMode}
            onSaveProfile={handleSaveOwnProfile}
          />
        )}

        {activeTab === 'admin' && isAdmin && (
          <AdminPanel
            currentUserId={effectiveProfile?.uid ?? ''}
            users={effectiveUsers}
            busConfig={effectiveBusConfig}
            androidRelease={androidRelease}
            onGetIdToken={async () => (firebaseUser ? await firebaseUser.getIdToken() : null)}
            onMobileStatusChanged={() => setMobileStatusKey((k) => k + 1)}
            onSaveAndroidRelease={handleAdminSaveAndroidRelease}
            onUpdateUserRole={handleAdminUpdateUser}
            onSaveBusConfig={handleAdminSaveBusConfig}
          />
        )}
      </main>
    </div>
  );
}
