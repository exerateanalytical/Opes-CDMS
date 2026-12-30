/**
 * @module components/workspace/MobileBottomNav
 *
 * Role-aware fixed mobile navigation bar for OPES CDMS (< 1024px viewports).
 * Surfaces the highest-frequency bedside workflows (Home, Inpatient Ward Hub,
 * center OCR Scan, Patients, Records) cleanly within the thumb zone.
 */
import {
  BedDouble,
  Briefcase,
  CheckSquare,
  ClipboardList,
  FolderOpen,
  LayoutDashboard,
  ScanText,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {useLanguage} from '../../contexts/LanguageContext.tsx';
import type {AppRoute} from '../../lib/workspace-helpers.ts';

export interface MobileBottomNavProps {
  role: string;
  route: AppRoute;
  hasActiveDocument: boolean;
  queuePendingCount?: number;
  onSelectRoute: (route: AppRoute) => void;
  onOpenTemplates: () => void;
  onOpenOcrScanner?: () => void;
}

/** Fixed native-feel thumb-zone mobile navigation bar. */
export function MobileBottomNav({
  role,
  route,
  hasActiveDocument,
  queuePendingCount = 0,
  onSelectRoute,
  onOpenTemplates,
  onOpenOcrScanner,
}: MobileBottomNavProps) {
  const {t} = useLanguage();
  const roleUpper = role.toUpperCase();

  type TabItem = {
    key: string;
    label: string;
    icon: typeof LayoutDashboard;
    active: boolean;
    badge?: number;
    accent?: boolean;
    onClick: () => void;
  };

  const tabs: TabItem[] =
    roleUpper === 'ADMIN'
      ? [
          {
            key: 'admin-panel',
            label: t('ws.tabAdmin'),
            icon: ShieldCheck,
            active: route === 'admin-panel',
            onClick: () => onSelectRoute('admin-panel'),
          },
          {
            key: 'ward-ops',
            label: 'Ward Hub',
            icon: BedDouble,
            active: route === 'ward-ops',
            onClick: () => onSelectRoute('ward-ops'),
          },
          {
            key: 'templates',
            label: t('ws.tabForms'),
            icon: ClipboardList,
            active: route === 'templates' || (route === 'editor' && !hasActiveDocument),
            onClick: onOpenTemplates,
          },
          {
            key: 'records',
            label: t('ws.tabRecords'),
            icon: FolderOpen,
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
              active: route === 'ops-hub',
              onClick: () => onSelectRoute('ops-hub'),
            },
            {
              key: 'queue',
              label: t('ws.tabQueue'),
              icon: CheckSquare,
              active: route === 'queue',
              badge: queuePendingCount,
              onClick: () => onSelectRoute('queue'),
            },
            {
              key: 'templates',
              label: t('ws.tabForms'),
              icon: ClipboardList,
              active: route === 'templates' || (route === 'editor' && !hasActiveDocument),
              onClick: onOpenTemplates,
            },
            {
              key: 'records',
              label: t('ws.tabRecords'),
              icon: FolderOpen,
              active: route === 'records' || (route === 'editor' && hasActiveDocument),
              onClick: () => onSelectRoute('records'),
            },
          ]
        : [
            {
              key: 'dashboard',
              label: t('ws.tabHome'),
              icon: LayoutDashboard,
              active: route === 'dashboard',
              onClick: () => onSelectRoute('dashboard'),
            },
            {
              key: 'ward-ops',
              label: 'Ward Hub',
              icon: BedDouble,
              active: route === 'ward-ops',
              onClick: () => onSelectRoute('ward-ops'),
            },
            {
              key: 'patients',
              label: t('ws.tabPatients'),
              icon: Users,
              active: route === 'patients',
              onClick: () => onSelectRoute('patients'),
            },
            {
              key: 'records',
              label: t('ws.tabRecords'),
              icon: FolderOpen,
              active: route === 'records' || (route === 'editor' && hasActiveDocument),
              onClick: () => onSelectRoute('records'),
            },
          ];

  const finalTabs: TabItem[] = onOpenOcrScanner
    ? [
        tabs[0],
        tabs[1],
        {
          key: 'ocr-scan',
          label: 'Scan OCR',
          icon: ScanText,
          active: false,
          accent: true,
          onClick: onOpenOcrScanner,
        },
        tabs[2],
        tabs[3],
      ]
    : tabs;

  return (
    <nav
      aria-label="Mobile workspace navigation"
      className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 safe-pb"
    >
      <div className={`grid ${finalTabs.length === 5 ? 'grid-cols-5' : 'grid-cols-4'} h-[58px] px-1`}>
        {finalTabs.map((tab) => {
          const Icon = tab.icon;
          const badgeCount = tab.badge ?? 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={tab.onClick}
              aria-current={tab.active ? 'page' : undefined}
              className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 px-1 transition-transform duration-150 active:scale-[0.95] cursor-pointer min-w-0 ${
                tab.accent
                  ? 'text-navy font-semibold'
                  : tab.active
                    ? 'text-navy font-semibold'
                    : 'text-slate-500 font-medium'
              }`}
            >
              <span
                className={`relative inline-flex items-center justify-center w-11 h-7 rounded-md transition-colors duration-150 ${
                  tab.accent
                    ? 'bg-navy text-white'
                    : tab.active
                      ? 'bg-slate-100'
                      : 'bg-transparent'
                }`}
              >
                <Icon
                  className={`w-[19px] h-[19px] shrink-0 ${
                    tab.accent ? 'text-white' : tab.active ? 'text-navy' : 'text-slate-500'
                  }`}
                  strokeWidth={tab.active || tab.accent ? 2.15 : 1.75}
                />
                {badgeCount > 0 && (
                  <span className="absolute -top-1 -end-1 min-w-[16px] h-[16px] px-1 rounded-full bg-navy text-white text-[10px] leading-none font-mono font-bold tabular-nums flex items-center justify-center">
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </span>
              <span className="mobile-tab-caption max-w-full truncate whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
