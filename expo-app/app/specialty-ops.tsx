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
  ArrowLeft,
  Droplets,
  Scan,
  Scissors,
  Truck,
} from 'lucide-react-native';
import {
  fetchAmbulanceReferrals,
  fetchBloodBankUnits,
  fetchRadiologyOrders,
  fetchSurgicalCases,
  type MobileAmbulanceReferral,
  type MobileBloodUnit,
  type MobileRadiologyOrder,
  type MobileSurgicalCase,
} from '../src/lib/api';
import {useMobileTheme} from '../src/theme';

type SpecialtyTab = 'radiology' | 'or' | 'blood' | 'referrals';

export default function SpecialtyOpsScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();

  const [tab, setTab] = useState<SpecialtyTab>('radiology');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [radiology, setRadiology] = useState<MobileRadiologyOrder[]>([]);
  const [orCases, setOrCases] = useState<MobileSurgicalCase[]>([]);
  const [bloodUnits, setBloodUnits] = useState<MobileBloodUnit[]>([]);
  const [referrals, setReferrals] = useState<MobileAmbulanceReferral[]>([]);

  const loadData = useCallback(async (target: SpecialtyTab) => {
    setError(null);
    try {
      if (target === 'radiology') {
        const res = await fetchRadiologyOrders();
        setRadiology(res.orders ?? []);
      } else if (target === 'or') {
        const res = await fetchSurgicalCases();
        setOrCases(res.cases ?? []);
      } else if (target === 'blood') {
        const res = await fetchBloodBankUnits();
        setBloodUnits(res.units ?? []);
      } else {
        const res = await fetchAmbulanceReferrals();
        setReferrals(res.referrals ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sync specialty records.');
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

  const tabs: Array<{key: SpecialtyTab; label: string; icon: (c: string) => React.ReactNode}> = [
    {key: 'radiology', label: 'Radiology', icon: (c) => <Scan color={c} size={15} />},
    {key: 'or', label: 'OR & WHO', icon: (c) => <Scissors color={c} size={15} />},
    {key: 'blood', label: 'Blood Bank', icon: (c) => <Droplets color={c} size={15} />},
    {key: 'referrals', label: 'Referrals', icon: (c) => <Truck color={c} size={15} />},
  ];

  return (
    <View style={[styles.container, {backgroundColor: colors.surface}]}>
      <View style={[styles.header, {backgroundColor: colors.card, borderBottomColor: colors.border}]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft color={colors.textPrimary} size={20} />
        </Pressable>
        <View style={{flex: 1}}>
          <Text style={[styles.title, {color: colors.textPrimary}]}>Specialty Operations</Text>
          <Text style={[styles.subtitle, {color: colors.textMuted}]}>
            Radiology, Operating Theatre, Blood Bank &amp; Referrals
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

        {!loading && tab === 'radiology' && (
          radiology.length === 0 ? (
            <Text style={[styles.empty, {color: colors.textMuted}]}>No radiology orders found.</Text>
          ) : (
            radiology.map((r) => (
              <View key={r.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.code, {color: colors.teal}]}>{r.accessionNumber}</Text>
                  <Text style={[styles.badge, {color: r.criticalFlag ? '#DC2626' : colors.textPrimary}]}>
                    {r.criticalFlag ? 'CRITICAL' : r.status}
                  </Text>
                </View>
                <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>
                  {r.modality} · {r.bodyPart}
                </Text>
                <Text style={[styles.meta, {color: colors.textSecondary}]}>
                  {r.patientName} ({r.patientMrn}) · Priority: {r.priority}
                </Text>
                {r.impression ? (
                  <Text style={[styles.detail, {color: colors.textMuted}]}>{r.impression}</Text>
                ) : null}
              </View>
            ))
          )
        )}

        {!loading && tab === 'or' && (
          orCases.length === 0 ? (
            <Text style={[styles.empty, {color: colors.textMuted}]}>No surgical cases scheduled.</Text>
          ) : (
            orCases.map((c) => {
              const whoCount = [c.whoSignInDone, c.whoTimeOutDone, c.whoSignOutDone].filter(Boolean).length;
              return (
                <View key={c.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.code, {color: colors.teal}]}>{c.caseNumber}</Text>
                    <Text style={[styles.badge, {color: colors.textPrimary}]}>{c.status}</Text>
                  </View>
                  <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>{c.procedureName}</Text>
                  <Text style={[styles.meta, {color: colors.textSecondary}]}>
                    {c.patientName} · {c.theatreRoom} · {c.surgeonName}
                  </Text>
                  <Text style={[styles.detail, {color: whoCount === 3 ? '#047857' : '#B45309'}]}>
                    WHO Surgical Safety Checklist: {whoCount}/3 steps completed
                  </Text>
                </View>
              );
            })
          )
        )}

        {!loading && tab === 'blood' && (
          bloodUnits.length === 0 ? (
            <Text style={[styles.empty, {color: colors.textMuted}]}>No blood bank units logged.</Text>
          ) : (
            bloodUnits.map((u) => (
              <View key={u.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.code, {color: '#B91C1C'}]}>{u.bloodGroup} · {u.unitCode}</Text>
                  <Text style={[styles.badge, {color: u.reactionFlag ? '#DC2626' : colors.textPrimary}]}>
                    {u.reactionFlag ? 'REACTION' : u.status}
                  </Text>
                </View>
                <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>
                  {u.component} ({u.volumeMl} mL)
                </Text>
                <Text style={[styles.meta, {color: colors.textSecondary}]}>
                  Expires: {u.expiryDate}
                  {u.reservedForName ? ` · Reserved for ${u.reservedForName}` : ''}
                </Text>
              </View>
            ))
          )
        )}

        {!loading && tab === 'referrals' && (
          referrals.length === 0 ? (
            <Text style={[styles.empty, {color: colors.textMuted}]}>No ambulance referrals logged.</Text>
          ) : (
            referrals.map((ref) => (
              <View key={ref.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.code, {color: colors.teal}]}>{ref.transferCode}</Text>
                  <Text style={[styles.badge, {color: colors.textPrimary}]}>{ref.status}</Text>
                </View>
                <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>{ref.patientName}</Text>
                <Text style={[styles.meta, {color: colors.textSecondary}]}>
                  {ref.originatingUnit} → {ref.destinationFacility}
                </Text>
                <Text style={[styles.detail, {color: colors.textMuted}]}>
                  {ref.direction} · {ref.urgency}
                  {ref.ambulanceUnit ? ` · Unit ${ref.ambulanceUnit}` : ''}
                </Text>
              </View>
            ))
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
  card: {borderWidth: 1, borderRadius: 10, padding: 14, gap: 4},
  rowBetween: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  code: {fontSize: 12, fontWeight: '700'},
  badge: {fontSize: 11, fontWeight: '700'},
  cardTitle: {fontSize: 15, fontWeight: '700'},
  meta: {fontSize: 12},
  detail: {fontSize: 12, marginTop: 2},
  empty: {textAlign: 'center', marginTop: 32, fontSize: 13},
  alertCard: {borderWidth: 1, borderRadius: 8, padding: 12},
});
