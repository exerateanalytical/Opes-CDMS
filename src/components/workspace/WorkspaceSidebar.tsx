/**
 * @module components/workspace/WorkspaceSidebar
 *
 * Collapsible, role-aware desktop navigation sidebar for OPES CDMS.
 * Organizes all workspace destinations into 5 logical domain accordions,
 * eliminates duplicate footer API/marketing buttons, and keeps catalog drill-in
 * cleanly tucked under Browse Library.
 */
import {BookOpen, ChevronDown, ChevronRight, Compass, Info, KeyRound, LogOut} from 'lucide-react';
import {useLanguage} from '../../contexts/LanguageContext.tsx';
import {
  getInitials,
  type AppRoute,
  type LifecycleNavGroup,
  type LifecycleNavItem,
  type NavGroupKey,
} from '../../lib/workspace-helpers.ts';
import type {HospitalBranding} from '../../shared/types.ts';
import {HospitalSeal} from '../HospitalSeal.tsx';
import {OpesBrandLockup} from '../OpesBrandMark.tsx';
import {PWAInstallButton} from '../PWAInstallButton.tsx';
import {
  SidebarCatalogDrillPanel,
  SidebarCatalogTriggers,
  type CatalogFilterProps,
} from './SidebarCatalogFilters.tsx';

export interface WorkspaceSidebarProps {
  branding: HospitalBranding;
  sidebarCollapsed: boolean;
  lifecycleNavGroups: LifecycleNavGroup[];
  openGroups: Record<NavGroupKey, boolean>;
  onToggleGroup: (key: NavGroupKey) => void;
  isNavItemActive: (item: LifecycleNavItem) => boolean;
  onNavItemClick: (item: LifecycleNavItem) => void;
  queuePendingCount: number;
  route: AppRoute;
  onOpenAccount: () => void;
  displayName: string;
  userEmail: string;
  roleLabel?: string;
  onOpenPinSwitch: () => void;
  onSignOut: () => void;
  catalogFilter: CatalogFilterProps;
  onExpandSidebar: () => void;
  onOpenDocs?: () => void;
  onOpenHowTo?: () => void;
  onOpenAbout?: () => void;
  roleFilterActive?: boolean;
  onToggleRoleFilter?: () => void;
}

