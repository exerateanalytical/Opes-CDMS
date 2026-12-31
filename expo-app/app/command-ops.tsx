import {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useRouter} from 'expo-router';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  SprayCan,
} from 'lucide-react-native';
import {
  fetchHousekeepingTasks,
  fetchSafetyIncidents,
  fetchWallboardSummary,
  verifyHousekeepingClean,
  type MobileHousekeepingTask,
  type MobileSafetyIncident,
  type MobileWallboardSummary,
} from '../src/lib/api';
import {useMobileTheme} from '../src/theme';

type CommandTab = 'wallboard' | 'incidents' | 'housekeeping';

export default function CommandOpsScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();

  const [tab, setTab] = useState<CommandTab>('wallboard');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [summary, setSummary] = useState<MobileWallboardSummary | null>(null);
  const [incidents, setIncidents] = useState<MobileSafetyIncident[]>([]);
  const [tasks, setTasks] = useState<MobileHousekeepingTask[]>([]);

  const loadData = useCallback(async (target: CommandTab) => {
    setError(null);
    try {
      if (target === 'wallboard') {
        const res = await fetchWallboardSummary();
        setSummary(res);
      } else if (target === 'incidents') {
        const res = await fetchSafetyIncidents();
        setIncidents(res.incidents ?? []);
      } else {
        const res = await fetchHousekeepingTasks();
        setTasks(res.tasks ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sync command operations.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadData(tab);
  }, [tab, loadData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void loadData(tab);
  }, [tab, loadData]);

  const handleVerifyClean = async (id: number) => {
    setVerifyingId(id);
    setError(null);
    try {
      await verifyHousekeepingClean(id);
      await loadData('housekeeping');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify cleaning task.');
    } finally {
      setVerifyingId(null);
    }
  };

  const tabs: Array<{key: CommandTab; label: string; icon: (c: string) => React.ReactNode}> = [
    {key: 'wallboard', label: 'Wallboard', icon: (c) => <Activity color={c} size={15} />},
    {key: 'incidents', label: 'Incidents', icon: (c) => <AlertTriangle color={c} size={15} />},
    {key: 'housekeeping', label: 'Housekeeping', icon: (c) => <SprayCan color={c} size={15} />},
  ];

  const kpiCards = summary
    ? [
        {label: 'OR Active / Total', value: `${summary.orActive} / ${summary.orTotal}`, sub: `WHO: ${summary.whoCompliancePct}%`},
        {label: 'Blood Available', value: String(summary.bloodAvailable), sub: `${summary.bloodReactions} reaction flag(s)`},
        {label: 'Radiology Pending', value: String(summary.radPending), sub: `${summary.radCritical} critical`},
        {label: 'ICU Bundles', value: String(summary.icuTracked), sub: 'Active tracking'},
        {label: 'Ambulances En-Route', value: String(summary.ambulancesEnRoute), sub: 'Live dispatch'},
        {label: 'IPC Hand Hygiene', value: `${summary.ipcCompliancePct}%`, sub: `${summary.haiActiveCases} HAI case(s)`},
        {label: 'Pending Bookings', value: String(summary.pendingBookings), sub: 'Self-service queue'},
        {label: 'Ledger Net Surplus', value: `${summary.netSurplusXaf.toLocaleString()} XAF`, sub: `${summary.backupsCount} backup(s)`},
      ]
    : [];

  return (
    <View style={[styles.container, {backgroundColor: colors.surface}]}>
      <View style={[styles.header, {backgroundColor: colors.card, borderBottomColor: colors.border}]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft color={colors.textPrimary} size={20} />
        </Pressable>
        <View style={{flex: 1}}>
          <Text style={[styles.title, {color: colors.textPrimary}]}>Command &amp; Facility Ops</Text>
          <Text style={[styles.subtitle, {color: colors.textMuted}]}>
            Wallboard KPIs, Safety Incidents &amp; Housekeeping
          </Text>
        </View>
      </View>

      <View style={[styles.tabBar, {backgroundColor: colors.card, borderBottomColor: colors.border}]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
          {tabs.map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setTab(item.key)}
                style={[
                  styles.tabChip,
                  {
                    backgroundColor: active ? colors.primaryBtnBg : colors.surface,
                    borderColor: active ? colors.primaryBtnBg : colors.border,
                  },
                ]}
              >
                {item.icon(active ? colors.primaryBtnText : colors.textSecondary)}
                <Text
                  style={[
                    styles.tabLabel,
                    {color: active ? colors.primaryBtnText : colors.textSecondary},
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {loading && <ActivityIndicator color={colors.teal} style={{marginTop: 24}} />}
        {error && (
          <View style={[styles.alertCard, {borderColor: '#DC2626', backgroundColor: '#FEF2F2'}]}>
            <Text style={{color: '#991B1B', fontSize: 13, fontWeight: '600'}}>{error}</Text>
          </View>
        )}

        {!loading && tab === 'wallboard' && (
          kpiCards.length === 0 ? (
            <Text style={[styles.empty, {color: colors.textMuted}]}>No wallboard metrics available.</Text>
          ) : (
            <View style={styles.kpiGrid}>
              {kpiCards.map((card) => (
                <View
                  key={card.label}
                  style={[styles.kpiTile, {backgroundColor: colors.card, borderColor: colors.border}]}
                >
                  <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>{card.label}</Text>
                  <Text style={[styles.kpiValue, {color: colors.textPrimary}]}>{card.value}</Text>
                  <Text style={[styles.kpiSub, {color: colors.textSecondary}]}>{card.sub}</Text>
                </View>
              ))}
            </View>
          )
        )}

        {!loading && tab === 'incidents' && (
          incidents.length === 0 ? (
            <Text style={[styles.empty, {color: colors.textMuted}]}>No safety incidents logged.</Text>
          ) : (
            incidents.map((inc) => {
              const highRisk = inc.severity === 'SENTINEL' || inc.severity === 'SEVERE';
              return (
                <View key={inc.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.code, {color: highRisk ? '#DC2626' : colors.teal}]}>
                      {inc.incidentCode} · {inc.severity}
                    </Text>
                    <Text style={[styles.badge, {color: inc.status === 'CLOSED' ? '#047857' : '#B45309'}]}>
                      {inc.status}
                    </Text>
                  </View>
                  <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>{inc.category}</Text>
                  <Text style={[styles.meta, {color: colors.textSecondary}]}>
                    {inc.wardUnit}
                    {inc.patientName ? ` · ${inc.patientName}` : ''}
                  </Text>
                  <Text style={[styles.detail, {color: colors.textPrimary}]}>{inc.description}</Text>
                  {inc.correctiveAction ? (
                    <Text style={[styles.detail, {color: '#047857'}]}>CAPA: {inc.correctiveAction}</Text>
                  ) : null}
                </View>
              );
            })
          )
        )}

        {!loading && tab === 'housekeeping' && (
          tasks.length === 0 ? (
            <Text style={[styles.empty, {color: colors.textMuted}]}>No housekeeping tasks queued.</Text>
          ) : (
            tasks.map((task) => {
              const verified = task.status === 'VERIFIED_CLEAN';
              return (
                <View key={task.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.code, {color: colors.teal}]}>
                      {task.wardUnit} · {task.bedLabel}
                    </Text>
                    <Text style={[styles.badge, {color: verified ? '#047857' : '#B45309'}]}>
                      {task.status}
                    </Text>
                  </View>
                  <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>
                    {task.taskType} ({task.chlorinePpm} ppm)
                  </Text>
                  <Text style={[styles.meta, {color: colors.textSecondary}]}>
                    {task.checklistSummary}
                  </Text>
                  {task.assignedTo ? (
                    <Text style={[styles.detail, {color: colors.textMuted}]}>Assigned: {task.assignedTo}</Text>
                  ) : null}
                  {!verified && (
                    <Pressable
                      disabled={verifyingId === task.id}
                      onPress={() => void handleVerifyClean(task.id)}
                      style={[
                        styles.verifyBtn,
                        {backgroundColor: '#047857', opacity: verifyingId === task.id ? 0.6 : 1},
                      ]}
                    >
                      <CheckCircle2 color="#FFFFFF" size={15} />
                      <Text style={styles.verifyBtnText}>
                        {verifyingId === task.id ? 'Verifying…' : 'Verify Clean & Free Bed'}
                      </Text>
                    </Pressable>
                  )}
                </View>
              );
            })
          )
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 52,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  backBtn: {padding: 6},
  title: {fontSize: 18, fontWeight: '700'},
  subtitle: {fontSize: 12, marginTop: 2},
  tabBar: {borderBottomWidth: 1},
  tabRow: {paddingHorizontal: 14, paddingVertical: 10, gap: 8},
  tabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  tabLabel: {fontSize: 13, fontWeight: '600'},
  body: {padding: 14, gap: 10, paddingBottom: 32},
  kpiGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  kpiTile: {width: '48.2%', borderWidth: 1, borderRadius: 10, padding: 12, gap: 2},
  kpiLabel: {fontSize: 11, fontWeight: '600'},
  kpiValue: {fontSize: 18, fontWeight: '800', fontFamily: 'monospace'},
  kpiSub: {fontSize: 11},
  card: {borderWidth: 1, borderRadius: 10, padding: 14, gap: 4},
  rowBetween: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  code: {fontSize: 12, fontWeight: '700'},
  badge: {fontSize: 11, fontWeight: '700'},
  cardTitle: {fontSize: 15, fontWeight: '700'},
  meta: {fontSize: 12},
  detail: {fontSize: 12, marginTop: 2},
  verifyBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 8,
  },
  verifyBtnText: {color: '#FFFFFF', fontSize: 13, fontWeight: '700'},
  empty: {textAlign: 'center', marginTop: 32, fontSize: 13},
  alertCard: {borderWidth: 1, borderRadius: 8, padding: 12},
});
