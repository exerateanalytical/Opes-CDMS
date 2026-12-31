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
import {useMobileTheme} from '../src/theme';

export default function VaultScreen() {
  const {colors} = useMobileTheme();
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
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(query, true)} />}
    >
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search vaulted PDFs, scans, consents, MRN..."
        placeholderTextColor={colors.textMuted}
        style={[
          styles.searchInput,
          {backgroundColor: colors.white, borderColor: colors.borderStrong, color: colors.textPrimary},
        ]}
      />

      {statusNote && (
        <View style={[styles.notice, {backgroundColor: colors.card, borderColor: colors.primaryBtnBg}]}>
          <Text style={[styles.noticeText, {color: colors.textPrimary}]}>{statusNote}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textPrimary} />
        </View>
      ) : files.length === 0 ? (
        <View style={[styles.emptyCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <FileArchive color={colors.textMuted} size={24} />
          <Text style={[styles.emptyTitle, {color: colors.textPrimary}]}>No Vault Files Found</Text>
          <Text style={[styles.emptySub, {color: colors.textSecondary}]}>
            Scanned paper reports archived from OCR and uploaded hospital PDFs appear here.
          </Text>
        </View>
      ) : (
        files.map((file) => (
          <View key={file.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <View style={{flex: 1}}>
              <Text style={[styles.uid, {color: colors.textMuted}]}>
                {file.uid} · {file.departmentCode}
                {file.patientMrn ? ` · ${file.patientMrn}` : ''}
              </Text>
              <Text style={[styles.title, {color: colors.textPrimary}]} numberOfLines={2}>
                {file.title}
              </Text>
              <Text style={[styles.meta, {color: colors.textSecondary}]}>
                {file.fileName} · {new Date(file.createdAt).toLocaleDateString()}
              </Text>
            </View>
            <Pressable
              style={[styles.downloadBtn, {backgroundColor: colors.primaryBtnBg}]}
              disabled={downloadingId === file.id}
              onPress={() => void handleOpenVaultFile(file)}
            >
              {downloadingId === file.id ? (
                <ActivityIndicator color={colors.primaryBtnText} size="small" />
              ) : (
                <>
                  <Download color={colors.primaryBtnText} size={14} />
                  <Text style={[styles.downloadText, {color: colors.primaryBtnText}]}>Open</Text>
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
  screen: {flex: 1},
  content: {padding: 16, gap: 10, paddingBottom: 32},
  searchInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  notice: {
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  uid: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700'},
  title: {fontSize: 14, fontWeight: '700', marginTop: 2},
  meta: {fontSize: 11, marginTop: 2},
  downloadBtn: {
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  downloadText: {fontSize: 12, fontWeight: '700'},
});
