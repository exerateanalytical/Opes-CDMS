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
import {useLocalSearchParams, useRouter} from 'expo-router';
import Svg, {Circle, Polyline} from 'react-native-svg';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  Edit3,
  FileText,
  HeartPulse,
  LogOut,
  ScanText,
} from 'lucide-react-native';
import {
  apiRequest,
  createDocumentRecord,
  dischargePatientFromWard,
  fetchPatientTrends,
  transferPatientBed,
  upsertPatientProfile,
  type MobilePatientRecord,
} from '../../src/lib/api';
import {useMobileTheme} from '../../src/theme';

interface DossierTimelineItem {
  entryKey: string;
  kind: string;
  id: number;
  uid: string;
  title: string;
  status: string;
  departmentCode: string;
  timestamp: string;
}

interface VitalTrendPoint {
  recordedAt: string;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  heartRate: number | null;
  spo2Pct: number | null;
  temperatureC: number | null;
  news2Score: number | null;
}

interface LabTrendSeries {
  testName: string;
  unit: string;
  points: Array<{recordedAt: string; value: number; rawValue: string; flag: string}>;
}

function estimateNews2(params: {
  rr: number;
  spo2: number;
  sbp: number;
  hr: number;
  temp: number;
  avpu: string;
}): {score: number; band: string} {
  let score = 0;
  if (Number.isFinite(params.rr) && params.rr > 0) {
    if (params.rr <= 8 || params.rr >= 25) score += 3;
    else if (params.rr >= 21) score += 2;
    else if (params.rr <= 11) score += 1;
  }
  if (Number.isFinite(params.spo2) && params.spo2 > 0) {
    if (params.spo2 <= 91) score += 3;
    else if (params.spo2 <= 93) score += 2;
    else if (params.spo2 <= 95) score += 1;
  }
  if (Number.isFinite(params.sbp) && params.sbp > 0) {
    if (params.sbp <= 90 || params.sbp >= 220) score += 3;
    else if (params.sbp <= 100) score += 2;
    else if (params.sbp <= 110) score += 1;
  }
  if (Number.isFinite(params.hr) && params.hr > 0) {
    if (params.hr <= 40 || params.hr >= 131) score += 3;
    else if (params.hr >= 111) score += 2;
    else if (params.hr <= 50 || params.hr >= 91) score += 1;
  }
  if (Number.isFinite(params.temp) && params.temp > 0) {
    if (params.temp <= 35.0) score += 3;
    else if (params.temp >= 39.1) score += 2;
    else if (params.temp <= 36.0 || params.temp >= 38.1) score += 1;
  }
  if (params.avpu !== 'Alert') score += 3;
  const band = score >= 7 ? 'HIGH' : score >= 5 ? 'MEDIUM' : score >= 1 ? 'LOW' : 'LOW';
  return {score, band};
}

