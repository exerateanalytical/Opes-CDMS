import {useCallback, useEffect, useMemo, useState} from 'react';

declare function require(id: string): number;
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect, useRouter} from 'expo-router';
import {
  ArrowRight,
  BarChart3,
  BedDouble,
  Bell,
  Building2,
  CalendarClock,
  ClipboardCheck,
  CloudOff,
  Eye,
  FileText,
  FlaskConical,
  FolderArchive,
  LogOut,
  MessageSquare,
  Pill,
  QrCode,
  Receipt,
  RefreshCw,
  Rocket,
  ScanText,
  Search,
  Settings,
  ShieldCheck,
  Stethoscope,
  UserCog,
} from 'lucide-react-native';
import {useOfflineSync} from '../../src/hooks/useAutoOfflineSync';
import {useOtaUpdates} from '../../src/hooks/useOtaUpdates';
import {
  API_BASE_URL,
  clearAuthSession,
  fetchOtaServerManifest,
  getStoredUser,
  loginWithStaffCredentials,
  loginWithStaffPin,
  verifyStaffMfaLogin,
  type MobileAuthUser,
} from '../../src/lib/api';
import {useMobileI18n} from '../../src/lib/i18n';
import {loadMobilePreferences} from '../../src/lib/offlineCache';
import {registerForHospitalPushNotifications} from '../../src/lib/pushNotifications';
import {getAllMobileModules, resolveRoleHomeConfig, type MobileModuleKey} from '../../src/lib/roleConfig';
import {useMobileTheme} from '../../src/theme';

