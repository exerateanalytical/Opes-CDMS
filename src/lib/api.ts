import {authFetch} from './firebase.ts';

export async function apiFetch<T = unknown>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers ?? {});
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await authFetch(url, {...init, headers});
  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = {message: text};
    }
  }
  if (!res.ok) {
    const errMsg =
      (parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as {error?: unknown}).error === 'string'
        ? (parsed as {error: string}).error
        : null) ||
      (parsed && typeof parsed === 'object' && 'message' in parsed && typeof (parsed as {message?: unknown}).message === 'string'
        ? (parsed as {message: string}).message
        : null) ||
      `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return parsed as T;
}
