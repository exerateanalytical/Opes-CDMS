import React, {useCallback, useEffect, useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {API_BASE_URL} from '../lib/api';

interface MobileComplianceKpis {
  kpis: {
    unsignedConsents: number;
    slaBreaches: number;
    pendingCosigns: number;
    referralAckRatePct: number;
    tsaTokensIssued: number;
    outboxDelivered: number;
  };
  impact: {
    paperPagesSaved: number;
    adminHoursSaved: number;
  };
}

export function ComplianceHubPanel({token}: {token: string}) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<MobileComplianceKpis | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/leadership/intelligence`, {
        headers: {Authorization: `Bearer ${token}`},
      });
      if (!res.ok) {
        setError('Unable to load compliance metrics.');
        return;
      }
      setData((await res.json()) as MobileComplianceKpis);
    } catch {
      setError('Network error loading compliance metrics.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#0f766e" />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.kicker}>PURE CDMS GOVERNANCE</Text>
          <Text style={styles.title}>Compliance & Portability</Text>
        </View>
        <Pressable onPress={() => void load()} style={styles.refreshBtn}>
          <Text style={styles.refreshText}>Refresh</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      {data ? (
        <View style={styles.grid}>
          <MetricCard label="Unsigned Consents" value={String(data.kpis.unsignedConsents)} />
          <MetricCard label="SLA Breaches" value={String(data.kpis.slaBreaches)} />
          <MetricCard label="Pending Co-Signs" value={String(data.kpis.pendingCosigns)} />
          <MetricCard label="Referral Ack Rate" value={`${data.kpis.referralAckRatePct}%`} />
          <MetricCard label="TSA Seals Issued" value={String(data.kpis.tsaTokensIssued)} />
          <MetricCard label="Outbox Alerts" value={String(data.kpis.outboxDelivered)} />
          <MetricCard label="Paper Saved" value={`${data.impact.paperPagesSaved} pg`} />
          <MetricCard label="Hours Reclaimed" value={`${data.impact.adminHoursSaved} hr`} />
        </View>
      ) : null}
    </ScrollView>
  );
}

function MetricCard({label, value}: {label: string; value: string}) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>{label}</Text>
      <Text style={styles.cardValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {padding: 16, gap: 12},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32},
  headerRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  kicker: {fontSize: 10, fontWeight: '700', color: '#0f766e', letterSpacing: 0.6},
  title: {fontSize: 18, fontWeight: '700', color: '#0f172a'},
  refreshBtn: {paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: '#f1f5f9'},
  refreshText: {fontSize: 12, fontWeight: '600', color: '#334155'},
  errorText: {fontSize: 12, color: '#be123c'},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  card: {width: '47%', backgroundColor: '#ffffff', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#e2e8f0'},
  cardLabel: {fontSize: 11, color: '#64748b'},
  cardValue: {fontSize: 20, fontWeight: '700', color: '#0f172a', marginTop: 4},
});
