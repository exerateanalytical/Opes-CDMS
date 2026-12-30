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
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  Minus,
  Package,
  Pill,
  Plus,
  Search,
  ShieldCheck,
} from 'lucide-react-native';
import {
  adjustPharmacyStock,
  administerEmarOrder,
  fetchEmarOrders,
  fetchPharmacyInventory,
  upsertPharmacyStockItem,
  type EmarOrderRecord,
  type PharmacyStockItem,
} from '../src/lib/api';
import {useMobileTheme} from '../src/theme';

export default function PharmacyQueueScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();

  const [tab, setTab] = useState<'queue' | 'inventory'>('queue');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [orders, setOrders] = useState<EmarOrderRecord[]>([]);
  const [items, setItems] = useState<PharmacyStockItem[]>([]);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [expiringSoonCount, setExpiringSoonCount] = useState(0);

  const [queueFilter, setQueueFilter] = useState<'PENDING' | 'DISPENSED' | 'ALL'>('PENDING');
  const [stockSearch, setStockSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);

  // Add/Update Formulary SKU fields
  const [medName, setMedName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [category, setCategory] = useState('Antibiotic');
  const [strength, setStrength] = useState('500 mg');
  const [unit, setUnit] = useState('Tab');
  const [stockQty, setStockQty] = useState('100');
  const [reorderLevel, setReorderLevel] = useState('25');
  const [location, setLocation] = useState('Main Pharmacy Shelf A');

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [emarRes, invRes] = await Promise.all([
        fetchEmarOrders().catch(() => ({orders: []})),
        fetchPharmacyInventory().catch(() => ({items: [], lowStockCount: 0, expiringSoonCount: 0})),
      ]);
      setOrders(emarRes.orders || []);
      setItems(invRes.items || []);
      setLowStockCount(invRes.lowStockCount || 0);
      setExpiringSoonCount(invRes.expiringSoonCount || 0);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to load pharmacy workspace.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (queueFilter === 'PENDING') {
        return o.status === 'DUE' || o.pharmacyStatus === 'PENDING' || o.pharmacyStatus === 'VERIFIED';
      }
      if (queueFilter === 'DISPENSED') {
        return o.status === 'DISPENSED' || o.status === 'GIVEN' || o.pharmacyStatus === 'DISPENSED';
      }
      return true;
    });
  }, [orders, queueFilter]);

  const filteredStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.medicationName.toLowerCase().includes(q) ||
        i.genericName.toLowerCase().includes(q) ||
        i.sku.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q),
    );
  }, [items, stockSearch]);

  const handleVerifyOrder = async (order: EmarOrderRecord) => {
    setBusyKey(`verify-${order.id}`);
    setNotice(null);
    try {
      await administerEmarOrder(order.id, {
        status: order.status === 'GIVEN' ? 'GIVEN' : 'DUE',
        pharmacyStatus: 'VERIFIED',
        notes: 'Pharmacist verified dose & route',
      });
      setNotice(`Verified Rx: ${order.medication} for ${order.patientName}.`);
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to verify prescription.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDispenseOrder = async (order: EmarOrderRecord) => {
    setBusyKey(`dispense-${order.id}`);
    setNotice(null);
    try {
      await administerEmarOrder(order.id, {
        status: 'DISPENSED',
        pharmacyStatus: 'DISPENSED',
        barcodeVerified: true,
        notes: 'Dispensed from mobile pharmacy queue',
      });

      // Automatically decrement matching formulary SKU if in stock
      const medLower = order.medication.toLowerCase();
      const matchedSku = items.find(
        (it) =>
          it.stockQty > 0 &&
          (medLower.includes(it.medicationName.toLowerCase().split(' ')[0]) ||
            it.medicationName.toLowerCase().includes(medLower.split(' ')[0])),
      );
      let stockMsg = '';
      if (matchedSku) {
        await adjustPharmacyStock(
          matchedSku.id,
          -1,
          `Dispensed for ${order.patientName} (${order.patientMrn})`,
        ).catch(() => null);
        stockMsg = ` · Stock -1 (${matchedSku.medicationName})`;
      }

      setNotice(`Dispensed ${order.medication} to ${order.wardUnit}${stockMsg}`);
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to dispense medication.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAdjustStock = async (item: PharmacyStockItem, delta: number) => {
    setBusyKey(`stock-${item.id}-${delta}`);
    setNotice(null);
    try {
      const res = await adjustPharmacyStock(
        item.id,
        delta,
        delta > 0 ? 'Mobile pharmacy restock' : 'Mobile pharmacy dispensing deduction',
      );
      setNotice(`${res.item.medicationName}: now ${res.item.stockQty} ${res.item.unit}(s).`);
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to adjust stock.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveStockItem = async () => {
    const qty = Number(stockQty);
    const reorder = Number(reorderLevel);
    if (!medName.trim() || !Number.isFinite(qty) || qty < 0) {
      setNotice('Enter medication name and valid stock quantity.');
      return;
    }
    setBusyKey('add-sku');
    setNotice(null);
    try {
      await upsertPharmacyStockItem({
        medicationName: medName.trim(),
        genericName: genericName.trim() || medName.trim(),
        category: category.trim() || 'General',
        strength: strength.trim() || 'Standard',
        unit: unit.trim() || 'Unit',
        stockQty: qty,
        reorderLevel: Number.isFinite(reorder) ? reorder : 20,
        location: location.trim() || 'Main Pharmacy',
      });
      setMedName('');
      setGenericName('');
      setAddOpen(false);
      setNotice('Formulary stock item saved.');
      await loadAll(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save formulary item.');
    } finally {
      setBusyKey(null);
    }
  };

  const pendingQueueCount = orders.filter((o) => o.status === 'DUE' && o.pharmacyStatus !== 'DISPENSED').length;

  return (
    <ScrollView
      style={[styles.screen, {backgroundColor: colors.surface}]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadAll(true)} />}
    >
      {/* Top KPI Strip */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.kpiNum, {color: colors.textPrimary}]}>{pendingQueueCount}</Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>To Dispense</Text>
        </View>
        <View style={[styles.kpiCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.kpiNum, {color: lowStockCount > 0 ? colors.dangerText : colors.successText}]}>
            {lowStockCount}
          </Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>Low Stock</Text>
        </View>
        <View style={[styles.kpiCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
          <Text style={[styles.kpiNum, {color: expiringSoonCount > 0 ? colors.warningText : colors.textPrimary}]}>
            {expiringSoonCount}
          </Text>
          <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>Expiring</Text>
        </View>
      </View>

      {/* Primary Tab Toggle */}
      <View style={styles.rowGap}>
        <Pressable
          style={[
            styles.tabBtn,
            {
              backgroundColor: tab === 'queue' ? colors.primaryBtnBg : colors.card,
              borderColor: colors.borderStrong,
            },
          ]}
          onPress={() => setTab('queue')}
        >
          <Pill color={tab === 'queue' ? colors.primaryBtnText : colors.textPrimary} size={15} />
          <Text style={[styles.tabBtnText, {color: tab === 'queue' ? colors.primaryBtnText : colors.textPrimary}]}>
            Dispensing Queue ({orders.length})
          </Text>
        </Pressable>
        <Pressable
          style={[
            styles.tabBtn,
            {
              backgroundColor: tab === 'inventory' ? colors.primaryBtnBg : colors.card,
              borderColor: colors.borderStrong,
            },
          ]}
          onPress={() => setTab('inventory')}
        >
          <Package color={tab === 'inventory' ? colors.primaryBtnText : colors.textPrimary} size={15} />
          <Text style={[styles.tabBtnText, {color: tab === 'inventory' ? colors.primaryBtnText : colors.textPrimary}]}>
            Inventory ({items.length})
          </Text>
        </Pressable>
      </View>

      {notice && (
        <View style={[styles.notice, {backgroundColor: colors.card, borderColor: colors.primaryBtnBg}]}>
          <Text style={[styles.noticeText, {color: colors.textPrimary}]}>{notice}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textPrimary} />
        </View>
      ) : tab === 'queue' ? (
        <>
          {/* Queue Sub-filters */}
          <View style={styles.rowGap}>
            {(['PENDING', 'DISPENSED', 'ALL'] as const).map((f) => (
              <Pressable
                key={f}
                onPress={() => setQueueFilter(f)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: queueFilter === f ? colors.primaryBtnBg : colors.card,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    {color: queueFilter === f ? colors.primaryBtnText : colors.textPrimary},
                  ]}
                >
                  {f === 'PENDING' ? 'Action Needed' : f === 'DISPENSED' ? 'Dispensed' : 'All Orders'}
                </Text>
              </Pressable>
            ))}
          </View>

          {filteredOrders.length === 0 ? (
            <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
              <Text style={[styles.meta, {color: colors.textSecondary}]}>
                No prescriptions in this queue. Orders from Ward eMAR or OCR prescriptions appear here automatically.
              </Text>
            </View>
          ) : (
            filteredOrders.map((order) => {
              const isVerified = order.pharmacyStatus === 'VERIFIED';
              const isDispensed = order.status === 'DISPENSED' || order.status === 'GIVEN' || order.pharmacyStatus === 'DISPENSED';
              return (
                <View key={order.id} style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
                      {order.wardUnit} {order.bedLabel ? `· ${order.bedLabel}` : ''}
                    </Text>
                    <View
                      style={[
                        styles.badge,
                        {
                          backgroundColor: isDispensed
                            ? colors.successBg
                            : isVerified
                              ? colors.surface
                              : colors.warningBg,
                          borderColor: isDispensed
                            ? colors.successBorder
                            : isVerified
                              ? colors.borderStrong
                              : colors.warningBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          {
                            color: isDispensed
                              ? colors.successText
                              : isVerified
                                ? colors.textPrimary
                                : colors.warningText,
                          },
                        ]}
                      >
                        {order.pharmacyStatus || order.status}
                      </Text>
                    </View>
                  </View>

                  <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>
                    {order.medication} {order.dose ? `· ${order.dose}` : ''}
                  </Text>
                  <Text style={[styles.meta, {color: colors.textSecondary}]}>
                    Patient: {order.patientName} ({order.patientMrn}) · {order.route || 'PO'} · {order.frequency || 'OD'}
                  </Text>

                  <View style={styles.rowGap}>
                    {!isDispensed && !isVerified && (
                      <Pressable
                        disabled={busyKey === `verify-${order.id}`}
                        style={[styles.outlineBtn, {flex: 1, borderColor: colors.borderStrong}]}
                        onPress={() => void handleVerifyOrder(order)}
                      >
                        <ShieldCheck color={colors.textPrimary} size={14} />
                        <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Verify Rx</Text>
                      </Pressable>
                    )}
                    {!isDispensed && (
                      <Pressable
                        disabled={busyKey === `dispense-${order.id}`}
                        style={[styles.primaryBtn, {flex: 1, height: 38, backgroundColor: colors.primaryBtnBg}]}
                        onPress={() => void handleDispenseOrder(order)}
                      >
                        <CheckCircle2 color={colors.primaryBtnText} size={14} />
                        <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
                          {busyKey === `dispense-${order.id}` ? 'Dispensing...' : '1-Tap Dispense'}
                        </Text>
                      </Pressable>
                    )}
                    <Pressable
                      style={[styles.outlineBtn, {borderColor: colors.borderStrong}]}
                      onPress={() =>
                        router.push({
                          pathname: '/messaging',
                          params: {
                            patientName: order.patientName,
                            presetMessage: `Hello ${order.patientName}, your prescription (${order.medication} ${order.dose || ''}) is ready for pickup at the OPES CDMS Hospital Pharmacy.`,
                          },
                        })
                      }
                    >
                      <MessageSquare color={colors.textPrimary} size={14} />
                      <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>SMS</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </>
      ) : (
        <>
          {/* Inventory Search & Add Stock Button */}
          <View style={styles.rowGap}>
            <View style={[styles.searchBox, {flex: 1, backgroundColor: colors.card, borderColor: colors.borderStrong}]}>
              <Search color={colors.textMuted} size={16} />
              <TextInput
                value={stockSearch}
                onChangeText={setStockSearch}
                placeholder="Filter drug, generic, SKU..."
                placeholderTextColor={colors.textMuted}
                style={[styles.searchInput, {color: colors.textPrimary}]}
              />
            </View>
            <Pressable
              style={[styles.primaryBtn, {paddingHorizontal: 14, height: 42, backgroundColor: colors.primaryBtnBg}]}
              onPress={() => setAddOpen((v) => !v)}
            >
              <Plus color={colors.primaryBtnText} size={15} />
              <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>SKU</Text>
            </Pressable>
          </View>

          {addOpen && (
            <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
              <Text style={[styles.eyebrow, {color: colors.textMuted}]}>ADD / UPDATE FORMULARY STOCK</Text>
              <TextInput
                value={medName}
                onChangeText={setMedName}
                placeholder="Medication Name * (e.g. Ceftriaxone 1g IV)"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
              />
              <View style={styles.rowGap}>
                <TextInput
                  value={genericName}
                  onChangeText={setGenericName}
                  placeholder="Generic Name"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                />
                <TextInput
                  value={category}
                  onChangeText={setCategory}
                  placeholder="Category"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                />
              </View>
              <View style={styles.rowGap}>
                <TextInput
                  value={strength}
                  onChangeText={setStrength}
                  placeholder="Strength"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                />
                <TextInput
                  value={unit}
                  onChangeText={setUnit}
                  placeholder="Unit (Tab/Vial)"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                />
              </View>
              <View style={styles.rowGap}>
                <TextInput
                  value={stockQty}
                  onChangeText={setStockQty}
                  placeholder="Qty *"
                  keyboardType="numeric"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                />
                <TextInput
                  value={reorderLevel}
                  onChangeText={setReorderLevel}
                  placeholder="Reorder Level"
                  keyboardType="numeric"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, {flex: 1, borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
                />
              </View>
              <TextInput
                value={location}
                onChangeText={setLocation}
                placeholder="Shelf / Bin Location"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, {borderColor: colors.borderStrong, color: colors.textPrimary, backgroundColor: colors.white}]}
              />
              <Pressable
                disabled={busyKey === 'add-sku'}
                style={[styles.primaryBtn, {backgroundColor: colors.primaryBtnBg}]}
                onPress={() => void handleSaveStockItem()}
              >
                <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>
                  {busyKey === 'add-sku' ? 'Saving...' : 'Save Formulary Stock Item'}
                </Text>
              </Pressable>
            </View>
          )}

          {filteredStock.map((item) => {
            const isLow = item.stockQty <= item.reorderLevel;
            return (
              <View
                key={item.id}
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.card,
                    borderColor: isLow ? colors.dangerBorder : colors.border,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.eyebrow, {color: colors.textMuted}]}>
                    {item.sku} · {item.category}
                  </Text>
                  {isLow ? (
                    <View style={[styles.badge, {backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder}]}>
                      <AlertTriangle color={colors.dangerText} size={11} />
                      <Text style={[styles.badgeText, {color: colors.dangerText}]}>LOW STOCK</Text>
                    </View>
                  ) : (
                    <View style={[styles.badge, {backgroundColor: colors.successBg, borderColor: colors.successBorder}]}>
                      <Text style={[styles.badgeText, {color: colors.successText}]}>IN STOCK</Text>
                    </View>
                  )}
                </View>

                <View style={styles.rowBetween}>
                  <View style={{flex: 1}}>
                    <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>{item.medicationName}</Text>
                    <Text style={[styles.meta, {color: colors.textSecondary}]}>
                      {item.genericName} · {item.strength} · {item.location}
                    </Text>
                    <Text style={[styles.meta, {color: colors.textMuted}]}>
                      Lot {item.lotNumber || 'N/A'} · Exp {item.expiryDate || 'N/A'} · Reorder ≤ {item.reorderLevel}
                    </Text>
                  </View>
                  <View style={{alignItems: 'flex-end'}}>
                    <Text style={[styles.stockCount, {color: isLow ? colors.dangerText : colors.textPrimary}]}>
                      {item.stockQty}
                    </Text>
                    <Text style={[styles.kpiLabel, {color: colors.textMuted}]}>{item.unit}s</Text>
                  </View>
                </View>

                <View style={styles.rowGap}>
                  <Pressable
                    disabled={busyKey === `stock-${item.id}--1`}
                    style={[styles.outlineBtn, {flex: 1, borderColor: colors.borderStrong}]}
                    onPress={() => void handleAdjustStock(item, -1)}
                  >
                    <Minus color={colors.textPrimary} size={14} />
                    <Text style={[styles.outlineBtnText, {color: colors.textPrimary}]}>Dispense -1</Text>
                  </Pressable>
                  <Pressable
                    disabled={busyKey === `stock-${item.id}-10`}
                    style={[styles.primaryBtn, {flex: 1, height: 36, backgroundColor: colors.primaryBtnBg}]}
                    onPress={() => void handleAdjustStock(item, 10)}
                  >
                    <Plus color={colors.primaryBtnText} size={14} />
                    <Text style={[styles.primaryBtnText, {color: colors.primaryBtnText}]}>Restock +10</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {padding: 16, gap: 12, paddingBottom: 36},
  center: {padding: 36, alignItems: 'center'},
  kpiRow: {flexDirection: 'row', gap: 8},
  kpiCard: {flex: 1, borderRadius: 12, borderWidth: 1, padding: 12, alignItems: 'center', gap: 2},
  kpiNum: {fontSize: 20, fontWeight: '800', fontFamily: 'monospace'},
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
  filterChipText: {fontSize: 11, fontWeight: '700'},
  searchBox: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {flex: 1, fontSize: 13},
  notice: {borderWidth: 1.5, borderRadius: 10, padding: 10},
  noticeText: {fontSize: 12, fontWeight: '700'},
  card: {borderRadius: 12, borderWidth: 1, padding: 14, gap: 8},
  eyebrow: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700'},
  cardTitle: {fontSize: 15, fontWeight: '700'},
  meta: {fontSize: 12, lineHeight: 17},
  stockCount: {fontSize: 22, fontWeight: '800', fontFamily: 'monospace'},
  badge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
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
