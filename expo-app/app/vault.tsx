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
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {Download, FileArchive} from 'lucide-react-native';
import {
  API_BASE_URL,
  fetchVaultFiles,
  getAuthToken,
  type MobileVaultFile,
} from '../src/lib/api';
import {COLORS} from '../src/theme';

export default function VaultScreen() {
  const [files, setFiles] = useState<MobileVaultFile[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const load = useCallback(async (q = '', isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setStatusNote(null);
    try {
      const res = await fetchVaultFiles(q);
      setFiles(res.files ?? []);
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Sign in to browse DMS Vault.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void load(query), 220);
    return () => clearTimeout(timer);
  }, [query, load]);

  const handleOpenVaultFile = async (file: MobileVaultFile) => {
    setDownloadingId(file.id);
    setStatusNote(null);
    try {
      const token = await getAuthToken();
      const safeName = (file.fileName || `${file.uid}.pdf`).replace(/[^a-zA-Z0-9._-]/g, '_');
      const localUri = `${FileSystem.cacheDirectory || ''}${safeName}`;
      const res = await FileSystem.downloadAsync(
        `${API_BASE_URL}/api/v1/dms/vault/${file.id}/download`,
        localUri,
        token ? {headers: {Authorization: `Bearer ${token}`}} : undefined,
      );
      if (res.status !== 200) {
        throw new Error(`Unable to download file (HTTP ${res.status}).`);
      }
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(res.uri, {
          mimeType: file.mimeType || 'application/pdf',
          dialogTitle: file.title,
        });
      } else {
        setStatusNote(`Saved to device cache: ${safeName}`);
      }
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Could not open vaulted file.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(query, true)} />}
    >
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search vaulted PDFs, scans, consents, MRN..."
        style={styles.searchInput}
      />

      {statusNote && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{statusNote}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.navy} />
        </View>
      ) : files.length === 0 ? (
        <View style={styles.emptyCard}>
          <FileArchive color={COLORS.textMuted} size={24} />
          <Text style={styles.emptyTitle}>No Vault Files Found</Text>
          <Text style={styles.emptySub}>
            Scanned paper reports archived from OCR and uploaded hospital PDFs appear here.
          </Text>
        </View>
      ) : (
        files.map((file) => (
          <View key={file.id} style={styles.card}>
            <View style={{flex: 1}}>
              <Text style={styles.uid}>
                {file.uid} · {file.departmentCode}
                {file.patientMrn ? ` · ${file.patientMrn}` : ''}
              </Text>
              <Text style={styles.title} numberOfLines={2}>
                {file.title}
              </Text>
              <Text style={styles.meta}>
                {file.fileName} · {new Date(file.createdAt).toLocaleDateString()}
              </Text>
            </View>
            <Pressable
              style={styles.downloadBtn}
              disabled={downloadingId === file.id}
              onPress={() => void handleOpenVaultFile(file)}
            >
              {downloadingId === file.id ? (
                <ActivityIndicator color={COLORS.white} size="small" />
              ) : (
                <>
                  <Download color={COLORS.white} size={14} />
                  <Text style={styles.downloadText}>Open</Text>
                </>
              )}
            </Pressable>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: COLORS.surface},
  content: {padding: 16, gap: 10, paddingBottom: 32},
  searchInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.white,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.navy,
  },
  notice: {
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  uid: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700', color: COLORS.textMuted},
  title: {fontSize: 14, fontWeight: '700', color: COLORS.navy, marginTop: 2},
  meta: {fontSize: 11, color: COLORS.textSecondary, marginTop: 2},
  downloadBtn: {
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: COLORS.navy,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  downloadText: {color: COLORS.white, fontSize: 12, fontWeight: '700'},
});
