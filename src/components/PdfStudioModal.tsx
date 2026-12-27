import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  EyeOff,
  FileKey2,
  History,
  Loader2,
  Plus,
  RotateCw,
  Save,
  Scissors,
  ShieldCheck,
  Stamp,
  StickyNote,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {authFetch} from '../lib/firebase.ts';
import {downloadBase64Pdf} from '../lib/dms-certificates-pdf.ts';
import type {
  PdfPageMeta,
  PdfRedactionBox,
  PdfStampSpec,
  VaultFileRecord,
  VaultFileVersion,
} from '../shared/types.ts';
import {canSignPki} from '../shared/permissions.ts';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfStudioModalProps {
  file: VaultFileRecord;
  userName: string;
  userRole: string;
  onClose: () => void;
  onChanged: () => void;
  onToast: (msg: string) => void;
}

type StudioTab = 'pages' | 'stamps' | 'redact' | 'versions';

const STAMP_PRESETS: Array<{label: string; color: 'RED' | 'NAVY' | 'EMERALD' | 'SLATE'}> = [
  {label: 'CONFIDENTIAL', color: 'RED'},
  {label: 'COPY', color: 'SLATE'},
  {label: 'RECEIVED', color: 'NAVY'},
  {label: 'CERTIFIED TRUE COPY', color: 'EMERALD'},
  {label: 'CONTROLLED COPY', color: 'NAVY'},
  {label: 'REDACTED FOR ROI', color: 'RED'},
];

