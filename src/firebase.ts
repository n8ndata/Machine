import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  type UserCredential,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: GoogleTokenResponse) => void;
            error_callback?: (error: { type?: string; message?: string }) => void;
          }) => GoogleTokenClient;
        };
      };
    };
  }
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = initializeAuth(app, {
  persistence: [
    indexedDBLocalPersistence,
    browserLocalPersistence,
    browserSessionPersistence,
    inMemoryPersistence,
  ],
  popupRedirectResolver: browserPopupRedirectResolver,
});
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithFirebasePopup(): Promise<UserCredential> {
  return signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
}

const ADMIN_EMAIL_DOMAIN = 'machlog.local';

/**
 * Admin console accounts sign in with a short username (e.g. "Admin").
 * Firebase Auth requires an email, so usernames are mapped internally to
 * `<username>@machlog.local`; a full email address is also accepted as-is.
 */
export function resolveAdminLoginEmail(username: string): string {
  const trimmed = username.trim().toLowerCase();
  if (!trimmed) return '';
  return trimmed.includes('@') ? trimmed : `${trimmed}@${ADMIN_EMAIL_DOMAIN}`;
}

export async function signInWithAdminCredentials(
  username: string,
  password: string
): Promise<UserCredential> {
  const email = resolveAdminLoginEmail(username);
  if (!email) {
    throw new Error('admin/empty-username');
  }
  return signInWithEmailAndPassword(auth, email, password);
}

export async function signInWithGoogle(): Promise<UserCredential> {
  const oauthClientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;
  const initTokenClient = window.google?.accounts?.oauth2?.initTokenClient;

  // Prefer Google Identity Services token flow when available so we bypass
  // firebaseapp.com/__/auth/handler sessionStorage partitioning issues.
  if (oauthClientId && typeof initTokenClient === 'function') {
    try {
      const accessToken = await new Promise<string>((resolve, reject) => {
        try {
          const client = initTokenClient({
            client_id: oauthClientId,
            scope: 'openid email profile',
            callback: (response) => {
              if (response.error || !response.access_token) {
                reject(new Error(response.error_description || response.error || 'popup_closed'));
                return;
              }
              resolve(response.access_token);
            },
            error_callback: (err) => {
              reject(new Error(err.type || err.message || 'gis_error'));
            },
          });
          client.requestAccessToken({ prompt: 'select_account' });
        } catch (err) {
          reject(err);
        }
      });

      const credential = GoogleAuthProvider.credential(null, accessToken);
      return await signInWithCredential(auth, credential);
    } catch (error) {
      const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
      const userCancelled =
        message.includes('popup_closed') ||
        message.includes('popup-closed') ||
        message.includes('access_denied') ||
        message.includes('access-denied');
      if (userCancelled) {
        throw error;
      }
      // The GIS popup fails when the current origin is not listed under the
      // OAuth client's authorized JavaScript origins, or when the GIS script
      // could not load. Fall back to the standard Firebase popup flow, which
      // uses the project's authorized domains instead.
      console.warn('Google Identity Services sign-in failed, retrying with Firebase popup:', error);
    }
  }

  return signInWithFirebasePopup();
}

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

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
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
  return errInfo;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = logFirestoreError(error, operationType, path);
  throw new Error(JSON.stringify(errInfo));
}

/** Turns Firestore/rules errors into a readable Thai message for the UI. */
export function describeFirestoreError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  try {
    const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
    if (parsed && typeof parsed.error === 'string') {
      const detail = parsed.error;
      if (
        detail.toLowerCase().includes('permission-denied') ||
        detail.toLowerCase().includes('permission_denied') ||
        detail.toLowerCase().includes('insufficient permissions') ||
        detail.toLowerCase().includes('permission denied')
      ) {
        return 'ไม่มีสิทธิ์ดำเนินการนี้ (Permission denied) กรุณาตรวจสอบว่าบัญชีของคุณเป็นสมาชิกทีมที่มีสิทธิ์แก้ไข และ rules ถูก deploy ล่าสุดแล้ว';
      }
      if (detail.includes('not-found') || detail.includes('NOT_FOUND')) {
        return 'ไม่พบข้อมูลที่ต้องการ (อาจถูกลบไปแล้ว) กรุณาโหลดหน้าใหม่';
      }
      if (detail.includes('unavailable') || detail.includes('offline')) {
        return 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่';
      }
      if (detail.includes('failed-precondition')) {
        return 'คำขอไม่ถูกต้องหรือต้องมี index เพิ่มเติม กรุณาลองใหม่';
      }
      return `บันทึกข้อมูลไม่สำเร็จ: ${detail}`;
    }
  } catch {
    // not a JSON error payload
  }
  const lower = raw.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    return 'ไม่มีสิทธิ์ดำเนินการนี้ (Permission denied) กรุณาตรวจสอบว่าบัญชีของคุณเป็นสมาชิกทีมที่มีสิทธิ์แก้ไข และ rules ถูก deploy ล่าสุดแล้ว';
  }
  if (lower.includes('unavailable') || lower.includes('offline') || lower.includes('failed to get document')) {
    return 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่';
  }
  return raw || 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ';
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
