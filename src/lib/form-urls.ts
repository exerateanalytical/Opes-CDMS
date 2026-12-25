/**
 * Friendly URL helpers using Form Codes (/forms/NURS-REG-HOSP-01)
 * and Document UIDs (/docs/DOC-2026-HOSP01).
 */

export type DeepLinkTarget =
  | {
      kind: 'form';
      code: string;
      mode: 'fill' | 'blank';
      preview: boolean;
    }
  | {
      kind: 'doc';
      uid: string;
      mode: 'fill' | 'blank';
    }
  | {
      kind: 'hospital-book';
    };

const FORM_CODE_SHORTHAND_RE = /^[A-Za-z]{2,10}-[A-Za-z0-9-]{2,48}$/;

export function buildFormPath(
  code: string,
  opts?: {preview?: boolean; mode?: 'fill' | 'blank'},
): string {
  const cleanCode = code.trim().toUpperCase();
  const base = `/forms/${encodeURIComponent(cleanCode)}`;
  const params = new URLSearchParams();
  if (opts?.preview) {
    params.set('preview', '1');
  }
  if (opts?.mode === 'blank') {
    params.set('mode', 'blank');
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function buildFormUrl(
  code: string,
  opts?: {preview?: boolean; mode?: 'fill' | 'blank'},
): string {
  if (typeof window === 'undefined') return buildFormPath(code, opts);
  return `${window.location.origin}${buildFormPath(code, opts)}`;
}

export function buildDocumentPath(uid: string, opts?: {mode?: 'fill' | 'blank'}): string {
  const cleanUid = uid.trim().toUpperCase();
  const base = `/docs/${encodeURIComponent(cleanUid)}`;
  if (opts?.mode === 'blank') {
    return `${base}?mode=blank`;
  }
  return base;
}

export function buildDocumentUrl(uid: string, opts?: {mode?: 'fill' | 'blank'}): string {
  if (typeof window === 'undefined') return buildDocumentPath(uid, opts);
  return `${window.location.origin}${buildDocumentPath(uid, opts)}`;
}

/**
 * Parses deep-link targets from window.location:
 * - /forms/<FORM_CODE> (optional ?mode=blank|fill&preview=1)
 * - /docs/<DOC_UID> (optional ?mode=blank|fill)
 * - /<FORM_CODE> shorthand (e.g. /NURS-REG-HOSP-01) or /<DOC-UID> (e.g. /DOC-2026-HOSP01)
 * - /?form=<FORM_CODE> or /?doc=<DOC_UID>
 */
export function parseDeepLinkLocation(loc: {pathname: string; search: string}): DeepLinkTarget | null {
  const params = new URLSearchParams(loc.search);
  // Never interfere with public QR verification or external share links
  if (params.has('verify') || params.has('share')) {
    return null;
  }

  const rawMode = (params.get('mode') ?? '').toLowerCase();
  const mode: 'fill' | 'blank' = rawMode === 'blank' ? 'blank' : 'fill';
  const preview = params.get('preview') === '1' || params.get('preview') === 'true';

  const segments = loc.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length >= 2) {
    const prefix = segments[0].toLowerCase();
    const rawId = decodeURIComponent(segments[1]).trim().toUpperCase();
    if ((prefix === 'forms' || prefix === 'form' || prefix === 'f') && rawId) {
      return {
        kind: 'form',
        code: rawId,
        mode: rawMode === 'blank' ? 'blank' : preview ? 'blank' : 'fill',
        preview,
      };
    }
    if ((prefix === 'docs' || prefix === 'doc' || prefix === 'records' || prefix === 'd') && rawId) {
      return {
        kind: 'doc',
        uid: rawId,
        mode,
      };
    }
  }

  // Shorthand top-level path like /hospital-book, /NURS-REG-HOSP-01, or /DOC-2026-HOSP01
  if (segments.length === 1) {
    const rawSingle = decodeURIComponent(segments[0]).trim();
    const lowerSingle = rawSingle.toLowerCase();
    if (lowerSingle === 'hospital-book' || lowerSingle === 'book') {
      return {kind: 'hospital-book'};
    }
    const single = rawSingle.toUpperCase();
    if (single.startsWith('DOC-') && single.length >= 6) {
      return {kind: 'doc', uid: single, mode};
    }
    if (FORM_CODE_SHORTHAND_RE.test(single)) {
      return {
        kind: 'form',
        code: single,
        mode: rawMode === 'blank' ? 'blank' : preview ? 'blank' : 'fill',
        preview,
      };
    }
  }

  const viewQuery = (params.get('view') ?? '').trim().toLowerCase();
  if (viewQuery === 'hospital-book' || params.get('book') === '1') {
    return {kind: 'hospital-book'};
  }

  // Query param fallback: ?form=NURS-REG-HOSP-01 or ?doc=DOC-2026-HOSP01
  const formQuery = params.get('form')?.trim().toUpperCase();
  if (formQuery) {
    return {
      kind: 'form',
      code: formQuery,
      mode: rawMode === 'blank' ? 'blank' : preview ? 'blank' : 'fill',
      preview,
    };
  }
  const docQuery = params.get('doc')?.trim().toUpperCase();
  if (docQuery) {
    return {
      kind: 'doc',
      uid: docQuery,
      mode,
    };
  }

  return null;
}

export function syncBrowserUrl(nextPath: string, replace = false): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  // Never overwrite public verify/share URLs
  if (params.has('verify') || params.has('share')) return;
  const current = `${window.location.pathname}${window.location.search}`;
  if (current === nextPath) return;
  try {
    if (replace) {
      window.history.replaceState(null, '', nextPath);
    } else {
      window.history.pushState(null, '', nextPath);
    }
  } catch {
    // Ignore history restrictions in sandboxed frames
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
