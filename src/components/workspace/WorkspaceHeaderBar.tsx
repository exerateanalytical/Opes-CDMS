/**
 * @module components/workspace/WorkspaceHeaderBar
 *
 * Contextual top breadcrumb bar for the authenticated OPES CDMS workspace.
 * Enforces a clean, single-primary-action header by consolidating competing
 * Scan/Form/QR/Launcher controls into one "+ Quick Action" workflow menu and
 * removing the duplicate desktop profile icon (already pinned in the sidebar).
 */
import {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  BedDouble,
  Building2,
  ChevronDown,
  Database,
  FilePlus2,
  Loader2,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  QrCode,
  ScanText,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {useLanguage} from '../../contexts/LanguageContext.tsx';
import type {AppRoute} from '../../lib/workspace-helpers.ts';
import type {DocumentTemplate} from '../../shared/types.ts';
import {GlobalAjaxSearch} from '../GlobalAjaxSearch.tsx';
import {HeaderLanguageButton} from '../HeaderLanguageButton.tsx';
import {NotificationBell} from '../NotificationBell.tsx';

export interface WorkspaceHeaderBarProps {
  route: AppRoute;
  stageLabel: string;
  title: string;
  mobileMenuOpen: boolean;
  onToggleMobileMenu: () => void;
  sidebarCollapsed: boolean;
  onToggleSidebarCollapsed: () => void;
  canGoBack?: boolean;
  onGoBack?: () => void;
  onNavigateRoute: (route: AppRoute) => void;
  institutions: Array<{id: number; code: string; name: string; city: string; country: string; isActive: boolean}>;
  activeTenantId: number | null;
  onChangeTenantId: (nextId: number | null, chosenName?: string) => void;
  isOnline: boolean;
  syncingQueue: boolean;
  pendingSync: {queueCount: number; draftCount: number; conflictCount: number; total: number};
  onOpenOfflineSync: () => void;
  userKey: string;
  queueRefreshTick: number;
  onOpenTemplates: (deptCode: string, initialQuery?: string) => void;
  onOpenTemplate: (tpl: DocumentTemplate) => void;
  onOpenDocument: (docId: number) => void;
  onOpenPatient: (mrn?: string) => void;
  onOpenPatientLauncher?: () => void;
  onOpenVault: () => void;
  onOpenDmsPolicies: () => void;
  onOpenPalette: () => void;
  onStartNewForm: () => void;
  displayName?: string;
  onOpenAccount?: () => void;
  onOpenQrScanner?: () => void;
  onOpenOcrScanner?: () => void;
}

export function WorkspaceHeaderBar({
  route,
  stageLabel,
  title,
  mobileMenuOpen,
  onToggleMobileMenu,
  sidebarCollapsed,
  onToggleSidebarCollapsed,
  canGoBack = false,
  onGoBack,
  onNavigateRoute,
  institutions,
  activeTenantId,
  onChangeTenantId,
  isOnline,
  syncingQueue,
  pendingSync,
  onOpenOfflineSync,
  userKey,
  queueRefreshTick,
  onOpenTemplates,
  onOpenTemplate,
  onOpenDocument,
  onOpenPatient,
  onOpenPatientLauncher,
  onOpenVault,
  onOpenDmsPolicies,
  onOpenPalette,
  onStartNewForm,
  onOpenQrScanner,
  onOpenOcrScanner,
}: WorkspaceHeaderBarProps) {
  const {t: tUi} = useLanguage();
  const [quickOpen, setQuickOpen] = useState(false);
  const quickRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!quickOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (quickRef.current && !quickRef.current.contains(e.target as Node)) {
        setQuickOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuickOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [quickOpen]);

  useEffect(() => {
    const onSlashSearch = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase() || '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || target?.isContentEditable) return;
      e.preventDefault();
      onOpenPalette();
    };
    document.addEventListener('keydown', onSlashSearch);
    return () => document.removeEventListener('keydown', onSlashSearch);
  }, [onOpenPalette]);

  return (
    <header className="no-print sticky top-0 z-30 glass-chrome border-b border-slate-200 safe-pt">
      <div className="h-[52px] md:h-14 px-2 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left Zone: Drawer / Collapse Trigger + Contextual Breadcrumb */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 text-navy hover:bg-slate-100 active:scale-[0.95] transition-transform rounded-md cursor-pointer shrink-0"
            aria-label="Toggle navigation"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-[21px] h-[21px]" /> : <Menu className="w-[21px] h-[21px]" />}
          </button>

          {route === 'admin-panel' ? (
            <button
              type="button"
              onClick={() => onNavigateRoute('dashboard')}
              className="hidden lg:inline-flex items-center gap-1.5 h-8 px-2.5 -ms-1 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:border-navy hover:bg-slate-50 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
              Back to Workspace
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleSidebarCollapsed}
              className="hidden lg:inline-flex items-center justify-center w-8 h-8 -ms-1.5 text-slate-500 hover:text-navy hover:bg-slate-100 rounded-md cursor-pointer shrink-0"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 rtl:rotate-180" />
              ) : (
                <PanelLeftClose className="w-4 h-4 rtl:rotate-180" />
              )}
            </button>
          )}

          {canGoBack && onGoBack && route !== 'admin-panel' && route !== 'dashboard' && (
            <button
              type="button"
              onClick={onGoBack}
              aria-label="Go back to previous view"
              title="Back to previous view"
              className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-slate-200 bg-white text-navy hover:border-navy hover:bg-slate-50 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          )}

          <div className="flex items-center gap-1.5 min-w-0 text-sm">
            {route !== 'dashboard' && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateRoute('dashboard')}
                  className="hidden sm:inline text-slate-400 hover:text-navy transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {stageLabel}
                </button>
                <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
              </>
            )}
            <span className="font-semibold text-navy tracking-tight truncate">
              {title}
            </span>
          </div>
        </div>

        {/* Right Zone: Search + Utilities + Single Focal "+ Quick Action" Menu */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {institutions.length >= 2 && (
            <label className="hidden xl:inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 max-w-[180px]">
              <Building2 className="w-3.5 h-3.5 text-navy shrink-0" />
              <span className="sr-only">Active Campus</span>
              <select
                value={activeTenantId ?? ''}
                onChange={(e) => {
                  const nextId = e.target.value ? Number(e.target.value) : null;
                  const chosen = institutions.find((i) => i.id === nextId);
                  onChangeTenantId(nextId, chosen?.name);
                }}
                className="bg-transparent text-xs font-medium text-navy focus:outline-none max-w-[140px] truncate cursor-pointer"
              >
                <option value="">{tUi('ws.campusAll')} ({institutions.length})</option>
                {institutions.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {(!isOnline || pendingSync.total > 0 || syncingQueue) && (
            <button
              type="button"
              onClick={onOpenOfflineSync}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 sm:px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                pendingSync.conflictCount > 0
                  ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
                  : !isOnline
                    ? 'border-slate-400 bg-slate-100 text-navy'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-navy'
              }`}
              title="Open Offline IndexedDB Workspace & Conflict Sync Center"
            >
              {!isOnline ? (
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
              ) : syncingQueue ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Database className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden xl:inline">
                {pendingSync.conflictCount > 0
                  ? `${pendingSync.conflictCount} ${pendingSync.conflictCount === 1 ? tUi('ws.conflict') : tUi('ws.conflicts')}`
                  : pendingSync.queueCount > 0
                    ? `${tUi('ws.sync')} (${pendingSync.queueCount})`
                    : !isOnline
                      ? tUi('ws.offline')
                      : tUi('ws.sync')}
              </span>
              {pendingSync.total > 0 && (
                <span className="font-mono text-xs font-bold tabular-nums">({pendingSync.total})</span>
              )}
            </button>
          )}

          <GlobalAjaxSearch
            onNavigate={(targetRoute) => onNavigateRoute(targetRoute as AppRoute)}
            onOpenTemplates={onOpenTemplates}
            onOpenTemplate={onOpenTemplate}
            onOpenDocument={onOpenDocument}
            onOpenPatient={onOpenPatient}
            onOpenVault={onOpenVault}
            onOpenPalette={onOpenPalette}
          />
          <HeaderLanguageButton />
          <NotificationBell
            userKey={userKey}
            refreshTick={queueRefreshTick}
            onOpenDocument={onOpenDocument}
            onOpenQueue={() => onNavigateRoute('queue')}
            onOpenVendors={() => onNavigateRoute('vendors')}
            onOpenDmsPolicies={onOpenDmsPolicies}
          />

          {/* Single Primary Action Dropdown (consolidates New Form, OCR Scan, Patient Launcher & QR) */}
          <div ref={quickRef} className="relative">
            <button
              type="button"
              onClick={() => setQuickOpen((v) => !v)}
              aria-expanded={quickOpen}
              aria-label="Quick clinical actions"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-white shrink-0" />
              <span className="hidden sm:inline">{tUi('ws.newForm')}</span>
              <ChevronDown className={`w-3.5 h-3.5 text-white/80 transition-transform ${quickOpen ? 'rotate-180' : ''}`} />
            </button>

            {quickOpen && (
              <div
                role="menu"
                className="absolute end-0 top-full mt-2 w-64 rounded-md border border-slate-200 bg-white p-1.5 space-y-0.5 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setQuickOpen(false);
                    onStartNewForm();
                  }}
                  className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-md text-start hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <FilePlus2 className="w-4 h-4 text-navy mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-navy">New Clinical Form</div>
                    <div className="text-[11px] text-slate-500">Pick from 1,560 A4/A5 templates</div>
                  </div>
                </button>

                {onOpenOcrScanner && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setQuickOpen(false);
                      onOpenOcrScanner();
                    }}
                    className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-md text-start hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <ScanText className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-navy">Scan Results → Ward (OCR)</div>
                      <div className="text-[11px] text-slate-500">Camera or PDF extract, review &amp; save</div>
                    </div>
                  </button>
                )}

                {onOpenPatientLauncher && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setQuickOpen(false);
                      onOpenPatientLauncher();
                    }}
                    className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-md text-start hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-navy mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-navy">Patient-to-Chart Launcher</div>
                      <div className="text-[11px] text-slate-500">Pre-fill forms &amp; requisition packets</div>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setQuickOpen(false);
                    onNavigateRoute('ward-ops');
                  }}
                  className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-md text-start hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <BedDouble className="w-4 h-4 text-navy mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-navy">Inpatient Care Hub</div>
                    <div className="text-[11px] text-slate-500">Beds, SBAR handover, eMAR &amp; triage</div>
                  </div>
                </button>

                {onOpenQrScanner && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setQuickOpen(false);
                      onOpenQrScanner();
                    }}
                    className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-md text-start hover:bg-slate-50 transition-colors cursor-pointer border-t border-slate-100 mt-1 pt-2"
                  >
                    <QrCode className="w-4 h-4 text-navy mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-navy">Verify QR / Barcode</div>
                      <div className="text-[11px] text-slate-500">Authenticate signed clinical printout</div>
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
