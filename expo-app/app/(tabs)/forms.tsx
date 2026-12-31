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
import {useLocalSearchParams, useRouter} from 'expo-router';
import {WebView} from 'react-native-webview';
import {ArrowLeft, ChevronRight, CloudDownload, ExternalLink, FileText} from 'lucide-react-native';
import {API_BASE_URL, apiRequest, getAuthToken, getStoredUser} from '../../src/lib/api';
import {listCachedTemplateCodes} from '../../src/lib/offlineCache';
import {useMobileTheme} from '../../src/theme';

interface TemplateItem {
  code: string;
  title: string;
  departmentCode: string;
  documentType: string;
  pageSize: string;
}

function getAllowedHost(): string {
  try {
    return new URL(API_BASE_URL).hostname;
  } catch {
    return 'opescdms.com';
  }
}

/**
 * Native searchable OPES CDMS Forms Library connected to https://opescdms.com/api/v1/templates.
 * Tapping any clinical form opens the native offline-capable Form Filler (/form/[code]) by default,
 * with a 1-tap option to open the full Web A4/A5 Print Layout Editor.
 */
export default function FormsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{webUrl?: string}>();
  const {colors} = useMobileTheme();

  const [query, setQuery] = useState('');
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [cachedCodes, setCachedCodes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [injectedAuthJs, setInjectedAuthJs] = useState<string>('');

  useEffect(() => {
    if (params.webUrl && typeof params.webUrl === 'string') {
      setActiveUrl(params.webUrl);
    }
  }, [params.webUrl]);

  useEffect(() => {
    void listCachedTemplateCodes().then(setCachedCodes);
    void (async () => {
      const [token, user] = await Promise.all([getAuthToken(), getStoredUser()]);
      if (token && user) {
        const allowedHost = JSON.stringify(getAllowedHost());
        const nativeSessionJson = JSON.stringify({
          token,
          profile: {
            uid: `staff:${user.email}`,
            email: user.email,
            displayName: user.displayName,
            role: user.role,
            departmentCode: 'MED',
            jobTitle: '',
            facility: '',
            education: '',
            licenseNumber: '',
            licensingBody: '',
            phone: '',
            signatureDataUrl: '',
          },
        });
        setInjectedAuthJs(
          `(function(){try{if(window.location.hostname===${allowedHost}||window.location.hostname.endsWith('.'+${allowedHost})){Object.defineProperty(window,'__OPES_NATIVE_SESSION__',{value:${nativeSessionJson},configurable:true,enumerable:false,writable:true});}}catch(e){}})();true;`,
        );
      }
    })();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      const qs = query.trim() ? `&q=${encodeURIComponent(query.trim())}` : '';
      void apiRequest<{templates?: TemplateItem[]}>(`/api/v1/templates?limit=40${qs}`)
        .then((res) => {
          if (!cancelled) setTemplates(Array.isArray(res.templates) ? res.templates : []);
        })
        .catch(() => {
          if (!cancelled) {
            // Show offline cached templates if disconnected
            setTemplates(
              cachedCodes.map((code) => ({
                code,
                title: `Cached Offline Form (${code})`,
                departmentCode: 'OFFLINE',
                documentType: 'FORM',
                pageSize: 'A4',
              })),
            );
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
  }, [query, cachedCodes]);

  if (activeUrl) {
    return (
      <View style={[styles.container, {backgroundColor: colors.card}]}>
        <Pressable
          style={[styles.backBar, {backgroundColor: colors.card, borderBottomColor: colors.border}]}
          onPress={() => setActiveUrl(null)}
        >
          <ArrowLeft color={colors.textPrimary} size={16} />
          <Text style={[styles.backText, {color: colors.textPrimary}]}>Back to Forms Catalog</Text>
        </Pressable>
        <WebView
          source={{uri: activeUrl}}
          injectedJavaScriptBeforeContentLoaded={injectedAuthJs || undefined}
          allowsBackForwardNavigationGestures
          javaScriptEnabled
          domStorageEnabled
          startInLoadingState
          style={{flex: 1}}
        />
      </View>
    );
  }

  return (
    <ScrollView style={[styles.screen, {backgroundColor: colors.surface}]} contentContainerStyle={styles.content}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search 1,560+ clinical forms (SOAP, Lab, Consent)..."
        placeholderTextColor={colors.textMuted}
        style={[
          styles.searchInput,
          {backgroundColor: colors.card, borderColor: colors.borderStrong, color: colors.textPrimary},
        ]}
      />

      <Pressable
        style={[styles.openAllBtn, {backgroundColor: colors.primaryBtnBg}]}
        onPress={() => setActiveUrl(`${API_BASE_URL}/directory`)}
      >
        <Text style={[styles.openAllText, {color: colors.primaryBtnText}]}>
          Open Full Web A4/A5 Workspace (opescdms.com)
        </Text>
        <ChevronRight color={colors.primaryBtnText} size={16} />
      </Pressable>

      {cachedCodes.length > 0 && (
        <View style={[styles.cacheHint, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <CloudDownload color={colors.teal} size={15} />
          <Text style={[styles.cacheHintText, {color: colors.textSecondary}]}>
            {cachedCodes.length} clinical form{cachedCodes.length > 1 ? 's' : ''} cached on-device for offline filling
          </Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textPrimary} />
        </View>
      ) : (
        templates.map((tpl) => {
          const isCached = cachedCodes.includes(tpl.code.toUpperCase());
          return (
            <Pressable
              key={tpl.code}
              style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}
              onPress={() => router.push(`/form/${encodeURIComponent(tpl.code)}`)}
            >
              <View style={[styles.iconWrap, {backgroundColor: colors.surface, borderColor: colors.border}]}>
                <FileText color={colors.textPrimary} size={18} />
              </View>
              <View style={{flex: 1}}>
                <Text style={[styles.title, {color: colors.textPrimary}]} numberOfLines={1}>
                  {tpl.title}
                </Text>
                <Text style={[styles.meta, {color: colors.textMuted}]}>
                  {tpl.code} · {tpl.departmentCode} · {tpl.pageSize || 'A4'}
                  {isCached ? ' · OFFLINE READY' : ''}
                </Text>
              </View>
              <Pressable
                style={[styles.webChip, {borderColor: colors.borderStrong, backgroundColor: colors.surface}]}
                onPress={(e: {stopPropagation: () => void}) => {
                  e.stopPropagation();
                  setActiveUrl(`${API_BASE_URL}/forms/${encodeURIComponent(tpl.code)}`);
                }}
              >
                <ExternalLink color={colors.textPrimary} size={12} />
                <Text style={[styles.webChipText, {color: colors.textPrimary}]}>Web</Text>
              </Pressable>
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1},
  screen: {flex: 1},
  content: {padding: 16, gap: 10, paddingBottom: 32},
  backBar: {
    height: 46,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backText: {fontSize: 13, fontWeight: '700'},
  searchInput: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  openAllBtn: {
    height: 46,
    borderRadius: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  openAllText: {fontWeight: '700', fontSize: 13},
  cacheHint: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cacheHintText: {fontSize: 12, fontWeight: '600', flex: 1},
  center: {padding: 36, alignItems: 'center'},
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {fontSize: 14, fontWeight: '700'},
  meta: {fontSize: 11, fontFamily: 'monospace', marginTop: 2},
  webChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  webChipText: {fontSize: 11, fontWeight: '700'},
});
