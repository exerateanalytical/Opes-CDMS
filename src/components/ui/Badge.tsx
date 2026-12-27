/**
 * @module components/ui/Badge
 *
 * Semantic status badge primitive for OPES CDMS clinical workflows,
 * document lifecycles, retention holds, and compliance indicators.
 */
import type {HTMLAttributes} from 'react';

export type BadgeTone = 'neutral' | 'navy' | 'clinical' | 'success' | 'warning' | 'danger';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  /** Semantic color tone following WCAG AA contrast rules. */
  tone?: BadgeTone;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  navy: 'bg-navy/10 text-navy border-navy/20',
  clinical: 'bg-teal-clinical/10 text-teal-clinical border-teal-clinical/20',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
};

/** Compact, hairline-bordered status badge. */
export function Badge({tone = 'neutral', className = '', children, ...rest}: BadgeProps) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-medium whitespace-nowrap',
        TONE_CLASSES[tone],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </span>
  );
}
