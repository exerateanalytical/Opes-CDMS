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
  Activity,
  BedDouble,
  CheckCircle2,
  ClipboardCheck,
  FlaskConical,
  Pill,
  Plus,
  Stethoscope,
} from 'lucide-react-native';
import {
  acknowledgeSbarHandover,
  administerEmarOrder,
  createCpoeOrder,
  createEmarOrder,
  createSbarHandover,
  createTriageAppointment,
  fetchCpoeOrders,
  fetchEmarOrders,
  fetchSbarHandovers,
  fetchTriageAppointments,
  fetchWardBeds,
  updateCpoeOrder,
  updateTriageAppointment,
  updateWardBedStatus,
  type CpoeOrderRecord,
  type EmarOrderRecord,
  type SbarHandoverRecord,
  type TriageAppointmentRecord,
  type WardBedRecord,
} from '../src/lib/api';
import {useMobileTheme} from '../src/theme';

type HubTab = 'beds' | 'sbar' | 'emar' | 'triage' | 'cpoe';

const BED_STATUSES: WardBedRecord['status'][] = [
  'AVAILABLE',
  'OCCUPIED',
  'CLEANING',
  'ISOLATION',
  'MAINTENANCE',
];

const TRIAGE_NEXT: Record<TriageAppointmentRecord['status'], TriageAppointmentRecord['status']> = {
  SCHEDULED: 'CHECKED_IN',
  CHECKED_IN: 'TRIAGED',
  TRIAGED: 'IN_CONSULT',
  IN_CONSULT: 'COMPLETED',
  COMPLETED: 'COMPLETED',
  NO_SHOW: 'CHECKED_IN',
};

const CPOE_NEXT: Record<CpoeOrderRecord['status'], CpoeOrderRecord['status']> = {
  ORDERED: 'COLLECTED',
  COLLECTED: 'IN_LAB',
  IN_LAB: 'RESULTED',
  RESULTED: 'CRITICAL_ACK',
  CRITICAL_ACK: 'CRITICAL_ACK',
};

