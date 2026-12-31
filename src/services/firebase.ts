import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';
import { getAuth, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, initializeFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfigJson from '../../firebase-applet-config.json';
import { extractFirebaseAuthErrorDetails, getAuthLogSeverity } from '../utils/authErrors';
import {
  resolveFirebaseConfig,
  validateFirestoreDatabaseSetup,
  type FirestoreDatabaseSetupValidation,
} from '../utils/firebaseConfig';

const firebaseConfig = resolveFirebaseConfig(
  firebaseConfigJson,
  import.meta.env as Record<string, unknown>
);

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId !== 'remixed-project-id'
);

const app = initializeApp(firebaseConfig);

export let analytics: Analytics | null = null;
if (typeof window !== 'undefined' && firebaseConfig.measurementId) {
  void isSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      analytics = null;
    });
}

export const auth: Auth = getAuth(app);

const firestoreSettings =
  typeof window !== 'undefined'
    ? {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 20 },
      }
    : {};

export const db = firebaseConfig.firestoreDatabaseId
  ? initializeFirestore(app, firestoreSettings, firebaseConfig.firestoreDatabaseId)
  : initializeFirestore(app, firestoreSettings);

export function ensureFirestoreDatabaseConfig(
  envDatabaseId: unknown = import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID
): FirestoreDatabaseSetupValidation {
  return validateFirestoreDatabaseSetup(
    envDatabaseId,
    { projectId: db.app.options.projectId },
    firebaseConfigJson
  );
}

export const storage = getStorage(app);
storage.maxUploadRetryTime = 15000;
storage.maxOperationRetryTime = 15000;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export type FirebaseConnectionState = 'checking' | 'connected' | 'offline' | 'error';

function isTransientFirestoreError(error: unknown): {
  isUnavailable: boolean;
  isOfflineMessage: boolean;
  code: string;
  message: string;
} {
  const code =
    error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  const message = error instanceof Error ? error.message : String(error || '');
  const lower = message.toLowerCase();
  return {
    isUnavailable:
      code === 'unavailable' ||
      code === 'deadline-exceeded' ||
      lower.includes('could not reach cloud firestore'),
    isOfflineMessage: lower.includes('the client is offline'),
    code,
    message,
  };
}

export async function testConnection(): Promise<{ state: FirebaseConnectionState; message?: string }> {
  if (!isFirebaseConfigured) {
    console.error('Please check your Firebase configuration.');
    return { state: 'error', message: 'Firebase configuration missing' };
  }
  const dbValidation = ensureFirestoreDatabaseConfig(
    import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID
  );
  if (!dbValidation.valid) {
    console.error('Please check your Firebase configuration.', dbValidation.issues);
    return { state: 'error', message: dbValidation.issues.join('; ') };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    console.warn('[Firebase Firestore][testConnection] Device is offline; waiting for connectivity.');
    return { state: 'offline', message: 'Device is offline' };
  }

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { state: 'connected' };
  } catch (error) {
    const info = isTransientFirestoreError(error);
    const lower = info.message.toLowerCase();
    if (
      info.code === 'invalid-argument' ||
      (lower.includes('database') && lower.includes('not found'))
    ) {
      console.error('[Firebase Firestore][testConnection] Database configuration error:', error);
      return { state: 'error', message: info.message };
    }
    if (info.isUnavailable || info.isOfflineMessage) {
      console.warn(
        '[Firebase Firestore][testConnection] Unable to reach Cloud Firestore right now (network, proxy, or VPN may be blocking access). Operating in offline mode until connection resumes.',
        info.code || info.message
      );
      return { state: 'offline', message: info.message };
    }
    return { state: 'connected' };
  }
}

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function logFirebaseAuthError(stage: string, err: unknown): void {
  const details = extractFirebaseAuthErrorDetails(err);
  const category = details.isPopupClosedByUser
    ? 'auth/popup-closed-by-user'
    : details.isUnauthorizedDomain
      ? 'auth/unauthorized-domain'
      : details.code || 'auth/error';

  const payload = {
    ...details,
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    hostname: typeof window !== 'undefined' ? window.location.hostname : '',
    inIframe: isEmbeddedIframe(),
    authDomain: firebaseConfig.authDomain,
    projectId: firebaseConfig.projectId,
  };

  if (getAuthLogSeverity(details) === 'warn') {
    console.warn(`[Firebase Auth][${stage}] ${category}:`, payload);
    return;
  }

  console.error(`[Firebase Auth][${stage}] ${category}:`, payload, err);
}

export { app, firebaseConfig };
