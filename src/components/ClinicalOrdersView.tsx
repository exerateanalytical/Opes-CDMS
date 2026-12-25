import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Pill,
  Plus,
  RefreshCw,
  Scan,
  ShieldAlert,
  X,
} from 'lucide-react';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {apiFetch} from '../lib/api.ts';
import type {PatientRecord} from '../shared/types.ts';

interface ClinicalOrderRow {
  id: number;
  orderCode: string;
  orderType: 'LAB' | 'PHARMACY' | 'IMAGING';
  patientMrn: string;
  patientName: string;
  documentId: number | null;
  departmentCode: string;
  itemName: string;
  dosageOrSpecimen: string;
  clinicalIndication: string;
  priority: 'ROUTINE' | 'URGENT' | 'STAT';
  status: 'ORDERED' | 'IN_PROGRESS' | 'DISPENSED' | 'RESULTED' | 'CANCELLED';
  orderedByName: string;
  resultSummary: string;
  fulfilledByName: string;
  fulfilledAt: string | null;
  createdAt: string;
}

interface ClinicalOrdersViewProps {
  patients: PatientRecord[];
  activeTenantId?: number | null;
  initialTypeFilter?: 'ALL' | 'LAB' | 'PHARMACY' | 'IMAGING';
  onOpenDocument?: (docId: number) => void;
  onOpenPatient?: (mrn: string) => void;
}

