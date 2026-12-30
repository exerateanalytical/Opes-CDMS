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
import {
  ArrowRight,
  BedDouble,
  Building2,
  CheckCircle2,
  Circle,
  Fingerprint,
  KeyRound,
  MessageSquare,
  Rocket,
  Save,
} from 'lucide-react-native';
import {
  fetchAccountProfile,
  fetchHospitalBranding,
  fetchInstitutions,
  fetchMessagingStatus,
  fetchWardBeds,
  setOwnWardPinMobile,
  updateHospitalBranding,
} from '../src/lib/api';
import {loadMobilePreferences} from '../src/lib/offlineCache';
import {useMobileTheme} from '../src/theme';

export default function PilotSetupWizardScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Step 1: Branding
  const [hospitalName, setHospitalName] = useState('');
  const [healthDistrict, setHealthDistrict] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  // Readiness checks
  const [campusCount, setCampusCount] = useState(0);
  const [activeCampus, setActiveCampus] = useState('');
  const [bedCount, setBedCount] = useState(0);
  const [messagingReady, setMessagingReady] = useState(false);
  const [biometricsEnabled, setBiometricsEnabled] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [pinSaved, setPinSaved] = useState(false);

  // Quick Ward PIN setter
  const [newPin, setNewPin] = useState('');

  const loadChecklist = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [brandRes, instRes, bedsRes, msgRes, prefs, profileRes] = await Promise.all([
        fetchHospitalBranding().catch(() => ({branding: null})),
        fetchInstitutions().catch(() => ({institutions: []})),
        fetchWardBeds().catch(() => ({beds: []})),
        fetchMessagingStatus().catch(() => ({messaging: {configured: false, provider: 'Unconfigured'}})),
        loadMobilePreferences(),
        fetchAccountProfile().catch(() => ({profile: null})),
      ]);

      if (brandRes.branding) {
        setHospitalName(brandRes.branding.hospitalName || '');
        setHealthDistrict(brandRes.branding.healthDistrict || '');
        setPhone(brandRes.branding.phone || '');
        setAddress(brandRes.branding.address || '');
      }
      setCampusCount((instRes.institutions || []).length);
      setActiveCampus(prefs.activeTenantName || instRes.institutions?.[0]?.name || '');
      setBedCount((bedsRes.beds || []).length);
      setMessagingReady(Boolean(msgRes.messaging?.configured));
      setBiometricsEnabled(Boolean(prefs.biometricLockEnabled));
      setHasSignature(Boolean(prefs.savedSignatureDataUrl || profileRes.profile?.signatureDataUrl));
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to load pilot readiness checks.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadChecklist();
  }, [loadChecklist]);

  const handleSaveHospitalIdentity = async () => {
    if (!hospitalName.trim()) {
      setNotice('Enter the official hospital or clinic name.');
      return;
    }
    setBusyKey('branding');
    setNotice(null);
    try {
      await updateHospitalBranding({
        hospitalName: hospitalName.trim(),
        healthDistrict: healthDistrict.trim() || undefined,
        phone: phone.trim() || undefined,
        address: address.trim() || undefined,
      });
      setNotice('Hospital identity saved and synced across printed forms & mobile.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to update hospital branding.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSavePin = async () => {
    const clean = newPin.trim();
    if (!/^\d{4,6}$/.test(clean)) {
      setNotice('Ward PIN must be 4 to 6 digits (numbers only).');
      return;
    }
    setBusyKey('pin');
    setNotice(null);
    try {
      await setOwnWardPinMobile(clean);
      setNewPin('');
      setPinSaved(true);
      setNotice('Personal Ward PIN saved for instant bedside shift switching.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save Ward PIN.');
    } finally {
      setBusyKey(null);
    }
  };

  const checks = [
    {done: hospitalName.trim().length > 2, label: 'Hospital Identity & Header'},
    {done: campusCount > 0 || activeCampus.length > 0, label: 'Campus / Facility Selected'},
    {done: bedCount > 0, label: 'Ward Bed Board Initialized'},
    {done: pinSaved, label: 'Bedside Shift PIN Configured'},
    {done: messagingReady, label: 'SMS / WhatsApp Gateway Live'},
    {done: biometricsEnabled || hasSignature, label: 'Biometric Lock or E-Signature'},
  ];
  const completedCount = checks.filter((c) => c.done).length;
  const readinessPct = Math.round((completedCount / checks.length) * 100);

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadChecklist(true)} />}
    >
      {/* Pilot Go-Live Readiness Meter */}
      <View style={[styles.heroCard, {backgroundColor: colors.primaryBtnBg}]}>
        <View style={styles.rowBetween}>
          <View style={styles.rowGap}>
            <Rocket color="#FFFFFF" size={18} />
            <Text style={styles.heroEyebrow}>HOSPITAL PILOT GO-LIVE WIZARD</Text>
          </View>
          <Text style={styles.heroPct}>{readinessPct}%</Text>
        </View>
        <Text style={styles.heroSub}>
          {completedCount} of {checks.length} pilot milestones verified for bedside deployment.
        </Text>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, {width: `${readinessPct}%`}]} />
        </View>
      </View>

      {notice && (
        <View style={[styles.notice, {backgroundColor: colors.card, borderColor: colors.primaryBtnBg}]}>
          <Text style={[styles.noticeText, {color: colors.textPrimary}]}>{notice}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textPrimary} />
        </View>
      ) : (
        <>
          {/* Step 1: Hospital Identity */}
          <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <View style={styles.rowBetween}>
              <View style={styles.rowGap}>
                {hospitalName.trim().length > 2 ? (
                  <CheckCircle2 color={colors.successText} size={18} />
                ) : (
                  <Circle color={colors.textMuted} size={18} />
                )}
                <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>1. Hospital Identity &amp; Letterhead</Text>
              </View>
            </View>
            <TextInput
              value={hospitalName}
              onChangeText={setHospitalName}
              placeholder="Official Hospital Name *"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <View style={styles.rowGap}>
              <TextInput
                value={healthDistrict}
                onChangeText={setHealthDistrict}
                placeholder="Health District / Region"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
              />
              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="Hospital Phone"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
              />
            </View>
            <TextInput
              value={address}
              onChangeText={setAddress}
              placeholder="Street Address / City"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <Pressable
              disabled={busyKey === 'branding'}
              style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
              onPress={() => void handleSaveHospitalIdentity()}
            >
              <Save color={colors.primaryBtnText} size={14} />
              <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
                {busyKey === 'branding' ? 'Saving...' : 'Save Hospital Branding'}
              </Text>
            </Pressable>
          </View>

          {/* Step 2: Campus & Ward Beds */}
          <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <View style={styles.rowBetween}>
              <View style={styles.rowGap}>
                {bedCount > 0 ? (
                  <CheckCircle2 color={colors.successText} size={18} />
                ) : (
                  <Circle color={colors.textMuted} size={18} />
                )}
                <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>2. Campus &amp; Ward Bed Board</Text>
              </View>
            </View>
            <Text style={[styles.meta, {color: colors.textSecondary}]}>
              Active Campus: {activeCampus || 'Primary Hospital'} ({campusCount} campus{campusCount === 1 ? '' : 'es'}) ·{' '}
              {bedCount} live hospital bed{bedCount === 1 ? '' : 's'} configured.
            </Text>
            <View style={styles.rowGap}>
              <Pressable
                style={[styles.outlineBtn, {flex: 1, borderColor: colors.borderStrong}]}
                onPress={() => router.push('/profile')}
              >
                <Building2 color={colors.textPrimary} size={14} />
                <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Switch Campus</Text>
              </Pressable>
              <Pressable
                style={[styles.outlineBtn, {flex: 1, borderColor: colors.borderStrong}]}
                onPress={() => router.push('/ward-ops')}
              >
                <BedDouble color={colors.textPrimary} size={14} />
                <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Inspect Beds</Text>
              </Pressable>
            </View>
          </View>

          {/* Step 3: Fast Bedside Shift PIN */}
          <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <View style={styles.rowGap}>
              {pinSaved ? (
                <CheckCircle2 color={colors.successText} size={18} />
              ) : (
                <KeyRound color={colors.teal} size={18} />
              )}
              <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>3. Fast Bedside Shift PIN</Text>
            </View>
            <Text style={[styles.meta, {color: colors.textSecondary}]}>
              Enable 2-second nurse/doctor shift handovers on shared ward tablets without typing full passwords.
            </Text>
            <View style={styles.rowGap}>
              <TextInput
                value={newPin}
                onChangeText={setNewPin}
                placeholder="4–6 digit PIN"
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
              />
              <Pressable
                disabled={busyKey === 'pin'}
                style={[styles.primaryBtn, {paddingHorizontal: 16, height: 42, backgroundColor: colors.primaryBtnBg}]}
                onPress={() => void handleSavePin()}
              >
                <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
                  {busyKey === 'pin' ? 'Saving...' : 'Set PIN'}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Step 4: SMS/WhatsApp & Security */}
          <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>4. Messaging, Biometrics &amp; E-Signature</Text>
            <Pressable
              style={[styles.checkLink, {borderColor: colors.border}]}
              onPress={() => router.push('/messaging')}
            >
              <MessageSquare color={messagingReady ? colors.successText : colors.warningText} size={16} />
              <View style={{flex: 1}}>
                <Text style={[styles.linkTitle, {color: colors.textPrimary}]}>Patient SMS &amp; WhatsApp Gateway</Text>
                <Text style={[styles.meta, {color: colors.textMuted}]}>
                  {messagingReady ? 'Configured and ready to send' : 'Test or verify Twilio gateway status'}
                </Text>
              </View>
              <ArrowRight color={colors.textMuted} size={15} />
            </Pressable>

            <Pressable
              style={[styles.checkLink, {borderColor: colors.border}]}
              onPress={() => router.push('/settings')}
            >
              <Fingerprint color={biometricsEnabled ? colors.successText : colors.textPrimary} size={16} />
              <View style={{flex: 1}}>
                <Text style={[styles.linkTitle, {color: colors.textPrimary}]}>Biometric Lock &amp; Night Shift Mode</Text>
                <Text style={[styles.meta, {color: colors.textMuted}]}>
                  {biometricsEnabled ? 'Face ID / Fingerprint Lock active' : 'Tap to enable Face ID / Fingerprint lock'}
                </Text>
              </View>
              <ArrowRight color={colors.textMuted} size={15} />
            </Pressable>

            <Pressable
              style={[styles.checkLink, {borderColor: colors.border}]}
              onPress={() => router.push('/profile')}
            >
              <CheckCircle2 color={hasSignature ? colors.successText : colors.textMuted} size={16} />
              <View style={{flex: 1}}>
                <Text style={[styles.linkTitle, {color: colors.textPrimary}]}>Saved Clinician E-Signature</Text>
                <Text style={[styles.meta, {color: colors.textMuted}]}>
                  {hasSignature ? 'E-signature stored for 1-tap chart finalization' : 'Tap to draw & save your clinical signature'}
                </Text>
              </View>
              <ArrowRight color={colors.textMuted} size={15} />
            </Pressable>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 12, paddingBottom: 36},
  center: {padding: 36, alignItems: 'center'},
  heroCard: {borderRadius: 14, padding: 16, gap: 8},
  heroEyebrow: {color: '#FFFFFF', fontSize: 11, fontWeight: '800', letterSpacing: 0.8},
  heroPct: {color: '#FFFFFF', fontSize: 22, fontWeight: '800', fontFamily: 'monospace'},
  heroSub: {color: '#CBD5E1', fontSize: 12},
  progressTrack: {height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden'},
  progressFill: {height: 8, borderRadius: 4, backgroundColor: '#14B8A6'},
  rowGap: {flexDirection: 'row', gap: 8, alignItems: 'center'},
  rowBetween: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  notice: {borderWidth: 1.5, borderRadius: 10, padding: 10},
  noticeText: {fontSize: 12, fontWeight: '700'},
  card: {borderRadius: 12, borderWidth: 1, padding: 14, gap: 10},
  cardTitle: {fontSize: 14, fontWeight: '700'},
  meta: {fontSize: 12, lineHeight: 17},
  input: {height: 42, borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, fontSize: 13},
  primaryBtn: {
    height: 42,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {fontSize: 12, fontWeight: '700'},
  outlineBtn: {
    height: 38,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  outlineBtnText: {fontSize: 12, fontWeight: '700'},
  checkLink: {
    borderTopWidth: 1,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  linkTitle: {fontSize: 13, fontWeight: '700'},
});
