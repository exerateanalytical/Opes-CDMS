/**
 * Canonical verification link & code utilities shared across client and server.
 */

export function extractVerificationCode(rawInput: string): string {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) return '';

  // Support scanned/pasted full URLs such as:
  //   https://example.org/verify?code=MCV-IM9033D4E1
  //   https://example.org/?verify=MCV-IM9033D4E1
  //   https://example.org/verify/MCV-IM9033D4E1
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    try {
      const url = new URL(trimmed, 'https://verify.local');
      const fromQuery = url.searchParams.get('code') || url.searchParams.get('verify');
      if (fromQuery && fromQuery.trim()) {
        return fromQuery.trim().toUpperCase();
      }
      const pathMatch = url.pathname.match(/\/verify\/([^/?#]+)/i);
      if (pathMatch?.[1]) {
        return decodeURIComponent(pathMatch[1]).trim().toUpperCase();
      }
    } catch {
      // fall through to regex match
    }
  }

  // Extract structured clinical verification / disposition / UID / template preview codes
  const tokenMatch = trimmed.match(/\b(MCV-[A-Z0-9-]+|COD-[A-Z0-9-]+|DOC-\d{4}-[A-Z0-9]+|TPL-[A-Z0-9-]+)\b/i);
  if (tokenMatch?.[1]) {
    return tokenMatch[1].toUpperCase();
  }

  return trimmed.toUpperCase();
}

export function buildVerifyUrl(code: string, origin?: string): string {
  const cleanCode = code.trim();
  const base = (origin || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
  const path = `/verify?code=${encodeURIComponent(cleanCode)}`;
  return base ? `${base}${path}` : path;
}
