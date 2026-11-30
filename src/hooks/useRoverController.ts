import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type ControlLogEventType,
  type MotorCommand,
  type WsConnectionStatus,
  type WsSignalQuality,
} from '../types/rover';
import {
  computeSignalQuality,
  isMixedContentBlocked,
  mapKeyToCommand,
} from '../utils/roverLogic';

export interface UseRoverControllerParams {
  wsUrl: string;
  targetDisplay: string;
  isSimulated: boolean;
  canControlBus: boolean;
  isCockpitActive: boolean;
  isAuthenticatedOrDemo: boolean;
  invertFB?: boolean;
  invertLR?: boolean;
  onNotice: (message: string) => void;
  onRecordLog: (eventType: ControlLogEventType, detail: string) => Promise<void>;
}

export interface UseRoverControllerReturn {
  wsStatus: WsConnectionStatus;
  signalQuality: WsSignalQuality;
  activeCommand: MotorCommand;
  setWsStatus: React.Dispatch<React.SetStateAction<WsConnectionStatus>>;
  connectWebSocket: (overrideWsUrl?: string) => void;
  disconnectWebSocket: () => void;
  sendMotorCommand: (cmd: MotorCommand, force?: boolean) => void;
  triggerEmergencyStop: () => void;
}

const WS_RECONNECT_DELAY_MS = 2000;

