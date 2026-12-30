import {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useRouter} from 'expo-router';
import {Bell, CheckCheck, CheckCircle2, FileText} from 'lucide-react-native';
import {
  fetchNotifications,
  finalizeDocumentRecord,
  markNotificationsRead,
  type MobileNotificationItem,
} from '../src/lib/api';
import {COLORS} from '../src/theme';

export default function InboxScreen() {
  const router = useRouter();
  const [items, setItems] = useState<MobileNotificationItem[]>([]);
  const [readSet, setReadSet] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<'all' | 'action'>('action');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyDocId, setBusyDocId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetchNotifications();
      setItems(res.notifications ?? []);
      setReadSet(new Set(res.readIds ?? []));
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Sign in to load review inbox.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleMarkRead = async (ids: string[]) => {
    if (ids.length === 0) return;
    setReadSet((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
    try {
      await markNotificationsRead(ids);
    } catch {
      // ignore offline
    }
  };

  const handleQuickFinalize = async (item: MobileNotificationItem) => {
    if (!item.documentId) return;
    setBusyDocId(item.documentId);
    setNotice(null);
    try {
      await finalizeDocumentRecord(item.documentId);
      await handleMarkRead([item.id]);
      setNotice(`Co-signed & finalized ${item.documentUid || `#${item.documentId}`}.`);
      await load(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not finalize record.');
    } finally {
      setBusyDocId(null);
    }
  };

  const visible = filter === 'action' ? items.filter((i) => i.actionRequired) : items;
  const unreadCount = items.filter((i) => !readSet.has(i.id)).length;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      <View style={styles.headerRow}>
        <View style={styles.tabGroup}>
          <Pressable
            onPress={() => setFilter('action')}
            style={[styles.tabBtn, filter === 'action' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, filter === 'action' && {color: COLORS.white}]}>
              Co-Sign Queue ({items.filter((i) => i.actionRequired).length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setFilter('all')}
            style={[styles.tabBtn, filter === 'all' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, filter === 'all' && {color: COLORS.white}]}>
              All ({items.length})
            </Text>
          </Pressable>
        </View>
        {unreadCount > 0 && (
          <Pressable
            style={styles.markAllBtn}
            onPress={() => void handleMarkRead(items.map((i) => i.id))}
          >
            <CheckCheck color={COLORS.navy} size={14} />
            <Text style={styles.markAllText}>Mark Read</Text>
          </Pressable>
        )}
      </View>

      {notice && (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.navy} />
        </View>
      ) : visible.length === 0 ? (
        <View style={styles.emptyCard}>
          <Bell color={COLORS.textMuted} size={24} />
          <Text style={styles.emptyTitle}>All Caught Up</Text>
          <Text style={styles.emptySub}>
            No pending co-signatures, critical alerts, or review requests.
          </Text>
        </View>
      ) : (
        visible.map((item) => {
          const isUnread = !readSet.has(item.id);
          return (
            <View key={item.id} style={[styles.card, isUnread && styles.cardUnread]}>
              <View style={styles.rowBetween}>
                <Text style={styles.kindLabel}>{item.kind.replace(/_/g, ' ')}</Text>
                <Text style={styles.dateMono}>
                  {new Date(item.createdAt).toLocaleDateString()}
                </Text>
              </View>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.subtitle}>{item.subtitle}</Text>
              <View style={styles.actionRow}>
                {item.documentId && (
                  <Pressable
                    style={styles.outlineBtn}
                    onPress={() => {
                      void handleMarkRead([item.id]);
                      router.push(`/record/${item.documentId}`);
                    }}
                  >
                    <FileText color={COLORS.navy} size={14} />
                    <Text style={styles.outlineBtnText}>Open Chart</Text>
                  </Pressable>
                )}
                {item.actionRequired && item.documentId && (
                  <Pressable
                    style={styles.primaryBtn}
                    disabled={busyDocId === item.documentId}
                    onPress={() => void handleQuickFinalize(item)}
                  >
                    {busyDocId === item.documentId ? (
                      <ActivityIndicator color={COLORS.white} size="small" />
                    ) : (
                      <>
                        <CheckCircle2 color={COLORS.white} size={14} />
                        <Text style={styles.primaryBtnText}>Co-Sign &amp; Finalize</Text>
                      </>
                    )}
                  </Pressable>
                )}
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: COLORS.surface},
  content: {padding: 16, gap: 10, paddingBottom: 32},
  headerRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  tabGroup: {flexDirection: 'row', gap: 6},
  tabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.white,
  },
  tabBtnActive: {backgroundColor: COLORS.navy, borderColor: COLORS.navy},
  tabText: {fontSize: 12, fontWeight: '700', color: COLORS.navy},
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.white,
  },
  markAllText: {fontSize: 11, fontWeight: '700', color: COLORS.navy},
  noticeBox: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.navy,
    borderRadius: 10,
    padding: 10,
  },
  noticeText: {fontSize: 12, fontWeight: '600', color: COLORS.navy},
  center: {padding: 36, alignItems: 'center'},
  emptyCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {fontSize: 15, fontWeight: '700', color: COLORS.navy},
  emptySub: {fontSize: 12, color: COLORS.textSecondary, textAlign: 'center'},
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 6,
  },
  cardUnread: {borderColor: COLORS.navy},
  rowBetween: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  kindLabel: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700', color: COLORS.navy},
  dateMono: {fontSize: 11, fontFamily: 'monospace', color: COLORS.textMuted},
  title: {fontSize: 14, fontWeight: '700', color: COLORS.navy},
  subtitle: {fontSize: 12, color: COLORS.textSecondary, lineHeight: 18},
  actionRow: {flexDirection: 'row', gap: 8, paddingTop: 6},
  outlineBtn: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  outlineBtnText: {fontSize: 12, fontWeight: '700', color: COLORS.navy},
  primaryBtn: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    backgroundColor: COLORS.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {fontSize: 12, fontWeight: '700', color: COLORS.white},
});
