import {useEffect, useRef, useState} from 'react';
import {Check, PenTool, RotateCcw, Trash2, Upload} from 'lucide-react';
import {
  PAPER_SIZE_LIST,
  PAPER_SIZE_SPECS,
  type HospitalBranding,
  type PaperSize,
} from '../shared/types.ts';
import {DEFAULT_BRANDING, DEFAULT_LOGO_URL} from '../shared/types.ts';
import {OPES_BRAND_ASSETS} from './OpesBrandMark.tsx';
import {ClinicalQrCode} from './ClinicalQrCode.tsx';
import {DocumentTypeIcon} from './DocumentTypeIcon.tsx';
import {HospitalSeal} from './HospitalSeal.tsx';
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

export function BrandingView({branding, onSave, canEdit = true}: BrandingViewProps) {
  const [draft, setDraft] = useState<HospitalBranding>(branding);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sigPadOpen, setSigPadOpen] = useState(false);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const watermarkInputRef = useRef<HTMLInputElement | null>(null);
  const signatureInputRef = useRef<HTMLInputElement | null>(null);
  const stampInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(branding);
  }, [branding]);

  const update = <K extends keyof HospitalBranding>(key: K, value: HospitalBranding[K]) => {
    setDraft((prev) => ({...prev, [key]: value}));
    setSavedNotice(false);
    setError(null);
  };

  const handleAssetUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logoDataUrl' | 'watermarkDataUrl' | 'signatureDataUrl' | 'stampDataUrl',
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
      await onSave(draft);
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942] tracking-tight">
            Hospital Letterhead, Watermark &amp; Signatures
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
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#0F2942]" />
          Reset to Defaults
        </button>
      </div>

      {!canEdit && (
        <div className="mt-5 rounded-sm border border-slate-300 bg-slate-50 px-4 py-3 text-xs text-[#0F2942]">
          <strong>Read-only view:</strong> Only Hospital Administrators can modify institutional letterhead, watermarks, stamps, or default branding settings.
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Settings Form */}
        <form onSubmit={(e) => void handleSubmit(e)} className="xl:col-span-6 bg-white border border-slate-200 rounded-md p-6 space-y-6">
          <fieldset disabled={!canEdit} className="space-y-6 border-0 p-0 m-0 min-w-0">
          {/* Logo & Dedicated Watermark Uploads */}
          <section className="space-y-4 pb-5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#0F2942]">Hospital Logo &amp; Watermark Seal</h2>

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
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={(e) => void handleAssetUpload(e, 'logoDataUrl', 400)}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#0F2942]" />
                    Upload Logo
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => update('logoDataUrl', DEFAULT_LOGO_URL)}
                    className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    Use OPES CDMS Seal
                  </button>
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
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={(e) => void handleAssetUpload(e, 'watermarkDataUrl', 600)}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => watermarkInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#0F2942]" />
                    Upload Watermark
                  </button>
                  {draft.watermarkDataUrl && (
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => update('watermarkDataUrl', '')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-45 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-700" />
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
                    className="w-4 h-4 accent-[#0F2942]"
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
                    className="flex-1 accent-[#0F2942]"
                  />
                  <span className="text-xs font-mono tabular-nums text-[#0F2942] w-10 text-right">
                    {draft.watermarkOpacity}%
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Authorized Signature & Official Stamp */}
          <section className="space-y-4 pb-5 border-b border-slate-200">
            <div>
              <h2 className="text-sm font-bold text-[#0F2942]">Authorized Signature &amp; Official Stamp</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload a transparent PNG of your Medical Director&apos;s signature and official hospital ink stamp to display in the authorization block of forms.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Signature Upload */}
              <div className="border border-slate-200 rounded-md p-3 space-y-2.5 bg-slate-50/60">
                <div className="text-xs font-semibold text-slate-800">Authorized Signature Image</div>
                <div className="h-16 bg-white border border-dashed border-slate-300 rounded-sm flex items-center justify-center p-2">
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
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={(e) => void handleAssetUpload(e, 'signatureDataUrl', 500)}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setSigPadOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    <PenTool className="w-3 h-3 text-[#0F2942]" />
                    Draw
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => signatureInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    <Upload className="w-3 h-3 text-[#0F2942]" />
                    Upload
                  </button>
                  {draft.signatureDataUrl && (
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => update('signatureDataUrl', '')}
                      className="px-2.5 py-1.5 rounded-sm border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-45 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {/* Stamp Upload */}
              <div className="border border-slate-200 rounded-md p-3 space-y-2.5 bg-slate-50/60">
                <div className="text-xs font-semibold text-slate-800">Official Hospital Stamp</div>
                <div className="h-16 bg-white border border-dashed border-slate-300 rounded-sm flex items-center justify-center p-2">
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
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={(e) => void handleAssetUpload(e, 'stampDataUrl', 400)}
                  className="hidden"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => stampInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    <Upload className="w-3 h-3 text-[#0F2942]" />
                    Upload
                  </button>
                  {draft.stampDataUrl && (
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => update('stampDataUrl', '')}
                      className="px-2.5 py-1.5 rounded-sm border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-45 cursor-pointer"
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
                  className="w-full rounded-sm border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Signatory Title / Office</label>
                <input
                  type="text"
                  value={draft.signatureTitle}
                  onChange={(e) => update('signatureTitle', e.target.value)}
                  placeholder="Medical Director / Authorized Signatory"
                  className="w-full rounded-sm border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Identity, Contact & Authorization Details */}
          <section className="space-y-4 pb-5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#0F2942]">Hospital Contact &amp; Authorization Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Hospital Name *</label>
                <input
                  type="text"
                  required
                  value={draft.hospitalName}
                  onChange={(e) => update('hospitalName', e.target.value)}
                  className="w-full rounded-sm border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tagline / Motto</label>
                <input
                  type="text"
                  value={draft.tagline}
                  onChange={(e) => update('tagline', e.target.value)}
                  className="w-full rounded-sm border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Physical Address</label>
                <input
                  type="text"
                  value={draft.address}
                  onChange={(e) => update('address', e.target.value)}
                  className="w-full rounded-sm border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Main Phone</label>
                <input
                  type="text"
                  value={draft.phone}
                  onChange={(e) => update('phone', e.target.value)}
                  className="w-full rounded-sm border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">24h Emergency Hotline</label>
                <input
                  type="text"
                  value={draft.emergencyPhone}
                  onChange={(e) => update('emergencyPhone', e.target.value)}
                  className="w-full rounded-sm border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Records Email</label>
                <input
                  type="email"
                  value={draft.email}
                  onChange={(e) => update('email', e.target.value)}
                  className="w-full rounded-sm border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Website</label>
                <input
                  type="text"
                  value={draft.website}
                  onChange={(e) => update('website', e.target.value)}
                  className="w-full rounded-sm border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Facility License / Accreditation No.</label>
                <input
                  type="text"
                  value={draft.licenseNumber}
                  onChange={(e) => update('licenseNumber', e.target.value)}
                  className="w-full rounded-sm border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#0F2942] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Authorization / Permit Number</label>
                <input
                  type="text"
                  value={draft.authorizationNumber}
                  onChange={(e) => update('authorizationNumber', e.target.value)}
                  className="w-full rounded-sm border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#0F2942] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2 pt-3 mt-1 border-t border-slate-100">
                <div className="text-xs font-bold uppercase tracking-wide text-[#0F2942] mb-2">
                  Public Health Hierarchy (Auto-Fills MINSANTE Register Cover Sheets)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Regional Delegation</label>
                    <input
                      type="text"
                      value={draft.regionalDelegation ?? ''}
                      onChange={(e) => update('regionalDelegation', e.target.value)}
                      placeholder="e.g., Centre / Littoral"
                      className="w-full rounded-sm border border-slate-300 px-3 py-2 text-xs focus:border-[#0F2942] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Health District</label>
                    <input
                      type="text"
                      value={draft.healthDistrict ?? ''}
                      onChange={(e) => update('healthDistrict', e.target.value)}
                      placeholder="e.g., Biyem-Assi"
                      className="w-full rounded-sm border border-slate-300 px-3 py-2 text-xs focus:border-[#0F2942] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Health Area</label>
                    <input
                      type="text"
                      value={draft.healthArea ?? ''}
                      onChange={(e) => update('healthArea', e.target.value)}
                      placeholder="e.g., Melen"
                      className="w-full rounded-sm border border-slate-300 px-3 py-2 text-xs focus:border-[#0F2942] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Facility Category</label>
                    <select
                      value={draft.facilityCategory ?? ''}
                      onChange={(e) => update('facilityCategory', e.target.value)}
                      className="w-full rounded-sm border border-slate-300 px-2.5 py-2 text-xs bg-white focus:border-[#0F2942] focus:outline-none"
                    >
                      <option value="">Not set</option>
                      <option value="CSI / IHC">CSI / IHC</option>
                      <option value="CMA / MAC">CMA / MAC</option>
                      <option value="CD / DC">CD / DC</option>
                      <option value="CM / MO">CM / MO</option>
                      <option value="CSMS / HCC">CSMS / HCC</option>
                      <option value="Autre / Other">Autre / Other</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Facility Status</label>
                    <select
                      value={draft.facilityStatus ?? ''}
                      onChange={(e) => update('facilityStatus', e.target.value)}
                      className="w-full rounded-sm border border-slate-300 px-2.5 py-2 text-xs bg-white focus:border-[#0F2942] focus:outline-none"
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
            <h2 className="text-sm font-bold text-[#0F2942]">Letterhead Design &amp; Print Defaults</h2>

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
                          ? 'border-[#0F2942] bg-slate-50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-semibold text-[#0F2942]">{opt.label}</div>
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
                    className="h-9 w-10 rounded-sm border border-slate-300 cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    value={draft.primaryColor}
                    onChange={(e) => update('primaryColor', e.target.value)}
                    className="w-full rounded-sm border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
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
                    className="h-9 w-10 rounded-sm border border-slate-300 cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    value={draft.accentColor}
                    onChange={(e) => update('accentColor', e.target.value)}
                    className="w-full rounded-sm border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Default Paper Size</label>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-sm">
                  {PAPER_SIZE_LIST.map((size) => (
                    <button
                      key={size}
                      type="button"
                      title={PAPER_SIZE_SPECS[size].label}
                      onClick={() => update('defaultPaperSize', size)}
                      className={`py-1.5 px-1 text-xs font-semibold rounded-sm cursor-pointer whitespace-nowrap ${
                        draft.defaultPaperSize === size
                          ? 'bg-white text-[#0F2942] border border-slate-200'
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
                className="w-full rounded-sm border border-slate-300 px-3 py-2 text-xs focus:border-[#0F2942] focus:outline-none"
              />
              <p className="mt-1 text-xs text-slate-500">
                Every form also permanently displays <span className="font-semibold text-[#0B2545]">Powered by OPES CDMS</span> in the footer.
              </p>
            </div>
          </section>
          </fieldset>

          {error && (
            <div className="rounded-sm border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between gap-4">
            <div className="text-xs text-[#0F2942] font-semibold">
              {savedNotice && (
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#0F2942]" />
                  Branding saved and active on all forms.
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={saving || !canEdit}
              className="px-5 py-2.5 rounded-md bg-[#0F2942] text-xs font-semibold text-white hover:bg-[#173A5C] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {saving ? 'Saving…' : canEdit ? 'Save Letterhead & Branding' : 'Admin Only'}
            </button>
          </div>
        </form>

        {/* Live Document Sheet Preview */}
        <section className="xl:col-span-6 space-y-3 xl:sticky xl:top-20">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0F2942]">Live Letterhead, Watermark &amp; Signature Preview</h2>
            <span className="text-xs font-mono text-slate-500">
              {draft.headerLayout} · {draft.defaultPaperSize}
            </span>
          </div>

          <div className="bg-slate-100 border border-slate-200 rounded-md p-4 sm:p-6 overflow-x-auto">
            <div
              className={`@container relative overflow-hidden mx-auto bg-white border border-slate-300 text-slate-900 ${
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
                        <DocumentTypeIcon type="NOTE" className="w-4 h-4 text-[#0F2942] shrink-0" />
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
                      <DocumentTypeIcon type="NOTE" className="w-4 h-4 text-[#0F2942] shrink-0" />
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
                      <DocumentTypeIcon type="NOTE" className="w-4 h-4 text-[#0F2942] shrink-0" />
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
                    <span className="font-semibold text-[#0B2545]">
                      Powered by OPES CDMS
                    </span>
                    <span className="font-mono text-slate-400">Verified Clinical Document Engine</span>
                  </div>
                </footer>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Official OPES CDMS Sovereign Seal & Logo Brand Suite */}
      <section className="mt-8 bg-white border border-slate-200 rounded-md p-6 space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0B2545]">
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
              className="text-[#0D7A6E] hover:underline whitespace-nowrap"
            >
              Download Seal PNG
            </a>
            <a
              href="/opes-cdms-logo.png"
              download="OPES-CDMS-Logo-Mark.png"
              className="text-[#0B2545] hover:underline whitespace-nowrap"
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
              <div className="text-xs font-semibold text-[#0B2545]">Primary Sovereign Seal</div>
              <div className="font-mono text-xs text-slate-500">720×720 PNG · Transparent</div>
            </div>
          </div>
          <div className="border border-slate-200 rounded-md p-5 flex flex-col items-center justify-center gap-3 bg-white">
            <OpesOfficialSeal size={172} variant="monochrome" />
            <div className="text-center">
              <div className="text-xs font-semibold text-[#0B2545]">Official Ink Stamp Seal</div>
              <div className="font-mono text-xs text-slate-500">720×720 PNG · Monochrome</div>
            </div>
          </div>
          <div className="border border-slate-200 rounded-md p-5 flex flex-col items-center justify-center gap-4 bg-white">
            <OpesLogoMark size={112} />
            <div className="text-center">
              <div className="text-xs font-semibold text-[#0B2545]">Primary Shield Logo Mark</div>
              <div className="font-mono text-xs text-slate-500">512×512 PNG · Clear at 16px</div>
            </div>
          </div>
          <div className="border border-slate-200 rounded-md p-5 flex flex-col items-center justify-center gap-4 bg-[#0B2545]">
            <OpesBrandLockup markSize={40} subtitle="Clinical Documents" inverted />
            <div className="w-full h-px bg-white/15" />
            <div className="bg-white rounded-sm px-3.5 py-2.5">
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
                <td className="py-2 px-3 font-sans font-medium text-[#0B2545]">Official Sovereign Seal</td>
                <td className="py-2 px-3">{OPES_SEAL_SPECS.viewBoxSize} × {OPES_SEAL_SPECS.viewBoxSize} px</td>
                <td className="py-2 px-3 font-sans">Certificates, login emblem, print letterheads</td>
                <td className="py-2 px-3">#0B2545 / #B88B2E / #0D7A6E</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-sans font-medium text-[#0B2545]">Archival Ink Stamp Seal</td>
                <td className="py-2 px-3">{OPES_SEAL_SPECS.viewBoxSize} × {OPES_SEAL_SPECS.viewBoxSize} px</td>
                <td className="py-2 px-3 font-sans">Watermarks, legal stamps, monochrome print</td>
                <td className="py-2 px-3">#0B2545 / #7E8F9F</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-sans font-medium text-[#0B2545]">Primary Shield Logo Mark</td>
                <td className="py-2 px-3">{OPES_LOGO_SPECS.viewBoxSize} × {OPES_LOGO_SPECS.viewBoxSize} px</td>
                <td className="py-2 px-3 font-sans">{OPES_LOGO_SPECS.shieldRatio} · min {OPES_LOGO_SPECS.minDisplaySizePx}px</td>
                <td className="py-2 px-3">#0B2545 / #B88B2E / #0D7A6E</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-sans font-medium text-[#0B2545]">App &amp; Browser Icons</td>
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
