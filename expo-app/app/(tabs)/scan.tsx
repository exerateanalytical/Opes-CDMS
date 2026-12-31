import {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useLocalSearchParams, useRouter} from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  AlertOctagon,
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  CloudOff,
  FileDown,
  FileUp,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Printer,
  RefreshCw,
  ScanText,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import {
  commitReviewedOcrToWard,
  scanClinicalDocumentOcr,
  type CommitWardResponse,
  type ExtractedClinicalDocument,
  type ExtractedLabRow,
  type ExtractedMedicationRow,
  type OcrDuplicateMatch,
} from '../../src/lib/api';
import {buildMobileDocxBase64} from '../../src/lib/docxExport';
import {
  enqueueOfflineOcrScan,
  loadOfflineOcrQueue,
  removeOfflineOcrScan,
  type QueuedOfflineOcrItem,
} from '../../src/lib/offlineCache';
import {COLORS, useMobileTheme} from '../../src/theme';

type Stage = 'capture' | 'scanning' | 'review' | 'saving' | 'saved';

interface QueuedPage {
  id: string;
  fileName: string;
  mimeType: string;
  base64: string;
  uri: string | null;
}

const MAX_PAGES = 6;

const DEFAULT_WARDS = [
  'General Medical Ward',
  'Surgical Ward',
  'Emergency & Trauma Ward',
  'Intensive Care Unit (ICU)',
  'Maternity & OB-GYN Ward',
  'Pediatrics & NICU Ward',
  'Cardiology Telemetry Ward',
  'Laboratory & Pathology Unit',
];

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildRecordHtml(params: {
  extracted: ExtractedClinicalDocument;
  wardUnit: string;
  bedLabel: string;
  saved: CommitWardResponse | null;
  paperSize?: 'A4' | 'A5';
}): string {
  const {extracted, wardUnit, bedLabel, saved, paperSize = 'A4'} = params;
  const labsHtml = extracted.labResults.length
    ? `<h3>Laboratory Results</h3><table border="1" cellspacing="0" cellpadding="6" style="width:100%;border-collapse:collapse;font-size:12px;">
        <tr><th>Test</th><th>Result</th><th>Unit</th><th>Ref</th><th>Flag</th></tr>
        ${extracted.labResults
          .map(
            (r) =>
              `<tr><td>${escapeHtml(r.testName)}</td><td><strong>${escapeHtml(r.result)}</strong></td><td>${escapeHtml(r.unit)}</td><td>${escapeHtml(r.referenceRange)}</td><td>${escapeHtml(r.flag)}</td></tr>`,
          )
          .join('')}
      </table>`
    : '';
  const medsHtml = extracted.medications.length
    ? `<h3>Medications</h3><ul>${extracted.medications
        .map(
          (m) =>
            `<li><strong>${escapeHtml(m.medication)}</strong> ${escapeHtml(m.dose)} ${escapeHtml(m.route)} ${escapeHtml(m.frequency)}</li>`,
        )
        .join('')}</ul>`
    : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8" /><style>@page{size:${paperSize};margin:12mm;}</style></head><body style="font-family:Arial,sans-serif;color:#0F2942;padding:18px;line-height:1.45;">
    <h2 style="margin:0 0 6px 0;border-bottom:2px solid #0F2942;padding-bottom:6px;">OPES CDMS · ${escapeHtml(extracted.documentTitle)}</h2>
    <p><strong>Patient:</strong> ${escapeHtml(extracted.patientName || 'N/A')} (${escapeHtml(extracted.patientMrn || 'Pending')})<br/>
    <strong>Assigned Ward:</strong> ${escapeHtml(wardUnit)}${bedLabel ? ` · ${escapeHtml(bedLabel)}` : ''}<br/>
    ${extracted.sourceFacility ? `<strong>Source Facility:</strong> ${escapeHtml(extracted.sourceFacility)}<br/>` : ''}
    ${saved ? `<strong>Record UID:</strong> ${escapeHtml(saved.document.uid)} · <strong>QR Verify:</strong> ${escapeHtml(saved.document.verificationCode)}` : ''}</p>
    ${extracted.chiefComplaintOrReason ? `<p><strong>Indication / Chief Complaint:</strong> ${escapeHtml(extracted.chiefComplaintOrReason)}</p>` : ''}
    ${extracted.diagnoses.length ? `<p><strong>Diagnoses:</strong> ${escapeHtml(extracted.diagnoses.join(', '))}</p>` : ''}
    ${labsHtml}
    ${medsHtml}
    <h3>Clinical Summary</h3>
    <p>${escapeHtml(extracted.clinicalSummary || extracted.rawText)}</p>
    ${extracted.recommendations ? `<h3>Ward Plan &amp; Recommendations</h3><p>${escapeHtml(extracted.recommendations)}</p>` : ''}
  </body></html>`;
}

type CapturePreset = 'AUTO' | 'LAB' | 'PRESCRIPTION' | 'DISCHARGE';

const CAPTURE_PRESETS: Array<{key: CapturePreset; label: string; tip: string}> = [
  {key: 'AUTO', label: 'Auto Detect', tip: 'Automatically classifies lab, Rx, radiology, or clinical notes.'},
  {key: 'LAB', label: 'Lab Printout', tip: 'Prioritizes numeric values, units, ref ranges & critical flags.'},
  {key: 'PRESCRIPTION', label: 'Rx → eMAR', tip: 'Auto-syncs extracted medications straight into the Ward eMAR queue.'},
  {key: 'DISCHARGE', label: 'Discharge', tip: 'Captures diagnoses, follow-up plan & discharge medications.'},
];

export default function ScanToWardScreen() {
  const router = useRouter();
  const {colors} = useMobileTheme();
  const params = useLocalSearchParams<{
    patientName?: string;
    patientMrn?: string;
    patientDob?: string;
    patientSex?: string;
    wardUnit?: string;
    bedLabel?: string;
  }>();

  const [stage, setStage] = useState<Stage>('capture');
  const [error, setError] = useState<string | null>(null);
  const [pages, setPages] = useState<QueuedPage[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<QueuedOfflineOcrItem[]>([]);
  const [activeQueueId, setActiveQueueId] = useState<string | null>(null);

  // OCR Accuracy & Speed Controls
  const [capturePreset, setCapturePreset] = useState<CapturePreset>('AUTO');
  const [cropBeforeOcr, setCropBeforeOcr] = useState(true);
  const [highResOcr, setHighResOcr] = useState(true);

  const [extracted, setExtracted] = useState<ExtractedClinicalDocument | null>(null);
  const [diagnosesText, setDiagnosesText] = useState('');
  const [wards, setWards] = useState<string[]>(DEFAULT_WARDS);
  const [selectedWard, setSelectedWard] = useState(params.wardUnit || DEFAULT_WARDS[0]);
  const [bedLabel, setBedLabel] = useState(params.bedLabel || '');
  const [templates, setTemplates] = useState<Array<{code: string; title: string; departmentCode: string}>>([]);
  const [selectedTemplateCode, setSelectedTemplateCode] = useState('');
  const [archiveToVault, setArchiveToVault] = useState(true);
  const [autoSplit, setAutoSplit] = useState(false);
  const [syncMedicationsToEmar, setSyncMedicationsToEmar] = useState(true);
  const [duplicateMatch, setDuplicateMatch] = useState<OcrDuplicateMatch | null>(null);
  const [splitDocs, setSplitDocs] = useState<
    Array<{documentIndex: number; pageIndices: number[]; extracted: ExtractedClinicalDocument}>
  >([]);
  const [activeSplitIdx, setActiveSplitIdx] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [saved, setSaved] = useState<CommitWardResponse | null>(null);

  useEffect(() => {
    void loadOfflineOcrQueue().then(setOfflineQueue);
  }, []);

  useEffect(() => {
    if (params.wardUnit) setSelectedWard(params.wardUnit);
    if (params.bedLabel) setBedLabel(params.bedLabel);
  }, [params.wardUnit, params.bedLabel]);

  const addPage = (page: QueuedPage) => {
    setPages((prev) => {
      if (prev.length >= MAX_PAGES) {
        setError(`Maximum of ${MAX_PAGES} pages per OCR batch reached.`);
        return prev;
      }
      return [...prev, page];
    });
  };

  const runOcrOnPages = async (
    targetPages: Array<{fileName: string; mimeType: string; fileDataBase64: string}>,
    fromOfflineId?: string,
  ) => {
    if (targetPages.length === 0) return;
    setError(null);
    setStage('scanning');
    try {
      const payload =
        targetPages.length === 1
          ? {...targetPages[0], autoSplit: false}
          : {pages: targetPages, autoSplit};
      const res = await scanClinicalDocumentOcr(payload);
      const merged: ExtractedClinicalDocument = {
        ...res.extracted,
        documentType:
          capturePreset === 'AUTO'
            ? res.extracted.documentType
            : capturePreset === 'LAB'
              ? 'LAB'
              : capturePreset === 'PRESCRIPTION'
                ? 'PRESCRIPTION'
                : 'DISCHARGE',
        patientName: res.extracted.patientName || params.patientName || '',
        patientMrn: res.extracted.patientMrn || params.patientMrn || '',
        patientDob: res.extracted.patientDob || params.patientDob || '',
        patientSex: res.extracted.patientSex || params.patientSex || '',
      };
      if (capturePreset === 'PRESCRIPTION') {
        setSyncMedicationsToEmar(true);
      }
      setExtracted(merged);
      setDuplicateMatch(res.duplicateMatch ?? null);
      setSplitDocs(res.splitDocuments ?? []);
      setActiveSplitIdx(0);
      setDiagnosesText((merged.diagnoses || []).join(', '));
      setWards(
        Array.from(
          new Set([params.wardUnit, ...(res.availableWards || DEFAULT_WARDS)].filter(Boolean) as string[]),
        ),
      );
      setSelectedWard(params.wardUnit || merged.suggestedWard || DEFAULT_WARDS[0]);
      setBedLabel(params.bedLabel || merged.bedLabel || '');
      setTemplates(res.suggestedTemplates || []);
      setSelectedTemplateCode(res.suggestedTemplates?.[0]?.code || 'OPD-SOAP-01');
      setConfirmed(false);
      if (fromOfflineId) {
        const nextQ = await removeOfflineOcrScan(fromOfflineId);
        setOfflineQueue(nextQ);
        setActiveQueueId(null);
      }
      setStage('review');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach opescdms.com for OCR.');
      setStage('capture');
    }
  };

  const movePage = (idx: number, delta: -1 | 1) => {
    setPages((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const saveCurrentBatchOffline = async () => {
    if (pages.length === 0) return;
    const item: QueuedOfflineOcrItem = {
      id: `q-${Date.now()}`,
      createdAt: new Date().toISOString(),
      pages: pages.map((p) => ({
        fileName: p.fileName,
        mimeType: p.mimeType,
        fileDataBase64: p.base64,
      })),
      patientName: params.patientName,
      patientMrn: params.patientMrn,
      wardUnit: selectedWard,
    };
    const next = await enqueueOfflineOcrScan(item);
    setOfflineQueue(next);
    setPages([]);
    setError(null);
  };

  const captureWithCamera = async () => {
    setError(null);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError('Camera permission is required to scan paper health documents.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: cropBeforeOcr,
      quality: highResOcr ? 1 : 0.85,
      base64: true,
    });
    if (result.canceled || !result.assets?.[0]?.base64) return;
    const asset = result.assets[0];
    addPage({
      id: `p-${Date.now()}`,
      fileName: asset.fileName || `ward-scan-${Date.now()}.jpg`,
      mimeType: asset.mimeType || 'image/jpeg',
      base64: asset.base64,
      uri: asset.uri,
    });
  };

  const pickFromGallery = async () => {
    setError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('Photo library permission is required to select a results image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: cropBeforeOcr,
      quality: highResOcr ? 1 : 0.85,
      base64: true,
    });
    if (result.canceled || !result.assets?.[0]?.base64) return;
    const asset = result.assets[0];
    addPage({
      id: `p-${Date.now()}`,
      fileName: asset.fileName || `health-photo-${Date.now()}.jpg`,
      mimeType: asset.mimeType || 'image/jpeg',
      base64: asset.base64,
      uri: asset.uri,
    });
  };

  const pickPdfDocument = async () => {
    setError(null);
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const base64 = await FileSystem.readAsStringAsync(asset.uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    addPage({
      id: `p-${Date.now()}`,
      fileName: asset.name || `document-${Date.now()}.pdf`,
      mimeType: asset.mimeType || 'application/pdf',
      base64,
      uri: asset.mimeType?.startsWith('image/') ? asset.uri : null,
    });
  };

  const updateLab = (idx: number, patch: Partial<ExtractedLabRow>) => {
    setExtracted((prev) => {
      if (!prev) return prev;
      const next = [...prev.labResults];
      next[idx] = {...next[idx], ...patch};
      return {...prev, labResults: next};
    });
  };

  const updateMed = (idx: number, patch: Partial<ExtractedMedicationRow>) => {
    setExtracted((prev) => {
      if (!prev) return prev;
      const next = [...prev.medications];
      next[idx] = {...next[idx], ...patch};
      return {...prev, medications: next};
    });
  };

  const handleSaveToWard = async (instantConfirm = false) => {
    if (!extracted) return;
    if (!confirmed && !instantConfirm) return;
    if (instantConfirm) setConfirmed(true);
    setError(null);
    setStage('saving');
    try {
      const cleanedDiagnoses = diagnosesText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const reviewed: ExtractedClinicalDocument = {
        ...extracted,
        diagnoses: cleanedDiagnoses,
        suggestedWard: selectedWard,
        bedLabel,
      };
      const tpl = templates.find((t) => t.code === selectedTemplateCode);
      const primaryPage = pages[0];
      const res = await commitReviewedOcrToWard({
        confirmedByClinician: true,
        templateCode: selectedTemplateCode || 'OPD-SOAP-01',
        departmentCode: tpl?.departmentCode || reviewed.suggestedDepartmentCode || 'MED',
        wardUnit: selectedWard,
        bedLabel,
        extracted: reviewed,
        archiveToVault,
        allowDuplicate: true,
        syncMedicationsToEmar: syncMedicationsToEmar && reviewed.medications.length > 0,
        sourceFileName: archiveToVault ? primaryPage?.fileName : undefined,
        sourceMimeType: archiveToVault ? primaryPage?.mimeType : undefined,
        sourceFileBase64: archiveToVault ? primaryPage?.base64 : undefined,
        sourcePages:
          archiveToVault && pages.length > 1
            ? pages.map((p) => ({
                fileName: p.fileName,
                mimeType: p.mimeType,
                fileDataBase64: p.base64,
              }))
            : undefined,
      });
      setExtracted(reviewed);
      setSaved(res);
      setStage('saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save record to hospital ward.');
      setStage('review');
    }
  };

  const handlePrintOrSharePdf = async (paperSize: 'A4' | 'A5' = 'A4') => {
    if (!extracted) return;
    const html = buildRecordHtml({extracted, wardUnit: selectedWard, bedLabel, saved, paperSize});
    const {uri} = await Print.printToFileAsync({html});
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {mimeType: 'application/pdf', dialogTitle: `Share Ward Record (${paperSize} PDF)`});
    } else {
      await Print.printAsync({html});
    }
  };

  const handleExportWord = async () => {
    if (!extracted) return;
    const docxBase64 = buildMobileDocxBase64({
      documentTitle: extracted.documentTitle,
      patientName: extracted.patientName,
      patientMrn: extracted.patientMrn,
      wardUnit: selectedWard,
      bedLabel,
      documentDate: extracted.documentDate,
      sourceFacility: extracted.sourceFacility,
      diagnoses: extracted.diagnoses,
      vitals: extracted.vitals,
      labResults: extracted.labResults,
      medications: extracted.medications,
      clinicalSummary: extracted.clinicalSummary,
      recommendations: extracted.recommendations,
    });
    const fileUri = `${FileSystem.cacheDirectory}opes-ward-${Date.now()}.docx`;
    await FileSystem.writeAsStringAsync(fileUri, docxBase64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        dialogTitle: 'Export OpenXML Word Document (.docx)',
      });
    }
  };

  const reset = () => {
    setStage('capture');
    setError(null);
    setPages([]);
    setExtracted(null);
    setDuplicateMatch(null);
    setSplitDocs([]);
    setActiveSplitIdx(0);
    setDiagnosesText('');
    setSaved(null);
    setConfirmed(false);
    setActiveQueueId(null);
  };

  const criticalLabs = extracted ? extracted.labResults.filter((r) => r.flag === 'CRITICAL') : [];
  const missingKeyFields: string[] = [];
  if (extracted) {
    if (!extracted.patientName.trim()) missingKeyFields.push('Patient Name');
    if (!extracted.patientMrn.trim()) missingKeyFields.push('Patient MRN');
  }
  const activePresetInfo = CAPTURE_PRESETS.find((p) => p.key === capturePreset) || CAPTURE_PRESETS[0];

  return (
    <ScrollView style={[styles.screen, {backgroundColor: colors.surface}]} contentContainerStyle={styles.content}>
      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          {pages.length > 0 && stage === 'capture' && (
            <Pressable style={styles.queueBtn} onPress={() => void saveCurrentBatchOffline()}>
              <CloudOff color={COLORS.navy} size={14} />
              <Text style={styles.queueBtnText}>Save Batch Offline &amp; Retry Later</Text>
            </Pressable>
          )}
        </View>
      )}

      {stage === 'capture' && (
        <>
          {params.patientName ? (
            <View style={styles.prefillBanner}>
              <Text style={styles.prefillText}>
                Target Patient: {params.patientName} ({params.patientMrn}) · {selectedWard}
              </Text>
            </View>
          ) : null}

          <View style={styles.card}>
            <View style={styles.centerHero}>
              <View style={styles.heroIcon}>
                <ScanText color={COLORS.navy} size={28} />
              </View>
              <Text style={styles.title}>High-Accuracy Health Scanner → Ward</Text>
              <Text style={styles.subtitle}>
                Capture 1 to {MAX_PAGES} pages of lab printouts, discharge summaries, or prescriptions — or import a PDF.
              </Text>
            </View>

            {/* Document Capture Mode Presets */}
            <Text style={styles.sectionLabel}>DOCUMENT MODE PRESET</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8}}>
              {CAPTURE_PRESETS.map((preset) => {
                const active = capturePreset === preset.key;
                return (
                  <Pressable
                    key={preset.key}
                    onPress={() => setCapturePreset(preset.key)}
                    style={[styles.wardChip, active && styles.wardChipActive]}
                  >
                    <Text style={[styles.wardChipText, active && {color: COLORS.white}]}>{preset.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Text style={styles.reviewSub}>{activePresetInfo.tip}</Text>

            {/* OCR Accuracy Toggles */}
            <View style={styles.subCard}>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Crop edges before OCR (removes desk clutter)</Text>
                <Switch value={cropBeforeOcr} onValueChange={setCropBeforeOcr} />
              </View>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Crisp High-Res capture (100% for small lab tables)</Text>
                <Switch value={highResOcr} onValueChange={setHighResOcr} />
              </View>
            </View>

            <Pressable style={styles.primaryBtn} onPress={() => void captureWithCamera()}>
              <Camera color={COLORS.white} size={18} />
              <Text style={styles.primaryBtnText}>
                {pages.length > 0 ? `Add Page ${pages.length + 1} with Camera` : 'Scan with Camera'}
              </Text>
            </Pressable>

            <View style={styles.rowGap}>
              <Pressable style={[styles.secondaryBtn, {flex: 1}]} onPress={() => void pickFromGallery()}>
                <ImageIcon color={COLORS.navy} size={16} />
                <Text style={styles.secondaryBtnText}>Photo Library</Text>
              </Pressable>
              <Pressable style={[styles.secondaryBtn, {flex: 1}]} onPress={() => void pickPdfDocument()}>
                <FileUp color={COLORS.navy} size={16} />
                <Text style={styles.secondaryBtnText}>Import PDF</Text>
              </Pressable>
            </View>
          </View>

          {pages.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.sectionLabel}>
                QUEUED SCAN PAGES ({pages.length} / {MAX_PAGES})
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 10}}>
                {pages.map((p, idx) => (
                  <View key={p.id} style={styles.thumbBox}>
                    {p.uri ? (
                      <Image source={{uri: p.uri}} style={styles.thumbImg} />
                    ) : (
                      <View style={[styles.thumbImg, styles.pdfThumb]}>
                        <Text style={styles.pdfThumbText}>PDF</Text>
                      </View>
                    )}
                    <Text style={styles.thumbLabel}>Page {idx + 1}</Text>
                    <View style={styles.rowGap}>
                      {idx > 0 && (
                        <Pressable style={styles.thumbDel} onPress={() => movePage(idx, -1)}>
                          <Text style={styles.thumbLabel}>◀</Text>
                        </Pressable>
                      )}
                      {idx < pages.length - 1 && (
                        <Pressable style={styles.thumbDel} onPress={() => movePage(idx, 1)}>
                          <Text style={styles.thumbLabel}>▶</Text>
                        </Pressable>
                      )}
                      <Pressable
                        style={styles.thumbDel}
                        onPress={() => setPages((prev) => prev.filter((item) => item.id !== p.id))}
                      >
                        <Trash2 color={COLORS.navy} size={13} />
                      </Pressable>
                    </View>
                  </View>
                ))}
              </ScrollView>

              {pages.length > 1 && (
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Auto-split mixed stack into separate documents</Text>
                  <Switch value={autoSplit} onValueChange={setAutoSplit} />
                </View>
              )}

              <Pressable
                style={styles.primaryBtn}
                onPress={() =>
                  void runOcrOnPages(
                    pages.map((p) => ({
                      fileName: p.fileName,
                      mimeType: p.mimeType,
                      fileDataBase64: p.base64,
                    })),
                  )
                }
              >
                <ScanText color={COLORS.white} size={18} />
                <Text style={styles.primaryBtnText}>
                  Run OCR on {pages.length} Page{pages.length > 1 ? 's' : ''}
                </Text>
              </Pressable>

              <Pressable style={styles.secondaryBtn} onPress={() => void saveCurrentBatchOffline()}>
                <CloudOff color={COLORS.navy} size={15} />
                <Text style={styles.secondaryBtnText}>Save to Offline Queue</Text>
              </Pressable>
            </View>
          )}

          {offlineQueue.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.sectionLabel}>OFFLINE QUEUED SCANS ({offlineQueue.length})</Text>
              {offlineQueue.map((item) => (
                <View key={item.id} style={styles.subCard}>
                  <View style={styles.rowBetween}>
                    <View style={{flex: 1}}>
                      <Text style={styles.reviewTitle}>
                        {item.pages.length} page(s) · {item.patientName || item.wardUnit || 'Ward Scan'}
                      </Text>
                      <Text style={styles.reviewSub}>
                        Queued {new Date(item.createdAt).toLocaleString()}
                      </Text>
                    </View>
                    <Pressable
                      style={styles.smallAddBtn}
                      onPress={() => {
                        setActiveQueueId(item.id);
                        void runOcrOnPages(item.pages, item.id);
                      }}
                    >
                      <Text style={styles.smallAddText}>
                        {activeQueueId === item.id ? 'Syncing...' : 'Run OCR'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          )}
        </>
      )}

      {(stage === 'scanning' || stage === 'saving') && (
        <View style={[styles.card, styles.centerHero]}>
          <ActivityIndicator size="large" color={COLORS.navy} />
          <Text style={styles.title}>
            {stage === 'scanning'
              ? `Running Clinical OCR (${Math.max(1, pages.length)} page${pages.length > 1 ? 's' : ''})...`
              : `Saving Verified Record into ${selectedWard}...`}
          </Text>
          <Text style={styles.subtitle}>
            {stage === 'scanning'
              ? 'Extracting patient ID, vitals, lab panels, medications & diagnoses.'
              : 'Creating ward chart, updating patient registry, and indexing DMS Vault.'}
          </Text>
        </View>
      )}

      {stage === 'review' && extracted && (
        <View style={{gap: 12}}>
          {duplicateMatch && (
            <View style={styles.errorBox}>
              <Text style={styles.criticalTitle}>
                Possible Duplicate Scan Detected ({duplicateMatch.uid})
              </Text>
              <Text style={styles.reviewSub}>
                Already filed for {duplicateMatch.patientName} ({duplicateMatch.patientMrn}) on{' '}
                {new Date(duplicateMatch.createdAt).toLocaleDateString()}. Confirm below only if filing an update.
              </Text>
            </View>
          )}

          {splitDocs.length > 1 && (
            <View style={styles.card}>
              <Text style={styles.sectionLabel}>
                AUTO-SPLIT DETECTED {splitDocs.length} SEPARATE DOCUMENTS
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8}}>
                {splitDocs.map((docItem, idx) => (
                  <Pressable
                    key={docItem.documentIndex}
                    onPress={() => {
                      setActiveSplitIdx(idx);
                      setExtracted(docItem.extracted);
                      setDiagnosesText((docItem.extracted.diagnoses || []).join(', '));
                      if (docItem.extracted.suggestedWard) setSelectedWard(docItem.extracted.suggestedWard);
                    }}
                    style={[styles.wardChip, activeSplitIdx === idx && styles.wardChipActive]}
                  >
                    <Text style={[styles.wardChipText, activeSplitIdx === idx && {color: COLORS.white}]}>
                      Doc {idx + 1}: {docItem.extracted.documentTitle.slice(0, 22)}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

          {criticalLabs.length > 0 && (
            <View style={styles.criticalBanner}>
              <AlertOctagon color="#991B1B" size={20} />
              <View style={{flex: 1}}>
                <Text style={styles.criticalTitle}>
                  CRITICAL LAB ALERT ({criticalLabs.length})
                </Text>
                <Text style={styles.criticalSub}>
                  {criticalLabs.map((r) => `${r.testName}: ${r.result} ${r.unit}`).join(' · ')}
                </Text>
              </View>
            </View>
          )}

          <View style={styles.reviewBanner}>
            <ShieldCheck color={COLORS.navy} size={20} />
            <View style={{flex: 1}}>
              <Text style={styles.reviewTitle}>OCR Quality &amp; Verification Check</Text>
              <Text style={styles.reviewSub}>
                {extracted.labResults.length} lab value(s) · {extracted.medications.length} med(s) ·{' '}
                {extracted.diagnoses.length} diagnosis tag(s) extracted.
              </Text>
              {extracted.confidenceNotes ? (
                <Text style={[styles.reviewSub, {color: COLORS.navy, fontWeight: '600', marginTop: 4}]}>
                  OCR Notes: {extracted.confidenceNotes}
                </Text>
              ) : null}
              {missingKeyFields.length > 0 ? (
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6}}>
                  <AlertTriangle color="#B45309" size={14} />
                  <Text style={{fontSize: 12, fontWeight: '700', color: '#B45309'}}>
                    Double-check missing: {missingKeyFields.join(', ')}
                  </Text>
                </View>
              ) : (
                <Pressable
                  style={[styles.primaryBtn, {height: 38, marginTop: 8}]}
                  onPress={() => void handleSaveToWard(true)}
                >
                  <Sparkles color={COLORS.white} size={15} />
                  <Text style={[styles.primaryBtnText, {fontSize: 12}]}>
                    1-Tap Verify &amp; File to {selectedWard}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>

          {pages[0]?.uri && (
            <Image source={{uri: pages[0].uri}} style={styles.previewImg} resizeMode="contain" />
          )}

          {/* Ward & Template Selection */}
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>TARGET HOSPITAL WARD &amp; FORM TEMPLATE</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8}}>
              {wards.map((ward) => {
                const active = ward === selectedWard;
                return (
                  <Pressable
                    key={ward}
                    onPress={() => setSelectedWard(ward)}
                    style={[styles.wardChip, active && styles.wardChipActive]}
                  >
                    <Text style={[styles.wardChipText, active && {color: COLORS.white}]}>{ward}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {templates.length > 0 && (
              <>
                <Text style={styles.fieldLabel}>Ward Form Template</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8}}>
                  {templates.slice(0, 8).map((tpl) => {
                    const active = tpl.code === selectedTemplateCode;
                    return (
                      <Pressable
                        key={tpl.code}
                        onPress={() => setSelectedTemplateCode(tpl.code)}
                        style={[styles.wardChip, active && styles.wardChipActive]}
                      >
                        <Text style={[styles.wardChipText, active && {color: COLORS.white}]}>
                          {tpl.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </>
            )}
            <Text style={styles.fieldLabel}>Bed / Room</Text>
            <TextInput
              value={bedLabel}
              onChangeText={setBedLabel}
              placeholder="e.g. Bed 04"
              style={styles.input}
            />
          </View>

          {/* Editable Patient & Document */}
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>PATIENT &amp; DOCUMENT</Text>
            <Text style={styles.fieldLabel}>Document Title</Text>
            <TextInput
              value={extracted.documentTitle}
              onChangeText={(v: string) => setExtracted({...extracted, documentTitle: v})}
              style={styles.input}
            />
            <Text style={styles.fieldLabel}>Patient Full Name</Text>
            <TextInput
              value={extracted.patientName}
              onChangeText={(v: string) => setExtracted({...extracted, patientName: v})}
              style={styles.input}
            />
            <View style={styles.rowGap}>
              <View style={{flex: 1}}>
                <Text style={styles.fieldLabel}>Patient MRN</Text>
                <TextInput
                  value={extracted.patientMrn}
                  onChangeText={(v: string) => setExtracted({...extracted, patientMrn: v.toUpperCase()})}
                  style={styles.input}
                />
              </View>
              <View style={{flex: 1}}>
                <Text style={styles.fieldLabel}>DOB</Text>
                <TextInput
                  value={extracted.patientDob}
                  onChangeText={(v: string) => setExtracted({...extracted, patientDob: v})}
                  placeholder="YYYY-MM-DD"
                  style={styles.input}
                />
              </View>
            </View>
            <Text style={styles.fieldLabel}>Source Facility / Laboratory</Text>
            <TextInput
              value={extracted.sourceFacility}
              onChangeText={(v: string) => setExtracted({...extracted, sourceFacility: v})}
              placeholder="Hospital or lab name"
              style={styles.input}
            />
            <Text style={styles.fieldLabel}>Chief Complaint / Clinical Indication</Text>
            <TextInput
              value={extracted.chiefComplaintOrReason}
              onChangeText={(v: string) => setExtracted({...extracted, chiefComplaintOrReason: v})}
              placeholder="Reason for visit or test indication"
              style={styles.input}
            />
            <Text style={styles.fieldLabel}>Diagnoses (comma separated)</Text>
            <TextInput
              value={diagnosesText}
              onChangeText={setDiagnosesText}
              placeholder="e.g. Microcytic anemia"
              style={styles.input}
            />
          </View>

          {/* Editable Vitals */}
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>VITAL SIGNS</Text>
            <View style={styles.vitalsGrid}>
              {(
                [
                  ['bp', 'BP'],
                  ['hr', 'HR'],
                  ['rr', 'RR'],
                  ['temp', 'Temp'],
                  ['spo2', 'SpO2'],
                ] as const
              ).map(([k, lbl]) => (
                <View key={k} style={styles.vitalCell}>
                  <Text style={styles.vitalLabel}>{lbl}</Text>
                  <TextInput
                    value={extracted.vitals[k]}
                    onChangeText={(v: string) =>
                      setExtracted({...extracted, vitals: {...extracted.vitals, [k]: v}})
                    }
                    style={styles.vitalInput}
                  />
                </View>
              ))}
            </View>
          </View>

          {/* Editable Lab Results */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionLabel}>LAB RESULTS ({extracted.labResults.length})</Text>
              <Pressable
                style={styles.smallAddBtn}
                onPress={() =>
                  setExtracted({
                    ...extracted,
                    labResults: [
                      ...extracted.labResults,
                      {testName: '', result: '', unit: '', referenceRange: '', flag: ''},
                    ],
                  })
                }
              >
                <Plus color={COLORS.navy} size={14} />
                <Text style={styles.smallAddText}>Add</Text>
              </Pressable>
            </View>
            {extracted.labResults.map((row, idx) => (
              <View
                key={idx}
                style={[
                  styles.subCard,
                  row.flag === 'CRITICAL' && {backgroundColor: '#FEF2F2', borderColor: '#FCA5A5'},
                ]}
              >
                <View style={styles.rowBetween}>
                  <TextInput
                    value={row.testName}
                    onChangeText={(v: string) => updateLab(idx, {testName: v})}
                    placeholder="Test name"
                    style={[styles.input, {flex: 1, height: 38}]}
                  />
                  <Pressable
                    onPress={() =>
                      setExtracted({
                        ...extracted,
                        labResults: extracted.labResults.filter((_, i) => i !== idx),
                      })
                    }
                    style={{padding: 8}}
                  >
                    <Trash2 color={COLORS.textMuted} size={16} />
                  </Pressable>
                </View>
                <View style={styles.rowGap}>
                  <TextInput
                    value={row.result}
                    onChangeText={(v: string) => updateLab(idx, {result: v})}
                    placeholder="Result"
                    style={[styles.input, {flex: 1, height: 38}]}
                  />
                  <TextInput
                    value={row.unit}
                    onChangeText={(v: string) => updateLab(idx, {unit: v})}
                    placeholder="Unit"
                    style={[styles.input, {flex: 1, height: 38}]}
                  />
                  <TextInput
                    value={row.flag}
                    onChangeText={(v: string) => updateLab(idx, {flag: v.toUpperCase() as ExtractedLabRow['flag']})}
                    placeholder="Flag"
                    style={[styles.input, {width: 72, height: 38}]}
                  />
                </View>
              </View>
            ))}
          </View>

          {/* Editable Medications */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionLabel}>MEDICATIONS ({extracted.medications.length})</Text>
              <Pressable
                style={styles.smallAddBtn}
                onPress={() =>
                  setExtracted({
                    ...extracted,
                    medications: [
                      ...extracted.medications,
                      {medication: '', dose: '', route: '', frequency: '', instructions: ''},
                    ],
                  })
                }
              >
                <Plus color={COLORS.navy} size={14} />
                <Text style={styles.smallAddText}>Add</Text>
              </Pressable>
            </View>
            {extracted.medications.map((med, idx) => (
              <View key={idx} style={styles.subCard}>
                <View style={styles.rowBetween}>
                  <TextInput
                    value={med.medication}
                    onChangeText={(v: string) => updateMed(idx, {medication: v})}
                    placeholder="Medication name"
                    style={[styles.input, {flex: 1, height: 38}]}
                  />
                  <Pressable
                    onPress={() =>
                      setExtracted({
                        ...extracted,
                        medications: extracted.medications.filter((_, i) => i !== idx),
                      })
                    }
                    style={{padding: 8}}
                  >
                    <Trash2 color={COLORS.textMuted} size={16} />
                  </Pressable>
                </View>
                <View style={styles.rowGap}>
                  <TextInput
                    value={med.dose}
                    onChangeText={(v: string) => updateMed(idx, {dose: v})}
                    placeholder="Dose"
                    style={[styles.input, {flex: 1, height: 38}]}
                  />
                  <TextInput
                    value={med.frequency}
                    onChangeText={(v: string) => updateMed(idx, {frequency: v})}
                    placeholder="Frequency"
                    style={[styles.input, {flex: 1, height: 38}]}
                  />
                </View>
              </View>
            ))}
          </View>

          {/* Summary & Vault Toggle */}
          <View style={styles.card}>
            <Text style={styles.fieldLabel}>Clinical Summary</Text>
            <TextInput
              value={extracted.clinicalSummary}
              onChangeText={(v: string) => setExtracted({...extracted, clinicalSummary: v})}
              multiline
              numberOfLines={4}
              style={[styles.input, {height: 92, textAlignVertical: 'top', paddingTop: 10}]}
            />
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Archive scan + verified OCR text in DMS Vault</Text>
              <Switch value={archiveToVault} onValueChange={setArchiveToVault} />
            </View>
            {extracted.medications.length > 0 && (
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>
                  Sync {extracted.medications.length} medication(s) to Ward eMAR Queue
                </Text>
                <Switch value={syncMedicationsToEmar} onValueChange={setSyncMedicationsToEmar} />
              </View>
            )}
          </View>

          {/* Clinician Confirmation Gate */}
          <Pressable style={styles.confirmBox} onPress={() => setConfirmed((v) => !v)}>
            <View style={[styles.checkbox, confirmed && styles.checkboxChecked]}>
              {confirmed && <Check color={COLORS.white} size={14} />}
            </View>
            <Text style={styles.confirmText}>
              Yes, I have reviewed this extracted clinical data and approve saving it to {selectedWard} and OPES CDMS.
            </Text>
          </Pressable>

          <View style={styles.rowGap}>
            <Pressable style={styles.secondaryBtn} onPress={reset}>
              <Text style={styles.secondaryBtnText}>Rescan</Text>
            </Pressable>
            <Pressable
              disabled={!confirmed}
              style={[styles.primaryBtn, {flex: 1}, !confirmed && {opacity: 0.45}]}
              onPress={() => void handleSaveToWard()}
            >
              <Check color={COLORS.white} size={18} />
              <Text style={styles.primaryBtnText}>Yes, Save to Ward &amp; System</Text>
            </Pressable>
          </View>
        </View>
      )}

      {stage === 'saved' && saved && (
        <View style={[styles.card, styles.centerHero]}>
          <CheckCircle2 color={COLORS.navy} size={42} />
          <Text style={styles.title}>Saved to {saved.wardUnit}</Text>
          <Text style={styles.subtitle}>
            Record UID: {saved.document.uid} · QR Verify: {saved.document.verificationCode}
          </Text>
          <View style={[styles.rowGap, {width: '100%', marginTop: 8}]}>
            <Pressable style={[styles.primaryBtn, {flex: 1}]} onPress={() => void handlePrintOrSharePdf('A4')}>
              <Printer color={COLORS.white} size={16} />
              <Text style={styles.primaryBtnText}>A4 PDF</Text>
            </Pressable>
            <Pressable style={[styles.secondaryBtn, {flex: 1}]} onPress={() => void handlePrintOrSharePdf('A5')}>
              <Printer color={COLORS.navy} size={16} />
              <Text style={styles.secondaryBtnText}>A5 PDF</Text>
            </Pressable>
            <Pressable style={[styles.secondaryBtn, {flex: 1}]} onPress={() => void handleExportWord()}>
              <FileDown color={COLORS.navy} size={16} />
              <Text style={styles.secondaryBtnText}>Word</Text>
            </Pressable>
          </View>
          <Pressable
            style={[styles.secondaryBtn, {width: '100%'}]}
            onPress={() =>
              router.push({
                pathname: '/messaging',
                params: {
                  patientName: extracted?.patientName || saved.document.patientName,
                  presetMessage: `Hello ${extracted?.patientName || saved.document.patientName || 'Patient'}, your ${extracted?.documentTitle || 'clinical report'} has been filed at OPES CDMS Hospital (${saved.wardUnit}). Summary: ${(extracted?.clinicalSummary || 'Reviewed by your care team').slice(0, 140)}`,
                },
              })
            }
          >
            <MessageSquare color={COLORS.navy} size={16} />
            <Text style={styles.secondaryBtnText}>Send Summary via SMS / WhatsApp</Text>
          </Pressable>
          <Pressable style={[styles.secondaryBtn, {width: '100%'}]} onPress={reset}>
            <RefreshCw color={COLORS.navy} size={16} />
            <Text style={styles.secondaryBtnText}>Scan Another Document</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: COLORS.surface},
  content: {padding: 16, gap: 14, paddingBottom: 40},
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 10,
  },
  subCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    gap: 8,
  },
  prefillBanner: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.navy,
    borderRadius: 10,
    padding: 10,
  },
  prefillText: {fontSize: 12, fontWeight: '700', color: COLORS.navy},
  centerHero: {alignItems: 'center', gap: 10, paddingVertical: 12},
  heroIcon: {
    width: 60,
    height: 60,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {fontSize: 17, fontWeight: '800', color: COLORS.navy, textAlign: 'center'},
  subtitle: {fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 19},
  thumbBox: {
    width: 78,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 4,
    backgroundColor: COLORS.surface,
  },
  thumbImg: {width: 68, height: 84, borderRadius: 6},
  pdfThumb: {backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center'},
  pdfThumbText: {fontSize: 12, fontWeight: '800', color: COLORS.navy},
  thumbLabel: {fontSize: 10, fontFamily: 'monospace', fontWeight: '700', color: COLORS.navy},
  thumbDel: {padding: 4},
  primaryBtn: {
    backgroundColor: COLORS.navy,
    height: 48,
    borderRadius: 10,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {color: COLORS.white, fontWeight: '700', fontSize: 14},
  secondaryBtn: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    height: 46,
    borderRadius: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryBtnText: {color: COLORS.navy, fontWeight: '600', fontSize: 13},
  rowGap: {flexDirection: 'row', gap: 8},
  rowBetween: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  criticalBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 2,
    borderColor: '#B91C1C',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    gap: 10,
  },
  criticalTitle: {fontSize: 13, fontWeight: '800', color: '#991B1B'},
  criticalSub: {fontSize: 12, color: '#7F1D1D', marginTop: 2, fontWeight: '600'},
  reviewBanner: {
    backgroundColor: COLORS.white,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    gap: 10,
  },
  reviewTitle: {fontSize: 14, fontWeight: '700', color: COLORS.navy},
  reviewSub: {fontSize: 12, color: COLORS.textSecondary, marginTop: 2},
  previewImg: {
    width: '100%',
    height: 190,
    borderRadius: 12,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionLabel: {fontSize: 11, fontWeight: '700', letterSpacing: 0.8, color: COLORS.textMuted},
  fieldLabel: {fontSize: 12, fontWeight: '600', color: COLORS.textSecondary, marginTop: 4},
  input: {
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    color: COLORS.navy,
    backgroundColor: COLORS.white,
  },
  vitalsGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  vitalCell: {width: '30.5%', gap: 4},
  vitalLabel: {fontSize: 10, fontFamily: 'monospace', color: COLORS.textMuted},
  vitalInput: {
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 8,
    height: 38,
    fontSize: 13,
    color: COLORS.navy,
    backgroundColor: COLORS.white,
  },
  smallAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  smallAddText: {fontSize: 12, fontWeight: '600', color: COLORS.navy},
  wardChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.white,
  },
  wardChipActive: {backgroundColor: COLORS.navy, borderColor: COLORS.navy},
  wardChipText: {fontSize: 12, fontWeight: '600', color: COLORS.navy},
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
  },
  switchLabel: {fontSize: 13, color: COLORS.navy, flex: 1, paddingRight: 10},
  confirmBox: {
    backgroundColor: COLORS.white,
    borderWidth: 2,
    borderColor: COLORS.borderStrong,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: {backgroundColor: COLORS.navy},
  confirmText: {flex: 1, fontSize: 13, color: COLORS.navy, lineHeight: 19},
  errorBox: {
    backgroundColor: COLORS.white,
    borderWidth: 1.5,
    borderColor: COLORS.navy,
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  errorText: {color: COLORS.navy, fontSize: 13, fontWeight: '600'},
  queueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  queueBtnText: {fontSize: 12, fontWeight: '700', color: COLORS.navy},
});