/** Desktop role-aware sidebar component with 5 grouped domain sections. */
export function WorkspaceSidebar({
  branding,
  sidebarCollapsed,
  lifecycleNavGroups,
  openGroups,
  onToggleGroup,
  isNavItemActive,
  onNavItemClick,
  queuePendingCount,
  route,
  onOpenAccount,
  displayName,
  userEmail,
  roleLabel,
  onOpenPinSwitch,
  onSignOut,
  catalogFilter,
  onExpandSidebar,
  onOpenDocs,
  onOpenHowTo,
  onOpenAbout,
  roleFilterActive,
  onToggleRoleFilter,
}: WorkspaceSidebarProps) {
  const {t} = useLanguage();
  const showDrillPanel = !sidebarCollapsed && catalogFilter.panel !== null;

  return (
    <aside
      className={`no-print hidden lg:flex lg:flex-col shrink-0 glass-chrome border-e border-slate-200 sticky top-0 h-screen transition-[width] duration-150 ${
        sidebarCollapsed ? 'lg:w-[68px]' : 'lg:w-64 xl:w-[268px]'
      }`}
    >
      {/* Brand Header */}
      <div
        className={`h-14 flex items-center border-b border-slate-200 shrink-0 ${
          sidebarCollapsed ? 'justify-center px-2' : 'px-4 gap-2.5'
        }`}
      >
        {sidebarCollapsed ? (
          <HospitalSeal size={34} src={branding.logoDataUrl} alt={branding.hospitalName} />
        ) : branding.hospitalName === 'OPES CDMS' && !branding.logoDataUrl ? (
          <OpesBrandLockup markSize={34} />
        ) : (
          <>
            <HospitalSeal size={32} src={branding.logoDataUrl} alt={branding.hospitalName} />
            <span className="font-display text-sm font-bold tracking-tight text-navy truncate">
              {branding.hospitalName}
            </span>
          </>
        )}
      </div>

      {/* Main Grouped Navigation */}
      {showDrillPanel ? (
        <SidebarCatalogDrillPanel catalog={catalogFilter} />
      ) : (
        <nav
          className={`flex-1 py-3 space-y-3 overflow-y-auto ${sidebarCollapsed ? 'px-2' : 'px-3'}`}
          aria-label="Workspace navigation"
        >
          {!sidebarCollapsed && onToggleRoleFilter && (
            <button
              type="button"
              onClick={onToggleRoleFilter}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-xs font-medium rounded-md border border-slate-200 bg-slate-50 text-slate-700 hover:text-navy hover:border-navy transition-colors cursor-pointer"
            >
              <span className="truncate font-semibold text-navy">
                {roleFilterActive ? `${roleLabel || 'Role'} Focus` : 'All Hospital Modules'}
              </span>
              <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                {roleFilterActive ? 'Show all' : 'Focus'}
              </span>
            </button>
          )}
          {lifecycleNavGroups.map((group, groupIndex) => {
            const hasActiveChild = group.items.some((item) => isNavItemActive(item));
            const isOpen =
              !group.collapsible || sidebarCollapsed || openGroups[group.key];
            return (
              <div key={group.key}>
                <div
                  className={`space-y-0.5 ${
                    groupIndex > 0 && !sidebarCollapsed ? 'pt-2.5 border-t border-slate-100' : ''
                  }`}
                >
                  {!sidebarCollapsed &&
                    (group.collapsible ? (
                      <button
                        type="button"
                        onClick={() => onToggleGroup(group.key)}
                        aria-expanded={isOpen}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          hasActiveChild
                            ? 'text-navy'
                            : 'text-slate-500 hover:text-navy'
                        }`}
                      >
                        <span className="truncate">{group.stage}</span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <span className="font-mono text-[11px] tabular-nums text-slate-400">
                            {group.items.length}
                          </span>
                          {isOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 rtl:rotate-180" />
                          )}
                        </span>
                      </button>
                    ) : (
                      <div className="px-2.5 pb-1 text-xs font-semibold text-slate-500">
                        {group.stage}
                      </div>
                    ))}
                  {sidebarCollapsed && groupIndex > 0 && (
                    <div className="my-2 border-t border-slate-100" aria-hidden="true" />
                  )}
                  {isOpen &&
                    group.items.map((item) => {
                      const Icon = item.icon;
                      const active = isNavItemActive(item);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => onNavItemClick(item)}
                          title={sidebarCollapsed ? item.label : undefined}
                          aria-label={sidebarCollapsed ? item.label : undefined}
                          className={`relative w-full flex items-center rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            sidebarCollapsed
                              ? 'justify-center p-2.5'
                              : 'gap-2.5 px-2.5 py-2 text-sm font-medium'
                          } ${
                            active
                              ? 'bg-navy text-white'
                              : 'text-slate-700 hover:bg-slate-100 hover:text-navy'
                          }`}
                        >
                          <Icon
                            className={`w-[18px] h-[18px] shrink-0 ${
                              active ? 'text-white' : 'text-slate-600'
                            }`}
                          />
                          {!sidebarCollapsed && (
                            <>
                              <span className="flex-1 text-start truncate">{item.label}</span>
                              {typeof item.badgeCount === 'number' && (
                                <span
                                  className={`text-xs font-mono tabular-nums ${
                                    active ? 'text-slate-200' : 'text-slate-500'
                                  }`}
                                >
                                  {item.badgeCount.toLocaleString()}
                                </span>
                              )}
                            </>
                          )}
                          {sidebarCollapsed && item.key === 'queue' && queuePendingCount > 0 && (
                            <span
                              className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-navy"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                </div>
                {groupIndex === 0 && (
                  <div className="mt-2.5">
                    <SidebarCatalogTriggers
                      catalog={catalogFilter}
                      collapsed={sidebarCollapsed}
                      onExpandAndOpen={(panel) => {
                        if (sidebarCollapsed) onExpandSidebar();
                        catalogFilter.onChangePanel(panel);
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      )}

      {/* Quiet Staff Footer (zero duplicate API/marketing buttons) */}
      <div className="p-3 border-t border-slate-200 space-y-2 shrink-0 bg-slate-50/40">
        {!sidebarCollapsed && (onOpenDocs || onOpenHowTo || onOpenAbout) && (
          <div className="flex items-center gap-2 px-1.5 pb-1 text-xs text-slate-500 flex-wrap">
            {onOpenDocs && (
              <button
                type="button"
                onClick={onOpenDocs}
                className="inline-flex items-center gap-1 hover:text-navy transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Docs</span>
              </button>
            )}
            {onOpenDocs && onOpenHowTo && <span aria-hidden="true">·</span>}
            {onOpenHowTo && (
              <button
                type="button"
                onClick={onOpenHowTo}
                className="inline-flex items-center gap-1 hover:text-navy transition-colors cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span>SOPs</span>
              </button>
            )}
            {(onOpenDocs || onOpenHowTo) && onOpenAbout && <span aria-hidden="true">·</span>}
            {onOpenAbout && (
              <button
                type="button"
                onClick={onOpenAbout}
                className={`inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  route === 'about' ? 'text-navy font-semibold' : 'hover:text-navy'
                }`}
              >
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>About</span>
              </button>
            )}
          </div>
        )}

        {!sidebarCollapsed && <PWAInstallButton />}

        <button
          type="button"
          onClick={onOpenAccount}
          title={sidebarCollapsed ? `${displayName} · ${t('ws.navAccount')}` : t('ws.navAccount')}
          className={`w-full flex items-center rounded-md text-start transition-colors cursor-pointer ${
            sidebarCollapsed ? 'justify-center p-1' : 'gap-2.5 p-1.5'
          } ${route === 'account' ? 'bg-slate-200/60' : 'hover:bg-slate-100'}`}
        >
          <div className="w-8 h-8 rounded-md bg-navy text-white text-xs font-semibold flex items-center justify-center shrink-0">
            {getInitials(displayName)}
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-900 truncate">{displayName}</div>
              <div className="text-xs text-slate-500 truncate">
                {roleLabel ? `${roleLabel} · ${userEmail}` : userEmail}
              </div>
            </div>
          )}
        </button>

        <div className={`flex ${sidebarCollapsed ? 'flex-col gap-1.5' : 'items-center gap-1.5'}`}>
          <button
            type="button"
            onClick={onOpenPinSwitch}
            title={t('ws.wardPinTitle')}
            aria-label={t('ws.wardPin')}
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-navy hover:text-navy transition-colors cursor-pointer ${
              sidebarCollapsed ? 'w-full px-2' : 'flex-1 px-2.5'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0 text-slate-500" />
            {!sidebarCollapsed && <span className="truncate">{t('ws.wardPin')}</span>}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            title={t('ws.signOut')}
            aria-label={t('ws.signOut')}
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-navy hover:text-navy transition-colors cursor-pointer ${
              sidebarCollapsed ? 'w-full px-2' : 'flex-1 px-2.5'
            }`}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span className="truncate">{t('ws.signOut')}</span>}
          </button>
        </div>
      </div>
    </aside>
  );
}
