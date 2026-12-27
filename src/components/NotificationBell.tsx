import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  AtSign,
  Bell,
  BookOpenCheck,
  CheckCheck,
  CheckSquare,
  ClipboardCheck,
  FilePlus2,
  FileSignature,
  MessageSquare,
  PenTool,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';

export interface NotificationItem {
  id: string;
  kind:
    | 'REVIEW_REQUEST'
    | 'COSIGN_NEEDED'
    | 'ADDENDUM_ISSUED'
    | 'RECORD_VOIDED'
    | 'COMMENT'
    | 'MENTION'
    | 'APPROVAL_NEEDED'
    | 'CONTRACT_EXPIRY'
    | 'LICENSE_EXPIRY'
    | 'EXTERNAL_ESIGNED'
    | 'POLICY_ACK_NEEDED'
    | 'POLICY_REVIEW_DUE';
  title: string;
  subtitle: string;
  documentId: number | null;
  documentUid: string | null;
  departmentCode: string | null;
  actionRequired: boolean;
  createdAt: string;
}

interface NotificationBellProps {
  userKey: string;
  refreshTick: number;
  onOpenDocument: (docId: number) => void;
  onOpenQueue: () => void;
  onOpenVendors?: () => void;
  onOpenDmsPolicies?: () => void;
}

function getReadStorageKey(userKey: string) {
  return `opes.notifications.read.${userKey || 'anon'}`;
}

