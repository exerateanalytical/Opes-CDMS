/**
 * @module components/workspace/WorkspaceSidebar
 *
 * Collapsible, role-aware desktop navigation sidebar for OPES CDMS.
 * Renders hospital branding, grouped document-lifecycle navigation items,
 * PWA install prompt, staff profile shortcut, Ward PIN switch, and Sign Out.
 */
import {BookOpen, ChevronDown, ChevronRight, Code2, Compass, KeyRound, LogOut} from 'lucide-react';
import {useLanguage} from '../../contexts/LanguageContext.tsx';
import {
  getInitials,
  type AppRoute,
  type LifecycleNavGroup,
  type LifecycleNavItem,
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
  navToolsOpen: boolean;
  navAdminOpen: boolean;
  onToggleTools: () => void;
  onToggleAdmin: () => void;
  isNavItemActive: (item: LifecycleNavItem) => boolean;
  onNavItemClick: (item: LifecycleNavItem) => void;
  queuePendingCount: number;
  route: AppRoute;
  onOpenAccount: () => void;
  displayName: string;
  userEmail: string;
  onOpenPinSwitch: () => void;
  onSignOut: () => void;
  catalogFilter: CatalogFilterProps;
  onExpandSidebar: () => void;
  onOpenDocs?: () => void;
  onOpenHowTo?: () => void;
  onOpenApi?: () => void;
}

