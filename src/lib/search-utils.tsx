import React from 'react';

const RECENT_SEARCHES_KEY = 'opes_recent_searches_v1';
const MAX_RECENT_SEARCHES = 6;

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Splits a user query into unique, non-empty highlight tokens (longest first so
 * overlapping tokens prefer fuller matches).
 */
export function getHighlightTokens(query: string): string[] {
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of query.trim().split(/\s+/)) {
    const clean = part.trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    tokens.push(clean);
  }
  return tokens.sort((a, b) => b.length - a.length).slice(0, 8);
}

/**
 * Safe React JSX match highlighter. Never uses dangerouslySetInnerHTML.
 * Renders matched substrings in a crisp, flat <mark> tag (no glow).
 */
export function HighlightText({
  text,
  query,
  inverted = false,
}: {
  text: string;
  query: string;
  inverted?: boolean;
}) {
  if (!text) return null;
  const tokens = getHighlightTokens(query);
  if (tokens.length === 0) return <>{text}</>;

  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);
  if (parts.length === 1) return <>{text}</>;

  const tokenSet = new Set(tokens.map((t) => t.toLowerCase()));
  return (
    <>
      {parts.map((part, idx) =>
        tokenSet.has(part.toLowerCase()) ? (
          <mark
            key={idx}
            className={
              inverted
                ? 'rounded-[2px] bg-white/25 px-0.5 text-white font-semibold'
                : 'rounded-[2px] bg-[#FEF08A] px-0.5 text-[#0F2942] font-semibold'
            }
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}

/**
 * Lightweight in-memory TTL cache for AJAX search responses so backspacing or
 * re-running a recent query renders instantaneously without flicker.
 */
export class AjaxSearchCache<T> {
  private readonly store = new Map<string, {value: T; expiresAt: number}>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(maxEntries = 48, ttlMs = 30_000) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  get(key: string): T | null {
    const hit = this.store.get(key);
    if (!hit) return null;
    if (Date.now() > hit.expiresAt) {
      this.store.delete(key);
      return null;
    }
    // Refresh recency
    this.store.delete(key);
    this.store.set(key, hit);
    return hit.value;
  }

  set(key: string, value: T): void {
    if (this.store.has(key)) this.store.delete(key);
    this.store.set(key, {value, expiresAt: Date.now() + this.ttlMs});
    while (this.store.size > this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
  }

  clear(): void {
    this.store.clear();
  }
}

export function readRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function pushRecentSearch(query: string): string[] {
  const clean = query.trim();
  if (clean.length < 2) return readRecentSearches();
  // Avoid storing long strings or MRN-like patterns if desired; keep concise plain labels
  if (clean.length > 64) return readRecentSearches();
  const prev = readRecentSearches().filter((q) => q.toLowerCase() !== clean.toLowerCase());
  const next = [clean, ...prev].slice(0, MAX_RECENT_SEARCHES);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function clearRecentSearches(): void {
  try {
    window.localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // Ignore storage errors
  }
}
