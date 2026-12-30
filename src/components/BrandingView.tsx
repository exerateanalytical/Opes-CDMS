import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useEffect, useRef, useState} from 'react';
import {Building2, Check, PenTool, RotateCcw, Sparkles, Trash2, Upload} from 'lucide-react';
import {apiFetch} from '../lib/api.ts';
import {
  PAPER_SIZE_LIST,
  PAPER_SIZE_SPECS,
  type HospitalBranding,
} from '../shared/types.ts';
import {DEFAULT_BRANDING, DEFAULT_LOGO_URL} from '../shared/types.ts';
import {OPES_BRAND_ASSETS} from './OpesBrandMark.tsx';
import {ClinicalQrCode} from './ClinicalQrCode.tsx';
import {DocumentTypeIcon} from './DocumentTypeIcon.tsx';
import {HospitalSeal} from './HospitalSeal.tsx';
import {HospitalSealStudio} from './HospitalSealStudio.tsx';
import {
  OPES_LOGO_SPECS,
  OPES_SEAL_SPECS,
  OpesBrandLockup,
  OpesLogoMark,
  OpesOfficialSeal,
} from './OpesBrandMark.tsx';
import {SignaturePadModal} from './SignaturePadModal.tsx';

interface BrandingViewProps {
  branding: HospitalBranding;
  onSave: (next: HospitalBranding) => Promise<void>;
  canEdit?: boolean;
  embedded?: boolean;
}

const LAYOUT_OPTIONS: Array<{value: HospitalBranding['headerLayout']; label: string; desc: string}> = [
  {value: 'CLASSIC', label: 'Classic', desc: 'Logo left, full contact center, QR right'},
  {value: 'CENTERED', label: 'Centered', desc: 'Formal crest, contact & title centered'},
  {value: 'MINIMAL', label: 'Minimal', desc: 'Compact letterhead with full details'},
];

