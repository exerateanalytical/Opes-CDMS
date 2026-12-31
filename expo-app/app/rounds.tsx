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
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  HeartPulse,
  MessageSquare,
  Pill,
  ScanText,
  Send,
} from 'lucide-react-native';
import {
  administerEmarOrder,
  createDocumentRecord,
  fetchCpoeOrders,
  fetchEmarOrders,
  fetchPatients,
  fetchPatientTrends,
  type CpoeOrderRecord,
  type EmarOrderRecord,
  type MobilePatientRecord,
} from '../src/lib/api';
import {loadCachedPatients} from '../src/lib/offlineCache';
import {useMobileTheme} from '../src/theme';

const QUICK_ROUND_NOTES = [
  'Stable on morning rounds; afebrile, tolerating PO, continue current plan.',
  'Pain controlled; vitals within target; review afternoon labs.',
  'Ready for discharge planning pending final labs & take-home Rx.',
  'Escalated for attending review due to abnormal vitals/labs.',
];

export default function BedsideRoundsScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();

  const [patients, setPatients] = useState<MobilePatientRecord[]>([]);
  const [emar, setEmar] = useState<EmarOrderRecord[]>([]);
  const [cpoe, setCpoe] = useState<CpoeOrderRecord[]>([]);
  const [selectedWard, setSelectedWard] = useState('ALL');
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Per-patient live NEWS2
  const [news2, setNews2] = useState<{score: number; riskBand: string} | null>(null);

  // 1-Tap Quick Bedside Inputs (always visible, zero modal clicks!)
  const [bp, setBp] = useState('120/78');
  const [hr, setHr] = useState('76');
  const [spo2, setSpo2] = useState('98');
  const [temp, setTemp] = useState('36.8');
  const [roundNote, setRoundNote] = useState('');

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [pRes, eRes, cRes] = await Promise.all([
        fetchPatients().catch(async () => ({patients: (await loadCachedPatients<MobilePatientRecord>()).patients})),
        fetchEmarOrders().catch(() => ({orders: []})),
        fetchCpoeOrders().catch(() => ({orders: []})),
      ]);
      setPatients(pRes.patients || []);
      setEmar(eRes.orders || []);
      setCpoe(cRes.orders || []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const wards = useMemo(() => {
    const set = new Set<string>();
    for (const p of patients) {
      set.add((p.wardUnit || 'General Medical Ward').trim() || 'General Medical Ward');
    }
    return ['ALL', ...Array.from(set)];
  }, [patients]);

  const wardPatients = useMemo(() => {
    if (selectedWard === 'ALL') return patients;
    return patients.filter(
      (p) => ((p.wardUnit || 'General Medical Ward').trim() || 'General Medical Ward') === selectedWard,
    );
  }, [patients, selectedWard]);

  const safeIdx = wardPatients.length > 0 ? Math.min(index, wardPatients.length - 1) : 0;
  const activePatient = wardPatients[safeIdx] || null;

  useEffect(() => {
    setNews2(null);
    if (!activePatient?.mrn) return;
    let cancelled = false;
    void fetchPatientTrends(activePatient.mrn)
      .then((res) => {
        if (!cancelled) setNews2(res.trends.latestNews2);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activePatient?.mrn]);

  const patientMeds = useMemo(
    () =>
      activePatient
        ? emar.filter(
            (o) =>
              o.patientMrn.toLowerCase() === activePatient.mrn.toLowerCase() &&
              (o.status === 'DUE' || o.status === 'DISPENSED'),
          )
        : [],
    [activePatient, emar],
  );

  const patientLabs = useMemo(
    () =>
      activePatient
        ? cpoe.filter((o) => o.patientMrn.toLowerCase() === activePatient.mrn.toLowerCase()).slice(0, 4)
        : [],
    [activePatient, cpoe],
  );

  const handleQuickSaveVitals = async () => {
    if (!activePatient) return;
    setBusy('vitals');
    setNotice(null);
    const [sys, dia] = bp.split('/').map((s) => Number(s.trim()));
    try {
      await createDocumentRecord({
        templateCode: 'NUR-VITALS',
        patientName: activePatient.fullName,
        patientMrn: activePatient.mrn,
        patientDob: activePatient.dateOfBirth || '',
        formData: {
          blood_pressure: bp.trim(),
          bp_systolic: Number.isFinite(sys) ? sys : undefined,
          bp_diastolic: Number.isFinite(dia) ? dia : undefined,
          heart_rate: Number(hr) || undefined,
          spo2: Number(spo2) || undefined,
          temperature: Number(temp) || undefined,
          ward_unit: activePatient.wardUnit || 'General Medical Ward',
          bed_label: activePatient.bedLabel || '',
          source: '1-Tap Bedside Rounds',
        },
      });
      setNotice(`Vitals charted for ${activePatient.fullName} (BP ${bp}, HR ${hr}, SpO2 ${spo2}%).`);
      const tRes = await fetchPatientTrends(activePatient.mrn).catch(() => null);
      if (tRes?.trends) setNews2(tRes.trends.latestNews2);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save vitals.');
    } finally {
      setBusy(null);
    }
  };

  const handleOneTapMedGiven = async (order: EmarOrderRecord) => {
    setBusy(`med-${order.id}`);
    setNotice(null);
    try {
      await administerEmarOrder(order.id, {status: 'GIVEN', barcodeVerified: true});
      setEmar((prev) => prev.map((m) => (m.id === order.id ? {...m, status: 'GIVEN'} : m)));
      setNotice(`✓ ${order.medication} administered to ${order.patientName}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to administer medication.');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveRoundNote = async () => {
    if (!activePatient || !roundNote.trim()) {
      setNotice('Tap a quick phrase or enter a brief round note first.');
      return;
    }
    setBusy('note');
    setNotice(null);
    try {
      await createDocumentRecord({
        templateCode: 'OPD-SOAP-01',
        patientName: activePatient.fullName,
        patientMrn: activePatient.mrn,
        patientDob: activePatient.dateOfBirth || '',
        formData: {
          clinical_notes: roundNote.trim(),
          assessment_and_plan: roundNote.trim(),
          ward_unit: activePatient.wardUnit || 'General Medical Ward',
          bed_label: activePatient.bedLabel || '',
          round_mode: '1-Tap Bedside Round Note',
        },
      });
      setRoundNote('');
      setNotice(`Progress round note saved to ${activePatient.fullName}'s chart.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save round note.');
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
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadAll(true)} />}
    >
      {/* Ward Filter Strip */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8}}>
        {wards.map((w) => {
          const active = selectedWard === w;
          return (
            <Pressable
              key={w}
              onPress={() => {
                setSelectedWard(w);
                setIndex(0);
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.primaryBtnBg : colors.card,
                  borderColor: active ? colors.primaryBtnBg : colors.borderStrong,
                },
              ]}
            >
              <Text style={[styles.chipText, {color: active ? colors.primaryBtnText : colors.textPrimary}]}>
                {w === 'ALL' ? `All Wards (${patients.length})` : w}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Bed-to-Bed Stepper Bar */}
      <View style={[styles.stepperBar, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <Pressable
          disabled={safeIdx <= 0}
          style={[styles.stepBtn, {borderColor: colors.borderStrong, opacity: safeIdx <= 0 ? 0.4 : 1}]}
          onPress={() => {
            setIndex((i) => Math.max(0, i - 1));
            setNotice(null);
          }}
        >
          <ChevronLeft color={colors.textPrimary} size={16} />
          <Text style={[styles.stepBtnText, {color: colors.textPrimary}]}>Prev Bed</Text>
        </Pressable>
        <Text style={[styles.stepCount, {color: colors.textPrimary}]}>
          {wardPatients.length > 0 ? `Bed ${safeIdx + 1} of ${wardPatients.length}` : '0 Beds'}
        </Text>
        <Pressable
          disabled={safeIdx >= wardPatients.length - 1}
          style={[
            styles.stepBtn,
            {
              backgroundColor: colors.primaryBtnBg,
              borderColor: colors.primaryBtnBg,
              opacity: safeIdx >= wardPatients.length - 1 ? 0.4 : 1,
            },
          ]}
          onPress={() => {
            setIndex((i) => Math.min(wardPatients.length - 1, i + 1));
            setNotice(null);
          }}
        >
          <Text style={[styles.stepBtnText, {color: colors.primaryBtnText}]}>Next Bed</Text>
          <ChevronRight color={colors.primaryBtnText} size={16} />
        </Pressable>
      </View>

      {notice && (
        <View style={[styles.notice, {backgroundColor: colors.successBg, borderColor: colors.successBorder}]}>
          <Text style={[styles.noticeText, {color: colors.successText}]}>{notice}</Text>
        </View>
      )}

      {!activePatient ? (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.title, {color: colors.textPrimary}]}>No Patients in Selected Ward</Text>
          <Text style={[styles.meta, {color: colors.textSecondary}]}>
            Admit patients on the Wards tab or switch to All Wards above to start bedside rounds.
          </Text>
        </View>
      ) : (
        <>
          {/* Single-Card Bedside Summary */}
          <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <View style={styles.rowBetween}>
              <View style={{flex: 1}}>
                <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
                  {activePatient.wardUnit || 'General Medical Ward'} · {activePatient.bedLabel || 'Unassigned Bed'}
                </Text>
                <Text style={[styles.patientName, {color: colors.textPrimary}]}>{activePatient.fullName}</Text>
                <Text style={[styles.meta, {color: colors.textSecondary}]}>
                  {activePatient.mrn}
                  {activePatient.sex ? ` · ${activePatient.sex}` : ''}
                  {activePatient.bloodGroup ? ` · ${activePatient.bloodGroup}` : ''}
                </Text>
              </View>
              <View
                style={[
                  styles.newsBox,
                  {
                    backgroundColor: (news2?.score ?? 0) >= 5 ? colors.dangerBg : colors.surface,
                    borderColor: (news2?.score ?? 0) >= 5 ? colors.dangerBorder : colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.eyebrow, {color: colors.textMuted}]}>NEWS2</Text>
                <Text
                  style={[
                    styles.newsNum,
                    {color: (news2?.score ?? 0) >= 5 ? colors.dangerText : colors.textPrimary},
                  ]}
                >
                  {news2 ? news2.score : '—'}
                </Text>
              </View>
            </View>

            {activePatient.allergies && !/^nkda$/i.test(activePatient.allergies.trim()) && (
              <View style={[styles.allergyBox, {backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder}]}>
                <AlertTriangle color={colors.dangerText} size={14} />
                <Text style={[styles.allergyText, {color: colors.dangerText}]}>
                  Allergy: {activePatient.allergies}
                </Text>
              </View>
            )}

            <View style={styles.rowGap}>
              <Pressable
                style={[styles.outlineBtn, {flex: 1, borderColor: colors.borderStrong}]}
                onPress={() => router.push(`/patient/${encodeURIComponent(activePatient.mrn)}`)}
              >
                <Activity color={colors.textPrimary} size={14} />
                <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Full Dossier</Text>
              </Pressable>
              <Pressable
                style={[styles.outlineBtn, {flex: 1, borderColor: colors.borderStrong}]}
                onPress={() =>
                  router.push({
                    pathname: '/(tabs)/scan',
                    params: {
                      patientName: activePatient.fullName,
                      patientMrn: activePatient.mrn,
                      wardUnit: activePatient.wardUnit || 'General Medical Ward',
                      bedLabel: activePatient.bedLabel || '',
                    },
                  })
                }
              >
                <ScanText color={colors.textPrimary} size={14} />
                <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Scan to Bed</Text>
              </Pressable>
              <Pressable
                style={[styles.outlineBtn, {borderColor: colors.borderStrong, paddingHorizontal: 10}]}
                onPress={() =>
                  router.push({
                    pathname: '/messaging',
                    params: {
                      patientName: activePatient.fullName,
                      phone: activePatient.phone || '',
                    },
                  })
                }
              >
                <MessageSquare color={colors.teal} size={14} />
              </Pressable>
            </View>
          </View>

          {/* 1-Tap Bedside Vitals Strip */}
          <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <View style={styles.rowIcon}>
              <HeartPulse color={colors.teal} size={16} />
              <Text style={[styles.eyebrow, {color: colors.textMuted}]}>1-TAP BEDSIDE VITALS</Text>
            </View>
            <View style={styles.rowGap}>
              <View style={{flex: 1}}>
                <Text style={[styles.tinyLabel, {color: colors.textMuted}]}>BP</Text>
                <TextInput
                  value={bp}
                  onChangeText={setBp}
                  style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                />
              </View>
              <View style={{flex: 1}}>
                <Text style={[styles.tinyLabel, {color: colors.textMuted}]}>HR</Text>
                <TextInput
                  value={hr}
                  onChangeText={setHr}
                  keyboardType="numeric"
                  style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                />
              </View>
              <View style={{flex: 1}}>
                <Text style={[styles.tinyLabel, {color: colors.textMuted}]}>SpO2%</Text>
                <TextInput
                  value={spo2}
                  onChangeText={setSpo2}
                  keyboardType="numeric"
                  style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                />
              </View>
              <View style={{flex: 1}}>
                <Text style={[styles.tinyLabel, {color: colors.textMuted}]}>Temp</Text>
                <TextInput
                  value={temp}
                  onChangeText={setTemp}
                  keyboardType="decimal-pad"
                  style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                />
              </View>
            </View>
            <Pressable
              disabled={busy === 'vitals'}
              style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
              onPress={() => void handleQuickSaveVitals()}
            >
              <CheckCircle2 color={colors.primaryBtnText} size={15} />
              <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
                {busy === 'vitals' ? 'Charting...' : 'Chart Vitals Now'}
              </Text>
            </Pressable>
          </View>

          {/* Due Meds Right on Round Card */}
          <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <View style={styles.rowIcon}>
              <Pill color={colors.textPrimary} size={16} />
              <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
                DUE MEDICATIONS ({patientMeds.length})
              </Text>
            </View>
            {patientMeds.length === 0 ? (
              <Text style={[styles.meta, {color: colors.textMuted}]}>No medications currently due for this bed.</Text>
            ) : (
              patientMeds.map((med) => (
                <View key={med.id} style={[styles.medRow, {borderTopColor: colors.border}]}>
                  <View style={{flex: 1}}>
                    <Text style={[styles.medTitle, {color: colors.textPrimary}]}>{med.medication}</Text>
                    <Text style={[styles.meta, {color: colors.textMuted}]}>
                      {[med.dose, med.route, med.frequency].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <Pressable
                    disabled={busy === `med-${med.id}`}
                    style={[styles.giveBtn, {backgroundColor: colors.teal}]}
                    onPress={() => void handleOneTapMedGiven(med)}
                  >
                    <Text style={styles.giveBtnText}>
                      {busy === `med-${med.id}` ? '...' : '✓ Give'}
                    </Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>

          {/* Pending Labs Snapshot */}
          {patientLabs.length > 0 && (
            <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
              <View style={styles.rowIcon}>
                <FlaskConical color={colors.textPrimary} size={16} />
                <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
                  RECENT LAB &amp; IMAGING ORDERS ({patientLabs.length})
                </Text>
              </View>
              {patientLabs.map((lab) => (
                <View key={lab.id} style={[styles.medRow, {borderTopColor: colors.border}]}>
                  <View style={{flex: 1}}>
                    <Text style={[styles.medTitle, {color: colors.textPrimary}]}>{lab.testName}</Text>
                    <Text style={[styles.meta, {color: lab.isCritical ? colors.dangerText : colors.textMuted}]}>
                      {lab.status} {lab.resultSummary ? `· ${lab.resultSummary}` : ''}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* 1-Tap Progress Round Note */}
          <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <Text style={[styles.eyebrow, {color: colors.textMuted}]}>QUICK PROGRESS ROUND NOTE</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 6}}>
              {QUICK_ROUND_NOTES.map((phrase) => (
                <Pressable
                  key={phrase}
                  style={[styles.phraseChip, {backgroundColor: colors.surface, borderColor: colors.borderStrong}]}
                  onPress={() => setRoundNote((prev) => (prev ? `${prev} ${phrase}` : phrase))}
                >
                  <Text style={[styles.phraseText, {color: colors.textPrimary}]} numberOfLines={1}>
                    + {phrase}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <TextInput
              value={roundNote}
              onChangeText={setRoundNote}
              placeholder="Tap a phrase above or dictate round note..."
              placeholderTextColor={colors.textMuted}
              multiline
              style={[styles.textArea, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <Pressable
              disabled={busy === 'note'}
              style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
              onPress={() => void handleSaveRoundNote()}
            >
              <Send color={colors.primaryBtnText} size={15} />
              <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
                {busy === 'note' ? 'Saving...' : 'Save Round Note & Stay on Rounds'}
              </Text>
            </Pressable>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 12, paddingBottom: 40},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  chip: {paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1},
  chipText: {fontSize: 12, fontWeight: '700'},
  stepperBar: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stepBtnText: {fontSize: 12, fontWeight: '700'},
  stepCount: {fontSize: 13, fontFamily: 'monospace', fontWeight: '800'},
  notice: {borderWidth: 1, borderRadius: 10, padding: 10},
  noticeText: {fontSize: 12, fontWeight: '700'},
  card: {borderRadius: 12, borderWidth: 1, padding: 14, gap: 10},
  rowBetween: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10},
  rowIcon: {flexDirection: 'row', alignItems: 'center', gap: 6},
  rowGap: {flexDirection: 'row', gap: 8, alignItems: 'center'},
  eyebrow: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700', letterSpacing: 0.7},
  title: {fontSize: 16, fontWeight: '800'},
  patientName: {fontSize: 19, fontWeight: '800', marginTop: 2},
  meta: {fontSize: 12, lineHeight: 17},
  tinyLabel: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700', marginBottom: 3},
  newsBox: {
    width: 64,
    height: 58,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newsNum: {fontSize: 20, fontWeight: '800', fontFamily: 'monospace'},
  allergyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
  },
  allergyText: {fontSize: 12, fontWeight: '700', flex: 1},
  input: {height: 40, borderRadius: 8, borderWidth: 1, paddingHorizontal: 8, fontSize: 13, fontWeight: '600'},
  textArea: {
    minHeight: 74,
    borderRadius: 8,
    borderWidth: 1,
    padding: 10,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  medRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  medTitle: {fontSize: 13, fontWeight: '700'},
  giveBtn: {paddingHorizontal: 14, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center'},
  giveBtnText: {color: '#FFFFFF', fontSize: 12, fontWeight: '800'},
  phraseChip: {borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, maxWidth: 260},
  phraseText: {fontSize: 11, fontWeight: '600'},
  primaryBtn: {
    height: 44,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {fontSize: 13, fontWeight: '700'},
  outlineBtn: {
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  outlineBtnText: {fontSize: 12, fontWeight: '700'},
});
