import type {
  AdminAccessCheckInput,
  ConnectionMode,
  ConnectionSettings,
  IpValidationResult,
  MotorCommand,
  MotorPinState,
  WsSignalQuality,
} from '../types/rover';

export type {
  AdminAccessCheckInput,
  AppTab,
  BusConfig,
  ConnectionMode,
  ConnectionSettings,
  ControlLog,
  ControlLogEventType,
  FeedbackState,
  IpValidationResult,
  MotorCommand,
  MotorPinState,
  UserProfile,
  UserRole,
  WsConnectionStatus,
  WsSignalQuality,
} from '../types/rover';

export const BLUEPRINT_CONSTRAINTS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  IP_HOST_PATTERN: /^[a-zA-Z0-9.-]+$/,
  MAX_DISPLAY_NAME: 80,
  MAX_CALLSIGN: 24,
  MAX_IP_LENGTH: 64,
  MAX_TUNNEL_URL_LENGTH: 256,
  MAX_BUS_NAME: 80,
  MAX_STREAM_PATH: 64,
  MAX_NOTES: 300,
  MAX_DETAIL: 200,
  MIN_PORT: 1,
  MAX_PORT: 65535,
  DEFAULT_HTTP_PORT: 80,
  DEFAULT_BUS_ID: 'king-roni-bus',
  DEFAULT_BUS_NAME: 'Kamera Pemantau KING Roni Dievakuasi Banser',
  DEFAULT_ESP32_IP: '192.168.221.206',
  DEFAULT_STREAM_VIDEO_URL: 'https://contractor-certified-keeping-gamecube.trycloudflare.com/stream',
  DEFAULT_WEBSOCKET_URL: 'wss://connecting-dependence-toddler-asks.trycloudflare.com',
  DEFAULT_STREAM_PORT: 80,
  DEFAULT_WS_PORT: 81,
  DEFAULT_STREAM_PATH: '/stream',
  BOOTSTRAP_ADMIN_EMAIL: 'ahmadkhoirulmuna136@gmail.com',
} as const;

export const BUSCAM_STORAGE_KEYS = {
  STREAM_VIDEO_URL: 'buscam_stream_video_url',
  WEBSOCKET_URL: 'buscam_websocket_url',
  INVERT_FB: 'buscam_invert_fb',
  INVERT_LR: 'buscam_invert_lr',
} as const;

const MOTOR_STATES: Record<MotorCommand, MotorPinState> = {
  F: { command: 'F', label: 'Maju', shortLabel: 'MAJU', in1: true, in2: false, in3: true, in4: false },
  B: { command: 'B', label: 'Mundur', shortLabel: 'MUNDUR', in1: false, in2: true, in3: false, in4: true },
  R: { command: 'R', label: 'Belok Kanan', shortLabel: 'KANAN', in1: true, in2: false, in3: false, in4: true },
  L: { command: 'L', label: 'Belok Kiri', shortLabel: 'KIRI', in1: false, in2: true, in3: true, in4: false },
  S: { command: 'S', label: 'Berhenti', shortLabel: 'STOP', in1: false, in2: false, in3: false, in4: false },
};

/**
 * Returns the L298N pin states matching the ESP32-CAM Arduino firmware.
 */
export function getMotorPinState(command: MotorCommand): MotorPinState {
  return MOTOR_STATES[command];
}

/**
 * Resolves directional intent into motor commands respecting inversion options.
 * Default matching user's tactical dashboard HTML (W=B, S=F, A=R, D=L when inverted).
 */
export function resolveDirectionCommand(
  dir: 'up' | 'down' | 'left' | 'right',
  invertFB = false,
  invertLR = false,
): MotorCommand {
  if (dir === 'up') return invertFB ? 'B' : 'F';
  if (dir === 'down') return invertFB ? 'F' : 'B';
  if (dir === 'left') return invertLR ? 'R' : 'L';
  if (dir === 'right') return invertLR ? 'L' : 'R';
  return 'S';
}

