import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  Minus,
  PackagePlus,
  Pill,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Tag,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {ExpiryStatus} from '../shared/clinical-safety.ts';
import {ThermalLabelModal} from './ThermalLabelModal.tsx';
import {PharmacySupplyChainPanel} from './PharmacySupplyChainPanel.tsx';

export interface MessagingPrefillPayload {
  patientName?: string;
  patientMrn?: string;
  phone?: string;
  presetMessage?: string;
  templateKind?: string;
}

interface PharmacyEmarOrder {
  id: number;
  patientMrn: string;
  patientName: string;
  wardUnit: string;
  bedLabel: string;
  medication: string;
  dose: string;
  route: string;
  frequency: string;
  scheduledTime: string;
  pharmacyStatus: 'PENDING' | 'VERIFIED' | 'DISPENSED';
  status: 'DUE' | 'DISPENSED' | 'GIVEN' | 'HELD' | 'REFUSED';
  barcodeVerified: boolean;
  notes: string;
  orderedBy: string;
  patientAllergies?: string;
  allergyAlert?: {
    severity: 'NONE' | 'CAUTION' | 'HIGH';
    matchedAllergen: string;
    reason: string;
  };
}

interface PharmacySkuItem {
  id: number;
  sku: string;
  medicationName: string;
  genericName: string;
  category: string;
  strength: string;
  unit: string;
  stockQty: number;
  reorderLevel: number;
  lotNumber: string;
  expiryDate: string;
  location: string;
  expiryStatus?: ExpiryStatus;
  daysToExpiry?: number | null;
}

interface LabelTarget {
  patientName: string;
  patientMrn: string;
  wardRoom: string;
  verificationCode: string;
}

interface PharmacyViewProps {
  onOpenMessaging?: (prefill: MessagingPrefillPayload) => void;
  onOpenPatientChart?: (mrn: string) => void;
  onToast: (msg: string) => void;
}

