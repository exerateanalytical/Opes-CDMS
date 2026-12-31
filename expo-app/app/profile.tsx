import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, {Path} from 'react-native-svg';
import {Building2, CheckCircle2, KeyRound, PenTool, RefreshCw, Save, Trash2, User} from 'lucide-react-native';
import {
  fetchAccountProfile,
  fetchInstitutions,
  getActiveTenantId,
  setActiveTenantId,
  setOwnWardPinMobile,
  switchShiftWithPin,
  updateAccountProfile,
  type MobileClinicianProfile,
  type MobileInstitutionCampus,
} from '../src/lib/api';
import {loadMobilePreferences, saveMobilePreferences} from '../src/lib/offlineCache';
import {useMobileTheme} from '../src/theme';

function buildSavedSignatureSvg(paths: string[]): string {
  const pathTags = paths
    .map(
      (d) =>
        `<path d="${d}" fill="none" stroke="#0F2942" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="140" viewBox="0 0 320 140">${pathTags}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export default function ClinicianProfileScreen() {
  const {colors} = useMobileTheme();
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [profile, setProfile] = useState<MobileClinicianProfile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [facility, setFacility] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [phone, setPhone] = useState('');

  // Multi-Campus Switcher
  const [campuses, setCampuses] = useState<MobileInstitutionCampus[]>([]);
  const [activeCampusId, setActiveCampusIdState] = useState<number | null>(null);

  // Saved Touch E-Signature
  const [savedSignature, setSavedSignature] = useState('');
  const [sigPaths, setSigPaths] = useState<string[]>([]);
  const [currentPath, setCurrentPath] = useState('');
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const currentPathRef = useRef('');

  // Quick Shift Handoff (Ward PIN Switch) + Set Own PIN
  const [shiftIdentifier, setShiftIdentifier] = useState('');
  const [shiftPin, setShiftPin] = useState('');
  const [newOwnPin, setNewOwnPin] = useState('');

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt: {nativeEvent: {locationX: number; locationY: number}}) => {
          setScrollEnabled(false);
          const {locationX, locationY} = evt.nativeEvent;
          const start = `M ${locationX.toFixed(1)} ${locationY.toFixed(1)}`;
          currentPathRef.current = start;
          setCurrentPath(start);
        },
        onPanResponderMove: (evt: {nativeEvent: {locationX: number; locationY: number}}) => {
          const {locationX, locationY} = evt.nativeEvent;
          const next = `${currentPathRef.current} L ${locationX.toFixed(1)} ${locationY.toFixed(1)}`;
          currentPathRef.current = next;
          setCurrentPath(next);
        },
        onPanResponderRelease: () => {
          if (currentPathRef.current) {
            const finalized = currentPathRef.current;
            setSigPaths((prev) => [...prev, finalized]);
          }
          currentPathRef.current = '';
          setCurrentPath('');
          setScrollEnabled(true);
        },
        onPanResponderTerminate: () => {
          setScrollEnabled(true);
        },
      }),
    [],
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [acctRes, instRes, prefs, tenantId] = await Promise.all([
        fetchAccountProfile().catch(() => null),
        fetchInstitutions().catch(() => ({institutions: []})),
        loadMobilePreferences(),
        getActiveTenantId(),
      ]);
      if (acctRes?.profile) {
        const p = acctRes.profile;
        setProfile(p);
        setDisplayName(p.displayName || '');
        setJobTitle(p.jobTitle || '');
        setFacility(p.facility || '');
        setLicenseNumber(p.licenseNumber || '');
        setPhone(p.phone || '');
        if (p.signatureDataUrl) setSavedSignature(p.signatureDataUrl);
      }
      if (!acctRes?.profile?.signatureDataUrl && prefs.savedSignatureSvg) {
        setSavedSignature(prefs.savedSignatureSvg);
      }
      setCampuses(instRes.institutions || []);
      setActiveCampusIdState(tenantId ?? prefs.activeTenantId ?? null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveProfile = async () => {
    if (!profile || !displayName.trim()) {
      setNotice('Display name is required.');
      return;
    }
    setBusy('profile');
    setNotice(null);
    try {
      const nextSig = sigPaths.length > 0 ? buildSavedSignatureSvg(sigPaths) : savedSignature;
      const res = await updateAccountProfile({
        displayName: displayName.trim(),
        role: profile.role || 'CLINICIAN',
        departmentCode: profile.departmentCode ?? null,
        jobTitle: jobTitle.trim(),
        facility: facility.trim(),
        education: profile.education || '',
        licenseNumber: licenseNumber.trim(),
        licensingBody: profile.licensingBody || '',
        phone: phone.trim(),
        signatureDataUrl: nextSig,
      });
      setProfile(res.profile);
      if (nextSig) {
        setSavedSignature(nextSig);
        const prefs = await loadMobilePreferences();
        await saveMobilePreferences({...prefs, savedSignatureSvg: nextSig});
      }
      setSigPaths([]);
      setNotice('Clinician profile & default signature updated.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveLocalSignatureOnly = async () => {
    if (sigPaths.length === 0) {
      setNotice('Draw your signature in the pad first.');
      return;
    }
    const svg = buildSavedSignatureSvg(sigPaths);
    setSavedSignature(svg);
    const prefs = await loadMobilePreferences();
    await saveMobilePreferences({...prefs, savedSignatureSvg: svg});
    setSigPaths([]);
    if (profile) {
      try {
        await updateAccountProfile({
          displayName: displayName.trim() || profile.displayName,
          role: profile.role || 'CLINICIAN',
          departmentCode: profile.departmentCode ?? null,
          jobTitle: jobTitle.trim(),
          facility: facility.trim(),
          education: profile.education || '',
          licenseNumber: licenseNumber.trim(),
          licensingBody: profile.licensingBody || '',
          phone: phone.trim(),
          signatureDataUrl: svg,
        });
      } catch {
        // Saved locally even if offline
      }
    }
    setNotice('Default e-signature saved. Use "1-Tap Saved Signature" when finalizing records.');
  };

  const handleSelectCampus = async (campus: MobileInstitutionCampus | null) => {
    const nextId = campus ? campus.id : null;
    setActiveCampusIdState(nextId);
    await setActiveTenantId(nextId);
    const prefs = await loadMobilePreferences();
    await saveMobilePreferences({
      ...prefs,
      activeTenantId: nextId,
      activeTenantName: campus ? campus.name : 'All Campuses (Primary)',
    });
    setNotice(
      campus
        ? `Switched active hospital campus to ${campus.name}. All API calls now include X-Tenant-Id: ${campus.id}.`
        : 'Switched to All Campuses / Primary Hospital.',
    );
  };

  const handleShiftSwitch = async () => {
    if (!shiftIdentifier.trim() || !/^\d{4,6}$/.test(shiftPin.trim())) {
      setNotice('Enter Staff ID/Email and a 4–6 digit Ward PIN to switch clinician.');
      return;
    }
    setBusy('shift');
    setNotice(null);
    try {
      const res = await switchShiftWithPin(shiftIdentifier.trim(), shiftPin.trim());
      setShiftIdentifier('');
      setShiftPin('');
      setNotice(`Shift switched to ${res.user.displayName} (${res.user.role}).`);
      await loadAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Shift PIN switch failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleUpdateOwnPin = async () => {
    if (!/^\d{4,6}$/.test(newOwnPin.trim())) {
      setNotice('Enter a 4–6 digit Ward PIN.');
      return;
    }
    setBusy('pin');
    setNotice(null);
    try {
      await setOwnWardPinMobile(newOwnPin.trim());
      setNewOwnPin('');
      setNotice('Your personal Ward PIN has been updated.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save Ward PIN.');
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, {backgroundColor: colors.surface}]}>
        <ActivityIndicator color={colors.textPrimary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      scrollEnabled={scrollEnabled}
    >
      {notice && (
        <View style={[styles.notice, {backgroundColor: colors.card, borderColor: colors.primaryBtnBg}]}>
          <Text style={[styles.noticeText, {color: colors.textPrimary}]}>{notice}</Text>
        </View>
      )}

      {/* Multi-Campus / Facility Switcher */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <View style={styles.rowIcon}>
          <Building2 color={colors.textPrimary} size={16} />
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>MULTI-CAMPUS HOSPITAL SWITCHER</Text>
        </View>
        <Text style={[styles.meta, {color: colors.textSecondary}]}>
          Select your active hospital campus. All ward census, records, and billing requests automatically scope to your selected campus.
        </Text>
        <View style={styles.chipWrap}>
          <Pressable
            onPress={() => void handleSelectCampus(null)}
            style={[
              styles.chip,
              {
                backgroundColor: activeCampusId === null ? colors.primaryBtnBg : colors.surface,
                borderColor: colors.borderStrong,
              },
            ]}
          >
            <Text style={[styles.chipText, {color: activeCampusId === null ? colors.primaryBtnText : colors.textPrimary}]}>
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
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primaryBtnBg : colors.surface,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.chipText, {color: active ? colors.primaryBtnText : colors.textPrimary}]}>
                  {c.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Clinician Credentials & Profile */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <View style={styles.rowIcon}>
          <User color={colors.textPrimary} size={16} />
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
            CLINICIAN PROFILE {profile ? `· ${profile.role}` : ''}
          </Text>
        </View>
        {profile ? (
          <>
            <TextInput
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Full Name"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={jobTitle}
              onChangeText={setJobTitle}
              placeholder="Job Title (e.g. Attending Physician, Charge Nurse)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <View style={styles.rowGap}>
              <TextInput
                value={licenseNumber}
                onChangeText={setLicenseNumber}
                placeholder="Medical / Nursing License #"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
              />
              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="Phone"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
              />
            </View>
            <TextInput
              value={facility}
              onChangeText={setFacility}
              placeholder="Hospital / Ward Facility"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <Pressable
              disabled={busy === 'profile'}
              style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
              onPress={() => void handleSaveProfile()}
            >
              <Save color={colors.primaryBtnText} size={15} />
              <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
                {busy === 'profile' ? 'Saving...' : 'Save Clinician Profile'}
              </Text>
            </Pressable>
          </>
        ) : (
          <Text style={[styles.meta, {color: colors.textSecondary}]}>
            Sign in on the Home tab to edit your synced hospital credentials.
          </Text>
        )}
      </View>

      {/* Reusable Default Touch E-Signature */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <View style={styles.rowBetween}>
          <View style={styles.rowIcon}>
            <PenTool color={colors.textPrimary} size={16} />
            <Text style={[styles.eyebrow, {color: colors.textMuted}]}>DEFAULT SAVED E-SIGNATURE</Text>
          </View>
          <Pressable
            onPress={() => {
              setSigPaths([]);
              setCurrentPath('');
            }}
            style={styles.rowIcon}
          >
            <Trash2 color={colors.textPrimary} size={13} />
            <Text style={[styles.metaStrong, {color: colors.textPrimary}]}>Clear</Text>
          </Pressable>
        </View>
        {savedSignature ? (
          <View style={[styles.savedBadge, {backgroundColor: colors.successBg, borderColor: colors.successBorder}]}>
            <CheckCircle2 color={colors.successText} size={14} />
            <Text style={[styles.metaStrong, {color: colors.successText}]}>
              Saved signature active — ready for 1-tap E-Sign on any ward record
            </Text>
          </View>
        ) : null}
        <View style={styles.sigPad} {...panResponder.panHandlers}>
          <Svg width="100%" height={130}>
            {sigPaths.map((d, i) => (
              <Path
                key={i}
                d={d}
                stroke="#0F2942"
                strokeWidth={2.5}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {currentPath ? (
              <Path
                d={currentPath}
                stroke="#0F2942"
                strokeWidth={2.5}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}
          </Svg>
          {sigPaths.length === 0 && !currentPath && (
            <Text style={styles.sigPlaceholder}>Draw your reusable signature here</Text>
          )}
        </View>
        <Pressable
          style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
          onPress={() => void handleSaveLocalSignatureOnly()}
        >
          <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>
            Save as Default E-Signature
          </Text>
        </Pressable>
      </View>

      {/* Quick Shift Switch (Shared Ward Tablet PIN Handoff) */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <View style={styles.rowIcon}>
          <RefreshCw color={colors.textPrimary} size={16} />
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>QUICK SHIFT HANDOFF (WARD PIN)</Text>
        </View>
        <Text style={[styles.meta, {color: colors.textSecondary}]}>
          Hand off a shared ward phone or tablet to the incoming clinician using their Staff ID and 4–6 digit Ward PIN.
        </Text>
        <TextInput
          value={shiftIdentifier}
          onChangeText={setShiftIdentifier}
          placeholder="Incoming Staff ID or Email"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
        />
        <TextInput
          value={shiftPin}
          onChangeText={setShiftPin}
          placeholder="4–6 digit Ward PIN"
          placeholderTextColor={colors.textMuted}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={6}
          style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
        />
        <Pressable
          disabled={busy === 'shift'}
          style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
          onPress={() => void handleShiftSwitch()}
        >
          <KeyRound color={colors.primaryBtnText} size={15} />
          <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
            {busy === 'shift' ? 'Switching Clinician...' : 'Switch Active Shift Clinician'}
          </Text>
        </Pressable>

        {profile && (
          <View style={[styles.pinBox, {borderTopColor: colors.border}]}>
            <Text style={[styles.eyebrow, {color: colors.textMuted}]}>UPDATE YOUR OWN WARD PIN</Text>
            <View style={styles.rowGap}>
              <TextInput
                value={newOwnPin}
                onChangeText={setNewOwnPin}
                placeholder="New 4–6 digit PIN"
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
              />
              <Pressable
                disabled={busy === 'pin'}
                style={[styles.outlineBtn, {paddingHorizontal: 14, borderColor: colors.borderStrong}]}
                onPress={() => void handleUpdateOwnPin()}
              >
                <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Save PIN</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 14, paddingBottom: 40},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  notice: {borderWidth: 1.5, borderRadius: 10, padding: 10},
  noticeText: {fontSize: 12, fontWeight: '700'},
  card: {borderRadius: 14, borderWidth: 1, padding: 16, gap: 10},
  rowIcon: {flexDirection: 'row', alignItems: 'center', gap: 6},
  rowBetween: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  rowGap: {flexDirection: 'row', gap: 8, alignItems: 'center'},
  eyebrow: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700', letterSpacing: 0.7},
  meta: {fontSize: 12, lineHeight: 18},
  metaStrong: {fontSize: 12, fontWeight: '700'},
  chipWrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  chip: {borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8},
  chipText: {fontSize: 12, fontWeight: '700'},
  input: {height: 44, borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, fontSize: 13},
  savedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
  },
  sigPad: {
    height: 130,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#0F2942',
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  sigPlaceholder: {
    position: 'absolute',
    alignSelf: 'center',
    fontSize: 12,
    color: '#64748B',
    pointerEvents: 'none',
  },
  pinBox: {borderTopWidth: 1, paddingTop: 10, gap: 8, marginTop: 4},
  primaryBtn: {
    height: 46,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {fontSize: 13, fontWeight: '700'},
  outlineBtn: {
    height: 42,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: {fontSize: 12, fontWeight: '700'},
});