export function mapKeyToCommand(
  key: string,
  invertFB = false,
  invertLR = false,
): MotorCommand | null {
  const normalized = key.toLowerCase();
  if (normalized === 'w' || normalized === 'arrowup') {
    return resolveDirectionCommand('up', invertFB, invertLR);
  }
  if (normalized === 's' || normalized === 'arrowdown') {
    return resolveDirectionCommand('down', invertFB, invertLR);
  }
  if (normalized === 'a' || normalized === 'arrowleft') {
    return resolveDirectionCommand('left', invertFB, invertLR);
  }
  if (normalized === 'd' || normalized === 'arrowright') {
    return resolveDirectionCommand('right', invertFB, invertLR);
  }
  if (normalized === ' ') return 'S';
  return null;
}

export function computeSignalQuality(
  status: 'disconnected' | 'connecting' | 'connected' | 'error' | 'simulated',
  rssiDbm: number | null,
  latencyMs: number | null,
): WsSignalQuality {
  if (status === 'simulated') {
    return {
      rssiDbm: -50,
      latencyMs: 12,
      bars: 4,
      label: 'SIMULASI AKTIF',
    };
  }
  if (status !== 'connected') {
    return {
      rssiDbm: null,
      latencyMs: null,
      bars: 0,
      label: status === 'connecting' ? 'MENGHUBUNGKAN...' : 'TERPUTUS',
    };
  }

  if (rssiDbm !== null) {
    if (rssiDbm >= -55) return { rssiDbm, latencyMs, bars: 4, label: `${rssiDbm} dBm · Sangat Kuat` };
    if (rssiDbm >= -68) return { rssiDbm, latencyMs, bars: 3, label: `${rssiDbm} dBm · Kuat` };
    if (rssiDbm >= -80) return { rssiDbm, latencyMs, bars: 2, label: `${rssiDbm} dBm · Cukup` };
    return { rssiDbm, latencyMs, bars: 1, label: `${rssiDbm} dBm · Lemah` };
  }

  if (latencyMs !== null) {
    if (latencyMs <= 60) return { rssiDbm: -58, latencyMs, bars: 4, label: `${latencyMs}ms · Sangat Baik` };
    if (latencyMs <= 150) return { rssiDbm: -67, latencyMs, bars: 3, label: `${latencyMs}ms · Bagus` };
    if (latencyMs <= 300) return { rssiDbm: -78, latencyMs, bars: 2, label: `${latencyMs}ms · Sedang` };
    return { rssiDbm: -86, latencyMs, bars: 1, label: `${latencyMs}ms · Lambat` };
  }

  return {
    rssiDbm: -64,
    latencyMs: 24,
    bars: 4,
    label: 'TERHUBUNG · BAIK',
  };
}

export function detectDefaultConnectionMode(
  protocol: string = typeof window !== 'undefined' ? window.location.protocol : 'http:',
  hostname: string = typeof window !== 'undefined' ? window.location.hostname : '',
): ConnectionMode {
  if (protocol === 'https:' || hostname.includes('trycloudflare.com')) {
    return 'tunnel';
  }
  return 'local';
}

export function validateIpHost(raw: string): IpValidationResult {
  const trimmed = raw
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^wss?:\/\//i, '')
    .split('/')[0]
    .split(':')[0];

  if (!trimmed) {
    return { valid: false, sanitized: '', error: 'Alamat IP atau hostname tidak boleh kosong.' };
  }
  if (trimmed.length > BLUEPRINT_CONSTRAINTS.MAX_IP_LENGTH) {
    return {
      valid: false,
      sanitized: trimmed.slice(0, BLUEPRINT_CONSTRAINTS.MAX_IP_LENGTH),
      error: 'Alamat IP maksimal 64 karakter.',
    };
  }
  if (!BLUEPRINT_CONSTRAINTS.IP_HOST_PATTERN.test(trimmed)) {
    return {
      valid: false,
      sanitized: trimmed,
      error: 'Gunakan format IP atau hostname yang valid (huruf, angka, titik, atau tanda hubung).',
    };
  }
  return { valid: true, sanitized: trimmed };
}

