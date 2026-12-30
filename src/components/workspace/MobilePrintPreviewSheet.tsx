/**
 * @module components/workspace/MobilePrintPreviewSheet
 *
 * Dedicated phone & tablet A4/A5 Print Preview Sheet for FormEditorWorkspace.
 * Renders the live clinical document at true ISO 216 paper proportions (A4 / A5)
 * with automatic fit-to-screen scaling, 100% zoom inspection, page-break guides,
 * 1-tap A4/A5 and Filled/Blank toggles, Save PDF, and direct Print trigger.
 */
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Download,
  FilePenLine,
  Loader2,
  Maximize2,
  Minimize2,
  Printer,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {applyPrintPageSize} from '../../lib/print-utils.ts';
import type {FormLanguageCode} from '../../shared/form-languages.ts';
import {
  PAPER_SIZE_SPECS,
  formatPaperDimensionsLabel,
  isLongBookPaper,
  type DocumentInstance,
  type DocumentTemplate,
  type HospitalBranding,
  type PaperSize,
  type PatientRecord,
} from '../../shared/types.ts';
import {ClinicalFormRenderer} from '../ClinicalFormRenderer.tsx';

export interface MobilePrintPreviewSheetProps {
  template: DocumentTemplate;
  document: DocumentInstance | null;
  formData: Record<string, unknown>;
  branding: HospitalBranding;
  mode: 'fill' | 'blank';
  paperSize: PaperSize;
  primaryLang: FormLanguageCode;
  secondaryLang: FormLanguageCode | null;
  copyLabel: string;
  patients: PatientRecord[];
  documents: DocumentInstance[];
  profileSignatureUrl?: string;
  downloadingKey: string | null;
  onSetPaperSize: (size: PaperSize) => void;
  onSetMode: (mode: 'fill' | 'blank') => void;
  onPrint: () => Promise<void>;
  onDownloadPdf: () => Promise<void>;
  onOpenQrModal: () => void;
  onClose: () => void;
}

const MM_TO_PX = 96 / 25.4;

function getSheetPixels(
  paperSize: PaperSize,
  orientation: 'PORTRAIT' | 'LANDSCAPE',
): {widthPx: number; heightPx: number; effectiveOrientation: 'PORTRAIT' | 'LANDSCAPE'} {
  const spec = PAPER_SIZE_SPECS[paperSize] ?? PAPER_SIZE_SPECS.A4;
  const effectiveOrientation: 'PORTRAIT' | 'LANDSCAPE' =
    spec.forcedLandscape || orientation === 'LANDSCAPE' ? 'LANDSCAPE' : 'PORTRAIT';

  if (spec.forcedLandscape) {
    return {
      widthPx: Math.round(spec.widthMm * MM_TO_PX),
      heightPx: Math.round(spec.heightMm * MM_TO_PX),
      effectiveOrientation,
    };
  }

  const widthMm = effectiveOrientation === 'LANDSCAPE' ? spec.heightMm : spec.widthMm;
  const heightMm = effectiveOrientation === 'LANDSCAPE' ? spec.widthMm : spec.heightMm;

  return {
    widthPx: Math.round(widthMm * MM_TO_PX),
    heightPx: Math.round(heightMm * MM_TO_PX),
    effectiveOrientation,
  };
}