/** Desktop role-aware sidebar component extracted from App.tsx. */
export function WorkspaceSidebar({
  branding,
  sidebarCollapsed,
  lifecycleNavGroups,
  navToolsOpen,
  navAdminOpen,
  onToggleTools,
  onToggleAdmin,
  isNavItemActive,
  onNavItemClick,
  queuePendingCount,
  route,
  onOpenAccount,
  displayName,
  userEmail,
  onOpenPinSwitch,
  onSignOut,
  catalogFilter,
  onExpandSidebar,
  onOpenDocs,
  onOpenHowTo,
  onOpenApi,
}: WorkspaceSidebarProps) {
  const {t} = useLanguage();
  const showDrillPanel = !sidebarCollapsed && catalogFilter.panel !== null;

  return (
    <aside
      className={`no-print hidden lg:flex lg:flex-col shrink-0 glass-chrome border-e border-slate-200 sticky top-0 h-screen transition-[width] duration-150 ${
        sidebarCollapsed ? 'lg:w-[68px]' : 'lg:w-64 xl:w-72'
      }`}
    >
      <div
        className={`h-14 flex items-center border-b border-slate-200 shrink-0 ${
          sidebarCollapsed ? 'justify-center px-2' : 'px-4 gap-2.5'
        }`}
      >
        {sidebarCollapsed ? (
          <HospitalSeal size={30} src={branding.logoDataUrl} alt={branding.hospitalName} />
        ) : branding.hospitalName === 'OPES CDMS' && !branding.logoDataUrl ? (
          <OpesBrandLockup markSize={28} />
        ) : (
          <>
            <HospitalSeal size={30} src={branding.logoDataUrl} alt={branding.hospitalName} />
            <span className="font-display text-sm font-bold tracking-tight text-navy-hover truncate">
              {branding.hospitalName}
            </span>
          </>
        )}
      </div>

      {showDrillPanel ? (
        <SidebarCatalogDrillPanel catalog={catalogFilter} />
      ) : (
        <nav
          className={`flex-1 py-3 space-y-4 overflow-y-auto ${sidebarCollapsed ? 'px-2' : 'px-3'}`}
          aria-label="Workspace navigation"
        >
          {lifecycleNavGroups.map((group) => {
            const isOpen =
              !group.collapsible ||
              sidebarCollapsed ||
              (group.key === 'tools' ? navToolsOpen : navAdminOpen);
            const toggleGroup = () => {
              if (group.key === 'tools') onToggleTools();
              else if (group.key === 'admin') onToggleAdmin();
            };
            return (
              <div key={group.key}>
                <div
                  className={`space-y-0.5 ${
                    group.key !== 'primary' && !sidebarCollapsed ? 'pt-3 border-t border-slate-100' : ''
                  }`}
                >
                  {!sidebarCollapsed &&
                    (group.collapsible ? (
                      <button
                        type="button"
                        onClick={toggleGroup}
                        aria-expanded={isOpen}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-1 text-xs font-semibold text-slate-500 hover:text-navy rounded-md transition-colors cursor-pointer"
                      >
                        <span className="truncate">{group.stage}</span>
                        {isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400 rtl:rotate-180" />
                        )}
                      </button>
                    ) : (
                      <div className="px-2.5 pb-1 text-xs font-semibold text-slate-500">
                        {group.stage}
                      </div>
                    ))}
                  {sidebarCollapsed && group.key !== 'primary' && (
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
                              active ? 'text-white' : item.iconColor || 'text-blue-600'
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
                              className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-rose-500"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                </div>
                {group.key === 'primary' && (
                  <div className="mt-3">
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

      <div className="p-3 border-t border-slate-200 space-y-2 shrink-0">
        {(onOpenDocs || onOpenHowTo || onOpenApi) && (
          <div className={`flex ${sidebarCollapsed ? 'flex-col gap-1.5' : 'items-center gap-1.5'}`}>
            {onOpenApi && (
              <button
                type="button"
                onClick={onOpenApi}
                title="EMR / IHIS Clinical Forms API"
                aria-label="EMR / IHIS Clinical Forms API"
                className={`flex items-center justify-center rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                  route === 'api'
                    ? 'border-navy bg-navy text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-navy'
                } ${
                  sidebarCollapsed ? 'w-full p-2' : 'flex-1 gap-1.5 px-2 py-1.5 text-xs font-semibold'
                }`}
              >
                <Code2 className={`w-3.5 h-3.5 shrink-0 ${route === 'api' ? 'text-white' : 'text-cyan-700'}`} />
                {!sidebarCollapsed && <span className="truncate">API</span>}
              </button>
            )}
            {onOpenDocs && (
              <button
                type="button"
                onClick={onOpenDocs}
                title="Documentation Portal (12 Chapters)"
                aria-label="Documentation Portal"
                className={`flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-navy transition-colors whitespace-nowrap cursor-pointer ${
                  sidebarCollapsed ? 'w-full p-2' : 'flex-1 gap-1.5 px-2 py-1.5 text-xs font-semibold'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0 text-teal-700" />
                {!sidebarCollapsed && <span className="truncate">Docs</span>}
              </button>
            )}
            {onOpenHowTo && (
              <button
                type="button"
                onClick={onOpenHowTo}
                title="How-To Playbooks (16 SOPs)"
                aria-label="How-To Playbooks"
                className={`flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-navy transition-colors whitespace-nowrap cursor-pointer ${
                  sidebarCollapsed ? 'w-full p-2' : 'flex-1 gap-1.5 px-2 py-1.5 text-xs font-semibold'
                }`}
              >
                <Compass className="w-3.5 h-3.5 shrink-0 text-sky-700" />
                {!sidebarCollapsed && <span className="truncate">How-To</span>}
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
          } ${route === 'account' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}
        >
          <div className="w-8 h-8 rounded-full bg-navy text-white text-xs font-semibold flex items-center justify-center shrink-0">
            {getInitials(displayName)}
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-900 truncate">{displayName}</div>
              <div className="text-xs text-slate-500 truncate">{userEmail}</div>
            </div>
          )}
        </button>

        <div className={`flex ${sidebarCollapsed ? 'flex-col gap-1.5' : 'items-center gap-1.5'}`}>
          <button
            type="button"
            onClick={onOpenPinSwitch}
            title={t('ws.wardPinTitle')}
            aria-label={t('ws.wardPin')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-navy transition-colors cursor-pointer ${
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
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-navy transition-colors cursor-pointer ${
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