export function PharmacyView({onOpenMessaging, onOpenPatientChart, onToast}: PharmacyViewProps) {
  const [tab, setTab] = useState<'queue' | 'inventory' | 'supply'>('queue');
  const [orders, setOrders] = useState<PharmacyEmarOrder[]>([]);
  const [inventory, setInventory] = useState<PharmacySkuItem[]>([]);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [expiringSoonCount, setExpiringSoonCount] = useState(0);
  const [expiredCount, setExpiredCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'ALL' | 'LOW' | 'EXPIRING' | 'EXPIRED'>('ALL');
  const [queueFilter, setQueueFilter] = useState<'OPEN' | 'ALLERGIES' | 'DISPENSED' | 'ALL'>('OPEN');
  const [showAddForm, setShowAddForm] = useState(false);
  const [labelTarget, setLabelTarget] = useState<LabelTarget | null>(null);

  // Add / Edit SKU form
  const [skuCode, setSkuCode] = useState('');
  const [medName, setMedName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [category, setCategory] = useState('Essential Medicine');
  const [strength, setStrength] = useState('');
  const [unit, setUnit] = useState('tablets');
  const [stockQty, setStockQty] = useState('50');
  const [reorderLevel, setReorderLevel] = useState('25');
  const [lotNumber, setLotNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [location, setLocation] = useState('Main Hospital Pharmacy');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [emarRes, invRes] = await Promise.all([
        authFetch('/api/v1/ward-ops/emar'),
        authFetch('/api/v1/pharmacy/inventory'),
      ]);
      if (emarRes.ok) {
        const d = (await emarRes.json()) as {orders?: PharmacyEmarOrder[]};
        setOrders(Array.isArray(d.orders) ? d.orders : []);
      }
      if (invRes.ok) {
        const d = (await invRes.json()) as {
          items?: PharmacySkuItem[];
          lowStockCount?: number;
          expiringSoonCount?: number;
          expiredCount?: number;
        };
        setInventory(Array.isArray(d.items) ? d.items : []);
        setLowStockCount(Number(d.lowStockCount || 0));
        setExpiringSoonCount(Number(d.expiringSoonCount || 0));
        setExpiredCount(Number(d.expiredCount || 0));
      }
    } catch {
      onToast('Unable to reach pharmacy service.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const allergyCount = useMemo(
    () => orders.filter((o) => o.allergyAlert && o.allergyAlert.severity !== 'NONE').length,
    [orders],
  );
  const openQueueCount = useMemo(
    () => orders.filter((o) => o.status === 'DUE' && o.pharmacyStatus !== 'DISPENSED').length,
    [orders],
  );

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (queueFilter === 'OPEN' && (o.status !== 'DUE' || o.pharmacyStatus === 'DISPENSED')) return false;
      if (queueFilter === 'ALLERGIES' && (!o.allergyAlert || o.allergyAlert.severity === 'NONE')) return false;
      if (queueFilter === 'DISPENSED' && o.pharmacyStatus !== 'DISPENSED' && o.status !== 'DISPENSED') return false;
      if (!q) return true;
      return (
        o.patientName.toLowerCase().includes(q) ||
        o.patientMrn.toLowerCase().includes(q) ||
        o.medication.toLowerCase().includes(q) ||
        o.wardUnit.toLowerCase().includes(q)
      );
    });
  }, [orders, query, queueFilter]);

  const filteredInventory = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inventory.filter((item) => {
      if (stockFilter === 'LOW' && item.stockQty > item.reorderLevel) return false;
      if (stockFilter === 'EXPIRING' && item.expiryStatus !== 'EXPIRING_SOON') return false;
      if (stockFilter === 'EXPIRED' && item.expiryStatus !== 'EXPIRED') return false;
      if (!q) return true;
      return (
        item.medicationName.toLowerCase().includes(q) ||
        item.genericName.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [inventory, query, stockFilter]);

  const updateOrderAction = async (
    order: PharmacyEmarOrder,
    payload: {status: PharmacyEmarOrder['status']; pharmacyStatus?: PharmacyEmarOrder['pharmacyStatus']; barcodeVerified?: boolean; notes?: string},
    label: string,
  ) => {
    setBusyId(`ord-${order.id}`);
    try {
      const res = await authFetch(`/api/v1/ward-ops/emar/${order.id}/administer`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        onToast(`Unable to ${label.toLowerCase()} order.`);
        return;
      }
      // Auto-decrement matching formulary SKU on dispense
      if (payload.pharmacyStatus === 'DISPENSED') {
        const medToken = order.medication.toLowerCase().split(/\s+/)[0] || '';
        const match = inventory.find(
          (i) =>
            i.stockQty > 0 &&
            (i.medicationName.toLowerCase().includes(medToken) ||
              (i.genericName && order.medication.toLowerCase().includes(i.genericName.toLowerCase()))),
        );
        if (match && medToken.length >= 4) {
          const adjRes = await authFetch(`/api/v1/pharmacy/inventory/${match.id}/adjust`, {
            method: 'PATCH',
            body: JSON.stringify({delta: -1, reason: `Dispensed for ${order.patientMrn}`}),
          });
          if (!adjRes.ok) {
            onToast(`${label}: ${order.medication}, but formulary stock could not be auto-adjusted.`);
            await loadData();
            return;
          }
        }
      }
      onToast(`${label}: ${order.medication} (${order.patientName}).`);
      await loadData();
    } finally {
      setBusyId(null);
    }
  };

  const adjustStock = async (item: PharmacySkuItem, delta: number) => {
    setBusyId(`sku-${item.id}`);
    try {
      const res = await authFetch(`/api/v1/pharmacy/inventory/${item.id}/adjust`, {
        method: 'PATCH',
        body: JSON.stringify({delta, reason: delta < 0 ? 'Quick dispense' : 'Stock restock'}),
      });
      if (res.ok) {
        onToast(`Updated ${item.medicationName} (${delta > 0 ? `+${delta}` : delta}).`);
        await loadData();
      } else {
        onToast('Unable to adjust stock quantity.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const saveSku = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim()) return;
    setBusyId('save-sku');
    try {
      const res = await authFetch('/api/v1/pharmacy/inventory', {
        method: 'POST',
        body: JSON.stringify({
          sku: skuCode.trim() || undefined,
          medicationName: medName.trim(),
          genericName: genericName.trim(),
          category: category.trim(),
          strength: strength.trim(),
          unit: unit.trim(),
          stockQty: Math.max(0, Number.parseInt(stockQty, 10) || 0),
          reorderLevel: Math.max(0, Number.parseInt(reorderLevel, 10) || 25),
          lotNumber: lotNumber.trim(),
          expiryDate: expiryDate.trim(),
          location: location.trim(),
        }),
      });
      if (res.ok) {
        onToast(`Saved ${medName.trim()} to formulary.`);
        setShowAddForm(false);
        setSkuCode('');
        setMedName('');
        setGenericName('');
        setStrength('');
        setLotNumber('');
        setExpiryDate('');
        await loadData();
      } else {
        const d = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(d.error || 'Could not save medication item.');
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy flex items-center gap-2">
            <Pill className="w-5 h-5 text-slate-700" />
            Pharmacy &amp; Dispensing
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Verify prescriptions with live allergy screening, dispense orders, print labels, and track batch expiry.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-navy bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('inventory');
              setShowAddForm(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-md cursor-pointer"
          >
            <PackagePlus className="w-3.5 h-3.5" />
            Add Stock SKU
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setTab('queue');
            setQueueFilter('OPEN');
          }}
          className="text-left bg-white border border-slate-200 rounded-md p-3.5 hover:border-navy/40 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Open Dispense Queue</div>
          <div className="mt-1 text-2xl font-bold text-navy font-mono tabular-nums">{openQueueCount}</div>
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('queue');
            setQueueFilter('ALLERGIES');
          }}
          className={`text-left border rounded-md p-3.5 transition-colors cursor-pointer ${
            allergyCount > 0 ? 'bg-red-50/70 border-red-200 hover:border-red-400' : 'bg-white border-slate-200'
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wide text-red-700 flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5" />
            Allergy Alerts
          </div>
          <div className="mt-1 text-2xl font-bold text-red-700 font-mono tabular-nums">{allergyCount}</div>
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('inventory');
            setStockFilter('LOW');
          }}
          className="text-left bg-white border border-slate-200 rounded-md p-3.5 hover:border-amber-400 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">Low Stock SKUs</div>
          <div className="mt-1 text-2xl font-bold text-amber-700 font-mono tabular-nums">{lowStockCount}</div>
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('inventory');
            setStockFilter(expiredCount > 0 ? 'EXPIRED' : 'EXPIRING');
          }}
          className="text-left bg-white border border-slate-200 rounded-md p-3.5 hover:border-red-300 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Expiring ≤90d / Expired
          </div>
          <div className="mt-1 text-2xl font-bold text-navy font-mono tabular-nums">
            {expiringSoonCount}
            <span className="text-sm font-semibold text-red-600 ml-2">/ {expiredCount} exp</span>
          </div>
        </button>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-md p-3">
        <div className="inline-flex bg-slate-100 p-0.5 rounded-md w-fit">
          <button
            type="button"
            onClick={() => setTab('queue')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
              tab === 'queue' ? 'bg-white text-navy shadow-xs' : 'text-slate-600 hover:text-navy'
            }`}
          >
            Dispensing Queue ({openQueueCount})
          </button>
          <button
            type="button"
            onClick={() => setTab('inventory')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
              tab === 'inventory' ? 'bg-white text-navy shadow-xs' : 'text-slate-600 hover:text-navy'
            }`}
          >
            Formulary Inventory ({inventory.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('supply')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
              tab === 'supply' ? 'bg-white text-navy shadow-xs' : 'text-slate-600 hover:text-navy'
            }`}
          >
            Supply Chain &amp; FEFO
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 md:justify-end">
          <div className="relative flex-1 md:flex-none md:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === 'queue' ? 'Search patient, MRN, drug...' : 'Search drug, generic, SKU...'}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-navy"
            />
          </div>
          {tab === 'queue' ? (
            <div className="flex items-center gap-1">
              {(['OPEN', 'ALLERGIES', 'DISPENSED', 'ALL'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setQueueFilter(f)}
                  className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-md cursor-pointer border ${
                    queueFilter === f
                      ? 'bg-navy text-white border-navy'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f === 'OPEN' ? 'Open' : f === 'ALLERGIES' ? 'Allergies' : f === 'DISPENSED' ? 'Dispensed' : 'All'}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-1">
              {(['ALL', 'LOW', 'EXPIRING', 'EXPIRED'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setStockFilter(f)}
                  className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-md cursor-pointer border ${
                    stockFilter === f
                      ? 'bg-navy text-white border-navy'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f === 'ALL' ? 'All' : f === 'LOW' ? 'Low Stock' : f === 'EXPIRING' ? 'Expiring ≤90d' : 'Expired'}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Add SKU Form */}
      {tab === 'inventory' && showAddForm && (
        <form onSubmit={(e) => void saveSku(e)} className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-navy">Add or Update Formulary SKU</h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="p-1 text-slate-400 hover:text-navy cursor-pointer"
              aria-label="Close form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              required
              placeholder="Medication name *"
              value={medName}
              onChange={(e) => setMedName(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <input
              placeholder="Generic name"
              value={genericName}
              onChange={(e) => setGenericName(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <input
              placeholder="SKU (optional auto)"
              value={skuCode}
              onChange={(e) => setSkuCode(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
            />
            <input
              placeholder="Category (Antibiotic, IV Fluid...)"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <input
              placeholder="Strength (e.g. 500mg)"
              value={strength}
              onChange={(e) => setStrength(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <input
              placeholder="Unit (tablets, vials, packs)"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <input
              type="number"
              min={0}
              placeholder="Stock Qty *"
              value={stockQty}
              onChange={(e) => setStockQty(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
            />
            <input
              type="number"
              min={0}
              placeholder="Reorder Level"
              value={reorderLevel}
              onChange={(e) => setReorderLevel(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
            />
            <input
              placeholder="Batch / Lot #"
              value={lotNumber}
              onChange={(e) => setLotNumber(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
            />
            <input
              type="date"
              placeholder="Expiry Date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
            />
            <input
              placeholder="Storage location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md sm:col-span-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 border border-slate-200 rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyId === 'save-sku'}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-md cursor-pointer disabled:opacity-50"
            >
              Save SKU
            </button>
          </div>
        </form>
      )}

      {/* Main Content */}
      {tab === 'queue' ? (
        <div className="space-y-2.5">
          {!loading && filteredOrders.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-md p-8 text-center text-sm text-slate-500">
              No medication orders match this filter.
            </div>
          )}
          {filteredOrders.map((order) => {
            const alert = order.allergyAlert;
            const isHighAlert = alert?.severity === 'HIGH';
            const isCaution = alert?.severity === 'CAUTION';
            const isBusy = busyId === `ord-${order.id}`;
            return (
              <div
                key={order.id}
                className={`bg-white border rounded-md p-4 transition-colors ${
                  isHighAlert
                    ? 'border-red-300 bg-red-50/30'
                    : isCaution
                      ? 'border-amber-300 bg-amber-50/25'
                      : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-navy">{order.medication}</span>
                      <span className="text-xs font-mono text-slate-600">
                        {order.dose} · {order.route} · {order.frequency}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                          order.pharmacyStatus === 'DISPENSED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : order.pharmacyStatus === 'VERIFIED'
                              ? 'bg-sky-50 text-sky-700 border border-sky-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {order.pharmacyStatus}
                      </span>
                      {order.status === 'HELD' && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          HELD
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <button
                        type="button"
                        onClick={() => onOpenPatientChart?.(order.patientMrn)}
                        className="font-semibold text-navy hover:underline cursor-pointer"
                      >
                        {order.patientName} ({order.patientMrn})
                      </button>
                      <span>
                        {order.wardUnit} · {order.bedLabel || 'Bed —'}
                      </span>
                      <span className="font-mono text-slate-500">Due {order.scheduledTime || 'STAT'}</span>
                      {order.patientAllergies && (
                        <span className="text-[11px] text-slate-500">
                          Allergies: <strong className="text-slate-700">{order.patientAllergies}</strong>
                        </span>
                      )}
                    </div>

                    {alert && alert.severity !== 'NONE' && (
                      <div
                        className={`mt-2 flex items-start gap-2 rounded-md px-3 py-2 text-xs font-medium ${
                          isHighAlert
                            ? 'bg-red-100 text-red-900 border border-red-200'
                            : 'bg-amber-100 text-amber-900 border border-amber-200'
                        }`}
                      >
                        {isHighAlert ? (
                          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-slate-700" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-slate-700" />
                        )}
                        <span>
                          <strong>{isHighAlert ? 'HIGH ALLERGY ALERT:' : 'CAUTION:'}</strong> {alert.reason}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {order.pharmacyStatus === 'PENDING' && order.status === 'DUE' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void updateOrderAction(order, {status: 'DUE', pharmacyStatus: 'VERIFIED'}, 'Verified Rx')
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-navy bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verify Rx
                      </button>
                    )}
                    {order.pharmacyStatus !== 'DISPENSED' && order.status === 'DUE' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void updateOrderAction(
                            order,
                            {status: 'DISPENSED', pharmacyStatus: 'DISPENSED', barcodeVerified: true},
                            'Dispensed',
                          )
                        }
                        className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white rounded-md cursor-pointer disabled:opacity-50 ${
                          isHighAlert ? 'bg-red-700 hover:bg-red-800' : 'bg-navy hover:bg-navy-hover'
                        }`}
                      >
                        <Pill className="w-3.5 h-3.5" />
                        {isHighAlert ? 'Override & Dispense' : 'Dispense'}
                      </button>
                    )}
                    {order.status === 'DUE' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void updateOrderAction(
                            order,
                            {status: 'HELD', notes: isHighAlert ? `Held for allergy (${alert?.matchedAllergen})` : 'Held by pharmacy'},
                            'Held',
                          )
                        }
                        className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer disabled:opacity-50"
                      >
                        Hold
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setLabelTarget({
                          patientName: order.patientName,
                          patientMrn: order.patientMrn,
                          wardRoom: `${order.wardUnit} ${order.bedLabel}`.trim(),
                          verificationCode: `RX-${order.id}`,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-navy bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
                      title="Print pharmacy bottle barcode label"
                    >
                      <Tag className="w-3.5 h-3.5" />
                      Label
                    </button>
                    {onOpenMessaging && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenMessaging({
                            patientName: order.patientName,
                            patientMrn: order.patientMrn,
                            templateKind: 'PHARMACY_PICKUP',
                            presetMessage: `Hello ${order.patientName}, your prescription (${order.medication}) is ready at the Hospital Pharmacy. Please bring your MRN ${order.patientMrn}.`,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-clinical bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
                        title="Send SMS or WhatsApp pickup alert"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        SMS
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-2.5 px-3">Medication / SKU</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Location &amp; Lot</th>
                <th className="py-2.5 px-3">Expiry</th>
                <th className="py-2.5 px-3 text-right">Stock</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInventory.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No inventory items match this filter.
                  </td>
                </tr>
              )}
              {filteredInventory.map((item) => {
                const isLow = item.stockQty <= item.reorderLevel;
                const isExpired = item.expiryStatus === 'EXPIRED';
                const isExpiring = item.expiryStatus === 'EXPIRING_SOON';
                const isBusy = busyId === `sku-${item.id}`;
                return (
                  <tr key={item.id} className={isExpired ? 'bg-red-50/40' : ''}>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-navy">{item.medicationName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {item.sku} {item.genericName ? `· ${item.genericName}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{item.category}</td>
                    <td className="py-2.5 px-3 text-slate-600">
                      <div>{item.location}</div>
                      {item.lotNumber && <div className="text-[11px] font-mono text-slate-500">{item.lotNumber}</div>}
                    </td>
                    <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                      <div>{item.expiryDate || '—'}</div>
                      {isExpired && (
                        <span className="text-[10px] font-bold uppercase text-red-700">Expired</span>
                      )}
                      {isExpiring && (
                        <span className="text-[10px] font-bold uppercase text-amber-700">
                          {item.daysToExpiry}d left
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className={`font-bold ${isLow ? 'text-amber-700' : 'text-navy'}`}>
                        {item.stockQty}
                      </span>{' '}
                      <span className="text-slate-500">{item.unit}</span>
                      {isLow && <div className="text-[10px] text-amber-700 font-sans">Min {item.reorderLevel}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy || item.stockQty <= 0}
                          onClick={() => void adjustStock(item, -1)}
                          className="p-1.5 text-navy bg-slate-100 hover:bg-slate-200 rounded cursor-pointer disabled:opacity-40"
                          title="Dispense 1 unit"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void adjustStock(item, 10)}
                          className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] font-semibold text-navy bg-slate-100 hover:bg-slate-200 rounded cursor-pointer disabled:opacity-40"
                          title="Restock +10 units"
                        >
                          <Plus className="w-3 h-3" />
                          10
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setLabelTarget({
                              patientName: item.medicationName,
                              patientMrn: item.sku,
                              wardRoom: item.location,
                              verificationCode: item.lotNumber || item.sku,
                            })
                          }
                          className="p-1.5 text-slate-600 border border-slate-200 hover:bg-slate-50 rounded cursor-pointer"
                          title="Print shelf / bottle label"
                        >
                          <Tag className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'supply' && (
        <PharmacySupplyChainPanel onChanged={() => void loadData()} onToast={onToast} />
      )}

      {labelTarget && (
        <ThermalLabelModal
          patientName={labelTarget.patientName}
          patientMrn={labelTarget.patientMrn}
          wardRoom={labelTarget.wardRoom}
          verificationCode={labelTarget.verificationCode}
          initialType="PHARMACY"
          onClose={() => setLabelTarget(null)}
          onToast={onToast}
        />
      )}
    </div>
  );
}
