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
import {authFetch, getAuthToken} from '../lib/firebase.ts';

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

  const [liveAlertText, setLiveAlertText] = useState<string | null>(null);

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/v1/notifications');
      if (res.ok) {
        const data = (await res.json()) as {notifications: NotificationItem[]; readIds?: string[]};
        setItems(data.notifications ?? []);
        if (Array.isArray(data.readIds) && data.readIds.length > 0) {
          setReadIds((prev) => {
            const merged = new Set(prev);
            for (const id of data.readIds!) merged.add(id);
            writeStoredIds(userKey, merged);
            return merged;
          });
        }
      }
    } catch {
      // keep existing items while offline
    } finally {
      setLoading(false);
    }
  }, [userKey]);

  useEffect(() => {
    void fetchNotifications();
    const interval = window.setInterval(() => {
      void fetchNotifications();
    }, 45_000);
    return () => window.clearInterval(interval);
  }, [fetchNotifications, refreshTick]);

  // Real-time WebSocket push subscription on /ws/collab
  useEffect(() => {
    if (!userKey) return;
    let ws: WebSocket | null = null;
    let closed = false;
    let retryTimer: number | null = null;

    const connect = async () => {
      try {
        const token = await getAuthToken();
        if (!token || closed) return;
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = `${proto}//${window.location.host}/ws/collab?token=${encodeURIComponent(token)}`;
        ws = new WebSocket(url);
        ws.onopen = () => {
          ws?.send(JSON.stringify({type: 'alerts:subscribe'}));
        };
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(String(event.data)) as {
              type?: string;
              alert?: {title?: string; subtitle?: string};
            };
            if (msg.type === 'alert:push' && msg.alert?.title) {
              setLiveAlertText(msg.alert.title);
              void fetchNotifications();
              window.setTimeout(() => setLiveAlertText((cur) => (cur === msg.alert?.title ? null : cur)), 8000);
            }
          } catch {
            // ignore malformed ws frame
          }
        };
        ws.onclose = () => {
          if (!closed) {
            retryTimer = window.setTimeout(() => void connect(), 15_000);
          }
        };
      } catch {
        // ignore ws connection errors in offline mode
      }
    };

    void connect();
    return () => {
      closed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      try {
        ws?.close();
      } catch {
        // ignore
      }
    };
  }, [userKey, fetchNotifications]);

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

  const persistReadIds = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    void authFetch('/api/v1/notifications/read', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ids: ids.slice(0, 200)}),
    }).catch(() => {
      // keep optimistic local read state offline
    });
  }, []);

  const markRead = (id: string) => {
    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      writeStoredIds(userKey, next);
      return next;
    });
    persistReadIds([id]);
  };

  const markAllRead = () => {
    const allIds = items.map((item) => item.id);
    setReadIds((prev) => {
      const next = new Set(prev);
      for (const id of allIds) next.add(id);
      writeStoredIds(userKey, next);
      return next;
    });
    persistReadIds(allIds);
  };

  const renderIcon = (kind: NotificationItem['kind']) => {
    switch (kind) {
      case 'REVIEW_REQUEST':
      case 'COSIGN_NEEDED':
        return <CheckSquare className="w-4 h-4 text-navy shrink-0 mt-0.5" />;
      case 'APPROVAL_NEEDED':
        return <ClipboardCheck className="w-4 h-4 text-navy shrink-0 mt-0.5" />;
      case 'MENTION':
        return <AtSign className="w-4 h-4 text-navy shrink-0 mt-0.5" />;
      case 'CONTRACT_EXPIRY':
        return <FileSignature className="w-4 h-4 text-navy shrink-0 mt-0.5" />;
      case 'LICENSE_EXPIRY':
        return <ShieldAlert className="w-4 h-4 text-navy shrink-0 mt-0.5" />;
      case 'EXTERNAL_ESIGNED':
        return <PenTool className="w-4 h-4 text-navy shrink-0 mt-0.5" />;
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
        className="relative inline-flex items-center justify-center w-9 h-9 sm:w-auto sm:h-auto sm:p-2 rounded-lg sm:rounded-md text-navy hover:bg-slate-100 active:scale-[0.94] transition-transform cursor-pointer"
      >
        <Bell className="w-[18px] h-[18px] sm:w-4 sm:h-4 text-navy" />
        {unreadCount > 0 && (
          <span className="absolute top-0.5 right-0.5 sm:-top-1 sm:-right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-navy text-white text-[11px] font-mono font-bold flex items-center justify-center tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="sm:hidden fixed inset-0 z-40 bg-slate-900/35"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="mobile-sheet-enter fixed inset-x-0 bottom-0 sm:inset-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 z-50 w-full sm:w-[390px] max-h-[82dvh] sm:max-h-none flex flex-col bg-white border-t sm:border border-slate-200 rounded-t-3xl sm:rounded-md overflow-hidden">
          <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-slate-50 shrink-0" aria-hidden="true">
            <span className="w-10 h-1 rounded-full bg-slate-300" />
          </div>
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50 shrink-0">
            <div>
              <h3 className="text-sm sm:text-xs font-bold text-navy">{t('wsx.notifTitle')}</h3>
              <p className="text-xs text-slate-500">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'} · Synced live across devices
              </p>
              {liveAlertText && (
                <p className="text-[11px] font-semibold text-red-700 mt-0.5 truncate">
                  Live Alert: {liveAlertText}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void fetchNotifications()}
                title="Refresh notifications"
                aria-label="Refresh notifications"
                className="min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-lg sm:rounded-sm bg-navy text-white hover:bg-navy-hover flex items-center justify-center cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-white ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                disabled={unreadCount === 0}
                onClick={markAllRead}
                className="inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 px-3 sm:px-2 py-1.5 sm:py-1 rounded-lg sm:rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-40 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-white" />
                Mark Read
              </button>
            </div>
          </div>

          <div className="px-4 pt-2.5 pb-2 border-b border-slate-200 flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`min-h-[36px] sm:min-h-0 px-3 sm:px-2.5 py-1.5 sm:py-1 text-xs font-semibold rounded-lg sm:rounded-sm cursor-pointer ${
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
              className={`min-h-[36px] sm:min-h-0 px-3 sm:px-2.5 py-1.5 sm:py-1 text-xs font-semibold rounded-lg sm:rounded-sm cursor-pointer ${
                tab === 'action'
                  ? 'bg-navy text-white'
                  : 'bg-white border border-slate-200 text-navy hover:bg-slate-50'
              }`}
            >
              Action Needed ({items.filter((i) => i.actionRequired).length})
            </button>
          </div>

          <div className="flex-1 max-h-[55dvh] sm:max-h-[360px] overflow-y-auto overscroll-contain divide-y divide-slate-100">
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

          <div className="px-4 py-3 sm:py-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-2.5 border-t border-slate-200 bg-slate-50 flex justify-end shrink-0">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenQueue();
              }}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 sm:px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-sm bg-navy text-sm sm:text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
            >
              Open Review Queue
            </button>
          </div>
          </div>
        </>
      )}
    </div>
  );
}
