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
  DRAFT: 'bg-slate-50 text-slate-700 border-slate-200',
  IN_REVIEW: 'bg-white text-navy border-slate-300',
  FINALIZED: 'bg-navy text-white border-navy',
  ACTIVE: 'bg-navy text-white border-navy',
  PUBLISHED: 'bg-navy text-white border-navy',
  RETIRED: 'bg-slate-100 text-slate-600 border-slate-200',
  PRINTED: 'bg-slate-100 text-navy border-slate-300',
  VOID: 'bg-white text-slate-900 border-slate-900 line-through',
};

const DOT_TONE_CLASSES: Record<string, string> = {
  DRAFT: 'bg-slate-400',
  IN_REVIEW: 'bg-slate-700',
  FINALIZED: 'bg-white',
  ACTIVE: 'bg-white',
  PUBLISHED: 'bg-white',
  RETIRED: 'bg-slate-400',
  PRINTED: 'bg-navy',
  VOID: 'bg-slate-900',
};

const PULSE_CLASS_BY_STATUS: Record<string, string> = {
  DRAFT: 'doc-status-pulse-draft',
  IN_REVIEW: 'doc-status-pulse-in_review',
  FINALIZED: 'doc-status-pulse-finalized',
  ACTIVE: 'doc-status-pulse-finalized',
  PUBLISHED: 'doc-status-pulse-finalized',
  PRINTED: 'doc-status-pulse-printed',
  VOID: 'doc-status-pulse-void',
};

const TRANSITION_DURATION_MS = 650;

/**
 * Returns true only when the same record's normalized status changes.
 * Prevents false animations when navigating between different documents.
 */
export function shouldAnimateStatusTransition(
  prevRecordKey: string | number | undefined,
  nextRecordKey: string | number | undefined,
  prevStatus: string,
  nextStatus: string,
): boolean {
  if (prevRecordKey !== nextRecordKey) return false;
  return prevStatus.trim().toUpperCase() !== nextStatus.trim().toUpperCase();
}

/**
 * Shared clinical document status badge.
 * Flat monochrome hairline style with subtle, zero-glow state transition animations
 * when a document moves between draft, in-review, and finalized stages.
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

  const prevRef = useRef<{recordKey: string | number | undefined; status: string}>({
    recordKey,
    status: normalized,
  });
  const [transitionState, setTransitionState] = useState<{active: boolean; seq: number}>({
    active: false,
    seq: 0,
  });

  useEffect(() => {
    const prev = prevRef.current;
    const animate = shouldAnimateStatusTransition(
      prev.recordKey,
      recordKey,
      prev.status,
      normalized,
    );
    prevRef.current = {recordKey, status: normalized};
    if (!animate) {
      if (prev.recordKey !== recordKey) {
        setTransitionState((s) => (s.active ? {active: false, seq: s.seq} : s));
      }
      return;
    }
    setTransitionState((s) => ({active: true, seq: s.seq + 1}));
    const timer = window.setTimeout(() => {
      setTransitionState((s) => (s.active ? {active: false, seq: s.seq} : s));
    }, TRANSITION_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [recordKey, normalized]);

  const toneClass = inverted
    ? 'bg-white/15 text-white border-white/30'
    : (BADGE_TONE_CLASSES[normalized] ?? 'bg-slate-50 text-slate-700 border-slate-200');
  const dotClass = inverted
    ? 'bg-white'
    : (DOT_TONE_CLASSES[normalized] ?? 'bg-slate-500');
  const sizeClass =
    size === 'md'
      ? 'px-2.5 py-1 text-xs gap-1.5'
      : 'px-2 py-0.5 text-[11px] gap-1.5';
  const pulseClass = transitionState.active
    ? (PULSE_CLASS_BY_STATUS[normalized] ?? 'doc-status-pulse-draft')
    : '';
  const showRing =
    transitionState.active &&
    !inverted &&
    (normalized === 'FINALIZED' ||
      normalized === 'ACTIVE' ||
      normalized === 'PUBLISHED' ||
      normalized === 'IN_REVIEW');

  return (
    <span
      data-status={normalized}
      data-transitioning={transitionState.active ? 'true' : undefined}
      className={`doc-status-badge relative inline-flex items-center rounded border font-sans font-semibold leading-none whitespace-nowrap select-none ${sizeClass} ${toneClass} ${pulseClass} ${className}`}
    >
      {showRing && (
        <span
          key={`ring-${transitionState.seq}`}
          aria-hidden="true"
          className="doc-status-ring pointer-events-none absolute -inset-px rounded border border-navy/50"
        />
      )}
      <span
        key={transitionState.active ? `dot-${transitionState.seq}` : 'dot-static'}
        aria-hidden="true"
        className={`doc-status-dot h-1.5 w-1.5 rounded-full shrink-0 ${dotClass} ${
          transitionState.active ? 'doc-status-dot-pop' : ''
        } ${normalized === 'IN_REVIEW' ? 'doc-status-dot-review-idle' : ''}`}
      />
      <span
        key={transitionState.active ? `lbl-${transitionState.seq}` : 'lbl-static'}
        className={`inline-block ${transitionState.active ? 'doc-status-label-enter' : ''}`}
      >
        {displayLabel}
      </span>
    </span>
  );
}