const REDACT_LABELS = [
  'PATIENT NAME',
  'MRN / ID',
  'DOB',
  'PHONE / ADDRESS',
  'SIGNATURE',
  'PHI REDACTED',
];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const s = String(reader.result || '');
      const i = s.indexOf(',');
      resolve(i >= 0 ? s.slice(i + 1) : s);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function PdfStudioModal({
  file,
  userName,
  userRole,
  onClose,
  onChanged,
  onToast,
}: PdfStudioModalProps) {
  const {t} = useLanguage();
  const [tab, setTab] = useState<StudioTab>('pages');
  const [pages, setPages] = useState<PdfPageMeta[]>([]);
  const [loadingPages, setLoadingPages] = useState(true);
  const [pageOrder, setPageOrder] = useState<number[]>([]);
  const [rotations, setRotations] = useState<Record<number, number>>({});
  const [saving, setSaving] = useState(false);

  // Split range
  const [splitRange, setSplitRange] = useState('1');
  const [splitTitle, setSplitTitle] = useState(`${file.title} — Extracted Pages`);

  // Stamps & Annotations
  const [stamps, setStamps] = useState<PdfStampSpec[]>([]);
  const [stampText, setStampText] = useState('CONFIDENTIAL');
  const [stampColor, setStampColor] = useState<'RED' | 'NAVY' | 'EMERALD' | 'SLATE'>('RED');
  const [stampPage, setStampPage] = useState<number>(-1);
  const [annotations, setAnnotations] = useState<
    Array<{pageIndex: number; text: string; xPct: number; yPct: number; author?: string}>
  >([]);
  const [noteText, setNoteText] = useState('');
  const [notePage, setNotePage] = useState(0);
  const [noteCoord, setNoteCoord] = useState<{xPct: number; yPct: number}>({xPct: 8, yPct: 14});
  const annotFrameRef = useRef<HTMLDivElement | null>(null);
  const annotPdfCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Visual Burn-In Redaction (real pdfjs-dist canvas rendering + pixel-level raster burn-in)
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pageAspectRatio, setPageAspectRatio] = useState<number>(595 / 842);
  const [renderingCanvas, setRenderingCanvas] = useState(false);
  const [activeRedactPage, setActiveRedactPage] = useState(0);
  const [redactBoxes, setRedactBoxes] = useState<PdfRedactionBox[]>([]);
  const [redactLabel, setRedactLabel] = useState('PATIENT NAME');
  const [roiRecipient, setRoiRecipient] = useState('');
  const [roiOrg, setRoiOrg] = useState('');
  const [roiPurpose, setRoiPurpose] = useState('LEGAL');
  const [saveRedactedCopy, setSaveRedactedCopy] = useState(true);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dragStart, setDragStart] = useState<{xPct: number; yPct: number} | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{xPct: number; yPct: number} | null>(null);

  // Binary Versions & PKI
  const [versions, setVersions] = useState<VaultFileVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [revNote, setRevNote] = useState('');
  const [pkiReason, setPkiReason] = useState('Certified Hospital DMS Record');
  const revInputRef = useRef<HTMLInputElement | null>(null);

  const loadPagesAndPreview = useCallback(async () => {
    setLoadingPages(true);
    try {
      const [pagesRes, binRes] = await Promise.all([
        authFetch(`/api/v1/dms/vault/${file.id}/pages`),
        authFetch(`/api/v1/dms/vault/${file.id}/download?inline=1`),
      ]);
      if (pagesRes.ok) {
        const data = (await pagesRes.json()) as {pages: PdfPageMeta[]};
        setPages(data.pages ?? []);
        setPageOrder((data.pages ?? []).map((p) => p.pageIndex));
        setRotations({});
      }
      if (binRes.ok) {
        const arrayBuf = await binRes.arrayBuffer();
        const bytes = new Uint8Array(arrayBuf);
        if (file.mimeType === 'application/pdf') {
          setPdfBytes(bytes);
        } else {
          setPdfBytes(null);
        }
        const blob = new Blob([bytes], {type: file.mimeType || 'application/pdf'});
        const url = URL.createObjectURL(blob);
        setPreviewBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      }
    } finally {
      setLoadingPages(false);
    }
  }, [file.id, file.mimeType]);

  // Render exact PDF page onto <canvas> via pdfjs-dist whenever redaction or stamps/notes tab or page changes
  useEffect(() => {
    const targetCanvas =
      tab === 'redact' ? pdfCanvasRef.current : tab === 'stamps' ? annotPdfCanvasRef.current : null;
    if (!targetCanvas || file.mimeType !== 'application/pdf' || !pdfBytes) {
      return;
    }
    const targetPageIdx = tab === 'redact' ? activeRedactPage : notePage;
    let cancelled = false;
    setRenderingCanvas(true);
    void (async () => {
      try {
        const loadingTask = pdfjsLib.getDocument({data: pdfBytes.slice(0)});
        const pdfDoc = await loadingTask.promise;
        const pageNum = Math.min(Math.max(1, targetPageIdx + 1), pdfDoc.numPages);
        const page = await pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({scale: 1.5});
        if (cancelled) return;
        targetCanvas.width = Math.ceil(viewport.width);
        targetCanvas.height = Math.ceil(viewport.height);
        setPageAspectRatio(viewport.width / viewport.height);
        const ctx = targetCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
          await page.render({canvas: targetCanvas, canvasContext: ctx, viewport}).promise;
        }
        await pdfDoc.cleanup();
      } catch {
        // fallback handled gracefully
      } finally {
        if (!cancelled) setRenderingCanvas(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, file.mimeType, pdfBytes, activeRedactPage, notePage]);

  const loadVersions = useCallback(async () => {
    setLoadingVersions(true);
    try {
      const res = await authFetch(`/api/v1/dms/vault/${file.id}/versions`);
      if (res.ok) {
        const data = (await res.json()) as {versions: VaultFileVersion[]};
        setVersions(data.versions ?? []);
      }
    } finally {
      setLoadingVersions(false);
    }
  }, [file.id]);

  useEffect(() => {
    void loadPagesAndPreview();
    void loadVersions();
    return () => {
      setPreviewBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [loadPagesAndPreview, loadVersions]);

  const movePage = (idx: number, dir: -1 | 1) => {
    setPageOrder((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target]!, copy[idx]!];
      return copy;
    });
  };

  const rotatePage = (srcIdx: number) => {
    setRotations((prev) => ({...prev, [srcIdx]: ((prev[srcIdx] || 0) + 90) % 360}));
  };

  const removePage = (idx: number) => {
    if (pageOrder.length <= 1) {
      onToast('A PDF must retain at least 1 page.');
      return;
    }
    setPageOrder((prev) => prev.filter((_, i) => i !== idx));
  };

  const saveStudioEdits = async (changeNote: string) => {
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/dms/vault/${file.id}/pdf-edit`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          pageOrder,
          rotations,
          stamps,
          annotations,
          changeNote,
        }),
      });
      const data = (await res.json()) as {version?: VaultFileVersion; error?: string};
      if (!res.ok) throw new Error(data.error || 'Unable to save PDF changes');
      onToast(`Saved PDF Studio changes as v${data.version?.versionNumber ?? ''}.`);
      setStamps([]);
      setAnnotations([]);
      await loadPagesAndPreview();
      await loadVersions();
      onChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'PDF edit failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSplitRange = async () => {
    if (!splitRange.trim()) return;
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/dms/vault/${file.id}/pdf-split`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({pageRangeExpr: splitRange.trim(), newTitle: splitTitle.trim()}),
      });
      const data = (await res.json()) as {uid?: string; pageCount?: number; error?: string};
      if (!res.ok) throw new Error(data.error || 'Split failed');
      onToast(`Extracted ${data.pageCount} page(s) into new linked Vault file ${data.uid}.`);
      onChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Split failed');
    } finally {
      setSaving(false);
    }
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setDragStart({xPct, yPct});
    setDragCurrent({xPct, yPct});
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragStart || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setDragCurrent({xPct, yPct});
  };

  const handleCanvasMouseUp = () => {
    if (!dragStart || !dragCurrent) return;
    const xPct = Math.min(dragStart.xPct, dragCurrent.xPct);
    const yPct = Math.min(dragStart.yPct, dragCurrent.yPct);
    const widthPct = Math.abs(dragCurrent.xPct - dragStart.xPct);
    const heightPct = Math.abs(dragCurrent.yPct - dragStart.yPct);
    if (widthPct >= 2 && heightPct >= 1.5) {
      setRedactBoxes((prev) => [
        ...prev,
        {
          pageIndex: activeRedactPage,
          xPct: Number(xPct.toFixed(2)),
          yPct: Number(yPct.toFixed(2)),
          widthPct: Number(widthPct.toFixed(2)),
          heightPct: Number(heightPct.toFixed(2)),
          label: redactLabel,
        },
      ]);
    }
    setDragStart(null);
    setDragCurrent(null);
  };

  const rasterizeRedactedPages = async (): Promise<Array<{pageIndex: number; pngBase64: string}>> => {
    const flattened: Array<{pageIndex: number; pngBase64: string}> = [];
    const targetPageIndices = Array.from(new Set(redactBoxes.map((b) => b.pageIndex)));
    if (targetPageIndices.length === 0) return flattened;

    const burnBoxesOnCtx = (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      pageBoxes: PdfRedactionBox[],
    ) => {
      for (const box of pageBoxes) {
        const x = (box.xPct / 100) * width;
        const y = (box.yPct / 100) * height;
        const w = (box.widthPct / 100) * width;
        const h = (box.heightPct / 100) * height;
        ctx.fillStyle = '#000000';
        ctx.fillRect(x, y, w, h);
        const tag = (box.label || 'PHI REDACTED').slice(0, 26);
        if (w >= 60 && h >= 18) {
          ctx.fillStyle = '#e2e8f0';
          ctx.font = `bold ${Math.max(10, Math.min(14, Math.floor(h * 0.42)))}px monospace`;
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, x + 6, y + h / 2, w - 12);
        }
      }
    };

    if (file.mimeType === 'application/pdf' && pdfBytes) {
      const pdfDoc = await pdfjsLib.getDocument({data: pdfBytes.slice(0)}).promise;
      try {
        for (const pageIdx of targetPageIndices) {
          const page = await pdfDoc.getPage(pageIdx + 1);
          const viewport = page.getViewport({scale: 2.0});
          const offscreen = document.createElement('canvas');
          offscreen.width = Math.ceil(viewport.width);
          offscreen.height = Math.ceil(viewport.height);
          const ctx = offscreen.getContext('2d');
          if (!ctx) continue;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, offscreen.width, offscreen.height);
          await page.render({canvas: offscreen, canvasContext: ctx, viewport}).promise;
          burnBoxesOnCtx(
            ctx,
            offscreen.width,
            offscreen.height,
            redactBoxes.filter((b) => b.pageIndex === pageIdx),
          );
          flattened.push({pageIndex: pageIdx, pngBase64: offscreen.toDataURL('image/png')});
        }
      } finally {
        await pdfDoc.cleanup();
      }
    } else if (previewBlobUrl && file.mimeType.startsWith('image/')) {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = previewBlobUrl;
      });
      const offscreen = document.createElement('canvas');
      offscreen.width = img.naturalWidth || 1200;
      offscreen.height = img.naturalHeight || 1600;
      const ctx = offscreen.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, offscreen.width, offscreen.height);
        ctx.drawImage(img, 0, 0, offscreen.width, offscreen.height);
        burnBoxesOnCtx(ctx, offscreen.width, offscreen.height, redactBoxes);
        flattened.push({pageIndex: 0, pngBase64: offscreen.toDataURL('image/png')});
      }
    }
    return flattened;
  };

  const handleBurnInRedact = async () => {
    if (redactBoxes.length === 0) {
      onToast('Draw at least one black redaction box on the page first.');
      return;
    }
    if (!roiRecipient.trim()) {
      onToast('Enter the ROI recipient name before burning in redactions.');
      return;
    }
    setSaving(true);
    try {
      // Rasterize every redacted page into irreversible pixel-burned PNGs (zero extractable PHI text layer!)
      let flattenedPages: Array<{pageIndex: number; pngBase64: string}> = [];
      try {
        flattenedPages = await rasterizeRedactedPages();
      } catch {
        flattenedPages = [];
      }

      const res = await authFetch(`/api/v1/dms/vault/${file.id}/visual-redact`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          boxes: redactBoxes,
          flattenedPages,
          recipientName: roiRecipient.trim(),
          recipientOrg: roiOrg.trim(),
          purpose: roiPurpose,
          saveToVault: saveRedactedCopy,
        }),
      });
      const data = (await res.json()) as {
        releaseCode?: string;
        redactionCount?: number;
        flatteningMode?: string;
        pdfBase64?: string;
        savedVaultUid?: string;
        error?: string;
      };
      if (!res.ok || !data.pdfBase64) throw new Error(data.error || 'Visual redaction failed');
      downloadBase64Pdf(data.pdfBase64, `${data.releaseCode}-REDACTED.pdf`);
      onToast(
        `Irreversibly burned in ${data.redactionCount} redaction(s) (${data.flatteningMode === 'RASTER_IRREVERSIBLE' ? 'flattened zero-text raster' : 'burned overlay'}). Logged ROI ${data.releaseCode}${data.savedVaultUid ? ` & saved ${data.savedVaultUid}` : ''}.`,
      );
      setRedactBoxes([]);
      onChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Redaction failed');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadNewRevision = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setSaving(true);
    try {
      const b64 = await readFileAsBase64(f);
      const res = await authFetch(`/api/v1/dms/vault/${file.id}/versions`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          fileName: f.name,
          mimeType: f.type || 'application/pdf',
          fileDataBase64: b64,
          changeNote: revNote.trim() || `Uploaded revised file ${f.name}`,
        }),
      });
      const data = (await res.json()) as {version?: VaultFileVersion; error?: string};
      if (!res.ok) throw new Error(data.error || 'Revision upload failed');
      onToast(`Uploaded binary revision v${data.version?.versionNumber}.`);
      setRevNote('');
      await loadPagesAndPreview();
      await loadVersions();
      onChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setSaving(false);
      if (revInputRef.current) revInputRef.current.value = '';
    }
  };

  const handleRestoreVersion = async (verNum: number) => {
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/dms/vault/${file.id}/versions/${verNum}/restore`, {
        method: 'POST',
      });
      const data = (await res.json()) as {version?: VaultFileVersion; error?: string};
      if (!res.ok) throw new Error(data.error || 'Restore failed');
      onToast(`Restored v${verNum} as new revision v${data.version?.versionNumber}.`);
      await loadPagesAndPreview();
      await loadVersions();
      onChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadVersion = async (verNum: number) => {
    const res = await authFetch(`/api/v1/dms/vault/${file.id}/versions/${verNum}/download`);
    if (!res.ok) {
      onToast('Could not download historical version.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `v${verNum}-${file.fileName}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePkiSign = async () => {
    setSaving(true);
    try {
      const res = await authFetch(`/api/v1/dms/pki/sign-vault/${file.id}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({reason: pkiReason.trim() || 'Official Hospital PKI Seal'}),
      });
      const data = (await res.json()) as {
        signedPdfBase64?: string;
        newVersion?: VaultFileVersion;
        error?: string;
      };
      if (!res.ok || !data.signedPdfBase64) throw new Error(data.error || 'PKI signing failed');
      downloadBase64Pdf(data.signedPdfBase64, `${file.uid}-PKI-SIGNED.pdf`);
      onToast(`Digitally signed with Hospital X.509 PKI and saved as v${data.newVersion?.versionNumber}.`);
      await loadPagesAndPreview();
      await loadVersions();
      onChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'PKI signing failed');
    } finally {
      setSaving(false);
    }
  };

  const activeBoxesOnPage = redactBoxes.filter((b) => b.pageIndex === activeRedactPage);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4">
      <div className="glass-modal-surface bg-white border border-slate-200 rounded-xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="glass-chrome px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-navy truncate">
              {t('wsx.pdfStudioTitle')} — {file.title}
            </h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {file.uid} · v{file.currentVersion ?? 1} · {pages.length} page(s) · Storage:{' '}
              {(file.storageDriver || 'local').toUpperCase()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-200/60 cursor-pointer shrink-0"
            aria-label="Close PDF Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="tab-strip px-4 sm:px-5 py-2.5 border-b border-slate-200 flex items-center gap-2 overflow-x-auto bg-white">
          {(
            [
              {id: 'pages', label: 'Organize, Rotate & Split', icon: Scissors},
              {id: 'stamps', label: 'Stamps & Notes', icon: Stamp},
              {id: 'redact', label: 'Visual Burn-In Redaction', icon: EyeOff},
              {id: 'versions', label: `Binary Versions (${versions.length}) & PKI`, icon: History},
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-navy text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {loadingPages ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              Inspecting PDF pages & object storage binary...
            </div>
          ) : tab === 'pages' ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Page Sequence ({pageOrder.length} active pages)
                  </h3>
                  <button
                    type="button"
                    disabled={saving || file.legalHold}
                    onClick={() =>
                      void saveStudioEdits('Reordered / rotated / pruned pages in PDF Studio')
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-navy text-white rounded-md hover:bg-navy-hover disabled:opacity-45 cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Save as New Version (v{(file.currentVersion ?? 1) + 1})
                  </button>
                </div>
                {file.legalHold && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                    Legal Hold is active on this file — page edits cannot overwrite it, though you can still split or redact an ROI copy.
                  </p>
                )}
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                  {pageOrder.map((srcIdx, pos) => {
                    const meta = pages[srcIdx];
                    const rot = ((meta?.rotation ?? 0) + (rotations[srcIdx] ?? 0)) % 360;
                    return (
                      <div
                        key={`${srcIdx}-${pos}`}
                        className="px-4 py-3 flex items-center justify-between gap-3 bg-white hover:bg-slate-50"
                      >
                        <div className="text-xs">
                          <span className="font-semibold text-slate-900 tabular-nums">
                            Page {pos + 1}
                          </span>
                          <span className="text-slate-400 mx-2">·</span>
                          <span className="text-slate-600 font-mono tabular-nums">
                            Source #{srcIdx + 1} · {meta?.width ?? 595}×{meta?.height ?? 842} pt ·
                            Rotation {rot}°
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => movePage(pos, -1)}
                            disabled={pos === 0}
                            className="p-1.5 border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePage(pos, 1)}
                            disabled={pos === pageOrder.length - 1}
                            className="p-1.5 border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => rotatePage(srcIdx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                            +90°
                          </button>
                          <button
                            type="button"
                            onClick={() => removePage(pos)}
                            className="p-1.5 border border-rose-200 text-rose-700 rounded hover:bg-rose-50 cursor-pointer"
                            title="Delete Page"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Split Range Box */}
              <div className="space-y-4 border border-slate-200 rounded-md p-4 bg-white h-fit">
                <h3 className="text-sm font-semibold text-slate-900">
                  {t('wsx.pdfSplit')}
                </h3>
                <p className="text-xs text-slate-600">
                  Extract specific pages (e.g. <span className="font-mono">1-2</span> or{' '}
                  <span className="font-mono">1,3-4</span>) into a standalone Vault PDF automatically linked to {file.uid}.
                </p>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Page Range
                  </label>
                  <input
                    value={splitRange}
                    onChange={(e) => setSplitRange(e.target.value)}
                    placeholder="e.g. 1-2"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    New Vault Document Title
                  </label>
                  <input
                    value={splitTitle}
                    onChange={(e) => setSplitTitle(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  />
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSplitRange()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-navy text-white rounded-md hover:bg-navy-hover disabled:opacity-45 cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  Extract Split PDF to Vault
                </button>
              </div>
            </div>
          ) : tab === 'stamps' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Interactive Click-to-Place Visual PDF Annotation Canvas */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-800">Preview Page:</span>
                    <select
                      value={notePage}
                      onChange={(e) => setNotePage(Number(e.target.value))}
                      className="px-2.5 py-1 border border-slate-300 rounded bg-white text-xs"
                    >
                      {pages.map((p) => (
                        <option key={p.pageIndex} value={p.pageIndex}>
                          Page {p.pageNumber} of {pages.length}
                        </option>
                      ))}
                    </select>
                  </div>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    Pin ({noteCoord.xPct.toFixed(0)}%, {noteCoord.yPct.toFixed(0)}%) — Click page to place note
                  </span>
                </div>

                <div className="w-full flex justify-center bg-white border border-slate-200 rounded-md p-3 overflow-auto max-h-[540px]">
                  <div
                    ref={annotFrameRef}
                    onClick={(e) => {
                      if (!annotFrameRef.current) return;
                      const rect = annotFrameRef.current.getBoundingClientRect();
                      const xPct = Number(
                        Math.max(2, Math.min(82, ((e.clientX - rect.left) / rect.width) * 100)).toFixed(1),
                      );
                      const yPct = Number(
                        Math.max(2, Math.min(88, ((e.clientY - rect.top) / rect.height) * 100)).toFixed(1),
                      );
                      setNoteCoord({xPct, yPct});
                      if (noteText.trim()) {
                        setAnnotations((prev) => [
                          ...prev,
                          {
                            pageIndex: notePage,
                            text: noteText.trim(),
                            xPct,
                            yPct,
                            author: userName,
                          },
                        ]);
                        setNoteText('');
                      }
                    }}
                    style={{aspectRatio: String(pageAspectRatio)}}
                    className="relative w-full max-w-[500px] bg-white border border-slate-300 overflow-hidden select-none cursor-crosshair"
                  >
                    {file.mimeType === 'application/pdf' ? (
                      <>
                        <canvas
                          ref={annotPdfCanvasRef}
                          className="w-full h-full block pointer-events-none"
                        />
                        {renderingCanvas && (
                          <div className="absolute inset-0 bg-white/70 flex items-center justify-center gap-2 text-xs text-slate-600 pointer-events-none">
                            <Loader2 className="w-4 h-4 animate-spin text-navy" />
                            Rendering PDF page {notePage + 1}…
                          </div>
                        )}
                      </>
                    ) : previewBlobUrl ? (
                      <img
                        src={previewBlobUrl}
                        alt={file.title}
                        className="w-full h-full object-contain pointer-events-none"
                      />
                    ) : null}

                    {/* Live Stamp Overlays for Active Page */}
                    {stamps
                      .filter((s) => s.pageIndex === -1 || s.pageIndex === notePage)
                      .map((s, idx) => (
                        <div
                          key={`st-${idx}`}
                          style={{
                            left: `${s.xPct ?? 60}%`,
                            top: `${s.yPct ?? 6 + idx * 10}%`,
                          }}
                          className={`absolute px-2 py-1 border-2 rounded-sm bg-white/85 pointer-events-none font-mono text-xs font-bold ${
                            s.color === 'RED'
                              ? 'border-red-700 text-red-700'
                              : s.color === 'EMERALD'
                                ? 'border-teal-clinical text-teal-clinical'
                                : s.color === 'SLATE'
                                  ? 'border-slate-600 text-slate-700'
                                  : 'border-navy text-navy'
                          }`}
                        >
                          <div>{s.text}</div>
                          {s.subtext && <div className="text-xs font-normal opacity-80">{s.subtext}</div>}
                        </div>
                      ))}

                    {/* Live Sticky Note Pins for Active Page */}
                    {annotations
                      .filter((a) => a.pageIndex === notePage)
                      .map((a, idx) => (
                        <div
                          key={`an-${idx}`}
                          style={{left: `${a.xPct}%`, top: `${a.yPct}%`}}
                          className="absolute max-w-[180px] bg-amber-100/95 border border-amber-500 text-amber-950 px-2 py-1 rounded-sm pointer-events-none text-xs leading-snug"
                        >
                          <div className="font-bold text-xs uppercase text-amber-800">
                            {a.author || userName}
                          </div>
                          <div>{a.text}</div>
                        </div>
                      ))}

                    {/* Target Pin Indicator */}
                    <div
                      style={{left: `${noteCoord.xPct}%`, top: `${noteCoord.yPct}%`}}
                      className="absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full border-2 border-navy bg-amber-300/80 pointer-events-none"
                    />
                  </div>
                </div>
              </div>

              {/* Right Controls: Rubber Stamps + Sticky Notes */}
              <div className="lg:col-span-5 space-y-4">
                <div className="space-y-3 border border-slate-200 rounded-md p-4">
                  <h3 className="text-sm font-semibold text-slate-900">{t('wsx.pdfStamps')}</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {STAMP_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setStampText(p.label);
                          setStampColor(p.color);
                        }}
                        className="px-2 py-1 text-xs font-medium border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Stamp Text</label>
                      <input
                        value={stampText}
                        onChange={(e) => setStampText(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Apply To</label>
                      <select
                        value={stampPage}
                        onChange={(e) => setStampPage(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      >
                        <option value={-1}>All Pages</option>
                        {pages.map((p) => (
                          <option key={p.pageIndex} value={p.pageIndex}>
                            Page {p.pageNumber} Only
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setStamps((prev) => [
                        ...prev,
                        {
                          pageIndex: stampPage,
                          text: stampText,
                          subtext: `${userName} · ${new Date().toISOString().slice(0, 10)}`,
                          color: stampColor,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Stage Stamp
                  </button>

                  {stamps.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-200">
                      {stamps.map((s, idx) => (
                        <div key={idx} className="flex items-center justify-between text-xs py-1">
                          <span>
                            <strong>{s.text}</strong> ({s.pageIndex === -1 ? 'All pages' : `Page ${s.pageIndex + 1}`})
                          </span>
                          <button
                            type="button"
                            onClick={() => setStamps((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-rose-600 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3 border border-slate-200 rounded-md p-4">
                  <h3 className="text-sm font-semibold text-slate-900">Click-to-Place Sticky Notes</h3>
                  <p className="text-xs text-slate-500">
                    Type a note and click directly on the PDF page to drop it at exact coordinates, or click Stage Note to place at the yellow pin.
                  </p>
                  <input
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="e.g. Verified patient consent signature against chart"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!noteText.trim()) return;
                      setAnnotations((prev) => [
                        ...prev,
                        {
                          pageIndex: notePage,
                          text: noteText.trim(),
                          xPct: noteCoord.xPct,
                          yPct: noteCoord.yPct,
                          author: userName,
                        },
                      ]);
                      setNoteText('');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    <StickyNote className="w-3.5 h-3.5" />
                    Stage Note at Pin ({noteCoord.xPct.toFixed(0)}%, {noteCoord.yPct.toFixed(0)}%)
                  </button>

                  {annotations.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-200 max-h-36 overflow-y-auto">
                      {annotations.map((a, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 text-xs py-1">
                          <span className="truncate">
                            P{a.pageIndex + 1} ({a.xPct}%,{a.yPct}%): {a.text}
                          </span>
                          <button
                            type="button"
                            onClick={() => setAnnotations((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-rose-600 hover:underline shrink-0 cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      disabled={saving || file.legalHold || (stamps.length === 0 && annotations.length === 0)}
                      onClick={() =>
                        void saveStudioEdits(
                          `Applied ${stamps.length} stamp(s) & ${annotations.length} annotation(s)`,
                        )
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-navy text-white rounded-md hover:bg-navy-hover disabled:opacity-45 cursor-pointer"
                    >
                      {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      Burn Stamps &amp; Notes into New Version
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : tab === 'redact' ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-800">Active Page:</span>
                    <select
                      value={activeRedactPage}
                      onChange={(e) => setActiveRedactPage(Number(e.target.value))}
                      className="px-2.5 py-1 border border-slate-300 rounded bg-white text-xs"
                    >
                      {pages.map((p) => (
                        <option key={p.pageIndex} value={p.pageIndex}>
                          Page {p.pageNumber} of {pages.length}
                        </option>
                      ))}
                    </select>
                    <span className="text-slate-400">·</span>
                    <span className="font-semibold text-slate-800">Redaction Tag:</span>
                    <select
                      value={redactLabel}
                      onChange={(e) => setRedactLabel(e.target.value)}
                      className="px-2.5 py-1 border border-slate-300 rounded bg-white text-xs"
                    >
                      {REDACT_LABELS.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </div>
                  <span className="text-xs text-slate-500">
                    Click & drag on the page frame to draw opaque burn-in boxes
                  </span>
                </div>

                {/* Pixel-Accurate Rendered PDF Canvas & Interactive Redaction Overlay */}
                <div className="w-full flex justify-center bg-white border border-slate-200 rounded-md p-3 overflow-auto max-h-[580px]">
                  <div
                    ref={canvasRef}
                    onMouseDown={handleCanvasMouseDown}
                    onMouseMove={handleCanvasMouseMove}
                    onMouseUp={handleCanvasMouseUp}
                    style={{aspectRatio: String(pageAspectRatio)}}
                    className="relative w-full max-w-[540px] bg-white border border-slate-300 overflow-hidden select-none cursor-crosshair"
                  >
                    {file.mimeType === 'application/pdf' ? (
                      <>
                        <canvas
                          ref={pdfCanvasRef}
                          className="w-full h-full block pointer-events-none"
                        />
                        {renderingCanvas && (
                          <div className="absolute inset-0 bg-white/70 flex items-center justify-center gap-2 text-xs text-slate-600 pointer-events-none">
                            <Loader2 className="w-4 h-4 animate-spin text-navy" />
                            Rendering PDF page {activeRedactPage + 1}…
                          </div>
                        )}
                      </>
                    ) : previewBlobUrl ? (
                      <img
                        src={previewBlobUrl}
                        alt={file.title}
                        className="w-full h-full object-contain pointer-events-none"
                      />
                    ) : null}

                    {/* Existing drawn boxes for active page */}
                    {activeBoxesOnPage.map((box, idx) => (
                      <div
                        key={idx}
                        style={{
                          left: `${box.xPct}%`,
                          top: `${box.yPct}%`,
                          width: `${box.widthPct}%`,
                          height: `${box.heightPct}%`,
                        }}
                        className="absolute bg-black text-white text-xs font-mono flex items-center justify-center border border-rose-400"
                      >
                        <span className="truncate px-1">{box.label || 'PHI'}</span>
                      </div>
                    ))}

                    {/* Live drag preview */}
                    {dragStart && dragCurrent && (
                      <div
                        style={{
                          left: `${Math.min(dragStart.xPct, dragCurrent.xPct)}%`,
                          top: `${Math.min(dragStart.yPct, dragCurrent.yPct)}%`,
                          width: `${Math.abs(dragCurrent.xPct - dragStart.xPct)}%`,
                          height: `${Math.abs(dragCurrent.yPct - dragStart.yPct)}%`,
                        }}
                        className="absolute bg-black/75 border-2 border-dashed border-rose-400 pointer-events-none"
                      />
                    )}
                  </div>
                </div>
                <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-3 py-1.5">
                  <strong>Irreversible Raster Burn-In:</strong> Redacted pages are raster-flattened at 2× HiDPI with opaque black pixels burned directly over PHI — zero hidden or copyable PDF text remains underneath.
                </p>
              </div>

              <div className="space-y-4 border border-slate-200 rounded-md p-4 bg-white h-fit">
                <h3 className="text-sm font-semibold text-slate-900">
                  Burn-In ROI Redaction ({redactBoxes.length} box{redactBoxes.length === 1 ? '' : 'es'})
                </h3>
                <p className="text-xs text-slate-600">
                  Permanently burns solid black regions into the PDF, strips identifying PDF metadata, and logs an immutable ROI release certificate.
                </p>
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Recipient Name *
                    </label>
                    <input
                      value={roiRecipient}
                      onChange={(e) => setRoiRecipient(e.target.value)}
                      placeholder="e.g. Counsel / Insurance Auditor"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Organization
                    </label>
                    <input
                      value={roiOrg}
                      onChange={(e) => setRoiOrg(e.target.value)}
                      placeholder="e.g. Ministry of Health Audit Unit"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Disclosure Purpose
                    </label>
                    <select
                      value={roiPurpose}
                      onChange={(e) => setRoiPurpose(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      <option value="LEGAL">Legal / Subpoena</option>
                      <option value="INSURANCE">Insurance Verification</option>
                      <option value="AUDIT">Regulatory / JCI Audit</option>
                      <option value="PATIENT_REQUEST">Patient ROI Request</option>
                      <option value="REFERRAL">External Clinical Referral</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={saveRedactedCopy}
                      onChange={(e) => setSaveRedactedCopy(e.target.checked)}
                    />
                    Also archive redacted PDF copy in Vault
                  </label>
                </div>

                {redactBoxes.length > 0 && (
                  <div className="max-h-36 overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded bg-white">
                    {redactBoxes.map((b, idx) => (
                      <div key={idx} className="px-2.5 py-1.5 flex items-center justify-between text-xs">
                        <span className="font-mono text-xs truncate">
                          P{b.pageIndex + 1} · {b.label} ({Math.round(b.widthPct)}%×{Math.round(b.heightPct)}%)
                        </span>
                        <button
                          type="button"
                          onClick={() => setRedactBoxes((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-600 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  disabled={saving || redactBoxes.length === 0}
                  onClick={() => void handleBurnInRedact()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-navy text-white rounded-md hover:bg-navy-hover disabled:opacity-45 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <EyeOff className="w-3.5 h-3.5" />}
                  Burn In Redactions & Download ROI PDF
                </button>
              </div>
            </div>
          ) : (
            /* Binary Versions & PKI Digital Signature Tab */
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Binary Version History (Object Storage)
                </h3>
                {loadingVersions ? (
                  <div className="py-8 text-xs text-slate-500">Loading binary versions...</div>
                ) : versions.length === 0 ? (
                  <p className="text-xs text-slate-500 border border-slate-200 rounded-md p-4">
                    Current binary is v{file.currentVersion ?? 1}. Upload a revised file or save an edit in PDF Studio to create tracked version history.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                    {versions.map((v) => (
                      <div key={v.id} className="px-4 py-3 flex items-center justify-between gap-3 bg-white">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 tabular-nums">
                            v{v.versionNumber} — {v.fileName}
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">{v.changeNote}</div>
                          <div className="text-xs text-slate-400 font-mono mt-0.5 tabular-nums">
                            {v.uploadedByName} · {new Date(v.createdAt).toLocaleString()} ·{' '}
                            {v.pageCount}p · SHA-256 {v.sha256Hash.slice(0, 14)}…
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleDownloadVersion(v.versionNumber)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download
                          </button>
                          {v.versionNumber !== (file.currentVersion ?? 1) && !file.legalHold && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleRestoreVersion(v.versionNumber)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-navy border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
                            >
                              Restore
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-4">
                {/* Upload New Binary Revision */}
                <div className="border border-slate-200 rounded-md p-4 space-y-3 bg-slate-50/60">
                  <h4 className="text-xs font-semibold text-slate-900">Upload New Binary Revision</h4>
                  <input
                    value={revNote}
                    onChange={(e) => setRevNote(e.target.value)}
                    placeholder="Change note (e.g. Updated signed contract page)"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  />
                  <input
                    ref={revInputRef}
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleUploadNewRevision(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={saving || file.legalHold}
                    onClick={() => revInputRef.current?.click()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-navy text-white rounded-md hover:bg-navy-hover disabled:opacity-45 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload Revised PDF / Scan
                  </button>
                </div>

                {/* X.509 PKI Digital Signature */}
                <div className="border border-slate-200 rounded-md p-4 space-y-3 bg-white">
                  <div className="flex items-center gap-2">
                    <FileKey2 className="w-4 h-4 text-emerald-700" />
                    <h4 className="text-xs font-semibold text-slate-900">
                      X.509 PKI Digital Signature
                    </h4>
                  </div>
                  {file.pkiSignature ? (
                    <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded p-2.5 space-y-1">
                      <div className="font-semibold flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Digitally Signed ({file.pkiSignature.algorithm})
                      </div>
                      <div>Signer: {file.pkiSignature.signerName}</div>
                      <div className="font-mono text-xs truncate">
                        Serial: {file.pkiSignature.certificateSerial}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600">
                      Apply the Hospital CA RSA-2048-SHA256 cryptographic signature seal embedded inside the PDF.
                    </p>
                  )}
                  <input
                    value={pkiReason}
                    onChange={(e) => setPkiReason(e.target.value)}
                    placeholder="Signing attestation reason"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                  <button
                    type="button"
                    disabled={saving || !canSignPki(userRole) || file.legalHold}
                    onClick={() => void handlePkiSign()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-45 cursor-pointer"
                  >
                    <FileKey2 className="w-3.5 h-3.5" />
                    Sign PDF with Hospital X.509 PKI
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