function readStoredIds(userKey: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(getReadStorageKey(userKey));
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? new Set(arr.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeStoredIds(userKey: string, ids: Set<string>) {
  try {
    const trimmed = Array.from(ids).slice(-250);
    window.localStorage.setItem(getReadStorageKey(userKey), JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function NotificationBell({
  userKey,
  refreshTick,
  onOpenDocument,
  onOpenQueue,
  onOpenVendors,
  onOpenDmsPolicies,
}: NotificationBellProps) {
  const {t} = useLanguage();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'all' | 'action'>('all');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(() => readStoredIds(userKey));
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setReadIds(readStoredIds(userKey));
  }, [userKey]);

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/v1/notifications');
      if (res.ok) {
        const data = (await res.json()) as {notifications: NotificationItem[]};
        setItems(data.notifications ?? []);
      }
    } catch {
      // keep existing items while offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchNotifications();
    const interval = window.setInterval(() => {
      void fetchNotifications();
    }, 45_000);
    return () => window.clearInterval(interval);
  }, [fetchNotifications, refreshTick]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const unreadCount = useMemo(
    () => items.filter((item) => !readIds.has(item.id)).length,
    [items, readIds],
  );

  const visibleItems = useMemo(
    () => (tab === 'action' ? items.filter((i) => i.actionRequired) : items),
    [items, tab],
  );

  const markRead = (id: string) => {
    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      writeStoredIds(userKey, next);
      return next;
    });
  };

  const markAllRead = () => {
    setReadIds((prev) => {
      const next = new Set(prev);
      for (const item of items) next.add(item.id);
      writeStoredIds(userKey, next);
      return next;
    });
  };

  const renderIcon = (kind: NotificationItem['kind']) => {
    switch (kind) {
      case 'REVIEW_REQUEST':
      case 'COSIGN_NEEDED':
        return <CheckSquare className="w-4 h-4 text-navy shrink-0 mt-0.5" />;
      case 'APPROVAL_NEEDED':
        return <ClipboardCheck className="w-4 h-4 text-navy shrink-0 mt-0.5" />;
      case 'MENTION':
        return <AtSign className="w-4 h-4 text-teal-clinical shrink-0 mt-0.5" />;
      case 'CONTRACT_EXPIRY':
        return <FileSignature className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />;
      case 'LICENSE_EXPIRY':
        return <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />;
      case 'EXTERNAL_ESIGNED':
        return <PenTool className="w-4 h-4 text-teal-clinical shrink-0 mt-0.5" />;
      case 'POLICY_ACK_NEEDED':
      case 'POLICY_REVIEW_DUE':
        return <BookOpenCheck className="w-4 h-4 text-navy shrink-0 mt-0.5" />;
      case 'ADDENDUM_ISSUED':
        return <FilePlus2 className="w-4 h-4 text-navy shrink-0 mt-0.5" />;
      case 'RECORD_VOIDED':
        return <AlertTriangle className="w-4 h-4 text-navy shrink-0 mt-0.5" />;
      case 'COMMENT':
      default:
        return <MessageSquare className="w-4 h-4 text-navy shrink-0 mt-0.5" />;
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          if (nextOpen) void fetchNotifications();
        }}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        title="Review, Co-Sign & Activity Notifications"
        className="relative inline-flex items-center justify-center p-2 rounded-md text-navy hover:bg-slate-100 transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4 text-navy" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-navy text-white text-xs font-mono font-bold flex items-center justify-center tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-full sm:mt-2 z-50 w-[calc(100vw-24px)] sm:w-[390px] bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
            <div>
              <h3 className="text-xs font-bold text-navy">{t('wsx.notifTitle')}</h3>
              <p className="text-xs text-slate-500">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'} · Reviews &amp; co-signs
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void fetchNotifications()}
                title="Refresh notifications"
                aria-label="Refresh notifications"
                className="p-1.5 rounded-sm bg-navy text-white hover:bg-navy-hover cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-white ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                disabled={unreadCount === 0}
                onClick={markAllRead}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-40 cursor-pointer"
              >
                <CheckCheck className="w-3 h-3 text-white" />
                Mark Read
              </button>
            </div>
          </div>

          <div className="px-4 pt-2.5 pb-2 border-b border-slate-200 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-sm cursor-pointer ${
                tab === 'all'
                  ? 'bg-navy text-white'
                  : 'bg-white border border-slate-200 text-navy hover:bg-slate-50'
              }`}
            >
              All ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('action')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-sm cursor-pointer ${
                tab === 'action'
                  ? 'bg-navy text-white'
                  : 'bg-white border border-slate-200 text-navy hover:bg-slate-50'
              }`}
            >
              Action Needed ({items.filter((i) => i.actionRequired).length})
            </button>
          </div>

          <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100">
            {visibleItems.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-slate-500">
                {loading
                  ? 'Checking clinical queue…'
                  : tab === 'action'
                    ? 'No reviews or co-signatures waiting.'
                    : 'No recent notifications.'}
              </div>
            ) : (
              visibleItems.map((item) => {
                const isUnread = !readIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    className={`px-4 py-3 hover:bg-slate-50 transition-colors ${
                      isUnread ? 'bg-slate-50/75' : 'bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        markRead(item.id);
                        setOpen(false);
                        if (
                          (item.kind === 'POLICY_ACK_NEEDED' || item.kind === 'POLICY_REVIEW_DUE') &&
                          onOpenDmsPolicies
                        ) {
                          onOpenDmsPolicies();
                        } else if (item.kind === 'CONTRACT_EXPIRY' && !item.documentId && onOpenVendors) {
                          onOpenVendors();
                        } else if (item.documentId) {
                          onOpenDocument(item.documentId);
                        } else {
                          onOpenQueue();
                        }
                      }}
                      className="w-full text-left flex items-start gap-2.5 cursor-pointer"
                    >
                      {renderIcon(item.kind)}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`text-xs leading-snug ${
                              isUnread ? 'font-bold text-navy' : 'font-medium text-slate-800'
                            }`}
                          >
                            {item.title}
                          </span>
                          {isUnread && (
                            <span
                              className="w-2 h-2 rounded-full bg-navy shrink-0 mt-1"
                              aria-label="Unread"
                            />
                          )}
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                          {item.subtitle}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400">
                          <span>{formatRelativeTime(item.createdAt)}</span>
                          {item.documentUid && <span>· {item.documentUid}</span>}
                          {item.departmentCode && <span>· {item.departmentCode}</span>}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenQueue();
              }}
              className="px-3 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
            >
              Open Review Queue
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