export function MobilePrintPreviewSheet({
  template,
  document: activeDocument,
  formData,
  branding,
  mode,
  paperSize,
  primaryLang,
  secondaryLang,
  copyLabel,
  patients,
  documents,
  profileSignatureUrl,
  downloadingKey,
  onSetPaperSize,
  onSetMode,
  onPrint,
  onDownloadPdf,
  onOpenQrModal,
  onClose,
}: MobilePrintPreviewSheetProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sheetMeasureRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState<number>(360);
  const [sheetHeightPx, setSheetHeightPx] = useState<number>(1123);
  const [zoomMode, setZoomMode] = useState<'fit' | 'custom'>('fit');
  const [customScale, setCustomScale] = useState<number>(1);

  const {widthPx: paperWidthPx, heightPx: pageHeightPx, effectiveOrientation} = useMemo(
    () => getSheetPixels(paperSize, template.orientation),
    [paperSize, template.orientation],
  );

  // Keep @page print rules synchronized with the chosen A4/A5 sheet size
  useEffect(() => {
    applyPrintPageSize(paperSize, template.orientation);
  }, [paperSize, template.orientation]);

  // Close cleanly on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Observe available stage width for exact Fit-to-Screen scaling
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateWidth = () => {
      setStageWidth(Math.max(240, el.clientWidth));
    };
    updateWidth();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Observe unscaled rendered paper height so the scaled wrapper reserves exact scroll height
  useEffect(() => {
    const el = sheetMeasureRef.current;
    if (!el) return;
    const updateHeight = () => {
      const nextH = Math.max(pageHeightPx, Math.ceil(el.scrollHeight || el.offsetHeight || pageHeightPx));
      setSheetHeightPx(nextH);
    };
    updateHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [pageHeightPx, paperSize, mode, formData]);

  const fitScale = useMemo(() => {
    const usableWidth = Math.max(220, stageWidth - 24);
    return Math.min(1, Number((usableWidth / paperWidthPx).toFixed(4)));
  }, [stageWidth, paperWidthPx]);

  const activeScale = zoomMode === 'fit' ? fitScale : customScale;
  const scaledWidth = Math.ceil(paperWidthPx * activeScale);
  const scaledHeight = Math.ceil(sheetHeightPx * activeScale);
  const estimatedPages = Math.max(1, Math.ceil((sheetHeightPx - 12) / pageHeightPx));
  const paperShortLabel = PAPER_SIZE_SPECS[paperSize]?.shortLabel ?? paperSize;
  const dimsLabel = formatPaperDimensionsLabel(paperSize, effectiveOrientation);
  const isLongBook = isLongBookPaper(paperSize);

  const handleZoomStep = (delta: number) => {
    const base = zoomMode === 'fit' ? fitScale : customScale;
    const next = Math.max(0.35, Math.min(1.5, Number((base + delta).toFixed(2))));
    setZoomMode('custom');
    setCustomScale(next);
  };

  const handleSelectPaper = (size: PaperSize) => {
    onSetPaperSize(size);
    setZoomMode('fit');
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex flex-col bg-slate-100 text-slate-900"
      role="dialog"
      aria-modal="true"
      aria-label={`Print preview sheet (${paperShortLabel})`}
    >
      {/* Top Header */}
      <header className="bg-white border-b border-slate-200 px-3 sm:px-4 py-2.5 safe-pt shrink-0 space-y-2">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <Printer className="w-4 h-4 text-navy shrink-0" />
              <h2 className="text-sm font-bold text-navy truncate">
                Print Preview · {paperShortLabel}
              </h2>
            </div>
            <p className="text-[11px] font-mono text-slate-500 tabular-nums truncate mt-0.5">
              {activeDocument?.uid ? `${activeDocument.uid} · ` : ''}
              {template.code} · {dimsLabel} · {estimatedPages}{' '}
              {estimatedPages === 1 ? 'page' : 'pages'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-md border border-slate-200 bg-white text-navy hover:bg-slate-50 shrink-0 cursor-pointer"
            aria-label="Close print preview"
          >
            <X className="w-4 h-4 text-navy" />
          </button>
        </div>

        {/* Dedicated A4 / A5 Sheet Toggle + Filled / Blank + Zoom Bar */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          {/* A4 / A5 Primary Format Switcher */}
          <div
            className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 border border-slate-200 rounded-md"
            role="group"
            aria-label="Paper size"
          >
            {(['A4', 'A5'] as const).map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => handleSelectPaper(size)}
                aria-pressed={paperSize === size}
                className={`min-h-[32px] px-3 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                  paperSize === size ? 'bg-navy text-white' : 'text-navy hover:bg-slate-200/70'
                }`}
              >
                {size}
              </button>
            ))}
            {isLongBook && (
              <span className="px-2 py-1 text-xs font-semibold rounded-sm bg-navy text-white whitespace-nowrap">
                {paperShortLabel}
              </span>
            )}
          </div>

          {/* Filled vs Blank Sheet Toggle */}
          <div
            className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 border border-slate-200 rounded-md"
            role="group"
            aria-label="Print content mode"
          >
            <button
              type="button"
              onClick={() => onSetMode('fill')}
              aria-pressed={mode === 'fill'}
              className={`min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                mode === 'fill' ? 'bg-navy text-white' : 'text-navy hover:bg-slate-200/70'
              }`}
            >
              Filled
            </button>
            <button
              type="button"
              onClick={() => onSetMode('blank')}
              aria-pressed={mode === 'blank'}
              className={`min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                mode === 'blank' ? 'bg-navy text-white' : 'text-navy hover:bg-slate-200/70'
              }`}
            >
              Blank
            </button>
          </div>

          {/* Scale / Fit Controls */}
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleZoomStep(-0.15)}
              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-md border border-slate-200 bg-white text-navy hover:bg-slate-50 cursor-pointer"
              aria-label="Zoom out"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5 text-navy" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (zoomMode === 'fit') {
                  setZoomMode('custom');
                  setCustomScale(1);
                } else {
                  setZoomMode('fit');
                }
              }}
              className="min-h-[32px] inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-mono font-semibold text-navy tabular-nums cursor-pointer"
              title={zoomMode === 'fit' ? 'Switch to 100% actual size' : 'Fit page to screen'}
            >
              {zoomMode === 'fit' ? (
                <Maximize2 className="w-3 h-3 text-navy" />
              ) : (
                <Minimize2 className="w-3 h-3 text-navy" />
              )}
              <span>{zoomMode === 'fit' ? `Fit ${Math.round(activeScale * 100)}%` : `${Math.round(activeScale * 100)}%`}</span>
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(0.15)}
              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-md border border-slate-200 bg-white text-navy hover:bg-slate-50 cursor-pointer"
              aria-label="Zoom in"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5 text-navy" />
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable Paper Stage */}
      <div
        ref={stageRef}
        className="flex-1 overflow-auto bg-slate-100 p-3 sm:p-5"
      >
        <div
          className="mx-auto relative"
          style={{
            width: `${scaledWidth}px`,
            height: `${scaledHeight}px`,
          }}
        >
          <div
            ref={sheetMeasureRef}
            className="origin-top-left bg-white border border-slate-300 relative"
            style={{
              width: `${paperWidthPx}px`,
              minHeight: `${pageHeightPx}px`,
              transform: `scale(${activeScale})`,
            }}
          >
            <ClinicalFormRenderer
              template={template}
              document={activeDocument}
              formData={formData}
              mode={mode}
              presentation="document"
              branding={branding}
              paperSize={paperSize}
              primaryLang={primaryLang}
              secondaryLang={secondaryLang}
              readOnly={true}
              onFieldChange={() => {}}
              profileSignatureUrl={profileSignatureUrl}
              copyLabel={copyLabel}
              patients={patients}
              documents={documents}
              onOpenQrModal={onOpenQrModal}
            />

            {/* Visual Page Break Guides for multi-page A4 / A5 sheets */}
            {estimatedPages > 1 &&
              Array.from({length: estimatedPages - 1}).map((_, idx) => {
                const topPx = (idx + 1) * pageHeightPx;
                return (
                  <div
                    key={idx}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-400 flex justify-end pr-2"
                    style={{top: `${topPx}px`}}
                  >
                    <span className="-mt-2.5 bg-slate-100 border border-slate-300 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-navy">
                      Page {idx + 2} · {paperShortLabel}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      </div>

      {/* Sticky Flat Monochrome Bottom Action Bar */}
      <footer className="bg-white border-t border-slate-200 px-3 py-2.5 safe-pb shrink-0">
        <div className="max-w-xl mx-auto grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
          >
            <FilePenLine className="w-4 h-4 text-navy shrink-0" />
            <span>Back to Edit</span>
          </button>

          <button
            type="button"
            disabled={downloadingKey === 'editor-pdf'}
            onClick={() => void onDownloadPdf()}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-navy bg-slate-50 text-xs font-semibold text-navy hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
          >
            {downloadingKey === 'editor-pdf' ? (
              <Loader2 className="w-4 h-4 text-navy animate-spin shrink-0" />
            ) : (
              <Download className="w-4 h-4 text-navy shrink-0" />
            )}
            <span>{downloadingKey === 'editor-pdf' ? 'Saving…' : `Save ${paperShortLabel} PDF`}</span>
          </button>

          <button
            type="button"
            onClick={() => void onPrint()}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
          >
            <Printer className="w-4 h-4 text-white shrink-0" />
            <span>Print {paperShortLabel}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
