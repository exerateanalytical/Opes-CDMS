import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useRouter} from 'expo-router';
import {
  AlertOctagon,
  Barcode,
  CheckCircle2,
  FlaskConical,
  MessageSquare,
  Plus,
  Send,
} from 'lucide-react-native';
import {
  createCpoeOrder,
  fetchCpoeOrders,
  updateCpoeOrder,
  type CpoeOrderRecord,
} from '../src/lib/api';
import {useMobileTheme} from '../src/theme';

const LAB_PRESETS = [
  'CBC + Differential',
  'Malaria RDT & Smear',
  'Basic Metabolic Panel (BMP)',
  'Serum Electrolytes (Na/K/Cl)',
  'Liver Function Panel (LFT)',
  'Troponin-I STAT',
  'HbA1c + Fasting Glucose',
  'Urinalysis + Culture',
];

export default function LabLisWorkbenchScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'PENDING' | 'IN_LAB' | 'RESULTED' | 'CRITICAL'>('PENDING');

  const [orders, setOrders] = useState<CpoeOrderRecord[]>([]);

  // Inline analyzer result drafts per order
  const [resultDrafts, setResultDrafts] = useState<Record<number, string>>({});
  const [criticalFlags, setCriticalFlags] = useState<Record<number, boolean>>({});
  const [callbackDrafts, setCallbackDrafts] = useState<Record<number, string>>({});
  const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);

  // Quick New Lab Order composer
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [patientMrn, setPatientMrn] = useState('');
  const [patientName, setPatientName] = useState('');
  const [wardUnit, setWardUnit] = useState('General Medical Ward');
  const [testName, setTestName] = useState('CBC + Differential');
  const [priority, setPriority] = useState<CpoeOrderRecord['priority']>('URGENT');

  const loadOrders = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetchCpoeOrders();
      setOrders(res.orders || []);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to load LIS orders.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const counts = useMemo(() => {
    const pending = orders.filter((o) => o.status === 'ORDERED' || o.status === 'COLLECTED').length;
    const inLab = orders.filter((o) => o.status === 'IN_LAB').length;
    const resulted = orders.filter((o) => o.status === 'RESULTED' || o.status === 'CRITICAL_ACK').length;
    const critical = orders.filter((o) => o.isCritical).length;
    return {pending, inLab, resulted, critical};
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (filter === 'PENDING') return o.status === 'ORDERED' || o.status === 'COLLECTED';
      if (filter === 'IN_LAB') return o.status === 'IN_LAB';
      if (filter === 'RESULTED') return o.status === 'RESULTED' || o.status === 'CRITICAL_ACK';
      if (filter === 'CRITICAL') return Boolean(o.isCritical);
      return true;
    });
  }, [orders, filter]);

  const handleCreateOrder = async () => {
    if (!patientMrn.trim() || !patientName.trim() || !testName.trim()) {
      setNotice('Enter patient MRN, name, and lab test.');
      return;
    }
    setBusyId('new-order');
    setNotice(null);
    try {
      await createCpoeOrder({
        patientMrn: patientMrn.trim(),
        patientName: patientName.trim(),
        wardUnit: wardUnit.trim() || 'General Medical Ward',
        category: 'LAB',
        testName: testName.trim(),
        priority,
      });
      setPatientMrn('');
      setPatientName('');
      setNewOrderOpen(false);
      setFilter('PENDING');
      setNotice(`Ordered ${testName} (${priority}) into LIS queue.`);
      await loadOrders(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to create lab order.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCollectSpecimen = async (order: CpoeOrderRecord) => {
    setBusyId(`collect-${order.id}`);
    setNotice(null);
    const barcode = order.specimenId || `SP-${String(order.id).padStart(4, '0')}-${Date.now().toString().slice(-3)}`;
    try {
      await updateCpoeOrder(order.id, {
        status: 'COLLECTED',
        specimenId: barcode,
      });
      setNotice(`Specimen collected · Barcode ${barcode}.`);
      await loadOrders(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to log specimen collection.');
    } finally {
      setBusyId(null);
    }
  };

  const handleStartAnalyzer = async (order: CpoeOrderRecord) => {
    setBusyId(`run-${order.id}`);
    setNotice(null);
    try {
      await updateCpoeOrder(order.id, {
        status: 'IN_LAB',
        specimenId: order.specimenId || `SP-${String(order.id).padStart(4, '0')}`,
      });
      setNotice(`Loaded ${order.testName} onto LIS analyzer.`);
      setExpandedOrderId(order.id);
      await loadOrders(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to move order to analyzer.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReleaseResult = async (order: CpoeOrderRecord) => {
    const summary = (resultDrafts[order.id] ?? order.resultSummary ?? '').trim();
    if (!summary) {
      setNotice('Enter analyzer result values before releasing.');
      return;
    }
    const isCritical = Boolean(criticalFlags[order.id] ?? order.isCritical);
    const callbackLog = (callbackDrafts[order.id] ?? order.criticalCallbackLog ?? '').trim();

    setBusyId(`release-${order.id}`);
    setNotice(null);
    try {
      await updateCpoeOrder(order.id, {
        status: 'RESULTED',
        resultSummary: summary,
        isCritical,
        criticalCallbackLog: callbackLog || undefined,
      });
      setExpandedOrderId(null);
      setNotice(
        isCritical
          ? `CRITICAL result released for ${order.patientName} — instant ward push alert sent.`
          : `Verified LIS result released for ${order.patientName}.`,
      );
      await loadOrders(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to release LIS result.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAcknowledgeCritical = async (order: CpoeOrderRecord) => {
    setBusyId(`ack-${order.id}`);
    setNotice(null);
    try {
      await updateCpoeOrder(order.id, {
        status: 'CRITICAL_ACK',
        criticalCallbackLog:
          (callbackDrafts[order.id] || order.criticalCallbackLog || 'Read-back confirmed with attending clinician').trim(),
      });
      setNotice(`Critical read-back acknowledged for ${order.patientName}.`);
      await loadOrders(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to acknowledge critical result.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadOrders(true)} />}
    >
      {/* LIS Pipeline Filter Strip */}
      <View style={styles.rowGap}>
        {(
          [
            ['PENDING', `Queue (${counts.pending})`],
            ['IN_LAB', `Analyzer (${counts.inLab})`],
            ['RESULTED', `Resulted (${counts.resulted})`],
            ['CRITICAL', `Critical (${counts.critical})`],
          ] as const
        ).map(([key, label]) => {
          const active = filter === key;
          const isCritTab = key === 'CRITICAL';
          return (
            <Pressable
              key={key}
              onPress={() => setFilter(key)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active
                    ? isCritTab
                      ? colors.dangerText
                      : colors.primaryBtnBg
                    : colors.card,
                  borderColor: isCritTab ? colors.dangerBorder : colors.borderStrong,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  {
                    color: active
                      ? '#FFFFFF'
                      : isCritTab
                        ? colors.dangerText
                        : colors.textPrimary,
                  },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Quick Order Button */}
      <Pressable
        style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
        onPress={() => setNewOrderOpen((v) => !v)}
      >
        <Plus color={colors.primaryBtnText} size={16} />
        <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
          {newOrderOpen ? 'Close Lab Order Form' : '1-Tap New Lab / Specimen Order'}
        </Text>
      </Pressable>

      {notice && (
        <View style={[styles.notice, {backgroundColor: colors.card, borderColor: colors.primaryBtnBg}]}>
          <Text style={[styles.noticeText, {color: colors.textPrimary}]}>{notice}</Text>
        </View>
      )}

      {newOrderOpen && (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>NEW LIS SPECIMEN ORDER</Text>
          <View style={styles.rowGap}>
            <TextInput
              value={patientMrn}
              onChangeText={setPatientMrn}
              placeholder="Patient MRN *"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
            <TextInput
              value={wardUnit}
              onChangeText={setWardUnit}
              placeholder="Ward"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
            />
          </View>
          <TextInput
            value={patientName}
            onChangeText={setPatientName}
            placeholder="Patient Full Name *"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 6}}>
            {LAB_PRESETS.map((preset) => (
              <Pressable
                key={preset}
                onPress={() => setTestName(preset)}
                style={[
                  styles.smallChip,
                  {
                    backgroundColor: testName === preset ? colors.primaryBtnBg : colors.surface,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.smallChipText,
                    {color: testName === preset ? colors.primaryBtnText : colors.textPrimary},
                  ]}
                >
                  {preset}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <TextInput
            value={testName}
            onChangeText={setTestName}
            placeholder="Lab Panel / Assay Name *"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
          />
          <View style={styles.rowGap}>
            {(['ROUTINE', 'URGENT', 'STAT'] as const).map((p) => (
              <Pressable
                key={p}
                onPress={() => setPriority(p)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: priority === p ? (p === 'STAT' ? colors.dangerText : colors.primaryBtnBg) : colors.surface,
                    borderColor: p === 'STAT' ? colors.dangerBorder : colors.borderStrong,
                  },
                ]}
              >
                <Text style={[styles.filterChipText, {color: priority === p ? '#FFFFFF' : colors.textPrimary}]}>
                  {p}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            disabled={busyId === 'new-order'}
            style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
            onPress={() => void handleCreateOrder()}
          >
            <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
              {busyId === 'new-order' ? 'Submitting...' : 'Submit Order to Lab Analyzer Queue'}
            </Text>
          </Pressable>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textPrimary} />
        </View>
      ) : filteredOrders.length === 0 ? (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.meta, {color: colors.textSecondary}]}>
            No lab orders in this LIS stage right now.
          </Text>
        </View>
      ) : (
        filteredOrders.map((order) => {
          const isExpanded = expandedOrderId === order.id;
          const isStat = order.priority === 'STAT';
          const isCritical = Boolean(order.isCritical);

          return (
            <View
              key={order.id}
              style={[
                styles.card,
                {
                  backgroundColor: colors.card,
                  borderColor: isCritical ? colors.dangerBorder : colors.border,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
                  {order.orderNumber || `LAB-${order.id}`} · {order.wardUnit}
                </Text>
                <View style={styles.rowGap}>
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor: isStat ? colors.dangerBg : colors.surface,
                        borderColor: isStat ? colors.dangerBorder : colors.borderStrong,
                      },
                    ]}
                  >
                    <Text style={[styles.badgeText, {color: isStat ? colors.dangerText : colors.textPrimary}]}>
                      {order.priority}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor: isCritical
                          ? colors.dangerBg
                          : order.status === 'RESULTED' || order.status === 'CRITICAL_ACK'
                            ? colors.successBg
                            : colors.warningBg,
                        borderColor: isCritical
                          ? colors.dangerBorder
                          : order.status === 'RESULTED' || order.status === 'CRITICAL_ACK'
                            ? colors.successBorder
                            : colors.warningBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        {
                          color: isCritical
                            ? colors.dangerText
                            : order.status === 'RESULTED' || order.status === 'CRITICAL_ACK'
                              ? colors.successText
                              : colors.warningText,
                        },
                      ]}
                    >
                      {order.status}
                    </Text>
                  </View>
                </View>
              </View>

              <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>{order.testName}</Text>
              <Text style={[styles.meta, {color: colors.textSecondary}]}>
                Patient: {order.patientName} ({order.patientMrn})
                {order.specimenId ? ` · Barcode: ${order.specimenId}` : ''}
              </Text>

              {order.resultSummary ? (
                <View
                  style={[
                    styles.resultBox,
                    {
                      backgroundColor: isCritical ? colors.dangerBg : colors.surface,
                      borderColor: isCritical ? colors.dangerBorder : colors.border,
                    },
                  ]}
                >
                  {isCritical && (
                    <View style={styles.rowGap}>
                      <AlertOctagon color={colors.dangerText} size={14} />
                      <Text style={[styles.eyebrow, {color: colors.dangerText}]}>CRITICAL VALUE ALERT</Text>
                    </View>
                  )}
                  <Text style={[styles.resultText, {color: isCritical ? colors.dangerText : colors.textPrimary}]}>
                    {order.resultSummary}
                  </Text>
                  {order.criticalCallbackLog ? (
                    <Text style={[styles.meta, {color: colors.textSecondary}]}>
                      Read-back log: {order.criticalCallbackLog}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              {/* 1-Tap LIS Workflow Action Strip */}
              <View style={styles.rowGap}>
                {order.status === 'ORDERED' && (
                  <Pressable
                    disabled={busyId === `collect-${order.id}`}
                    style={[styles.primaryBtn, {flex: 1, height: 38, backgroundColor: colors.primaryBtnBg}]}
                    onPress={() => void handleCollectSpecimen(order)}
                  >
                    <Barcode color={colors.primaryBtnText} size={14} />
                    <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>Collect &amp; Barcode</Text>
                  </Pressable>
                )}

                {order.status === 'COLLECTED' && (
                  <Pressable
                    disabled={busyId === `run-${order.id}`}
                    style={[styles.primaryBtn, {flex: 1, height: 38, backgroundColor: colors.primaryBtnBg}]}
                    onPress={() => void handleStartAnalyzer(order)}
                  >
                    <FlaskConical color={colors.primaryBtnText} size={14} />
                    <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>Load on Analyzer</Text>
                  </Pressable>
                )}

                {(order.status === 'IN_LAB' || order.status === 'COLLECTED') && (
                  <Pressable
                    style={[styles.outlineBtn, {flex: 1, borderColor: colors.borderStrong}]}
                    onPress={() => setExpandedOrderId(isExpanded ? null : order.id)}
                  >
                    <Send color={colors.textPrimary} size={14} />
                    <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>
                      {isExpanded ? 'Hide Entry' : 'Enter Result'}
                    </Text>
                  </Pressable>
                )}

                {order.status === 'RESULTED' && order.isCritical && (
                  <Pressable
                    disabled={busyId === `ack-${order.id}`}
                    style={[styles.primaryBtn, {flex: 1, height: 38, backgroundColor: colors.dangerText}]}
                    onPress={() => void handleAcknowledgeCritical(order)}
                  >
                    <CheckCircle2 color="#FFFFFF" size={14} />
                    <Text style={[styles.primaryBtnText, {color: '#FFFFFF'}]}>Confirm Critical Read-Back</Text>
                  </Pressable>
                )}

                {(order.status === 'RESULTED' || order.status === 'CRITICAL_ACK') && (
                  <Pressable
                    style={[styles.outlineBtn, {flex: 1, borderColor: colors.borderStrong}]}
                    onPress={() =>
                      router.push({
                        pathname: '/messaging',
                        params: {
                          patientName: order.patientName,
                          presetMessage: `Hello ${order.patientName}, your ${order.testName} laboratory report is ready at OPES CDMS Hospital. Summary: ${order.resultSummary || 'Reviewed by clinician'}. Please follow up with your care team.`,
                        },
                      })
                    }
                  >
                    <MessageSquare color={colors.textPrimary} size={14} />
                    <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>SMS / WhatsApp Result</Text>
                  </Pressable>
                )}
              </View>

              {/* Inline Analyzer Result Entry Panel */}
              {isExpanded && (
                <View style={[styles.entryPanel, {backgroundColor: colors.surface, borderColor: colors.border}]}>
                  <Text style={[styles.eyebrow, {color: colors.textMuted}]}>ANALYZER RESULT RELEASE</Text>
                  <TextInput
                    value={resultDrafts[order.id] ?? order.resultSummary ?? ''}
                    onChangeText={(v: string) => setResultDrafts((prev) => ({...prev, [order.id]: v}))}
                    placeholder="e.g. Hb 11.8 g/dL, WBC 7.4, Plt 240 · Normal"
                    placeholderTextColor={colors.textMuted}
                    multiline
                    style={[
                      styles.input,
                      {
                        height: 68,
                        paddingTop: 8,
                        textAlignVertical: 'top',
                        borderColor: colors.borderStrong,
                        color: colors.textPrimary,
                        backgroundColor: colors.white,
                      },
                    ]}
                  />
                  <View style={styles.rowBetween}>
                    <Text style={[styles.meta, {color: colors.dangerText, fontWeight: '700'}]}>
                      Flag as Critical Panic Value (triggers ward push alert)
                    </Text>
                    <Switch
                      value={Boolean(criticalFlags[order.id] ?? order.isCritical)}
                      onValueChange={(v: boolean) => setCriticalFlags((prev) => ({...prev, [order.id]: v}))}
                    />
                  </View>
                  {Boolean(criticalFlags[order.id] ?? order.isCritical) && (
                    <TextInput
                      value={callbackDrafts[order.id] ?? ''}
                      onChangeText={(v: string) => setCallbackDrafts((prev) => ({...prev, [order.id]: v}))}
                      placeholder="Critical callback read-back note (clinician notified)"
                      placeholderTextColor={colors.textMuted}
                      style={[styles.input, {borderColor: colors.dangerBorder, color: colors.textPrimary, backgroundColor: colors.white}]}
                    />
                  )}
                  <Pressable
                    disabled={busyId === `release-${order.id}`}
                    style={[
                      styles.primaryBtn,
                      {
                        backgroundColor: Boolean(criticalFlags[order.id] ?? order.isCritical)
                          ? colors.dangerText
                          : colors.primaryBtnBg,
                      },
                    ]}
                    onPress={() => void handleReleaseResult(order)}
                  >
                    <CheckCircle2 color="#FFFFFF" size={15} />
                    <Text style={[styles.primaryBtnText, {color: '#FFFFFF'}]}>
                      {busyId === `release-${order.id}` ? 'Releasing...' : 'Verify & Release to Ward Chart'}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 12, paddingBottom: 36},
  center: {padding: 36, alignItems: 'center'},
  rowGap: {flexDirection: 'row', gap: 6, alignItems: 'center'},
  rowBetween: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  filterChip: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterChipText: {fontSize: 10, fontWeight: '700'},
  smallChip: {borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6},
  smallChipText: {fontSize: 11, fontWeight: '700'},
  notice: {borderWidth: 1.5, borderRadius: 10, padding: 10},
  noticeText: {fontSize: 12, fontWeight: '700'},
  card: {borderRadius: 12, borderWidth: 1, padding: 14, gap: 8},
  eyebrow: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700'},
  cardTitle: {fontSize: 15, fontWeight: '700'},
  meta: {fontSize: 12, lineHeight: 17},
  resultBox: {borderRadius: 8, borderWidth: 1, padding: 10, gap: 4},
  resultText: {fontSize: 13, fontWeight: '700'},
  entryPanel: {borderRadius: 10, borderWidth: 1, padding: 10, gap: 8, marginTop: 4},
  badge: {borderWidth: 1, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2},
  badgeText: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700'},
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
    gap: 5,
  },
  outlineBtnText: {fontSize: 12, fontWeight: '700'},
});
