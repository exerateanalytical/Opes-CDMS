/**
 * @module components/workspace/MobileNavDrawer
 *
 * Grouped, searchable mobile hamburger navigation drawer for the authenticated
 * OPES CDMS workspace. Eliminates duplicate Home/API links and removes public
 * marketing/design links from the clinical staff shell.
 */
import {useMemo, useState} from 'react';
import {
  BookOpen,
  Building2,
  ChevronDown,
  ChevronRight,
  Compass,
  FilePlus2,
  KeyRound,
  LogOut,
  ScanText,
  Search,
  X,
} from 'lucide-react';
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

export interface MobileNavDrawerProps {
  open: boolean;
  onClose: () => void;
  branding: HospitalBranding;
  route: AppRoute;
  lifecycleNavGroups: LifecycleNavGroup[];
  openGroups: Record<NavGroupKey, boolean>;
  onToggleGroup: (key: NavGroupKey) => void;
  isNavItemActive: (item: LifecycleNavItem) => boolean;
  onNavItemClick: (item: LifecycleNavItem, closeMobile?: boolean) => void;
  catalogFilter: CatalogFilterProps;
  institutions: Array<{id: number; code: string; name: string; city: string; country: string; isActive: boolean}>;
  activeTenantId: number | null;
  onChangeTenantId: (nextId: number | null, chosenName?: string) => void;
  onOpenOcrScanner: () => void;
  onStartNewForm: () => void;
  onOpenDocs: () => void;
  onOpenHowTo: () => void;
  onOpenAccount: () => void;
  onOpenPinSwitch: () => void;
  onSignOut: () => void;
  displayName: string;
  userEmail: string;
  roleLabel?: string;
}