async function resizeImageToDataUrl(file: File, maxDim = 500): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function BrandingView({branding, onSave, canEdit = true, embedded = false}: BrandingViewProps) {
  const {t} = useLanguage();
  const [draft, setDraft] = useState<HospitalBranding>(branding);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sigPadOpen, setSigPadOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<'CERTIFICATE' | 'LETTERHEAD'>('CERTIFICATE');
  const [campuses, setCampuses] = useState<Array<{id: number; name: string; slug: string; isPrimary: boolean}>>([]);
  const [customCampusIds, setCustomCampusIds] = useState<Set<number>>(new Set());
  const [selectedTenantId, setSelectedTenantId] = useState<number | null>(null);
  const [loadingCampus, setLoadingCampus] = useState(false);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const certLogoInputRef = useRef<HTMLInputElement | null>(null);
  const watermarkInputRef = useRef<HTMLInputElement | null>(null);
  const signatureInputRef = useRef<HTMLInputElement | null>(null);
  const stampInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (selectedTenantId === null) {
      setDraft(branding);
    }
  }, [branding, selectedTenantId]);

  useEffect(() => {
    if (!canEdit) return;
    let cancelled = false;
    void (async () => {
      try {
        const [instRes, slugsRes] = await Promise.all([
          apiFetch<{institutions?: Array<{id: number; name: string; slug: string; isPrimary: boolean}>}>(
            '/api/v1/admin/institutions',
          ).catch(() => ({institutions: []})),
          apiFetch<{profiles?: Array<{tenantId: number | null}>}>('/api/v1/branding/campuses').catch(() => ({
            profiles: [],
          })),
        ]);
        if (cancelled) return;
        setCampuses(instRes.institutions || []);
        const ids = new Set<number>();
        for (const p of slugsRes.profiles || []) {
          if (p.tenantId) ids.add(p.tenantId);
        }
        setCustomCampusIds(ids);
      } catch {
        // Non-admin or unavailable silently stays on global branding
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [canEdit]);

  const handleSelectCampus = async (tenantId: number | null) => {
    setSelectedTenantId(tenantId);
    setSavedNotice(false);
    setError(null);
    if (tenantId === null) {
      setDraft(branding);
      return;
    }
    setLoadingCampus(true);
    try {
      const res = await apiFetch<{branding: HospitalBranding}>(`/api/v1/branding?tenantId=${tenantId}`);
      setDraft(res.branding);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load campus branding.');
    } finally {
      setLoadingCampus(false);
    }
  };

  const handleResetCampusOverride = async () => {
    if (selectedTenantId === null) return;
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/branding/campuses/${selectedTenantId}`, {method: 'DELETE'});
      setCustomCampusIds((prev) => {
        const next = new Set(prev);
        next.delete(selectedTenantId);
        return next;
      });
      setDraft(branding);
      setSavedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset campus branding.');
    } finally {
      setSaving(false);
    }
  };

  const update = <K extends keyof HospitalBranding>(key: K, value: HospitalBranding[K]) => {
    setDraft((prev) => ({...prev, [key]: value}));
    setSavedNotice(false);
    setError(null);
  };

  const handleAssetUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logoDataUrl' | 'certificateLogoDataUrl' | 'watermarkDataUrl' | 'signatureDataUrl' | 'stampDataUrl',
    maxDim: number,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a PNG, JPG, SVG, or WebP image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Uploaded image must be smaller than 4 MB.');
      return;
    }
    try {
      const dataUrl = await resizeImageToDataUrl(file, maxDim);
      update(field, dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.hospitalName.trim()) {
      setError('Hospital name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (selectedTenantId === null) {
        await onSave(draft);
      } else {
        await apiFetch(`/api/v1/branding?tenantId=${selectedTenantId}`, {
          method: 'PUT',
          body: JSON.stringify(draft),
        });
        setCustomCampusIds((prev) => new Set(prev).add(selectedTenantId));
      }
      setSavedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save branding settings.');
    } finally {
      setSaving(false);
    }
  };

  const watermarkSrc = draft.watermarkDataUrl || draft.logoDataUrl || OPES_BRAND_ASSETS.sealStampUrl;
  const contactLine = [
    draft.phone ? `Tel: ${draft.phone}` : '',
    draft.emergencyPhone ? `24h Emergency: ${draft.emergencyPhone}` : '',
    draft.email,
    draft.website,
  ]
    .filter(Boolean)
    .join(' · ');
  const authLine = [
    draft.licenseNumber ? `License No.: ${draft.licenseNumber}` : '',
    draft.authorizationNumber ? `Auth. No.: ${draft.authorizationNumber}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const isA5 = draft.defaultPaperSize === 'A5';
  const certLogoSrc = draft.certificateLogoDataUrl || draft.logoDataUrl;

  const saveDraftNow = async () => {
    if (!draft.hospitalName.trim()) {
      setError('Hospital name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (selectedTenantId === null) {
        await onSave(draft);
      } else {
        await apiFetch(`/api/v1/branding?tenantId=${selectedTenantId}`, {
          method: 'PUT',
          body: JSON.stringify(draft),
        });
        setCustomCampusIds((prev) => new Set(prev).add(selectedTenantId));
      }
      setSavedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save branding settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={embedded ? 'w-full' : 'w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6'}>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-navy tracking-tight">
            {t('wsx.brandingTitle')}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Upload your hospital logo, custom watermark seal, authorized signature, and official stamp—plus contact details and authorization numbers shown on every A4/A5 document.
          </p>
        </div>
        <button
          type="button"
          disabled={!canEdit}
          onClick={() => {
            setDraft(DEFAULT_BRANDING);
            setSavedNotice(false);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5 text-navy" />
          Reset to Defaults
        </button>
      </div>

      {!canEdit && (
        <div className="mt-5 rounded-md border border-slate-300 bg-slate-50 px-4 py-3 text-xs text-navy">
          <strong>Read-only view:</strong> Only Hospital Administrators can modify institutional letterhead, watermarks, stamps, or default branding settings.
        </div>
      )}

      {canEdit && campuses.length > 0 && (
        <div className="mt-5 rounded-md border border-slate-200 bg-slate-50/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Building2 className="w-4 h-4 text-navy shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-navy">Per-Campus Branding &amp; Seal Profile</div>
              <div className="text-[11px] text-slate-600">
                {selectedTenantId === null
                  ? 'Editing Global Default letterhead used by all campuses without an override.'
                  : customCampusIds.has(selectedTenantId)
                    ? 'This campus uses its own custom logo, crest, colors, and Hospital Seal Studio stamp.'
                    : 'Currently inheriting Global Default — save changes to assign a unique profile to this campus.'}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={selectedTenantId === null ? '' : String(selectedTenantId)}
              onChange={(e) => {
                const v = e.target.value;
                void handleSelectCampus(v ? Number(v) : null);
              }}
              disabled={loadingCampus}
              className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:border-navy focus:outline-none"
            >
              <option value="">Global Default Letterhead</option>
              {campuses.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name} {customCampusIds.has(c.id) ? '(Custom)' : '(Global)'}
                </option>
              ))}
            </select>
            {selectedTenantId !== null && customCampusIds.has(selectedTenantId) && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleResetCampusOverride()}
                className="h-9 px-3 rounded-md border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                Use Global Default
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Settings Form */}
        <form onSubmit={(e) => void handleSubmit(e)} className="xl:col-span-6 bg-white border border-slate-200 rounded-md p-6 space-y-6">
          <fieldset disabled={!canEdit} className="space-y-6 border-0 p-0 m-0 min-w-0">
          {/* Logo & Dedicated Watermark Uploads */}
          <section className="space-y-4 pb-5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-navy">{t('wsx.brandingLogo')}</h2>

            {/* Logo */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="p-2 border border-slate-200 rounded-md bg-slate-50">
                <HospitalSeal size={64} src={draft.logoDataUrl} alt="Hospital letterhead logo" />
              </div>
              <div className="space-y-1.5 flex-1 min-w-[200px]">
                <div className="text-xs font-semibold text-slate-800">Letterhead Logo</div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleAssetUpload(e, 'logoDataUrl', 400)}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-navy" />
                    Upload Logo
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => update('logoDataUrl', DEFAULT_LOGO_URL)}
                    className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    Use OPES CDMS Seal
                  </button>
                </div>
              </div>
            </div>

            {/* Dedicated Certificate Logo / Crest */}
            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100">
              <div className="p-2 border border-slate-200 rounded-md bg-slate-50">
                <HospitalSeal size={64} src={certLogoSrc} alt="Certificate crest logo" />
              </div>
              <div className="space-y-1.5 flex-1 min-w-[200px]">
                <div className="text-xs font-semibold text-slate-800">
                  Dedicated Certificate Crest / Logo
                  <span className="font-normal text-slate-500 ml-1.5">
                    {draft.certificateLogoDataUrl ? '(Custom certificate crest)' : '(Using letterhead logo)'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Optional formal crest or coat-of-arms displayed exclusively at the top of engraved hospital certificates.
                </p>
                <input
                  ref={certLogoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleAssetUpload(e, 'certificateLogoDataUrl', 500)}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => certLogoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5 text-navy" />
                    Upload Certificate Logo
                  </button>
                  {draft.certificateLogoDataUrl && (
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => update('certificateLogoDataUrl', '')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-slate-700" />
                      Use Letterhead Logo
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Dedicated Watermark Image */}
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <div className="w-[82px] h-[82px] p-2 border border-dashed border-slate-300 rounded-md bg-slate-50 flex items-center justify-center">
                {watermarkSrc && (
                  <img
                    src={watermarkSrc}
                    alt="Active watermark seal"
                    className="w-16 h-16 object-contain rounded-full"
                    style={{opacity: Math.max(draft.watermarkOpacity / 100, 0.25)}}
                  />
                )}
              </div>
              <div className="space-y-1.5 flex-1 min-w-[200px]">
                <div className="text-xs font-semibold text-slate-800">
                  Custom Watermark Image
                  <span className="font-normal text-slate-500 ml-1.5">
                    {draft.watermarkDataUrl ? '(Custom uploaded)' : '(Using letterhead logo)'}
                  </span>
                </div>
                <input
                  ref={watermarkInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleAssetUpload(e, 'watermarkDataUrl', 600)}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => watermarkInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-navy" />
                    Upload Watermark
                  </button>
                  {draft.watermarkDataUrl && (
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => update('watermarkDataUrl', '')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-45 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-slate-700" />
                      Use Logo Instead
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Watermark Enable & Opacity */}
            <div className="pt-2 space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-700">Show Watermark Seal on Forms</div>
                  <div className="text-xs text-slate-500">
                    Appears subtly centered behind every clinical sheet in preview and print.
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={draft.watermarkEnabled}
                    onChange={(e) => update('watermarkEnabled', e.target.checked)}
                    className="w-4 h-4 accent-navy"
                  />
                  Enabled
                </label>
              </div>
              {draft.watermarkEnabled && (
                <div className="flex items-center gap-4">
                  <span className="text-xs text-slate-600 whitespace-nowrap">Watermark Opacity</span>
                  <input
                    type="range"
                    min={2}
                    max={25}
                    step={1}
                    value={draft.watermarkOpacity}
                    onChange={(e) => update('watermarkOpacity', Number(e.target.value))}
                    className="flex-1 accent-navy"
                  />
                  <span className="text-xs font-mono tabular-nums text-navy w-10 text-right">
                    {draft.watermarkOpacity}%
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Authorized Signature & Official Stamp */}
          <section className="space-y-4 pb-5 border-b border-slate-200">
            <div>
              <h2 className="text-sm font-bold text-navy">{t('wsx.brandingSig')}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload a transparent PNG of your Medical Director&apos;s signature and official hospital ink stamp to display in the authorization block of forms.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Signature Upload */}
              <div className="border border-slate-200 rounded-md p-3 space-y-2.5 bg-slate-50/60">
                <div className="text-xs font-semibold text-slate-800">Authorized Signature Image</div>
                <div className="h-16 bg-white border border-dashed border-slate-300 rounded-md flex items-center justify-center p-2">
                  {draft.signatureDataUrl ? (
                    <img
                      src={draft.signatureDataUrl}
                      alt="Authorized signature"
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">No signature uploaded</span>
                  )}
                </div>
                <input
                  ref={signatureInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleAssetUpload(e, 'signatureDataUrl', 500)}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setSigPadOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    <PenTool className="w-3 h-3 text-navy" />
                    Draw
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => signatureInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    <Upload className="w-3 h-3 text-navy" />
                    Upload
                  </button>
                  {draft.signatureDataUrl && (
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => update('signatureDataUrl', '')}
                      className="px-2.5 py-1.5 rounded-md border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-45 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {/* Stamp Upload */}
              <div className="border border-slate-200 rounded-md p-3 space-y-2.5 bg-slate-50/60">
                <div className="text-xs font-semibold text-slate-800">Official Hospital Stamp</div>
                <div className="h-16 bg-white border border-dashed border-slate-300 rounded-md flex items-center justify-center p-2">
                  {draft.stampDataUrl ? (
                    <img
                      src={draft.stampDataUrl}
                      alt="Official hospital stamp"
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">No stamp uploaded</span>
                  )}
                </div>
                <input
                  ref={stampInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleAssetUpload(e, 'stampDataUrl', 400)}
                  className="hidden"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => stampInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    <Upload className="w-3 h-3 text-navy" />
                    Upload
                  </button>
                  {draft.stampDataUrl && (
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => update('stampDataUrl', '')}
                      className="px-2.5 py-1.5 rounded-md border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-45 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Signatory Name &amp; Credentials</label>
                <input
                  type="text"
                  value={draft.signatureName}
                  onChange={(e) => update('signatureName', e.target.value)}
                  placeholder="e.g., Dr. Grace Osei, MD"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Signatory Title / Office</label>
                <input
                  type="text"
                  value={draft.signatureTitle}
                  onChange={(e) => update('signatureTitle', e.target.value)}
                  placeholder="Medical Director / Authorized Signatory"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Identity, Contact & Authorization Details */}
          <section className="space-y-4 pb-5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-navy">{t('wsx.brandingContact')}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Hospital Name *</label>
                <input
                  type="text"
                  required
                  value={draft.hospitalName}
                  onChange={(e) => update('hospitalName', e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tagline / Motto</label>
                <input
                  type="text"
                  value={draft.tagline}
                  onChange={(e) => update('tagline', e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Physical Address</label>
                <input
                  type="text"
                  value={draft.address}
                  onChange={(e) => update('address', e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Main Phone</label>
                <input
                  type="text"
                  value={draft.phone}
                  onChange={(e) => update('phone', e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">24h Emergency Hotline</label>
                <input
                  type="text"
                  value={draft.emergencyPhone}
                  onChange={(e) => update('emergencyPhone', e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Records Email</label>
                <input
                  type="email"
                  value={draft.email}
                  onChange={(e) => update('email', e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Website</label>
                <input
                  type="text"
                  value={draft.website}
                  onChange={(e) => update('website', e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-navy focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Facility License / Accreditation No.</label>
                <input
                  type="text"
                  value={draft.licenseNumber}
                  onChange={(e) => update('licenseNumber', e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-navy focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Authorization / Permit Number</label>
                <input
                  type="text"
                  value={draft.authorizationNumber}
                  onChange={(e) => update('authorizationNumber', e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-navy focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2 pt-3 mt-1 border-t border-slate-100">
                <div className="text-xs font-bold uppercase tracking-wide text-navy mb-2">
                  Public Health Hierarchy (Auto-Fills Official Register Cover Sheets)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Regional Delegation</label>
                    <input
                      type="text"
                      value={draft.regionalDelegation ?? ''}
                      onChange={(e) => update('regionalDelegation', e.target.value)}
                      placeholder="e.g., Centre / Littoral"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-navy focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Health District</label>
                    <input
                      type="text"
                      value={draft.healthDistrict ?? ''}
                      onChange={(e) => update('healthDistrict', e.target.value)}
                      placeholder="e.g., Biyem-Assi"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-navy focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Health Area</label>
                    <input
                      type="text"
                      value={draft.healthArea ?? ''}
                      onChange={(e) => update('healthArea', e.target.value)}
                      placeholder="e.g., Melen"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-navy focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Facility Category</label>
                    <select
                      value={draft.facilityCategory ?? ''}
                      onChange={(e) => update('facilityCategory', e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs bg-white focus:border-navy focus:outline-none"
                    >
                      <option value="">Not set</option>
                      <optgroup label="Hospitals & Clinics">
                        <option value="General Hospital">General Hospital</option>
                        <option value="District / Regional Hospital">District / Regional Hospital</option>
                        <option value="Teaching Hospital Network">Teaching Hospital Network</option>
                        <option value="Outpatient Clinic">Outpatient Clinic</option>
                        <option value="Polyclinic">Polyclinic</option>
                        <option value="Maternity & Pediatric Center">Maternity &amp; Pediatric Center</option>
                        <option value="Health Center (CSI / CMA)">Health Center (CSI / CMA)</option>
                      </optgroup>
                      <optgroup label="Specialty & Diagnostic Centers">
                        <option value="Diagnostic & Laboratory Center">Diagnostic Center (Lab &amp; Imaging)</option>
                        <option value="Medical Laboratory / Pathology Center">Medical Laboratory / Pathology</option>
                        <option value="Imaging & Radiology Center">Imaging &amp; Radiology Center</option>
                        <option value="Pharmacy / Dispensary">Pharmacy / Dispensary</option>
                        <option value="Dental Clinic">Dental Clinic</option>
                        <option value="Eye / Ophthalmology Clinic">Eye / Ophthalmology Clinic</option>
                        <option value="Dialysis / Renal Center">Dialysis / Renal Center</option>
                        <option value="Physiotherapy & Rehab Center">Physiotherapy &amp; Rehab Center</option>
                        <option value="Mental Health Clinic">Mental Health Clinic</option>
                      </optgroup>
                      <optgroup label="Regional Public Health Tiers">
                        <option value="CSI / IHC">CSI / IHC</option>
                        <option value="CMA / MAC">CMA / MAC</option>
                        <option value="CD / DC">CD / DC</option>
                        <option value="CM / MO">CM / MO</option>
                        <option value="CSMS / HCC">CSMS / HCC</option>
                        <option value="Autre / Other">Autre / Other</option>
                      </optgroup>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Facility Status</label>
                    <select
                      value={draft.facilityStatus ?? ''}
                      onChange={(e) => update('facilityStatus', e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs bg-white focus:border-navy focus:outline-none"
                    >
                      <option value="">Not set</option>
                      <option value="Public / Public">Public / Public</option>
                      <option value="Para-public / Para-public">Para-public / Para-public</option>
                      <option value="Privé laïc / Lay private">Privé laïc / Lay private</option>
                      <option value="Privé confessionnel / Confessional private">
                        Privé confessionnel / Confessional private
                      </option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Layout, Colors & Paper */}
          <section className="space-y-4 pb-5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-navy">Letterhead Design &amp; Print Defaults</h2>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">Header Layout</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {LAYOUT_OPTIONS.map((opt) => {
                  const active = draft.headerLayout === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => update('headerLayout', opt.value)}
                      className={`p-3 rounded-md border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-navy bg-slate-50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-semibold text-navy">{opt.label}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Primary Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draft.primaryColor}
                    onChange={(e) => update('primaryColor', e.target.value)}
                    className="h-9 w-10 rounded-md border border-slate-300 cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    value={draft.primaryColor}
                    onChange={(e) => update('primaryColor', e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Accent Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draft.accentColor}
                    onChange={(e) => update('accentColor', e.target.value)}
                    className="h-9 w-10 rounded-md border border-slate-300 cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    value={draft.accentColor}
                    onChange={(e) => update('accentColor', e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Default Paper Size</label>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-md">
                  {PAPER_SIZE_LIST.map((size) => (
                    <button
                      key={size}
                      type="button"
                      title={PAPER_SIZE_SPECS[size].label}
                      onClick={() => update('defaultPaperSize', size)}
                      className={`py-1.5 px-1 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                        draft.defaultPaperSize === size
                          ? 'bg-white text-navy border border-slate-200'
                          : 'text-slate-600'
                      }`}
                    >
                      {PAPER_SIZE_SPECS[size].shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Footer Disclaimer</label>
              <textarea
                rows={2}
                value={draft.footerDisclaimer}
                onChange={(e) => update('footerDisclaimer', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-navy focus:outline-none"
              />
              <p className="mt-1 text-xs text-slate-500">
                Every form also permanently displays <span className="font-semibold text-navy-hover">Powered by OPES CDMS</span> in the footer.
              </p>
            </div>
          </section>
          </fieldset>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between gap-4">
            <div className="text-xs text-navy font-semibold">
              {savedNotice && (
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-navy" />
                  Branding saved and active on all forms.
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={saving || !canEdit}
              className="px-5 py-2.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {saving ? 'Saving…' : canEdit ? 'Save Letterhead & Branding' : 'Admin Only'}
            </button>
          </div>
        </form>

        {/* Live Document & Engraved Certificate Sheet Preview */}
        <section className="xl:col-span-6 space-y-3 xl:sticky xl:top-20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-navy">
              {previewMode === 'CERTIFICATE'
                ? 'Live Engraved Certificate Preview'
                : 'Live Letterhead, Watermark & Signature Preview'}
            </h2>
            <div className="inline-flex items-center p-0.5 rounded-md border border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setPreviewMode('CERTIFICATE')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  previewMode === 'CERTIFICATE'
                    ? 'bg-navy text-white'
                    : 'text-slate-600 hover:text-navy'
                }`}
              >
                Engraved Certificate
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('LETTERHEAD')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  previewMode === 'LETTERHEAD'
                    ? 'bg-navy text-white'
                    : 'text-slate-600 hover:text-navy'
                }`}
              >
                Letterhead ({draft.defaultPaperSize})
              </button>
            </div>
          </div>

          {previewMode === 'CERTIFICATE' ? (
            <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-5 space-y-3">
              <div className="relative mx-auto w-full max-w-[620px] min-h-[420px] bg-white border border-slate-200 rounded-md shadow-sm text-slate-900">

                {draft.watermarkEnabled && watermarkSrc && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center z-[4]"
                  >
                    <img
                      src={watermarkSrc}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-[180px] h-[180px] sm:w-[230px] sm:h-[230px] object-contain rounded-full"
                      style={{opacity: draft.watermarkOpacity / 100}}
                    />
                  </div>
                )}

                <div className="relative z-10 min-h-[420px] flex flex-col justify-between gap-6 p-6 sm:p-9 lg:p-10">
                  {/* Formal Certificate Crest & Header */}
                  <div className="text-center space-y-1.5">
                    <div className="flex justify-center">
                      <HospitalSeal size={52} src={certLogoSrc} alt="Certificate crest" />
                    </div>
                    <div
                      className="text-sm sm:text-base font-bold uppercase tracking-[0.12em] pt-1 break-words"
                      style={{color: draft.primaryColor}}
                    >
                      {draft.hospitalName || 'Hospital Name'}
                    </div>
                    {draft.tagline && (
                      <div className="text-xs text-slate-500 italic">
                        {draft.tagline}
                      </div>
                    )}
                    <div className="text-xs text-slate-600 break-words">{draft.address}</div>
                    {authLine && (
                      <div className="text-xs font-mono font-semibold break-words" style={{color: draft.primaryColor}}>
                        {authLine}
                      </div>
                    )}
                  </div>

                  {/* Certificate Title & Attestation */}
                  <div className="text-center space-y-4 my-auto py-2">
                    <div className="space-y-2">
                      <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-slate-500">
                        Official Institutional Attestation
                      </div>
                      <h3
                        className="font-display text-xl sm:text-2xl font-bold tracking-tight"
                        style={{color: draft.primaryColor}}
                      >
                        MEDICAL FITNESS CERTIFICATE
                      </h3>
                      <div
                        className="w-24 h-0.5 mx-auto"
                        style={{backgroundColor: draft.accentColor || '#B88B2E'}}
                      />
                    </div>

                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed max-w-[440px] mx-auto">
                      This is to formally certify that <strong className="text-slate-900">MR. SAMUEL K. MENSAH</strong> (MRN:{' '}
                      <span className="font-mono">OPES-2026-04182</span>) underwent comprehensive clinical evaluation on{' '}
                      <strong className="text-slate-900">26 Dec 2026</strong> and is declared{' '}
                      <strong className="text-slate-900">MEDICALLY FIT</strong> for full duty.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left max-w-[420px] mx-auto pt-3 border-t border-slate-200 text-xs">
                      <div>
                        <div className="text-slate-500 font-semibold">Certificate Serial</div>
                        <div className="font-mono font-bold text-slate-900">OPES-CERT-2026-00918</div>
                      </div>
                      <div>
                        <div className="text-slate-500 font-semibold">Validity Status</div>
                        <div className="font-mono font-bold text-emerald-800">VERIFIED · SHA-256</div>
                      </div>
                    </div>
                  </div>

                  {/* Authorization Signature + Custom Seal + QR */}
                  <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mb-1">
                        Authorized Signatory
                      </div>
                      {draft.signatureDataUrl ? (
                        <img
                          src={draft.signatureDataUrl}
                          alt="Authorized signature"
                          referrerPolicy="no-referrer"
                          className="h-9 w-auto max-w-[140px] object-contain"
                        />
                      ) : (
                        <div className="h-7 border-b border-slate-400 w-36" />
                      )}
                      <div className="border-t border-slate-400 pt-1 mt-1">
                        <div className="text-xs font-bold truncate" style={{color: draft.primaryColor}}>
                          {draft.signatureName || 'Medical Director'}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {draft.signatureTitle || 'Authorized Signatory'}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-4 justify-between sm:justify-end">
                      {draft.stampDataUrl ? (
                        <img
                          src={draft.stampDataUrl}
                          alt="Official hospital seal"
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 sm:w-20 sm:h-20 object-contain"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full border border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-400 text-center px-1">
                          Apply Seal Below
                        </div>
                      )}

                      <div className="shrink-0 flex flex-col items-center gap-1">
                        <ClinicalQrCode value={`${window.location.origin}/?verify=OPES-CERT-2026-00918`} size={52} />
                        <span className="text-[10px] font-mono text-slate-500">Scan to Verify</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
          <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-6 overflow-x-auto">
            <div
              className={`@container relative overflow-hidden mx-auto bg-white border border-slate-200 rounded-md shadow-sm text-slate-900 ${
                isA5 ? 'max-w-[460px] p-4 sm:p-5' : 'max-w-[640px] p-4 sm:p-7'
              }`}
            >
              {draft.watermarkEnabled && watermarkSrc && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center z-0"
                >
                  <img
                    src={watermarkSrc}
                    alt=""
                    className={`object-contain rounded-full ${isA5 ? 'w-[180px] h-[180px]' : 'w-[240px] h-[240px] @sm:w-[280px] @sm:h-[280px]'}`}
                    style={{opacity: draft.watermarkOpacity / 100}}
                  />
                </div>
              )}

              <div className="relative z-10">
                {draft.headerLayout === 'CENTERED' ? (
                  <header className="pb-3.5 border-b-2 space-y-2.5" style={{borderColor: draft.primaryColor}}>
                    <div className="text-center space-y-0.5">
                      <div className="flex justify-center">
                        <HospitalSeal size={isA5 ? 42 : 54} src={draft.logoDataUrl} />
                      </div>
                      <div className="text-xs font-bold uppercase tracking-wider pt-1 break-words" style={{color: draft.primaryColor}}>
                        {draft.hospitalName || 'Hospital Name'}
                      </div>
                      {draft.tagline && <div className="text-xs text-slate-500">{draft.tagline}</div>}
                      <div className="text-xs text-slate-600 pt-0.5 break-words">{draft.address}</div>
                      <div className="text-xs text-slate-500 break-words">{contactLine}</div>
                      {authLine && (
                        <div className="text-xs font-mono font-semibold break-words" style={{color: draft.primaryColor}}>
                          {authLine}
                        </div>
                      )}
                    </div>
                    <div className="pt-2 border-t border-slate-200 flex flex-col @sm:flex-row @sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <DocumentTypeIcon type="NOTE" className="w-4 h-4 text-navy shrink-0" />
                        <h3 className="text-sm @sm:text-base font-bold leading-snug break-words" style={{color: draft.primaryColor}}>
                          Physician Progress Note (SOAP)
                        </h3>
                      </div>
                      <ClinicalQrCode value={`${window.location.origin}/?verify=PREVIEW`} size={44} />
                    </div>
                  </header>
                ) : draft.headerLayout === 'MINIMAL' ? (
                  <header className="pb-3 border-b-2 space-y-2" style={{borderColor: draft.primaryColor}}>
                    <div className="flex flex-col @sm:flex-row @sm:items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <HospitalSeal size={34} src={draft.logoDataUrl} />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold uppercase break-words" style={{color: draft.primaryColor}}>
                            {draft.hospitalName || 'Hospital Name'}
                          </div>
                          <div className="text-xs text-slate-600 break-words">{draft.address}</div>
                          <div className="text-xs text-slate-500 break-words">{contactLine}</div>
                          {authLine && (
                            <div className="text-xs font-mono font-semibold break-words" style={{color: draft.primaryColor}}>
                              {authLine}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0">
                        <ClinicalQrCode value={`${window.location.origin}/?verify=PREVIEW`} size={44} />
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-200 flex items-center gap-2">
                      <DocumentTypeIcon type="NOTE" className="w-4 h-4 text-navy shrink-0" />
                      <h3 className="text-sm font-bold leading-snug break-words" style={{color: draft.primaryColor}}>
                        Physician Progress Note (SOAP)
                      </h3>
                    </div>
                  </header>
                ) : (
                  <header className="pb-3.5 border-b-2 space-y-2.5" style={{borderColor: draft.primaryColor}}>
                    <div className="flex flex-col @sm:flex-row @sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <HospitalSeal size={isA5 ? 40 : 50} src={draft.logoDataUrl} />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold uppercase tracking-wider break-words" style={{color: draft.primaryColor}}>
                            {draft.hospitalName || 'Hospital Name'}
                          </div>
                          {draft.tagline && <div className="text-xs text-slate-500">{draft.tagline}</div>}
                          <div className="text-xs text-slate-600 mt-0.5 break-words">{draft.address}</div>
                          <div className="text-xs text-slate-500 break-words">{contactLine}</div>
                          {authLine && (
                            <div className="text-xs font-mono font-semibold break-words" style={{color: draft.primaryColor}}>
                              {authLine}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0">
                        <ClinicalQrCode value={`${window.location.origin}/?verify=PREVIEW`} size={isA5 ? 46 : 54} />
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-200 flex items-center gap-2">
                      <DocumentTypeIcon type="NOTE" className="w-4 h-4 text-navy shrink-0" />
                      <h3 className={`font-bold leading-snug break-words ${isA5 ? 'text-sm' : 'text-sm @sm:text-base'}`} style={{color: draft.primaryColor}}>
                        Physician Progress Note (SOAP)
                      </h3>
                    </div>
                  </header>
                )}

                <div className="mt-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-600">Patient Full Name *</div>
                      <div className="mt-1 border-b border-slate-400 h-4" />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-600">MRN / Hospital No. *</div>
                      <div className="mt-1 border-b border-slate-400 h-4" />
                    </div>
                  </div>
                  <div className="pt-2 space-y-2.5">
                    <div className="text-xs font-bold" style={{color: draft.primaryColor}}>
                      Subjective / Objective Assessment
                    </div>
                    <div className="border-b border-slate-300 h-3.5" />
                    <div className="border-b border-slate-300 h-3.5" />
                    <div className="border-b border-slate-300 h-3.5" />
                  </div>
                </div>

                {/* Signature & Stamp Preview */}
                {(draft.signatureDataUrl || draft.stampDataUrl || draft.signatureName) && (
                  <div className="mt-5 pt-3 border-t border-slate-200 flex items-end justify-between gap-4">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        Authorized Signatory
                      </div>
                      {draft.signatureDataUrl ? (
                        <img
                          src={draft.signatureDataUrl}
                          alt="Signature preview"
                          className="h-9 w-auto max-w-[160px] object-contain"
                        />
                      ) : (
                        <div className="h-6 border-b border-slate-400 w-36" />
                      )}
                      <div className="border-t border-slate-400 pt-1 mt-1">
                        {draft.signatureName && (
                          <div className="text-xs font-bold" style={{color: draft.primaryColor}}>
                            {draft.signatureName}
                          </div>
                        )}
                        {draft.signatureTitle && (
                          <div className="text-xs text-slate-500">{draft.signatureTitle}</div>
                        )}
                      </div>
                    </div>
                    {draft.stampDataUrl && (
                      <img
                        src={draft.stampDataUrl}
                        alt="Stamp preview"
                        className="h-14 w-14 object-contain"
                      />
                    )}
                  </div>
                )}

                <footer className="mt-5 pt-2.5 border-t border-slate-200 space-y-1.5 text-xs text-slate-500">
                  <div className="flex items-end justify-between gap-3">
                    <p className="max-w-[75%]">{draft.footerDisclaimer}</p>
                    <span className="font-mono shrink-0">{draft.defaultPaperSize}</span>
                  </div>
                  <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between text-xs">
                    <span className="font-semibold text-navy-hover">
                      Powered by OPES CDMS
                    </span>
                    <span className="font-mono text-slate-400">Verified Clinical Document Engine</span>
                  </div>
                </footer>
              </div>
            </div>
          </div>
          )}
        </section>
      </div>

      {/* Pre-Designed Customizable Official Hospital Seal Studio */}
      <section className="mt-8 bg-white border border-slate-200 rounded-md p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="text-xs font-mono uppercase tracking-wider text-teal-800 font-semibold">
              Hospital Official Seal Studio
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-navy mt-0.5 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-slate-700" />
              Pre-Designed Official Hospital Seals (10 Customizable Emblems)
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-3xl">
              Pick a sovereign seal template, enter your hospital&apos;s curved ring text, motto, registration number, and established year, choose your ink or metallic foil palette, and apply it directly to your clean white certificates (and optionally as your sheet watermark).
            </p>
          </div>
          <button
            type="button"
            disabled={saving || !canEdit}
            onClick={() => void saveDraftNow()}
            className="px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 whitespace-nowrap cursor-pointer shrink-0"
          >
            {saving ? 'Saving…' : 'Save Seal Settings'}
          </button>
        </div>

        <HospitalSealStudio
          hospitalName={draft.hospitalName}
          licenseNumber={draft.licenseNumber}
          primaryColor={draft.primaryColor}
          accentColor={draft.accentColor}
          initialConfig={draft.certificateSealConfig}
          canEdit={canEdit}
          onApplySeal={(pngDataUrl, sealConfig) => {
            setDraft((prev) => ({
              ...prev,
              stampDataUrl: pngDataUrl,
              certificateSealConfig: sealConfig,
            }));
            setSavedNotice(false);
            setPreviewMode('CERTIFICATE');
          }}
          onApplyAsWatermark={(pngDataUrl) => {
            update('watermarkDataUrl', pngDataUrl);
            update('watermarkEnabled', true);
          }}
        />
      </section>

      {/* Official OPES CDMS Sovereign Seal & Logo Brand Suite */}
      <section className="mt-8 bg-white border border-slate-200 rounded-md p-6 space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-lg font-bold text-navy-hover">
              OPES CDMS — Official Seal &amp; Logo Suite
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              High-resolution sovereign health authority seal, matching monochrome ink stamp, and bold shield logo mark engineered for clear visibility across web, mobile, and print certificates.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
            <a
              href="/opes-cdms-seal.png"
              download="OPES-CDMS-Official-Seal.png"
              className="text-teal-clinical hover:underline whitespace-nowrap"
            >
              Download Seal PNG
            </a>
            <a
              href="/opes-cdms-seal-white.png"
              download="OPES-CDMS-Official-Seal-White.png"
              className="text-slate-700 hover:underline whitespace-nowrap"
            >
              Download White Seal PNG
            </a>
            <a
              href="/opes-cdms-logo.png"
              download="OPES-CDMS-Logo-Mark.png"
              className="text-navy-hover hover:underline whitespace-nowrap"
            >
              Download Logo PNG
            </a>
          </div>
        </div>

        {/* Visual Specimens */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          <div className="border border-slate-200 rounded-md p-5 flex flex-col items-center justify-center gap-3 bg-white">
            <OpesOfficialSeal size={172} variant="color" />
            <div className="text-center">
              <div className="text-xs font-semibold text-navy-hover">Primary Sovereign Seal</div>
              <div className="font-mono text-xs text-slate-500">720×720 PNG · Transparent</div>
            </div>
          </div>
          <div className="border border-slate-200 rounded-md p-5 flex flex-col items-center justify-center gap-3 bg-white">
            <OpesOfficialSeal size={172} variant="monochrome" />
            <div className="text-center">
              <div className="text-xs font-semibold text-navy-hover">Official Ink Stamp Seal</div>
              <div className="font-mono text-xs text-slate-500">720×720 PNG · Monochrome</div>
            </div>
          </div>
          <div className="border border-slate-200 rounded-md p-5 flex flex-col items-center justify-center gap-4 bg-white">
            <OpesLogoMark size={112} />
            <div className="text-center">
              <div className="text-xs font-semibold text-navy-hover">Primary Shield Logo Mark</div>
              <div className="font-mono text-xs text-slate-500">512×512 PNG · Clear at 16px</div>
            </div>
          </div>
          <div className="border border-slate-200 rounded-md p-5 flex flex-col items-center justify-center gap-4 bg-navy-hover">
            <OpesBrandLockup markSize={40} subtitle="Clinical Documents" inverted />
            <div className="w-full h-px bg-white/15" />
            <div className="bg-white rounded-md px-3.5 py-2.5">
              <OpesBrandLockup markSize={32} subtitle="Clinical Documents" />
            </div>
            <div className="text-center">
              <div className="text-xs font-semibold text-white">Horizontal Lockups</div>
              <div className="font-mono text-xs text-slate-300">Gap 0.26× mark size</div>
            </div>
          </div>
        </div>

        {/* Asset & Proportion Specs */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-3">Asset / Element</th>
                <th className="py-2.5 px-3">Dimensions</th>
                <th className="py-2.5 px-3">Proportion / Role</th>
                <th className="py-2.5 px-3">Palette</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-xs text-slate-700">
              <tr>
                <td className="py-2 px-3 font-sans font-medium text-navy-hover">Official Sovereign Seal</td>
                <td className="py-2 px-3">{OPES_SEAL_SPECS.viewBoxSize} × {OPES_SEAL_SPECS.viewBoxSize} px</td>
                <td className="py-2 px-3 font-sans">Certificates, login emblem, print letterheads</td>
                <td className="py-2 px-3">#0B2545 / #B88B2E / #0D7A6E</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-sans font-medium text-navy-hover">Archival Ink Stamp Seal</td>
                <td className="py-2 px-3">{OPES_SEAL_SPECS.viewBoxSize} × {OPES_SEAL_SPECS.viewBoxSize} px</td>
                <td className="py-2 px-3 font-sans">Watermarks, legal stamps, monochrome print</td>
                <td className="py-2 px-3">#0B2545 / #7E8F9F</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-sans font-medium text-navy-hover">Primary Shield Logo Mark</td>
                <td className="py-2 px-3">{OPES_LOGO_SPECS.viewBoxSize} × {OPES_LOGO_SPECS.viewBoxSize} px</td>
                <td className="py-2 px-3 font-sans">{OPES_LOGO_SPECS.shieldRatio} · min {OPES_LOGO_SPECS.minDisplaySizePx}px</td>
                <td className="py-2 px-3">#0B2545 / #B88B2E / #0D7A6E</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-sans font-medium text-navy-hover">App &amp; Browser Icons</td>
                <td className="py-2 px-3">64 · 180 · 192 · 512 px</td>
                <td className="py-2 px-3 font-sans">Favicon, Apple Touch, PWA &amp; Maskable</td>
                <td className="py-2 px-3">#FFFFFF / #0B2545</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {sigPadOpen && (
        <SignaturePadModal
          title="Draw Authorized Institutional Signature"
          subtitle="Applied to the letterhead authorization block across every printed and PDF clinical document."
          onSave={(dataUrl) => {
            update('signatureDataUrl', dataUrl);
            setSigPadOpen(false);
          }}
          onClose={() => setSigPadOpen(false)}
        />
      )}
    </div>
  );
}
