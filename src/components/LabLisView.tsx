import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Tag,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {CpoeOrderRecord} from '../shared/clinical-ops-types.ts';
import type {MessagingPrefillPayload} from './PharmacyView.tsx';
import {ThermalLabelModal} from './ThermalLabelModal.tsx';

const LAB_PRESETS = [
  'CBC + Differential',
  'Malaria RDT & Smear',
  'Serum Electrolytes (Na/K/Cl)',
  'Liver Function Panel (LFT)',
  'Troponin-I STAT',
  'Urinalysis + Culture',
];

interface LabLisViewProps {
  onOpenMessaging?: (prefill: MessagingPrefillPayload) => void;
  onOpenPatientChart?: (mrn: string) => void;
  onToast: (msg: string) => void;
}

export function LabLisView({onOpenMessaging, onOpenPatientChart, onToast}: LabLisViewProps) {
  const [orders, setOrders] = useState<CpoeOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [tab, setTab] = useState<'QUEUE' | 'ANALYZER' | 'RESULTED' | 'CRITICAL'>('QUEUE');
  const [query, setQuery] = useState('');
  const [showNewOrder, setShowNewOrder] = useState(false);

  // Result entry drawer state (inline per order)
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null);
  const [resultText, setResultText] = useState('');
  const [isCriticalFlag, setIsCriticalFlag] = useState(false);
  const [callbackLog, setCallbackLog] = useState('');

  // Mandatory physician critical read-back confirmation state
  const [readbackOrderId, setReadbackOrderId] = useState<number | null>(null);
  const [readbackPhysician, setReadbackPhysician] = useState('');
  const [readbackValue, setReadbackValue] = useState('');
  const [readbackAction, setReadbackAction] = useState('');
  const [readbackBusy, setReadbackBusy] = useState(false);

  // Quick order form
  const [patientMrn, setPatientMrn] = useState('');
  const [patientName, setPatientName] = useState('');
  const [wardUnit, setWardUnit] = useState('General Medical Ward');
  const [testName, setTestName] = useState(LAB_PRESETS[0]!);
  const [priority, setPriority] = useState<'ROUTINE' | 'URGENT' | 'STAT'>('ROUTINE');
  const [creating, setCreating] = useState(false);

  // Label modal
  const [labelOrder, setLabelOrder] = useState<CpoeOrderRecord | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/v1/ward-ops/orders');
      if (res.ok) {
        const d = (await res.json()) as {orders?: CpoeOrderRecord[]};
        setOrders(Array.isArray(d.orders) ? d.orders : []);
      }
    } catch {
      onToast('Unable to load lab worklist.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const counts = useMemo(
    () => ({
      queue: orders.filter((o) => o.status === 'ORDERED' || o.status === 'COLLECTED').length,
      analyzer: orders.filter((o) => o.status === 'IN_LAB').length,
      resulted: orders.filter((o) => o.status === 'RESULTED' || o.status === 'CRITICAL_ACK').length,
      critical: orders.filter((o) => o.isCritical && o.status !== 'CRITICAL_ACK').length,
    }),
    [orders],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (tab === 'QUEUE' && o.status !== 'ORDERED' && o.status !== 'COLLECTED') return false;
      if (tab === 'ANALYZER' && o.status !== 'IN_LAB') return false;
      if (tab === 'RESULTED' && o.status !== 'RESULTED' && o.status !== 'CRITICAL_ACK') return false;
      if (tab === 'CRITICAL' && !o.isCritical) return false;
      if (!q) return true;
      return (
        o.patientName.toLowerCase().includes(q) ||
        o.patientMrn.toLowerCase().includes(q) ||
        o.testName.toLowerCase().includes(q) ||
        o.specimenId.toLowerCase().includes(q) ||
        o.orderNumber.toLowerCase().includes(q)
      );
    });
  }, [orders, tab, query]);

  const patchOrder = async (
    order: CpoeOrderRecord,
    patch: Record<string, unknown>,
    successMsg: string,
  ) => {
    setBusyId(order.id);
    try {
      const res = await authFetch(`/api/v1/ward-ops/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        onToast(successMsg);
        setEditingOrderId(null);
        setResultText('');
        setIsCriticalFlag(false);
        setCallbackLog('');
        await loadOrders();
      } else {
        onToast('Unable to update diagnostic order.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientMrn.trim() || !patientName.trim() || !testName.trim()) return;
    setCreating(true);
    try {
      const res = await authFetch('/api/v1/ward-ops/orders', {
        method: 'POST',
        body: JSON.stringify({
          patientMrn: patientMrn.trim().toUpperCase(),
          patientName: patientName.trim(),
          wardUnit: wardUnit.trim() || 'OPD',
          category: 'LAB',
          testName: testName.trim(),
          priority,
        }),
      });
      if (res.ok) {
        onToast(`Placed ${priority} lab order: ${testName.trim()}.`);
        setShowNewOrder(false);
        setPatientMrn('');
        setPatientName('');
        setTab('QUEUE');
        await loadOrders();
      } else {
        onToast('Unable to place lab order.');
      }
    } finally {
      setCreating(false);
    }
  };

  const startResultEntry = (order: CpoeOrderRecord) => {
    setEditingOrderId(order.id);
    setResultText(order.resultSummary || '');
    setIsCriticalFlag(order.isCritical);
    setCallbackLog(order.criticalCallbackLog || '');
  };

  const handleConfirmCriticalReadback = async (e: React.FormEvent, order: CpoeOrderRecord) => {
    e.preventDefault();
    if (!readbackPhysician.trim() || !readbackValue.trim() || !readbackAction.trim()) {
      onToast('Enter physician name, read-back value, and immediate clinical action.');
      return;
    }
    setReadbackBusy(true);
    try {
      const res = await authFetch(`/api/v1/ward-ops/orders/${order.id}/critical-readback`, {
        method: 'POST',
        body: JSON.stringify({
          clinicianName: readbackPhysician.trim(),
          readBackValue: readbackValue.trim(),
          actionTaken: readbackAction.trim(),
        }),
      });
      if (res.ok) {
        onToast(`Mandatory critical read-back confirmed by ${readbackPhysician.trim()}.`);
        setReadbackOrderId(null);
        setReadbackPhysician('');
        setReadbackValue('');
        setReadbackAction('');
        await loadOrders();
      } else {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(err.error || 'Unable to confirm critical read-back.');
      }
    } finally {
      setReadbackBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-slate-700" />
            Lab Analyzer &amp; LIS Workbench
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track specimens from phlebotomy barcode collection to analyzer runs, critical read-backs, and patient release.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOrders()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-navy bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowNewOrder((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Lab Order
          </button>
        </div>
      </div>

      {/* Pipeline Tabs & KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            {id: 'QUEUE', label: 'Specimen Queue', value: counts.queue, tone: 'text-navy'},
            {id: 'ANALYZER', label: 'On Analyzer', value: counts.analyzer, tone: 'text-sky-700'},
            {id: 'RESULTED', label: 'Resulted / Signed', value: counts.resulted, tone: 'text-emerald-700'},
            {id: 'CRITICAL', label: 'Critical Alerts', value: counts.critical, tone: 'text-red-700'},
          ] as const
        ).map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => setTab(card.id)}
            className={`text-left border rounded-md p-3.5 transition-colors cursor-pointer ${
              tab === card.id
                ? 'bg-slate-50 border-navy ring-1 ring-navy/15'
                : card.id === 'CRITICAL' && card.value > 0
                  ? 'bg-red-50/70 border-red-200'
                  : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{card.label}</div>
            <div className={`mt-1 text-2xl font-bold font-mono tabular-nums ${card.tone}`}>{card.value}</div>
          </button>
        ))}
      </div>

      {/* Quick Order Panel */}
      {showNewOrder && (
        <form onSubmit={(e) => void handleCreateOrder(e)} className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-navy">Quick Lab Order</h2>
            <button
              type="button"
              onClick={() => setShowNewOrder(false)}
              className="p-1 text-slate-400 hover:text-navy cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {LAB_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTestName(preset)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border cursor-pointer ${
                  testName === preset
                    ? 'bg-navy text-white border-navy'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              required
              placeholder="Patient MRN *"
              value={patientMrn}
              onChange={(e) => setPatientMrn(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
            />
            <input
              required
              placeholder="Patient full name *"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <input
              placeholder="Ward / Clinic"
              value={wardUnit}
              onChange={(e) => setWardUnit(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <input
              required
              placeholder="Test panel *"
              value={testName}
              onChange={(e) => setTestName(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'ROUTINE' | 'URGENT' | 'STAT')}
              className="px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
            >
              <option value="ROUTINE">Routine</option>
              <option value="URGENT">Urgent</option>
              <option value="STAT">STAT</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewOrder(false)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 border border-slate-200 rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-md cursor-pointer disabled:opacity-50"
            >
              Submit Order
            </button>
          </div>
        </form>
      )}

      {/* Search bar */}
      <div className="bg-white border border-slate-200 rounded-md p-3 flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search patient, MRN, specimen barcode, test..."
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-navy"
          />
        </div>
        <span className="text-xs text-slate-500 font-mono">{filtered.length} orders</span>
      </div>

      {/* Worklist cards */}
      <div className="space-y-2.5">
        {!loading && filtered.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-md p-8 text-center text-sm text-slate-500">
            No diagnostic orders in this stage.
          </div>
        )}
        {filtered.map((order) => {
          const isEditing = editingOrderId === order.id;
          const isBusy = busyId === order.id;
          const autoSpecimenId = order.specimenId || `SP-${String(order.id).padStart(4, '0')}-${Date.now().toString().slice(-3)}`;

          return (
            <div
              key={order.id}
              className={`bg-white border rounded-md p-4 space-y-3 ${
                order.isCritical && order.status !== 'CRITICAL_ACK'
                  ? 'border-red-300 bg-red-50/35'
                  : 'border-slate-200'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-navy">{order.testName}</span>
                    <span
                      className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                        order.priority === 'STAT'
                          ? 'bg-red-100 text-red-800'
                          : order.priority === 'URGENT'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {order.priority}
                    </span>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">
                      {order.status.replace('_', ' ')}
                    </span>
                    {order.isCritical && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-600 text-white">
                        <AlertTriangle className="w-3 h-3" />
                        Critical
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
                    <span>{order.wardUnit}</span>
                    <span className="font-mono text-slate-500">{order.orderNumber}</span>
                    {order.specimenId && (
                      <span className="font-mono text-teal-clinical font-semibold">
                        Tube: {order.specimenId}
                      </span>
                    )}
                  </div>
                  {order.resultSummary && (
                    <div className="mt-1.5 text-xs font-mono text-navy bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 inline-block">
                      {order.resultSummary}
                    </div>
                  )}
                  {order.criticalCallbackLog && (
                    <div className="text-[11px] text-slate-500">
                      Read-back log: <span className="text-slate-700 font-medium">{order.criticalCallbackLog}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {order.status === 'ORDERED' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void patchOrder(
                          order,
                          {status: 'COLLECTED', specimenId: autoSpecimenId},
                          `Specimen ${autoSpecimenId} collected.`,
                        )
                      }
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-md cursor-pointer disabled:opacity-50"
                    >
                      Collect &amp; Barcode
                    </button>
                  )}
                  {order.status === 'COLLECTED' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void patchOrder(order, {status: 'IN_LAB'}, `${order.testName} loaded on analyzer.`)
                      }
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-md cursor-pointer disabled:opacity-50"
                    >
                      Load on Analyzer
                    </button>
                  )}
                  {(order.status === 'IN_LAB' || order.status === 'COLLECTED' || order.status === 'RESULTED') && (
                    <button
                      type="button"
                      onClick={() => startResultEntry(order)}
                      className="px-3 py-1.5 text-xs font-semibold text-navy bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                    >
                      {order.resultSummary ? 'Edit Result' : 'Enter Result'}
                    </button>
                  )}
                  {order.isCritical && order.status !== 'CRITICAL_ACK' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setReadbackOrderId(readbackOrderId === order.id ? null : order.id);
                        setReadbackValue(order.resultSummary || '');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mandatory Physician Read-Back
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setLabelOrder(order)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-navy bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
                    title="Print specimen tube barcode label"
                  >
                    <Tag className="w-3.5 h-3.5" />
                    Specimen Label
                  </button>
                  {onOpenMessaging && (order.status === 'RESULTED' || order.status === 'CRITICAL_ACK') && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenMessaging({
                          patientName: order.patientName,
                          patientMrn: order.patientMrn,
                          templateKind: 'LAB_RESULT_READY',
                          presetMessage: `Hello ${order.patientName}, your ${order.testName} lab result is ready for review with your clinician (Ref: ${order.orderNumber}).`,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-clinical bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Notify
                    </button>
                  )}
                </div>
              </div>

              {readbackOrderId === order.id && (
                <form
                  onSubmit={(e) => void handleConfirmCriticalReadback(e, order)}
                  className="pt-3 border-t border-red-200 bg-red-50/60 rounded p-3 space-y-2.5"
                >
                  <div className="text-xs font-bold text-red-900">
                    Mandatory Physician Critical Value Read-Back Confirmation
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      value={readbackPhysician}
                      onChange={(e) => setReadbackPhysician(e.target.value)}
                      placeholder="Ordering / Receiving Physician Name *"
                      className="px-2.5 py-1.5 text-xs border border-red-300 rounded bg-white"
                    />
                    <input
                      type="text"
                      required
                      value={readbackValue}
                      onChange={(e) => setReadbackValue(e.target.value)}
                      placeholder="Exact Critical Value Read Back *"
                      className="px-2.5 py-1.5 text-xs border border-red-300 rounded bg-white font-mono"
                    />
                    <input
                      type="text"
                      required
                      value={readbackAction}
                      onChange={(e) => setReadbackAction(e.target.value)}
                      placeholder="Immediate Clinical Action Taken *"
                      className="px-2.5 py-1.5 text-xs border border-red-300 rounded bg-white"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setReadbackOrderId(null)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={readbackBusy}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded cursor-pointer disabled:opacity-60"
                    >
                      {readbackBusy ? 'Sealing Read-Back…' : 'Sign & Seal Physician Read-Back'}
                    </button>
                  </div>
                </form>
              )}

              {isEditing && (
                <div className="pt-3 border-t border-slate-200 space-y-2.5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      value={resultText}
                      onChange={(e) => setResultText(e.target.value)}
                      placeholder="Enter result summary (e.g. Hb 12.6 g/dL · WBC 6.4 · Plt 240)"
                      className="px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
                    />
                    <input
                      value={callbackLog}
                      onChange={(e) => setCallbackLog(e.target.value)}
                      placeholder="Critical callback read-back note (optional)"
                      className="px-3 py-2 text-xs border border-slate-200 rounded-md"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-red-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isCriticalFlag}
                        onChange={(e) => setIsCriticalFlag(e.target.checked)}
                        className="rounded border-red-300"
                      />
                      Flag as critical panic value
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingOrderId(null)}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-600 border border-slate-200 rounded-md cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || !resultText.trim()}
                        onClick={() =>
                          void patchOrder(
                            order,
                            {
                              status: 'RESULTED',
                              resultSummary: resultText.trim(),
                              isCritical: isCriticalFlag,
                              criticalCallbackLog: callbackLog.trim(),
                            },
                            isCriticalFlag
                              ? 'Critical result released & escalated.'
                              : 'Lab result released.',
                          )
                        }
                        className="px-4 py-1.5 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-md cursor-pointer disabled:opacity-50"
                      >
                        Release Result
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {labelOrder && (
        <ThermalLabelModal
          patientName={labelOrder.patientName}
          patientMrn={labelOrder.patientMrn}
          wardRoom={labelOrder.wardUnit}
          verificationCode={labelOrder.specimenId || labelOrder.orderNumber}
          initialType="SPECIMEN"
          onClose={() => setLabelOrder(null)}
          onToast={onToast}
        />
      )}
    </div>
  );
}
