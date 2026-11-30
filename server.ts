import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  MAX_APK_BYTES,
  isValidApkBuffer,
  parseVersionCode,
  sanitizeVersionName,
} from './server/apkUtils.ts';
import { createZipArchive, type ZipEntryInput } from './server/zipBuilder.ts';

const ROOT_DIR = import.meta.dirname;
const ANDROID_SOURCE_DIR = path.resolve(ROOT_DIR, 'android-app');
const WORKFLOW_FILE = path.resolve(ROOT_DIR, '.github', 'workflows', 'build-android-apk.yml');
const STORAGE_MOBILE_DIR = path.resolve(ROOT_DIR, 'storage', 'mobile');
const LOCAL_APK_PATH = path.resolve(STORAGE_MOBILE_DIR, 'BusCamRover.apk');
const LOCAL_META_PATH = path.resolve(STORAGE_MOBILE_DIR, 'meta.json');

const BOOTSTRAP_ADMIN_EMAIL = 'ahmadkhoirulmuna136@gmail.com';
const PORT = Number(process.env.PORT) || 3000;

interface FirebaseAppletConfig {
  readonly apiKey: string;
  readonly projectId: string;
  readonly firestoreDatabaseId: string;
}

interface LocalApkMeta {
  versionName: string;
  versionCode: number;
  sizeBytes: number;
  updatedAt: string;
  uploadedByEmail: string;
}

function loadJsonFile<T>(filePath: string): T | null {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

const firebaseConfig = loadJsonFile<FirebaseAppletConfig>(
  path.resolve(ROOT_DIR, 'firebase-applet-config.json'),
);
const pkgJson = loadJsonFile<{ version?: string }>(path.resolve(ROOT_DIR, 'package.json'));

function getDefaultVersionName(): string {
  const v = pkgJson?.version;
  return v && v !== '0.0.0' ? sanitizeVersionName(v) : '1.0.0';
}

function resolveWebAppUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && /^https?:\/\/[a-zA-Z0-9.-]+/.test(envUrl) && !envUrl.includes('MY_APP_URL')) {
    return envUrl.replace(/\/+$/, '') + '/';
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = forwardedProto === 'https' || req.secure ? 'https' : 'http';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`)
    .split(',')[0]
    .trim()
    .replace(/[^a-zA-Z0-9.:-]/g, '');
  return `${proto}://${host}/`;
}

function collectFilesRecursive(baseDir: string, currentDir: string, prefix: string): ZipEntryInput[] {
  if (!fs.existsSync(currentDir)) return [];
  const entries: ZipEntryInput[] = [];
  const items = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const item of items) {
    if (item.name === '.gradle' || item.name === 'build' || item.name === '.idea') {
      continue;
    }
    const fullPath = path.resolve(currentDir, item.name);
    if (!fullPath.startsWith(baseDir + path.sep)) {
      continue;
    }
    const archivePath = `${prefix}/${item.name}`;
    if (item.isDirectory()) {
      entries.push(...collectFilesRecursive(baseDir, fullPath, archivePath));
    } else if (item.isFile()) {
      const stat = fs.statSync(fullPath);
      entries.push({
        path: archivePath,
        content: fs.readFileSync(fullPath),
        mtime: stat.mtime,
      });
    }
  }
  return entries;
}

