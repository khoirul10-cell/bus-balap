export interface DevicePerfSnapshot {
  readonly deviceMemoryGb?: number;
  readonly hardwareConcurrency?: number;
  readonly userAgent?: string;
  readonly queryLowMem?: boolean | null;
}

export interface SimQualitySettings {
  readonly pixelRatioCap: number;
  readonly enableShadows: boolean;
  readonly enableTransmission: boolean;
  readonly lowResTextures: boolean;
  readonly maxAnisotropyCap: number;
  readonly cameraFar: number;
  readonly targetFrameMs: number;
  readonly precompileShaders: boolean;
}

export function isLowMemoryDevice(snapshot: DevicePerfSnapshot): boolean {
  if (snapshot.queryLowMem === true) return true;
  if (snapshot.queryLowMem === false) return false;

  if (
    typeof snapshot.deviceMemoryGb === 'number' &&
    snapshot.deviceMemoryGb > 0 &&
    snapshot.deviceMemoryGb <= 2
  ) {
    return true;
  }

  const ua = (snapshot.userAgent ?? '').toLowerCase();
  const isMobileUa = /android|iphone|ipad|ipod|mobile/i.test(ua);
  if (
    isMobileUa &&
    typeof snapshot.hardwareConcurrency === 'number' &&
    snapshot.hardwareConcurrency > 0 &&
    snapshot.hardwareConcurrency <= 4 &&
    (snapshot.deviceMemoryGb === undefined || snapshot.deviceMemoryGb <= 3)
  ) {
    return true;
  }

  return false;
}

export function detectRuntimeLowMemory(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  const param = new URLSearchParams(window.location.search).get('lowmem');
  const queryLowMem = param === '1' ? true : param === '0' ? false : null;

  const nav = navigator as Navigator & { deviceMemory?: number };
  return isLowMemoryDevice({
    deviceMemoryGb: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    userAgent: nav.userAgent,
    queryLowMem,
  });
}

export function getSimQualitySettings(options: {
  readonly lowMemMode: boolean;
  readonly isSoftwareGl: boolean;
}): SimQualitySettings {
  const { lowMemMode, isSoftwareGl } = options;
  const reduced = lowMemMode || isSoftwareGl;

  return {
    pixelRatioCap: reduced ? 1 : 2,
    enableShadows: !reduced,
    enableTransmission: !reduced,
    lowResTextures: reduced,
    maxAnisotropyCap: reduced ? 1 : 8,
    cameraFar: lowMemMode ? 220 : 420,
    targetFrameMs: lowMemMode && !isSoftwareGl ? 33 : 0,
    precompileShaders: !reduced,
  };
}
