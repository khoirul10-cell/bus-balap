import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Loader2,
  Maximize2,
  Minimize2,
  MonitorPlay,
  RefreshCw,
  VideoOff,
} from 'lucide-react';
import type {
  MotorCommand,
  ResolvedTheme,
  WsConnectionStatus,
  WsSignalQuality,
} from '../types/rover';
import { getMotorPinState, isMixedContentBlocked } from '../utils/roverLogic';
import type { BusSimulator3DHandle } from './BusSimulator3D';

const LazyBusSimulator3D = lazy(() =>
  import('./BusSimulator3D').then((mod) => ({ default: mod.BusSimulator3D })),
);

export interface StreamViewportProps {
  readonly busName: string;
  readonly ipAddress: string;
  readonly streamUrl: string;
  readonly activeCommand: MotorCommand;
  readonly wsStatus: WsConnectionStatus;
  readonly signalQuality?: WsSignalQuality;
  readonly isSimulated: boolean;
  readonly resolvedTheme: ResolvedTheme;
  readonly canControl?: boolean;
  readonly onToggleSimulation: (next: boolean) => void;
  readonly onCaptureSnapshot: (message: string) => void;
}

const DEFAULT_SNAP_WIDTH = 640;
const DEFAULT_SNAP_HEIGHT = 480;

export const RssiIndicator: React.FC<{ signal?: WsSignalQuality }> = ({ signal }) => {
  const bars = signal?.bars ?? 0;
  const barHeights = [4, 7, 10, 13];
  const barColor =
    bars >= 3
      ? 'bg-[#10B981]'
      : bars === 2
        ? 'bg-[#F59E0B]'
        : bars === 1
          ? 'bg-[#EF4444]'
          : 'bg-[#52525B]';

  return (
    <div
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)]"
      title={`Kekuatan Sinyal: ${signal?.label ?? 'Terputus'}`}
      role="status"
      aria-label={`Sinyal WebSocket: ${signal?.label ?? 'Terputus'}`}
    >
      <div className="flex items-end gap-[2px] h-[13px]" aria-hidden="true">
        {barHeights.map((h, i) => {
          const filled = i < bars;
          return (
            <span
              key={i}
              style={{ height: `${h}px` }}
              className={`w-[3px] rounded-[1px] transition-colors ${
                filled ? barColor : 'bg-[#27272A]'
              }`}
            />
          );
        })}
      </div>
      <span className="font-mono text-[10px] tracking-[0.02em] text-[var(--text-secondary)] whitespace-nowrap">
        {signal?.rssiDbm !== null && signal?.rssiDbm !== undefined
          ? `${signal.rssiDbm} dBm`
          : signal?.label ?? 'OFFLINE'}
      </span>
    </div>
  );
};

