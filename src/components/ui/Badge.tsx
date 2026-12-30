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
  neutral: 'bg-slate-50 text-slate-700 border-slate-200',
  navy: 'bg-slate-100 text-navy border-slate-300',
  clinical: 'bg-white text-navy border-slate-300',
  success: 'bg-white text-navy border-slate-400',
  warning: 'bg-slate-50 text-slate-800 border-slate-400',
  danger: 'bg-slate-900 text-white border-slate-900',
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
