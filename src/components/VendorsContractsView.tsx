import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Building2,
  FilePlus2,
  FileSignature,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {HighlightText} from '../lib/search-utils.tsx';
import type {ContractRecord, VendorRecord} from '../shared/types.ts';

interface VendorsContractsViewProps {
  onOpenTemplateByCode: (code: string, prefillData?: Record<string, unknown>) => void;
  onToast: (msg: string) => void;
}

const EMPTY_VENDOR = {
  code: '',
  name: '',
  category: 'MEDICAL_SUPPLIES',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  taxId: '',
  paymentTerms: 'Net 30',
  status: 'ACTIVE' as VendorRecord['status'],
  rating: 4,
  contractExpiryDate: '',
  notes: '',
};

const EMPTY_CONTRACT = {
  contractCode: '',
  title: '',
  vendorId: null as number | null,
  vendorName: '',
  category: 'SUPPLY',
  departmentCode: 'FIN',
  valueAmount: '',
  currency: 'USD',
  startDate: new Date().toISOString().slice(0, 10),
  endDate: '',
  renewalNoticeDays: 60,
  autoRenew: false,
  status: 'ACTIVE' as ContractRecord['status'],
  ownerName: '',
  notes: '',
};

function daysUntil(dateStr: string): number | null {
  if (!dateStr) return null;
  const end = new Date(`${dateStr}T00:00:00`).getTime();
  if (Number.isNaN(end)) return null;
  return Math.ceil((end - new Date().setHours(0, 0, 0, 0)) / 86400000);
}

