import {useEffect, useRef, useState} from 'react';
import {Check, PenTool, RotateCcw, Trash2, UserCheck, X} from 'lucide-react';
import type {FormLanguageCode} from '../shared/form-languages.ts';
import {isRtlLanguage, translateUi} from '../shared/i18n/index.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';

interface SignaturePadModalProps {
  title?: string;
  subtitle?: string;
  savedSignatureUrl?: string;
  lang?: FormLanguageCode;
  onSave: (dataUrl: string) => void;
  onClose: () => void;
}

interface StrokePoint {
  x: number;
  y: number;
}

interface Stroke {
  color: string;
  width: number;
  points: StrokePoint[];
}

function trimCanvasToDataUrl(source: HTMLCanvasElement): string {
  const ctx = source.getContext('2d');
  if (!ctx) return source.toDataURL('image/png');
  const {width, height} = source;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 8) {
        found = true;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!found) return source.toDataURL('image/png');

  const pad = 16;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(width - sx, maxX - minX + pad * 2);
  const sh = Math.min(height - sy, maxY - minY + pad * 2);

  const out = document.createElement('canvas');
  out.width = Math.max(1, sw);
  out.height = Math.max(1, sh);
  const outCtx = out.getContext('2d');
  if (!outCtx) return source.toDataURL('image/png');
  outCtx.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
  return out.toDataURL('image/png');
}

export function SignaturePadModal({
  title,
  subtitle,
  savedSignatureUrl,
  lang,
  onSave,
  onClose,
}: SignaturePadModalProps) {
  const {primaryLang} = useLanguage();
  const activeLang = lang ?? primaryLang;
  const resolvedTitle = title ?? translateUi('sig.title', activeLang);
  const resolvedSubtitle = subtitle ?? translateUi('sig.subtitle', activeLang);
  const isRtl = isRtlLanguage(activeLang);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const drawingRef = useRef(false);
  const [inkColor, setInkColor] = useState('#0F2942');
  const [strokeWidth, setStrokeWidth] = useState(2.6);

  const redrawCanvas = (allStrokes: Stroke[], currentStroke?: Stroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const renderList = currentStroke ? [...allStrokes, currentStroke] : allStrokes;
    for (const stroke of renderList) {
      if (stroke.points.length === 0) continue;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (stroke.points.length === 1) {
        const pt = stroke.points[0];
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, stroke.width / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length - 1; i += 1) {
          const midX = (stroke.points[i].x + stroke.points[i + 1].x) / 2;
          const midY = (stroke.points[i].y + stroke.points[i + 1].y) / 2;
          ctx.quadraticCurveTo(stroke.points[i].x, stroke.points[i].y, midX, midY);
        }
        const last = stroke.points[stroke.points.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  useEffect(() => {
    redrawCanvas(strokes);
  }, [strokes]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    const nextStroke: Stroke = {
      color: inkColor,
      width: strokeWidth * 2,
      points: [pt],
    };
    activeStrokeRef.current = nextStroke;
    redrawCanvas(strokes, nextStroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !activeStrokeRef.current) return;
    const pt = getPoint(e);
    activeStrokeRef.current.points.push(pt);
    redrawCanvas(strokes, activeStrokeRef.current);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished && finished.points.length > 0) {
      setStrokes((prev) => [...prev, finished]);
    }
  };

  const handleUndo = () => {
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    activeStrokeRef.current = null;
    setStrokes([]);
  };

  const handleApply = () => {
    const canvas = canvasRef.current;
    if (!canvas || strokes.length === 0) return;
    const dataUrl = trimCanvasToDataUrl(canvas);
    onSave(dataUrl);
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={resolvedTitle}
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-md overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <PenTool className="w-5 h-5 text-[#0F2942] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-[#0F2942]">{resolvedTitle}</h2>
              <p className="text-xs text-slate-600 mt-0.5">{resolvedSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={translateUi('sig.closeAria', activeLang)}
            className="p-1.5 rounded-sm bg-[#0F2942] text-white hover:bg-[#173A5C] cursor-pointer"
          >
            <X className="w-4 h-4 text-white" />
          </button>
        </div>

        {/* Controls Bar */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-700">{translateUi('sig.ink', activeLang)}:</span>
              {[
                {label: translateUi('sig.navy', activeLang), value: '#0F2942'},
                {label: translateUi('sig.black', activeLang), value: '#111827'},
              ].map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setInkColor(item.value)}
                  className={`px-2.5 py-1 rounded-sm text-xs font-semibold cursor-pointer ${
                    inkColor === item.value
                      ? 'bg-[#0F2942] text-white'
                      : 'bg-white border border-slate-300 text-[#0F2942] hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-700">{translateUi('sig.stroke', activeLang)}:</span>
              {[
                {label: translateUi('sig.fine', activeLang), value: 1.8},
                {label: translateUi('sig.medium', activeLang), value: 2.6},
                {label: translateUi('sig.bold', activeLang), value: 3.8},
              ].map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setStrokeWidth(item.value)}
                  className={`px-2.5 py-1 rounded-sm text-xs font-semibold cursor-pointer ${
                    strokeWidth === item.value
                      ? 'bg-[#0F2942] text-white'
                      : 'bg-white border border-slate-300 text-[#0F2942] hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={handleUndo}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-[#0F2942] text-xs font-semibold text-white hover:bg-[#173A5C] disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-white" />
              {translateUi('sig.undo', activeLang)}
            </button>
            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={handleClear}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-[#0F2942] text-xs font-semibold text-white hover:bg-[#173A5C] disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 text-white" />
              {translateUi('sig.clear', activeLang)}
            </button>
          </div>
        </div>

        {/* Drawing Surface */}
        <div className="p-5 bg-white">
          <div className="relative border-2 border-dashed border-slate-300 rounded-md bg-slate-50/40 overflow-hidden">
            {/* Baseline guide */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-8 right-8 bottom-12 border-b border-slate-300"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute start-8 bottom-5 text-xs font-mono uppercase tracking-wider text-slate-400"
            >
              {translateUi('sig.signAboveLine', activeLang)}
            </span>
            {strokes.length === 0 && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400 select-none"
              >
                {translateUi('sig.drawHere', activeLang)}
              </span>
            )}
            <canvas
              ref={canvasRef}
              width={1120}
              height={360}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="block w-full h-52 sm:h-60 touch-none cursor-crosshair select-none"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            {savedSignatureUrl && (
              <button
                type="button"
                onClick={() => onSave(savedSignatureUrl)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-sm bg-[#0F2942] text-xs font-semibold text-white hover:bg-[#173A5C] cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5 text-white" />
                {translateUi('sig.useSaved', activeLang)}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-sm bg-[#0F2942] text-xs font-semibold text-white hover:bg-[#173A5C] cursor-pointer"
            >
              {translateUi('form.cancel', activeLang)}
            </button>
            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-[#0F2942] text-xs font-semibold text-white hover:bg-[#173A5C] disabled:opacity-40 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 text-white" />
              {translateUi('sig.apply', activeLang)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
