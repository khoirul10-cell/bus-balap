/**
 * Shared TypeScript interfaces and discriminated unions for BusCam Rover.
 */

export type AppTab = 'cockpit' | 'logs' | 'profile' | 'admin';
export type MotorCommand = 'F' | 'B' | 'L' | 'R' | 'S';
export type UserRole = 'admin' | 'operator' | 'viewer';
export type WsConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error' | 'simulated';
export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';
export type ControlLogEventType =
  | 'connect'
  | 'disconnect'
  | 'emergency_stop'
  | 'snapshot'
  | 'config_update';

export type ConnectionMode = 'tunnel' | 'local';

export interface WsSignalQuality {
  readonly rssiDbm: number | null;
  readonly latencyMs: number | null;
  readonly bars: number; // 0, 1, 2, 3, or 4
  readonly label: string;
}

export interface ConnectionSettings {
  readonly streamVideoUrl: string;
  readonly websocketUrl: string;
}

export interface UserProfile {
  readonly uid: string;
  readonly email: string;
  displayName: string;
  callsign: string;
  photoURL?: string;
  role: UserRole;
  canControlBus: boolean;
  controlRequested?: boolean;
  preferredIp: string;
  lastActiveAt: unknown;
  readonly createdAt: unknown;
  updatedAt: unknown;
}

export interface BusConfig {
  readonly busId: string;
  name: string;
  ipAddress: string;
  streamPort: number;
  wsPort: number;
  streamPath: string;
  notes: string;
  isActive: boolean;
  updatedBy: string;
  readonly createdAt: unknown;
  updatedAt: unknown;
}

export interface ControlLog {
  readonly logId: string;
  readonly userId: string;
  readonly userName: string;
  readonly busIp: string;
  readonly eventType: ControlLogEventType;
  readonly detail: string;
  readonly createdAt: unknown;
}

export interface MotorPinState {
  readonly command: MotorCommand;
  readonly label: string;
  readonly shortLabel: string;
  readonly in1: boolean;
  readonly in2: boolean;
  readonly in3: boolean;
  readonly in4: boolean;
}

export interface AdminAccessCheckInput {
  readonly isDemoMode: boolean;
  readonly email: string | null | undefined;
  readonly emailVerified: boolean;
  readonly profileRole: UserRole | null | undefined;
  readonly hasAdminMarker: boolean;
}

export interface IpValidationResult {
  readonly valid: boolean;
  readonly sanitized: string;
  readonly error?: string;
}

export type FeedbackState =
  | { readonly type: 'success'; readonly text: string }
  | { readonly type: 'error'; readonly text: string };

export interface AppRelease {
  readonly platform: 'android';
  readonly versionName: string;
  readonly versionCode: number;
  readonly apkUrl: string;
  readonly releaseNotes: string;
  readonly updatedBy: string;
  readonly createdAt: unknown;
  readonly updatedAt: unknown;
}

export interface MobileServerStatus {
  readonly hasLocalApk: boolean;
  readonly apkDownloadPath: string;
  readonly apkSizeBytes: number | null;
  readonly versionName: string;
  readonly versionCode: number;
  readonly updatedAt: string | null;
  readonly webAppUrl: string;
  readonly androidSourceUrl: string;
  readonly sourceFilesCount: number;
  readonly localBuildSupported: boolean;
}

