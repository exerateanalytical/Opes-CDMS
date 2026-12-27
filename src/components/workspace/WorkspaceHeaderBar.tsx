/**
 * @module components/workspace/WorkspaceHeaderBar
 *
 * Contextual top breadcrumb bar for the authenticated OPES CDMS workspace.
 * Extracted from App.tsx and preserves campus switcher, offline sync indicator,
 * global AJAX search, language toggle, notification bell, and + New Form action.
 */
import {
  ArrowLeft,
  Building2,
  Database,
  FilePlus2,
  Loader2,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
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
  onOpenVault: () => void;
  onOpenDmsPolicies: () => void;
  onOpenPalette: () => void;
  onStartNewForm: () => void;
}

export function WorkspaceHeaderBar({
  route,
  stageLabel,
  title,
  mobileMenuOpen,
  onToggleMobileMenu,
  sidebarCollapsed,
  onToggleSidebarCollapsed,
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
  onOpenVault,
  onOpenDmsPolicies,
  onOpenPalette,
  onStartNewForm,
}: WorkspaceHeaderBarProps) {
  const {t: tUi} = useLanguage();

  return (
    <header className="no-print sticky top-0 z-30 h-14 glass-chrome border-b border-slate-200 px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-3">
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          className="lg:hidden inline-flex items-center justify-center w-10 h-10 -ms-1 text-navy hover:bg-slate-100 rounded-md cursor-pointer shrink-0"
          aria-label="Toggle navigation"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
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
        <div className="flex items-center gap-1.5 min-w-0 text-sm">
          <span className="hidden sm:inline text-slate-400 whitespace-nowrap shrink-0">
            {stageLabel}
          </span>
          <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
          <span className="font-semibold text-navy truncate">
            {title}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {institutions.length >= 2 && (
          <label className="hidden lg:inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 max-w-[140px] xl:max-w-[190px]">
            <Building2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span className="sr-only">Active Campus</span>
            <select
              value={activeTenantId ?? ''}
              onChange={(e) => {
                const nextId = e.target.value ? Number(e.target.value) : null;
                const chosen = institutions.find((i) => i.id === nextId);
                onChangeTenantId(nextId, chosen?.name);
              }}
              className="bg-transparent text-xs font-medium text-navy focus:outline-none max-w-[110px] xl:max-w-[155px] truncate cursor-pointer"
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
                ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                : !isOnline
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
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
        <button
          type="button"
          onClick={onStartNewForm}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FilePlus2 className="w-3.5 h-3.5 text-white" />
          {tUi('ws.newForm')}
        </button>
      </div>
    </header>
  );
}