export function MobileNavDrawer({
  open,
  onClose,
  branding,
  route,
  lifecycleNavGroups,
  openGroups,
  onToggleGroup,
  isNavItemActive,
  onNavItemClick,
  catalogFilter,
  institutions,
  activeTenantId,
  onChangeTenantId,
  onOpenOcrScanner,
  onStartNewForm,
  onOpenDocs,
  onOpenHowTo,
  onOpenAccount,
  onOpenPinSwitch,
  onSignOut,
  displayName,
  userEmail,
  roleLabel,
}: MobileNavDrawerProps) {
  const {t: tUi} = useLanguage();
  const [menuQuery, setMenuQuery] = useState('');

  const filteredGroups = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    if (!q) return lifecycleNavGroups;
    return lifecycleNavGroups
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.key.toLowerCase().includes(q) ||
            (item.keywords?.toLowerCase().includes(q) ?? false) ||
            group.stage.toLowerCase().includes(q),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [lifecycleNavGroups, menuQuery]);

  if (!open) return null;

  const isSearching = menuQuery.trim().length > 0;

  return (
    <div className="no-print lg:hidden fixed inset-0 z-50 flex">
      <div
        className="fixed inset-0 bg-slate-900/40"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Workspace navigation menu"
        className="mobile-drawer-enter relative z-10 w-[min(88vw,344px)] bg-white h-full flex flex-col border-e border-slate-200"
      >
        {/* Top Brand Row */}
        <div className="safe-pt border-b border-slate-200 shrink-0">
          <div className="h-[54px] px-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {branding.hospitalName === 'OPES CDMS' && !branding.logoDataUrl ? (
                <OpesBrandLockup markSize={24} />
              ) : (
                <>
                  <HospitalSeal size={26} src={branding.logoDataUrl} alt={branding.hospitalName} />
                  <span className="font-display text-sm font-bold text-navy truncate">
                    {branding.hospitalName}
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation"
              className="inline-flex items-center justify-center w-10 h-10 -me-1.5 rounded-md text-slate-600 hover:bg-slate-100 active:scale-[0.95] transition-transform cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {catalogFilter.panel !== null ? (
          <SidebarCatalogDrillPanel
            catalog={catalogFilter}
            onAfterSelect={onClose}
          />
        ) : (
          <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 space-y-3">
            {/* Multi-Campus Selector */}
            {institutions.length >= 2 && (
              <label className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-700">
                <Building2 className="w-4 h-4 text-navy shrink-0" />
                <select
                  value={activeTenantId ?? ''}
                  onChange={(e) => {
                    const nextId = e.target.value ? Number(e.target.value) : null;
                    const chosen = institutions.find((i) => i.id === nextId);
                    onChangeTenantId(nextId, chosen?.name);
                  }}
                  className="flex-1 bg-transparent text-xs font-semibold text-navy focus:outline-none"
                >
                  <option value="">
                    {tUi('ws.campusAll')} ({institutions.length})
                  </option>
                  {institutions.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Quick Menu Filter */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={menuQuery}
                onChange={(e) => setMenuQuery(e.target.value)}
                placeholder="Filter menu (e.g. beds, eMAR, vault, billing)…"
                aria-label="Filter navigation menu"
                className="w-full h-10 ps-9 pe-8 rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-900 placeholder:text-slate-400 focus:border-navy focus:bg-white focus:outline-none"
              />
              {menuQuery && (
                <button
                  type="button"
                  onClick={() => setMenuQuery('')}
                  aria-label="Clear menu filter"
                  className="absolute end-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-navy cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* 2 Primary Bedside Actions */}
            {!isSearching && (
              <div className="grid grid-cols-2 gap-2 pb-2 border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenOcrScanner();
                  }}
                  className="min-h-[42px] flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover active:scale-[0.97] transition-transform cursor-pointer whitespace-nowrap"
                >
                  <ScanText className="w-4 h-4 text-white shrink-0" />
                  <span className="truncate">Scan OCR</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartNewForm();
                  }}
                  className="min-h-[42px] flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md border border-slate-300 bg-white text-navy text-xs font-semibold hover:border-navy active:scale-[0.97] transition-transform cursor-pointer whitespace-nowrap"
                >
                  <FilePlus2 className="w-4 h-4 text-navy shrink-0" />
                  <span className="truncate">{tUi('ws.newForm')}</span>
                </button>
              </div>
            )}

            {/* Grouped Collapsible Navigation Accordions */}
            {filteredGroups.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No navigation modules match &ldquo;{menuQuery}&rdquo;.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredGroups.map((group) => {
                  const hasActiveChild = group.items.some((item) => isNavItemActive(item));
                  const isOpen = isSearching || !group.collapsible || openGroups[group.key];
                  return (
                    <div
                      key={group.key}
                      className="rounded-md border border-slate-200/80 bg-white overflow-hidden"
                    >
                      {group.collapsible && !isSearching ? (
                        <button
                          type="button"
                          onClick={() => onToggleGroup(group.key)}
                          aria-expanded={isOpen}
                          className={`w-full min-h-[40px] flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                            hasActiveChild
                              ? 'bg-slate-50 text-navy'
                              : 'bg-slate-50/70 text-slate-600 hover:text-navy'
                          }`}
                        >
                          <span className="truncate">{group.stage}</span>
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            <span className="font-mono text-[11px] tabular-nums text-slate-400">
                              {group.items.length}
                            </span>
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4 text-slate-400" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180" />
                            )}
                          </span>
                        </button>
                      ) : (
                        <div className="px-3 py-2 bg-slate-50/70 flex items-center justify-between text-xs font-semibold text-slate-600 border-b border-slate-100">
                          <span className="truncate">{group.stage}</span>
                          <span className="font-mono text-[11px] tabular-nums text-slate-400">
                            {group.items.length}
                          </span>
                        </div>
                      )}

                      {isOpen && (
                        <div className="p-1.5 space-y-0.5">
                          {group.items.map((item) => {
                            const Icon = item.icon;
                            const active = isNavItemActive(item);
                            return (
                              <button
                                key={item.key}
                                type="button"
                                onClick={() => onNavItemClick(item, true)}
                                className={`w-full min-h-[42px] flex items-center gap-2.5 px-2.5 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-navy text-white'
                                    : 'text-slate-700 hover:bg-slate-100 hover:text-navy'
                                }`}
                              >
                                <Icon
                                  className={`w-[18px] h-[18px] shrink-0 ${
                                    active ? 'text-white' : item.iconColor || 'text-navy'
                                  }`}
                                />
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
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Catalog Drill-In Filters (Document Type / Department) */}
            {!isSearching && (
              <SidebarCatalogTriggers
                catalog={catalogFilter}
                onExpandAndOpen={(panel) => catalogFilter.onChangePanel(panel)}
              />
            )}

            {/* Quiet Help Links (no marketing/dev clutter) */}
            {!isSearching && (
              <div className="pt-2 border-t border-slate-100 flex items-center gap-3 px-2 text-xs text-slate-500">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDocs();
                  }}
                  className="inline-flex items-center gap-1 hover:text-navy cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Docs</span>
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenHowTo();
                  }}
                  className="inline-flex items-center gap-1 hover:text-navy cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>SOP Playbooks</span>
                </button>
              </div>
            )}
          </nav>
        )}

        {/* Staff Account & Shift Controls Footer */}
        <div className="p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-slate-200 space-y-2 shrink-0 bg-slate-50/60">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAccount();
            }}
            className={`w-full min-h-[46px] flex items-center gap-2.5 p-2 rounded-md text-start transition-colors cursor-pointer ${
              route === 'account' ? 'bg-slate-200/70' : 'hover:bg-slate-100'
            }`}
          >
            <div className="w-9 h-9 rounded-md bg-navy text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {getInitials(displayName)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-900 truncate">{displayName}</div>
              <div className="text-xs text-slate-500 truncate">
                {roleLabel ? `${roleLabel} · ${userEmail}` : userEmail}
              </div>
            </div>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPinSwitch();
              }}
              className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:border-navy whitespace-nowrap cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>{tUi('ws.wardPin')}</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-white shrink-0" />
              <span>{tUi('ws.signOutShort')}</span>
            </button>
          </div>
          <PWAInstallButton />
        </div>
      </div>
    </div>
  );
}
