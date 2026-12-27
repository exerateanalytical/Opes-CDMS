/**
 * @module components/ui/Card
 *
 * Enterprise surface container primitives (`Card`, `CardHeader`, `CardBody`)
 * ensuring uniform border radius, hairline borders, and responsive padding.
 */
import type {HTMLAttributes, ReactNode} from 'react';

/** Elevated flat hairline card container matching the clinical SaaS canvas. */
export function Card({className = '', children, ...rest}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={[
        'bg-white border border-slate-200/90 rounded-xl shadow-[inset_0_1px_0_#fff,0_1px_2px_rgba(15,41,66,0.03),0_8px_22px_-14px_rgba(15,41,66,0.08)]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </div>
  );
}

export interface CardHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}

/** Standardized card header with title, optional subtitle, and responsive action slot. */
export function CardHeader({title, subtitle, action, className = ''}: CardHeaderProps) {
  return (
    <div
      className={[
        'px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="min-w-0">
        <h3 className="text-sm sm:text-base font-semibold text-navy truncate">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}

/** Standard card body padding wrapper. */
export function CardBody({className = '', children, ...rest}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={['p-4 sm:p-5', className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </div>
  );
}
