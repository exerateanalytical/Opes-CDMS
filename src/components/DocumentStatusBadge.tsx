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

/**
 * Shared clinical document status badge.
 * Flat monochrome hairline style with zero pastel color fields or pulse glow rings.
 */
export function DocumentStatusBadge({
  status,
  recordKey: _recordKey,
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

  return (
    <span
      data-status={normalized}
      className={`doc-status-badge relative inline-flex items-center rounded border font-sans font-semibold leading-none whitespace-nowrap select-none ${sizeClass} ${toneClass} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`doc-status-dot h-1.5 w-1.5 rounded-full shrink-0 ${dotClass}`}
      />
      <span className="inline-block">{displayLabel}</span>
    </span>
  );
}
