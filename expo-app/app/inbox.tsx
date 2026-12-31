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
import {useMobileTheme} from '../src/theme';

export default function InboxScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();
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
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      <View style={styles.headerRow}>
        <View style={styles.tabGroup}>
          <Pressable
            onPress={() => setFilter('action')}
            style={[
              styles.tabBtn,
              {borderColor: colors.borderStrong, backgroundColor: colors.card},
              filter === 'action' && {backgroundColor: colors.primaryBtnBg, borderColor: colors.primaryBtnBg},
            ]}
          >
            <Text style={[styles.tabText, {color: filter === 'action' ? colors.primaryBtnText : colors.textPrimary}]}>
              Co-Sign Queue ({items.filter((i) => i.actionRequired).length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setFilter('all')}
            style={[
              styles.tabBtn,
              {borderColor: colors.borderStrong, backgroundColor: colors.card},
              filter === 'all' && {backgroundColor: colors.primaryBtnBg, borderColor: colors.primaryBtnBg},
            ]}
          >
            <Text style={[styles.tabText, {color: filter === 'all' ? colors.primaryBtnText : colors.textPrimary}]}>
              All ({items.length})
            </Text>
          </Pressable>
        </View>
        {unreadCount > 0 && (
          <Pressable
            style={[styles.markAllBtn, {borderColor: colors.borderStrong, backgroundColor: colors.card}]}
            onPress={() => void handleMarkRead(items.map((i) => i.id))}
          >
            <CheckCheck color={colors.textPrimary} size={14} />
            <Text style={[styles.markAllText, {color: colors.textPrimary}]}>Mark Read</Text>
          </Pressable>
        )}
      </View>

      {notice && (
        <View style={[styles.noticeBox, {backgroundColor: colors.card, borderColor: colors.primaryBtnBg}]}>
          <Text style={[styles.noticeText, {color: colors.textPrimary}]}>{notice}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textPrimary} />
        </View>
      ) : visible.length === 0 ? (
        <View style={[styles.emptyCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Bell color={colors.textMuted} size={24} />
          <Text style={[styles.emptyTitle, {color: colors.textPrimary}]}>All Caught Up</Text>
          <Text style={[styles.emptySub, {color: colors.textSecondary}]}>
            No pending co-signatures, critical alerts, or review requests.
          </Text>
        </View>
      ) : (
        visible.map((item) => {
          const isUnread = !readSet.has(item.id);
          return (
            <View
              key={item.id}
              style={[
                styles.card,
                {backgroundColor: colors.card, borderColor: isUnread ? colors.primaryBtnBg : colors.border},
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.kindLabel, {color: colors.textPrimary}]}>{item.kind.replace(/_/g, ' ')}</Text>
                <Text style={[styles.dateMono, {color: colors.textMuted}]}>
                  {new Date(item.createdAt).toLocaleDateString()}
                </Text>
              </View>
              <Text style={[styles.title, {color: colors.textPrimary}]}>{item.title}</Text>
              <Text style={[styles.subtitle, {color: colors.textSecondary}]}>{item.subtitle}</Text>
              <View style={styles.actionRow}>
                {item.documentId && (
                  <Pressable
                    style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
                    onPress={() => {
                      void handleMarkRead([item.id]);
                      router.push(`/record/${item.documentId}`);
                    }}
                  >
                    <FileText color={colors.textPrimary} size={14} />
                    <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Open Chart</Text>
                  </Pressable>
                )}
                {item.actionRequired && item.documentId && (
                  <Pressable
                    style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
                    disabled={busyDocId === item.documentId}
                    onPress={() => void handleQuickFinalize(item)}
                  >
                    {busyDocId === item.documentId ? (
                      <ActivityIndicator color={colors.primaryBtnText} size="small" />
                    ) : (
                      <>
                        <CheckCircle2 color={colors.primaryBtnText} size={14} />
                        <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>Co-Sign &amp; Finalize</Text>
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
  screen: {flex: 1},
  content: {padding: 16, gap: 10, paddingBottom: 32},
  headerRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  tabGroup: {flexDirection: 'row', gap: 6},
  tabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  tabText: {fontSize: 12, fontWeight: '700'},
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  markAllText: {fontSize: 11, fontWeight: '700'},
  noticeBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  noticeText: {fontSize: 12, fontWeight: '600'},
  center: {padding: 36, alignItems: 'center'},
  emptyCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {fontSize: 15, fontWeight: '700'},
  emptySub: {fontSize: 12, textAlign: 'center'},
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  rowBetween: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  kindLabel: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700'},
  dateMono: {fontSize: 11, fontFamily: 'monospace'},
  title: {fontSize: 14, fontWeight: '700'},
  subtitle: {fontSize: 12, lineHeight: 18},
  actionRow: {flexDirection: 'row', gap: 8, paddingTop: 6},
  outlineBtn: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  outlineBtnText: {fontSize: 12, fontWeight: '700'},
  primaryBtn: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {fontSize: 12, fontWeight: '700'},
});
