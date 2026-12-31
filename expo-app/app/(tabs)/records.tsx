import {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useRouter} from 'expo-router';
import {ChevronRight, FileText, QrCode, ScanText} from 'lucide-react-native';
import {apiRequest} from '../../src/lib/api';
import {loadCachedRecords, saveCachedRecords} from '../../src/lib/offlineCache';
import {useMobileTheme} from '../../src/theme';

interface DocumentRow {
  id: number;
  uid: string;
  title: string;
  departmentCode: string;
  patientName: string;
  patientMrn: string;
  status: string;
  verificationCode: string;
  updatedAt: string;
}

export default function RecordsScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();
  const [records, setRecords] = useState<DocumentRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offlineNote, setOfflineNote] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    setOfflineNote(null);
    try {
      const data = await apiRequest<{documents?: DocumentRow[]}>('/api/v1/documents?limit=50');
      const rows = Array.isArray(data.documents) ? data.documents : [];
      setRecords(rows);
      await saveCachedRecords(rows);
    } catch (err) {
      const cached = await loadCachedRecords<DocumentRow>();
      if (cached.records.length > 0) {
        setRecords(cached.records);
        setOfflineNote(
          `Offline cache active (${cached.savedAt ? new Date(cached.savedAt).toLocaleTimeString() : 'saved locally'}). Pull down to sync.`,
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Sign in on the Home tab to load live ward clinical records from opescdms.com.',
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = records.filter((doc) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      doc.title.toLowerCase().includes(q) ||
      doc.patientName.toLowerCase().includes(q) ||
      doc.patientMrn.toLowerCase().includes(q) ||
      doc.uid.toLowerCase().includes(q)
    );
  });

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      <View style={styles.actionRow}>
        <Pressable
          style={[styles.actionBtn, {backgroundColor: colors.primaryBtnBg}]}
          onPress={() => router.push('/(tabs)/scan')}
        >
          <ScanText color={colors.primaryBtnText} size={16} />
          <Text style={[styles.actionBtnText, {color: colors.primaryBtnText}]}>Scan New to Ward</Text>
        </Pressable>
        <Pressable
          style={[styles.outlineBtn, {backgroundColor: colors.card, borderColor: colors.borderStrong}]}
          onPress={() => router.push('/verify')}
        >
          <QrCode color={colors.textPrimary} size={16} />
          <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Verify QR</Text>
        </Pressable>
      </View>

      {offlineNote && (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.primaryBtnBg}]}>
          <Text style={[styles.emptySub, {color: colors.textPrimary, fontWeight: '600'}]}>
            {offlineNote}
          </Text>
        </View>
      )}

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search by patient, MRN, title, or UID..."
        placeholderTextColor={colors.textMuted}
        style={[
          styles.searchInput,
          {backgroundColor: colors.white, borderColor: colors.borderStrong, color: colors.textPrimary},
        ]}
      />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textPrimary} />
        </View>
      ) : error ? (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.emptyTitle, {color: colors.textPrimary}]}>Sign In Required</Text>
          <Text style={[styles.emptySub, {color: colors.textSecondary}]}>{error}</Text>
          <Pressable
            style={[styles.actionBtn, {backgroundColor: colors.primaryBtnBg, marginTop: 4}]}
            onPress={() => router.replace('/(tabs)')}
          >
            <Text style={[styles.actionBtnText, {color: colors.primaryBtnText}]}>Go to Staff Sign In</Text>
          </Pressable>
        </View>
      ) : filtered.length === 0 ? (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.emptyTitle, {color: colors.textPrimary}]}>No Matching Ward Records</Text>
          <Text style={[styles.emptySub, {color: colors.textSecondary}]}>
            Scan a health result document on the Scan OCR tab to convert and save it directly into a ward.
          </Text>
        </View>
      ) : (
        filtered.map((doc) => (
          <Pressable
            key={doc.id}
            style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}
            onPress={() => router.push(`/record/${doc.id}`)}
          >
            <View style={styles.rowBetween}>
              <View style={[styles.iconWrap, {backgroundColor: colors.surface, borderColor: colors.border}]}>
                <FileText color={colors.textPrimary} size={18} />
              </View>
              <View style={{flex: 1}}>
                <Text style={[styles.docTitle, {color: colors.textPrimary}]} numberOfLines={1}>
                  {doc.title}
                </Text>
                <Text style={[styles.docMeta, {color: colors.textSecondary}]} numberOfLines={1}>
                  {doc.patientName || 'Unassigned'} · {doc.patientMrn || doc.uid}
                </Text>
              </View>
              <Text style={[styles.statusCode, {color: colors.textPrimary, borderColor: colors.borderStrong}]}>
                {doc.status}
              </Text>
              <ChevronRight color={colors.textMuted} size={16} />
            </View>
            <View style={[styles.footerRow, {borderTopColor: colors.border}]}>
              <Text style={[styles.mono, {color: colors.textMuted}]}>{doc.uid}</Text>
              <Text style={[styles.mono, {color: colors.textMuted}]}>QR: {doc.verificationCode}</Text>
            </View>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 10, paddingBottom: 32},
  actionRow: {flexDirection: 'row', gap: 10, marginBottom: 2},
  actionBtn: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionBtnText: {fontWeight: '700', fontSize: 13},
  outlineBtn: {
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  outlineBtnText: {fontWeight: '600', fontSize: 13},
  searchInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  center: {padding: 40, alignItems: 'center'},
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  rowBetween: {flexDirection: 'row', alignItems: 'center', gap: 10},
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docTitle: {fontSize: 14, fontWeight: '700'},
  docMeta: {fontSize: 12, marginTop: 1},
  statusCode: {
    fontSize: 10,
    fontFamily: 'monospace',
    fontWeight: '700',
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 8,
  },
  mono: {fontSize: 11, fontFamily: 'monospace'},
  emptyTitle: {fontSize: 15, fontWeight: '700'},
  emptySub: {fontSize: 12, lineHeight: 18},
});
