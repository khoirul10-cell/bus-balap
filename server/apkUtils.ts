export const MAX_APK_BYTES = 45 * 1024 * 1024; // 45 MB limit
export const MIN_APK_BYTES = 1024;

export interface ApkValidationResult {
  readonly valid: boolean;
  readonly reason?: string;
}

/**
 * Validates that an uploaded buffer is a genuine Android APK (PKZIP container
 * containing AndroidManifest.xml and End-Of-Central-Directory record).
 */
export function isValidApkBuffer(buf: Buffer): ApkValidationResult {
  if (!Buffer.isBuffer(buf) || buf.length < MIN_APK_BYTES) {
    return { valid: false, reason: 'Ukuran berkas terlalu kecil untuk menjadi paket APK.' };
  }
  if (buf.length > MAX_APK_BYTES) {
    return { valid: false, reason: 'Ukuran berkas APK melebihi batas 45 MB.' };
  }
  // PK\x03\x04 local file header magic
  if (buf[0] !== 0x50 || buf[1] !== 0x4b || buf[2] !== 0x03 || buf[3] !== 0x04) {
    return { valid: false, reason: 'Header PKZIP APK tidak valid. Unggah berkas .apk asli hasil build.' };
  }
  // Verify End of Central Directory (PK\x05\x06) exists near tail
  const searchStart = Math.max(0, buf.length - 65558);
  const eocdMarker = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
  if (buf.lastIndexOf(eocdMarker, buf.length - 22) < searchStart) {
    return { valid: false, reason: 'Struktur arsip APK rusak atau terpotong.' };
  }
  // Verify AndroidManifest.xml entry name appears inside the ZIP archive
  if (!buf.includes(Buffer.from('AndroidManifest.xml', 'utf8'))) {
    return {
      valid: false,
      reason: 'Arsip tidak berisi AndroidManifest.xml. Pastikan yang diunggah adalah file .apk Android.',
    };
  }
  return { valid: true };
}

export function sanitizeVersionName(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '');
  return cleaned.slice(0, 24) || '1.0.0';
}

export function parseVersionCode(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1 || num > 999999) {
    return 1;
  }
  return num;
}

export function isValidPublicHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host === '169.254.169.254'
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
