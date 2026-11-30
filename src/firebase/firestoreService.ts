import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { AppRelease } from '../types/rover';
import {
  BLUEPRINT_CONSTRAINTS,
  type BusConfig,
  type ControlLog,
  type ControlLogEventType,
  type UserProfile,
  type UserRole,
  createSafeCallsign,
  generateLogId,
  sanitizeCallsign,
  sanitizeDetail,
  sanitizeDisplayName,
  sanitizeNotes,
  validateIpHost,
  validatePort,
} from '../utils/roverLogic';
import { OperationType, db, handleFirestoreError } from './config';

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    const isBootstrapAdmin =
      Boolean(user.emailVerified) &&
      user.email === BLUEPRINT_CONSTRAINTS.BOOTSTRAP_ADMIN_EMAIL;
    const safePhoto = (user.photoURL || '').slice(0, 512);
    const safeName = sanitizeDisplayName(user.displayName || user.email?.split('@')[0] || 'Operator Bus');

    if (!snap.exists()) {
      const payload = {
        uid: user.uid,
        email: (user.email || '').slice(0, 254),
        displayName: safeName,
        callsign: createSafeCallsign(user.displayName, user.email),
        ...(safePhoto ? { photoURL: safePhoto } : {}),
        role: isBootstrapAdmin ? 'admin' : 'operator',
        canControlBus: isBootstrapAdmin,
        controlRequested: false,
        preferredIp: BLUEPRINT_CONSTRAINTS.DEFAULT_ESP32_IP,
        lastActiveAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, payload);

      if (isBootstrapAdmin) {
        await ensureAdminMarker(user.uid);
        await ensureDefaultBusConfig(user.uid);
      }
    } else {
      const existing = snap.data() as UserProfile;
      await updateDoc(userRef, {
        ...(safePhoto && safePhoto !== existing.photoURL ? { photoURL: safePhoto } : {}),
        ...(isBootstrapAdmin && existing.role !== 'admin' ? { role: 'admin', canControlBus: true } : {}),
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (isBootstrapAdmin || existing.role === 'admin') {
        if (isBootstrapAdmin) {
          await ensureAdminMarker(user.uid);
        }
        await ensureDefaultBusConfig(user.uid);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function ensureAdminMarker(adminUid: string): Promise<void> {
  const path = `admins/${adminUid}`;
  const ref = doc(db, 'admins', adminUid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: adminUid,
        grantedBy: adminUid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ensureDefaultBusConfig(adminUid: string): Promise<void> {
  const busId = BLUEPRINT_CONSTRAINTS.DEFAULT_BUS_ID;
  const path = `busConfigs/${busId}`;
  const ref = doc(db, 'busConfigs', busId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        busId,
        name: BLUEPRINT_CONSTRAINTS.DEFAULT_BUS_NAME,
        ipAddress: BLUEPRINT_CONSTRAINTS.DEFAULT_ESP32_IP,
        streamPort: BLUEPRINT_CONSTRAINTS.DEFAULT_STREAM_PORT,
        wsPort: BLUEPRINT_CONSTRAINTS.DEFAULT_WS_PORT,
        streamPath: BLUEPRINT_CONSTRAINTS.DEFAULT_STREAM_PATH,
        notes: 'Unit miniatur bus ESP32-CAM dengan driver motor L298N dan Telegram bot /foto.',
        isActive: true,
        updatedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    },
  );
}

export function subscribeAdminMarker(
  uid: string,
  onExists: (exists: boolean) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `admins/${uid}`;
  return onSnapshot(
    doc(db, 'admins', uid),
    (snap) => {
      onExists(snap.exists());
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    },
  );
}

export function subscribeAllUsers(
  onData: (users: UserProfile[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'users';
  const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const list: UserProfile[] = [];
      snap.forEach((d) => list.push(d.data() as UserProfile));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    },
  );
}

export function subscribeBusConfig(
  busId: string,
  onData: (config: BusConfig | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `busConfigs/${busId}`;
  return onSnapshot(
    doc(db, 'busConfigs', busId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as BusConfig) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    },
  );
}

export function subscribeControlLogs(
  uid: string,
  isAdminUser: boolean,
  onData: (logs: ControlLog[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'controlLogs';
  const q = isAdminUser
    ? query(collection(db, 'controlLogs'), orderBy('createdAt', 'desc'), limit(50))
    : query(collection(db, 'controlLogs'), where('userId', '==', uid), limit(40));

  return onSnapshot(
    q,
    (snap) => {
      const logs: ControlLog[] = [];
      snap.forEach((d) => logs.push(d.data() as ControlLog));
      logs.sort((a, b) => {
        const ta = getMillis(a.createdAt);
        const tb = getMillis(b.createdAt);
        return tb - ta;
      });
      onData(logs);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    },
  );
}

function getMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'number') return val;
  return 0;
}

export async function updateOwnProfile(
  uid: string,
  updates: { displayName: string; callsign: string; preferredIp: string },
): Promise<void> {
  const path = `users/${uid}`;
  const cleanName = sanitizeDisplayName(updates.displayName);
  const cleanCallsign = sanitizeCallsign(updates.callsign);
  const ipCheck = validateIpHost(updates.preferredIp);

  if (!cleanName) throw new Error('Nama tampilan tidak boleh kosong.');
  if (!cleanCallsign) throw new Error('Callsign tidak boleh kosong.');
  if (!ipCheck.valid) throw new Error(ipCheck.error || 'Alamat IP tidak valid.');

  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanName,
      callsign: cleanCallsign,
      preferredIp: ipCheck.sanitized,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function requestBusControl(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      controlRequested: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateUser(
  targetUid: string,
  adminUid: string,
  updates: { role: UserRole; canControlBus: boolean },
): Promise<void> {
  const userPath = `users/${targetUid}`;
  const adminPath = `admins/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      role: updates.role,
      canControlBus: updates.canControlBus,
      controlRequested: updates.canControlBus ? false : true,
      updatedAt: serverTimestamp(),
    });

    if (updates.role === 'admin') {
      await setDoc(doc(db, 'admins', targetUid), {
        uid: targetUid,
        grantedBy: adminUid,
        createdAt: serverTimestamp(),
      });
    } else {
      const markerSnap = await getDoc(doc(db, 'admins', targetUid));
      if (markerSnap.exists()) {
        await deleteDoc(doc(db, 'admins', targetUid));
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${userPath} / ${adminPath}`);
  }
}

export async function adminSaveBusConfig(
  adminUid: string,
  input: {
    busId?: string;
    name: string;
    ipAddress: string;
    streamPort: number;
    wsPort: number;
    streamPath: string;
    notes: string;
    isActive: boolean;
  },
): Promise<void> {
  const busId = input.busId || BLUEPRINT_CONSTRAINTS.DEFAULT_BUS_ID;
  const path = `busConfigs/${busId}`;
  const ipCheck = validateIpHost(input.ipAddress);
  if (!ipCheck.valid) throw new Error(ipCheck.error || 'IP tidak valid.');
  if (!validatePort(input.streamPort) || !validatePort(input.wsPort)) {
    throw new Error('Port stream dan WebSocket harus berupa angka 1-65535.');
  }
  const cleanName = input.name.trim().slice(0, BLUEPRINT_CONSTRAINTS.MAX_BUS_NAME);
  if (!cleanName) throw new Error('Nama unit bus tidak boleh kosong.');
  const cleanPath = (input.streamPath.trim().startsWith('/') ? input.streamPath.trim() : `/${input.streamPath.trim()}`).slice(0, BLUEPRINT_CONSTRAINTS.MAX_STREAM_PATH);

  try {
    const ref = doc(db, 'busConfigs', busId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: cleanName,
        ipAddress: ipCheck.sanitized,
        streamPort: input.streamPort,
        wsPort: input.wsPort,
        streamPath: cleanPath,
        notes: sanitizeNotes(input.notes),
        isActive: input.isActive,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        busId,
        name: cleanName,
        ipAddress: ipCheck.sanitized,
        streamPort: input.streamPort,
        wsPort: input.wsPort,
        streamPath: cleanPath,
        notes: sanitizeNotes(input.notes),
        isActive: input.isActive,
        updatedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function logControlEvent(
  userId: string,
  userName: string,
  busIp: string,
  eventType: ControlLogEventType,
  detail: string,
): Promise<void> {
  const logId = generateLogId();
  const path = `controlLogs/${logId}`;
  const ipCheck = validateIpHost(busIp);
  const safeIp = ipCheck.valid ? ipCheck.sanitized : BLUEPRINT_CONSTRAINTS.DEFAULT_ESP32_IP;
  try {
    await setDoc(doc(db, 'controlLogs', logId), {
      logId,
      userId,
      userName: sanitizeDisplayName(userName) || 'Operator',
      busIp: safeIp,
      eventType,
      detail: sanitizeDetail(detail),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeAndroidRelease(
  onData: (release: AppRelease | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'appReleases/android';
  return onSnapshot(
    doc(db, 'appReleases', 'android'),
    (snap) => {
      onData(snap.exists() ? (snap.data() as AppRelease) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    },
  );
}

export async function adminSaveAndroidRelease(
  adminUid: string,
  input: {
    versionName: string;
    versionCode: number;
    apkUrl: string;
    releaseNotes: string;
  },
): Promise<void> {
  const path = 'appReleases/android';
  const cleanVersion = input.versionName.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 24);
  if (!cleanVersion) {
    throw new Error('Versi aplikasi tidak boleh kosong.');
  }
  const cleanCode = Math.trunc(input.versionCode);
  if (!Number.isInteger(cleanCode) || cleanCode < 1 || cleanCode > 999999) {
    throw new Error('Version Code harus berupa bilangan bulat 1 hingga 999999.');
  }
  const cleanUrl = input.apkUrl.trim().slice(0, 512);
  if (cleanUrl && !/^https:\/\/.+/.test(cleanUrl)) {
    throw new Error('Tautan APK harus diawali dengan https:// atau dikosongkan.');
  }
  const cleanNotes = sanitizeNotes(input.releaseNotes);

  try {
    const ref = doc(db, 'appReleases', 'android');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        versionName: cleanVersion,
        versionCode: cleanCode,
        apkUrl: cleanUrl,
        releaseNotes: cleanNotes,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        platform: 'android',
        versionName: cleanVersion,
        versionCode: cleanCode,
        apkUrl: cleanUrl,
        releaseNotes: cleanNotes,
        updatedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