export default function HomeScreen() {
  const router = useRouter();
  const ota = useOtaUpdates();
  const {t} = useMobileI18n();
  const {colors} = useMobileTheme();
  const sync = useOfflineSync();

  const [user, setUser] = useState<MobileAuthUser | null>(null);
  const [activeCampusName, setActiveCampusName] = useState<string>('');
  const [showAllModules, setShowAllModules] = useState(false);

  const [authMode, setAuthMode] = useState<'password' | 'pin'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [serverReady, setServerReady] = useState<boolean | null>(null);

  useEffect(() => {
    void fetchOtaServerManifest()
      .then(() => setServerReady(true))
      .catch(() => setServerReady(false));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void getStoredUser().then(setUser);
      void loadMobilePreferences().then((p) => setActiveCampusName(p.activeTenantName || ''));
      void sync.refreshCounts();
    }, [sync]),
  );

  const roleConfig = useMemo(() => resolveRoleHomeConfig(user?.role), [user?.role]);
  const activeModules = useMemo(
    () => (showAllModules ? getAllMobileModules() : roleConfig),
    [showAllModules, roleConfig],
  );

  const moduleCatalog: Record<
    MobileModuleKey,
    {title: string; sub: string; route: string; icon: (c: string) => React.ReactNode; accent?: boolean}
  > = useMemo(
    () => ({
      rounds: {
        title: 'Bedside Rounds',
        sub: '1-tap vitals, meds & notes',
        route: '/rounds',
        icon: (c) => <ClipboardCheck color={c} size={20} />,
        accent: true,
      },
      'ward-ops': {
        title: 'Inpatient Hub',
        sub: 'Beds, SBAR, eMAR, Triage',
        route: '/ward-ops',
        icon: (c) => <Stethoscope color={c} size={20} />,
        accent: true,
      },
      patients: {
        title: t('home.wardsTitle'),
        sub: 'Admit, vitals & NEWS2',
        route: '/(tabs)/patients',
        icon: (c) => <BedDouble color={c} size={20} />,
      },
      inbox: {
        title: t('home.inboxTitle'),
        sub: 'Co-signs & critical alerts',
        route: '/inbox',
        icon: (c) => <Bell color={c} size={20} />,
      },
      pharmacy: {
        title: 'Pharmacy Queue',
        sub: 'Dispense Rx & stock SKU',
        route: '/pharmacy',
        icon: (c) => <Pill color={c} size={20} />,
        accent: true,
      },
      'lab-lis': {
        title: 'Lab & LIS',
        sub: 'Specimens & panic alerts',
        route: '/lab-lis',
        icon: (c) => <FlaskConical color={c} size={20} />,
        accent: true,
      },
      schedule: {
        title: 'Doctor Schedule',
        sub: 'Outpatient slots & check-in',
        route: '/schedule',
        icon: (c) => <CalendarClock color={c} size={20} />,
      },
      billing: {
        title: 'Fast Billing',
        sub: '1-tap charges & claims',
        route: '/billing',
        icon: (c) => <Receipt color={c} size={20} />,
        accent: true,
      },
      executive: {
        title: 'Executive KPIs',
        sub: 'Occupancy, RCM & risks',
        route: '/executive',
        icon: (c) => <BarChart3 color={c} size={20} />,
        accent: true,
      },
      messaging: {
        title: 'SMS / WhatsApp',
        sub: 'Reminders & lab results',
        route: '/messaging',
        icon: (c) => <MessageSquare color={c} size={20} />,
      },
      'pilot-setup': {
        title: 'Pilot Setup',
        sub: 'Go-live hospital wizard',
        route: '/pilot-setup',
        icon: (c) => <Rocket color={c} size={20} />,
      },
      forms: {
        title: t('home.formsTitle'),
        sub: '1,560+ offline-safe forms',
        route: '/(tabs)/forms',
        icon: (c) => <FileText color={c} size={20} />,
      },
      records: {
        title: t('home.recordsTitle'),
        sub: '1-tap E-sign & PDFs',
        route: '/(tabs)/records',
        icon: (c) => <ShieldCheck color={c} size={20} />,
      },
      vault: {
        title: t('home.vaultTitle'),
        sub: 'Archived scans & PDFs',
        route: '/vault',
        icon: (c) => <FolderArchive color={c} size={20} />,
      },
      verify: {
        title: t('home.verifyTitle'),
        sub: 'Doc QR & wristbands',
        route: '/verify',
        icon: (c) => <QrCode color={c} size={20} />,
      },
    }),
    [t],
  );

  const handleSignIn = async () => {
    if (mfaChallengeToken) {
      if (!mfaCode.trim()) {
        setAuthError(t('home.mfaPrompt'));
        return;
      }
      setAuthBusy(true);
      setAuthError(null);
      try {
        const res = await verifyStaffMfaLogin(mfaChallengeToken, mfaCode.trim());
        setUser(res.user);
        setMfaChallengeToken(null);
        setMfaCode('');
        setPassword('');
        void registerForHospitalPushNotifications();
        void sync.syncNow();
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Invalid MFA code.');
      } finally {
        setAuthBusy(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setAuthError(
        authMode === 'pin'
          ? 'Enter your Staff ID / Username and 4–6 digit Ward PIN.'
          : 'Enter your Staff ID or Email and password.',
      );
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    try {
      if (authMode === 'pin') {
        const res = await loginWithStaffPin(email.trim(), password.trim());
        setUser(res.user);
        setPassword('');
        void registerForHospitalPushNotifications();
        void sync.syncNow();
      } else {
        const res = await loginWithStaffCredentials(email.trim(), password);
        if (res.mfaRequired) {
          setMfaChallengeToken(res.challengeToken);
          setMfaCode('');
        } else {
          setUser(res.user);
          setPassword('');
          void registerForHospitalPushNotifications();
          void sync.syncNow();
        }
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
    >
      {/* Live OTA Update Ready Banner */}
      {ota.updateReady && (
        <View style={[styles.otaBanner, {backgroundColor: colors.primaryBtnBg}]}>
          <View style={{flex: 1}}>
            <Text style={styles.otaTitle}>Update Downloaded (Over-the-Air)</Text>
            <Text style={styles.otaSub}>Restart now to load the latest clinical release.</Text>
          </View>
          <Pressable style={styles.otaBtn} onPress={() => void ota.reloadNow()}>
            <RefreshCw color="#0F2942" size={14} />
            <Text style={styles.otaBtnText}>Apply</Text>
          </Pressable>
        </View>
      )}

      {/* Brand Identity Card */}
      <View style={[styles.brandCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <Image source={require('../../assets/icon.png')} style={[styles.appIcon, {borderColor: colors.border}]} />
        <View style={{flex: 1}}>
          <Text style={[styles.brandTitle, {color: colors.textPrimary}]}>OPES CDMS</Text>
          <Text style={[styles.brandMeta, {color: colors.textSecondary}]}>
            {API_BASE_URL.replace(/^https?:\/\//, '')}
            {activeCampusName ? ` · ${activeCampusName}` : ''}
          </Text>
          <Text style={[styles.brandStatus, {color: colors.textMuted}]}>
            {serverReady === true
              ? 'Connected · Auto-Sync & OTA Active'
              : serverReady === false
                ? 'Offline Mode · Local Queue Ready'
                : 'Connecting to opescdms.com...'}
          </Text>
        </View>
        <Pressable
          style={[styles.iconBtn, {backgroundColor: colors.surface, borderColor: colors.border}]}
          accessibilityLabel="Clinician Profile & Campus"
          onPress={() => router.push('/profile')}
        >
          <UserCog color={colors.textPrimary} size={19} />
        </Pressable>
        <Pressable
          style={[styles.iconBtn, {backgroundColor: colors.surface, borderColor: colors.border}]}
          accessibilityLabel="App Settings & Night Mode"
          onPress={() => router.push('/settings')}
        >
          <Settings color={colors.textPrimary} size={19} />
        </Pressable>
      </View>

      {/* Unified Global Search Bar */}
      <Pressable
        style={[styles.searchTrigger, {backgroundColor: colors.card, borderColor: colors.borderStrong}]}
        onPress={() => router.push('/search')}
      >
        <Search color={colors.textMuted} size={17} />
        <Text style={[styles.searchPlaceholder, {color: colors.textMuted}]}>
          Search patients, MRN, records, forms, vault...
        </Text>
      </Pressable>

      {/* Dual Fast-Path Bedside Launchers (Rounds + OCR Scan) */}
      <View style={styles.quickHeroRow}>
        <Pressable
          style={[styles.quickHeroCard, {backgroundColor: colors.primaryBtnBg}]}
          onPress={() => router.push('/rounds')}
        >
          <View style={styles.primaryCtaIcon}>
            <ClipboardCheck color={colors.primaryBtnText} size={20} />
          </View>
          <Text style={[styles.quickHeroTitle, {color: colors.primaryBtnText}]}>Start Rounds</Text>
          <Text style={styles.quickHeroSub}>1-tap vitals &amp; due meds</Text>
        </Pressable>

        <Pressable
          style={[styles.quickHeroCard, {backgroundColor: colors.teal}]}
          onPress={() => router.push('/(tabs)/scan')}
        >
          <View style={styles.primaryCtaIcon}>
            <ScanText color="#FFFFFF" size={20} />
          </View>
          <Text style={[styles.quickHeroTitle, {color: '#FFFFFF'}]}>Scan to Ward</Text>
          <Text style={[styles.quickHeroSub, {color: '#E0F2FE'}]}>Crisp OCR + eMAR</Text>
        </Pressable>
      </View>

      {/* Specialty Operations Shortcut (v1.7.0 Mobile Parity) */}
      <Pressable
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: 12,
          paddingHorizontal: 14,
          paddingVertical: 12,
        }}
        onPress={() => router.push('/specialty-ops' as never)}
      >
        <View style={{flex: 1, paddingRight: 8}}>
          <Text style={{fontSize: 14, fontWeight: '700', color: colors.textPrimary}}>
            Radiology, OR, Blood Bank &amp; Referrals
          </Text>
          <Text style={{fontSize: 12, color: colors.textMuted, marginTop: 2}}>
            Live imaging queue, WHO surgical checklist, blood units &amp; transfers
          </Text>
        </View>
        <ArrowRight color={colors.teal} size={18} />
      </Pressable>

      {/* Command Wallboard, Incidents & Housekeeping Shortcut (v1.9.0 Mobile Parity) */}
      <Pressable
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: 12,
          paddingHorizontal: 14,
          paddingVertical: 12,
        }}
        onPress={() => router.push('/command-ops' as never)}
      >
        <View style={{flex: 1, paddingRight: 8}}>
          <Text style={{fontSize: 14, fontWeight: '700', color: colors.textPrimary}}>
            Wallboard, Incidents &amp; Housekeeping
          </Text>
          <Text style={{fontSize: 12, color: colors.textMuted, marginTop: 2}}>
            Live command KPIs, safety reports &amp; 1-tap bed clean verification
          </Text>
        </View>
        <ArrowRight color={colors.teal} size={18} />
      </Pressable>

      {/* Automatic Offline Sync Status Strip */}
      {sync.totalPending > 0 && (
        <View style={[styles.offlineBanner, {backgroundColor: colors.warningBg, borderColor: colors.warningBorder}]}>
          <CloudOff color={colors.warningText} size={18} />
          <View style={{flex: 1}}>
            <Text style={[styles.offlineTitle, {color: colors.warningText}]}>
              {sync.totalPending} Offline Item{sync.totalPending > 1 ? 's' : ''} Pending Sync
            </Text>
            <Text style={[styles.offlineSub, {color: colors.textSecondary}]}>
              {sync.pendingForms} form{sync.pendingForms === 1 ? '' : 's'} · {sync.pendingEdits} edit
              {sync.pendingEdits === 1 ? '' : 's'} · {sync.pendingOcr} OCR scan
              {sync.pendingOcr === 1 ? '' : 's'}
            </Text>
          </View>
          <Pressable
            style={[styles.syncNowBtn, {backgroundColor: colors.primaryBtnBg}]}
            disabled={sync.syncing}
            onPress={() => {
              if (sync.pendingEdits > 0 || sync.pendingForms > 0) {
                void sync.syncNow();
              } else {
                router.push('/(tabs)/scan');
              }
            }}
          >
            <Text style={styles.syncNowText}>{sync.syncing ? 'Syncing…' : 'Sync'}</Text>
          </Pressable>
        </View>
      )}

      {/* Role-Scoped Workspace Header & Show All Toggle */}
      <View style={styles.rowBetween}>
        <Text style={[styles.sectionHeading, {color: colors.textSecondary}]}>
          {showAllModules ? 'All Hospital Modules' : roleConfig.roleLabel}
        </Text>
        <Pressable
          style={[styles.roleToggleChip, {backgroundColor: colors.card, borderColor: colors.borderStrong}]}
          onPress={() => setShowAllModules((v) => !v)}
        >
          <Eye color={colors.teal} size={13} />
          <Text style={[styles.roleToggleText, {color: colors.textPrimary}]}>
            {showAllModules ? 'Role View' : 'Show All'}
          </Text>
        </Pressable>
      </View>

      {/* Primary Role-Tailored Modules */}
      <View style={styles.grid}>
        {activeModules.primaryModules.map((key) => {
          const item = moduleCatalog[key];
          return (
            <Pressable
              key={key}
              style={[styles.tile, {backgroundColor: colors.card, borderColor: colors.border}]}
              onPress={() => router.push(item.route as never)}
            >
              {item.icon(item.accent ? colors.teal : colors.textPrimary)}
              <Text style={[styles.tileTitle, {color: colors.textPrimary}]}>{item.title}</Text>
              <Text style={[styles.tileSub, {color: colors.textMuted}]}>{item.sub}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Secondary / Supporting Tools */}
      {activeModules.secondaryModules.length > 0 && (
        <View style={styles.sectionBlock}>
          <Text style={[styles.sectionHeading, {color: colors.textSecondary}]}>
            More Tools &amp; Pilot Operations
          </Text>
          <View style={styles.grid}>
            {activeModules.secondaryModules.map((key) => {
              const item = moduleCatalog[key];
              return (
                <Pressable
                  key={key}
                  style={[styles.tile, {backgroundColor: colors.card, borderColor: colors.border}]}
                  onPress={() => router.push(item.route as never)}
                >
                  {item.icon(item.accent ? colors.teal : colors.textPrimary)}
                  <Text style={[styles.tileTitle, {color: colors.textPrimary}]}>{item.title}</Text>
                  <Text style={[styles.tileSub, {color: colors.textMuted}]}>{item.sub}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {/* Pilot Go-Live Shortcut Strip */}
      <Pressable
        style={[styles.pilotStrip, {backgroundColor: colors.card, borderColor: colors.borderStrong}]}
        onPress={() => router.push('/pilot-setup')}
      >
        <Rocket color={colors.teal} size={18} />
        <View style={{flex: 1}}>
          <Text style={[styles.tileTitle, {color: colors.textPrimary}]}>Hospital Pilot Setup Wizard</Text>
          <Text style={[styles.tileSub, {color: colors.textMuted}]}>
            Branding, campus, ward beds, shift PIN &amp; SMS gateway check
          </Text>
        </View>
        <ArrowRight color={colors.textMuted} size={16} />
      </Pressable>

      {/* Staff Authentication Card */}
      {user ? (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <View style={styles.rowBetween}>
            <View style={{flex: 1}}>
              <Text style={[styles.cardEyebrow, {color: colors.textMuted}]}>SIGNED IN CLINICIAN</Text>
              <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>{user.displayName}</Text>
              <Text style={[styles.cardMeta, {color: colors.textSecondary}]}>
                {user.email} · {user.role}
              </Text>
            </View>
            <Pressable
              style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
              onPress={() => router.push('/profile')}
            >
              <Building2 color={colors.textPrimary} size={14} />
              <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Shift / Campus</Text>
            </Pressable>
          </View>
          <Pressable
            style={[styles.outlineBtn, {borderColor: colors.borderStrong, justifyContent: 'center'}]}
            onPress={async () => {
              await clearAuthSession();
              setUser(null);
            }}
          >
            <LogOut color={colors.textPrimary} size={14} />
            <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Sign Out</Text>
          </Pressable>
        </View>
      ) : (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.cardEyebrow, {color: colors.textMuted}]}>STAFF SIGN-IN · OPESCDMS.COM</Text>
          <View style={styles.modeRow}>
            <Pressable
              style={[
                styles.modeBtn,
                {
                  backgroundColor: authMode === 'password' ? colors.primaryBtnBg : colors.surface,
                  borderColor: colors.borderStrong,
                },
              ]}
              onPress={() => {
                setAuthMode('password');
                setPassword('');
                setAuthError(null);
              }}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  {color: authMode === 'password' ? colors.primaryBtnText : colors.textPrimary},
                ]}
              >
                Password
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.modeBtn,
                {
                  backgroundColor: authMode === 'pin' ? colors.primaryBtnBg : colors.surface,
                  borderColor: colors.borderStrong,
                },
              ]}
              onPress={() => {
                setAuthMode('pin');
                setPassword('');
                setAuthError(null);
              }}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  {color: authMode === 'pin' ? colors.primaryBtnText : colors.textPrimary},
                ]}
              >
                Ward PIN
              </Text>
            </Pressable>
          </View>
          <Text style={[styles.cardMeta, {color: colors.textSecondary}]}>
            Sign in with your OPES CDMS Staff ID or email to tailor your bedside home screen by role and sync records.
          </Text>
          {authError && (
            <Text
              style={[
                styles.errorText,
                {backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder, color: colors.dangerText},
              ]}
            >
              {authError}
            </Text>
          )}
          {mfaChallengeToken ? (
            <>
              <Text style={[styles.cardMeta, {color: colors.textSecondary}]}>{t('home.mfaPrompt')}</Text>
              <TextInput
                value={mfaCode}
                onChangeText={setMfaCode}
                placeholder="6-digit TOTP or backup code"
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                maxLength={12}
                style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
              />
              <Pressable
                style={[styles.submitBtn, {backgroundColor: colors.primaryBtnBg}, authBusy && {opacity: 0.6}]}
                disabled={authBusy}
                onPress={() => void handleSignIn()}
              >
                {authBusy ? (
                  <ActivityIndicator color={colors.primaryBtnText} />
                ) : (
                  <Text style={[styles.submitBtnText, {color: colors.primaryBtnText}]}>{t('home.mfaVerify')}</Text>
                )}
              </Pressable>
              <Pressable
                style={[styles.outlineBtn, {borderColor: colors.borderStrong, justifyContent: 'center'}]}
                onPress={() => {
                  setMfaChallengeToken(null);
                  setMfaCode('');
                  setAuthError(null);
                }}
              >
                <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Back to Credentials</Text>
              </Pressable>
            </>
          ) : (
            <>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="Staff ID or clinician@hospital.org"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                keyboardType="email-address"
                style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
              />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder={authMode === 'pin' ? '4–6 digit Ward PIN' : 'Password'}
                placeholderTextColor={colors.textMuted}
                keyboardType={authMode === 'pin' ? 'number-pad' : 'default'}
                secureTextEntry
                maxLength={authMode === 'pin' ? 6 : 128}
                style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
              />
              <Pressable
                style={[styles.submitBtn, {backgroundColor: colors.primaryBtnBg}, authBusy && {opacity: 0.6}]}
                disabled={authBusy}
                onPress={() => void handleSignIn()}
              >
                {authBusy ? (
                  <ActivityIndicator color={colors.primaryBtnText} />
                ) : (
                  <Text style={[styles.submitBtnText, {color: colors.primaryBtnText}]}>{t('home.signIn')}</Text>
                )}
              </Pressable>
            </>
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 13, paddingBottom: 32},
  otaBanner: {
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  otaTitle: {color: '#FFFFFF', fontWeight: '700', fontSize: 13},
  otaSub: {color: '#CBD5E1', fontSize: 11, marginTop: 2},
  otaBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  otaBtnText: {color: '#0F2942', fontWeight: '700', fontSize: 12},
  offlineBanner: {
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  offlineTitle: {fontWeight: '800', fontSize: 13},
  offlineSub: {fontSize: 11, marginTop: 2},
  syncNowBtn: {paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8},
  syncNowText: {color: '#FFFFFF', fontSize: 12, fontWeight: '700'},
  brandCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  appIcon: {width: 48, height: 48, borderRadius: 12, borderWidth: 1},
  brandTitle: {fontSize: 17, fontWeight: '800'},
  brandMeta: {fontSize: 11, fontFamily: 'monospace'},
  brandStatus: {fontSize: 11, marginTop: 2},
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchTrigger: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchPlaceholder: {fontSize: 13},
  quickHeroRow: {flexDirection: 'row', gap: 10},
  quickHeroCard: {
    flex: 1,
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  primaryCtaIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickHeroTitle: {fontSize: 15, fontWeight: '800'},
  quickHeroSub: {color: '#CBD5E1', fontSize: 11},
  roleToggleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  roleToggleText: {fontSize: 11, fontWeight: '700'},
  sectionBlock: {gap: 8},
  sectionHeading: {fontSize: 12, fontWeight: '700', paddingHorizontal: 2},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  tile: {
    width: '48.4%',
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 5,
    minHeight: 88,
  },
  tileTitle: {fontSize: 14, fontWeight: '700'},
  tileSub: {fontSize: 11},
  pilotStrip: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  rowBetween: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10},
  cardEyebrow: {fontSize: 10, fontWeight: '700', letterSpacing: 1},
  cardTitle: {fontSize: 15, fontWeight: '700', marginTop: 2},
  cardMeta: {fontSize: 12, lineHeight: 18},
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 46,
    fontSize: 14,
  },
  submitBtn: {
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {fontWeight: '700', fontSize: 14},
  outlineBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  outlineBtnText: {fontWeight: '600', fontSize: 12},
  modeRow: {flexDirection: 'row', gap: 8},
  modeBtn: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeBtnText: {fontSize: 12, fontWeight: '700'},
  errorText: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    fontSize: 12,
  },
});
