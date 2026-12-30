/**
 * @module components/ClinicalOcrScanModal
 *
 * End-to-end Clinical Health Document Scanner & OCR-to-Ward Workflow:
 * 1. Multi-page capture queue (1–6 pages) via live rear camera, device camera, or Image/PDF upload
 * 2. Pre-OCR image cleanup toolbar (Rotate 90°, Auto-Contrast enhance, Margin Crop)
 * 3. Unified server-side Gemini Vision OCR extraction across all queued pages
 * 4. Side-by-side desktop split preview (Image & PDF), Critical Lab Alert banner,
 *    Existing Patient Lookup / Duplicate MRN guard, and full field editing
 * 5. Mandatory clinician approval saves to Hospital Ward, Patient Registry, Form Record,
 *    DMS Vault, plus native Word (.docx) & A4/A5 Print/PDF export + Recent Scans history
 */
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Columns2,
  Crop,
  Download,
  ExternalLink,
  FileText,
  History,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  RotateCw,
  ScanText,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {
  downloadClinicalDocxDocument,
  printClinicalOcrDocument,
} from '../lib/word-export.ts';
import {
  STANDARD_HOSPITAL_WARDS,
  type ClinicalOcrDocumentType,
  type CommitOcrToWardResponse,
  type ExtractedClinicalDocument,
  type ExtractedLabRow,
  type ExtractedMedicationRow,
  type OcrDuplicateMatch,
  type OcrPrefillPatient,
  type RecentOcrScanItem,
  type ScanDocumentOcrResponse,
  type ScanDocumentTemplateSuggestion,
  type SplitOcrBatchItem,
} from '../shared/ocr-ward-types.ts';
import type {DocumentTemplate, PatientRecord} from '../shared/types.ts';

interface ClinicalOcrScanModalProps {
  open: boolean;
  hospitalName: string;
  templates: DocumentTemplate[];
  patients?: PatientRecord[];
  initialPatient?: OcrPrefillPatient | null;
  onClose: () => void;
  onSavedToWard: (result: CommitOcrToWardResponse) => void;
  onOpenCreatedDocument: (docId: number) => void;
}

type ModalStage = 'capture' | 'scanning' | 'review' | 'saving' | 'saved';
type ModalMode = 'scanner' | 'history';

interface QueuedScanPage {
  id: string;
  fileName: string;
  mimeType: string;
  base64: string;
  previewUrl: string | null;
  isPdf: boolean;
  enhanced?: boolean;
}

const MAX_PAGES = 6;

const DOC_TYPE_OPTIONS: Array<{value: ClinicalOcrDocumentType; label: string}> = [
  {value: 'LAB', label: 'Laboratory Result'},
  {value: 'RADIOLOGY', label: 'Radiology / Imaging Report'},
  {value: 'DISCHARGE', label: 'Discharge Summary'},
  {value: 'PRESCRIPTION', label: 'Prescription / Medication Sheet'},
  {value: 'NOTE', label: 'Clinical Progress / Ward Note'},
  {value: 'CONSENT', label: 'Signed Consent Form'},
  {value: 'REFERRAL', label: 'Referral Letter'},
  {value: 'OTHER', label: 'Other Health Document'},
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Unable to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], {type: mimeType}));
}

function transformImageDataUrl(
  dataUrl: string,
  op: 'rotate90' | 'contrast' | 'cropMargins' | 'autoEdgeCrop',
): Promise<{dataUrl: string; base64: string}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable.'));
        return;
      }

      if (op === 'rotate90') {
        canvas.width = img.height;
        canvas.height = img.width;
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
      } else if (op === 'autoEdgeCrop') {
        // Luminance-based automatic document border detection & deskew crop
        const probeW = Math.min(320, img.width);
        const probeH = Math.max(1, Math.round((img.height / Math.max(1, img.width)) * probeW));
        const probe = document.createElement('canvas');
        probe.width = probeW;
        probe.height = probeH;
        const pCtx = probe.getContext('2d');
        let minX = 0;
        let minY = 0;
        let maxX = probeW - 1;
        let maxY = probeH - 1;
        if (pCtx) {
          pCtx.drawImage(img, 0, 0, probeW, probeH);
          const pixels = pCtx.getImageData(0, 0, probeW, probeH).data;
          // Sample corner luminance to determine background darkness
          const lumAt = (x: number, y: number) => {
            const idx = (y * probeW + x) * 4;
            return 0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2];
          };
          const cornerAvg =
            (lumAt(2, 2) + lumAt(probeW - 3, 2) + lumAt(2, probeH - 3) + lumAt(probeW - 3, probeH - 3)) / 4;
          const threshold = Math.min(200, Math.max(95, cornerAvg + 28));
          let found = false;
          let bx0 = probeW;
          let by0 = probeH;
          let bx1 = 0;
          let by1 = 0;
          for (let y = 0; y < probeH; y += 2) {
            for (let x = 0; x < probeW; x += 2) {
              if (lumAt(x, y) >= threshold) {
                found = true;
                if (x < bx0) bx0 = x;
                if (x > bx1) bx1 = x;
                if (y < by0) by0 = y;
                if (y > by1) by1 = y;
              }
            }
          }
          if (found && bx1 - bx0 > probeW * 0.35 && by1 - by0 > probeH * 0.35) {
            minX = Math.max(0, bx0 - 4);
            minY = Math.max(0, by0 - 4);
            maxX = Math.min(probeW - 1, bx1 + 4);
            maxY = Math.min(probeH - 1, by1 + 4);
          }
        }
        const sx = Math.round((minX / probeW) * img.width);
        const sy = Math.round((minY / probeH) * img.height);
        const sw = Math.max(200, Math.round(((maxX - minX + 1) / probeW) * img.width));
        const sh = Math.max(200, Math.round(((maxY - minY + 1) / probeH) * img.height));
        canvas.width = sw;
        canvas.height = sh;
        ctx.filter = 'contrast(118%) brightness(104%)';
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      } else if (op === 'cropMargins') {
        const marginX = Math.round(img.width * 0.06);
        const marginY = Math.round(img.height * 0.06);
        const cw = Math.max(200, img.width - marginX * 2);
        const ch = Math.max(200, img.height - marginY * 2);
        canvas.width = cw;
        canvas.height = ch;
        ctx.drawImage(img, marginX, marginY, cw, ch, 0, 0, cw, ch);
      } else {
        // High-contrast clinical document enhancement
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.filter = 'grayscale(100%) contrast(145%) brightness(108%)';
        ctx.drawImage(img, 0, 0);
      }

      const outUrl = canvas.toDataURL('image/jpeg', 0.9);
      resolve({
        dataUrl: outUrl,
        base64: outUrl.slice(outUrl.indexOf(',') + 1),
      });
    };
    img.onerror = () => reject(new Error('Unable to process scanned image.'));
    img.src = dataUrl;
  });
}

