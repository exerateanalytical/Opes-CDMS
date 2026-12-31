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
import {CheckCircle2, CreditCard, FileCheck2, MessageSquare, Plus, Receipt, Zap} from 'lucide-react-native';
import {
  createRcmInvoice,
  fetchRcmClaims,
  fetchRcmInvoices,
  fetchRcmSummary,
  recordRcmPayment,
  submitRcmClaim,
  updateRcmClaimStatus,
  type RcmClaimRecord,
  type RcmInvoiceRecord,
  type RcmSummary,
} from '../src/lib/api';
import {useMobileTheme} from '../src/theme';

const PAYER_TYPES: RcmInvoiceRecord['payerType'][] = [
  'CASH',
  'MTN_MOMO',
  'CNPS',
  'NHIS',
  'MUTUELLE',
  'PRIVATE_INSURANCE',
];

const QUICK_CHARGE_PRESETS = [
  {label: 'OPD Consult', desc: 'Outpatient Consultation', dept: 'OPD', price: '10000'},
  {label: 'CBC + Malaria', desc: 'CBC + Malaria RDT Panel', dept: 'LAB', price: '15000'},
  {label: 'Chest X-Ray', desc: 'Chest X-Ray Digital Imaging', dept: 'RAD', price: '20000'},
  {label: 'Ward Bed/Day', desc: 'Inpatient Ward Bed (1 Day)', dept: 'MED', price: '25000'},
  {label: 'Pharmacy Rx', desc: 'Pharmacy Prescription Dispensing', dept: 'PHARM', price: '12000'},
  {label: 'Maternity', desc: 'Normal Maternity Delivery Package', dept: 'OBG', price: '75000'},
];

