import {useEffect, useRef, useState} from 'react';
import {STATUS_LABELS, type DocumentStatus} from '../shared/types.ts';

interface DocumentStatusBadgeProps {
  status: DocumentStatus | string;
  /** Optional record identifier (e.g. doc.id or uid) so switching to a different record does not falsely pulse */
  recordKey?: string | number;
  label?: string;
  size?: 'sm' | 'md';
  inverted?: boolean;
  className?: string;
}

const BADGE_TONE_CLASSES: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200/90',
  IN_REVIEW: 'bg-amber-50 text-amber-800 border-amber-200/90',
  FINALIZED: 'bg-emerald-50 text-emerald-800 border-emerald-200/90',
  ACTIVE: 'bg-emerald-50 text-emerald-800 border-emerald-200/90',
  PUBLISHED: 'bg-emerald-50 text-emerald-800 border-emerald-200/90',
  RETIRED: 'bg-slate-100 text-slate-600 border-slate-200/90',
  PRINTED: 'bg-sky-50 text-sky-800 border-sky-200/90',
  VOID: 'bg-red-50 text-red-800 border-red-200/90',
};

const DOT_TONE_CLASSES: Record<string, string> = {
  DRAFT: 'bg-slate-500',
  IN_REVIEW: 'bg-amber-500',
  FINALIZED: 'bg-emerald-600',
  ACTIVE: 'bg-emerald-600',
  PUBLISHED: 'bg-emerald-600',
  RETIRED: 'bg-slate-400',
  PRINTED: 'bg-sky-600',
  VOID: 'bg-red-600',
};

const PULSE_CLASS_BY_STATUS: Record<string, string> = {
  DRAFT: 'doc-status-pulse-draft',
  IN_REVIEW: 'doc-status-pulse-in_review',
  FINALIZED: 'doc-status-pulse-finalized',
  ACTIVE: 'doc-status-pulse-finalized',
  PUBLISHED: 'doc-status-pulse-finalized',
  RETIRED: 'doc-status-pulse-draft',
  PRINTED: 'doc-status-pulse-printed',
  VOID: 'doc-status-pulse-void',
};

/**
 * Shared clinical document status badge.
 * Remains calm at rest and plays a smooth color transition, dot pop,
 * label cross-slide, and one-shot expanding pulse ring whenever a record
 * transitions between Draft, In Review, Finalized, Printed, or Void states.
 */
export function DocumentStatusBadge({
  status,
  recordKey,
  label,
  size = 'sm',
  inverted = false,
  className = '',
}: DocumentStatusBadgeProps) {
  const normalized = String(status || 'DRAFT').toUpperCase();
  const displayLabel =
    label ??
    (normalized in STATUS_LABELS
      ? STATUS_LABELS[normalized as DocumentStatus]
      : status);

  const prevRef = useRef<{key: string | number | undefined; status: string}>({
    key: recordKey,
    status: normalized,
  });
  const [pulseState, setPulseState] = useState<{active: boolean; seq: number}>({
    active: false,
    seq: 0,
  });

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = {key: recordKey, status: normalized};

    // Do not pulse when switching the slot to a completely different record
    if (recordKey !== undefined && prev.key !== recordKey) {
      setPulseState((curr) => (curr.active ? {...curr, active: false} : curr));
      return;
    }

    if (prev.status === normalized) return;
    setPulseState((curr) => ({active: true, seq: curr.seq + 1}));

    const timer = window.setTimeout(() => {
      setPulseState((curr) => ({...curr, active: false}));
    }, 820);

    return () => window.clearTimeout(timer);
  }, [normalized, recordKey]);

  const toneClass = inverted
    ? 'bg-white/15 text-white border-white/30'
    : (BADGE_TONE_CLASSES[normalized] ?? 'bg-slate-100 text-slate-700 border-slate-200/90');
  const dotClass = inverted
    ? 'bg-white'
    : (DOT_TONE_CLASSES[normalized] ?? 'bg-slate-500');
  const sizeClass =
    size === 'md'
      ? 'px-2.5 py-1 text-xs gap-1.5'
      : 'px-2 py-0.5 text-[11px] gap-1.5';
  const pulseClass = pulseState.active
    ? (PULSE_CLASS_BY_STATUS[normalized] ?? 'doc-status-pulse-draft')
    : '';

  return (
    <span
      data-status={normalized}
      data-transitioning={pulseState.active ? 'true' : 'false'}
      className={`doc-status-badge relative inline-flex items-center rounded border font-sans font-semibold leading-none whitespace-nowrap select-none ${sizeClass} ${toneClass} ${pulseClass} ${className}`}
    >
      {pulseState.active && (
        <span
          key={`ring-${pulseState.seq}`}
          aria-hidden="true"
          className="doc-status-ring pointer-events-none absolute -inset-px rounded"
        />
      )}
      <span
        key={pulseState.active ? `dot-${pulseState.seq}` : 'dot-idle'}
        aria-hidden="true"
        className={`doc-status-dot h-1.5 w-1.5 rounded-full shrink-0 ${dotClass} ${pulseState.active ? 'doc-status-dot-pop' : ''}`}
      />
      <span
        key={pulseState.active ? `lbl-${pulseState.seq}` : 'lbl-idle'}
        className={pulseState.active ? 'doc-status-label-enter inline-block' : 'inline-block'}
      >
        {displayLabel}
      </span>
    </span>
  );
}
