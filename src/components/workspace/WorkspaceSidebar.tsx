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
      className={`no-print hidden lg:flex lg:flex-col shrink-0 bg-[#0C2135] text-[#B6C5D6] border-e border-[#091A2A] sticky top-0 h-screen transition-[width] duration-150 ${
        sidebarCollapsed ? 'lg:w-[70px]' : 'lg:w-[244px]'
      }`}
    >
      {/* Brand Header */}
      <div
        className={`h-14 flex items-center border-b border-white/[0.08] shrink-0 ${
          sidebarCollapsed ? 'justify-center px-2' : 'px-4 gap-2.5'
        }`}
      >
        {sidebarCollapsed ? (
          <HospitalSeal size={32} src={branding.logoDataUrl} alt={branding.hospitalName} />
        ) : branding.hospitalName === 'OPES CDMS' && !branding.logoDataUrl ? (
          <OpesBrandLockup markSize={30} inverted />
        ) : (
          <>
            <HospitalSeal size={30} src={branding.logoDataUrl} alt={branding.hospitalName} />
            <span className="font-display text-sm font-bold tracking-tight text-white truncate">
              {branding.hospitalName}
            </span>
          </>
        )}
      </div>

      {/* Main Grouped Navigation */}
      {showDrillPanel ? (
        <SidebarCatalogDrillPanel catalog={catalogFilter} dark />
      ) : (
        <nav
          className={`flex-1 py-3 space-y-2.5 overflow-y-auto ${sidebarCollapsed ? 'px-2' : 'px-2.5'}`}
          aria-label="Workspace navigation"
        >
          {lifecycleNavGroups.map((group, groupIndex) => {
            const hasActiveChild = group.items.some((item) => isNavItemActive(item));
            const isOpen =
              !group.collapsible || sidebarCollapsed || openGroups[group.key];
            return (
              <div key={group.key}>
                <div
                  className={`space-y-0.5 ${
                    groupIndex > 0 && !sidebarCollapsed ? 'pt-2.5 border-t border-white/[0.07]' : ''
                  }`}
                >
                  {!sidebarCollapsed &&
                    (group.collapsible ? (
                      <button
                        type="button"
                        onClick={() => onToggleGroup(group.key)}
                        aria-expanded={isOpen}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] rounded-md transition-colors cursor-pointer ${
                          hasActiveChild
                            ? 'text-[#DCE6F1]'
                            : 'text-[#6B849F] hover:text-white'
                        }`}
                      >
                        <span className="truncate">{group.stage}</span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <span className="text-[11px] tabular-nums text-[#6B849F]">
                            {group.items.length}
                          </span>
                          {isOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 text-[#6B849F]" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-[#6B849F] rtl:rotate-180" />
                          )}
                        </span>
                      </button>
                    ) : (
                      <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B849F]">
                        {group.stage}
                      </div>
                    ))}
                  {sidebarCollapsed && groupIndex > 0 && (
                    <div className="my-2 border-t border-white/[0.07]" aria-hidden="true" />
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
                              : 'gap-3 px-3 min-h-[40px] text-[14px] font-medium'
                          } ${
                            active
                              ? 'bg-[#1E3449] text-white font-semibold border border-white/[0.12]'
                              : 'text-[#B6C5D6] border border-transparent hover:bg-white/[0.06] hover:text-white'
                          }`}
                        >
                          <Icon
                            className={`w-[18px] h-[18px] shrink-0 stroke-[1.65] ${
                              active ? 'text-white' : 'text-[#8FA5BC]'
                            }`}
                          />
                          {!sidebarCollapsed && (
                            <>
                              <span className="flex-1 text-start truncate">{item.label}</span>
                              {typeof item.badgeCount === 'number' && (
                                <span
                                  className={`text-[11.5px] tabular-nums px-1.5 py-0.5 rounded ${
                                    active
                                      ? 'bg-white/[0.14] text-white'
                                      : 'bg-white/[0.07] text-[#93ABC3]'
                                  }`}
                                >
                                  {item.badgeCount.toLocaleString()}
                                </span>
                              )}
                            </>
                          )}
                          {sidebarCollapsed && item.key === 'queue' && queuePendingCount > 0 && (
                            <span
                              className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-white"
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
                      dark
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
          {!sidebarCollapsed && onToggleRoleFilter && (
            <button
              type="button"
              onClick={onToggleRoleFilter}
              className="w-full mt-2 flex items-center justify-between gap-2 px-3 py-1.5 text-[11.5px] font-medium rounded-md border border-dashed border-white/[0.14] text-[#8FA5BC] hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
            >
              <span className="truncate">
                {roleFilterActive ? `${roleLabel || 'Role'} Focus` : 'All Hospital Modules'}
              </span>
              <span className="text-[11px] font-semibold text-[#B6C5D6] shrink-0">
                {roleFilterActive ? 'Show all' : 'Focus'}
              </span>
            </button>
          )}
        </nav>
      )}

      {/* Ultra-Slim Borderless Dark Footer */}
      <div className="p-3 border-t border-white/[0.08] space-y-2 shrink-0 bg-[#0A1D2F]">
        {!sidebarCollapsed && (onOpenDocs || onOpenHowTo || onOpenAbout) && (
          <div className="flex items-center gap-2 px-1 pb-0.5 text-[11.5px] text-[#7E97B1] flex-wrap">
            {onOpenDocs && (
              <button
                type="button"
                onClick={onOpenDocs}
                className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" strokeWidth={1.65} />
                <span>Docs</span>
              </button>
            )}
            {onOpenDocs && onOpenHowTo && <span aria-hidden="true">·</span>}
            {onOpenHowTo && (
              <button
                type="button"
                onClick={onOpenHowTo}
                className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5 shrink-0" strokeWidth={1.65} />
                <span>SOPs</span>
              </button>
            )}
            {(onOpenDocs || onOpenHowTo) && onOpenAbout && <span aria-hidden="true">·</span>}
            {onOpenAbout && (
              <button
                type="button"
                onClick={onOpenAbout}
                className={`inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  route === 'about' ? 'text-white font-semibold' : 'hover:text-white'
                }`}
              >
                <Info className="w-3.5 h-3.5 shrink-0" strokeWidth={1.65} />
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
          } ${route === 'account' ? 'bg-[#1E3449]' : 'hover:bg-white/[0.06]'}`}
        >
          <div className="w-8 h-8 rounded-md bg-[#1E3449] border border-white/[0.14] text-white text-xs font-semibold flex items-center justify-center shrink-0">
            {getInitials(displayName)}
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-white truncate">{displayName}</div>
              <div className="text-[11px] text-[#7E97B1] truncate">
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
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md border border-white/[0.10] bg-[#162E46] text-[11.5px] font-semibold text-[#DCE6F1] hover:bg-[#1E3449] hover:text-white transition-colors cursor-pointer ${
              sidebarCollapsed ? 'w-full px-2' : 'flex-1 px-2.5'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0 text-[#93ABC3]" strokeWidth={1.65} />
            {!sidebarCollapsed && <span className="truncate">{t('ws.wardPin')}</span>}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            title={t('ws.signOut')}
            aria-label={t('ws.signOut')}
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md border border-white/[0.10] bg-[#162E46] text-[11.5px] font-semibold text-[#DCE6F1] hover:bg-[#1E3449] hover:text-white transition-colors cursor-pointer ${
              sidebarCollapsed ? 'w-full px-2' : 'flex-1 px-2.5'
            }`}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0 text-[#93ABC3]" strokeWidth={1.65} />
            {!sidebarCollapsed && <span className="truncate">{t('ws.signOut')}</span>}
          </button>
        </div>
      </div>
    </aside>
  );
}