export default function WardOpsHubScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();

  const [tab, setTab] = useState<HubTab>('beds');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [beds, setBeds] = useState<WardBedRecord[]>([]);
  const [handovers, setHandovers] = useState<SbarHandoverRecord[]>([]);
  const [emar, setEmar] = useState<EmarOrderRecord[]>([]);
  const [triage, setTriage] = useState<TriageAppointmentRecord[]>([]);
  const [cpoe, setCpoe] = useState<CpoeOrderRecord[]>([]);

  // Composer visibility
  const [composerOpen, setComposerOpen] = useState(false);

  // SBAR Form
  const [sbarPatient, setSbarPatient] = useState('');
  const [sbarMrn, setSbarMrn] = useState('');
  const [sbarWard, setSbarWard] = useState('General Medical Ward');
  const [sbarAcuity, setSbarAcuity] = useState<SbarHandoverRecord['acuity']>('WATCH');
  const [sbarSituation, setSbarSituation] = useState('');
  const [sbarRecommendation, setSbarRecommendation] = useState('');

  // eMAR Form
  const [emarPatient, setEmarPatient] = useState('');
  const [emarMrn, setEmarMrn] = useState('');
  const [emarWard, setEmarWard] = useState('General Medical Ward');
  const [emarMed, setEmarMed] = useState('');
  const [emarDose, setEmarDose] = useState('');
  const [emarRoute, setEmarRoute] = useState('PO');
  const [barcodeVerifiedIds, setBarcodeVerifiedIds] = useState<Record<number, boolean>>({});

  // Triage Form
  const [triagePatient, setTriagePatient] = useState('');
  const [triageDept, setTriageDept] = useState('ED');
  const [triageEsi, setTriageEsi] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [triageComplaint, setTriageComplaint] = useState('');
  const [triageVitals, setTriageVitals] = useState('');

  // CPOE Form
  const [cpoePatient, setCpoePatient] = useState('');
  const [cpoeMrn, setCpoeMrn] = useState('');
  const [cpoeWard, setCpoeWard] = useState('General Medical Ward');
  const [cpoeCategory, setCpoeCategory] = useState<CpoeOrderRecord['category']>('LAB');
  const [cpoeTest, setCpoeTest] = useState('');
  const [cpoePriority, setCpoePriority] = useState<CpoeOrderRecord['priority']>('ROUTINE');

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [bedsRes, sbarRes, emarRes, triageRes, cpoeRes] = await Promise.all([
        fetchWardBeds().catch(() => ({beds: []})),
        fetchSbarHandovers().catch(() => ({handovers: []})),
        fetchEmarOrders().catch(() => ({orders: []})),
        fetchTriageAppointments().catch(() => ({entries: []})),
        fetchCpoeOrders().catch(() => ({orders: []})),
      ]);
      setBeds(bedsRes.beds || []);
      setHandovers(sbarRes.handovers || []);
      setEmar(emarRes.orders || []);
      setTriage(triageRes.entries || []);
      setCpoe(cpoeRes.orders || []);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Sign in on Home to access Inpatient Care Hub.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleBedStatus = async (bed: WardBedRecord, status: WardBedRecord['status']) => {
    setBusyId(`bed-${bed.id}`);
    setNotice(null);
    try {
      await updateWardBedStatus({wardUnit: bed.wardUnit, bedLabel: bed.bedLabel, status});
      setNotice(`${bed.wardUnit} · ${bed.bedLabel} marked ${status}.`);
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to update bed status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateSbar = async () => {
    if (!sbarPatient.trim() || !sbarSituation.trim()) {
      setNotice('Patient name and SBAR situation are required.');
      return;
    }
    setBusyId('create-sbar');
    try {
      await createSbarHandover({
        wardUnit: sbarWard.trim() || 'General Medical Ward',
        patientName: sbarPatient.trim(),
        patientMrn: sbarMrn.trim() || undefined,
        acuity: sbarAcuity,
        situation: sbarSituation.trim(),
        recommendation: sbarRecommendation.trim() || undefined,
      });
      setSbarPatient('');
      setSbarMrn('');
      setSbarSituation('');
      setSbarRecommendation('');
      setComposerOpen(false);
      setNotice('SBAR shift handover posted to ward.');
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to create SBAR handover.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAckSbar = async (id: number) => {
    setBusyId(`sbar-${id}`);
    try {
      await acknowledgeSbarHandover(id);
      setNotice('SBAR handover acknowledged.');
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to acknowledge handover.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateEmar = async () => {
    if (!emarPatient.trim() || !emarMrn.trim() || !emarMed.trim()) {
      setNotice('Patient name, MRN, and medication are required.');
      return;
    }
    setBusyId('create-emar');
    try {
      await createEmarOrder({
        patientMrn: emarMrn.trim(),
        patientName: emarPatient.trim(),
        wardUnit: emarWard.trim() || 'General Medical Ward',
        medication: emarMed.trim(),
        dose: emarDose.trim() || undefined,
        route: emarRoute.trim() || 'PO',
      });
      setEmarPatient('');
      setEmarMrn('');
      setEmarMed('');
      setEmarDose('');
      setComposerOpen(false);
      setNotice('Medication order added to eMAR.');
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to create eMAR order.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdminEmar = async (order: EmarOrderRecord, status: 'GIVEN' | 'HELD' | 'REFUSED') => {
    setBusyId(`emar-${order.id}`);
    try {
      await administerEmarOrder(order.id, {
        status,
        barcodeVerified: Boolean(barcodeVerifiedIds[order.id]),
      });
      setNotice(`${order.medication} marked ${status} for ${order.patientName}.`);
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to record eMAR administration.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateTriage = async () => {
    if (!triagePatient.trim()) {
      setNotice('Patient name is required for triage check-in.');
      return;
    }
    setBusyId('create-triage');
    try {
      await createTriageAppointment({
        patientName: triagePatient.trim(),
        departmentCode: triageDept.trim() || 'ED',
        visitType: triageDept.toUpperCase() === 'ED' ? 'EMERGENCY_TRIAGE' : 'OUTPATIENT',
        esiLevel: triageEsi,
        chiefComplaint: triageComplaint.trim() || undefined,
        vitalsSummary: triageVitals.trim() || undefined,
      });
      setTriagePatient('');
      setTriageComplaint('');
      setTriageVitals('');
      setComposerOpen(false);
      setNotice('Patient checked into ED/OPD triage queue.');
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to add triage entry.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceTriage = async (entry: TriageAppointmentRecord) => {
    const nextStatus = TRIAGE_NEXT[entry.status];
    setBusyId(`triage-${entry.id}`);
    try {
      await updateTriageAppointment(entry.id, {status: nextStatus});
      setNotice(`${entry.patientName} moved to ${nextStatus.replace(/_/g, ' ')}.`);
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to update triage status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateCpoe = async () => {
    if (!cpoePatient.trim() || !cpoeMrn.trim() || !cpoeTest.trim()) {
      setNotice('Patient name, MRN, and diagnostic test name are required.');
      return;
    }
    setBusyId('create-cpoe');
    try {
      await createCpoeOrder({
        patientMrn: cpoeMrn.trim(),
        patientName: cpoePatient.trim(),
        wardUnit: cpoeWard.trim() || 'General Medical Ward',
        category: cpoeCategory,
        testName: cpoeTest.trim(),
        priority: cpoePriority,
      });
      setCpoePatient('');
      setCpoeMrn('');
      setCpoeTest('');
      setComposerOpen(false);
      setNotice(`Placed ${cpoePriority} ${cpoeCategory} order.`);
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to place diagnostic order.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceCpoe = async (order: CpoeOrderRecord) => {
    const nextStatus = CPOE_NEXT[order.status];
    setBusyId(`cpoe-${order.id}`);
    try {
      await updateCpoeOrder(order.id, {status: nextStatus});
      setNotice(`${order.testName} updated to ${nextStatus.replace(/_/g, ' ')}.`);
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to update CPOE order.');
    } finally {
      setBusyId(null);
    }
  };

  const tabItems: Array<{key: HubTab; label: string; count: number}> = [
    {key: 'beds', label: 'Beds', count: beds.length},
    {key: 'sbar', label: 'SBAR', count: handovers.length},
    {key: 'emar', label: 'eMAR', count: emar.filter((e) => e.status === 'DUE' || e.status === 'DISPENSED').length},
    {key: 'triage', label: 'Triage', count: triage.filter((e) => e.status !== 'COMPLETED').length},
    {key: 'cpoe', label: 'CPOE', count: cpoe.filter((o) => o.status !== 'CRITICAL_ACK').length},
  ];

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadAll(true)} />}
    >
      {/* Top Clinical KPI Bar */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.kpiNum, {color: colors.textPrimary}]}>
            {beds.filter((b) => b.status === 'OCCUPIED').length}/{beds.length}
          </Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>Occupied Beds</Text>
        </View>
        <View style={[styles.kpiCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.kpiNum, {color: colors.textPrimary}]}>
            {emar.filter((e) => e.status === 'DUE').length}
          </Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>eMAR Due</Text>
        </View>
        <View style={[styles.kpiCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.kpiNum, {color: colors.textPrimary}]}>
            {triage.filter((t) => t.esiLevel <= 2 && t.status !== 'COMPLETED').length}
          </Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>ESI 1–2 Urgent</Text>
        </View>
      </View>

      {/* Horizontal Module Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8}}>
        {tabItems.map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => {
                setTab(item.key);
                setComposerOpen(false);
              }}
              style={[
                styles.tabChip,
                {
                  backgroundColor: active ? colors.primaryBtnBg : colors.card,
                  borderColor: active ? colors.primaryBtnBg : colors.borderStrong,
                },
              ]}
            >
              <Text style={[styles.tabChipText, {color: active ? colors.primaryBtnText : colors.textPrimary}]}>
                {item.label} ({item.count})
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {notice && (
        <View style={[styles.notice, {backgroundColor: colors.card, borderColor: colors.primaryBtnBg}]}>
          <Text style={[styles.noticeText, {color: colors.textPrimary}]}>{notice}</Text>
        </View>
      )}

      {/* Action Header for Tabs with Composers */}
      {tab !== 'beds' && (
        <Pressable
          style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
          onPress={() => setComposerOpen((v) => !v)}
        >
          <Plus color={colors.primaryBtnText} size={16} />
          <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
            {composerOpen
              ? 'Close Composer'
              : tab === 'sbar'
                ? 'New SBAR Shift Handover'
                : tab === 'emar'
                  ? 'Add eMAR Medication Order'
                  : tab === 'triage'
                    ? 'Check-In ED / OPD Patient'
                    : 'Place CPOE Lab / Imaging Order'}
          </Text>
        </Pressable>
      )}

      {/* Inline Composers */}
      {composerOpen && tab === 'sbar' && (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>NEW SBAR HANDOVER</Text>
          <TextInput
            value={sbarPatient}
            onChangeText={setSbarPatient}
            placeholder="Patient Full Name *"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <View style={styles.rowGap}>
            <TextInput
              value={sbarMrn}
              onChangeText={setSbarMrn}
              placeholder="MRN (optional)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={sbarWard}
              onChangeText={setSbarWard}
              placeholder="Ward Unit"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
          </View>
          <View style={styles.rowGap}>
            {(['STABLE', 'WATCH', 'UNSTABLE', 'CRITICAL'] as const).map((a) => (
              <Pressable
                key={a}
                onPress={() => setSbarAcuity(a)}
                style={[
                  styles.smallChip,
                  {
                    backgroundColor: sbarAcuity === a ? colors.primaryBtnBg : colors.surface,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.smallChipText, {color: sbarAcuity === a ? colors.primaryBtnText : colors.textPrimary}]}>
                  {a}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={sbarSituation}
            onChangeText={setSbarSituation}
            placeholder="Situation & Clinical Status *"
            placeholderTextColor={colors.textMuted}
            multiline
            style={[styles.textArea, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <TextInput
            value={sbarRecommendation}
            onChangeText={setSbarRecommendation}
            placeholder="Recommendation / Next Shift Tasks"
            placeholderTextColor={colors.textMuted}
            multiline
            style={[styles.textArea, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <Pressable
            disabled={busyId === 'create-sbar'}
            style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
            onPress={() => void handleCreateSbar()}
          >
            <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
              {busyId === 'create-sbar' ? 'Posting...' : 'Post SBAR Handover'}
            </Text>
          </Pressable>
        </View>
      )}

      {composerOpen && tab === 'emar' && (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>NEW eMAR MEDICATION ORDER</Text>
          <View style={styles.rowGap}>
            <TextInput
              value={emarPatient}
              onChangeText={setEmarPatient}
              placeholder="Patient Name *"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={emarMrn}
              onChangeText={setEmarMrn}
              placeholder="MRN *"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
          </View>
          <TextInput
            value={emarMed}
            onChangeText={setEmarMed}
            placeholder="Medication Name (e.g. Ceftriaxone 1g) *"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <View style={styles.rowGap}>
            <TextInput
              value={emarDose}
              onChangeText={setEmarDose}
              placeholder="Dose (e.g. 1g q12h)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={emarRoute}
              onChangeText={setEmarRoute}
              placeholder="Route (IV/PO)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {width: 100, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
          </View>
          <TextInput
            value={emarWard}
            onChangeText={setEmarWard}
            placeholder="Ward Unit"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <Pressable
            disabled={busyId === 'create-emar'}
            style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
            onPress={() => void handleCreateEmar()}
          >
            <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
              {busyId === 'create-emar' ? 'Saving...' : 'Add to eMAR'}
            </Text>
          </Pressable>
        </View>
      )}

      {composerOpen && tab === 'triage' && (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>ED / OPD TRIAGE CHECK-IN</Text>
          <View style={styles.rowGap}>
            <TextInput
              value={triagePatient}
              onChangeText={setTriagePatient}
              placeholder="Patient Name *"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={triageDept}
              onChangeText={setTriageDept}
              placeholder="Dept (ED/OPD)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {width: 100, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
          </View>
          <Text style={[styles.meta, {color: colors.textSecondary}]}>ESI Acuity Level (1 = Immediate, 5 = Non-Urgent)</Text>
          <View style={styles.rowGap}>
            {([1, 2, 3, 4, 5] as const).map((lvl) => (
              <Pressable
                key={lvl}
                onPress={() => setTriageEsi(lvl)}
                style={[
                  styles.smallChip,
                  {
                    backgroundColor: triageEsi === lvl ? (lvl <= 2 ? '#B91C1C' : colors.primaryBtnBg) : colors.surface,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.smallChipText, {color: triageEsi === lvl ? '#FFFFFF' : colors.textPrimary}]}>
                  ESI-{lvl}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={triageComplaint}
            onChangeText={setTriageComplaint}
            placeholder="Chief Complaint"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <TextInput
            value={triageVitals}
            onChangeText={setTriageVitals}
            placeholder="Quick Vitals (e.g. BP 130/80, HR 92, SpO2 98%)"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <Pressable
            disabled={busyId === 'create-triage'}
            style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
            onPress={() => void handleCreateTriage()}
          >
            <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
              {busyId === 'create-triage' ? 'Checking In...' : 'Check In Patient'}
            </Text>
          </Pressable>
        </View>
      )}

      {composerOpen && tab === 'cpoe' && (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>PLACE DIAGNOSTIC ORDER (CPOE)</Text>
          <View style={styles.rowGap}>
            <TextInput
              value={cpoePatient}
              onChangeText={setCpoePatient}
              placeholder="Patient Name *"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={cpoeMrn}
              onChangeText={setCpoeMrn}
              placeholder="MRN *"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
          </View>
          <View style={styles.rowGap}>
            {(['LAB', 'RADIOLOGY', 'PATHOLOGY', 'CARDIOLOGY'] as const).map((cat) => (
              <Pressable
                key={cat}
                onPress={() => setCpoeCategory(cat)}
                style={[
                  styles.smallChip,
                  {
                    backgroundColor: cpoeCategory === cat ? colors.primaryBtnBg : colors.surface,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.smallChipText, {color: cpoeCategory === cat ? colors.primaryBtnText : colors.textPrimary}]}>
                  {cat}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={cpoeTest}
            onChangeText={setCpoeTest}
            placeholder="Test / Study Name (e.g. CBC + Troponin I) *"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <View style={styles.rowGap}>
            {(['ROUTINE', 'URGENT', 'STAT'] as const).map((p) => (
              <Pressable
                key={p}
                onPress={() => setCpoePriority(p)}
                style={[
                  styles.smallChip,
                  {
                    backgroundColor: cpoePriority === p ? (p === 'STAT' ? '#B91C1C' : colors.primaryBtnBg) : colors.surface,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.smallChipText, {color: cpoePriority === p ? '#FFFFFF' : colors.textPrimary}]}>
                  {p}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={cpoeWard}
            onChangeText={setCpoeWard}
            placeholder="Ward Unit"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <Pressable
            disabled={busyId === 'create-cpoe'}
            style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
            onPress={() => void handleCreateCpoe()}
          >
            <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
              {busyId === 'create-cpoe' ? 'Ordering...' : 'Submit CPOE Order'}
            </Text>
          </Pressable>
        </View>
      )}

      {/* Main Content List per Tab */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textPrimary} />
        </View>
      ) : tab === 'beds' ? (
        beds.length === 0 ? (
          <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <Text style={[styles.meta, {color: colors.textSecondary}]}>No ward beds found. Pull down to refresh.</Text>
          </View>
        ) : (
          beds.map((bed) => (
            <View key={bed.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
              <View style={styles.rowBetween}>
                <View style={styles.rowIcon}>
                  <BedDouble color={colors.textPrimary} size={16} />
                  <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>
                    {bed.wardUnit} · {bed.bedLabel}
                  </Text>
                </View>
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor:
                        bed.status === 'OCCUPIED'
                          ? colors.warningBg
                          : bed.status === 'ISOLATION'
                            ? colors.dangerBg
                            : colors.successBg,
                      borderColor: colors.borderStrong,
                    },
                  ]}
                >
                  <Text style={[styles.badgeText, {color: colors.textPrimary}]}>{bed.status}</Text>
                </View>
              </View>
              {bed.patientName ? (
                <Pressable onPress={() => bed.patientMrn && router.push(`/patient/${encodeURIComponent(bed.patientMrn)}`)}>
                  <Text style={[styles.metaStrong, {color: colors.teal}]}>
                    {bed.patientName} ({bed.patientMrn}) → Open Dossier
                  </Text>
                </Pressable>
              ) : (
                <Text style={[styles.meta, {color: colors.textMuted}]}>No patient currently assigned</Text>
              )}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 6}}>
                {BED_STATUSES.map((st) => (
                  <Pressable
                    key={st}
                    disabled={busyId === `bed-${bed.id}`}
                    onPress={() => void handleBedStatus(bed, st)}
                    style={[
                      styles.smallChip,
                      {
                        backgroundColor: bed.status === st ? colors.primaryBtnBg : colors.surface,
                        borderColor: colors.borderStrong,
                      },
                    ]}
                  >
                    <Text style={[styles.smallChipText, {color: bed.status === st ? colors.primaryBtnText : colors.textPrimary}]}>
                      {st}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ))
        )
      ) : tab === 'sbar' ? (
        handovers.map((h) => (
          <View key={h.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <View style={styles.rowBetween}>
              <View style={styles.rowIcon}>
                <ClipboardCheck color={colors.textPrimary} size={16} />
                <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>{h.patientName}</Text>
              </View>
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor: h.acuity === 'CRITICAL' || h.acuity === 'UNSTABLE' ? colors.dangerBg : colors.surface,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.badgeText, {color: colors.textPrimary}]}>{h.acuity}</Text>
              </View>
            </View>
            <Text style={[styles.meta, {color: colors.textMuted}]}>
              {h.wardUnit} {h.bedLabel ? `· ${h.bedLabel}` : ''} {h.patientMrn ? `· ${h.patientMrn}` : ''}
            </Text>
            <Text style={[styles.bodyText, {color: colors.textPrimary}]}>S: {h.situation}</Text>
            {h.recommendation ? (
              <Text style={[styles.meta, {color: colors.textSecondary}]}>R: {h.recommendation}</Text>
            ) : null}
            {h.acknowledgedBy ? (
              <Text style={[styles.meta, {color: colors.successText}]}>
                ✓ Acknowledged by {h.acknowledgedBy}
              </Text>
            ) : (
              <Pressable
                disabled={busyId === `sbar-${h.id}`}
                style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
                onPress={() => void handleAckSbar(h.id)}
              >
                <CheckCircle2 color={colors.textPrimary} size={14} />
                <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>
                  {busyId === `sbar-${h.id}` ? 'Acknowledging...' : 'Acknowledge Handover'}
                </Text>
              </Pressable>
            )}
          </View>
        ))
      ) : tab === 'emar' ? (
        emar.map((order) => {
          const verified = Boolean(barcodeVerifiedIds[order.id] || order.barcodeVerified);
          return (
            <View key={order.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
              <View style={styles.rowBetween}>
                <View style={[styles.rowIcon, {flex: 1}]}>
                  <Pill color={colors.textPrimary} size={16} />
                  <Text style={[styles.cardTitle, {color: colors.textPrimary}]} numberOfLines={1}>
                    {order.medication}
                  </Text>
                </View>
                <View style={[styles.badge, {backgroundColor: colors.surface, borderColor: colors.borderStrong}]}>
                  <Text style={[styles.badgeText, {color: colors.textPrimary}]}>{order.status}</Text>
                </View>
              </View>
              <Text style={[styles.meta, {color: colors.textSecondary}]}>
                {order.patientName} ({order.patientMrn}) · {order.wardUnit}
              </Text>
              <Text style={[styles.meta, {color: colors.textMuted}]}>
                {[order.dose, order.route, order.frequency, order.scheduledTime].filter(Boolean).join(' · ') || 'Scheduled dose'}
              </Text>
              {order.status !== 'GIVEN' && (
                <>
                  <Pressable
                    onPress={() =>
                      setBarcodeVerifiedIds((prev) => ({...prev, [order.id]: !verified}))
                    }
                    style={[
                      styles.verifyRow,
                      {
                        backgroundColor: verified ? colors.successBg : colors.surface,
                        borderColor: verified ? colors.successBorder : colors.border,
                      },
                    ]}
                  >
                    <CheckCircle2 color={verified ? colors.successText : colors.textMuted} size={15} />
                    <Text style={[styles.metaStrong, {color: verified ? colors.successText : colors.textSecondary}]}>
                      {verified ? '5-Rights & Wristband Verified' : 'Tap to Confirm 5-Rights Verification'}
                    </Text>
                  </Pressable>
                  <View style={styles.rowGap}>
                    <Pressable
                      disabled={busyId === `emar-${order.id}`}
                      style={[styles.primaryBtn, {flex: 1, height: 38, backgroundColor: colors.primaryBtnBg}]}
                      onPress={() => void handleAdminEmar(order, 'GIVEN')}
                    >
                      <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>Mark Given</Text>
                    </Pressable>
                    <Pressable
                      disabled={busyId === `emar-${order.id}`}
                      style={[styles.outlineBtn, {flex: 1, height: 38, borderColor: colors.borderStrong}]}
                      onPress={() => void handleAdminEmar(order, 'HELD')}
                    >
                      <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Hold</Text>
                    </Pressable>
                    <Pressable
                      disabled={busyId === `emar-${order.id}`}
                      style={[styles.outlineBtn, {flex: 1, height: 38, borderColor: colors.borderStrong}]}
                      onPress={() => void handleAdminEmar(order, 'REFUSED')}
                    >
                      <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Refused</Text>
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          );
        })
      ) : tab === 'triage' ? (
        triage.map((entry) => (
          <View key={entry.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <View style={styles.rowBetween}>
              <View style={[styles.rowIcon, {flex: 1}]}>
                <Stethoscope color={colors.textPrimary} size={16} />
                <Text style={[styles.cardTitle, {color: colors.textPrimary}]} numberOfLines={1}>
                  {entry.patientName}
                </Text>
              </View>
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor: entry.esiLevel <= 2 ? colors.dangerBg : colors.surface,
                    borderColor: entry.esiLevel <= 2 ? colors.dangerBorder : colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.badgeText, {color: entry.esiLevel <= 2 ? colors.dangerText : colors.textPrimary}]}>
                  ESI-{entry.esiLevel} · {entry.status}
                </Text>
              </View>
            </View>
            <Text style={[styles.meta, {color: colors.textSecondary}]}>
              {entry.departmentCode} · {entry.visitType.replace(/_/g, ' ')}
              {entry.chiefComplaint ? ` · ${entry.chiefComplaint}` : ''}
            </Text>
            {entry.vitalsSummary ? (
              <Text style={[styles.monoLine, {color: colors.textPrimary}]}>{entry.vitalsSummary}</Text>
            ) : null}
            {entry.status !== 'COMPLETED' && (
              <Pressable
                disabled={busyId === `triage-${entry.id}`}
                style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
                onPress={() => void handleAdvanceTriage(entry)}
              >
                <Activity color={colors.textPrimary} size={14} />
                <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>
                  Advance to {TRIAGE_NEXT[entry.status].replace(/_/g, ' ')}
                </Text>
              </Pressable>
            )}
          </View>
        ))
      ) : (
        cpoe.map((order) => (
          <View key={order.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <View style={styles.rowBetween}>
              <View style={[styles.rowIcon, {flex: 1}]}>
                <FlaskConical color={colors.textPrimary} size={16} />
                <Text style={[styles.cardTitle, {color: colors.textPrimary}]} numberOfLines={1}>
                  {order.testName}
                </Text>
              </View>
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor: order.priority === 'STAT' || order.isCritical ? colors.dangerBg : colors.surface,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.badgeText, {color: colors.textPrimary}]}>
                  {order.priority} · {order.status}
                </Text>
              </View>
            </View>
            <Text style={[styles.meta, {color: colors.textSecondary}]}>
              {order.patientName} ({order.patientMrn}) · {order.category} · {order.wardUnit}
            </Text>
            {order.resultSummary ? (
              <Text style={[styles.bodyText, {color: colors.textPrimary}]}>{order.resultSummary}</Text>
            ) : null}
            {order.status !== 'CRITICAL_ACK' && (
              <Pressable
                disabled={busyId === `cpoe-${order.id}`}
                style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
                onPress={() => void handleAdvanceCpoe(order)}
              >
                <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>
                  Mark {CPOE_NEXT[order.status].replace(/_/g, ' ')}
                </Text>
              </Pressable>
            )}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 12, paddingBottom: 36},
  center: {padding: 36, alignItems: 'center'},
  kpiRow: {flexDirection: 'row', gap: 8},
  kpiCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
    gap: 2,
  },
  kpiNum: {fontSize: 17, fontWeight: '800', fontFamily: 'monospace'},
  kpiLabel: {fontSize: 10, fontWeight: '600'},
  tabChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  tabChipText: {fontSize: 12, fontWeight: '700'},
  notice: {borderWidth: 1.5, borderRadius: 10, padding: 10},
  noticeText: {fontSize: 12, fontWeight: '700'},
  card: {borderRadius: 12, borderWidth: 1, padding: 14, gap: 8},
  rowBetween: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  rowIcon: {flexDirection: 'row', alignItems: 'center', gap: 6},
  rowGap: {flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap'},
  eyebrow: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700', letterSpacing: 0.8},
  cardTitle: {fontSize: 14, fontWeight: '700', flexShrink: 1},
  bodyText: {fontSize: 13, lineHeight: 19},
  meta: {fontSize: 12, lineHeight: 17},
  metaStrong: {fontSize: 12, fontWeight: '700'},
  monoLine: {fontSize: 11, fontFamily: 'monospace', fontWeight: '600'},
  badge: {borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3},
  badgeText: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700'},
  smallChip: {borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6},
  smallChipText: {fontSize: 11, fontWeight: '700'},
  verifyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  input: {
    height: 42,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  textArea: {
    minHeight: 72,
    borderRadius: 8,
    borderWidth: 1,
    padding: 10,
    fontSize: 13,
    textAlignVertical: 'top',
  },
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
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  outlineBtnText: {fontSize: 12, fontWeight: '700'},
});
