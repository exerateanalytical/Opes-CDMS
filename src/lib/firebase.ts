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

// One-time secure in-memory session handoff when opened inside the OPES CDMS Expo mobile WebView
(function hydrateNativeMobileSession() {
  if (typeof window === 'undefined') return;
  try {
    const win = window as unknown as {
      __OPES_NATIVE_SESSION__?: {token?: unknown; profile?: Partial<UserProfile>};
    };
    const handedOff = win.__OPES_NATIVE_SESSION__;
    if (handedOff) {
      delete win.__OPES_NATIVE_SESSION__;
      if (
        typeof handedOff.token === 'string' &&
        handedOff.token.length > 10 &&
        handedOff.profile &&
        typeof handedOff.profile.email === 'string' &&
        handedOff.profile.email.length > 0
      ) {
        memoryStaffToken = handedOff.token;
        memoryStaffProfile = {
          uid: handedOff.profile.uid || `staff:${handedOff.profile.email}`,
          email: handedOff.profile.email,
          displayName: handedOff.profile.displayName || handedOff.profile.email,
          role: handedOff.profile.role || 'CLINICIAN',
          departmentCode: handedOff.profile.departmentCode ?? 'MED',
          jobTitle: handedOff.profile.jobTitle || '',
          facility: handedOff.profile.facility || '',
          education: handedOff.profile.education || '',
          licenseNumber: handedOff.profile.licenseNumber || '',
          licensingBody: handedOff.profile.licensingBody || '',
          phone: handedOff.profile.phone || '',
          signatureDataUrl: handedOff.profile.signatureDataUrl || '',
        };
      }
    }
  } catch {
    // Ignore malformed or restricted host bridge objects
  }
})();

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
