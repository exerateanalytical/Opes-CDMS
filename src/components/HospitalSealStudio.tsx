import {useEffect, useMemo, useState} from 'react';
import {Check, Download, RefreshCw, ShieldCheck, Sparkles} from 'lucide-react';
import {
  createDefaultSealConfig,
  HOSPITAL_SEAL_PRESETS,
  renderHospitalSealSvgMarkup,
  SEAL_INK_PALETTES,
  type CertificateSealConfig,
} from '../shared/hospital-seals.ts';

interface HospitalSealStudioProps {
  hospitalName: string;
  licenseNumber: string;
  primaryColor: string;
  accentColor: string;
  initialConfig?: CertificateSealConfig | null;
  canEdit?: boolean;
  onApplySeal: (pngDataUrl: string, config: CertificateSealConfig) => void;
  onApplyAsWatermark?: (pngDataUrl: string) => void;
}

/**
 * Renders any pre-designed SVG hospital seal into a crisp transparent PNG data URL
 * so it embeds identically in HTML certificate previews, print sheets, and jsPDF exports.
 */
export async function exportHospitalSealToPngDataUrl(
  config: CertificateSealConfig,
  size = 640,
): Promise<string> {
  const isOval = config.presetId === 'classic-oval-registry';
  const svgMarkup = renderHospitalSealSvgMarkup(config, `export-${Date.now()}`);
  const blob = new Blob([svgMarkup], {type: 'image/svg+xml;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to render hospital seal SVG.'));
      el.src = url;
    });
    const w = isOval ? Math.round(size * (340 / 300)) : size;
    const h = isOval ? Math.round(size * (220 / 300)) : size;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function HospitalSealStudio({
  hospitalName,
  licenseNumber,
  primaryColor,
  accentColor,
  initialConfig,
  canEdit = true,
  onApplySeal,
  onApplyAsWatermark,
}: HospitalSealStudioProps) {
  const [config, setConfig] = useState<CertificateSealConfig>(() =>
    initialConfig
      ? {...createDefaultSealConfig({hospitalName, licenseNumber, primaryColor, accentColor}), ...initialConfig}
      : createDefaultSealConfig({hospitalName, licenseNumber, primaryColor, accentColor}),
  );
  const [busy, setBusy] = useState(false);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (initialConfig) {
      setConfig((prev) => ({...prev, ...initialConfig}));
    }
  }, [initialConfig]);

  const liveSvg = useMemo(() => renderHospitalSealSvgMarkup(config, 'studio-live'), [config]);

  const handleSyncHospitalInfo = () => {
    setConfig((prev) => ({
      ...prev,
      topArcText: (hospitalName || prev.topArcText).toUpperCase(),
      licenseLine: (licenseNumber || prev.licenseLine).toUpperCase(),
      inkColor: primaryColor || prev.inkColor,
      accentColor: accentColor || prev.accentColor,
    }));
    setAppliedNotice(null);
  };

  const handleApply = async (alsoWatermark = false) => {
    setBusy(true);
    setAppliedNotice(null);
    try {
      const png = await exportHospitalSealToPngDataUrl(config, 640);
      onApplySeal(png, config);
      if (alsoWatermark && onApplyAsWatermark) {
        onApplyAsWatermark(png);
        setAppliedNotice('Applied as Official Certificate Seal & Watermark — click Save Branding below to persist.');
      } else {
        setAppliedNotice('Applied as Official Certificate Seal & Stamp — click Save Branding below to persist.');
      }
    } catch {
      setAppliedNotice('Unable to generate seal PNG. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPng = async () => {
    try {
      const png = await exportHospitalSealToPngDataUrl(config, 900);
      const a = document.createElement('a');
      a.href = png;
      a.download = `${(config.topArcText || 'hospital-seal').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-navy flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0" />
            Pre-Designed Official Hospital Seal Studio (10 Editable Seals)
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Pick a pre-designed medical seal, enter your hospital name, motto, license number, and established year, then apply it directly to all certificates and PDFs.
          </p>
        </div>
        <button
          type="button"
          disabled={!canEdit}
          onClick={handleSyncHospitalInfo}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Pull Hospital Info
        </button>
      </div>

      {/* 10 Pre-Designed Seal Picker Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {HOSPITAL_SEAL_PRESETS.map((preset) => {
          const active = config.presetId === preset.id;
          const previewSvg = renderHospitalSealSvgMarkup(
            {
              ...config,
              presetId: preset.id,
              inkColor: active ? config.inkColor : preset.defaultInk,
              accentColor: active ? config.accentColor : preset.defaultAccent,
            },
            `thumb-${preset.id}`,
          );
          return (
            <button
              key={preset.id}
              type="button"
              disabled={!canEdit}
              onClick={() => {
                setConfig((prev) => ({
                  ...prev,
                  presetId: preset.id,
                  inkColor: preset.defaultInk,
                  accentColor: preset.defaultAccent,
                }));
                setAppliedNotice(null);
              }}
              className={`group rounded-md border p-2.5 text-left transition-all cursor-pointer flex flex-col items-center gap-2 bg-white disabled:opacity-60 ${
                active
                  ? 'border-navy ring-2 ring-navy/15'
                  : 'border-slate-200 hover:border-slate-400'
              }`}
            >
              <div className="w-20 h-20 flex items-center justify-center">
                <img
                  src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(previewSvg)}`}
                  alt={`${preset.name} seal preview`}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="text-center w-full">
                <div className="text-[11px] font-bold text-slate-900 leading-tight truncate">
                  {preset.name}
                </div>
                <div className="text-[10px] text-slate-500 truncate mt-0.5">
                  {preset.category}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Seal Editor & High-Res Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pt-2 border-t border-slate-200">
        {/* Live Preview Column */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-md border border-slate-200 bg-white p-5 space-y-4">
          <div className="w-52 h-52 sm:w-56 sm:h-56 flex items-center justify-center">
            <img
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(liveSvg)}`}
              alt="Live customized official hospital seal preview"
              className="max-w-full max-h-full object-contain"
            />
          </div>
          <div className="w-full space-y-2">
            <button
              type="button"
              disabled={!canEdit || busy}
              onClick={() => void handleApply(false)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              {busy ? 'Rendering Seal...' : 'Apply as Official Certificate Seal'}
            </button>
            <div className="grid grid-cols-2 gap-2">
              {onApplyAsWatermark && (
                <button
                  type="button"
                  disabled={!canEdit || busy}
                  onClick={() => void handleApply(true)}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-navy hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="w-3 h-3 text-slate-700" />
                  Seal + Watermark
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleDownloadPng()}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3 h-3" />
                Download PNG
              </button>
            </div>
          </div>
          {appliedNotice && (
            <div className="w-full rounded-sm border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-900">
              {appliedNotice}
            </div>
          )}
        </div>

        {/* Inputs Column */}
        <div className="lg:col-span-7 space-y-3.5">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Top Curved Text (Hospital / Institution Name)
            </label>
            <input
              type="text"
              maxLength={44}
              disabled={!canEdit}
              value={config.topArcText}
              onChange={(e) => {
                setConfig((prev) => ({...prev, topArcText: e.target.value.toUpperCase()}));
                setAppliedNotice(null);
              }}
              placeholder="ST. MARY UNIVERSITY TEACHING HOSPITAL"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-navy focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Bottom Curved Text (City, Country or Official Designation)
            </label>
            <input
              type="text"
              maxLength={44}
              disabled={!canEdit}
              value={config.bottomArcText}
              onChange={(e) => {
                setConfig((prev) => ({...prev, bottomArcText: e.target.value.toUpperCase()}));
                setAppliedNotice(null);
              }}
              placeholder="OFFICIAL MEDICAL SEAL · CERTIFIED"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-navy focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Center Motto</label>
              <input
                type="text"
                maxLength={28}
                disabled={!canEdit}
                value={config.centerMotto}
                onChange={(e) => {
                  setConfig((prev) => ({...prev, centerMotto: e.target.value.toUpperCase()}));
                  setAppliedNotice(null);
                }}
                placeholder="EXCELLENCE IN CARE"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-navy focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">License / Reg. No.</label>
              <input
                type="text"
                maxLength={26}
                disabled={!canEdit}
                value={config.licenseLine}
                onChange={(e) => {
                  setConfig((prev) => ({...prev, licenseLine: e.target.value.toUpperCase()}));
                  setAppliedNotice(null);
                }}
                placeholder="MOH-FAC-2026-0842"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono text-slate-900 focus:border-navy focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Established / Year</label>
              <input
                type="text"
                maxLength={14}
                disabled={!canEdit}
                value={config.establishedYear}
                onChange={(e) => {
                  setConfig((prev) => ({...prev, establishedYear: e.target.value.toUpperCase()}));
                  setAppliedNotice(null);
                }}
                placeholder="EST. 1998"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono text-slate-900 focus:border-navy focus:outline-none"
              />
            </div>
          </div>

          {/* Ink Palette Presets + Custom Pickers */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">Seal Ink &amp; Foil Palette</span>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={config.showStars}
                  onChange={(e) => setConfig((prev) => ({...prev, showStars: e.target.checked}))}
                  className="w-3.5 h-3.5 accent-navy"
                />
                Divider Stars (★)
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SEAL_INK_PALETTES.map((pal) => {
                const active =
                  config.inkColor.toLowerCase() === pal.ink.toLowerCase() &&
                  config.accentColor.toLowerCase() === pal.accent.toLowerCase();
                return (
                  <button
                    key={pal.label}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => {
                      setConfig((prev) => ({...prev, inkColor: pal.ink, accentColor: pal.accent}));
                      setAppliedNotice(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
                      active
                        ? 'border-navy bg-slate-100 text-navy'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <span className="inline-flex -space-x-1">
                      <span className="w-3 h-3 rounded-full border border-white" style={{backgroundColor: pal.ink}} />
                      <span className="w-3 h-3 rounded-full border border-white" style={{backgroundColor: pal.accent}} />
                    </span>
                    <span className="whitespace-nowrap">{pal.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="color"
                  disabled={!canEdit}
                  value={config.inkColor}
                  onChange={(e) => setConfig((prev) => ({...prev, inkColor: e.target.value}))}
                  className="w-7 h-7 rounded-sm border border-slate-300 cursor-pointer"
                />
                <span className="font-mono text-[11px]">Primary {config.inkColor.toUpperCase()}</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="color"
                  disabled={!canEdit}
                  value={config.accentColor}
                  onChange={(e) => setConfig((prev) => ({...prev, accentColor: e.target.value}))}
                  className="w-7 h-7 rounded-sm border border-slate-300 cursor-pointer"
                />
                <span className="font-mono text-[11px]">Foil/Accent {config.accentColor.toUpperCase()}</span>
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