export function validateTunnelUrl(
  raw: string,
  kind: 'video' | 'ws',
): IpValidationResult {
  let trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return {
      valid: false,
      sanitized: '',
      error: kind === 'video' ? 'URL TUNNEL_VIDEO tidak boleh kosong.' : 'URL TUNNEL_WS tidak boleh kosong.',
    };
  }

  if (trimmed.length > BLUEPRINT_CONSTRAINTS.MAX_TUNNEL_URL_LENGTH) {
    return {
      valid: false,
      sanitized: trimmed.slice(0, BLUEPRINT_CONSTRAINTS.MAX_TUNNEL_URL_LENGTH),
      error: 'URL Tunnel maksimal 256 karakter.',
    };
  }

  if (kind === 'video') {
    trimmed = trimmed.replace(/\/stream$/i, '').replace(/\/+$/, '');
    if (/^http:\/\//i.test(trimmed)) {
      trimmed = trimmed.replace(/^http:\/\//i, 'https://');
    } else if (!/^https:\/\//i.test(trimmed)) {
      trimmed = `https://${trimmed.replace(/^wss?:\/\//i, '')}`;
    }
  } else {
    if (/^https:\/\//i.test(trimmed)) {
      trimmed = trimmed.replace(/^https:\/\//i, 'wss://');
    } else if (/^http:\/\//i.test(trimmed)) {
      trimmed = trimmed.replace(/^http:\/\//i, 'ws://');
    } else if (!/^wss?:\/\//i.test(trimmed)) {
      trimmed = `wss://${trimmed}`;
    }
  }

  try {
    const parsed = new URL(trimmed);
    const expectedProtocols = kind === 'video' ? ['https:'] : ['wss:', 'ws:'];
    if (!expectedProtocols.includes(parsed.protocol) || !parsed.hostname || /\s/.test(trimmed)) {
      return {
        valid: false,
        sanitized: trimmed,
        error:
          kind === 'video'
            ? 'Gunakan URL TUNNEL_VIDEO yang valid (contoh: https://xxxx.trycloudflare.com).'
            : 'Gunakan URL TUNNEL_WS yang valid (contoh: wss://yyyy.trycloudflare.com).',
      };
    }
    return { valid: true, sanitized: trimmed };
  } catch {
    return {
      valid: false,
      sanitized: trimmed,
      error:
        kind === 'video'
          ? 'Format URL TUNNEL_VIDEO tidak valid.'
          : 'Format URL TUNNEL_WS tidak valid.',
    };
  }
}

export function validatePort(port: number): boolean {
  return (
    Number.isInteger(port) &&
    port >= BLUEPRINT_CONSTRAINTS.MIN_PORT &&
    port <= BLUEPRINT_CONSTRAINTS.MAX_PORT
  );
}

export function buildStreamUrl(
  ip: string,
  port: number = BLUEPRINT_CONSTRAINTS.DEFAULT_STREAM_PORT,
  streamPath: string = BLUEPRINT_CONSTRAINTS.DEFAULT_STREAM_PATH,
): string {
  const cleanIp = validateIpHost(ip).sanitized || BLUEPRINT_CONSTRAINTS.DEFAULT_ESP32_IP;
  const normalizedPath = streamPath.startsWith('/') ? streamPath : `/${streamPath}`;
  if (port === BLUEPRINT_CONSTRAINTS.DEFAULT_HTTP_PORT) {
    return `http://${cleanIp}${normalizedPath}`;
  }
  return `http://${cleanIp}:${port}${normalizedPath}`;
}

export function buildWebSocketUrl(
  ip: string,
  port: number = BLUEPRINT_CONSTRAINTS.DEFAULT_WS_PORT,
): string {
  const cleanIp = validateIpHost(ip).sanitized || BLUEPRINT_CONSTRAINTS.DEFAULT_ESP32_IP;
  return `ws://${cleanIp}:${port}`;
}

export interface ResolvedEndpoints {
  readonly streamUrl: string;
  readonly wsUrl: string;
  readonly label: string;
  readonly targetDisplay: string;
}

export function resolveConnectionEndpoints(
  settings: ConnectionSettings,
): ResolvedEndpoints {
  const streamUrl =
    settings.streamVideoUrl.trim() || BLUEPRINT_CONSTRAINTS.DEFAULT_STREAM_VIDEO_URL;
  const wsUrl =
    settings.websocketUrl.trim() || BLUEPRINT_CONSTRAINTS.DEFAULT_WEBSOCKET_URL;
  let targetDisplay = wsUrl;
  try {
    targetDisplay = new URL(wsUrl).host || wsUrl;
  } catch {
    // Fallback
  }

  return {
    streamUrl,
    wsUrl,
    label: wsUrl.includes('wss') ? 'TUNNEL WSS' : 'LOKAL WS',
    targetDisplay,
  };
}

export function loadConnectionSettings(): ConnectionSettings {
  const defaultStreamVideo = BLUEPRINT_CONSTRAINTS.DEFAULT_STREAM_VIDEO_URL;
  const defaultWs = BLUEPRINT_CONSTRAINTS.DEFAULT_WEBSOCKET_URL;

  if (typeof window === 'undefined' || !window.localStorage) {
    return { streamVideoUrl: defaultStreamVideo, websocketUrl: defaultWs };
  }

  try {
    const streamVideoUrl =
      window.localStorage.getItem(BUSCAM_STORAGE_KEYS.STREAM_VIDEO_URL) ||
      defaultStreamVideo;
    const websocketUrl =
      window.localStorage.getItem(BUSCAM_STORAGE_KEYS.WEBSOCKET_URL) ||
      defaultWs;

    return { streamVideoUrl, websocketUrl };
  } catch {
    return { streamVideoUrl: defaultStreamVideo, websocketUrl: defaultWs };
  }
}

export function saveConnectionSettings(settings: ConnectionSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      BUSCAM_STORAGE_KEYS.STREAM_VIDEO_URL,
      settings.streamVideoUrl,
    );
    window.localStorage.setItem(
      BUSCAM_STORAGE_KEYS.WEBSOCKET_URL,
      settings.websocketUrl,
    );
  } catch {
    // Ignore storage quota failures
  }
}

