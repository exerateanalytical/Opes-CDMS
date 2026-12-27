/**
 * @module components/workspace/MobileBottomNav
 *
 * Role-aware 4-tab fixed mobile navigation bar for OPES CDMS (< 1024px viewports).
 * Adapts tabs cleanly for Administrators, Hospital Operations staff, and Clinicians.
 */
import {
  Briefcase,
  CheckSquare,
  ClipboardList,
  FolderOpen,
  LayoutDashboard,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {useLanguage} from '../../contexts/LanguageContext.tsx';
import type {AppRoute} from '../../lib/workspace-helpers.ts';

export interface MobileBottomNavProps {
  role: string;
  route: AppRoute;
  hasActiveDocument: boolean;
  onSelectRoute: (route: AppRoute) => void;
  onOpenTemplates: () => void;
}

/** Fixed 4-tab mobile navigation bar extracted from App.tsx. */
export function MobileBottomNav({
  role,
  route,
  hasActiveDocument,
  onSelectRoute,
  onOpenTemplates,
}: MobileBottomNavProps) {
  const {t} = useLanguage();
  const roleUpper = role.toUpperCase();

  const tabs =
    roleUpper === 'ADMIN'
      ? [
          {
            key: 'admin-panel',
            label: t('ws.tabAdmin'),
            icon: ShieldCheck,
            activeColor: 'text-rose-600',
            active: route === 'admin-panel',
            onClick: () => onSelectRoute('admin-panel'),
          },
          {
            key: 'dashboard',
            label: t('ws.tabHome'),
            icon: LayoutDashboard,
            activeColor: 'text-blue-600',
            active: route === 'dashboard',
            onClick: () => onSelectRoute('dashboard'),
          },
          {
            key: 'templates',
            label: t('ws.tabForms'),
            icon: ClipboardList,
            activeColor: 'text-indigo-600',
            active: route === 'templates' || (route === 'editor' && !hasActiveDocument),
            onClick: onOpenTemplates,
          },
          {
            key: 'records',
            label: t('ws.tabRecords'),
            icon: FolderOpen,
            activeColor: 'text-emerald-600',
            active: route === 'records' || (route === 'editor' && hasActiveDocument),
            onClick: () => onSelectRoute('records'),
          },
        ]
      : roleUpper === 'EXECUTIVE' ||
          roleUpper === 'FINANCE_OFFICER' ||
          roleUpper === 'HR_MANAGER' ||
          roleUpper === 'PROCUREMENT_MANAGER' ||
          roleUpper === 'CASHIER'
        ? [
            {
              key: 'ops-hub',
              label: t('ws.tabOps'),
              icon: Briefcase,
              activeColor: 'text-amber-600',
              active: route === 'ops-hub',
              onClick: () => onSelectRoute('ops-hub'),
            },
            {
              key: 'queue',
              label: t('ws.tabQueue'),
              icon: CheckSquare,
              activeColor: 'text-emerald-600',
              active: route === 'queue',
              onClick: () => onSelectRoute('queue'),
            },
            {
              key: 'templates',
              label: t('ws.tabForms'),
              icon: ClipboardList,
              activeColor: 'text-indigo-600',
              active: route === 'templates' || (route === 'editor' && !hasActiveDocument),
              onClick: onOpenTemplates,
            },
            {
              key: 'records',
              label: t('ws.tabRecords'),
              icon: FolderOpen,
              activeColor: 'text-blue-600',
              active: route === 'records' || (route === 'editor' && hasActiveDocument),
              onClick: () => onSelectRoute('records'),
            },
          ]
        : [
            {
              key: 'dashboard',
              label: t('ws.tabHome'),
              icon: LayoutDashboard,
              activeColor: 'text-blue-600',
              active: route === 'dashboard',
              onClick: () => onSelectRoute('dashboard'),
            },
            {
              key: 'templates',
              label: t('ws.tabForms'),
              icon: ClipboardList,
              activeColor: 'text-indigo-600',
              active: route === 'templates' || (route === 'editor' && !hasActiveDocument),
              onClick: onOpenTemplates,
            },
            {
              key: 'patients',
              label: t('ws.tabPatients'),
              icon: Users,
              activeColor: 'text-teal-600',
              active: route === 'patients',
              onClick: () => onSelectRoute('patients'),
            },
            {
              key: 'records',
              label: t('ws.tabRecords'),
              icon: FolderOpen,
              activeColor: 'text-emerald-600',
              active: route === 'records' || (route === 'editor' && hasActiveDocument),
              onClick: () => onSelectRoute('records'),
            },
          ];

  return (
    <nav
      aria-label="Mobile workspace navigation"
      className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 glass-chrome border-t border-slate-200 grid grid-cols-4 pb-[env(safe-area-inset-bottom)]"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={tab.onClick}
            className={`relative h-14 flex flex-col items-center justify-center gap-1 px-1 text-xs transition-colors cursor-pointer min-w-0 ${
              tab.active ? 'text-navy font-semibold' : 'text-slate-500 font-medium'
            }`}
          >
            {tab.active && (
              <span className="absolute top-0 inset-x-4 h-0.5 bg-navy" aria-hidden="true" />
            )}
            <Icon className={`w-5 h-5 shrink-0 ${tab.active ? tab.activeColor : 'text-slate-500'}`} />
            <span className="leading-none max-w-full truncate">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