export function ClinicalOrdersView({
  patients,
  activeTenantId,
  initialTypeFilter = 'ALL',
  onOpenDocument,
  onOpenPatient,
}: ClinicalOrdersViewProps) {
  const {t, dir} = useLanguage();
  const orderTypeLabel = (ot: ClinicalOrderRow['orderType']) =>
    ot === 'LAB' ? t('ord.lab') : ot === 'PHARMACY' ? t('ord.pharmacy') : t('ord.imaging');
  const orderStatusLabel = (st: ClinicalOrderRow['status']) =>
    st === 'ORDERED'
      ? t('ord.statusOrdered')
      : st === 'IN_PROGRESS'
        ? t('ord.statusInProgress')
        : st === 'DISPENSED'
          ? t('ord.statusDispensed')
          : st === 'RESULTED'
            ? t('ord.statusResulted')
            : t('ord.statusCancelled');
  const orderPriorityLabel = (pr: ClinicalOrderRow['priority']) =>
    pr === 'STAT' ? t('ord.priorityStat') : pr === 'URGENT' ? t('ord.priorityUrgent') : t('ord.priorityRoutine');
  const [orders, setOrders] = useState<ClinicalOrderRow[]>([]);
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'LAB' | 'PHARMACY' | 'IMAGING'>(initialTypeFilter);
  useEffect(() => {
    setTypeFilter(initialTypeFilter);
  }, [initialTypeFilter]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // New Order Modal
  const [newOpen, setNewOpen] = useState(false);
  const [orderType, setOrderType] = useState<'LAB' | 'PHARMACY' | 'IMAGING'>('LAB');
  const [patientMrn, setPatientMrn] = useState('');
  const [patientName, setPatientName] = useState('');
  const [itemName, setItemName] = useState('');
  const [dosageOrSpecimen, setDosageOrSpecimen] = useState('');
  const [clinicalIndication, setClinicalIndication] = useState('');
  const [priority, setPriority] = useState<'ROUTINE' | 'URGENT' | 'STAT'>('ROUTINE');

  // Result / Dispense Modal
  const [fulfillingOrder, setFulfillingOrder] = useState<ClinicalOrderRow | null>(null);
  const [resultText, setResultText] = useState('');

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{orders: ClinicalOrderRow[]}>('/api/v1/orders');
      setOrders(res.orders ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load clinical orders.');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const visibleOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (typeFilter !== 'ALL' && o.orderType !== typeFilter) return false;
        if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
        return true;
      }),
    [orders, typeFilter, statusFilter],
  );

  const selectedPatient = useMemo(
    () => patients.find((p) => p.mrn && p.mrn === patientMrn) ?? null,
    [patients, patientMrn],
  );

  const stats = useMemo(
    () => ({
      total: orders.length,
      statPending: orders.filter((o) => o.priority === 'STAT' && (o.status === 'ORDERED' || o.status === 'IN_PROGRESS'))
        .length,
      labOpen: orders.filter((o) => o.orderType === 'LAB' && (o.status === 'ORDERED' || o.status === 'IN_PROGRESS'))
        .length,
      rxOpen: orders.filter((o) => o.orderType === 'PHARMACY' && (o.status === 'ORDERED' || o.status === 'IN_PROGRESS'))
        .length,
    }),
    [orders],
  );

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/orders', {
        method: 'POST',
        body: JSON.stringify({
          orderType,
          patientMrn,
          patientName,
          itemName,
          dosageOrSpecimen,
          clinicalIndication,
          priority,
        }),
      });
      setNotice(`Placed ${priority} ${orderType} order for ${patientName}.`);
      setNewOpen(false);
      setItemName('');
      setDosageOrSpecimen('');
      setClinicalIndication('');
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create clinical order.');
    }
  };

  const handleStatusChange = async (
    order: ClinicalOrderRow,
    status: ClinicalOrderRow['status'],
    resultSummary?: string,
  ) => {
    try {
      await apiFetch(`/api/v1/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({status, ...(resultSummary !== undefined ? {resultSummary} : {})}),
      });
      setNotice(`Order ${order.orderCode} updated to ${status}.`);
      setFulfillingOrder(null);
      setResultText('');
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update order.');
    }
  };

  return (
    <div dir={dir} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F2942]">{t('ord.title')}</h2>
          <p className="text-xs text-slate-500">
            {t('ord.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOrders()}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t('adm.refresh')}</span>
          </button>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#163a5f] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('ord.newOrder')}</span>
          </button>
        </div>
      </div>

      {/* 4 Flat KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="text-xs text-slate-500">{t('ord.totalTracked')}</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0F2942] mt-1">{stats.total}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="text-xs text-slate-500">{t('ord.statPending')}</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-1">{stats.statPending}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="text-xs text-slate-500">{t('ord.openLab')}</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-blue-700 mt-1">{stats.labOpen}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="text-xs text-slate-500">{t('ord.openRx')}</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">{stats.rxOpen}</div>
        </div>
      </div>

      {error && (
        <div className="border border-red-200 bg-red-50 text-red-800 rounded-md px-4 py-2.5 text-xs">{error}</div>
      )}
      {notice && (
        <div className="border border-emerald-200 bg-emerald-50 text-emerald-900 rounded-md px-4 py-2.5 text-xs">
          {notice}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto max-w-full">
          {(['ALL', 'LAB', 'PHARMACY', 'IMAGING'] as const).map((ot) => (
            <button
              key={ot}
              type="button"
              onClick={() => setTypeFilter(ot)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer whitespace-nowrap ${
                typeFilter === ot ? 'bg-white text-[#0F2942]' : 'text-slate-600 hover:text-[#0F2942]'
              }`}
            >
              {ot === 'ALL' ? t('ord.allTypes') : orderTypeLabel(ot)}
            </button>
          ))}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-[#0F2942]"
        >
          <option value="ALL">{t('ord.allStatuses')}</option>
          <option value="ORDERED">{t('ord.statusOrdered')}</option>
          <option value="IN_PROGRESS">{t('ord.statusInProgress')}</option>
          <option value="DISPENSED">{t('ord.statusDispensed')}</option>
          <option value="RESULTED">{t('ord.statusResulted')}</option>
          <option value="CANCELLED">{t('ord.statusCancelled')}</option>
        </select>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-md p-8 text-center text-sm text-slate-500">
          {t('ord.loading')}
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-md p-8 text-center space-y-3">
          <p className="text-sm text-slate-600">{t('ord.empty')}</p>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="min-h-[40px] px-4 py-2 rounded-md bg-[#0F2942] text-white text-xs font-semibold cursor-pointer"
          >
            {t('ord.placeFirst')}
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-200">
          {visibleOrders.map((o) => {
            const TypeIcon = o.orderType === 'PHARMACY' ? Pill : o.orderType === 'IMAGING' ? Scan : FlaskConical;
            const typeColor =
              o.orderType === 'PHARMACY'
                ? 'text-emerald-600'
                : o.orderType === 'IMAGING'
                  ? 'text-violet-600'
                  : 'text-blue-600';
            return (
              <div key={o.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <TypeIcon className={`w-4 h-4 shrink-0 ${typeColor}`} />
                    <span className="font-mono font-bold text-[#0F2942]" dir="ltr">{o.orderCode}</span>
                    <span>·</span>
                    <span className="font-semibold text-slate-700">{orderTypeLabel(o.orderType)}</span>
                    <span>·</span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        o.priority === 'STAT'
                          ? 'text-red-700'
                          : o.priority === 'URGENT'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {o.priority === 'STAT' && <ShieldAlert className="w-3.5 h-3.5" />}
                      {o.priority === 'URGENT' && <AlertTriangle className="w-3.5 h-3.5" />}
                      {orderPriorityLabel(o.priority)}
                    </span>
                    <span>·</span>
                    <span className="font-semibold text-[#0F2942]">{orderStatusLabel(o.status)}</span>
                  </div>

                  <div className="text-sm font-bold text-[#0F2942]">{o.itemName}</div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <button
                      type="button"
                      onClick={() => o.patientMrn && onOpenPatient?.(o.patientMrn)}
                      className="font-semibold text-[#0F2942] hover:underline cursor-pointer"
                    >
                      {o.patientName}
                    </button>
                    {o.patientMrn && <span className="font-mono text-slate-500" dir="ltr">({o.patientMrn})</span>}
                    {o.dosageOrSpecimen && <span>· {o.dosageOrSpecimen}</span>}
                    {o.clinicalIndication && <span className="text-slate-500">· {o.clinicalIndication}</span>}
                  </div>
                  {o.resultSummary && (
                    <div className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-sm px-2.5 py-1.5 mt-1">
                      <strong>{t('ord.resultNote')}</strong> {o.resultSummary}
                      {o.fulfilledByName ? ` — ${o.fulfilledByName}` : ''}
                    </div>
                  )}
                  <div className="text-xs text-slate-400">
                    {t('ord.orderedBy', {name: o.orderedByName})} · <span dir="ltr">{new Date(o.createdAt).toLocaleString()}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {o.documentId && onOpenDocument && (
                    <button
                      type="button"
                      onClick={() => onOpenDocument(o.documentId!)}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {t('ord.linkedChart')}
                    </button>
                  )}
                  {o.status === 'ORDERED' && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(o, 'IN_PROGRESS')}
                      className="min-h-[36px] px-3 py-1.5 rounded-md border border-blue-200 bg-blue-50 text-xs font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
                    >
                      {t('ord.startProcessing')}
                    </button>
                  )}
                  {(o.status === 'ORDERED' || o.status === 'IN_PROGRESS') && (
                    <button
                      type="button"
                      onClick={() => {
                        setFulfillingOrder(o);
                        setResultText(o.resultSummary || '');
                      }}
                      className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{o.orderType === 'PHARMACY' ? t('ord.dispenseRx') : t('ord.enterResult')}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Place Order Modal */}
      {newOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-md max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F2942]">{t('ord.newOrder')}</h3>
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateOrder} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ord.category')}</span>
                  <select
                    value={orderType}
                    onChange={(e) => setOrderType(e.target.value as 'LAB' | 'PHARMACY' | 'IMAGING')}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="LAB">{t('ord.lab')}</option>
                    <option value="PHARMACY">{t('ord.pharmacy')}</option>
                    <option value="IMAGING">{t('ord.imaging')}</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ord.priority')}</span>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as 'ROUTINE' | 'URGENT' | 'STAT')}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="ROUTINE">{t('ord.priorityRoutine')}</option>
                    <option value="URGENT">{t('ord.priorityUrgent')}</option>
                    <option value="STAT">{t('ord.priorityStat')}</option>
                  </select>
                </label>
              </div>
              {patients.length > 0 && (
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ward.patientName')}</span>
                  <select
                    value={patientMrn}
                    onChange={(e) => {
                      const p = patients.find((x) => x.mrn === e.target.value);
                      if (p) {
                        setPatientMrn(p.mrn);
                        setPatientName(p.fullName);
                      } else {
                        setPatientMrn('');
                      }
                    }}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="">—</option>
                    {patients.slice(0, 60).map((p) => (
                      <option key={p.id} value={p.mrn}>
                        {p.fullName} ({p.mrn})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {selectedPatient?.allergies && (
                <div className="border border-red-200 bg-red-50 text-red-800 rounded-md px-3 py-2 text-xs flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>
                    <strong>{t('ord.allergiesAlert')}</strong> {selectedPatient.allergies}
                  </span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ward.patientName')} *</span>
                  <input
                    type="text"
                    required
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">{t('ward.patientMrn')}</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={patientMrn}
                    onChange={(e) => setPatientMrn(e.target.value)}
                    className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  {orderType === 'PHARMACY' ? `${t('ord.medName')} *` : `${t('ord.testName')} *`}
                </span>
                <input
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  {orderType === 'PHARMACY' ? t('ord.doseRoute') : t('ord.specimenView')}
                </span>
                <input
                  type="text"
                  value={dosageOrSpecimen}
                  onChange={(e) => setDosageOrSpecimen(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{t('ord.indication')}</span>
                <input
                  type="text"
                  value={clinicalIndication}
                  onChange={(e) => setClinicalIndication(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewOpen(false)}
                  className="min-h-[40px] px-4 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
                >
                  {t('form.cancel')}
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 rounded-md bg-[#0F2942] text-white text-xs font-semibold cursor-pointer"
                >
                  {t('ord.saveOrder')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Result / Dispense Modal */}
      {fulfillingOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-md max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F2942]">
                {fulfillingOrder.orderType === 'PHARMACY' ? t('ord.dispenseTitle') : t('ord.recordResultTitle')} ·{' '}
                <span dir="ltr">{fulfillingOrder.orderCode}</span>
              </h3>
              <button
                type="button"
                onClick={() => setFulfillingOrder(null)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600">
              <strong>{fulfillingOrder.itemName}</strong> · {fulfillingOrder.patientName}
            </div>
            <textarea
              rows={4}
              value={resultText}
              onChange={(e) => setResultText(e.target.value)}
              className="w-full rounded-md border border-slate-300 p-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFulfillingOrder(null)}
                className="min-h-[40px] px-4 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
              >
                {t('form.cancel')}
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleStatusChange(
                    fulfillingOrder,
                    fulfillingOrder.orderType === 'PHARMACY' ? 'DISPENSED' : 'RESULTED',
                    resultText,
                  )
                }
                className="min-h-[40px] px-4 py-2 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
              >
                {fulfillingOrder.orderType === 'PHARMACY' ? t('ord.confirmDispensed') : t('ord.publishResult')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