export function isMixedContentBlocked(pageProtocol: string, targetUrl: string): boolean {
  if (pageProtocol !== 'https:') return false;
  const lower = targetUrl.toLowerCase();
  if (!lower.startsWith('http://') && !lower.startsWith('ws://')) return false;
  const hostPart = lower.replace(/^(http|ws):\/\//, '').split('/')[0].split(':')[0];
  return hostPart !== 'localhost' && hostPart !== '127.0.0.1';
}

export function createSafeCallsign(
  displayName: string | null | undefined,
  email: string | null | undefined,
): string {
  const base = (displayName && displayName.trim()) || (email ? email.split('@')[0] : 'Operator');
  const cleaned = base.replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, BLUEPRINT_CONSTRAINTS.MAX_CALLSIGN) || 'Operator';
}

export function sanitizeDisplayName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, BLUEPRINT_CONSTRAINTS.MAX_DISPLAY_NAME);
}

export function sanitizeCallsign(callsign: string): string {
  return callsign.trim().replace(/\s+/g, ' ').slice(0, BLUEPRINT_CONSTRAINTS.MAX_CALLSIGN);
}

export function sanitizeNotes(notes: string): string {
  return notes.trim().slice(0, BLUEPRINT_CONSTRAINTS.MAX_NOTES);
}

export function sanitizeDetail(detail: string): string {
  const cleaned = detail.trim();
  return (cleaned || 'Aktivitas sistem').slice(0, BLUEPRINT_CONSTRAINTS.MAX_DETAIL);
}

export function generateLogId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `log_${Date.now()}_${rand}`;
}

export function formatTimeShort(value: unknown): string {
  if (!value) return '-';
  try {
    let date: Date | null = null;
    if (value instanceof Date) {
      date = value;
    } else if (
      typeof value === 'object' &&
      value !== null &&
      'toDate' in value &&
      typeof (value as { toDate: unknown }).toDate === 'function'
    ) {
      date = (value as { toDate: () => Date }).toDate();
    } else if (typeof value === 'number' || typeof value === 'string') {
      date = new Date(value);
    }
    if (!date || Number.isNaN(date.getTime())) return '-';
    return date.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '-';
  }
}

export function canAccessAdminPanel(input: AdminAccessCheckInput): boolean {
  if (input.isDemoMode) return false;
  if (!input.email || !input.emailVerified) return false;
  if (input.email === BLUEPRINT_CONSTRAINTS.BOOTSTRAP_ADMIN_EMAIL) return true;
  return input.profileRole === 'admin' && input.hasAdminMarker;
}

export function resolveSafeActiveTab<T extends string>(
  requestedTab: T,
  hasAdminAccess: boolean,
  fallbackTab: T,
): T {
  if (requestedTab === 'admin' && !hasAdminAccess) {
    return fallbackTab;
  }
  return requestedTab;
}