export function useRoverController({
  wsUrl,
  targetDisplay,
  isSimulated,
  canControlBus,
  isCockpitActive,
  isAuthenticatedOrDemo,
  invertFB = true,
  invertLR = true,
  onNotice,
  onRecordLog,
}: UseRoverControllerParams): UseRoverControllerReturn {
  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>(
    isSimulated ? 'simulated' : 'disconnected',
  );
  const [activeCommand, setActiveCommand] = useState<MotorCommand>('S');
  const [rssiDbm, setRssiDbm] = useState<number | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const pingStartRef = useRef<number>(0);
  const manualDisconnectRef = useRef(false);
  const activeWsUrlRef = useRef(wsUrl);
  const activeCommandRef = useRef<MotorCommand>('S');
  const pressedKeysRef = useRef<Set<string>>(new Set());

  const clearReconnectTimer = useCallback((): void => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    activeWsUrlRef.current = wsUrl;
  }, [wsUrl]);

  const sendMotorCommand = useCallback(
    (cmd: MotorCommand, force = false): void => {
      if (!canControlBus && cmd !== 'S') return;
      if (!force && activeCommandRef.current === cmd) return;

      activeCommandRef.current = cmd;
      setActiveCommand(cmd);

      if (isSimulated) return;
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(cmd);
      }
    },
    [canControlBus, isSimulated],
  );

  const connectWebSocket = useCallback(
    (overrideWsUrl?: string): void => {
      clearReconnectTimer();
      manualDisconnectRef.current = false;

      const targetUrl = overrideWsUrl ?? activeWsUrlRef.current;
      activeWsUrlRef.current = targetUrl;

      if (isMixedContentBlocked(window.location.protocol, targetUrl)) {
        if (wsRef.current) {
          wsRef.current.onclose = null;
          wsRef.current.close();
          wsRef.current = null;
        }
        setWsStatus('error');
        onNotice(
          'Browser memblokir ws:// dari HTTPS. Gunakan Mode Tunnel (wss://) atau aktifkan Simulasi 3D.',
        );
        return;
      }

      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.close();
        wsRef.current = null;
      }

      setWsStatus('connecting');
      try {
        const ws = new WebSocket(targetUrl);
        wsRef.current = ws;

        ws.onopen = (): void => {
          setWsStatus('connected');
          setRssiDbm(-62);
          setLatencyMs(24);
          activeCommandRef.current = 'S';
          setActiveCommand('S');
          if (ws.readyState === WebSocket.OPEN) {
            ws.send('S');
          }
          void onRecordLog('connect', `Terhubung ke WebSocket ${targetUrl}`);
        };

        ws.onmessage = (event: MessageEvent): void => {
          if (typeof event.data === 'string') {
            try {
              const parsed = JSON.parse(event.data);
              if (typeof parsed.rssi === 'number') {
                setRssiDbm(parsed.rssi);
              }
              if (typeof parsed.latency === 'number') {
                setLatencyMs(parsed.latency);
              }
            } catch {
              const match = event.data.match(/rssi[:=]\s*(-?\d+)/i);
              if (match) {
                setRssiDbm(Number(match[1]));
              }
            }
          }
        };

        ws.onerror = (): void => {
          setWsStatus('error');
          setRssiDbm(null);
          setLatencyMs(null);
          if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
            ws.close();
          }
        };

        ws.onclose = (): void => {
          if (wsRef.current === ws) {
            wsRef.current = null;
          }
          setRssiDbm(null);
          setLatencyMs(null);
          activeCommandRef.current = 'S';
          setActiveCommand('S');

          if (manualDisconnectRef.current || isSimulated) {
            setWsStatus(isSimulated ? 'simulated' : 'disconnected');
            return;
          }

          setWsStatus('disconnected');
          clearReconnectTimer();
          reconnectTimerRef.current = window.setTimeout(() => {
            if (!manualDisconnectRef.current && !isSimulated) {
              connectWebSocket(activeWsUrlRef.current);
            }
          }, WS_RECONNECT_DELAY_MS);
        };
      } catch {
        setWsStatus('error');
        setRssiDbm(null);
        setLatencyMs(null);
        clearReconnectTimer();
        reconnectTimerRef.current = window.setTimeout(() => {
          if (!manualDisconnectRef.current && !isSimulated) {
            connectWebSocket(activeWsUrlRef.current);
          }
        }, WS_RECONNECT_DELAY_MS);
      }
    },
    [clearReconnectTimer, isSimulated, onRecordLog, onNotice],
  );

  const disconnectWebSocket = useCallback((): void => {
    manualDisconnectRef.current = true;
    clearReconnectTimer();
    setRssiDbm(null);
    setLatencyMs(null);
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.onerror = null;
      wsRef.current.onmessage = null;
      if (wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send('S');
      }
      wsRef.current.close();
      wsRef.current = null;
    }
    activeCommandRef.current = 'S';
    setActiveCommand('S');
    setWsStatus(isSimulated ? 'simulated' : 'disconnected');
    void onRecordLog('disconnect', `Koneksi diputus dari ${targetDisplay}`);
  }, [clearReconnectTimer, targetDisplay, isSimulated, onRecordLog]);

  useEffect(() => {
    if (isSimulated) {
      manualDisconnectRef.current = true;
      clearReconnectTimer();
      setRssiDbm(-50);
      setLatencyMs(12);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.onmessage = null;
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send('S');
        }
        wsRef.current.close();
        wsRef.current = null;
      }
      setWsStatus('simulated');
      return;
    }

    if (isAuthenticatedOrDemo && isCockpitActive) {
      connectWebSocket(wsUrl);
    }

    return () => {
      clearReconnectTimer();
    };
  }, [isSimulated, isAuthenticatedOrDemo, isCockpitActive, wsUrl, connectWebSocket, clearReconnectTimer]);

  const triggerEmergencyStop = useCallback((): void => {
    pressedKeysRef.current.clear();
    sendMotorCommand('S', true);
    void onRecordLog('emergency_stop', 'Tombol Berhenti Darurat (STOP) ditekan');
    onNotice('Perintah STOP (S) dikirim ke motor bus.');
  }, [sendMotorCommand, onRecordLog, onNotice]);

  useEffect(() => {
    return () => {
      manualDisconnectRef.current = true;
      clearReconnectTimer();
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.onmessage = null;
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send('S');
        }
        wsRef.current.close();
      }
    };
  }, [clearReconnectTimer]);

  useEffect(() => {
    if (!isCockpitActive || !isAuthenticatedOrDemo) return;

    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.repeat || isEditableTarget(e.target)) return;
      const cmd = mapKeyToCommand(e.key, invertFB, invertLR);
      if (!cmd) return;
      if (e.key === ' ' || e.key.startsWith('Arrow')) {
        e.preventDefault();
      }
      if (cmd === 'S') {
        pressedKeysRef.current.clear();
        sendMotorCommand('S', true);
        return;
      }
      pressedKeysRef.current.add(e.key.toLowerCase());
      sendMotorCommand(cmd);
    };

    const handleKeyUp = (e: KeyboardEvent): void => {
      const cmd = mapKeyToCommand(e.key, invertFB, invertLR);
      if (!cmd || cmd === 'S') return;
      pressedKeysRef.current.delete(e.key.toLowerCase());
      if (pressedKeysRef.current.size === 0) {
        sendMotorCommand('S', true);
      }
    };

    const handleSafetyStop = (): void => {
      pressedKeysRef.current.clear();
      sendMotorCommand('S', true);
    };

    const handleVisibilityChange = (): void => {
      if (document.hidden) {
        handleSafetyStop();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleSafetyStop);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleSafetyStop);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isCockpitActive, isAuthenticatedOrDemo, invertFB, invertLR, sendMotorCommand]);

  const signalQuality = useMemo(
    () => computeSignalQuality(wsStatus, rssiDbm, latencyMs),
    [wsStatus, rssiDbm, latencyMs],
  );

  return {
    wsStatus,
    signalQuality,
    activeCommand,
    setWsStatus,
    connectWebSocket,
    disconnectWebSocket,
    sendMotorCommand,
    triggerEmergencyStop,
  };
}
