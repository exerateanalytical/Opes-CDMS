import {initializeApp, getApps, getApp} from 'firebase/app';
import {getAuth, GoogleAuthProvider, signInWithPopup, signOut} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type {UserProfile} from '../shared/types.ts';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

// Custom Staff ID / Ward PIN session tokens are kept strictly in runtime memory (never localStorage/sessionStorage).
let memoryStaffToken: string | null = null;
let memoryStaffProfile: UserProfile | null = null;
const staffListeners = new Set<(profile: UserProfile | null) => void>();

export function setStaffSession(token: string, profile: UserProfile) {
  memoryStaffToken = token;
  memoryStaffProfile = profile;
  for (const listener of staffListeners) {
    listener(memoryStaffProfile);
  }
}

export function clearStaffSession() {
  memoryStaffToken = null;
  memoryStaffProfile = null;
  for (const listener of staffListeners) {
    listener(null);
  }
}

export function getStaffSessionProfile(): UserProfile | null {
  return memoryStaffProfile;
}

export function subscribeStaffSession(cb: (profile: UserProfile | null) => void): () => void {
  staffListeners.add(cb);
  return () => {
    staffListeners.delete(cb);
  };
}

export const signInWithGoogle = async () => {
  clearStaffSession();
  return signInWithPopup(auth, googleAuthProvider);
};

export const logOut = async () => {
  clearStaffSession();
  await signOut(auth);
};

export async function getAuthToken(): Promise<string | null> {
  if (memoryStaffToken) {
    return memoryStaffToken;
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken();
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  if (init.signal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError');
  }
  const usedStaffToken = Boolean(memoryStaffToken);
  const token = await getAuthToken();
  if (init.signal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError');
  }
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!headers.has('X-OPES-Tenant-Id')) {
    try {
      const savedTenant = window.localStorage.getItem('opes.activeTenantId.v1');
      if (savedTenant && /^\d+$/.test(savedTenant)) {
        headers.set('X-OPES-Tenant-Id', savedTenant);
      }
    } catch {
      // ignore storage errors
    }
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(input, {...init, headers});
  if (res.status === 401 && usedStaffToken) {
    try {
      const body = (await res.clone().json()) as {code?: string};
      if (body?.code === 'STAFF_SESSION_EXPIRED') {
        clearStaffSession();
      }
    } catch {
      // ignore non-JSON body
    }
  }
  return res;
}
