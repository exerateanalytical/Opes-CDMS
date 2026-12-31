import {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ClipboardList,
  Loader2,
  PackageCheck,
  Plus,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';

interface FefoItem {
  id: number;
  sku: string;
  medicationName: string;
  stockQty: number;
  reorderLevel: number;
  lotNumber: string;
  expiryDate: string;
  daysToExpiry: number | null;
  expiryAlert: 'EXPIRED' | 'CRITICAL_30D' | 'SOON_90D' | 'OK';
}

interface PurchaseOrderRow {
  id: number;
  poNumber: string;
  supplierName: string;
  sku: string;
  medicationName: string;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
  batchNumber: string;
  expiryDate: string;
  status: string;
}

interface WardReqRow {
  id: number;
  reqNumber: string;
  wardUnit: string;
  sku: string;
  medicationName: string;
  requestedQty: number;
  issuedQty: number;
  status: string;
  requestedBy: string;
  issuedBy: string;
}

interface ReorderSuggestion {
  sku: string;
  medicationName: string;
  stockQty: number;
  reorderLevel: number;
  monthlyUsageOrders: number;
  suggestedOrderQty: number;
}

interface PharmacySupplyChainPanelProps {
  onChanged: () => void;
  onToast: (message: string) => void;
}

type SupplySubTab = 'fefo' | 'po' | 'requisitions' | 'reorders';

export function PharmacySupplyChainPanel({onChanged, onToast}: PharmacySupplyChainPanelProps) {
  const [subTab, setSubTab] = useState<SupplySubTab>('fefo');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [fefoItems, setFefoItems] = useState<FefoItem[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderRow[]>([]);
  const [requisitions, setRequisitions] = useState<WardReqRow[]>([]);
  const [reorderSuggestions, setReorderSuggestions] = useState<ReorderSuggestion[]>([]);

  // GRN inline draft
  const [grnDraft, setGrnDraft] = useState<Record<number, {qty: string; batch: string; expiry: string}>>({});

  // Forms
  const [poForm, setPoForm] = useState({
    supplierName: '',
    sku: '',
    medicationName: '',
    orderedQty: '50',
    unitCost: '0',
  });

  const [reqForm, setReqForm] = useState({
    wardUnit: 'General Medicine',
    sku: '',
    medicationName: '',
    requestedQty: '10',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/v1/pharmacy/supply-chain');
      if (!res.ok) {
        onToast('Unable to load pharmacy supply-chain data.');
        return;
      }
      const d = (await res.json()) as {
        fefoItems: FefoItem[];
        purchaseOrders: PurchaseOrderRow[];
        requisitions: WardReqRow[];
        reorderSuggestions: ReorderSuggestion[];
      };
      setFefoItems(d.fefoItems ?? []);
      setPurchaseOrders(d.purchaseOrders ?? []);
      setRequisitions(d.requisitions ?? []);
      setReorderSuggestions(d.reorderSuggestions ?? []);
    } catch {
      onToast('Network error loading supply-chain data.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreatePo(e: React.FormEvent) {
    e.preventDefault();
    if (!poForm.supplierName.trim() || !poForm.sku.trim() || !poForm.medicationName.trim()) {
      onToast('Supplier, SKU, and medication name are required.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/v1/pharmacy/po', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          supplierName: poForm.supplierName,
          sku: poForm.sku,
          medicationName: poForm.medicationName,
          orderedQty: Number(poForm.orderedQty) || 1,
          unitCost: Number(poForm.unitCost) || 0,
        }),
      });
      if (!res.ok) {
        onToast('Could not create purchase order.');
        return;
      }
      onToast('Supplier purchase order created.');
      setPoForm({supplierName: '', sku: '', medicationName: '', orderedQty: '50', unitCost: '0'});
      await loadData();
    } finally {
      setSaving(false);
    }
  }

  async function handleReceiveGrn(po: PurchaseOrderRow) {
    const remaining = Math.max(1, po.orderedQty - po.receivedQty);
    const draft = grnDraft[po.id] || {
      qty: String(remaining),
      batch: '',
      expiry: new Date(Date.now() + 365 * 86400_000).toISOString().slice(0, 10),
    };
    const res = await authFetch(`/api/v1/pharmacy/po/${po.id}/receive`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        receivedQty: Number(draft.qty) || remaining,
        batchNumber: draft.batch,
        expiryDate: draft.expiry,
      }),
    });
    if (res.ok) {
      onToast(`GRN posted for ${po.poNumber}. Stock incremented.`);
      await loadData();
      onChanged();
    } else {
      onToast('Could not receive GRN.');
    }
  }

  async function handleCreateRequisition(e: React.FormEvent) {
    e.preventDefault();
    if (!reqForm.wardUnit.trim() || !reqForm.sku.trim() || !reqForm.medicationName.trim()) {
      onToast('Ward, SKU, and medication name are required.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/v1/pharmacy/requisitions', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          wardUnit: reqForm.wardUnit,
          sku: reqForm.sku,
          medicationName: reqForm.medicationName,
          requestedQty: Number(reqForm.requestedQty) || 1,
          notes: reqForm.notes,
        }),
      });
      if (!res.ok) {
        onToast('Could not submit ward requisition.');
        return;
      }
      onToast('Ward stock requisition submitted.');
      setReqForm((p) => ({...p, sku: '', medicationName: '', notes: ''}));
      await loadData();
    } finally {
      setSaving(false);
    }
  }

  async function handleIssueRequisition(reqRow: WardReqRow) {
    const res = await authFetch(`/api/v1/pharmacy/requisitions/${reqRow.id}/issue`, {
      method: 'POST',
    });
    if (res.ok) {
      onToast(`Issued stock for ${reqRow.reqNumber} (${reqRow.wardUnit}).`);
      await loadData();
      onChanged();
    } else {
      onToast('Could not issue ward stock.');
    }
  }

  const tabs: Array<{id: SupplySubTab; label: string; icon: typeof AlertTriangle}> = [
    {id: 'fefo', label: `FEFO Expiry Board (${fefoItems.length})`, icon: AlertTriangle},
    {id: 'reorders', label: `Reorder Suggestions (${reorderSuggestions.length})`, icon: TrendingUp},
    {id: 'po', label: `Supplier POs & GRN (${purchaseOrders.length})`, icon: ShoppingCart},
    {id: 'requisitions', label: `Ward Requisitions (${requisitions.length})`, icon: ClipboardList},
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-navy bg-navy text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}>
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Refresh
        </button>
      </div>

      {/* 1. FEFO EXPIRY BOARD */}
      {subTab === 'fefo' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">SKU / Medication</th>
                <th className="px-3 py-2.5">Batch / Lot</th>
                <th className="px-3 py-2.5">Expiry Date (FEFO Order)</th>
                <th className="px-3 py-2.5 text-right">Stock Qty</th>
                <th className="px-3 py-2.5">Alert</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fefoItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No pharmacy inventory items found.
                  </td>
                </tr>
              ) : (
                fefoItems.map((it) => (
                  <tr
                    key={it.id}
                    className={
                      it.expiryAlert === 'EXPIRED'
                        ? 'bg-red-50/50'
                        : it.expiryAlert === 'CRITICAL_30D'
                          ? 'bg-amber-50/40'
                          : 'hover:bg-slate-50/70'
                    }>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-900">{it.medicationName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{it.sku}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">{it.lotNumber || '—'}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px]">
                      {it.expiryDate || 'Not set'}
                      {it.daysToExpiry !== null && (
                        <span className="ml-1.5 text-slate-500">({it.daysToExpiry}d)</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-navy">{it.stockQty}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`text-[11px] font-bold ${
                          it.expiryAlert === 'EXPIRED'
                            ? 'text-red-700'
                            : it.expiryAlert === 'CRITICAL_30D'
                              ? 'text-orange-700'
                              : it.expiryAlert === 'SOON_90D'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                        }`}>
                        {it.expiryAlert.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 2. USAGE-BASED REORDER SUGGESTIONS */}
      {subTab === 'reorders' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2.5">SKU / Medication</th>
                <th className="px-3 py-2.5 text-right">Stock / Min</th>
                <th className="px-3 py-2.5 text-right">30d eMAR Orders</th>
                <th className="px-3 py-2.5 text-right">Suggested PO Qty</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reorderSuggestions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    All stocked medications are above reorder threshold.
                  </td>
                </tr>
              ) : (
                reorderSuggestions.map((s) => (
                  <tr key={s.sku} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-900">{s.medicationName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{s.sku}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      <span className="font-bold text-red-700">{s.stockQty}</span> / {s.reorderLevel}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{s.monthlyUsageOrders}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-navy">
                      +{s.suggestedOrderQty}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setPoForm({
                            supplierName: 'Central Medical Stores',
                            sku: s.sku,
                            medicationName: s.medicationName,
                            orderedQty: String(s.suggestedOrderQty),
                            unitCost: '0',
                          });
                          setSubTab('po');
                        }}
                        className="inline-flex items-center gap-1 rounded border border-navy px-2 py-1 text-[11px] font-semibold text-navy hover:bg-navy/5">
                        <ShoppingCart className="h-3 w-3" />
                        Draft PO
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 3. SUPPLIER PURCHASE ORDERS & GRN INTAKE */}
      {subTab === 'po' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreatePo}
            className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <h3 className="col-span-2 text-xs font-bold uppercase tracking-wide text-navy sm:col-span-6">
              Create Supplier Purchase Order
            </h3>
            <input
              type="text"
              required
              placeholder="Supplier Name *"
              value={poForm.supplierName}
              onChange={(e) => setPoForm((p) => ({...p, supplierName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              placeholder="SKU *"
              value={poForm.sku}
              onChange={(e) => setPoForm((p) => ({...p, sku: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              required
              placeholder="Medication Name *"
              value={poForm.medicationName}
              onChange={(e) => setPoForm((p) => ({...p, medicationName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-2"
            />
            <input
              type="number"
              min={1}
              placeholder="Qty"
              value={poForm.orderedQty}
              onChange={(e) => setPoForm((p) => ({...p, orderedQty: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              Create PO
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">PO # / Supplier</th>
                  <th className="px-3 py-2.5">SKU / Medication</th>
                  <th className="px-3 py-2.5 text-right">Received / Ordered</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Receive Goods (GRN)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchaseOrders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No purchase orders created yet.
                    </td>
                  </tr>
                ) : (
                  purchaseOrders.map((po) => {
                    const remaining = Math.max(0, po.orderedQty - po.receivedQty);
                    const draft = grnDraft[po.id] || {
                      qty: String(remaining || 1),
                      batch: '',
                      expiry: new Date(Date.now() + 365 * 86400_000).toISOString().slice(0, 10),
                    };
                    return (
                      <tr key={po.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5">
                          <div className="font-mono text-[11px] font-bold text-navy">{po.poNumber}</div>
                          <div className="text-[11px] text-slate-500">{po.supplierName}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-900">{po.medicationName}</div>
                          <div className="font-mono text-[11px] text-slate-500">{po.sku}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {po.receivedQty} / {po.orderedQty}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-[11px]">
                          <span className={po.status === 'RECEIVED' ? 'text-emerald-700' : 'text-amber-700'}>
                            {po.status}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          {po.status !== 'RECEIVED' ? (
                            <div className="flex flex-wrap items-center gap-1">
                              <input
                                type="number"
                                min={1}
                                value={draft.qty}
                                onChange={(e) =>
                                  setGrnDraft((p) => ({...p, [po.id]: {...draft, qty: e.target.value}}))
                                }
                                className="w-16 rounded border border-slate-200 px-1.5 py-1 text-[11px] font-mono"
                              />
                              <input
                                type="text"
                                placeholder="Batch"
                                value={draft.batch}
                                onChange={(e) =>
                                  setGrnDraft((p) => ({...p, [po.id]: {...draft, batch: e.target.value}}))
                                }
                                className="w-20 rounded border border-slate-200 px-1.5 py-1 text-[11px] font-mono"
                              />
                              <input
                                type="date"
                                value={draft.expiry}
                                onChange={(e) =>
                                  setGrnDraft((p) => ({...p, [po.id]: {...draft, expiry: e.target.value}}))
                                }
                                className="rounded border border-slate-200 px-1.5 py-1 text-[11px] font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => void handleReceiveGrn(po)}
                                className="inline-flex items-center gap-1 rounded border border-emerald-700 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50">
                                <ArrowDownToLine className="h-3 w-3" />
                                GRN
                              </button>
                            </div>
                          ) : (
                            <span className="font-mono text-[11px] text-slate-500">
                              Lot {po.batchNumber || '—'} · Exp {po.expiryDate || '—'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. WARD-TO-PHARMACY STOCK REQUISITIONS */}
      {subTab === 'requisitions' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateRequisition}
            className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6">
            <h3 className="col-span-2 text-xs font-bold uppercase tracking-wide text-navy sm:col-span-6">
              Submit Ward Stock Requisition
            </h3>
            <input
              type="text"
              required
              placeholder="Ward / Unit *"
              value={reqForm.wardUnit}
              onChange={(e) => setReqForm((p) => ({...p, wardUnit: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              placeholder="SKU *"
              value={reqForm.sku}
              onChange={(e) => setReqForm((p) => ({...p, sku: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              required
              placeholder="Medication Name *"
              value={reqForm.medicationName}
              onChange={(e) => setReqForm((p) => ({...p, medicationName: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-2"
            />
            <input
              type="number"
              min={1}
              placeholder="Qty"
              value={reqForm.requestedQty}
              onChange={(e) => setReqForm((p) => ({...p, requestedQty: e.target.value}))}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" />
              Request
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Req # / Ward</th>
                  <th className="px-3 py-2.5">SKU / Medication</th>
                  <th className="px-3 py-2.5 text-right">Req / Issued</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requisitions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No ward requisitions logged yet.
                    </td>
                  </tr>
                ) : (
                  requisitions.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <div className="font-mono text-[11px] font-bold text-navy">{r.reqNumber}</div>
                        <div className="text-[11px] text-slate-500">{r.wardUnit}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{r.medicationName}</div>
                        <div className="font-mono text-[11px] text-slate-500">{r.sku}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {r.requestedQty} / {r.issuedQty}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] font-semibold">
                        <span className={r.status === 'ISSUED' ? 'text-emerald-700' : 'text-amber-700'}>
                          {r.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {r.status === 'PENDING' ? (
                          <button
                            type="button"
                            onClick={() => void handleIssueRequisition(r)}
                            className="inline-flex items-center gap-1 rounded border border-emerald-700 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50">
                            <PackageCheck className="h-3 w-3" />
                            Issue Stock
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500">Issued by {r.issuedBy || 'Pharmacy'}</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