export function VendorsContractsView({onOpenTemplateByCode, onToast}: VendorsContractsViewProps) {
  const {t} = useLanguage();
  const [tab, setTab] = useState<'contracts' | 'vendors'>('contracts');
  const [vendors, setVendors] = useState<VendorRecord[]>([]);
  const [contracts, setContracts] = useState<ContractRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [vendorModalOpen, setVendorModalOpen] = useState(false);
  const [editingVendorId, setEditingVendorId] = useState<number | null>(null);
  const [vendorForm, setVendorForm] = useState(EMPTY_VENDOR);

  const [contractModalOpen, setContractModalOpen] = useState(false);
  const [editingContractId, setEditingContractId] = useState<number | null>(null);
  const [contractForm, setContractForm] = useState(EMPTY_CONTRACT);
  const [saving, setSaving] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const [searching, setSearching] = useState(false);

  const loadAll = useCallback(async (q = '') => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    if (q.trim()) setSearching(true);
    else setLoading(true);
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
      const [vRes, cRes] = await Promise.all([
        authFetch(`/api/v1/vendors${qs}`, {signal: controller.signal}),
        authFetch(`/api/v1/contracts${qs}`, {signal: controller.signal}),
      ]);
      if (vRes.ok && !controller.signal.aborted) {
        const vd = (await vRes.json()) as {vendors: VendorRecord[]};
        setVendors(vd.vendors ?? []);
      }
      if (cRes.ok && !controller.signal.aborted) {
        const cd = (await cRes.json()) as {contracts: ContractRecord[]};
        setContracts(cd.contracts ?? []);
      }
    } catch {
      // ignore abort
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        setSearching(false);
      }
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll(query);
    }, query.trim() ? 130 : 0);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [loadAll, query]);

  const filteredContracts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contracts.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (!q) return true;
      return `${c.contractCode} ${c.title} ${c.vendorName} ${c.category} ${c.departmentCode}`.toLowerCase().includes(q);
    });
  }, [contracts, query, statusFilter]);

  const filteredVendors = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vendors.filter((v) => {
      if (!q) return true;
      return `${v.code} ${v.name} ${v.category} ${v.contactName} ${v.contactEmail}`.toLowerCase().includes(q);
    });
  }, [vendors, query]);

  const saveVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingVendorId ? `/api/v1/vendors/${editingVendorId}` : '/api/v1/vendors';
      const res = await authFetch(url, {
        method: editingVendorId ? 'PUT' : 'POST',
        body: JSON.stringify(vendorForm),
      });
      if (!res.ok) throw new Error('Unable to save vendor');
      setVendorModalOpen(false);
      setEditingVendorId(null);
      setVendorForm(EMPTY_VENDOR);
      await loadAll();
      onToast(editingVendorId ? 'Vendor updated.' : 'Vendor added to directory.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const removeVendor = async (id: number) => {
    const res = await authFetch(`/api/v1/vendors/${id}`, {method: 'DELETE'});
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || 'Unable to remove vendor.');
      return;
    }
    await loadAll();
    onToast('Vendor removed.');
  };

  const saveContract = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingContractId ? `/api/v1/contracts/${editingContractId}` : '/api/v1/contracts';
      const res = await authFetch(url, {
        method: editingContractId ? 'PUT' : 'POST',
        body: JSON.stringify(contractForm),
      });
      if (!res.ok) throw new Error('Unable to save contract');
      setContractModalOpen(false);
      setEditingContractId(null);
      setContractForm(EMPTY_CONTRACT);
      await loadAll();
      onToast(editingContractId ? 'Contract updated.' : 'Contract registered for renewal tracking.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const removeContract = async (id: number) => {
    const res = await authFetch(`/api/v1/contracts/${id}`, {method: 'DELETE'});
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      onToast(d.error || 'Unable to delete contract.');
      return;
    }
    await loadAll();
    onToast('Contract deleted.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-navy">{t('wsx.vendorsTitle')}</h1>
          <p className="text-xs text-slate-600 mt-1">
            Central directory of approved suppliers, SLAs, supply agreements, and automatic renewal expiry alerts.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => onOpenTemplateByCode('PRO-PO-101')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-navy" />
            New PO
          </button>
          <button
            type="button"
            onClick={() => {
              if (tab === 'vendors') {
                setEditingVendorId(null);
                setVendorForm(EMPTY_VENDOR);
                setVendorModalOpen(true);
              } else {
                setEditingContractId(null);
                setContractForm(EMPTY_CONTRACT);
                setContractModalOpen(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-white" />
            {tab === 'vendors' ? 'Add Vendor' : 'Add Contract'}
          </button>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-1 gap-1 self-start">
          <button
            type="button"
            onClick={() => setTab('contracts')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              tab === 'contracts' ? 'bg-navy text-white' : 'text-navy hover:bg-slate-200/70'
            }`}
          >
            <FileSignature className={`w-3.5 h-3.5 ${tab === 'contracts' ? 'text-white' : 'text-navy'}`} />
            Contracts &amp; Renewals ({contracts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('vendors')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              tab === 'vendors' ? 'bg-navy text-white' : 'text-navy hover:bg-slate-200/70'
            }`}
          >
            <Building2 className={`w-3.5 h-3.5 ${tab === 'vendors' ? 'text-white' : 'text-navy'}`} />
            Vendors ({vendors.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-navy absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setQuery('');
              }}
              placeholder={tab === 'vendors' ? 'Live search vendors…' : 'Live search contracts…'}
              autoComplete="off"
              className="pl-8 pr-14 py-1.5 rounded-md border border-slate-300 text-xs bg-white focus:border-navy focus:outline-none w-56"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {searching && <Loader2 className="w-3.5 h-3.5 text-navy animate-spin" />}
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="p-0.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-navy cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          {tab === 'contracts' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-navy focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="EXPIRING_SOON">Expiring Soon</option>
              <option value="EXPIRED">Expired</option>
              <option value="DRAFT">Draft</option>
            </select>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-md border border-slate-200 bg-white overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500 inline-flex items-center justify-center gap-2 w-full">
            <Loader2 className="w-4 h-4 animate-spin text-navy" />
            Loading directory…
          </div>
        ) : tab === 'contracts' ? (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-white text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-3">Contract</th>
                <th className="py-2.5 px-3">Vendor</th>
                <th className="py-2.5 px-3">Category / Dept</th>
                <th className="py-2.5 px-3">Value</th>
                <th className="py-2.5 px-3">End Date</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredContracts.map((c) => {
                const d = daysUntil(c.endDate);
                return (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-navy">
                        <HighlightText text={c.title} query={query} />
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        <HighlightText text={c.contractCode} query={query} />
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      <HighlightText text={c.vendorName || '—'} query={query} />
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-600">
                      {c.category} · {c.departmentCode}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-800">
                      {c.valueAmount ? `${c.currency} ${c.valueAmount}` : '—'}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums">
                      <div>{c.endDate || '—'}</div>
                      {d !== null && (
                        <div className={`text-xs ${d < 0 ? 'text-red-700 font-bold' : d <= 60 ? 'text-amber-700 font-semibold' : 'text-slate-400'}`}>
                          {d < 0 ? `${Math.abs(d)}d overdue` : `${d}d remaining`}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-xs font-bold border ${
                          c.status === 'EXPIRED'
                            ? 'bg-red-50 border-red-200 text-red-800'
                            : c.status === 'EXPIRING_SOON'
                              ? 'bg-amber-50 border-amber-200 text-amber-900'
                              : 'bg-slate-50 border-slate-200 text-navy'
                        }`}
                      >
                        {c.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenTemplateByCode('ADM-CON-101', {
                            org_ref_no: c.contractCode,
                            org_date: new Date().toISOString().slice(0, 10),
                            org_department: c.departmentCode,
                            org_currency: c.currency || 'USD',
                            contract_title: c.title,
                            vendor_name: c.vendorName,
                            contract_value: c.valueAmount,
                            start_date: c.startDate,
                            end_date: c.endDate,
                            notice_days: String(c.renewalNoticeDays || 60),
                            auto_renew: c.autoRenew
                              ? 'Yes — 1-Year Evergreen'
                              : 'No — Explicit Renewal Required',
                          })
                        }
                        className="px-2 py-1 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                      >
                        Draft Form
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingContractId(c.id);
                          setContractForm({
                            contractCode: c.contractCode,
                            title: c.title,
                            vendorId: c.vendorId,
                            vendorName: c.vendorName,
                            category: c.category,
                            departmentCode: c.departmentCode,
                            valueAmount: c.valueAmount,
                            currency: c.currency,
                            startDate: c.startDate,
                            endDate: c.endDate,
                            renewalNoticeDays: c.renewalNoticeDays,
                            autoRenew: c.autoRenew,
                            status: c.status,
                            ownerName: c.ownerName,
                            notes: c.notes,
                          });
                          setContractModalOpen(true);
                        }}
                        className="p-1.5 rounded-md bg-navy text-white hover:bg-navy-hover cursor-pointer"
                        aria-label="Edit contract"
                      >
                        <Pencil className="w-3 h-3 text-white" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeContract(c.id)}
                        className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:text-red-700 cursor-pointer"
                        aria-label="Delete contract"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-white text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-3">Supplier</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Primary Contact</th>
                <th className="py-2.5 px-3">Terms</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredVendors.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-navy">
                      <HighlightText text={v.name} query={query} />
                    </div>
                    <div className="font-mono text-xs text-slate-500">
                      <HighlightText text={v.code} query={query} />
                      {v.taxId ? ` · Tax ${v.taxId}` : ''}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-xs font-mono text-slate-600">{v.category.replace('_', ' ')}</td>
                  <td className="py-2.5 px-3 text-slate-700">
                    <div>{v.contactName || '—'}</div>
                    <div className="text-xs text-slate-500">{v.contactEmail || v.contactPhone}</div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">{v.paymentTerms}</td>
                  <td className="py-2.5 px-3">
                    <span className="inline-block rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-bold text-navy">
                      {v.status} · {v.rating}/5
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                    <button
                      type="button"
                      onClick={() => {
                        const contactLine = [v.contactName, v.contactPhone, v.contactEmail]
                          .filter(Boolean)
                          .join(' · ');
                        const isPharma = v.category === 'PHARMACEUTICAL';
                        onOpenTemplateByCode(isPharma ? 'PHARM-ORD-101' : 'PRO-PO-101', {
                          org_date: new Date().toISOString().slice(0, 10),
                          org_department: isPharma ? 'Pharmacy & Therapeutics' : 'Supply Chain & Procurement',
                          vendor_name: v.name,
                          supplier_name: v.name,
                          vendor_code: v.taxId ? `${v.code} / ${v.taxId}` : v.code,
                          vendor_contact: contactLine,
                          payment_terms: v.paymentTerms || 'Net 30',
                        });
                      }}
                      className="px-2 py-1 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                    >
                      {v.category === 'PHARMACEUTICAL' ? 'Drug Order' : 'Draft PO'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingVendorId(v.id);
                        setVendorForm({
                          code: v.code,
                          name: v.name,
                          category: v.category,
                          contactName: v.contactName,
                          contactEmail: v.contactEmail,
                          contactPhone: v.contactPhone,
                          taxId: v.taxId,
                          paymentTerms: v.paymentTerms,
                          status: v.status,
                          rating: v.rating,
                          contractExpiryDate: v.contractExpiryDate,
                          notes: v.notes,
                        });
                        setVendorModalOpen(true);
                      }}
                      className="p-1.5 rounded-md bg-navy text-white hover:bg-navy-hover cursor-pointer"
                      aria-label="Edit vendor"
                    >
                      <Pencil className="w-3 h-3 text-white" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeVendor(v.id)}
                      className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:text-red-700 cursor-pointer"
                      aria-label="Delete vendor"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Vendor Modal */}
      {vendorModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={saveVendor} className="w-full max-w-lg rounded-md bg-white border border-slate-200 p-5 space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-sm font-bold text-navy">{editingVendorId ? 'Edit Vendor' : 'Add Approved Vendor'}</h2>
              <button type="button" onClick={() => setVendorModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1"><span className="font-medium text-slate-700">Vendor Code *</span><input required value={vendorForm.code} onChange={(e) => setVendorForm({...vendorForm, code: e.target.value})} placeholder="VND-PHM-09" className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">Category</span><select value={vendorForm.category} onChange={(e) => setVendorForm({...vendorForm, category: e.target.value})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 bg-white"><option value="PHARMACEUTICAL">Pharmaceutical</option><option value="MEDICAL_SUPPLIES">Medical Supplies</option><option value="EQUIPMENT">Equipment / Biomed</option><option value="FACILITIES">Facilities</option><option value="IT_SOFTWARE">IT / Software</option><option value="SERVICES">Services</option></select></label>
              <label className="sm:col-span-2 space-y-1"><span className="font-medium text-slate-700">Legal Name *</span><input required value={vendorForm.name} onChange={(e) => setVendorForm({...vendorForm, name: e.target.value})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">Contact Person</span><input value={vendorForm.contactName} onChange={(e) => setVendorForm({...vendorForm, contactName: e.target.value})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">Email</span><input type="email" value={vendorForm.contactEmail} onChange={(e) => setVendorForm({...vendorForm, contactEmail: e.target.value})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">Phone</span><input value={vendorForm.contactPhone} onChange={(e) => setVendorForm({...vendorForm, contactPhone: e.target.value})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">Payment Terms</span><input value={vendorForm.paymentTerms} onChange={(e) => setVendorForm({...vendorForm, paymentTerms: e.target.value})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">Status</span><select value={vendorForm.status} onChange={(e) => setVendorForm({...vendorForm, status: e.target.value as VendorRecord['status']})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 bg-white"><option value="ACTIVE">Active</option><option value="PREFERRED">Preferred</option><option value="PROBATION">Probation</option><option value="INACTIVE">Inactive</option></select></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">Rating (1–5)</span><input type="number" min={1} max={5} value={vendorForm.rating} onChange={(e) => setVendorForm({...vendorForm, rating: Number(e.target.value)})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="sm:col-span-2 space-y-1"><span className="font-medium text-slate-700">Notes</span><textarea rows={2} value={vendorForm.notes} onChange={(e) => setVendorForm({...vendorForm, notes: e.target.value})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setVendorModalOpen(false)} className="px-3 py-1.5 rounded-md border border-slate-300 text-xs cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer">{saving ? 'Saving…' : 'Save Vendor'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Contract Modal */}
      {contractModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={saveContract} className="w-full max-w-lg rounded-md bg-white border border-slate-200 p-5 space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-sm font-bold text-navy">{editingContractId ? 'Edit Contract' : 'Register Contract / SLA'}</h2>
              <button type="button" onClick={() => setContractModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1"><span className="font-medium text-slate-700">Contract Code *</span><input required value={contractForm.contractCode} onChange={(e) => setContractForm({...contractForm, contractCode: e.target.value})} placeholder="CON-2026-007" className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">Category</span><select value={contractForm.category} onChange={(e) => setContractForm({...contractForm, category: e.target.value})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 bg-white"><option value="SUPPLY">Supply</option><option value="PHARMACEUTICAL">Pharmaceutical</option><option value="SLA">SLA</option><option value="NDA">NDA</option><option value="EMPLOYMENT">Employment</option><option value="LEASE">Lease</option><option value="SERVICE">Service</option></select></label>
              <label className="sm:col-span-2 space-y-1"><span className="font-medium text-slate-700">Title *</span><input required value={contractForm.title} onChange={(e) => setContractForm({...contractForm, title: e.target.value})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">Vendor Name</span><input value={contractForm.vendorName} onChange={(e) => setContractForm({...contractForm, vendorName: e.target.value})} list="ops-vendors-list" className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /><datalist id="ops-vendors-list">{vendors.map((v) => <option key={v.id} value={v.name} />)}</datalist></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">Department</span><input value={contractForm.departmentCode} onChange={(e) => setContractForm({...contractForm, departmentCode: e.target.value})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">Value Amount</span><input value={contractForm.valueAmount} onChange={(e) => setContractForm({...contractForm, valueAmount: e.target.value})} placeholder="125,000" className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">Currency</span><input value={contractForm.currency} onChange={(e) => setContractForm({...contractForm, currency: e.target.value})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">Start Date</span><input type="date" value={contractForm.startDate} onChange={(e) => setContractForm({...contractForm, startDate: e.target.value})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">End / Renewal Date *</span><input required type="date" value={contractForm.endDate} onChange={(e) => setContractForm({...contractForm, endDate: e.target.value})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="space-y-1"><span className="font-medium text-slate-700">Notice Days</span><input type="number" min={7} max={365} value={contractForm.renewalNoticeDays} onChange={(e) => setContractForm({...contractForm, renewalNoticeDays: Number(e.target.value)})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
              <label className="flex items-center gap-2 pt-2 sm:pt-5"><input type="checkbox" checked={contractForm.autoRenew} onChange={(e) => setContractForm({...contractForm, autoRenew: e.target.checked})} /><span>Auto-renew clause</span></label>
              <label className="sm:col-span-2 space-y-1"><span className="font-medium text-slate-700">Notes</span><textarea rows={2} value={contractForm.notes} onChange={(e) => setContractForm({...contractForm, notes: e.target.value})} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5" /></label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setContractModalOpen(false)} className="px-3 py-1.5 rounded-md border border-slate-300 text-xs cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer">{saving ? 'Saving…' : 'Save Contract'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