export function ClinicalOcrScanModal({
  open,
  hospitalName,
  templates,
  patients = [],
  initialPatient = null,
  onClose,
  onSavedToWard,
  onOpenCreatedDocument,
}: ClinicalOcrScanModalProps) {
  const [mode, setMode] = useState<ModalMode>('scanner');
  const [stage, setStage] = useState<ModalStage>('capture');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [processingPageId, setProcessingPageId] = useState<string | null>(null);

  // Multi-page scan queue
  const [queuedPages, setQueuedPages] = useState<QueuedScanPage[]>([]);
  const [activePreviewIdx, setActivePreviewIdx] = useState(0);
  const [showSourcePreview, setShowSourcePreview] = useState(true);
  const [showRawText, setShowRawText] = useState(false);
  const [pdfZoomed, setPdfZoomed] = useState(false);
  const blobUrlsRef = useRef<string[]>([]);

  // Recent Scans History
  const [recentScans, setRecentScans] = useState<RecentOcrScanItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Reviewed OCR data + ward filing selection
  const [extracted, setExtracted] = useState<ExtractedClinicalDocument | null>(null);
  const [scannedPageCount, setScannedPageCount] = useState(1);
  const [suggestedTemplates, setSuggestedTemplates] = useState<ScanDocumentTemplateSuggestion[]>([]);
  const [availableWards, setAvailableWards] = useState<string[]>(STANDARD_HOSPITAL_WARDS);
  const [selectedWard, setSelectedWard] = useState(
    initialPatient?.wardUnit || 'General Medical Ward',
  );
  const [bedLabel, setBedLabel] = useState(initialPatient?.bedLabel || '');
  const [selectedTemplateCode, setSelectedTemplateCode] = useState('');
  const [archiveToVault, setArchiveToVault] = useState(true);
  const [autoSplitBatch, setAutoSplitBatch] = useState(false);
  const [syncMedicationsToEmar, setSyncMedicationsToEmar] = useState(true);
  const [duplicateMatch, setDuplicateMatch] = useState<OcrDuplicateMatch | null>(null);
  const [splitDocuments, setSplitDocuments] = useState<SplitOcrBatchItem[]>([]);
  const [activeSplitIdx, setActiveSplitIdx] = useState(0);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [diagnosesInput, setDiagnosesInput] = useState('');
  const [patientLookupQuery, setPatientLookupQuery] = useState('');
  const [showPatientPicker, setShowPatientPicker] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);

  // Commit result
  const [savedResult, setSavedResult] = useState<CommitOcrToWardResponse | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement | null>(null);

  const revokeAllBlobUrls = useCallback(() => {
    for (const url of blobUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    blobUrlsRef.current = [];
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const resetWorkflow = useCallback(() => {
    stopCamera();
    revokeAllBlobUrls();
    setMode('scanner');
    setStage('capture');
    setScanError(null);
    setCameraError(null);
    setQueuedPages([]);
    setActivePreviewIdx(0);
    setExtracted(null);
    setScannedPageCount(1);
    setSuggestedTemplates([]);
    setAvailableWards(STANDARD_HOSPITAL_WARDS);
    setSelectedWard(initialPatient?.wardUnit || 'General Medical Ward');
    setBedLabel(initialPatient?.bedLabel || '');
    setSelectedTemplateCode('');
    setArchiveToVault(true);
    setReviewConfirmed(false);
    setDiagnosesInput('');
    setPatientLookupQuery('');
    setShowPatientPicker(false);
    setSavedResult(null);
    setShowSourcePreview(true);
    setShowRawText(false);
    setPdfZoomed(false);
  }, [initialPatient?.bedLabel, initialPatient?.wardUnit, revokeAllBlobUrls, stopCamera]);

  useEffect(() => {
    if (!open) {
      stopCamera();
    } else if (initialPatient) {
      if (initialPatient.wardUnit) setSelectedWard(initialPatient.wardUnit);
      if (initialPatient.bedLabel) setBedLabel(initialPatient.bedLabel);
    }
    return () => stopCamera();
  }, [open, initialPatient, stopCamera]);

  useEffect(() => {
    return () => {
      revokeAllBlobUrls();
    };
  }, [revokeAllBlobUrls]);

  const loadRecentScans = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await authFetch('/api/v1/ocr/recent-scans');
      const data = (await res.json().catch(() => ({}))) as {scans?: RecentOcrScanItem[]};
      if (res.ok && Array.isArray(data.scans)) {
        setRecentScans(data.scans);
      }
    } catch {
      // Ignore transient history load failure
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (open && mode === 'history') {
      void loadRecentScans();
    }
  }, [open, mode, loadRecentScans]);

  const startLiveCamera = useCallback(async () => {
    setCameraError(null);
    setScanError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera preview is unavailable in this browser. Use Device Camera or Upload File below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: {ideal: 'environment'},
          width: {ideal: 1600},
          height: {ideal: 1200},
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError('Camera access was denied or unavailable. Use Device Camera or Upload File instead.');
    }
  }, []);

  const appendPageToQueue = useCallback((page: QueuedScanPage) => {
    setQueuedPages((prev) => {
      if (prev.length >= MAX_PAGES) {
        setScanError(`Maximum of ${MAX_PAGES} pages per clinical OCR batch reached.`);
        return prev;
      }
      const next = [...prev, page];
      setActivePreviewIdx(next.length - 1);
      return next;
    });
  }, []);

  const handleCaptureCameraFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera stream is still initializing. Wait a moment and capture again.');
      return;
    }
    const maxDim = 1800;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    appendPageToQueue({
      id: `pg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fileName: `ward-scan-${stamp}.jpg`,
      mimeType: 'image/jpeg',
      base64,
      previewUrl: dataUrl,
      isPdf: false,
    });
    stopCamera();
  }, [appendPageToQueue, stopCamera]);

  const handleSelectFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      setScanError(null);
      const remaining = Math.max(0, MAX_PAGES - queuedPages.length);
      if (remaining === 0) {
        setScanError(`Maximum of ${MAX_PAGES} pages reached. Remove a page or run OCR now.`);
        return;
      }
      const picked = Array.from(files).slice(0, remaining);
      for (const file of picked) {
        const mime = file.type || 'image/jpeg';
        if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(mime)) {
          setScanError('Only JPEG, PNG, WebP photos, and PDF clinical documents are supported.');
          continue;
        }
        if (file.size > 10 * 1024 * 1024) {
          setScanError(`"${file.name}" exceeds the 10 MB per-page limit.`);
          continue;
        }
        try {
          const base64 = await fileToBase64(file);
          const isPdf = mime === 'application/pdf';
          let previewUrl: string | null = null;
          if (isPdf) {
            previewUrl = base64ToBlobUrl(base64, 'application/pdf');
            blobUrlsRef.current.push(previewUrl);
          } else if (mime.startsWith('image/')) {
            previewUrl = `data:${mime};base64,${base64}`;
          }
          appendPageToQueue({
            id: `pg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            fileName: file.name || (isPdf ? 'clinical-document.pdf' : 'health-document.jpg'),
            mimeType: mime,
            base64,
            previewUrl,
            isPdf,
          });
        } catch (err) {
          setScanError(err instanceof Error ? err.message : 'Unable to read selected file.');
        }
      }
    },
    [appendPageToQueue, queuedPages.length],
  );

  const handleTransformPage = useCallback(
    async (pageId: string, op: 'rotate90' | 'contrast' | 'cropMargins' | 'autoEdgeCrop') => {
      const target = queuedPages.find((p) => p.id === pageId);
      if (!target || target.isPdf || !target.previewUrl) return;
      setProcessingPageId(pageId);
      try {
        const transformed = await transformImageDataUrl(target.previewUrl, op);
        setQueuedPages((prev) =>
          prev.map((p) =>
            p.id === pageId
              ? {
                  ...p,
                  mimeType: 'image/jpeg',
                  base64: transformed.base64,
                  previewUrl: transformed.dataUrl,
                  enhanced: op === 'contrast' || op === 'autoEdgeCrop' ? true : p.enhanced,
                }
              : p,
          ),
        );
      } catch (err) {
        setScanError(err instanceof Error ? err.message : 'Image cleanup failed.');
      } finally {
        setProcessingPageId(null);
      }
    },
    [queuedPages],
  );

  const moveQueuedPage = useCallback((idx: number, dir: -1 | 1) => {
    setQueuedPages((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setActivePreviewIdx((cur) => Math.max(0, cur + dir));
  }, []);

  const runServerOcrOnQueue = useCallback(async () => {
    if (queuedPages.length === 0) return;
    stopCamera();
    setScanError(null);
    setDuplicateMatch(null);
    setSplitDocuments([]);
    setActiveSplitIdx(0);
    setStage('scanning');

    try {
      const payload =
        queuedPages.length === 1
          ? {
              fileName: queuedPages[0].fileName,
              mimeType: queuedPages[0].mimeType,
              fileDataBase64: queuedPages[0].base64,
            }
          : {
              pages: queuedPages.map((p) => ({
                fileName: p.fileName,
                mimeType: p.mimeType,
                fileDataBase64: p.base64,
              })),
              autoSplit: autoSplitBatch,
            };

      const res = await authFetch('/api/v1/ocr/scan-document', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<ScanDocumentOcrResponse> & {
        error?: string;
      };
      if (!res.ok || !data.extracted) {
        throw new Error(data.error || `Document OCR failed (${res.status}).`);
      }

      // Apply optional initialPatient prefill when launched directly from a patient's chart
      const ext: ExtractedClinicalDocument = {
        ...data.extracted,
        patientName: data.extracted.patientName || initialPatient?.fullName || '',
        patientMrn: data.extracted.patientMrn || initialPatient?.mrn || '',
        patientDob: data.extracted.patientDob || initialPatient?.dateOfBirth || '',
        patientSex: data.extracted.patientSex || initialPatient?.sex || '',
      };

      setExtracted(ext);
      setDuplicateMatch(data.duplicateMatch ?? null);
      setSplitDocuments(Array.isArray(data.splitDocuments) ? data.splitDocuments : []);
      setActiveSplitIdx(0);
      setScannedPageCount(data.pageCount || queuedPages.length);
      setDiagnosesInput(ext.diagnoses.join(', '));
      const wards = data.availableWards?.length ? data.availableWards : STANDARD_HOSPITAL_WARDS;
      setAvailableWards(
        Array.from(new Set([initialPatient?.wardUnit, ...wards].filter(Boolean) as string[])),
      );
      setSelectedWard(
        initialPatient?.wardUnit || ext.suggestedWard || wards[0] || 'General Medical Ward',
      );
      setBedLabel(initialPatient?.bedLabel || ext.bedLabel || '');

      const sug = data.suggestedTemplates?.length
        ? data.suggestedTemplates
        : templates.slice(0, 12).map((t) => ({
            code: t.code,
            title: t.title,
            departmentCode: t.departmentCode,
            documentType: t.documentType,
          }));
      setSuggestedTemplates(sug);
      setSelectedTemplateCode(sug[0]?.code || templates[0]?.code || '');
      setActivePreviewIdx(0);
      setReviewConfirmed(false);
      setStage('review');
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to scan health document.');
      setStage('capture');
    }
  }, [autoSplitBatch, initialPatient, queuedPages, stopCamera, templates]);

  // Critical & abnormal lab alerts
  const criticalLabs = useMemo(
    () => (extracted ? extracted.labResults.filter((r) => r.flag === 'CRITICAL') : []),
    [extracted],
  );
  const abnormalLabsCount = useMemo(
    () =>
      extracted
        ? extracted.labResults.filter((r) => r.flag === 'HIGH' || r.flag === 'LOW').length
        : 0,
    [extracted],
  );

  // Automatic duplicate / existing patient match detection
  const matchedExistingPatient = useMemo(() => {
    if (!extracted || patients.length === 0) return null;
    const mrn = extracted.patientMrn.trim().toUpperCase();
    const name = extracted.patientName.trim().toLowerCase();
    if (mrn) {
      const byMrn = patients.find((p) => p.mrn.trim().toUpperCase() === mrn);
      if (byMrn) return byMrn;
    }
    if (name && name.length >= 4) {
      const byName = patients.find((p) => p.fullName.trim().toLowerCase() === name);
      if (byName) return byName;
    }
    return null;
  }, [extracted, patients]);

  const filteredLookupPatients = useMemo(() => {
    const q = patientLookupQuery.trim().toLowerCase();
    if (!q) return patients.slice(0, 6);
    return patients
      .filter(
        (p) =>
          p.fullName.toLowerCase().includes(q) ||
          p.mrn.toLowerCase().includes(q) ||
          (p.wardUnit || '').toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [patientLookupQuery, patients]);

  const applyExistingPatient = useCallback((p: PatientRecord) => {
    setExtracted((prev) =>
      prev
        ? {
            ...prev,
            patientName: p.fullName,
            patientMrn: p.mrn.toUpperCase(),
            patientDob: p.dateOfBirth || prev.patientDob,
            patientSex: p.sex || prev.patientSex,
          }
        : prev,
    );
    const ward = p.wardUnit?.trim();
    if (ward) {
      setAvailableWards((prev) => Array.from(new Set([ward, ...prev])));
      setSelectedWard(ward);
    }
    if (p.bedLabel) setBedLabel(p.bedLabel);
    setShowPatientPicker(false);
    setPatientLookupQuery('');
  }, []);

  const buildCurrentExportParams = useCallback(() => {
    if (!extracted) return null;
    const cleanedDiagnoses = diagnosesInput
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      hospitalName,
      wardUnit: savedResult?.wardUnit || selectedWard,
      bedLabel: savedResult?.patient?.bedLabel || bedLabel,
      documentUid: savedResult?.document.uid,
      verificationCode: savedResult?.document.verificationCode,
      extracted: {
        ...extracted,
        diagnoses: cleanedDiagnoses.length ? cleanedDiagnoses : extracted.diagnoses,
      },
    };
  }, [bedLabel, diagnosesInput, extracted, hospitalName, savedResult, selectedWard]);

  const handleDownloadDocx = useCallback(async () => {
    const params = buildCurrentExportParams();
    if (!params) return;
    setExportingDocx(true);
    try {
      await downloadClinicalDocxDocument(params);
    } finally {
      setExportingDocx(false);
    }
  }, [buildCurrentExportParams]);

  const handleCommitToWard = useCallback(async () => {
    if (!extracted || !reviewConfirmed) return;
    setScanError(null);
    setStage('saving');

    const cleanedDiagnoses = diagnosesInput
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const reviewedPayload: ExtractedClinicalDocument = {
      ...extracted,
      diagnoses: cleanedDiagnoses,
      suggestedWard: selectedWard,
      bedLabel,
    };

    const primaryPage = queuedPages[0];

    try {
      const res = await authFetch('/api/v1/ocr/commit-to-ward', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          confirmedByClinician: true,
          templateCode:
            selectedTemplateCode || suggestedTemplates[0]?.code || templates[0]?.code || 'OPD-SOAP-01',
          departmentCode:
            suggestedTemplates.find((t) => t.code === selectedTemplateCode)?.departmentCode ||
            extracted.suggestedDepartmentCode ||
            'MED',
          wardUnit: selectedWard,
          bedLabel,
          extracted: reviewedPayload,
          archiveToVault,
          sourceFileName: archiveToVault ? primaryPage?.fileName : undefined,
          sourceMimeType: archiveToVault ? primaryPage?.mimeType : undefined,
          sourceFileBase64: archiveToVault ? primaryPage?.base64 : undefined,
          sourcePages:
            archiveToVault && queuedPages.length > 1
              ? queuedPages.map((p) => ({
                  fileName: p.fileName,
                  mimeType: p.mimeType,
                  fileDataBase64: p.base64,
                }))
              : undefined,
          allowDuplicate: Boolean(duplicateMatch),
          syncMedicationsToEmar,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<CommitOcrToWardResponse> & {
        error?: string;
      };
      if (!res.ok || !data.ok || !data.document) {
        throw new Error(data.error || `Unable to save reviewed record (${res.status}).`);
      }

      setExtracted(reviewedPayload);
      setSavedResult(data as CommitOcrToWardResponse);
      setStage('saved');
      onSavedToWard(data as CommitOcrToWardResponse);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to save reviewed record to ward.');
      setStage('review');
    }
  }, [
    archiveToVault,
    bedLabel,
    diagnosesInput,
    duplicateMatch,
    extracted,
    onSavedToWard,
    queuedPages,
    reviewConfirmed,
    selectedTemplateCode,
    selectedWard,
    suggestedTemplates,
    syncMedicationsToEmar,
    templates,
  ]);

  const updateLabRow = (idx: number, patch: Partial<ExtractedLabRow>) => {
    setExtracted((prev) => {
      if (!prev) return prev;
      const next = [...prev.labResults];
      next[idx] = {...next[idx], ...patch};
      return {...prev, labResults: next};
    });
  };

  const updateMedRow = (idx: number, patch: Partial<ExtractedMedicationRow>) => {
    setExtracted((prev) => {
      if (!prev) return prev;
      const next = [...prev.medications];
      next[idx] = {...next[idx], ...patch};
      return {...prev, medications: next};
    });
  };

  if (!open) return null;

  const activePreviewPage = queuedPages[activePreviewIdx] || queuedPages[0] || null;
  const isSplitDesktopReview =
    mode === 'scanner' && stage === 'review' && showSourcePreview && Boolean(activePreviewPage?.previewUrl);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="clinical-ocr-scan-title"
    >
      <div
        className={`w-full h-[100dvh] sm:h-auto sm:max-h-[94vh] ${
          isSplitDesktopReview ? 'sm:max-w-6xl' : 'sm:max-w-4xl'
        } bg-white sm:rounded-xl border border-slate-200 flex flex-col overflow-hidden transition-all`}
      >
        {/* Compact Clinical Header */}
        <div className="shrink-0 px-4 py-3 border-b border-slate-200 bg-white flex items-center justify-between gap-2 safe-pt">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-navy text-white flex items-center justify-center shrink-0">
              <ScanText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="clinical-ocr-scan-title" className="text-sm sm:text-base font-bold text-navy truncate">
                Scan Results &amp; Convert to Ward
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                {mode === 'history' && 'Recent clinician-verified OCR scans saved into wards'}
                {mode === 'scanner' && stage === 'capture' &&
                  (initialPatient?.fullName
                    ? `Scanning for ${initialPatient.fullName}${initialPatient.mrn ? ` (${initialPatient.mrn})` : ''} · Multi-page up to ${MAX_PAGES} pages`
                    : `Step 1 of 3 · Capture or upload 1–${MAX_PAGES} paper result pages / PDFs`)}
                {mode === 'scanner' && stage === 'scanning' &&
                  `Step 2 of 3 · Extracting structured clinical data from ${queuedPages.length} page(s)`}
                {mode === 'scanner' && stage === 'review' &&
                  `Step 2 of 3 · Review & confirm extracted clinical data (${scannedPageCount} page${scannedPageCount > 1 ? 's' : ''})`}
                {mode === 'scanner' && stage === 'saving' &&
                  'Step 3 of 3 · Saving verified record to hospital ward & system'}
                {mode === 'scanner' && stage === 'saved' &&
                  'Complete · Saved into Ward Chart, Patient Registry & System'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setMode('scanner')}
                className={`min-h-[34px] px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                  mode === 'scanner' ? 'bg-navy text-white' : 'text-slate-600 hover:text-navy'
                }`}
              >
                <ScanText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Scanner</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('history')}
                className={`min-h-[34px] px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                  mode === 'history' ? 'bg-navy text-white' : 'text-slate-600 hover:text-navy'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Recent</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                resetWorkflow();
                onClose();
              }}
              aria-label="Close scanner"
              className="w-10 h-10 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:text-navy cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* MODE: RECENT SCANS HISTORY */}
        {mode === 'history' ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-50 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-navy">
                Recent OCR-to-Ward Records ({recentScans.length})
              </div>
              <button
                type="button"
                onClick={() => void loadRecentScans()}
                className="min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {loadingHistory ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                <Loader2 className="w-6 h-6 text-navy animate-spin mx-auto" />
              </div>
            ) : recentScans.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
                <ScanText className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-sm font-bold text-navy">No OCR Scans Saved Yet</div>
                <p className="text-xs text-slate-500">
                  Scanned and clinician-approved health records appear here for quick chart access.
                </p>
                <button
                  type="button"
                  onClick={() => setMode('scanner')}
                  className="mt-2 min-h-[40px] px-4 rounded-lg bg-navy text-white text-xs font-semibold cursor-pointer"
                >
                  Start First Scan
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {recentScans.map((scan) => (
                  <div
                    key={scan.id}
                    className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-navy truncate">{scan.title}</span>
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-navy border border-slate-200">
                          {scan.documentType}
                        </span>
                        {scan.criticalFlagCount > 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white inline-flex items-center gap-1">
                            <AlertOctagon className="w-3 h-3" />
                            {scan.criticalFlagCount} CRITICAL
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600">
                        <strong>{scan.patientName || 'Unidentified'}</strong> ({scan.patientMrn}) ·{' '}
                        {scan.wardUnit}
                        {scan.bedLabel ? ` · ${scan.bedLabel}` : ''}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {scan.uid} · QR {scan.verificationCode} ·{' '}
                        {new Date(scan.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCreatedDocument(scan.id);
                      }}
                      className="min-h-[40px] px-3.5 rounded-lg bg-navy text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Chart
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* MODE: SCANNER WORKFLOW */
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-50 space-y-4">
            {scanError && (
              <div className="p-3 rounded-lg border border-slate-900 bg-white flex items-start gap-2.5 text-xs text-slate-900">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-navy" />
                <div className="flex-1">{scanError}</div>
              </div>
            )}

            {/* STAGE 1: MULTI-PAGE CAPTURE & PRE-OCR CLEANUP */}
            {stage === 'capture' && (
              <div className="space-y-4">
                {initialPatient?.fullName && (
                  <div className="bg-white border border-navy/30 rounded-xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-navy">
                      <UserCheck className="w-4 h-4 shrink-0" />
                      <span>
                        Scanning directly for <strong>{initialPatient.fullName}</strong>
                        {initialPatient.mrn ? ` (${initialPatient.mrn})` : ''}
                        {initialPatient.wardUnit ? ` · ${initialPatient.wardUnit}` : ''}
                      </span>
                    </div>
                  </div>
                )}

                {/* Live Camera or Capture Buttons */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  {cameraActive ? (
                    <div className="relative bg-slate-950 aspect-[4/3] sm:aspect-[16/9] w-full overflow-hidden">
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        autoPlay
                        className="w-full h-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-4 sm:inset-8 border-2 border-dashed border-white/80 rounded-lg" />
                      <div className="absolute top-3 left-3 px-2.5 py-1 rounded bg-slate-950/75 text-white text-[11px] font-mono">
                        Capturing Page {queuedPages.length + 1} of {MAX_PAGES}
                      </div>
                      <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="min-h-[44px] px-3.5 rounded-lg bg-white/95 text-navy text-xs font-semibold border border-slate-200 cursor-pointer"
                        >
                          Cancel Camera
                        </button>
                        <button
                          type="button"
                          onClick={handleCaptureCameraFrame}
                          className="min-h-[48px] px-5 rounded-lg bg-navy text-white text-sm font-semibold inline-flex items-center gap-2 border border-white/20 cursor-pointer"
                        >
                          <Camera className="w-4 h-4" />
                          Capture Page {queuedPages.length + 1}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-5 sm:p-6 text-center space-y-4">
                      {queuedPages.length === 0 ? (
                        <>
                          <div className="w-14 h-14 mx-auto rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center">
                            <ScanText className="w-7 h-7 text-navy" />
                          </div>
                          <div className="max-w-lg mx-auto space-y-1">
                            <h3 className="text-base font-bold text-navy">
                              Scan Single or Multi-Page Paper Results &amp; Health Records
                            </h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              Capture up to {MAX_PAGES} pages with your camera or upload images/PDFs. Rotate, crop margins, or enhance contrast before running unified OCR — then review every value before saving into the ward.
                            </p>
                          </div>
                        </>
                      ) : (
                        <div className="text-left flex items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-navy">
                              Scanned Page Queue ({queuedPages.length} / {MAX_PAGES})
                            </h3>
                            <p className="text-[11px] text-slate-500">
                              Add more pages from multi-page lab/discharge packets, or clean up images before running OCR.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void runServerOcrOnQueue()}
                            className="min-h-[44px] px-4 rounded-lg bg-navy text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-navy-hover cursor-pointer shrink-0"
                          >
                            <ScanText className="w-4 h-4" />
                            Run OCR ({queuedPages.length} Page{queuedPages.length > 1 ? 's' : ''})
                          </button>
                        </div>
                      )}

                      {cameraError && (
                        <div className="max-w-md mx-auto text-xs text-slate-700 bg-slate-100 border border-slate-200 rounded-lg px-3 py-2">
                          {cameraError}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-2xl mx-auto pt-1">
                        <button
                          type="button"
                          disabled={queuedPages.length >= MAX_PAGES}
                          onClick={() => void startLiveCamera()}
                          className="min-h-[46px] px-4 py-2.5 rounded-lg bg-navy text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-navy-hover disabled:opacity-40 cursor-pointer"
                        >
                          <Camera className="w-4 h-4" />
                          {queuedPages.length > 0 ? 'Add Page (Live Cam)' : 'Open Live Scanner'}
                        </button>
                        <button
                          type="button"
                          disabled={queuedPages.length >= MAX_PAGES}
                          onClick={() => cameraCaptureInputRef.current?.click()}
                          className="min-h-[46px] px-4 py-2.5 rounded-lg bg-white text-navy border border-slate-300 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                          <Camera className="w-4 h-4" />
                          Device Camera
                        </button>
                        <button
                          type="button"
                          disabled={queuedPages.length >= MAX_PAGES}
                          onClick={() => fileInputRef.current?.click()}
                          className="min-h-[46px] px-4 py-2.5 rounded-lg bg-white text-navy border border-slate-300 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                          <Upload className="w-4 h-4" />
                          Upload Images / PDF
                        </button>
                      </div>

                      <input
                        ref={cameraCaptureInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          void handleSelectFiles(e.target.files);
                          e.target.value = '';
                        }}
                      />
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          void handleSelectFiles(e.target.files);
                          e.target.value = '';
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Multi-Page Preview + Image Cleanup Toolbar */}
                {queuedPages.length > 0 && activePreviewPage && (
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    {/* Thumbnail Strip */}
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {queuedPages.map((pg, idx) => (
                        <div
                          key={pg.id}
                          className={`relative shrink-0 rounded-lg border-2 p-1 cursor-pointer ${
                            idx === activePreviewIdx ? 'border-navy bg-slate-50' : 'border-slate-200'
                          }`}
                          onClick={() => setActivePreviewIdx(idx)}
                        >
                          {pg.isPdf ? (
                            <div className="w-16 h-20 rounded bg-slate-100 flex flex-col items-center justify-center text-navy">
                              <FileText className="w-5 h-5" />
                              <span className="text-[9px] font-mono font-bold mt-1">PDF</span>
                            </div>
                          ) : (
                            <img
                              src={pg.previewUrl || ''}
                              alt={`Page ${idx + 1}`}
                              className="w-16 h-20 object-cover rounded"
                            />
                          )}
                          <div className="text-[10px] font-mono font-bold text-center text-navy mt-0.5">
                            P{idx + 1}
                          </div>
                          <button
                            type="button"
                            aria-label={`Remove page ${idx + 1}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setQueuedPages((prev) => prev.filter((item) => item.id !== pg.id));
                              setActivePreviewIdx((cur) => Math.max(0, cur - 1));
                            }}
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-navy text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Selected Page Cleanup Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                      <span className="text-xs font-semibold text-navy truncate">
                        Page {activePreviewIdx + 1}: {activePreviewPage.fileName}
                      </span>
                      {!activePreviewPage.isPdf && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {queuedPages.length > 1 && (
                            <>
                              <button
                                type="button"
                                disabled={activePreviewIdx === 0}
                                onClick={() => moveQueuedPage(activePreviewIdx, -1)}
                                className="min-h-[36px] px-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                              >
                                ← Move Left
                              </button>
                              <button
                                type="button"
                                disabled={activePreviewIdx >= queuedPages.length - 1}
                                onClick={() => moveQueuedPage(activePreviewIdx, 1)}
                                className="min-h-[36px] px-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                              >
                                Move Right →
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={processingPageId === activePreviewPage.id}
                            onClick={() => void handleTransformPage(activePreviewPage.id, 'autoEdgeCrop')}
                            className="min-h-[36px] px-2.5 rounded-lg border border-navy bg-slate-50 text-xs font-semibold text-navy inline-flex items-center gap-1.5 hover:bg-slate-100 cursor-pointer"
                          >
                            <Crop className="w-3.5 h-3.5" />
                            Auto Edge-Crop
                          </button>
                          <button
                            type="button"
                            disabled={processingPageId === activePreviewPage.id}
                            onClick={() => void handleTransformPage(activePreviewPage.id, 'rotate90')}
                            className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                            Rotate 90°
                          </button>
                          <button
                            type="button"
                            disabled={processingPageId === activePreviewPage.id}
                            onClick={() => void handleTransformPage(activePreviewPage.id, 'cropMargins')}
                            className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
                          >
                            <Crop className="w-3.5 h-3.5" />
                            Trim Edges
                          </button>
                          <button
                            type="button"
                            disabled={processingPageId === activePreviewPage.id}
                            onClick={() => void handleTransformPage(activePreviewPage.id, 'contrast')}
                            className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            Enhance Contrast
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Large Preview of Active Queued Page */}
                    <div className="rounded-lg border border-slate-200 bg-slate-100 overflow-hidden">
                      {activePreviewPage.isPdf && activePreviewPage.previewUrl ? (
                        <iframe
                          src={activePreviewPage.previewUrl}
                          title="Queued PDF Document Preview"
                          className="w-full h-64 bg-white"
                        />
                      ) : (
                        <img
                          src={activePreviewPage.previewUrl || ''}
                          alt="Active queued document page"
                          className="w-full max-h-72 object-contain bg-slate-100"
                        />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {queuedPages.length > 1 ? (
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={autoSplitBatch}
                            onChange={(e) => setAutoSplitBatch(e.target.checked)}
                            className="w-4 h-4 accent-navy"
                          />
                          <span>Auto-split mixed stack into separate patient documents</span>
                        </label>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        onClick={() => void runServerOcrOnQueue()}
                        className="min-h-[46px] px-6 rounded-lg bg-navy text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-navy-hover cursor-pointer"
                      >
                        <ScanText className="w-4 h-4" />
                        Extract Clinical Data ({queuedPages.length} Page{queuedPages.length > 1 ? 's' : ''})
                      </button>
                    </div>
                  </div>
                )}

                {/* 3-Step Clinical Assurance Strip */}
                {queuedPages.length === 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      {
                        step: '01',
                        title: 'Multi-Page Scan & Clean',
                        desc: 'Capture up to 6 pages, rotate, trim margins, or enhance faint printouts before OCR.',
                      },
                      {
                        step: '02',
                        title: 'Side-by-Side Review Gate',
                        desc: 'Verify extracted values beside the original scan or PDF with critical lab & duplicate MRN alerts.',
                      },
                      {
                        step: '03',
                        title: 'Save to Ward, DOCX & PDF',
                        desc: 'Commits to Patient Ward Board, structured Form, DMS Vault, native .docx & A4/A5 PDF.',
                      },
                    ].map((item) => (
                      <div key={item.step} className="bg-white border border-slate-200 rounded-lg p-3">
                        <div className="text-[11px] font-mono font-bold text-slate-400">{item.step}</div>
                        <div className="text-xs font-bold text-navy mt-0.5">{item.title}</div>
                        <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* STAGE 2: SCANNING / SAVING */}
            {(stage === 'scanning' || stage === 'saving') && (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
                <Loader2 className="w-9 h-9 text-navy animate-spin mx-auto" />
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-navy">
                    {stage === 'scanning'
                      ? `Scanning ${queuedPages.length} Clinical Document Page${queuedPages.length > 1 ? 's' : ''}...`
                      : 'Saving Verified Record to Hospital Ward & System...'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {stage === 'scanning'
                      ? 'Extracting patient identifiers, vitals, lab tables, medications, and diagnoses into one unified clinical record.'
                      : `Filing structured record into ${selectedWard} and updating Patient Registry & DMS Vault.`}
                  </p>
                </div>
                {activePreviewPage && !activePreviewPage.isPdf && activePreviewPage.previewUrl && (
                  <div className="max-w-xs mx-auto rounded-lg overflow-hidden border border-slate-200">
                    <img
                      src={activePreviewPage.previewUrl}
                      alt="Scanned source document"
                      className="w-full max-h-48 object-contain bg-slate-50"
                    />
                  </div>
                )}
              </div>
            )}

            {/* STAGE 3: INTERACTIVE CLINICIAN REVIEW (WITH SIDE-BY-SIDE SPLIT VIEW) */}
            {stage === 'review' && extracted && (
              <div className={isSplitDesktopReview ? 'grid grid-cols-1 lg:grid-cols-12 gap-4 items-start' : 'space-y-4'}>
                {/* Sticky Left Pane: Original Scan / PDF Inspector */}
                {isSplitDesktopReview && activePreviewPage?.previewUrl && (
                  <div className="lg:col-span-5 lg:sticky lg:top-0 bg-white border border-slate-200 rounded-xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-navy">
                        Original Scan {queuedPages.length > 1 ? `(${activePreviewIdx + 1}/${queuedPages.length})` : ''}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {!activePreviewPage.isPdf && (
                          <button
                            type="button"
                            onClick={() => setPdfZoomed((z) => !z)}
                            className="px-2 py-1 rounded border border-slate-300 text-[11px] font-semibold text-navy cursor-pointer"
                          >
                            {pdfZoomed ? 'Fit' : 'Zoom'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowSourcePreview(false)}
                          className="px-2 py-1 rounded border border-slate-300 text-[11px] font-semibold text-slate-600 hover:text-navy cursor-pointer"
                        >
                          Hide
                        </button>
                      </div>
                    </div>

                    {queuedPages.length > 1 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                        {queuedPages.map((pg, idx) => (
                          <button
                            key={pg.id}
                            type="button"
                            onClick={() => setActivePreviewIdx(idx)}
                            className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold cursor-pointer ${
                              idx === activePreviewIdx
                                ? 'bg-navy text-white'
                                : 'bg-slate-100 text-navy border border-slate-200'
                            }`}
                          >
                            Page {idx + 1}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="rounded-lg border border-slate-200 bg-slate-50 overflow-auto max-h-[65vh]">
                      {activePreviewPage.isPdf ? (
                        <iframe
                          src={activePreviewPage.previewUrl}
                          title="Original Scanned PDF Document"
                          className="w-full h-[60vh] bg-white"
                        />
                      ) : (
                        <img
                          src={activePreviewPage.previewUrl}
                          alt="Original scanned health document"
                          className={
                            pdfZoomed
                              ? 'w-[160%] max-w-none object-contain'
                              : 'w-full h-auto object-contain'
                          }
                        />
                      )}
                    </div>
                  </div>
                )}

                {/* Right / Main Pane: Structured Clinical Review Form */}
                <div className={isSplitDesktopReview ? 'lg:col-span-7 space-y-4' : 'space-y-4'}>
                  {/* CRITICAL LAB VALUE ALERT BANNER */}
                  {(criticalLabs.length > 0 || abnormalLabsCount > 0) && (
                    <div
                      className={`rounded-xl p-3.5 border-2 flex items-start gap-2.5 ${
                        criticalLabs.length > 0
                          ? 'bg-red-50 border-red-700 text-red-950'
                          : 'bg-amber-50 border-amber-500 text-amber-950'
                      }`}
                    >
                      <AlertOctagon
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          criticalLabs.length > 0 ? 'text-red-700' : 'text-amber-700'
                        }`}
                      />
                      <div className="space-y-1 text-xs">
                        <div className="font-bold">
                          {criticalLabs.length > 0
                            ? `CRITICAL Lab Value Alert (${criticalLabs.length} Critical${abnormalLabsCount ? `, ${abnormalLabsCount} Abnormal` : ''})`
                            : `${abnormalLabsCount} Abnormal Lab Value${abnormalLabsCount > 1 ? 's' : ''} Flagged`}
                        </div>
                        {criticalLabs.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {criticalLabs.map((row, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded bg-red-700 text-white font-mono text-[11px] font-bold"
                              >
                                {row.testName}: {row.result} {row.unit}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* DUPLICATE SCAN WARNING BANNER */}
                  {duplicateMatch && (
                    <div className="rounded-xl p-3.5 border-2 border-amber-500 bg-amber-50 text-amber-950 flex items-start gap-2.5">
                      <AlertTriangle className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
                      <div className="text-xs space-y-0.5">
                        <div className="font-bold">Possible Duplicate Scan Detected</div>
                        <p>
                          A scan with matching patient and clinical fingerprint was already filed on{' '}
                          <span className="font-mono">{new Date(duplicateMatch.createdAt).toLocaleDateString()}</span>{' '}
                          (<span className="font-mono font-semibold">{duplicateMatch.documentUid}</span> · {duplicateMatch.title}). Review before filing again.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* MULTI-DOCUMENT SPLIT SELECTOR */}
                  {splitDocuments.length > 1 && (
                    <div className="rounded-xl p-3 border border-slate-200 bg-white space-y-2">
                      <div className="text-xs font-bold text-navy">
                        Auto-Split Detected {splitDocuments.length} Distinct Documents in Batch
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {splitDocuments.map((sd, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setActiveSplitIdx(idx);
                              setExtracted(sd.extracted);
                              setDiagnosesInput(sd.extracted.diagnoses.join(', '));
                              setSelectedWard(sd.extracted.suggestedWard || 'General Medical Ward');
                              setReviewConfirmed(false);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                              activeSplitIdx === idx
                                ? 'bg-navy text-white'
                                : 'bg-slate-100 text-navy border border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            Doc {idx + 1}: {sd.extracted.patientName || sd.extracted.documentTitle} (P
                            {sd.pageIndices.map((p) => p + 1).join(',')})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Review Gate Banner */}
                  <div className="bg-white border-2 border-navy rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="w-5 h-5 text-navy shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-bold text-navy">
                          Clinician Review Required Before Saving
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Verify or edit extracted fields, link an existing patient if applicable, confirm the target ward, and approve to save.
                        </p>
                        {extracted.confidenceNotes && (
                          <p className="text-[11px] font-medium text-slate-700 mt-1.5 bg-slate-100 border border-slate-200 rounded px-2 py-1">
                            OCR Note: {extracted.confidenceNotes}
                          </p>
                        )}
                      </div>
                    </div>
                    {activePreviewPage?.previewUrl && (
                      <button
                        type="button"
                        onClick={() => setShowSourcePreview((v) => !v)}
                        className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Columns2 className="w-3.5 h-3.5" />
                        {showSourcePreview ? 'Hide Split Scan' : 'Split View Scan'}
                      </button>
                    )}
                  </div>

                  {/* EXISTING PATIENT MATCH / DUPLICATE MRN GUARD */}
                  {matchedExistingPatient && (
                    <div className="bg-slate-50 border border-navy/40 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                      <div className="flex items-start gap-2 text-navy">
                        <UserCheck className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold">
                            Existing Patient Registry Match: {matchedExistingPatient.fullName} ({matchedExistingPatient.mrn})
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Current Ward: {matchedExistingPatient.wardUnit || 'Unassigned'}
                            {matchedExistingPatient.bedLabel ? ` · ${matchedExistingPatient.bedLabel}` : ''}
                            {matchedExistingPatient.allergies ? ` · Allergies: ${matchedExistingPatient.allergies}` : ''}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => applyExistingPatient(matchedExistingPatient)}
                        className="min-h-[36px] px-3 rounded-lg bg-navy text-white text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        Sync Ward &amp; Demographics
                      </button>
                    </div>
                  )}

                  {/* Destination Ward & Form Template Card */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-navy">
                      <Building2 className="w-4 h-4" />
                      Convert to Hospital Ward &amp; Chart
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600">Target Hospital Ward *</span>
                        <select
                          value={selectedWard}
                          onChange={(e) => setSelectedWard(e.target.value)}
                          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-navy font-medium"
                        >
                          {availableWards.map((w) => (
                            <option key={w} value={w}>
                              {w}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600">Ward Bed / Room</span>
                        <input
                          type="text"
                          value={bedLabel}
                          onChange={(e) => setBedLabel(e.target.value)}
                          placeholder="e.g. Bed 12B"
                          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-navy"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600">Ward Form Template *</span>
                        <select
                          value={selectedTemplateCode}
                          onChange={(e) => setSelectedTemplateCode(e.target.value)}
                          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-navy"
                        >
                          {suggestedTemplates.map((tpl) => (
                            <option key={tpl.code} value={tpl.code}>
                              {tpl.title} ({tpl.departmentCode})
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={archiveToVault}
                        onChange={(e) => setArchiveToVault(e.target.checked)}
                        className="w-4 h-4 accent-navy"
                      />
                      Also archive original scanned file in DMS Document Vault
                    </label>
                  </div>

                  {/* Patient & Document Identity + Existing Patient Lookup */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-xs font-bold uppercase tracking-wider text-navy">
                        Patient &amp; Document Details
                      </div>
                      {patients.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowPatientPicker((v) => !v)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
                        >
                          <Search className="w-3.5 h-3.5" />
                          {showPatientPicker ? 'Close Lookup' : 'Link Existing Patient'}
                        </button>
                      )}
                    </div>

                    {showPatientPicker && (
                      <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
                        <input
                          type="text"
                          value={patientLookupQuery}
                          onChange={(e) => setPatientLookupQuery(e.target.value)}
                          placeholder="Search existing patients by Name, MRN, or Ward..."
                          className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-navy"
                        />
                        <div className="max-h-40 overflow-y-auto space-y-1">
                          {filteredLookupPatients.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => applyExistingPatient(p)}
                              className="w-full text-left px-2.5 py-2 rounded-md bg-white border border-slate-200 hover:border-navy text-xs flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <span className="font-semibold text-navy truncate">
                                {p.fullName} <span className="font-mono text-slate-500">({p.mrn})</span>
                              </span>
                              <span className="text-[11px] text-slate-500 shrink-0">
                                {p.wardUnit || 'Unassigned'}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <label className="block space-y-1 sm:col-span-2">
                        <span className="text-[11px] font-semibold text-slate-600">Document Title</span>
                        <input
                          type="text"
                          value={extracted.documentTitle}
                          onChange={(e) => setExtracted({...extracted, documentTitle: e.target.value})}
                          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm text-navy"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600">Document Type</span>
                        <select
                          value={extracted.documentType}
                          onChange={(e) =>
                            setExtracted({...extracted, documentType: e.target.value as ClinicalOcrDocumentType})
                          }
                          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm text-navy bg-white"
                        >
                          {DOC_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600">Document Date</span>
                        <input
                          type="text"
                          value={extracted.documentDate}
                          onChange={(e) => setExtracted({...extracted, documentDate: e.target.value})}
                          placeholder="YYYY-MM-DD"
                          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm text-navy"
                        />
                      </label>
                      <label className="block space-y-1 sm:col-span-2">
                        <span className="text-[11px] font-semibold text-slate-600">Patient Full Name</span>
                        <input
                          type="text"
                          value={extracted.patientName}
                          onChange={(e) => setExtracted({...extracted, patientName: e.target.value})}
                          placeholder="Patient full name"
                          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm text-navy font-medium"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600">Patient MRN / ID</span>
                        <input
                          type="text"
                          value={extracted.patientMrn}
                          onChange={(e) => setExtracted({...extracted, patientMrn: e.target.value.toUpperCase()})}
                          placeholder="Auto-assigned if blank"
                          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm font-mono text-navy"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600">DOB · Sex</span>
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={extracted.patientDob}
                            onChange={(e) => setExtracted({...extracted, patientDob: e.target.value})}
                            placeholder="DOB"
                            className="w-full min-h-[42px] px-2 rounded-lg border border-slate-300 text-xs text-navy"
                          />
                          <input
                            type="text"
                            value={extracted.patientSex}
                            onChange={(e) => setExtracted({...extracted, patientSex: e.target.value})}
                            placeholder="Sex"
                            className="w-full min-h-[42px] px-2 rounded-lg border border-slate-300 text-xs text-navy"
                          />
                        </div>
                      </label>
                      <label className="block space-y-1 sm:col-span-2">
                        <span className="text-[11px] font-semibold text-slate-600">Source Facility / Lab</span>
                        <input
                          type="text"
                          value={extracted.sourceFacility}
                          onChange={(e) => setExtracted({...extracted, sourceFacility: e.target.value})}
                          placeholder="Originating hospital, clinic, or laboratory"
                          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm text-navy"
                        />
                      </label>
                      <label className="block space-y-1 sm:col-span-2">
                        <span className="text-[11px] font-semibold text-slate-600">Chief Complaint / Clinical Indication</span>
                        <input
                          type="text"
                          value={extracted.chiefComplaintOrReason}
                          onChange={(e) =>
                            setExtracted({...extracted, chiefComplaintOrReason: e.target.value})
                          }
                          placeholder="Reason for visit, test indication, or chief complaint"
                          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm text-navy"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Vitals */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-navy">Extracted Vital Signs</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                      {(
                        [
                          ['bp', 'BP'],
                          ['hr', 'HR'],
                          ['rr', 'RR'],
                          ['temp', 'Temp'],
                          ['spo2', 'SpO2'],
                          ['weight', 'Weight'],
                          ['height', 'Height'],
                        ] as const
                      ).map(([key, label]) => (
                        <label key={key} className="block space-y-1">
                          <span className="text-[10px] font-mono uppercase text-slate-500">{label}</span>
                          <input
                            type="text"
                            value={extracted.vitals[key]}
                            onChange={(e) =>
                              setExtracted({
                                ...extracted,
                                vitals: {...extracted.vitals, [key]: e.target.value},
                              })
                            }
                            className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs text-navy"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Lab Results */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-navy">
                        Laboratory &amp; Result Rows ({extracted.labResults.length})
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExtracted({
                            ...extracted,
                            labResults: [
                              ...extracted.labResults,
                              {testName: '', result: '', unit: '', referenceRange: '', flag: ''},
                            ],
                          })
                        }
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Row
                      </button>
                    </div>
                    {extracted.labResults.length === 0 ? (
                      <p className="text-xs text-slate-500">No laboratory rows detected. Click Add Row if needed.</p>
                    ) : (
                      <div className="space-y-2">
                        {extracted.labResults.map((row, idx) => (
                          <div
                            key={idx}
                            className={`grid grid-cols-12 gap-1.5 items-center p-2 rounded-lg border ${
                              row.flag === 'CRITICAL'
                                ? 'bg-red-50 border-red-400'
                                : row.flag === 'HIGH' || row.flag === 'LOW'
                                  ? 'bg-amber-50 border-amber-300'
                                  : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <input
                              type="text"
                              value={row.testName}
                              onChange={(e) => updateLabRow(idx, {testName: e.target.value})}
                              placeholder="Test name"
                              className="col-span-12 sm:col-span-4 min-h-[38px] px-2.5 rounded border border-slate-300 bg-white text-xs text-navy"
                            />
                            <input
                              type="text"
                              value={row.result}
                              onChange={(e) => updateLabRow(idx, {result: e.target.value})}
                              placeholder="Value"
                              className="col-span-4 sm:col-span-2 min-h-[38px] px-2 rounded border border-slate-300 bg-white text-xs font-semibold text-navy"
                            />
                            <input
                              type="text"
                              value={row.unit}
                              onChange={(e) => updateLabRow(idx, {unit: e.target.value})}
                              placeholder="Unit"
                              className="col-span-4 sm:col-span-2 min-h-[38px] px-2 rounded border border-slate-300 bg-white text-xs text-navy"
                            />
                            <input
                              type="text"
                              value={row.referenceRange}
                              onChange={(e) => updateLabRow(idx, {referenceRange: e.target.value})}
                              placeholder="Ref range"
                              className="col-span-4 sm:col-span-2 min-h-[38px] px-2 rounded border border-slate-300 bg-white text-xs text-navy"
                            />
                            <select
                              value={row.flag}
                              onChange={(e) =>
                                updateLabRow(idx, {flag: e.target.value as ExtractedLabRow['flag']})
                              }
                              className="col-span-10 sm:col-span-1 min-h-[38px] px-1 rounded border border-slate-300 bg-white text-[11px] font-bold text-navy"
                            >
                              <option value="">—</option>
                              <option value="NORMAL">N</option>
                              <option value="HIGH">H</option>
                              <option value="LOW">L</option>
                              <option value="CRITICAL">CRIT</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                setExtracted({
                                  ...extracted,
                                  labResults: extracted.labResults.filter((_, i) => i !== idx),
                                })
                              }
                              aria-label="Remove lab row"
                              className="col-span-2 sm:col-span-1 min-h-[38px] flex items-center justify-center text-slate-500 hover:text-navy cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Medications */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-navy">
                        Medications ({extracted.medications.length})
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExtracted({
                            ...extracted,
                            medications: [
                              ...extracted.medications,
                              {medication: '', dose: '', route: '', frequency: '', instructions: ''},
                            ],
                          })
                        }
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Med
                      </button>
                    </div>
                    {extracted.medications.length === 0 ? (
                      <p className="text-xs text-slate-500">No medications detected in this scan.</p>
                    ) : (
                      <div className="space-y-2">
                        {extracted.medications.map((med, idx) => (
                          <div
                            key={idx}
                            className="grid grid-cols-12 gap-1.5 items-center bg-slate-50 p-2 rounded-lg border border-slate-200"
                          >
                            <input
                              type="text"
                              value={med.medication}
                              onChange={(e) => updateMedRow(idx, {medication: e.target.value})}
                              placeholder="Medication"
                              className="col-span-12 sm:col-span-4 min-h-[38px] px-2.5 rounded border border-slate-300 bg-white text-xs font-semibold text-navy"
                            />
                            <input
                              type="text"
                              value={med.dose}
                              onChange={(e) => updateMedRow(idx, {dose: e.target.value})}
                              placeholder="Dose"
                              className="col-span-4 sm:col-span-2 min-h-[38px] px-2 rounded border border-slate-300 bg-white text-xs text-navy"
                            />
                            <input
                              type="text"
                              value={med.route}
                              onChange={(e) => updateMedRow(idx, {route: e.target.value})}
                              placeholder="Route"
                              className="col-span-4 sm:col-span-2 min-h-[38px] px-2 rounded border border-slate-300 bg-white text-xs text-navy"
                            />
                            <input
                              type="text"
                              value={med.frequency}
                              onChange={(e) => updateMedRow(idx, {frequency: e.target.value})}
                              placeholder="Frequency"
                              className="col-span-10 sm:col-span-3 min-h-[38px] px-2 rounded border border-slate-300 bg-white text-xs text-navy"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setExtracted({
                                  ...extracted,
                                  medications: extracted.medications.filter((_, i) => i !== idx),
                                })
                              }
                              aria-label="Remove medication"
                              className="col-span-2 sm:col-span-1 min-h-[38px] flex items-center justify-center text-slate-500 hover:text-navy cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Diagnoses, Summary & Plan */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-navy">
                      Clinical Findings &amp; Ward Plan
                    </div>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600">Diagnoses (comma separated)</span>
                      <input
                        type="text"
                        value={diagnosesInput}
                        onChange={(e) => setDiagnosesInput(e.target.value)}
                        placeholder="e.g. Community-acquired pneumonia, Hyponatremia"
                        className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm text-navy"
                      />
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600">Clinical Summary</span>
                        <textarea
                          rows={3}
                          value={extracted.clinicalSummary}
                          onChange={(e) => setExtracted({...extracted, clinicalSummary: e.target.value})}
                          className="w-full p-2.5 rounded-lg border border-slate-300 text-xs text-navy"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600">Recommendations / Ward Actions</span>
                        <textarea
                          rows={3}
                          value={extracted.recommendations}
                          onChange={(e) => setExtracted({...extracted, recommendations: e.target.value})}
                          className="w-full p-2.5 rounded-lg border border-slate-300 text-xs text-navy"
                        />
                      </label>
                    </div>

                    <div className="border-t border-slate-200 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowRawText((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-navy cursor-pointer"
                      >
                        {showRawText ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        {showRawText ? 'Hide Verbatim OCR Text' : 'Inspect Verbatim OCR Text'}
                      </button>
                      {showRawText && (
                        <textarea
                          rows={5}
                          value={extracted.rawText}
                          onChange={(e) => setExtracted({...extracted, rawText: e.target.value})}
                          className="mt-2 w-full p-2.5 rounded-lg border border-slate-300 bg-slate-50 font-mono text-[11px] text-slate-700"
                        />
                      )}
                    </div>
                  </div>

                  {extracted.medications.length > 0 && (
                    <label className="flex items-center gap-2.5 px-4 py-3 rounded-xl border border-slate-200 bg-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syncMedicationsToEmar}
                        onChange={(e) => setSyncMedicationsToEmar(e.target.checked)}
                        className="w-4 h-4 accent-navy shrink-0"
                      />
                      <span className="text-xs text-navy">
                        Automatically queue <strong>{extracted.medications.length}</strong> extracted medication(s) into the Ward <strong>eMAR &amp; Pharmacy Queue</strong>
                      </span>
                    </label>
                  )}

                  {/* Mandatory Clinician Approval Attestation */}
                  <label className="flex items-start gap-3 p-4 rounded-xl border-2 border-slate-300 bg-white cursor-pointer hover:border-navy">
                    <input
                      type="checkbox"
                      checked={reviewConfirmed}
                      onChange={(e) => setReviewConfirmed(e.target.checked)}
                      className="w-5 h-5 mt-0.5 accent-navy shrink-0"
                    />
                    <span className="text-xs text-navy leading-relaxed">
                      <strong>Yes, I have reviewed the extracted clinical data</strong> against the original scanned document and approve saving it into <strong>{selectedWard}</strong> and the OPES CDMS system.
                    </span>
                  </label>
                </div>
              </div>
            )}

            {/* STAGE 4: SAVED CONFIRMATION WITH A4/A5 PRINT & NATIVE .DOCX */}
            {stage === 'saved' && savedResult && extracted && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-5">
                <div className="w-14 h-14 mx-auto rounded-full border-2 border-navy bg-slate-50 flex items-center justify-center">
                  <CheckCircle2 className="w-7 h-7 text-navy" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-navy">Saved to Ward &amp; OPES CDMS System</h3>
                  <p className="text-xs text-slate-600">
                    The scanned record has been filed into <strong>{savedResult.wardUnit}</strong>, linked to the patient registry, and signed with a QR verification code.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left max-w-2xl mx-auto">
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-[10px] font-mono uppercase text-slate-500">Ward Record UID</div>
                    <div className="text-xs font-mono font-bold text-navy mt-0.5">{savedResult.document.uid}</div>
                    <div className="text-[11px] text-slate-600 truncate mt-0.5">{savedResult.document.title}</div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-[10px] font-mono uppercase text-slate-500">Patient &amp; Ward</div>
                    <div className="text-xs font-bold text-navy mt-0.5 truncate">{savedResult.document.patientName}</div>
                    <div className="text-[11px] text-slate-600 truncate mt-0.5">
                      {savedResult.wardUnit}
                      {savedResult.patient?.bedLabel ? ` · ${savedResult.patient.bedLabel}` : ''}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-[10px] font-mono uppercase text-slate-500">QR Verify &amp; Vault</div>
                    <div className="text-xs font-mono font-bold text-navy mt-0.5">
                      {savedResult.document.verificationCode}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {savedResult.vaultFile ? `Vault: ${savedResult.vaultFile.uid}` : 'Filed to Ward Chart'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const docId = savedResult.document.id;
                      resetWorkflow();
                      onClose();
                      onOpenCreatedDocument(docId);
                    }}
                    className="min-h-[44px] px-4 rounded-lg bg-navy text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-navy-hover cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Open Ward Form
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const p = buildCurrentExportParams();
                      if (p) printClinicalOcrDocument(p, 'A4');
                    }}
                    className="min-h-[44px] px-3.5 rounded-lg border border-slate-300 bg-white text-navy text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    Print / PDF A4
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const p = buildCurrentExportParams();
                      if (p) printClinicalOcrDocument(p, 'A5');
                    }}
                    className="min-h-[44px] px-3.5 rounded-lg border border-slate-300 bg-white text-navy text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    Print A5
                  </button>
                  <button
                    type="button"
                    disabled={exportingDocx}
                    onClick={() => void handleDownloadDocx()}
                    className="min-h-[44px] px-3.5 rounded-lg border border-slate-300 bg-white text-navy text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    {exportingDocx ? 'Generating...' : 'Word (.docx)'}
                  </button>
                  <button
                    type="button"
                    onClick={resetWorkflow}
                    className="min-h-[44px] px-3.5 rounded-lg border border-slate-300 bg-white text-navy text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Scan Another
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Sticky Bottom Action Bar for Review Stage */}
        {mode === 'scanner' && stage === 'review' && extracted && (
          <div className="shrink-0 px-4 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 safe-pb">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={resetWorkflow}
                className="min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
              >
                Rescan
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = buildCurrentExportParams();
                  if (p) printClinicalOcrDocument(p, 'A4');
                }}
                className="min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / PDF
              </button>
              <button
                type="button"
                disabled={exportingDocx}
                onClick={() => void handleDownloadDocx()}
                className="min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Word (.docx)
              </button>
            </div>
            <button
              type="button"
              disabled={!reviewConfirmed}
              onClick={() => void handleCommitToWard()}
              className="min-h-[44px] px-5 rounded-lg bg-navy text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-navy-hover disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Yes, Save to Ward &amp; System
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
