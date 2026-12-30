/**
 * @module components/workspace/WorkspaceWorkflowBar
 *
 * Slim contextual clinical shift switcher + recent-views trail displayed beneath
 * the workspace header on desktop. Enables 1-click bouncing between Inpatient
 * Care, Patients, Forms, Review Queue, Records, and recently opened views without
 * repeatedly opening sidebar accordions.
 */
import {
  BedDouble,
  CheckSquare,
  ClipboardList,
  Clock,
  Command,
  FolderArchive,
  FolderOpen,
  LayoutDashboard,
  Users,
} from 'lucide-react';
import type {AppRoute} from '../../lib/workspace-helpers.ts';

export interface RecentRouteEntry {
  route: AppRoute;
  label: string;
}

export interface WorkspaceWorkflowBarProps {
  route: AppRoute;
  queuePendingCount: number;
  recentRoutes: RecentRouteEntry[];
  onNavigate: (route: AppRoute) => void;
  onOpenPalette: () => void;
}

const SHIFT_SHORTCUTS: Array<{
  route: AppRoute;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  {route: 'dashboard', label: 'Overview', icon: LayoutDashboard},
  {route: 'ward-ops', label: 'Inpatient Care', icon: BedDouble},
  {route: 'patients', label: 'Patients', icon: Users},
  {route: 'templates', label: 'Forms', icon: ClipboardList},
  {route: 'queue', label: 'Review Queue', icon: CheckSquare},
  {route: 'records', label: 'Records', icon: FolderOpen},
  {route: 'dms-vault', label: 'DMS Vault', icon: FolderArchive},
];

export function WorkspaceWorkflowBar({
  route,
  queuePendingCount,
  recentRoutes,
  onNavigate,
  onOpenPalette,
}: WorkspaceWorkflowBarProps) {
  // Keep maximum vertical canvas inside full-screen editor and Admin cPanel
  if (route === 'editor' || route === 'admin-panel') return null;

  const shortcutRouteSet = new Set(SHIFT_SHORTCUTS.map((s) => s.route));
  const extraRecents = recentRoutes
    .filter((r) => r.route !== route && !shortcutRouteSet.has(r.route))
    .slice(0, 3);

  return (
    <div className="no-print hidden lg:flex items-center justify-between gap-4 px-5 lg:px-6 h-10 bg-slate-50/75 border-b border-slate-200 text-xs">
      {/* Left: 1-Click Clinical Shift Strip */}
      <nav aria-label="Clinical shift quick navigation" className="flex items-center gap-1 min-w-0 overflow-x-auto tab-strip">
        {SHIFT_SHORTCUTS.map((item) => {
          const Icon = item.icon;
          const active = route === item.route;
          const showBadge = item.route === 'queue' && queuePendingCount > 0;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => onNavigate(item.route)}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white text-navy font-semibold border border-slate-200'
                  : 'text-slate-600 hover:text-navy hover:bg-slate-100/80 font-medium border border-transparent'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-navy' : 'text-slate-400'}`} />
              <span>{item.label}</span>
              {showBadge && (
                <span className="font-mono text-[11px] font-semibold tabular-nums text-teal-clinical">
                  ({queuePendingCount})
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Recent Non-Primary Views + Command Palette Shortcut */}
      <div className="flex items-center gap-3 shrink-0">
        {extraRecents.length > 0 && (
          <div className="hidden xl:flex items-center gap-1.5 text-slate-500">
            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            {extraRecents.map((entry, idx) => (
              <span key={entry.route} className="inline-flex items-center gap-1.5">
                {idx > 0 && <span className="text-slate-300" aria-hidden="true">/</span>}
                <button
                  type="button"
                  onClick={() => onNavigate(entry.route)}
                  className="hover:text-navy hover:underline truncate max-w-[130px] cursor-pointer"
                >
                  {entry.label}
                </button>
              </span>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={onOpenPalette}
          title="Open Quick Jump & Command Palette (Ctrl+K / ⌘K)"
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:border-navy hover:text-navy transition-colors whitespace-nowrap cursor-pointer"
        >
          <Command className="w-3 h-3 shrink-0" />
          <span className="font-mono text-[11px]">K</span>
        </button>
      </div>
    </div>
  );
}