function SparklineChart({
  label,
  unit,
  values,
  stroke,
  textColor,
  mutedColor,
  borderColor,
  bgColor,
}: {
  label: string;
  unit: string;
  values: number[];
  stroke: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  bgColor: string;
}) {
  if (values.length === 0) return null;
  const width = 132;
  const height = 42;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = values.map((v, idx) => {
    const x = values.length === 1 ? width / 2 : 6 + (idx / (values.length - 1)) * (width - 12);
    const y = height - 6 - ((v - min) / span) * (height - 12);
    return {x, y, v};
  });
  const pointsAttr = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const latest = values[values.length - 1];

  return (
    <View style={[styles.sparkCard, {backgroundColor: bgColor, borderColor}]}>
      <Text style={[styles.sparkLabel, {color: mutedColor}]}>{label}</Text>
      <Text style={[styles.sparkVal, {color: textColor}]}>
        {latest}
        {unit}
      </Text>
      <Svg width={width} height={height}>
        {coords.length > 1 && (
          <Polyline
            points={pointsAttr}
            fill="none"
            stroke={stroke}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {coords.map((c, idx) => (
          <Circle key={idx} cx={c.x} cy={c.y} r={2.6} fill={stroke} />
        ))}
      </Svg>
    </View>
  );
}

export default function PatientDossierScreen() {
  const {mrn} = useLocalSearchParams<{mrn: string}>();
  const router = useRouter();
  const {colors} = useMobileTheme();
  const decodedMrn = decodeURIComponent(String(mrn || ''));

  const [patient, setPatient] = useState<MobilePatientRecord | null>(null);
  const [timeline, setTimeline] = useState<DossierTimelineItem[]>([]);
  const [vitalPoints, setVitalPoints] = useState<VitalTrendPoint[]>([]);
  const [labSeries, setLabSeries] = useState<LabTrendSeries[]>([]);
  const [news2, setNews2] = useState<{
    score: number;
    riskBand: string;
    clinicalResponse: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Drawers: vitals, transfer, edit demographics, discharge
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'vitals' | 'transfer' | 'edit' | 'discharge'>('none');

  // Vitals form
  const [bpSys, setBpSys] = useState('120');
  const [bpDia, setBpDia] = useState('78');
  const [hr, setHr] = useState('76');
  const [rr, setRr] = useState('16');
  const [spo2, setSpo2] = useState('98');
  const [tempC, setTempC] = useState('36.8');
  const [avpu, setAvpu] = useState<'Alert' | 'Voice' | 'Pain' | 'Unresponsive'>('Alert');

  // Transfer form
  const [targetWard, setTargetWard] = useState('General Medical Ward');
  const [targetBed, setTargetBed] = useState('');

  // Edit demographics form
  const [editName, setEditName] = useState('');
  const [editAllergies, setEditAllergies] = useState('');
  const [editBlood, setEditBlood] = useState('');
  const [editPhone, setEditPhone] = useState('');

  // Discharge disposition
  const [disposition, setDisposition] = useState('Discharged Home - Stable');

  const liveNews2Preview = useMemo(
    () =>
      estimateNews2({
        rr: Number(rr),
        spo2: Number(spo2),
        sbp: Number(bpSys),
        hr: Number(hr),
        temp: Number(tempC),
        avpu,
      }),
    [rr, spo2, bpSys, hr, tempC, avpu],
  );

  const load = useCallback(
    async (isRefresh = false) => {
      if (!decodedMrn) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const [dossierRes, trendsRes] = await Promise.all([
          apiRequest<{
            dossier?: {
              patient?: MobilePatientRecord;
              timeline?: DossierTimelineItem[];
            };
          }>(`/api/v1/patients/${encodeURIComponent(decodedMrn)}/dossier`),
          fetchPatientTrends(decodedMrn).catch(() => null),
        ]);
        const p = dossierRes.dossier?.patient ?? null;
        setPatient(p);
        if (p) {
          setTargetWard(p.wardUnit || 'General Medical Ward');
          setEditName(p.fullName || '');
          setEditAllergies(p.allergies || '');
          setEditBlood(p.bloodGroup || '');
          setEditPhone(p.phone || '');
        }
        setTimeline(dossierRes.dossier?.timeline ?? []);
        if (trendsRes?.trends) {
          setNews2(trendsRes.trends.latestNews2);
          setVitalPoints(trendsRes.trends.vitalPoints || []);
          setLabSeries(trendsRes.trends.labSeries || []);
        }
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : 'Unable to load patient dossier.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [decodedMrn],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveVitals = async () => {
    if (!patient) return;
    setBusy('vitals');
    setStatusMessage(null);
    try {
      const bp = `${bpSys.trim()}/${bpDia.trim()}`;
      await createDocumentRecord({
        templateCode: 'NUR-VITALS',
        patientName: patient.fullName,
        patientMrn: patient.mrn,
        patientDob: patient.dateOfBirth || '',
        formData: {
          blood_pressure: bp,
          bp,
          bp_systolic: Number(bpSys) || undefined,
          bp_diastolic: Number(bpDia) || undefined,
          heart_rate: Number(hr) || undefined,
          pulse: hr.trim(),
          respiratory_rate: Number(rr) || undefined,
          spo2: Number(spo2) || undefined,
          temperature: Number(tempC) || undefined,
          avpu,
          news2_score: liveNews2Preview.score,
          ward_unit: patient.wardUnit || 'General Medical Ward',
          bed_label: patient.bedLabel || '',
          recorded_from: 'OPES CDMS Mobile Bedside Vitals',
        },
      });
      setActiveDrawer('none');
      setStatusMessage(`Recorded bedside vitals (NEWS2 ${liveNews2Preview.score} · ${liveNews2Preview.band}).`);
      await load(true);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Unable to record vitals.');
    } finally {
      setBusy(null);
    }
  };

  const handleTransfer = async () => {
    if (!targetBed.trim()) {
      setStatusMessage('Enter a target bed label.');
      return;
    }
    setBusy('transfer');
    try {
      await transferPatientBed(decodedMrn, targetWard.trim(), targetBed.trim());
      setStatusMessage(`Transferred to ${targetWard.trim()} · ${targetBed.trim()}.`);
      setActiveDrawer('none');
      setTargetBed('');
      await load(true);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Transfer failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveDemographics = async () => {
    if (!patient || !editName.trim()) return;
    setBusy('edit');
    try {
      await upsertPatientProfile({
        mrn: patient.mrn,
        fullName: editName.trim(),
        dateOfBirth: patient.dateOfBirth || '',
        sex: patient.sex || '',
        bloodGroup: editBlood.trim(),
        allergies: editAllergies.trim() || 'NKDA',
        wardUnit: patient.wardUnit || 'General Medical Ward',
        bedLabel: patient.bedLabel || '',
        phone: editPhone.trim(),
      });
      setActiveDrawer('none');
      setStatusMessage('Updated patient demographics & allergies.');
      await load(true);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleDischarge = async () => {
    setBusy('discharge');
    try {
      await dischargePatientFromWard(decodedMrn, disposition.trim() || 'Discharged Home');
      setActiveDrawer('none');
      setStatusMessage(`Patient discharged (${disposition.trim()}) and ward bed released for cleaning.`);
      await load(true);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Discharge failed.');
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

  const hrSeries = vitalPoints.map((v) => v.heartRate).filter((n): n is number => typeof n === 'number');
  const spo2Series = vitalPoints.map((v) => v.spo2Pct).filter((n): n is number => typeof n === 'number');
  const sbpSeries = vitalPoints.map((v) => v.bpSystolic).filter((n): n is number => typeof n === 'number');
  const newsSeries = vitalPoints.map((v) => v.news2Score).filter((n): n is number => typeof n === 'number');

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      {statusMessage && (
        <View style={[styles.notice, {backgroundColor: colors.card, borderColor: colors.primaryBtnBg}]}>
          <Text style={[styles.noticeText, {color: colors.textPrimary}]}>{statusMessage}</Text>
        </View>
      )}

      {/* Patient Banner */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <Text style={[styles.eyebrow, {color: colors.textMuted}]}>{decodedMrn}</Text>
        <Text style={[styles.name, {color: colors.textPrimary}]}>{patient?.fullName || decodedMrn}</Text>
        <Text style={[styles.meta, {color: colors.textSecondary}]}>
          {patient?.wardUnit || 'General Medical Ward'}
          {patient?.bedLabel ? ` · ${patient.bedLabel}` : ''}
          {patient?.bloodGroup ? ` · ${patient.bloodGroup}` : ''}
          {patient?.sex ? ` · ${patient.sex}` : ''}
        </Text>
        {patient?.allergies && !/^nkda$/i.test(patient.allergies.trim()) && (
          <View style={[styles.allergyBox, {backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder}]}>
            <AlertTriangle color={colors.dangerText} size={14} />
            <Text style={[styles.allergyText, {color: colors.dangerText}]}>Allergies: {patient.allergies}</Text>
          </View>
        )}

        {/* Primary Clinical Action Grid */}
        <View style={styles.actionRow}>
          <Pressable
            style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
            onPress={() => setActiveDrawer((d) => (d === 'vitals' ? 'none' : 'vitals'))}
          >
            <HeartPulse color={colors.primaryBtnText} size={14} />
            <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>Record Vitals</Text>
          </Pressable>
          <Pressable
            style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
            onPress={() =>
              router.push({
                pathname: '/(tabs)/scan',
                params: {
                  patientName: patient?.fullName || '',
                  patientMrn: decodedMrn,
                  patientDob: patient?.dateOfBirth || '',
                  patientSex: patient?.sex || '',
                  wardUnit: patient?.wardUnit || 'General Medical Ward',
                  bedLabel: patient?.bedLabel || '',
                },
              })
            }
          >
            <ScanText color={colors.textPrimary} size={14} />
            <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Scan OCR</Text>
          </Pressable>
        </View>

        <View style={styles.actionRow}>
          <Pressable
            style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
            onPress={() => setActiveDrawer((d) => (d === 'transfer' ? 'none' : 'transfer'))}
          >
            <ArrowRightLeft color={colors.textPrimary} size={13} />
            <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Transfer</Text>
          </Pressable>
          <Pressable
            style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
            onPress={() => setActiveDrawer((d) => (d === 'edit' ? 'none' : 'edit'))}
          >
            <Edit3 color={colors.textPrimary} size={13} />
            <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Edit</Text>
          </Pressable>
          <Pressable
            style={[styles.outlineBtn, {borderColor: colors.dangerBorder}]}
            onPress={() => setActiveDrawer((d) => (d === 'discharge' ? 'none' : 'discharge'))}
          >
            <LogOut color={colors.dangerText} size={13} />
            <Text style={[styles.outlineBtnText, {color: colors.dangerText}]}>Discharge</Text>
          </Pressable>
        </View>
      </View>

      {/* Bedside Vitals Recording Drawer */}
      {activeDrawer === 'vitals' && (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.teal}]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.eyebrow, {color: colors.teal}]}>RECORD BEDSIDE VITALS</Text>
            <Text style={[styles.newsBadge, {color: liveNews2Preview.score >= 5 ? colors.dangerText : colors.textPrimary}]}>
              NEWS2: {liveNews2Preview.score} ({liveNews2Preview.band})
            </Text>
          </View>
          <View style={styles.actionRow}>
            <TextInput
              value={bpSys}
              onChangeText={setBpSys}
              placeholder="Sys BP"
              keyboardType="numeric"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={bpDia}
              onChangeText={setBpDia}
              placeholder="Dia BP"
              keyboardType="numeric"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={hr}
              onChangeText={setHr}
              placeholder="HR bpm"
              keyboardType="numeric"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
          </View>
          <View style={styles.actionRow}>
            <TextInput
              value={rr}
              onChangeText={setRr}
              placeholder="RR /min"
              keyboardType="numeric"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={spo2}
              onChangeText={setSpo2}
              placeholder="SpO2 %"
              keyboardType="numeric"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={tempC}
              onChangeText={setTempC}
              placeholder="Temp °C"
              keyboardType="decimal-pad"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
          </View>
          <View style={styles.actionRow}>
            {(['Alert', 'Voice', 'Pain', 'Unresponsive'] as const).map((level) => (
              <Pressable
                key={level}
                onPress={() => setAvpu(level)}
                style={[
                  styles.smallChip,
                  {
                    backgroundColor: avpu === level ? colors.primaryBtnBg : colors.surface,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.smallChipText, {color: avpu === level ? colors.primaryBtnText : colors.textPrimary}]}>
                  {level}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            disabled={busy === 'vitals'}
            style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
            onPress={() => void handleSaveVitals()}
          >
            <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
              {busy === 'vitals' ? 'Saving Vitals...' : 'Save Vitals to Chart & Recalculate NEWS2'}
            </Text>
          </Pressable>
        </View>
      )}

      {/* Ward Bed Transfer Drawer */}
      {activeDrawer === 'transfer' && (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>WARD BED TRANSFER</Text>
          <TextInput
            value={targetWard}
            onChangeText={setTargetWard}
            placeholder="Target Ward (e.g. ICU)"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <TextInput
            value={targetBed}
            onChangeText={setTargetBed}
            placeholder="Target Bed Label (e.g. Bed 3)"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <Pressable
            disabled={busy === 'transfer'}
            style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
            onPress={() => void handleTransfer()}
          >
            <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
              {busy === 'transfer' ? 'Transferring...' : 'Confirm Bed Transfer'}
            </Text>
          </Pressable>
        </View>
      )}

      {/* Edit Demographics Drawer */}
      {activeDrawer === 'edit' && (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>EDIT DEMOGRAPHICS &amp; ALLERGIES</Text>
          <TextInput
            value={editName}
            onChangeText={setEditName}
            placeholder="Patient Full Name"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <TextInput
            value={editAllergies}
            onChangeText={setEditAllergies}
            placeholder="Allergies (e.g. Penicillin, NKDA)"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <View style={styles.actionRow}>
            <TextInput
              value={editBlood}
              onChangeText={setEditBlood}
              placeholder="Blood Group"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={editPhone}
              onChangeText={setEditPhone}
              placeholder="Phone"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
          </View>
          <Pressable
            disabled={busy === 'edit'}
            style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
            onPress={() => void handleSaveDemographics()}
          >
            <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
              {busy === 'edit' ? 'Saving...' : 'Save Patient Demographics'}
            </Text>
          </Pressable>
        </View>
      )}

      {/* Discharge Confirmation Drawer */}
      {activeDrawer === 'discharge' && (
        <View style={[styles.card, {backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder}]}>
          <Text style={[styles.eyebrow, {color: colors.dangerText}]}>DISCHARGE PATIENT FROM WARD</Text>
          <Text style={[styles.meta, {color: colors.dangerText}]}>
            This releases the patient's assigned ward bed for cleaning and logs a clinical discharge event.
          </Text>
          <TextInput
            value={disposition}
            onChangeText={setDisposition}
            placeholder="Discharge Disposition"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.dangerBorder, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <Pressable
            disabled={busy === 'discharge'}
            style={[styles.primaryBtn, {backgroundColor: '#B91C1C'}]}
            onPress={() => void handleDischarge()}
          >
            <Text style={[styles.primaryBtnText, {color: '#FFFFFF'}]}>
              {busy === 'discharge' ? 'Discharging...' : 'Confirm Ward Discharge'}
            </Text>
          </Pressable>
        </View>
      )}

      {/* NEWS2 Early Warning & Visual Vitals Sparkline Charts */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <View style={styles.rowIcon}>
          <Activity color={colors.textPrimary} size={16} />
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>NEWS2 &amp; VITALS TREND GRAPHS</Text>
        </View>
        {news2 ? (
          <>
            <Text style={[styles.newsScore, {color: news2.score >= 5 ? colors.dangerText : colors.textPrimary}]}>
              NEWS2 {news2.score} · {news2.riskBand}
            </Text>
            <Text style={[styles.meta, {color: colors.textSecondary}]}>{news2.clinicalResponse}</Text>
          </>
        ) : (
          <Text style={[styles.meta, {color: colors.textSecondary}]}>
            No vitals charted yet. Tap "Record Vitals" above to chart bedside observations.
          </Text>
        )}

        {(hrSeries.length > 0 || spo2Series.length > 0 || sbpSeries.length > 0 || newsSeries.length > 0) && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8, paddingTop: 4}}>
            <SparklineChart
              label="HEART RATE"
              unit=" bpm"
              values={hrSeries}
              stroke="#0F6B66"
              textColor={colors.textPrimary}
              mutedColor={colors.textMuted}
              borderColor={colors.border}
              bgColor={colors.surface}
            />
            <SparklineChart
              label="SpO2"
              unit="%"
              values={spo2Series}
              stroke="#2563EB"
              textColor={colors.textPrimary}
              mutedColor={colors.textMuted}
              borderColor={colors.border}
              bgColor={colors.surface}
            />
            <SparklineChart
              label="SYSTOLIC BP"
              unit=" mmHg"
              values={sbpSeries}
              stroke="#7C3AED"
              textColor={colors.textPrimary}
              mutedColor={colors.textMuted}
              borderColor={colors.border}
              bgColor={colors.surface}
            />
            <SparklineChart
              label="NEWS2 SCORE"
              unit=""
              values={newsSeries}
              stroke="#DC2626"
              textColor={colors.textPrimary}
              mutedColor={colors.textMuted}
              borderColor={colors.border}
              bgColor={colors.surface}
            />
          </ScrollView>
        )}

        {labSeries.length > 0 && (
          <View style={{gap: 6, paddingTop: 6}}>
            <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
              LONGITUDINAL LAB TRENDS ({labSeries.length})
            </Text>
            {labSeries.slice(0, 6).map((lab) => {
              const latest = lab.points[lab.points.length - 1];
              const flag = (latest?.flag || '').toUpperCase();
              const isCrit = flag === 'CRITICAL' || flag === 'HIGH' || flag === 'LOW';
              return (
                <View key={lab.testName} style={[styles.labRow, {borderTopColor: colors.border}]}>
                  <Text style={[styles.docTitle, {color: colors.textPrimary, flex: 1}]} numberOfLines={1}>
                    {lab.testName}
                  </Text>
                  <Text
                    style={[
                      styles.vitalsMono,
                      {color: isCrit ? colors.dangerText : colors.textPrimary},
                    ]}
                  >
                    {latest?.rawValue || latest?.value} {lab.unit}
                    {flag ? ` · ${flag}` : ''}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Chart Timeline */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
          PATIENT CHART RECORDS ({timeline.length})
        </Text>
        {timeline.length === 0 ? (
          <Text style={[styles.meta, {color: colors.textSecondary}]}>
            No clinical forms or scans filed for this patient yet.
          </Text>
        ) : (
          timeline.map((item) => (
            <Pressable
              key={item.entryKey}
              style={[styles.timelineRow, {borderTopColor: colors.border}]}
              onPress={() => {
                if (item.kind === 'DOCUMENT') {
                  router.push(`/record/${item.id}`);
                } else if (item.kind === 'VAULT_FILE') {
                  router.push('/vault');
                }
              }}
            >
              <FileText color={colors.textPrimary} size={16} />
              <View style={{flex: 1}}>
                <Text style={[styles.docTitle, {color: colors.textPrimary}]} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={[styles.docMeta, {color: colors.textMuted}]}>
                  {item.uid} · {item.status} · {new Date(item.timestamp).toLocaleDateString()}
                </Text>
              </View>
            </Pressable>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 12, paddingBottom: 36},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  notice: {borderWidth: 1.5, borderRadius: 10, padding: 10},
  noticeText: {fontSize: 12, fontWeight: '600'},
  card: {borderRadius: 12, borderWidth: 1, padding: 14, gap: 8},
  rowIcon: {flexDirection: 'row', alignItems: 'center', gap: 6},
  rowBetween: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  eyebrow: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700'},
  name: {fontSize: 18, fontWeight: '800'},
  meta: {fontSize: 12, lineHeight: 18},
  newsScore: {fontSize: 16, fontFamily: 'monospace', fontWeight: '800'},
  newsBadge: {fontSize: 11, fontFamily: 'monospace', fontWeight: '800'},
  vitalsMono: {fontSize: 12, fontFamily: 'monospace', fontWeight: '700'},
  allergyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
  },
  allergyText: {fontSize: 12, fontWeight: '700', flex: 1},
  actionRow: {flexDirection: 'row', gap: 8, paddingTop: 2},
  primaryBtn: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {fontSize: 12, fontWeight: '700'},
  outlineBtn: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  outlineBtnText: {fontSize: 12, fontWeight: '700'},
  smallChip: {flex: 1, borderWidth: 1, borderRadius: 8, paddingVertical: 7, alignItems: 'center'},
  smallChipText: {fontSize: 11, fontWeight: '700'},
  input: {height: 40, borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, fontSize: 13},
  sparkCard: {
    width: 150,
    borderRadius: 10,
    borderWidth: 1,
    padding: 8,
    gap: 2,
  },
  sparkLabel: {fontSize: 9, fontFamily: 'monospace', fontWeight: '700'},
  sparkVal: {fontSize: 14, fontWeight: '800', fontFamily: 'monospace'},
  labRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  docTitle: {fontSize: 13, fontWeight: '700'},
  docMeta: {fontSize: 11, fontFamily: 'monospace', marginTop: 2},
});
