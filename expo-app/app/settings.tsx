import {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {useRouter} from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';
import {Building2, CloudOff, Fingerprint, Globe, Moon, RefreshCw, UserCog} from 'lucide-react-native';
import {useOfflineSync} from '../src/hooks/useAutoOfflineSync';
import {useOtaUpdates} from '../src/hooks/useOtaUpdates';
import {
  API_BASE_URL,
  fetchInstitutions,
  fetchOtaServerManifest,
  getActiveTenantId,
  setActiveTenantId,
  type MobileInstitutionCampus,
} from '../src/lib/api';
import {useMobileI18n} from '../src/lib/i18n';
import {
  loadMobilePreferences,
  saveMobilePreferences,
  SUPPORTED_MOBILE_LANGUAGES,
} from '../src/lib/offlineCache';
import {useMobileTheme, type ThemeMode} from '../src/theme';

export default function SettingsScreen() {
  const router = useRouter();
  const ota = useOtaUpdates();
  const sync = useOfflineSync();
  const {colors, mode: themeMode, setThemeMode} = useMobileTheme();
  const {language: selectedLang, setLanguage: setAppLanguage} = useMobileI18n();

  const [manifestStatus, setManifestStatus] = useState<string>('Checking...');
  const [capabilities, setCapabilities] = useState<string[]>([]);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricNote, setBiometricNote] = useState<string | null>(null);
  const [campuses, setCampuses] = useState<MobileInstitutionCampus[]>([]);
  const [activeCampusId, setActiveCampusIdState] = useState<number | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  useEffect(() => {
    void fetchOtaServerManifest()
      .then((m) => {
        setManifestStatus(`Connected · ${m.apiBaseUrl}`);
        setCapabilities(m.capabilities);
      })
      .catch(() => {
        setManifestStatus('Offline or unreachable');
      });

    void loadMobilePreferences().then((p) => {
      setBiometricEnabled(p.biometricLockEnabled);
    });

    void Promise.all([
      fetchInstitutions().catch(() => ({institutions: []})),
      getActiveTenantId(),
    ]).then(([instRes, tenantId]) => {
      setCampuses(instRes.institutions || []);
      setActiveCampusIdState(tenantId);
    });

    void sync.refreshCounts();
  }, [sync]);

  const handleSelectLanguage = async (code: string, _rtl?: boolean) => {
    await setAppLanguage(code);
  };

  const handleToggleBiometric = async (nextVal: boolean) => {
    setBiometricNote(null);
    if (nextVal) {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !enrolled) {
        setBiometricNote('No Face ID / Fingerprint enrolled on this device.');
        return;
      }
      const auth = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Confirm biometrics to enable OPES CDMS lock',
      });
      if (!auth.success) {
        setBiometricNote('Biometric verification cancelled.');
        return;
      }
    }
    setBiometricEnabled(nextVal);
    const prefs = await loadMobilePreferences();
    await saveMobilePreferences({...prefs, language: selectedLang, biometricLockEnabled: nextVal});
    setBiometricNote(nextVal ? 'Biometric app lock enabled.' : 'Biometric app lock disabled.');
  };

  const handleSelectCampus = async (campus: MobileInstitutionCampus | null) => {
    const nextId = campus ? campus.id : null;
    setActiveCampusIdState(nextId);
    await setActiveTenantId(nextId);
    const prefs = await loadMobilePreferences();
    await saveMobilePreferences({
      ...prefs,
      activeTenantId: nextId,
      activeTenantName: campus ? campus.name : '',
    });
  };

  const handleManualSync = async () => {
    const res = await sync.syncNow();
    setSyncNotice(
      res.syncedEdits > 0 || res.syncedForms > 0
        ? `Synced ${res.syncedForms} form(s) and ${res.syncedEdits} edit(s) to opescdms.com.`
        : 'All queued forms and edits are up to date.',
    );
  };

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
    >
      {/* Clinician Profile, Saved Signature & Shift Switch */}
      <Pressable
        style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}
        onPress={() => router.push('/profile')}
      >
        <View style={styles.row}>
          <View style={styles.rowIcon}>
            <UserCog color={colors.teal} size={18} />
            <View>
              <Text style={[styles.labelStrong, {color: colors.textPrimary}]}>
                Clinician Profile, E-Signature &amp; Shift PIN
              </Text>
              <Text style={[styles.meta, {color: colors.textSecondary}]}>
                Save reusable touch signature &amp; switch ward shifts
              </Text>
            </View>
          </View>
        </View>
      </Pressable>

      {/* Night-Shift Dark Mode */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <View style={styles.rowIcon}>
          <Moon color={colors.textPrimary} size={16} />
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>APPEARANCE · NIGHT-SHIFT DARK MODE</Text>
        </View>
        <View style={styles.modeRow}>
          {(
            [
              {key: 'light', label: 'Clinical Light'},
              {key: 'dark', label: 'Night Shift Dark'},
              {key: 'system', label: 'System'},
            ] as Array<{key: ThemeMode; label: string}>
          ).map((opt) => {
            const active = themeMode === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => void setThemeMode(opt.key)}
                style={[
                  styles.modeChip,
                  {
                    backgroundColor: active ? colors.primaryBtnBg : colors.surface,
                    borderColor: active ? colors.primaryBtnBg : colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.modeChipText, {color: active ? colors.primaryBtnText : colors.textPrimary}]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Multi-Campus Hospital Switcher */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <View style={styles.rowIcon}>
          <Building2 color={colors.textPrimary} size={16} />
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>ACTIVE HOSPITAL CAMPUS</Text>
        </View>
        <View style={styles.langGrid}>
          <Pressable
            onPress={() => void handleSelectCampus(null)}
            style={[
              styles.langChip,
              {
                backgroundColor: activeCampusId === null ? colors.primaryBtnBg : colors.surface,
                borderColor: colors.borderStrong,
              },
            ]}
          >
            <Text style={[styles.langChipText, {color: activeCampusId === null ? colors.primaryBtnText : colors.textPrimary}]}>
              Primary / All Campuses
            </Text>
          </Pressable>
          {campuses.map((c) => {
            const active = activeCampusId === c.id;
            return (
              <Pressable
                key={c.id}
                onPress={() => void handleSelectCampus(c)}
                style={[
                  styles.langChip,
                  {
                    backgroundColor: active ? colors.primaryBtnBg : colors.surface,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.langChipText, {color: active ? colors.primaryBtnText : colors.textPrimary}]}>
                  {c.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Security & Biometrics */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <View style={styles.rowIcon}>
          <Fingerprint color={colors.textPrimary} size={16} />
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>SECURITY &amp; BIOMETRIC LOCK</Text>
        </View>
        <View style={styles.row}>
          <View style={{flex: 1, paddingRight: 10}}>
            <Text style={[styles.labelStrong, {color: colors.textPrimary}]}>Face ID / Fingerprint Unlock</Text>
            <Text style={[styles.meta, {color: colors.textSecondary}]}>
              Require device biometrics when resuming clinical charts
            </Text>
          </View>
          <Switch value={biometricEnabled} onValueChange={(v: boolean) => void handleToggleBiometric(v)} />
        </View>
        {biometricNote && <Text style={[styles.meta, {color: colors.textSecondary}]}>{biometricNote}</Text>}
      </View>

      {/* Offline Queue & Background Auto-Sync */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <View style={styles.rowIcon}>
          <CloudOff color={colors.textPrimary} size={16} />
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>AUTOMATIC OFFLINE SYNC QUEUE</Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, {color: colors.textSecondary}]}>Queued Offline Clinical Forms</Text>
          <Text style={[styles.valueMono, {color: colors.textPrimary}]}>{sync.pendingForms}</Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, {color: colors.textSecondary}]}>Queued Offline Record Edits</Text>
          <Text style={[styles.valueMono, {color: colors.textPrimary}]}>{sync.pendingEdits}</Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, {color: colors.textSecondary}]}>Pending Offline OCR Batches</Text>
          <Text style={[styles.valueMono, {color: colors.textPrimary}]}>{sync.pendingOcr}</Text>
        </View>
        {sync.lastSyncedAt && (
          <Text style={[styles.meta, {color: colors.textMuted}]}>
            Last auto-sync: {new Date(sync.lastSyncedAt).toLocaleTimeString()}
          </Text>
        )}
        {syncNotice && <Text style={[styles.meta, {color: colors.teal}]}>{syncNotice}</Text>}
        <Pressable
          disabled={sync.syncing}
          style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
          onPress={() => void handleManualSync()}
        >
          <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>
            {sync.syncing ? 'Syncing Queued Clinical Data…' : 'Sync Queued Forms & Edits Now'}
          </Text>
        </Pressable>
        {sync.pendingOcr > 0 && (
          <Pressable
            style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
            onPress={() => router.push('/(tabs)/scan')}
          >
            <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>
              Open Scanner to Review Offline OCR Queue
            </Text>
          </Pressable>
        )}
      </View>

      {/* 20-Language + RTL Picker */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <View style={styles.rowIcon}>
          <Globe color={colors.textPrimary} size={16} />
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
            LANGUAGE &amp; RTL ({SUPPORTED_MOBILE_LANGUAGES.length} LANGUAGES)
          </Text>
        </View>
        <View style={styles.langGrid}>
          {SUPPORTED_MOBILE_LANGUAGES.map((lang) => {
            const active = selectedLang === lang.code;
            return (
              <Pressable
                key={lang.code}
                onPress={() => void handleSelectLanguage(lang.code, lang.rtl)}
                style={[
                  styles.langChip,
                  {
                    backgroundColor: active ? colors.primaryBtnBg : colors.surface,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.langChipText, {color: active ? colors.primaryBtnText : colors.textPrimary}]}>
                  {lang.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Server Endpoint */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <Text style={[styles.eyebrow, {color: colors.textMuted}]}>SERVER ENDPOINT</Text>
        <Text style={[styles.valueMono, {color: colors.textPrimary}]}>{API_BASE_URL}</Text>
        <Text style={[styles.meta, {color: colors.textSecondary}]}>{manifestStatus}</Text>
        {capabilities.length > 0 && (
          <Text style={[styles.meta, {color: colors.textMuted}]}>Features: {capabilities.join(' · ')}</Text>
        )}
      </View>

      {/* OTA Auto-Updates */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <Text style={[styles.eyebrow, {color: colors.textMuted}]}>OVER-THE-AIR (OTA) AUTO-UPDATES</Text>
        <View style={styles.row}>
          <Text style={[styles.label, {color: colors.textSecondary}]}>Channel</Text>
          <Text style={[styles.valueMono, {color: colors.textPrimary}]}>{ota.channel}</Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, {color: colors.textSecondary}]}>Runtime Version</Text>
          <Text style={[styles.valueMono, {color: colors.textPrimary}]}>{ota.runtimeVersion}</Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, {color: colors.textSecondary}]}>Bundle Mode</Text>
          <Text style={[styles.valueMono, {color: colors.textPrimary}]}>
            {ota.isEmbeddedLaunch ? 'Embedded Binary' : 'OTA Bundle'}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, {color: colors.textSecondary}]}>Update ID</Text>
          <Text style={[styles.valueMono, {color: colors.textPrimary}]}>
            {ota.updateId ? ota.updateId.slice(0, 12) : 'Built-in'}
          </Text>
        </View>
        {ota.lastCheckedAt && (
          <Text style={[styles.meta, {color: colors.textMuted}]}>
            Last checked: {new Date(ota.lastCheckedAt).toLocaleString()}
          </Text>
        )}
        {ota.error && <Text style={[styles.errorText, {color: colors.dangerText}]}>{ota.error}</Text>}

        {ota.updateReady ? (
          <Pressable
            style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
            onPress={() => void ota.reloadNow()}
          >
            <RefreshCw color={colors.primaryBtnText} size={16} />
            <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
              Restart &amp; Apply OTA Update
            </Text>
          </Pressable>
        ) : (
          <Pressable
            style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
            disabled={ota.checking || ota.downloading}
            onPress={() => void ota.checkAndApply(true)}
          >
            {ota.checking || ota.downloading ? (
              <ActivityIndicator color={colors.primaryBtnText} />
            ) : (
              <>
                <RefreshCw color={colors.primaryBtnText} size={16} />
                <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
                  Check for OTA Update Now
                </Text>
              </>
            )}
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 14, paddingBottom: 36},
  card: {borderRadius: 14, borderWidth: 1, padding: 16, gap: 10},
  rowIcon: {flexDirection: 'row', alignItems: 'center', gap: 8},
  eyebrow: {fontSize: 10, fontWeight: '700', letterSpacing: 1},
  row: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  label: {fontSize: 13},
  labelStrong: {fontSize: 14, fontWeight: '700'},
  valueMono: {fontSize: 13, fontFamily: 'monospace', fontWeight: '700'},
  meta: {fontSize: 12},
  errorText: {fontSize: 12, fontWeight: '600'},
  modeRow: {flexDirection: 'row', gap: 8},
  modeChip: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeChipText: {fontSize: 12, fontWeight: '700'},
  langGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  langChip: {paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1},
  langChipText: {fontSize: 12, fontWeight: '600'},
  primaryBtn: {
    marginTop: 6,
    height: 46,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {fontWeight: '700', fontSize: 13},
  outlineBtn: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: {fontWeight: '700', fontSize: 12},
});
