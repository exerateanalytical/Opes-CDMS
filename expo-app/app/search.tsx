import {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useRouter} from 'expo-router';
import {ChevronRight, FileText, FolderArchive, Search, ShieldCheck, User} from 'lucide-react-native';
import {
  fetchGlobalSearch,
  type GlobalSearchResponse,
  type MobilePatientRecord,
} from '../src/lib/api';
import {loadCachedPatients, loadCachedRecords} from '../src/lib/offlineCache';
import {useMobileTheme} from '../src/theme';

export default function UnifiedSearchScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [offlineFallback, setOfflineFallback] = useState(false);
  const [results, setResults] = useState<GlobalSearchResponse | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      setOfflineFallback(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      void fetchGlobalSearch(trimmed)
        .then((res) => {
          if (!cancelled) {
            setResults(res);
            setOfflineFallback(false);
          }
        })
        .catch(async () => {
          // Offline local fallback across cached patients & records
          const [cachedP, cachedR] = await Promise.all([
            loadCachedPatients<MobilePatientRecord>(),
            loadCachedRecords<{id: number; uid: string; title: string; patientName?: string; status: string}>(),
          ]);
          const qLower = trimmed.toLowerCase();
          if (!cancelled) {
            setOfflineFallback(true);
            setResults({
              query: trimmed,
              patients: cachedP.patients
                .filter(
                  (p: MobilePatientRecord) =>
                    p.fullName.toLowerCase().includes(qLower) ||
                    p.mrn.toLowerCase().includes(qLower) ||
                    (p.wardUnit || '').toLowerCase().includes(qLower),
                )
                .slice(0, 10),
              documents: cachedR.records
                .filter(
                  (d) =>
                    d.title.toLowerCase().includes(qLower) ||
                    d.uid.toLowerCase().includes(qLower) ||
                    (d.patientName || '').toLowerCase().includes(qLower),
                )
                .slice(0, 10),
              templates: [],
              vaultFiles: [],
            });
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const totalMatches =
    (results?.patients?.length || 0) +
    (results?.documents?.length || 0) +
    (results?.templates?.length || 0) +
    (results?.vaultFiles?.length || 0);

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.searchBox, {backgroundColor: colors.card, borderColor: colors.borderStrong}]}>
        <Search color={colors.textMuted} size={18} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search patients, MRN, records, forms, vault..."
          placeholderTextColor={colors.textMuted}
          autoFocus
          style={[styles.searchInput, {color: colors.textPrimary}]}
        />
      </View>

      {offlineFallback && (
        <View style={[styles.banner, {backgroundColor: colors.warningBg, borderColor: colors.warningBorder}]}>
          <Text style={[styles.bannerText, {color: colors.warningText}]}>
            Offline search: showing matches from cached patients &amp; clinical records.
          </Text>
        </View>
      )}

      {query.trim().length < 2 ? (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.title, {color: colors.textPrimary}]}>Unified Hospital Search</Text>
          <Text style={[styles.meta, {color: colors.textSecondary}]}>
            Type at least 2 characters to search across Patients, Ward Records, 1,560+ Clinical Forms, and DMS Vault files simultaneously.
          </Text>
        </View>
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textPrimary} />
        </View>
      ) : totalMatches === 0 ? (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.title, {color: colors.textPrimary}]}>No Results for "{query.trim()}"</Text>
          <Text style={[styles.meta, {color: colors.textSecondary}]}>
            Try searching by patient MRN, last name, template code (e.g. SOAP, LAB), or record UID.
          </Text>
        </View>
      ) : (
        <>
          {results?.patients && results.patients.length > 0 && (
            <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
              <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
                PATIENTS ({results.patients.length})
              </Text>
              {results.patients.map((p) => (
                <Pressable
                  key={`p-${p.id}`}
                  style={[styles.row, {borderTopColor: colors.border}]}
                  onPress={() => router.push(`/patient/${encodeURIComponent(p.mrn)}`)}
                >
                  <User color={colors.textPrimary} size={16} />
                  <View style={{flex: 1}}>
                    <Text style={[styles.rowTitle, {color: colors.textPrimary}]}>{p.fullName}</Text>
                    <Text style={[styles.rowMeta, {color: colors.textMuted}]}>
                      {p.mrn} {p.wardUnit ? `· ${p.wardUnit}` : ''} {p.bedLabel ? `· ${p.bedLabel}` : ''}
                    </Text>
                  </View>
                  <ChevronRight color={colors.textMuted} size={16} />
                </Pressable>
              ))}
            </View>
          )}

          {results?.documents && results.documents.length > 0 && (
            <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
              <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
                CLINICAL RECORDS ({results.documents.length})
              </Text>
              {results.documents.map((d) => (
                <Pressable
                  key={`d-${d.id}`}
                  style={[styles.row, {borderTopColor: colors.border}]}
                  onPress={() => router.push(`/record/${d.id}`)}
                >
                  <ShieldCheck color={colors.textPrimary} size={16} />
                  <View style={{flex: 1}}>
                    <Text style={[styles.rowTitle, {color: colors.textPrimary}]} numberOfLines={1}>
                      {d.title}
                    </Text>
                    <Text style={[styles.rowMeta, {color: colors.textMuted}]}>
                      {d.uid} · {d.status} {d.patientName ? `· ${d.patientName}` : ''}
                    </Text>
                  </View>
                  <ChevronRight color={colors.textMuted} size={16} />
                </Pressable>
              ))}
            </View>
          )}

          {results?.templates && results.templates.length > 0 && (
            <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
              <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
                CLINICAL FORM TEMPLATES ({results.templates.length})
              </Text>
              {results.templates.map((tpl) => (
                <Pressable
                  key={`t-${tpl.code}`}
                  style={[styles.row, {borderTopColor: colors.border}]}
                  onPress={() => router.push(`/form/${encodeURIComponent(tpl.code)}`)}
                >
                  <FileText color={colors.textPrimary} size={16} />
                  <View style={{flex: 1}}>
                    <Text style={[styles.rowTitle, {color: colors.textPrimary}]} numberOfLines={1}>
                      {tpl.title}
                    </Text>
                    <Text style={[styles.rowMeta, {color: colors.textMuted}]}>
                      {tpl.code} · {tpl.departmentCode} · {tpl.pageSize || 'A4'}
                    </Text>
                  </View>
                  <ChevronRight color={colors.textMuted} size={16} />
                </Pressable>
              ))}
            </View>
          )}

          {results?.vaultFiles && results.vaultFiles.length > 0 && (
            <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
              <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
                DMS VAULT FILES ({results.vaultFiles.length})
              </Text>
              {results.vaultFiles.map((f) => (
                <Pressable
                  key={`v-${f.id}`}
                  style={[styles.row, {borderTopColor: colors.border}]}
                  onPress={() => router.push('/vault')}
                >
                  <FolderArchive color={colors.textPrimary} size={16} />
                  <View style={{flex: 1}}>
                    <Text style={[styles.rowTitle, {color: colors.textPrimary}]} numberOfLines={1}>
                      {f.title || f.fileName}
                    </Text>
                    <Text style={[styles.rowMeta, {color: colors.textMuted}]}>
                      {f.uid} {f.departmentCode ? `· ${f.departmentCode}` : ''}
                    </Text>
                  </View>
                  <ChevronRight color={colors.textMuted} size={16} />
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 12, paddingBottom: 36},
  center: {padding: 36, alignItems: 'center'},
  searchBox: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {flex: 1, fontSize: 14},
  banner: {borderWidth: 1, borderRadius: 10, padding: 10},
  bannerText: {fontSize: 12, fontWeight: '700'},
  card: {borderRadius: 12, borderWidth: 1, padding: 14, gap: 8},
  eyebrow: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700', letterSpacing: 0.7},
  title: {fontSize: 15, fontWeight: '700'},
  meta: {fontSize: 12, lineHeight: 18},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  rowTitle: {fontSize: 13, fontWeight: '700'},
  rowMeta: {fontSize: 11, fontFamily: 'monospace', marginTop: 2},
});
