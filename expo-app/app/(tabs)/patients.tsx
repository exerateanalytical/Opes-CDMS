import {useCallback, useEffect, useMemo, useState} from 'react';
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
import {AlertTriangle, BedDouble, Building2, ChevronRight, ScanText, User, UserPlus} from 'lucide-react-native';
import {
  fetchPatients,
  upsertPatientProfile,
  type MobilePatientRecord,
} from '../../src/lib/api';
import {loadCachedPatients, saveCachedPatients} from '../../src/lib/offlineCache';
import {useMobileTheme} from '../../src/theme';

export default function WardsPatientsScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();
  const [patients, setPatients] = useState<MobilePatientRecord[]>([]);
  const [query, setQuery] = useState('');
  const [selectedWard, setSelectedWard] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [offlineBanner, setOfflineBanner] = useState<string | null>(null);

  // Native Admit / Register Patient drawer
  const [admitOpen, setAdmitOpen] = useState(false);
  const [admitBusy, setAdmitBusy] = useState(false);
  const [newMrn, setNewMrn] = useState('');
  const [newName, setNewName] = useState('');
  const [newDob, setNewDob] = useState('');
  const [newSex, setNewSex] = useState('Female');
  const [newBlood, setNewBlood] = useState('');
  const [newWard, setNewWard] = useState('General Medical Ward');
  const [newBed, setNewBed] = useState('');
  const [newAllergies, setNewAllergies] = useState('');
  const [newPhone, setNewPhone] = useState('');

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setOfflineBanner(null);
    try {
      const data = await fetchPatients();
      const rows = Array.isArray(data.patients) ? data.patients : [];
      setPatients(rows);
      await saveCachedPatients(rows);
    } catch {
      const cached = await loadCachedPatients<MobilePatientRecord>();
      if (cached.patients.length > 0) {
        setPatients(cached.patients);
        setOfflineBanner(
          `Showing offline cached ward census (${cached.savedAt ? new Date(cached.savedAt).toLocaleTimeString() : 'cached'}).`,
        );
      } else {
        setOfflineBanner('Sign in on Home tab or connect to opescdms.com to load ward patients.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdmitPatient = async () => {
    if (!newMrn.trim() || !newName.trim()) {
      setOfflineBanner('Patient MRN and Full Name are required.');
      return;
    }
    setAdmitBusy(true);
    setOfflineBanner(null);
    try {
      await upsertPatientProfile({
        mrn: newMrn.trim(),
        fullName: newName.trim(),
        dateOfBirth: newDob.trim(),
        sex: newSex.trim(),
        bloodGroup: newBlood.trim(),
        wardUnit: newWard.trim() || 'General Medical Ward',
        bedLabel: newBed.trim(),
        allergies: newAllergies.trim() || 'NKDA',
        phone: newPhone.trim(),
      });
      setNewMrn('');
      setNewName('');
      setNewDob('');
      setNewBed('');
      setNewAllergies('');
      setNewPhone('');
      setAdmitOpen(false);
      setOfflineBanner(`Admitted ${newName.trim()} to ${newWard.trim() || 'General Medical Ward'}.`);
      await load(true);
    } catch (err) {
      setOfflineBanner(err instanceof Error ? err.message : 'Unable to admit patient.');
    } finally {
      setAdmitBusy(false);
    }
  };

  const wards = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of patients) {
      const w = (p.wardUnit || 'General Medical Ward').trim() || 'General Medical Ward';
      counts.set(w, (counts.get(w) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([ward, count]) => ({ward, count}));
  }, [patients]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return patients.filter((p) => {
      const w = (p.wardUnit || 'General Medical Ward').trim() || 'General Medical Ward';
      if (selectedWard !== 'ALL' && w !== selectedWard) return false;
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.mrn.toLowerCase().includes(q) ||
        w.toLowerCase().includes(q) ||
        (p.bedLabel || '').toLowerCase().includes(q) ||
        (p.allergies || '').toLowerCase().includes(q)
      );
    });
  }, [patients, query, selectedWard]);

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      {/* Quick Inpatient Care Hub Banner */}
      <Pressable
        style={[styles.hubBanner, {backgroundColor: colors.primaryBtnBg}]}
        onPress={() => router.push('/ward-ops')}
      >
        <BedDouble color={colors.primaryBtnText} size={20} />
        <View style={{flex: 1}}>
          <Text style={[styles.hubTitle, {color: colors.primaryBtnText}]}>Open Inpatient Care Hub</Text>
          <Text style={styles.hubSub}>Bed Board · SBAR Handover · eMAR · ED Triage · CPOE</Text>
        </View>
        <ChevronRight color={colors.primaryBtnText} size={18} />
      </Pressable>

      {/* Register / Admit Patient Toggle */}
      <View style={styles.topRow}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search name, MRN, bed, allergy..."
          placeholderTextColor={colors.textMuted}
          style={[
            styles.searchInput,
            {flex: 1, backgroundColor: colors.card, borderColor: colors.borderStrong, color: colors.textPrimary},
          ]}
        />
        <Pressable
          style={[styles.admitBtn, {backgroundColor: colors.card, borderColor: colors.borderStrong}]}
          onPress={() => setAdmitOpen((v) => !v)}
        >
          <UserPlus color={colors.textPrimary} size={16} />
          <Text style={[styles.admitBtnText, {color: colors.textPrimary}]}>
            {admitOpen ? 'Close' : 'Admit'}
          </Text>
        </Pressable>
      </View>

      {offlineBanner && (
        <View style={[styles.banner, {backgroundColor: colors.card, borderColor: colors.primaryBtnBg}]}>
          <Text style={[styles.bannerText, {color: colors.textPrimary}]}>{offlineBanner}</Text>
        </View>
      )}

      {/* Admit / Register Patient Form */}
      {admitOpen && (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>REGISTER &amp; ADMIT PATIENT</Text>
          <View style={styles.actionRow}>
            <TextInput
              value={newMrn}
              onChangeText={setNewMrn}
              placeholder="MRN (e.g. MRN-2026-099) *"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={newSex}
              onChangeText={setNewSex}
              placeholder="Sex (F/M)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {width: 90, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
          </View>
          <TextInput
            value={newName}
            onChangeText={setNewName}
            placeholder="Patient Full Name *"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <View style={styles.actionRow}>
            <TextInput
              value={newDob}
              onChangeText={setNewDob}
              placeholder="DOB (YYYY-MM-DD)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={newBlood}
              onChangeText={setNewBlood}
              placeholder="Blood (O+)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {width: 96, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
          </View>
          <View style={styles.actionRow}>
            <TextInput
              value={newWard}
              onChangeText={setNewWard}
              placeholder="Ward Unit"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={newBed}
              onChangeText={setNewBed}
              placeholder="Bed (e.g. B-04)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {width: 110, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
          </View>
          <TextInput
            value={newAllergies}
            onChangeText={setNewAllergies}
            placeholder="Allergies (leave blank for NKDA)"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <TextInput
            value={newPhone}
            onChangeText={setNewPhone}
            placeholder="Phone / Next of Kin Contact"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <Pressable
            disabled={admitBusy}
            style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
            onPress={() => void handleAdmitPatient()}
          >
            <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
              {admitBusy ? 'Admitting...' : 'Confirm Admission & Save Patient'}
            </Text>
          </Pressable>
        </View>
      )}

      {/* Horizontal Hospital Ward Filter Chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8}}>
        <Pressable
          onPress={() => setSelectedWard('ALL')}
          style={[
            styles.wardChip,
            {
              backgroundColor: selectedWard === 'ALL' ? colors.primaryBtnBg : colors.card,
              borderColor: selectedWard === 'ALL' ? colors.primaryBtnBg : colors.borderStrong,
            },
          ]}
        >
          <Text
            style={[
              styles.wardChipText,
              {color: selectedWard === 'ALL' ? colors.primaryBtnText : colors.textPrimary},
            ]}
          >
            All Wards ({patients.length})
          </Text>
        </Pressable>
        {wards.map((item) => {
          const active = selectedWard === item.ward;
          return (
            <Pressable
              key={item.ward}
              onPress={() => setSelectedWard(item.ward)}
              style={[
                styles.wardChip,
                {
                  backgroundColor: active ? colors.primaryBtnBg : colors.card,
                  borderColor: active ? colors.primaryBtnBg : colors.borderStrong,
                },
              ]}
            >
              <Text
                style={[
                  styles.wardChipText,
                  {color: active ? colors.primaryBtnText : colors.textPrimary},
                ]}
              >
                {item.ward} ({item.count})
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textPrimary} />
        </View>
      ) : filtered.length === 0 ? (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Building2 color={colors.textMuted} size={24} />
          <Text style={[styles.emptyTitle, {color: colors.textPrimary}]}>No Patients Found</Text>
          <Text style={[styles.emptySub, {color: colors.textSecondary}]}>
            Tap Admit above to register a new patient, or scan a paper clinical document on the Scan OCR tab.
          </Text>
        </View>
      ) : (
        filtered.map((p) => {
          const hasAllergy = Boolean(p.allergies?.trim()) && !/^nkda$/i.test(p.allergies!.trim());
          return (
            <View key={p.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
              <View style={styles.rowBetween}>
                <View style={[styles.avatar, {backgroundColor: colors.surface, borderColor: colors.border}]}>
                  <User color={colors.textPrimary} size={18} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={[styles.name, {color: colors.textPrimary}]} numberOfLines={1}>
                    {p.fullName}
                  </Text>
                  <Text style={[styles.meta, {color: colors.textMuted}]}>
                    {p.mrn}
                    {p.sex ? ` · ${p.sex}` : ''}
                    {p.bloodGroup ? ` · ${p.bloodGroup}` : ''}
                  </Text>
                </View>
                <View style={[styles.bedBadge, {backgroundColor: colors.surface, borderColor: colors.borderStrong}]}>
                  <Text style={[styles.bedBadgeText, {color: colors.textPrimary}]}>{p.bedLabel || 'No Bed'}</Text>
                </View>
              </View>

              <Text style={[styles.wardLine, {color: colors.textSecondary}]}>
                {p.wardUnit || 'General Medical Ward'}
              </Text>

              {hasAllergy && (
                <View style={[styles.allergyBox, {backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder}]}>
                  <AlertTriangle color={colors.dangerText} size={14} />
                  <Text style={[styles.allergyText, {color: colors.dangerText}]} numberOfLines={2}>
                    Allergy: {p.allergies}
                  </Text>
                </View>
              )}

              <View style={styles.actionRow}>
                <Pressable
                  style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
                  onPress={() =>
                    router.push({
                      pathname: '/(tabs)/scan',
                      params: {
                        patientName: p.fullName,
                        patientMrn: p.mrn,
                        patientDob: p.dateOfBirth || '',
                        patientSex: p.sex || '',
                        wardUnit: p.wardUnit || 'General Medical Ward',
                        bedLabel: p.bedLabel || '',
                      },
                    })
                  }
                >
                  <ScanText color={colors.primaryBtnText} size={15} />
                  <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>Scan Result</Text>
                </Pressable>
                <Pressable
                  style={[styles.secondaryBtn, {borderColor: colors.borderStrong}]}
                  onPress={() => router.push(`/patient/${encodeURIComponent(p.mrn)}`)}
                >
                  <Text style={[styles.secondaryBtnText, {color: colors.textPrimary}]}>Dossier &amp; Vitals</Text>
                </Pressable>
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
  hubBanner: {
    borderRadius: 12,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  hubTitle: {fontSize: 14, fontWeight: '800'},
  hubSub: {fontSize: 11, color: '#CBD5E1', marginTop: 2},
  topRow: {flexDirection: 'row', gap: 8, alignItems: 'center'},
  admitBtn: {
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  admitBtnText: {fontSize: 12, fontWeight: '700'},
  banner: {borderWidth: 1.5, borderRadius: 10, padding: 10},
  bannerText: {fontSize: 12, fontWeight: '600'},
  searchInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  input: {
    height: 42,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  eyebrow: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700', letterSpacing: 0.7},
  wardChip: {paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1},
  wardChipText: {fontSize: 12, fontWeight: '600'},
  center: {padding: 36, alignItems: 'center'},
  card: {borderRadius: 12, borderWidth: 1, padding: 14, gap: 8},
  rowBetween: {flexDirection: 'row', alignItems: 'center', gap: 10},
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {fontSize: 15, fontWeight: '700'},
  meta: {fontSize: 11, fontFamily: 'monospace', marginTop: 1},
  bedBadge: {borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4},
  bedBadgeText: {fontSize: 11, fontFamily: 'monospace', fontWeight: '700'},
  wardLine: {fontSize: 12, fontWeight: '600'},
  allergyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  allergyText: {flex: 1, fontSize: 12, fontWeight: '600'},
  actionRow: {flexDirection: 'row', gap: 8, paddingTop: 4},
  primaryBtn: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {fontWeight: '700', fontSize: 12},
  secondaryBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {fontWeight: '600', fontSize: 12},
  emptyTitle: {fontSize: 15, fontWeight: '700'},
  emptySub: {fontSize: 12, lineHeight: 18},
});