export const StreamViewport: React.FC<StreamViewportProps> = ({
  busName,
  ipAddress,
  streamUrl,
  activeCommand,
  wsStatus,
  signalQuality,
  isSimulated,
  resolvedTheme,
  canControl = true,
  onToggleSimulation,
  onCaptureSnapshot,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const simRef = useRef<BusSimulator3DHandle>(null);
  const [streamError, setStreamError] = useState(false);
  const [streamLoaded, setStreamLoaded] = useState(false);
  const [streamNonce, setStreamNonce] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const mixedContentWarning =
    typeof window !== 'undefined' && isMixedContentBlocked(window.location.protocol, streamUrl);

  const effectiveStreamSrc =
    streamNonce > 0
      ? `${streamUrl}${streamUrl.includes('?') ? '&' : '?'}t=${streamNonce}`
      : streamUrl;

  useEffect(() => {
    setStreamError(false);
    setStreamLoaded(false);
  }, [streamUrl, isSimulated]);

  useEffect(() => {
    if (isSimulated || !streamError) return;
    const retryTimer = window.setTimeout(() => {
      setStreamNonce(Date.now());
    }, 2500);
    return () => window.clearTimeout(retryTimer);
  }, [isSimulated, streamError, streamNonce]);

  useEffect(() => {
    const onFsChange = (): void => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleManualReloadStream = (): void => {
    setStreamError(false);
    setStreamLoaded(false);
    setStreamNonce(Date.now());
  };

  const handleToggleFullscreen = async (): Promise<void> => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen unavailable in embedded iframe contexts
    }
  };

  const handleSnapshot = (): void => {
    const filename = `buscam-${ipAddress}-${Date.now()}.png`;
    if (isSimulated && simRef.current) {
      const dataUrl = simRef.current.captureFrame();
      if (dataUrl) {
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = filename;
        link.click();
        onCaptureSnapshot(`Foto game 3D tersimpan (${filename}).`);
        return;
      }
    }

    if (imgRef.current && streamLoaded && !streamError) {
      try {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = imgRef.current.naturalWidth || DEFAULT_SNAP_WIDTH;
        tempCanvas.height = imgRef.current.naturalHeight || DEFAULT_SNAP_HEIGHT;
        const ctx = tempCanvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(imgRef.current, 0, 0);
          const dataUrl = tempCanvas.toDataURL('image/png');
          const link = document.createElement('a');
          link.href = dataUrl;
          link.download = filename;
          link.click();
          onCaptureSnapshot(`Foto kamera tersimpan (${filename}).`);
          return;
        }
      } catch {
        onCaptureSnapshot('Gunakan perintah /foto di Bot Telegram untuk tangkapan kamera langsung.');
        return;
      }
    }

    onCaptureSnapshot('Stream belum aktif. Gunakan /foto di Bot Telegram atau Mode Simulasi.');
  };

  const motorState = getMotorPinState(activeCommand);
  const isLiveConnected = isSimulated || (wsStatus === 'connected' && !streamError);

  return (
    <section
      ref={containerRef}
      aria-label="Viewport Kamera"
      className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-lg overflow-hidden flex flex-col"
    >
      <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-mono text-xs tracking-[0.02em] text-[var(--text-muted)] shrink-0">
            {isSimulated ? '01/3D SIMULATOR' : '01/LIVE FEED'}
          </span>
          <span className="text-[var(--text-muted)]" aria-hidden="true">
            ·
          </span>
          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
            {busName}
          </span>
        </div>

        <div className="flex items-center gap-2 min-w-0 shrink">
          <RssiIndicator signal={signalQuality} />
          <span
            title={ipAddress}
            className="font-mono text-[11px] tracking-[0.02em] px-2 py-0.5 rounded-md font-medium max-w-[115px] sm:max-w-[200px] truncate"
            style={{
              color: isLiveConnected ? 'var(--status-ready-text)' : 'var(--status-warn-text)',
              backgroundColor: isLiveConnected ? 'var(--status-ready-bg)' : 'var(--status-warn-bg)',
            }}
          >
            {isSimulated ? 'GAME 3D' : isLiveConnected ? 'ONLINE' : ipAddress}
          </span>
          <span className="font-mono text-xs text-[var(--text-secondary)] shrink-0">
            {motorState.shortLabel}
          </span>
        </div>
      </div>

      <div className="relative aspect-[4/3] sm:aspect-video bg-[#09090B] w-full overflow-hidden">
        {isSimulated ? (
          <Suspense
            fallback={
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-[#09090B] text-center p-4">
                <Loader2 className="w-6 h-6 text-[#FAFAFA] animate-spin" />
                <p className="font-mono text-xs text-[#A1A1AA]">
                  MEMUAT ENGINE 3D RINGAN...
                </p>
              </div>
            }
          >
            <LazyBusSimulator3D
              ref={simRef}
              activeCommand={activeCommand}
              resolvedTheme={resolvedTheme}
              canControl={canControl}
            />
          </Suspense>
        ) : (
          <>
            <img
              ref={imgRef}
              src={effectiveStreamSrc}
              alt={`Live streaming kamera ${busName}`}
              referrerPolicy="no-referrer"
              onLoad={() => {
                setStreamLoaded(true);
                setStreamError(false);
              }}
              onError={() => {
                setStreamLoaded(false);
                setStreamError(true);
              }}
              className={
                streamError
                  ? 'hidden'
                  : 'w-full h-full object-contain bg-black'
              }
            />
            {!streamLoaded && !streamError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#09090B]/90 text-center p-4">
                <Loader2 className="w-6 h-6 text-[#FAFAFA] animate-spin" />
                <p className="text-xs sm:text-sm font-medium text-[#FAFAFA]">
                  Menghubungkan ESP32-CAM...
                </p>
                <p className="text-xs font-mono text-[#A1A1AA] truncate max-w-full px-4">
                  {streamUrl}
                </p>
              </div>
            )}
            {streamError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[var(--bg-surface)]">
                <VideoOff className="w-8 h-8 text-[var(--text-muted)] mb-2.5" />
                <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Stream ESP32-CAM Tidak Terjangkau
                </p>
                <p className="text-xs text-[var(--text-secondary)] max-w-sm mt-1">
                  Menunggu aliran kamera{' '}
                  <span className="font-mono text-[var(--text-primary)]">{ipAddress}</span>{' '}
                  (coba ulang otomatis).
                </p>
                {mixedContentWarning && (
                  <div
                    className="mt-3 max-w-md rounded-md px-3.5 py-2 text-xs flex items-start gap-2 text-left border border-[#F59E0B]/30"
                    style={{
                      color: 'var(--status-warn-text)',
                      backgroundColor: 'var(--status-warn-bg)',
                    }}
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      HTTPS memblokir HTTP lokal. Pilih Mode Tunnel (https://) atau pakai Simulasi 3D.
                    </span>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleManualReloadStream}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-[var(--btn-secondary-text)] text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Muat Ulang Kamera
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleSimulation(true)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-[var(--btn-primary-text)] text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <MonitorPlay className="w-3.5 h-3.5" />
                    Mode Simulasi 3D
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Clean Precision Toolbar Footer (No floating blur overlays over video) */}
      <div className="px-3 sm:px-4 py-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center justify-between gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={() => onToggleSimulation(!isSimulated)}
          className="min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-[11px] sm:text-xs font-medium text-[var(--btn-secondary-text)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <MonitorPlay className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
          <span className="hidden sm:inline">{isSimulated ? 'Kamera Asli' : 'Simulasi 3D'}</span>
          <span className="sm:hidden">{isSimulated ? 'Kamera' : 'Simulasi'}</span>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!isSimulated && (
            <button
              type="button"
              onClick={handleManualReloadStream}
              data-testid="reload-camera-btn"
              className="min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-[11px] sm:text-xs font-medium text-[var(--btn-secondary-text)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
              <span className="hidden sm:inline">Muat Ulang Kamera</span>
              <span className="sm:hidden">Muat Ulang</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSnapshot}
            className="min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-[11px] sm:text-xs font-medium text-[var(--btn-secondary-text)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
            <span className="hidden sm:inline">Ambil Foto</span>
            <span className="sm:hidden">Foto</span>
          </button>
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            className="min-h-[36px] min-w-[36px] rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] text-[var(--btn-secondary-text)] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </section>
  );
};