function escapeXmlText(val: string): string {
  return val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeKotlinString(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$');
}

async function verifyAdminRequest(
  req: Request,
): Promise<{ ok: true; uid: string; email: string } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Autentikasi Bearer token diperlukan.' };
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192) {
    return { ok: false, status: 401, error: 'Token tidak valid.' };
  }
  if (!firebaseConfig?.apiKey || !firebaseConfig?.projectId) {
    return { ok: false, status: 500, error: 'Konfigurasi Firebase belum tersedia di server.' };
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!lookupRes.ok) {
      return { ok: false, status: 401, error: 'Sesi login Firebase tidak valid atau kedaluwarsa.' };
    }
    const lookupJson = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = lookupJson.users?.[0];
    if (!user?.localId || !user.email || !user.emailVerified) {
      return { ok: false, status: 403, error: 'Akun Google harus terverifikasi.' };
    }

    if (user.email === BOOTSTRAP_ADMIN_EMAIL) {
      return { ok: true, uid: user.localId, email: user.email };
    }

    // Check admins/{uid} marker in Firestore via caller's ID token
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    const adminDocUrl =
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}` +
      `/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(user.localId)}`;
    const adminRes = await fetch(adminDocUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!adminRes.ok) {
      return { ok: false, status: 403, error: 'Akses ditolak: khusus akun Admin terverifikasi.' };
    }

    return { ok: true, uid: user.localId, email: user.email };
  } catch {
    return { ok: false, status: 502, error: 'Gagal memverifikasi sesi Admin dengan Firebase.' };
  }
}

function readLocalApkStatus(): { hasLocalApk: boolean; meta: LocalApkMeta | null } {
  if (!fs.existsSync(LOCAL_APK_PATH)) {
    return { hasLocalApk: false, meta: null };
  }
  const stat = fs.statSync(LOCAL_APK_PATH);
  const meta = loadJsonFile<LocalApkMeta>(LOCAL_META_PATH);
  return {
    hasLocalApk: stat.isFile() && stat.size > 1024,
    meta: meta ?? {
      versionName: getDefaultVersionName(),
      versionCode: 1,
      sizeBytes: stat.size,
      updatedAt: stat.mtime.toISOString(),
      uploadedByEmail: BOOTSTRAP_ADMIN_EMAIL,
    },
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);

  app.get('/api/mobile/status', (req: Request, res: Response) => {
    const webAppUrl = resolveWebAppUrl(req);
    const { hasLocalApk, meta } = readLocalApkStatus();
    const androidEntries = collectFilesRecursive(ANDROID_SOURCE_DIR, ANDROID_SOURCE_DIR, 'android-app');
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      hasLocalApk,
      apkDownloadPath: '/api/mobile/BusCamRover.apk',
      apkSizeBytes: hasLocalApk ? meta?.sizeBytes ?? null : null,
      versionName: meta?.versionName ?? getDefaultVersionName(),
      versionCode: meta?.versionCode ?? 1,
      updatedAt: meta?.updatedAt ?? null,
      webAppUrl,
      androidSourceUrl: '/api/mobile/android-source.zip',
      sourceFilesCount: androidEntries.length + (fs.existsSync(WORKFLOW_FILE) ? 1 : 0),
      localBuildSupported: false,
    });
  });

  app.get('/api/mobile/android-source.zip', (req: Request, res: Response) => {
    const webAppUrl = resolveWebAppUrl(req);
    const { meta } = readLocalApkStatus();
    const versionName = meta?.versionName ?? getDefaultVersionName();
    const versionCode = meta?.versionCode ?? 1;

    const rawEntries = collectFilesRecursive(ANDROID_SOURCE_DIR, ANDROID_SOURCE_DIR, 'android-app');
    if (fs.existsSync(WORKFLOW_FILE)) {
      const st = fs.statSync(WORKFLOW_FILE);
      rawEntries.push({
        path: '.github/workflows/build-android-apk.yml',
        content: fs.readFileSync(WORKFLOW_FILE),
        mtime: st.mtime,
      });
    }

    if (rawEntries.length === 0) {
      res.status(404).json({ error: 'Source Android belum tersedia di server.' });
      return;
    }

    // Sync live webAppUrl and version into Gradle & Android resources dynamically
    const syncedEntries = rawEntries.map((entry) => {
      if (entry.path === 'android-app/app/build.gradle.kts') {
        let gradle = entry.content.toString('utf8');
        gradle = gradle.replace(
          /val syncedWebUrl = \(project\.findProperty\("BUSCAM_WEB_URL"\) as String\?\)\s*\?: "[^"]*"/,
          `val syncedWebUrl = (project.findProperty("BUSCAM_WEB_URL") as String?) ?: "${escapeKotlinString(webAppUrl)}"`,
        );
        gradle = gradle.replace(
          /val syncedVersionName = \(project\.findProperty\("BUSCAM_VERSION_NAME"\) as String\?\) \?: "[^"]*"/,
          `val syncedVersionName = (project.findProperty("BUSCAM_VERSION_NAME") as String?) ?: "${escapeKotlinString(versionName)}"`,
        );
        gradle = gradle.replace(
          /val syncedVersionCode = \(\(project\.findProperty\("BUSCAM_VERSION_CODE"\) as String\?\) \?: "[^"]*"\)\.toInt\(\)/,
          `val syncedVersionCode = ((project.findProperty("BUSCAM_VERSION_CODE") as String?) ?: "${versionCode}").toInt()`,
        );
        return { ...entry, content: Buffer.from(gradle, 'utf8') };
      }

      if (entry.path === 'android-app/app/src/main/res/values/strings.xml') {
        let xml = entry.content.toString('utf8');
        xml = xml.replace(
          /<string name="web_app_url">[^<]*<\/string>/,
          `<string name="web_app_url">${escapeXmlText(webAppUrl)}</string>`,
        );
        return { ...entry, content: Buffer.from(xml, 'utf8') };
      }

      return entry;
    });

    const zipBuffer = createZipArchive(syncedEntries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="BusCamRover-Android-Source.zip"');
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.send(zipBuffer);
  });

  app.get('/api/mobile/BusCamRover.apk', (_req: Request, res: Response) => {
    const { hasLocalApk } = readLocalApkStatus();
    if (!hasLocalApk) {
      res.status(404).json({
        error:
          'File BusCamRover.apk belum diunggah Admin ke Cloud ini. Unduh Source Android (.ZIP) untuk build atau pasang PWA instan.',
      });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="BusCamRover.apk"');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(LOCAL_APK_PATH);
  });

  app.post(
    '/api/mobile/upload-apk',
    express.raw({
      type: ['application/vnd.android.package-archive', 'application/octet-stream'],
      limit: MAX_APK_BYTES,
    }),
    async (req: Request, res: Response) => {
      const authResult = await verifyAdminRequest(req);
      if (!authResult.ok) {
        res.status(authResult.status).json({ error: authResult.error });
        return;
      }

      if (!Buffer.isBuffer(req.body)) {
        res.status(400).json({ error: 'Unggah biner .apk dengan Content-Type application/octet-stream.' });
        return;
      }

      const check = isValidApkBuffer(req.body);
      if (!check.valid) {
        res.status(400).json({ error: check.reason || 'Berkas APK tidak valid.' });
        return;
      }

      const versionName = sanitizeVersionName(
        String(req.headers['x-apk-version-name'] || getDefaultVersionName()),
      );
      const versionCode = parseVersionCode(req.headers['x-apk-version-code'] || 1);

      fs.mkdirSync(STORAGE_MOBILE_DIR, { recursive: true });
      fs.writeFileSync(LOCAL_APK_PATH, req.body);

      const meta: LocalApkMeta = {
        versionName,
        versionCode,
        sizeBytes: req.body.length,
        updatedAt: new Date().toISOString(),
        uploadedByEmail: authResult.email,
      };
      fs.writeFileSync(LOCAL_META_PATH, JSON.stringify(meta, null, 2));

      res.json({
        ok: true,
        apkDownloadPath: '/api/mobile/BusCamRover.apk',
        ...meta,
      });
    },
  );

  app.delete('/api/mobile/apk', async (req: Request, res: Response) => {
    const authResult = await verifyAdminRequest(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }
    if (fs.existsSync(LOCAL_APK_PATH)) fs.unlinkSync(LOCAL_APK_PATH);
    if (fs.existsSync(LOCAL_META_PATH)) fs.unlinkSync(LOCAL_META_PATH);
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BusCam Rover server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