function formatMoney(amount: number, currency = 'XAF'): string {
  const num = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${num.toLocaleString()} ${currency}`;
}

export default function BillingRcmScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();
  const [tab, setTab] = useState<'invoices' | 'claims'>('invoices');
  const [invoiceFilter, setInvoiceFilter] = useState<'ALL' | 'UNPAID' | 'PAID'>('UNPAID');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [summary, setSummary] = useState<RcmSummary | null>(null);
  const [invoices, setInvoices] = useState<RcmInvoiceRecord[]>([]);
  const [claims, setClaims] = useState<RcmClaimRecord[]>([]);

  // Create Invoice composer
  const [composerOpen, setComposerOpen] = useState(false);
  const [patientMrn, setPatientMrn] = useState('');
  const [patientName, setPatientName] = useState('');
  const [departmentCode, setDepartmentCode] = useState('OPD');
  const [payerType, setPayerType] = useState<RcmInvoiceRecord['payerType']>('CASH');
  const [payerName, setPayerName] = useState('');
  const [itemDesc, setItemDesc] = useState('Outpatient Consultation');
  const [itemPrice, setItemPrice] = useState('10000');

  // Inline payment amount per invoice
  const [payInputs, setPayInputs] = useState<Record<number, string>>({});

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [sumRes, invRes, claimRes] = await Promise.all([
        fetchRcmSummary().catch(() => ({summary: null})),
        fetchRcmInvoices().catch(() => ({invoices: []})),
        fetchRcmClaims().catch(() => ({claims: []})),
      ]);
      setSummary(sumRes.summary);
      setInvoices(invRes.invoices || []);
      setClaims(claimRes.claims || []);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to load hospital billing.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (invoiceFilter === 'UNPAID') return inv.balanceDue > 0;
      if (invoiceFilter === 'PAID') return inv.balanceDue <= 0;
      return true;
    });
  }, [invoices, invoiceFilter]);

  const handleCreateInvoice = async () => {
    const price = Number(itemPrice);
    if (!patientMrn.trim() || !patientName.trim() || !Number.isFinite(price) || price <= 0) {
      setNotice('Enter patient MRN, name, and a valid billing amount.');
      return;
    }
    setBusyId('create-invoice');
    setNotice(null);
    try {
      await createRcmInvoice({
        patientMrn: patientMrn.trim(),
        patientName: patientName.trim(),
        departmentCode: departmentCode.trim() || 'MED',
        payerType,
        payerName: payerName.trim() || undefined,
        currency: summary?.currency || 'XAF',
        lineItems: [{code: 'SVC-01', description: itemDesc.trim() || 'Clinical Service', qty: 1, unitPrice: price}],
      });
      setPatientMrn('');
      setPatientName('');
      setPayerName('');
      setComposerOpen(false);
      setInvoiceFilter('UNPAID');
      setNotice('Hospital invoice created.');
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to create invoice.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRecordPayment = async (inv: RcmInvoiceRecord, overrideAmount?: number) => {
    const amount = overrideAmount ?? Number(payInputs[inv.id] || inv.balanceDue);
    if (!Number.isFinite(amount) || amount <= 0) {
      setNotice('Enter a positive payment amount.');
      return;
    }
    setBusyId(`pay-${inv.id}`);
    setNotice(null);
    try {
      await recordRcmPayment(inv.id, amount);
      setNotice(`Recorded payment of ${formatMoney(amount, inv.currency)} on ${inv.invoiceNumber}.`);
      setPayInputs((prev) => ({...prev, [inv.id]: ''}));
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitClaim = async (inv: RcmInvoiceRecord) => {
    setBusyId(`claim-${inv.id}`);
    setNotice(null);
    try {
      await submitRcmClaim({invoiceId: inv.id});
      setNotice(`Insurance claim submitted for ${inv.invoiceNumber}.`);
      setTab('claims');
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to submit claim.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdjudicateClaim = async (
    claim: RcmClaimRecord,
    status: 'APPROVED' | 'SETTLED' | 'REJECTED',
  ) => {
    setBusyId(`adj-${claim.id}`);
    setNotice(null);
    try {
      await updateRcmClaimStatus(claim.id, {
        status,
        approvedAmount: status === 'REJECTED' ? 0 : claim.claimedAmount,
      });
      setNotice(`Claim ${claim.claimNumber} marked ${status}.`);
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to update claim status.');
    } finally {
      setBusyId(null);
    }
  };

  const cur = summary?.currency || 'XAF';

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadAll(true)} />}
    >
      {/* Revenue KPI Strip */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.kpiNum, {color: colors.textPrimary}]} numberOfLines={1}>
            {formatMoney(summary?.totalBilled ?? 0, cur)}
          </Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>Total Billed</Text>
        </View>
        <View style={[styles.kpiCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.kpiNum, {color: colors.successText}]} numberOfLines={1}>
            {formatMoney(summary?.totalCollected ?? 0, cur)}
          </Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>Collected</Text>
        </View>
      </View>

      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.kpiNum, {color: colors.warningText}]} numberOfLines={1}>
            {formatMoney(summary?.totalOutstanding ?? 0, cur)}
          </Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>Outstanding Balance</Text>
        </View>
        <View style={[styles.kpiCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.kpiNum, {color: colors.textPrimary}]}>
            {summary?.pendingClaims ?? claims.filter((c) => c.status !== 'SETTLED').length}
          </Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>Active Claims</Text>
        </View>
      </View>

      {/* Tab Switch */}
      <View style={styles.rowGap}>
        <Pressable
          style={[
            styles.tabBtn,
            {
              backgroundColor: tab === 'invoices' ? colors.primaryBtnBg : colors.card,
              borderColor: colors.borderStrong,
            },
          ]}
          onPress={() => setTab('invoices')}
        >
          <Receipt color={tab === 'invoices' ? colors.primaryBtnText : colors.textPrimary} size={15} />
          <Text style={[styles.tabBtnText, {color: tab === 'invoices' ? colors.primaryBtnText : colors.textPrimary}]}>
            Invoices ({invoices.length})
          </Text>
        </Pressable>
        <Pressable
          style={[
            styles.tabBtn,
            {
              backgroundColor: tab === 'claims' ? colors.primaryBtnBg : colors.card,
              borderColor: colors.borderStrong,
            },
          ]}
          onPress={() => setTab('claims')}
        >
          <FileCheck2 color={tab === 'claims' ? colors.primaryBtnText : colors.textPrimary} size={15} />
          <Text style={[styles.tabBtnText, {color: tab === 'claims' ? colors.primaryBtnText : colors.textPrimary}]}>
            Claims ({claims.length})
          </Text>
        </Pressable>
      </View>

      {notice && (
        <View style={[styles.notice, {backgroundColor: colors.card, borderColor: colors.primaryBtnBg}]}>
          <Text style={[styles.noticeText, {color: colors.textPrimary}]}>{notice}</Text>
        </View>
      )}

      {tab === 'invoices' && (
        <>
          <Pressable
            style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
            onPress={() => setComposerOpen((v) => !v)}
          >
            <Plus color={colors.primaryBtnText} size={16} />
            <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
              {composerOpen ? 'Close Fast Invoice' : '1-Tap Fast Patient Invoice'}
            </Text>
          </Pressable>

          {composerOpen && (
            <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
              <View style={styles.rowGap}>
                <Zap color={colors.teal} size={14} />
                <Text style={[styles.eyebrow, {color: colors.textMuted}]}>1-TAP BILLING PRESETS</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 6}}>
                {QUICK_CHARGE_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.label}
                    onPress={() => {
                      setItemDesc(preset.desc);
                      setItemPrice(preset.price);
                      setDepartmentCode(preset.dept);
                    }}
                    style={[
                      styles.smallChip,
                      {
                        backgroundColor: itemDesc === preset.desc ? colors.primaryBtnBg : colors.surface,
                        borderColor: colors.borderStrong,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.smallChipText,
                        {color: itemDesc === preset.desc ? colors.primaryBtnText : colors.textPrimary},
                      ]}
                    >
                      {preset.label} · {Number(preset.price).toLocaleString()}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <View style={styles.rowGap}>
                <TextInput
                  value={patientMrn}
                  onChangeText={setPatientMrn}
                  placeholder="MRN *"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                />
                <TextInput
                  value={departmentCode}
                  onChangeText={setDepartmentCode}
                  placeholder="Dept"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, {width: 84, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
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
                {PAYER_TYPES.map((p) => (
                  <Pressable
                    key={p}
                    onPress={() => setPayerType(p)}
                    style={[
                      styles.smallChip,
                      {
                        backgroundColor: payerType === p ? colors.primaryBtnBg : colors.surface,
                        borderColor: colors.borderStrong,
                      },
                    ]}
                  >
                    <Text style={[styles.smallChipText, {color: payerType === p ? colors.primaryBtnText : colors.textPrimary}]}>
                      {p.replace(/_/g, ' ')}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              {payerType !== 'CASH' && payerType !== 'MTN_MOMO' && (
                <TextInput
                  value={payerName}
                  onChangeText={setPayerName}
                  placeholder="Insurer / Mutuelle Name"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                />
              )}
              <View style={styles.rowGap}>
                <TextInput
                  value={itemDesc}
                  onChangeText={setItemDesc}
                  placeholder="Service Description"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, {flex: 1.4, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                />
                <TextInput
                  value={itemPrice}
                  onChangeText={setItemPrice}
                  placeholder={`Amount (${cur})`}
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  style={[styles.input, {flex: 0.9, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                />
              </View>
              <Pressable
                disabled={busyId === 'create-invoice'}
                style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
                onPress={() => void handleCreateInvoice()}
              >
                <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
                  {busyId === 'create-invoice' ? 'Creating...' : 'Save & Issue Invoice'}
                </Text>
              </Pressable>
            </View>
          )}

          {/* Unpaid / Paid / All Filter Bar */}
          <View style={styles.rowGap}>
            {(['UNPAID', 'PAID', 'ALL'] as const).map((f) => (
              <Pressable
                key={f}
                onPress={() => setInvoiceFilter(f)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: invoiceFilter === f ? colors.primaryBtnBg : colors.card,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.smallChipText,
                    {color: invoiceFilter === f ? colors.primaryBtnText : colors.textPrimary},
                  ]}
                >
                  {f === 'UNPAID' ? 'Unpaid Due' : f === 'PAID' ? 'Settled' : 'All'}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textPrimary} />
        </View>
      ) : tab === 'invoices' ? (
        filteredInvoices.length === 0 ? (
          <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <Text style={[styles.meta, {color: colors.textSecondary}]}>No invoices in this filter.</Text>
          </View>
        ) : (
          filteredInvoices.map((inv) => (
            <View key={inv.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
                  {inv.invoiceNumber} · {inv.payerType}
                </Text>
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor: inv.balanceDue <= 0 ? colors.successBg : colors.warningBg,
                      borderColor: inv.balanceDue <= 0 ? colors.successBorder : colors.warningBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      {color: inv.balanceDue <= 0 ? colors.successText : colors.warningText},
                    ]}
                  >
                    {inv.status}
                  </Text>
                </View>
              </View>
              <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>
                {inv.patientName} ({inv.patientMrn})
              </Text>
              <Text style={[styles.meta, {color: colors.textSecondary}]}>
                Total: {formatMoney(inv.totalAmount, inv.currency)} · Paid: {formatMoney(inv.amountPaid, inv.currency)} · Due:{' '}
                <Text style={{fontWeight: '800', color: colors.textPrimary}}>
                  {formatMoney(inv.balanceDue, inv.currency)}
                </Text>
              </Text>

              {inv.balanceDue > 0 ? (
                <>
                  <View style={styles.rowGap}>
                    <Pressable
                      disabled={busyId === `pay-${inv.id}`}
                      style={[styles.primaryBtn, {flex: 1, height: 38, backgroundColor: colors.successText}]}
                      onPress={() => void handleRecordPayment(inv, inv.balanceDue)}
                    >
                      <CheckCircle2 color="#FFFFFF" size={14} />
                      <Text style={[styles.primaryBtnText, {color: '#FFFFFF'}]}>1-Tap Paid Full</Text>
                    </Pressable>
                    {inv.payerType !== 'CASH' && (
                      <Pressable
                        disabled={busyId === `claim-${inv.id}`}
                        style={[styles.outlineBtn, {height: 38, borderColor: colors.borderStrong}]}
                        onPress={() => void handleSubmitClaim(inv)}
                      >
                        <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Submit Claim</Text>
                      </Pressable>
                    )}
                  </View>
                  <View style={styles.rowGap}>
                    <TextInput
                      value={payInputs[inv.id] ?? ''}
                      onChangeText={(v: string) => setPayInputs((prev) => ({...prev, [inv.id]: v}))}
                      placeholder={`Partial amount (${Math.round(inv.balanceDue)})`}
                      placeholderTextColor={colors.textMuted}
                      keyboardType="numeric"
                      style={[styles.input, {flex: 1, height: 38, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                    />
                    <Pressable
                      disabled={busyId === `pay-${inv.id}`}
                      style={[styles.outlineBtn, {height: 38, borderColor: colors.borderStrong}]}
                      onPress={() => void handleRecordPayment(inv)}
                    >
                      <CreditCard color={colors.textPrimary} size={14} />
                      <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Part Pay</Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <Pressable
                  style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
                  onPress={() =>
                    router.push({
                      pathname: '/messaging',
                      params: {
                        patientName: inv.patientName,
                        presetMessage: `Receipt from OPES CDMS Hospital: Invoice ${inv.invoiceNumber} (${formatMoney(inv.totalAmount, inv.currency)}) for ${inv.patientName} is PAID IN FULL. Thank you.`,
                      },
                    })
                  }
                >
                  <MessageSquare color={colors.textPrimary} size={14} />
                  <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>
                    Send SMS / WhatsApp Receipt
                  </Text>
                </Pressable>
              )}
            </View>
          ))
        )
      ) : claims.length === 0 ? (
        <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.meta, {color: colors.textSecondary}]}>No insurance claims submitted yet.</Text>
        </View>
      ) : (
        claims.map((c) => (
          <View key={c.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
                {c.claimNumber} · {c.payerName || 'INSURER'}
              </Text>
              <View style={[styles.badge, {backgroundColor: colors.surface, borderColor: colors.borderStrong}]}>
                <Text style={[styles.badgeText, {color: colors.textPrimary}]}>{c.status}</Text>
              </View>
            </View>
            <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>
              {c.patientName || `Invoice #${c.invoiceId}`}
            </Text>
            <Text style={[styles.meta, {color: colors.textSecondary}]}>
              Claimed: {formatMoney(c.claimedAmount, cur)} · Approved: {formatMoney(c.approvedAmount, cur)}
            </Text>
            {c.status !== 'SETTLED' && c.status !== 'REJECTED' && (
              <View style={styles.rowGap}>
                <Pressable
                  disabled={busyId === `adj-${c.id}`}
                  style={[styles.primaryBtn, {flex: 1, height: 36, backgroundColor: colors.primaryBtnBg}]}
                  onPress={() => void handleAdjudicateClaim(c, 'APPROVED')}
                >
                  <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>Approve</Text>
                </Pressable>
                <Pressable
                  disabled={busyId === `adj-${c.id}`}
                  style={[styles.outlineBtn, {flex: 1, height: 36, borderColor: colors.borderStrong}]}
                  onPress={() => void handleAdjudicateClaim(c, 'SETTLED')}
                >
                  <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Settle</Text>
                </Pressable>
                <Pressable
                  disabled={busyId === `adj-${c.id}`}
                  style={[styles.outlineBtn, {flex: 1, height: 36, borderColor: colors.dangerBorder}]}
                  onPress={() => void handleAdjudicateClaim(c, 'REJECTED')}
                >
                  <Text style={[styles.outlineBtnText, {color: colors.dangerText}]}>Reject</Text>
                </Pressable>
              </View>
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
  kpiRow: {flexDirection: 'row', gap: 10},
  kpiCard: {flex: 1, borderRadius: 12, borderWidth: 1, padding: 12, gap: 3},
  kpiNum: {fontSize: 15, fontWeight: '800', fontFamily: 'monospace'},
  kpiLabel: {fontSize: 11, fontWeight: '600'},
  rowGap: {flexDirection: 'row', gap: 8, alignItems: 'center'},
  rowBetween: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  tabBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tabBtnText: {fontSize: 12, fontWeight: '700'},
  filterChip: {
    flex: 1,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: {borderWidth: 1.5, borderRadius: 10, padding: 10},
  noticeText: {fontSize: 12, fontWeight: '700'},
  card: {borderRadius: 12, borderWidth: 1, padding: 14, gap: 8},
  eyebrow: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700'},
  cardTitle: {fontSize: 15, fontWeight: '700'},
  meta: {fontSize: 12, lineHeight: 18},
  badge: {borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3},
  badgeText: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700'},
  smallChip: {borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6},
  smallChipText: {fontSize: 11, fontWeight: '700'},
  input: {height: 42, borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, fontSize: 13},
  primaryBtn: {
    height: 44,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {fontSize: 12, fontWeight: '700'},
  outlineBtn: {
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  outlineBtnText: {fontSize: 12, fontWeight: '700'},
});
