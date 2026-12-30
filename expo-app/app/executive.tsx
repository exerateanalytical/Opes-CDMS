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
import Svg, {Rect} from 'react-native-svg';
import {
  AlertTriangle,
  BarChart3,
  BedDouble,
  ChevronRight,
  FileCheck2,
  Pill,
  Receipt,
} from 'lucide-react-native';
import {
  fetchCpoeOrders,
  fetchEmarOrders,
  fetchHospitalAnalytics,
  fetchPharmacyInventory,
  fetchRcmSummary,
  fetchWardBeds,
  type HospitalAnalyticsSummary,
  type RcmSummary,
} from '../src/lib/api';
import {useMobileTheme} from '../src/theme';

export default function ExecutiveDashboardScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [analytics, setAnalytics] = useState<HospitalAnalyticsSummary | null>(null);
  const [rcm, setRcm] = useState<RcmSummary | null>(null);
  const [occupiedBeds, setOccupiedBeds] = useState(0);
  const [totalBeds, setTotalBeds] = useState(0);
  const [dueMeds, setDueMeds] = useState(0);
  const [criticalLabs, setCriticalLabs] = useState(0);
  const [lowStockMeds, setLowStockMeds] = useState(0);

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [anRes, rcmRes, bedsRes, emarRes, cpoeRes, phmRes] = await Promise.all([
        fetchHospitalAnalytics(14).catch(() => null),
        fetchRcmSummary().catch(() => ({summary: null})),
        fetchWardBeds().catch(() => ({beds: []})),
        fetchEmarOrders().catch(() => ({orders: []})),
        fetchCpoeOrders().catch(() => ({orders: []})),
        fetchPharmacyInventory().catch(() => ({items: [], lowStockCount: 0, expiringSoonCount: 0})),
      ]);
      setAnalytics(anRes);
      setRcm(rcmRes.summary);
      setTotalBeds(bedsRes.beds.length);
      setOccupiedBeds(bedsRes.beds.filter((b) => b.status === 'OCCUPIED').length);
      setDueMeds(emarRes.orders.filter((o) => o.status === 'DUE' || o.status === 'DISPENSED').length);
      setCriticalLabs(cpoeRes.orders.filter((o) => o.isCritical && o.status !== 'CRITICAL_ACK').length);
      setLowStockMeds(phmRes.lowStockCount);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const occupancyPct = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;
  const collectionPct =
    rcm && rcm.totalBilled > 0 ? Math.round((rcm.totalCollected / rcm.totalBilled) * 100) : 0;
  const totalDocs = analytics?.totalDocuments ?? 0;
  const finalizedDocs = analytics?.finalizedDocuments ?? 0;
  const finalizePct = totalDocs > 0 ? Math.round((finalizedDocs / totalDocs) * 100) : 0;
  const trendBars = (analytics?.dailyTrend || []).slice(-10);
  const maxBar = Math.max(1, ...trendBars.map((d) => d.count));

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
      {/* Top 4 Executive KPI Cards */}
      <View style={styles.grid}>
        <View style={[styles.kpiTile, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <BedDouble color={colors.teal} size={18} />
          <Text style={[styles.kpiVal, {color: colors.textPrimary}]}>{occupancyPct}%</Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>
            Bed Occupancy ({occupiedBeds}/{totalBeds})
          </Text>
        </View>
        <View style={[styles.kpiTile, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Receipt color={colors.teal} size={18} />
          <Text style={[styles.kpiVal, {color: colors.textPrimary}]}>{collectionPct}%</Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>RCM Collection Rate</Text>
        </View>
        <View style={[styles.kpiTile, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <FileCheck2 color={colors.textPrimary} size={18} />
          <Text style={[styles.kpiVal, {color: colors.textPrimary}]}>{finalizePct}%</Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>
            Records Signed ({finalizedDocs}/{totalDocs})
          </Text>
        </View>
        <View style={[styles.kpiTile, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Pill color={lowStockMeds > 0 ? colors.dangerText : colors.textPrimary} size={18} />
          <Text style={[styles.kpiVal, {color: lowStockMeds > 0 ? colors.dangerText : colors.textPrimary}]}>
            {lowStockMeds}
          </Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>Low Pharmacy SKUs</Text>
        </View>
      </View>

      {/* Financial Snapshot */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <Text style={[styles.eyebrow, {color: colors.textMuted}]}>REVENUE CYCLE SNAPSHOT</Text>
        <View style={styles.rowBetween}>
          <Text style={[styles.meta, {color: colors.textSecondary}]}>Total Billed</Text>
          <Text style={[styles.monoVal, {color: colors.textPrimary}]}>
            {Math.round(rcm?.totalBilled ?? 0).toLocaleString()} {rcm?.currency || 'XAF'}
          </Text>
        </View>
        <View style={styles.rowBetween}>
          <Text style={[styles.meta, {color: colors.textSecondary}]}>Collected</Text>
          <Text style={[styles.monoVal, {color: colors.successText}]}>
            {Math.round(rcm?.totalCollected ?? 0).toLocaleString()} {rcm?.currency || 'XAF'}
          </Text>
        </View>
        <View style={styles.rowBetween}>
          <Text style={[styles.meta, {color: colors.textSecondary}]}>Outstanding Balance</Text>
          <Text style={[styles.monoVal, {color: colors.warningText}]}>
            {Math.round(rcm?.totalOutstanding ?? 0).toLocaleString()} {rcm?.currency || 'XAF'}
          </Text>
        </View>
      </View>

      {/* Clinical Documentation Volume Trend (SVG Bar Chart) */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <View style={styles.rowIcon}>
          <BarChart3 color={colors.teal} size={16} />
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
            CLINICAL CHARTING THROUGHPUT (LAST 10 DAYS)
          </Text>
        </View>
        {trendBars.length === 0 ? (
          <Text style={[styles.meta, {color: colors.textMuted}]}>No daily charting data yet.</Text>
        ) : (
          <Svg width="100%" height={90} viewBox="0 0 300 90">
            {trendBars.map((bar, idx) => {
              const barW = 22;
              const gap = 8;
              const x = idx * (barW + gap) + 4;
              const h = Math.max(6, Math.round((bar.count / maxBar) * 76));
              const y = 84 - h;
              return (
                <Rect
                  key={bar.date || idx}
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={4}
                  fill={colors.teal}
                />
              );
            })}
          </Svg>
        )}
      </View>

      {/* Live Operational Risk Watchlist (1-Tap Drill-Down) */}
      <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
        <View style={styles.rowIcon}>
          <AlertTriangle color={colors.warningText} size={16} />
          <Text style={[styles.eyebrow, {color: colors.textMuted}]}>OPERATIONAL WATCHLIST</Text>
        </View>
        <Pressable
          style={[styles.watchRow, {borderTopColor: colors.border}]}
          onPress={() => router.push('/lab-lis')}
        >
          <Text style={[styles.watchLabel, {color: colors.textPrimary}]}>Unacknowledged Critical Labs</Text>
          <View style={styles.rowIcon}>
            <Text style={[styles.monoVal, {color: criticalLabs > 0 ? colors.dangerText : colors.textPrimary}]}>
              {criticalLabs}
            </Text>
            <ChevronRight color={colors.textMuted} size={15} />
          </View>
        </Pressable>
        <Pressable
          style={[styles.watchRow, {borderTopColor: colors.border}]}
          onPress={() => router.push('/pharmacy')}
        >
          <Text style={[styles.watchLabel, {color: colors.textPrimary}]}>Medications Due on Wards</Text>
          <View style={styles.rowIcon}>
            <Text style={[styles.monoVal, {color: colors.textPrimary}]}>{dueMeds}</Text>
            <ChevronRight color={colors.textMuted} size={15} />
          </View>
        </Pressable>
        <Pressable
          style={[styles.watchRow, {borderTopColor: colors.border}]}
          onPress={() => router.push('/inbox')}
        >
          <Text style={[styles.watchLabel, {color: colors.textPrimary}]}>Charts Pending Physician Co-Sign</Text>
          <View style={styles.rowIcon}>
            <Text style={[styles.monoVal, {color: colors.textPrimary}]}>
              {analytics?.pendingReviewCount ?? 0}
            </Text>
            <ChevronRight color={colors.textMuted} size={15} />
          </View>
        </Pressable>
        <Pressable
          style={[styles.watchRow, {borderTopColor: colors.border}]}
          onPress={() => router.push('/compliance-hub')}
        >
          <Text style={[styles.watchLabel, {color: colors.teal}]}>Open Compliance &amp; Portability Hub</Text>
          <ChevronRight color={colors.teal} size={15} />
        </Pressable>
        <Pressable
          style={[styles.watchRow, {borderTopColor: colors.border}]}
          onPress={() => router.push('/pilot-setup')}
        >
          <Text style={[styles.watchLabel, {color: colors.teal}]}>Open Hospital Pilot Go-Live Checklist</Text>
          <ChevronRight color={colors.teal} size={15} />
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 12, paddingBottom: 36},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  kpiTile: {width: '48.4%', borderRadius: 12, borderWidth: 1, padding: 14, gap: 5},
  kpiVal: {fontSize: 22, fontWeight: '800', fontFamily: 'monospace'},
  kpiLabel: {fontSize: 11, fontWeight: '600'},
  card: {borderRadius: 12, borderWidth: 1, padding: 14, gap: 10},
  eyebrow: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700', letterSpacing: 0.7},
  rowBetween: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  rowIcon: {flexDirection: 'row', alignItems: 'center', gap: 6},
  meta: {fontSize: 13},
  monoVal: {fontSize: 13, fontFamily: 'monospace', fontWeight: '800'},
  watchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
  },
  watchLabel: {fontSize: 13, fontWeight: '700'},
});
