/**
 * @module components/ui/Button
 *
 * Canonical enterprise button primitive for OPES CDMS.
 * Standardizes focus-visible rings, disabled/loading states, and palette tokens
 * (`navy`, `teal-clinical`, `slate`, `red`) across all clinical and admin views.
 */
import type {ButtonHTMLAttributes, ReactNode} from 'react';
import {Loader2} from 'lucide-react';

export type ButtonVariant = 'primary' | 'clinical' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual emphasis variant adhering to the OPES CDMS design tokens. */
  variant?: ButtonVariant;
  /** Vertical/horizontal sizing scale. */
  size?: ButtonSize;
  /** Shows an inline spinner and disables interaction while an async action runs. */
  loading?: boolean;
  /** Optional leading icon element. */
  leftIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-navy text-white hover:bg-navy-hover border border-navy shadow-xs focus-visible:ring-navy/40',
  clinical:
    'bg-teal-clinical text-white hover:bg-teal-clinical-hover border border-teal-clinical shadow-xs focus-visible:ring-teal-clinical/40',
  secondary:
    'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200 shadow-xs focus-visible:ring-slate-400/40',
  ghost:
    'bg-transparent text-slate-600 hover:bg-slate-100 hover:text-navy border border-transparent focus-visible:ring-slate-400/40',
  danger:
    'bg-red-600 text-white hover:bg-red-700 border border-red-600 shadow-xs focus-visible:ring-red-500/40',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-2.5 py-1.5 text-xs gap-1.5 rounded-md',
  md: 'px-3.5 py-2 text-sm gap-2 rounded-lg',
  lg: 'px-5 py-2.5 text-sm gap-2 rounded-lg',
};

/** Accessible, token-aligned button component. */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={[
        'inline-flex items-center justify-center font-medium transition-colors cursor-pointer',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : leftIcon}
      {children}
    </button>
  );
}
