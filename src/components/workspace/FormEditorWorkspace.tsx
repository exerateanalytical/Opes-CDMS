/**
 * @module components/workspace/FormEditorWorkspace
 *
 * Interactive Clinical Document Editor workspace extracted from App.tsx.
 * Hosts Digital Fill / Live Preview / Blank Print modes, Paper size & Bilingual picker,
 * Bedside voice dictation, Live CDS & Critical Read-Back Escalation,
 * Clinical Terminology Picker (ICD-10/LOINC/SNOMED/RxNorm), PACS/DICOM Study Linker,
 * Zebra ZPL-II Thermal Label Studio, ClinicalFormRenderer, and CollabDrawer.
 */
import {useEffect, useMemo, useState, type RefObject} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookText,
  Check,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Code2,
  Copy,
  Download,
  Eye,
  FilePenLine,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  Languages,
  Lightbulb,
  Link2,
  Loader2,
  Lock,
  Printer,
  QrCode,
  Save,
  Send,
  Share2,
  SlidersHorizontal,
  Tag,
  UserCheck,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {buildDocumentPath, buildFormPath} from '../../lib/form-urls.ts';
import {emitLanguageChange} from '../../shared/seo-i18n.ts';
import {saveFormLanguagePrefs, type FormLanguageCode} from '../../shared/form-languages.ts';
import {
  canCosignDocument,
  canFinalizeDocument,
  canIssueAddendum,
  canVoidDocument,
} from '../../shared/permissions.ts';
import {DocumentStatusBadge} from '../DocumentStatusBadge.tsx';
import {EditorAiAssistModal} from '../EditorAiAssistModal.tsx';
import {
  COPY_LABEL_OPTIONS,
  NON_PATIENT_DEPARTMENTS,
  PAPER_SIZE_LIST,
  PAPER_SIZE_SPECS,
  type CollaboratorPresence,
  type DocumentComment,
  type DocumentInstance,
  type DocumentTemplate,
  type DocumentVersion,
  type HospitalBranding,
  type PaperSize,
  type PatientRecord,
  type UserProfile,
  type VendorRecord,
} from '../../shared/types.ts';
import {BedsideVoiceBar} from '../BedsideVoiceBar.tsx';
import {ClinicalFormRenderer} from '../ClinicalFormRenderer.tsx';
import {ClinicalSafetyHud} from '../ClinicalSafetyHud.tsx';
import {ClinicalTerminologyPicker, type TerminologyCodeItem} from '../ClinicalTerminologyPicker.tsx';
import {CollabDrawer} from '../CollabDrawer.tsx';
import {DicomStudyModal} from '../DicomStudyModal.tsx';
import {LanguagePairPicker} from '../LanguagePairPicker.tsx';
import {MobilePrintPreviewSheet} from './MobilePrintPreviewSheet.tsx';
import {ThermalLabelModal} from '../ThermalLabelModal.tsx';

export interface FormEditorWorkspaceProps {
  activeTemplate: DocumentTemplate;
  activeDocument: DocumentInstance | null;
  formData: Record<string, unknown>;
  versions: DocumentVersion[];
  comments: DocumentComment[];
  branding: HospitalBranding;
  departmentOverrides: Record<
    string,
    {customHeaderTitle: string; customSubtitle: string; accentHex: string; slaHours: number}
  >;
  patientsList: PatientRecord[];
  vendorsList: VendorRecord[];
  documents: DocumentInstance[];
  currentUserProfile: UserProfile | null;
  activeSession: {uid: string; email: string | null; displayName: string | null};
  editorMode: 'fill' | 'blank';
  editorPresentation: 'edit' | 'document';
  editorPaperSize: PaperSize;
  editorLangPrefs: {primaryLang: FormLanguageCode; secondaryLang: FormLanguageCode | null};
  editorCopyLabel: string;
  bedsideMode: boolean;
  isLocked: boolean;
  isDirty: boolean;
  saving: boolean;
  autoSaveStatus: 'idle' | 'saving' | 'saved';
  autoSaveTime: string | null;
  copiedLinkKey: string | null;
  downloadingKey: string | null;
  lastFocusedFieldKey: string | null;
  showCollabMobile: boolean;
  exportMenuOpen: boolean;
  resumedDraftBanner: {
    kind: 'local-template' | 'local-document' | 'cloned';
    savedAt?: string;
    sourceUid?: string;
    serverFormData?: Record<string, unknown>;
  } | null;
  collabMembers: CollaboratorPresence[];
  collabConnected?: boolean;
  collabReconnecting?: boolean;
  collabClientId: string;
  editorSheetRef: RefObject<HTMLDivElement | null>;
  onBack: () => void;
  onSetEditorMode: (mode: 'fill' | 'blank') => void;
  onSetEditorPresentation: (pres: 'edit' | 'document') => void;
  onSetEditorPaperSize: (size: PaperSize) => void;
  onSetEditorLangPrefs: (prefs: {primaryLang: FormLanguageCode; secondaryLang: FormLanguageCode | null}) => void;
  onSetEditorCopyLabel: (label: string) => void;
  onToggleBedsideMode: () => void;
  onToggleCollabMobile: () => void;
  onSetExportMenuOpen: (open: boolean) => void;
  onOpenSuggestModal: () => void;
  onOpenMacroModal: () => void;
  onOpenVersionModal: () => void;
  onOpenQrVerifyModal: () => void;
  onOpenDeliveryModal: () => void;
  onOpenFormImprovement: () => void;
  onOpenLifecycleModal: (mode: 'addendum' | 'void', doc: DocumentInstance) => void;
  onSave: (createVersion: boolean) => Promise<DocumentInstance | null>;
  onSubmitForReview: (doc: DocumentInstance) => Promise<void>;
  onFinalize: (force: boolean) => Promise<void>;
  onCloneDocument: (doc: DocumentInstance, tpl: DocumentTemplate) => Promise<void>;
  onDownloadEditorPdf: () => Promise<void>;
  onDownloadEditorHtml: () => Promise<void>;
  onExportDocument: (
    docId: number,
    uid: string,
    format: 'json' | 'fhir' | 'hl7' | 'csv' | 'erp_csv',
  ) => Promise<void>;
  onPrint: () => Promise<void>;
  onCopyDocumentLink: (uid: string) => Promise<void>;
  onCopyFormLink: (code: string, opts?: {mode?: 'fill' | 'blank'}) => Promise<void>;
  onFieldChange: (key: string, value: unknown) => void;
  onFieldFocus: (key: string | null) => void;
  onClearClonedPatientFields: () => void;
  onDiscardLocalTemplateDraft: () => void;
  onRevertLocalDocumentDraft: (serverData: Record<string, unknown>) => void;
  onDismissDraftBanner: () => void;
  onOpenDocument: (docId: number) => void;
  onApplyVendorAutofill: (vendor: VendorRecord) => void;
  onApplyPatientAutofill: (patient: PatientRecord) => void;
  onApplyStaffAutofill: () => void;
  onAddComment: (payload: {body: string; sectionTitle?: string; mentionedEmails?: string[]; parentCommentId?: number | null}) => Promise<void>;
  onToggleResolve: (commentId: number, resolved: boolean) => Promise<void>;
  onRestoreVersion: (versionNumber: number) => Promise<void>;
  onCosign: () => Promise<void>;
  onCompareVersions: () => void;
  onDocumentMetaChanged: () => void;
  onWorkflowChanged: (nextStage: DocumentInstance['workflowStage']) => void;
  onConvertedDocument: (newDocId: number, label: string) => void;
  onOpenVerify: (code: string) => void;
  onToast: (msg: string) => void;
}

export function FormEditorWorkspace({
  activeTemplate,
  activeDocument,
  formData,
  versions,
  comments,
  branding,
  departmentOverrides,
  patientsList,
  vendorsList,
  documents,
  currentUserProfile,
  activeSession,
  editorMode,
  editorPresentation,
  editorPaperSize,
  editorLangPrefs,
  editorCopyLabel,
  bedsideMode,
  isLocked,
  isDirty,
  saving,
  autoSaveStatus,
  autoSaveTime,
  copiedLinkKey,
  downloadingKey,
  lastFocusedFieldKey,
  showCollabMobile,
  exportMenuOpen,
  resumedDraftBanner,
  collabMembers,
  collabConnected,
  collabReconnecting,
  collabClientId,
  editorSheetRef,
  onBack,
  onSetEditorMode,
  onSetEditorPresentation,
  onSetEditorPaperSize,
  onSetEditorLangPrefs,
  onSetEditorCopyLabel,
  onToggleBedsideMode,
  onToggleCollabMobile,
  onSetExportMenuOpen,
  onOpenSuggestModal,
  onOpenMacroModal,
  onOpenVersionModal,
  onOpenQrVerifyModal,
  onOpenDeliveryModal,
  onOpenFormImprovement,
  onOpenLifecycleModal,
  onSave,
  onSubmitForReview,
  onFinalize,
  onCloneDocument,
  onDownloadEditorPdf,
  onDownloadEditorHtml,
  onExportDocument,
  onPrint,
  onCopyDocumentLink,
  onCopyFormLink,
  onFieldChange,
  onFieldFocus,
  onClearClonedPatientFields,
  onDiscardLocalTemplateDraft,
  onRevertLocalDocumentDraft,
  onDismissDraftBanner,
  onOpenDocument,
  onApplyVendorAutofill,
  onApplyPatientAutofill,
  onApplyStaffAutofill,
  onAddComment,
  onToggleResolve,
  onRestoreVersion,
  onCosign,
  onCompareVersions,
  onDocumentMetaChanged,
  onWorkflowChanged,
  onConvertedDocument,
  onOpenVerify,
  onToast,
}: FormEditorWorkspaceProps) {
  const [terminologyOpen, setTerminologyOpen] = useState(false);
  const [dicomOpen, setDicomOpen] = useState(false);
  const [zplOpen, setZplOpen] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [printPreviewSheetOpen, setPrintPreviewSheetOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [pageSetupOpen, setPageSetupOpen] = useState(false);
  const [aiAssistOpen, setAiAssistOpen] = useState(false);
  const [aiAssistMode, setAiAssistMode] = useState<'coach' | 'plain'>('coach');

  const resolvedBranding = (() => {
    const ov = departmentOverrides[(activeTemplate.departmentCode || '').toUpperCase()];
    if (!ov) return branding;
    return {
      ...branding,
      hospitalName: ov.customHeaderTitle || branding.hospitalName,
      tagline: ov.customSubtitle || branding.tagline,
      accentColor: ov.accentHex || branding.accentColor,
    };
  })();

  const patientMrn = String(formData['patient_mrn'] ?? activeDocument?.patientMrn ?? '');
  const patientName = String(formData['patient_name'] ?? activeDocument?.patientName ?? '');
  const linkedPatient = patientsList.find((p) => patientMrn && p.mrn === patientMrn);
  const patientDob = String(formData['patient_dob'] ?? activeDocument?.patientDob ?? linkedPatient?.dateOfBirth ?? '');
  const patientSex = String(formData['patient_sex'] ?? formData['sex'] ?? linkedPatient?.sex ?? '');
  const wardRoom = String(formData['ward_room'] ?? formData['ward'] ?? formData['bed_no'] ?? '');

  const fillProgress = useMemo(() => {
    const allFields = (activeTemplate.schemaJson?.sections || []).flatMap((s) => s.fields || []);
    let total = 0;
    let filled = 0;
    for (const f of allFields) {
      const fType = String(f?.type || '');
      if (!f || !f.key || fType === 'static_note' || fType === 'divider') continue;
      total += 1;
      const v = formData[f.key];
      const hasVal = Array.isArray(v)
        ? v.length > 0
        : typeof v === 'boolean'
          ? v
          : String(v ?? '').trim().length > 0;
      if (hasVal) filled += 1;
    }
    return {filled, total, pct: total > 0 ? Math.round((filled / total) * 100) : 0};
  }, [activeTemplate, formData]);

  const handleQuickStamp = () => {
    if (isLocked || editorMode !== 'fill') return;
    const now = new Date();
    const isoDate = now.toISOString().slice(0, 10);
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const staffName =
      currentUserProfile?.displayName ||
      activeSession.displayName ||
      activeSession.email ||
      'Attending Clinician';
    const staffRole = currentUserProfile?.role ? ` (${currentUserProfile.role})` : '';
    const allFields = (activeTemplate.schemaJson?.sections || []).flatMap((s) => s.fields || []);
    let stamped = 0;

    for (const f of allFields) {
      if (!f || !f.key) continue;
      const cur = formData[f.key];
      if (cur !== undefined && cur !== null && String(cur).trim() !== '') continue;
      const descriptor = `${f.key} ${f.label || ''}`.toLowerCase();
      if (f.type === 'date' && !/(dob|birth|naissance|expiry|expir)/.test(descriptor)) {
        onFieldChange(f.key, isoDate);
        stamped += 1;
      } else if (f.type === 'time') {
        onFieldChange(f.key, timeStr);
        stamped += 1;
      } else if (
        (!f.type || f.type === 'text') &&
        /(clinician|physician|doctor|nurse|author|prepared_by|recorded_by|completed_by|attending|provider|examiner|signatory|medecin|infirmier)/.test(descriptor) &&
        !/(patient|guardian|witness|next_of_kin|emergency)/.test(descriptor)
      ) {
        onFieldChange(f.key, `${staffName}${staffRole}`);
        stamped += 1;
      }
    }

    if (stamped > 0) {
      onToast(`Stamped ${stamped} field${stamped === 1 ? '' : 's'} with today’s date, time, and clinician info.`);
    } else {
      onToast('All date, time, and clinician fields are already populated.');
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'd' && !e.ctrlKey && !e.metaKey && !isLocked && editorMode === 'fill') {
        e.preventDefault();
        handleQuickStamp();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleSaveAndPrint = async () => {
    const saved = await onSave(!activeDocument);
    if (saved) {
      await onPrint();
    }
  };

  const handleInsertTerminology = (item: TerminologyCodeItem) => {
    const formatted = `${item.system}:${item.code} (${item.display})`;
    const allFields = activeTemplate.schemaJson.sections.flatMap((s) => s.fields);

    const focusedField =
      lastFocusedFieldKey && allFields.find((f) => f.key === lastFocusedFieldKey);
    const dxFallback =
      allFields.find((f) =>
        /icd|diagnosis|assessment|impression|medication|prescription|lab|test|code|plan|note/i.test(
          f.key,
        ),
      ) ?? allFields.find((f) => f.type === 'textarea' || f.type === 'text');

    const target = focusedField || dxFallback;
    if (!target) {
      onToast(`Selected ${formatted}.`);
      setTerminologyOpen(false);
      return;
    }

    const current = String(formData[target.key] ?? '').trim();
    const nextVal = current ? `${current}; ${formatted}` : formatted;
    onFieldChange(target.key, nextVal);

    if (item.system === 'ICD10') {
      const icdField = allFields.find((f) => /icd10|icd_code/i.test(f.key));
      if (icdField && icdField.key !== target.key) {
        const curIcd = String(formData[icdField.key] ?? '').trim();
        onFieldChange(icdField.key, curIcd ? `${curIcd}, ${item.code}` : item.code);
      }
    }

    setTerminologyOpen(false);
    onToast(`Inserted ${item.system} ${item.code} into "${target.label}".`);
  };

  const canPublishFinalize =
    !isLocked && editorMode === 'fill' && canFinalizeDocument(currentUserProfile?.role);
  const canSubmitDraft =
    Boolean(activeDocument) && !isLocked && activeDocument?.status === 'DRAFT';

  return (
    <div className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-5 lg:px-6 xl:px-8 pt-3 sm:py-5 pb-28 lg:pb-6">
      {/* Compact Mobile Header (Edit | Preview | Blank Print + collapsible Tools) */}
      <div className="no-print sm:hidden mb-3 bg-white border border-slate-200 rounded-lg p-2.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-navy" />
            Back
          </button>
          <div className="min-w-0 flex-1 flex items-center gap-1.5">
            <span className="text-xs font-semibold text-navy truncate font-mono">
              {activeDocument?.uid ? activeDocument.uid : activeTemplate.code}
            </span>
            {activeDocument && (
              <DocumentStatusBadge
                recordKey={activeDocument.id}
                status={activeDocument.status}
                size="sm"
              />
            )}
          </div>
          <button
            type="button"
            onClick={() => setMobileToolsOpen((v) => !v)}
            className={`min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-semibold shrink-0 cursor-pointer ${
              mobileToolsOpen
                ? 'border-navy bg-navy text-white'
                : 'border-slate-200 bg-white text-navy'
            }`}
            aria-expanded={mobileToolsOpen}
          >
            <SlidersHorizontal className={`w-3.5 h-3.5 ${mobileToolsOpen ? 'text-white' : 'text-navy'}`} />
            Tools
          </button>
        </div>

        {/* Always-visible Edit / Document Preview / Blank Print switcher */}
        <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => {
              onSetEditorMode('fill');
              onSetEditorPresentation('edit');
            }}
            className={`min-h-[36px] px-2 py-1 text-xs font-semibold rounded-sm inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
              editorMode === 'fill' && editorPresentation === 'edit'
                ? 'bg-navy text-white'
                : 'text-navy'
            }`}
          >
            <FilePenLine className="w-3.5 h-3.5 shrink-0" />
            Edit Form
          </button>
          <button
            type="button"
            onClick={() => {
              onSetEditorMode('fill');
              onSetEditorPresentation('document');
            }}
            className={`min-h-[36px] px-2 py-1 text-xs font-semibold rounded-sm inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
              editorMode === 'fill' && editorPresentation === 'document'
                ? 'bg-navy text-white'
                : 'text-navy'
            }`}
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            Preview
          </button>
          <button
            type="button"
            onClick={() => onSetEditorMode('blank')}
            className={`min-h-[36px] px-2 py-1 text-xs font-semibold rounded-sm inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
              editorMode === 'blank' ? 'bg-navy text-white' : 'text-navy'
            }`}
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            Blank Print
          </button>
        </div>

        {/* Dedicated Mobile A4 / A5 Print Preview Sheet Toggle */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div
            className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 border border-slate-200 rounded-md shrink-0"
            role="group"
            aria-label="Mobile paper format"
          >
            {(['A4', 'A5'] as const).map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => onSetEditorPaperSize(size)}
                aria-pressed={editorPaperSize === size}
                className={`min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                  editorPaperSize === size ? 'bg-navy text-white' : 'text-navy'
                }`}
              >
                {size}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPrintPreviewSheetOpen((v) => !v)}
            aria-pressed={printPreviewSheetOpen}
            className={`flex-1 min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold whitespace-nowrap cursor-pointer ${
              printPreviewSheetOpen
                ? 'border-navy bg-navy text-white'
                : 'border-navy bg-white text-navy hover:bg-slate-50'
            }`}
          >
            <FileText className={`w-3.5 h-3.5 shrink-0 ${printPreviewSheetOpen ? 'text-white' : 'text-navy'}`} />
            <span>
              Print Preview Sheet ({PAPER_SIZE_SPECS[editorPaperSize]?.shortLabel ?? editorPaperSize})
            </span>
          </button>
        </div>

        {/* Autosave / dirty status line */}
        {(autoSaveStatus !== 'idle' || isDirty) && (
          <div className="text-[11px] font-mono text-slate-500 px-0.5">
            {autoSaveStatus === 'saving'
              ? 'Auto-saving…'
              : autoSaveStatus === 'saved' && autoSaveTime
                ? `Saved ${autoSaveTime}`
                : isDirty && !isLocked
                  ? 'Unsaved changes'
                  : ''}
          </div>
        )}

        {/* Expandable Mobile Tools & Export Sheet */}
        {mobileToolsOpen && (
          <div className="pt-2.5 border-t border-slate-200 space-y-3">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500">Page &amp; Language Setup</div>
              <div className="flex flex-wrap items-center gap-1.5">
                <LanguagePairPicker
                  compact
                  primaryLang={editorLangPrefs.primaryLang}
                  secondaryLang={editorLangPrefs.secondaryLang}
                  onChange={(primary: FormLanguageCode, secondary: FormLanguageCode | null) => {
                    onSetEditorLangPrefs({primaryLang: primary, secondaryLang: secondary});
                    saveFormLanguagePrefs(primary, secondary);
                    emitLanguageChange(primary, secondary);
                    if (!isLocked) {
                      onFieldChange('__lang', {primary, secondary});
                    }
                  }}
                />
                <select
                  value={editorPaperSize}
                  onChange={(e) => onSetEditorPaperSize(e.target.value as PaperSize)}
                  aria-label="Paper size"
                  className="rounded-sm border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-navy"
                >
                  {PAPER_SIZE_LIST.map((size) => (
                    <option key={size} value={size}>
                      {PAPER_SIZE_SPECS[size].label}
                    </option>
                  ))}
                </select>
                <select
                  value={editorCopyLabel}
                  onChange={(e) => onSetEditorCopyLabel(e.target.value)}
                  aria-label="Printable copy label"
                  className="rounded-sm border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-navy"
                >
                  {COPY_LABEL_OPTIONS.map((opt) => (
                    <option key={opt.value || 'none'} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500">Clinical Tools &amp; Exports</div>
              <div className="grid grid-cols-2 gap-1.5">
              {!isLocked && editorMode === 'fill' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileToolsOpen(false);
                      setTerminologyOpen(true);
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5 text-navy shrink-0" />
                    ICD-10 / Codes
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileToolsOpen(false);
                      onOpenMacroModal();
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
                  >
                    <BookText className="w-3.5 h-3.5 text-navy shrink-0" />
                    Smart Phrases
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileToolsOpen(false);
                      onOpenSuggestModal();
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-navy shrink-0" />
                    Suggest Fields
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileToolsOpen(false);
                      setAiAssistMode('coach');
                      setAiAssistOpen(true);
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-teal-200 bg-teal-50 text-xs font-semibold text-teal-800 cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                    AI Pre-Sign Coach
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileToolsOpen(false);
                      setAiAssistMode('plain');
                      setAiAssistOpen(true);
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-teal-200 bg-teal-50 text-xs font-semibold text-teal-800 cursor-pointer"
                  >
                    <Languages className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                    Plain Language
                  </button>
                  {activeDocument && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setMobileToolsOpen(false);
                        onOpenVersionModal();
                      }}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-navy shrink-0" />
                      Save Version
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileToolsOpen(false);
                  setDicomOpen(true);
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-navy shrink-0" />
                PACS / DICOM
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileToolsOpen(false);
                  setZplOpen(true);
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5 text-navy shrink-0" />
                ZPL Labels
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileToolsOpen(false);
                  onOpenQrVerifyModal();
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-navy shrink-0" />
                QR &amp; Verify
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileToolsOpen(false);
                  void onDownloadEditorHtml();
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-navy shrink-0" />
                Save HTML
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileToolsOpen(false);
                  onOpenFormImprovement();
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5 text-navy shrink-0" />
                Suggest Field
              </button>
              {activeDocument && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileToolsOpen(false);
                      void onCloneDocument(activeDocument, activeTemplate);
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-navy shrink-0" />
                    Clone Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileToolsOpen(false);
                      onToggleCollabMobile();
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5 text-navy shrink-0" />
                    {showCollabMobile ? 'Hide Notes' : 'History & Notes'}
                  </button>
                  {canSubmitDraft && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setMobileToolsOpen(false);
                        void onSubmitForReview(activeDocument);
                      }}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5 text-navy shrink-0" />
                      Submit Review
                    </button>
                  )}
                  {activeDocument.status === 'FINALIZED' && canIssueAddendum(currentUserProfile?.role) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileToolsOpen(false);
                        onOpenLifecycleModal('addendum', activeDocument);
                      }}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
                    >
                      <FilePlus2 className="w-3.5 h-3.5 text-navy shrink-0" />
                      Addendum
                    </button>
                  )}
                  {activeDocument.status !== 'VOID' && canVoidDocument(currentUserProfile?.role) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileToolsOpen(false);
                        onOpenLifecycleModal('void', activeDocument);
                      }}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-red-200 bg-white text-xs font-semibold text-red-700 cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                      Void Record
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileToolsOpen(false);
                      void onExportDocument(activeDocument.id, activeDocument.uid, 'json');
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-navy shrink-0" />
                    JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileToolsOpen(false);
                      void onExportDocument(activeDocument.id, activeDocument.uid, 'fhir');
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-navy shrink-0" />
                    FHIR R4
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileToolsOpen(false);
                      void onExportDocument(activeDocument.id, activeDocument.uid, 'csv');
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-navy cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-navy shrink-0" />
                    CSV
                  </button>
                </>
              )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Desktop / Tablet Streamlined Clinical Editor Toolbar */}
      <div className="no-print hidden sm:flex mb-4 flex-wrap items-center justify-between gap-2.5 bg-white border border-slate-200 rounded-lg px-3.5 py-2">
        {/* Left: Back + Record Identity + Copy Link */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-navy" />
            Back
          </button>
          <span className="h-4 w-px bg-slate-200" aria-hidden="true" />
          <div className="flex items-center gap-2 min-w-0">
            <div className="text-xs font-semibold text-navy truncate max-w-[220px] xl:max-w-[340px]">
              <span className="font-mono">
                {activeDocument?.uid ? `${activeDocument.uid} · ` : ''}{activeTemplate.code}
              </span>
              <span className="font-normal text-slate-500">
                {autoSaveStatus === 'saving'
                  ? ' · Auto-saving…'
                  : autoSaveStatus === 'saved' && autoSaveTime
                    ? ` · Saved ${autoSaveTime}`
                    : isDirty && !isLocked
                      ? ' · Unsaved'
                      : ''}
              </span>
            </div>
            {activeDocument && (
              <DocumentStatusBadge
                recordKey={activeDocument.id}
                status={activeDocument.status}
                size="sm"
              />
            )}
            {fillProgress.total > 0 && (
              <span
                className="hidden sm:inline-flex items-center h-6 px-2 rounded-md border border-slate-200 bg-[#F4F7FA] text-[11px] font-semibold text-[#0C2135] tabular-nums whitespace-nowrap"
                title="Completed form fields"
              >
                {fillProgress.filled}/{fillProgress.total} ({fillProgress.pct}%)
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              activeDocument
                ? void onCopyDocumentLink(activeDocument.uid)
                : void onCopyFormLink(activeTemplate.code, {mode: editorMode})
            }
            className="hidden xl:inline-flex items-center gap-1 h-7 px-2 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-mono text-slate-600 hover:text-navy hover:border-slate-300 whitespace-nowrap cursor-pointer"
            title="Copy direct shareable URL"
          >
            {copiedLinkKey ===
            (activeDocument
              ? `doc:${activeDocument.uid.toUpperCase()}`
              : `form:${activeTemplate.code.toUpperCase()}`) ? (
              <Check className="w-3 h-3 text-slate-700" />
            ) : (
              <Link2 className="w-3 h-3 text-slate-500" />
            )}
            <span>
              {activeDocument
                ? buildDocumentPath(activeDocument.uid)
                : buildFormPath(activeTemplate.code)}
            </span>
          </button>
          {activeDocument && (collabMembers.length > 0 || collabReconnecting) && (
            <div
              className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-xs text-navy"
              title={collabMembers.map((m) => `${m.name}${m.activeFieldKey ? ` (editing ${m.activeFieldKey})` : ''}`).join(', ')}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  collabConnected ? 'bg-navy' : collabReconnecting ? 'bg-slate-600' : 'bg-slate-400'
                }`}
              />
              <Users className="w-3.5 h-3.5 text-navy" />
              <span className="font-mono tabular-nums">
                {collabReconnecting ? 'Syncing…' : collabMembers.length}
              </span>
            </div>
          )}
        </div>

        {/* Center/Right: Mode Switcher + Grouped Menus + Primary Clinical Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Edit | Preview | Blank Print */}
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => {
                onSetEditorMode('fill');
                onSetEditorPresentation('edit');
              }}
              className={`h-7 px-2.5 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                editorMode === 'fill' && editorPresentation === 'edit'
                  ? 'bg-navy text-white'
                  : 'text-slate-700 hover:text-navy'
              }`}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => {
                onSetEditorMode('fill');
                onSetEditorPresentation(editorPresentation === 'document' ? 'edit' : 'document');
              }}
              className={`h-7 px-2.5 text-xs font-semibold rounded-sm whitespace-nowrap inline-flex items-center gap-1 cursor-pointer ${
                editorMode === 'fill' && editorPresentation === 'document'
                  ? 'bg-navy text-white'
                  : 'text-slate-700 hover:text-navy'
              }`}
              title="Preview live filled document, signatures, seal, and QR code"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview
            </button>
            <button
              type="button"
              onClick={() => onSetEditorMode('blank')}
              className={`h-7 px-2.5 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                editorMode === 'blank' ? 'bg-navy text-white' : 'text-slate-700 hover:text-navy'
              }`}
            >
              Blank
            </button>
          </div>

          {/* Grouped Page Setup Popover (Paper size, Language pair, Copy label) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setPageSetupOpen((v) => !v);
                setToolsMenuOpen(false);
                onSetExportMenuOpen(false);
              }}
              aria-expanded={pageSetupOpen}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              title="Paper size, bilingual form language, and copy stamp"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-navy" />
              <span className="font-mono">{PAPER_SIZE_SPECS[editorPaperSize].shortLabel}</span>
              <span className="text-slate-300">·</span>
              <span className="uppercase">{editorLangPrefs.primaryLang}</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>
            {pageSetupOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setPageSetupOpen(false)} />
                <div className="absolute right-0 mt-1.5 z-30 w-72 rounded-md border border-slate-200 bg-white p-3 space-y-3">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 mb-1.5">Paper Format</div>
                    <div className="grid grid-cols-4 gap-1 p-0.5 bg-slate-100 rounded-md">
                      {PAPER_SIZE_LIST.map((size) => (
                        <button
                          key={size}
                          type="button"
                          title={PAPER_SIZE_SPECS[size].label}
                          onClick={() => onSetEditorPaperSize(size)}
                          className={`py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
                            editorPaperSize === size
                              ? 'bg-navy text-white'
                              : 'text-slate-700 hover:text-navy'
                          }`}
                        >
                          {PAPER_SIZE_SPECS[size].shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 mb-1.5">Form Language Pair</div>
                    <LanguagePairPicker
                      compact
                      primaryLang={editorLangPrefs.primaryLang}
                      secondaryLang={editorLangPrefs.secondaryLang}
                      onChange={(primary: FormLanguageCode, secondary: FormLanguageCode | null) => {
                        onSetEditorLangPrefs({primaryLang: primary, secondaryLang: secondary});
                        saveFormLanguagePrefs(primary, secondary);
                        emitLanguageChange(primary, secondary);
                        if (!isLocked) {
                          onFieldChange('__lang', {primary, secondary});
                        }
                      }}
                    />
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 mb-1.5">Print Copy Stamp</div>
                    <select
                      value={editorCopyLabel}
                      onChange={(e) => onSetEditorCopyLabel(e.target.value)}
                      aria-label="Printable copy label"
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy focus:border-navy focus:outline-none cursor-pointer"
                    >
                      {COPY_LABEL_OPTIONS.map((opt) => (
                        <option key={opt.value || 'none'} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setPrintPreviewSheetOpen((v) => !v);
                      setPageSetupOpen(false);
                    }}
                    className="lg:hidden w-full inline-flex items-center justify-center gap-1.5 h-8 rounded-md border border-navy bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {printPreviewSheetOpen ? 'Close Print Preview Sheet' : 'Open Print Preview Sheet'}
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Grouped Clinical Tools Dropdown (Codes, Smart Phrases, DICOM, ZPL, QR, Lifecycle) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setToolsMenuOpen((v) => !v);
                setPageSetupOpen(false);
                onSetExportMenuOpen(false);
              }}
              aria-expanded={toolsMenuOpen}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5 text-navy" />
              Clinical Tools
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>
            {toolsMenuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setToolsMenuOpen(false)} />
                <div className="absolute right-0 mt-1.5 z-30 w-64 rounded-md border border-slate-200 bg-white py-1.5">
                  {!isLocked && editorMode === 'fill' && (
                    <div className="pb-1 mb-1 border-b border-slate-100">
                      <div className="px-3 py-1 text-[11px] font-semibold text-slate-400">
                        Clinical Authoring
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          setTerminologyOpen(true);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-navy hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Code2 className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                        <span>ICD-10 / LOINC / RxNorm Codes</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          onOpenMacroModal();
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-navy hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <BookText className="w-3.5 h-3.5 text-navy shrink-0" />
                        <span>Smart Phrases &amp; Macros</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          onOpenSuggestModal();
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-navy hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Wand2 className="w-3.5 h-3.5 text-navy shrink-0" />
                        <span>Auto-Suggest Field Values</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          setAiAssistMode('coach');
                          setAiAssistOpen(true);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-teal-800 hover:bg-teal-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                        <span>AI Pre-Sign Quality Coach</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          setAiAssistMode('plain');
                          setAiAssistOpen(true);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-teal-800 hover:bg-teal-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Languages className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                        <span>Plain-Language Explainer</span>
                      </button>
                      {activeDocument && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            setToolsMenuOpen(false);
                            onOpenVersionModal();
                          }}
                          className="w-full px-3 py-1.5 text-left text-xs text-navy hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-navy shrink-0" />
                          <span>Save Named Version</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="pb-1 mb-1 border-b border-slate-100">
                    <div className="px-3 py-1 text-[11px] font-semibold text-slate-400">
                      Imaging, Labels &amp; Verification
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setDicomOpen(true);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-navy hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-navy shrink-0" />
                      <span>PACS / DICOM Studies</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setZplOpen(true);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-navy hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Tag className="w-3.5 h-3.5 text-navy shrink-0" />
                      <span>Zebra ZPL Thermal Labels</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        onOpenQrVerifyModal();
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-navy hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                      <span className="truncate">
                        {activeDocument?.verificationCode
                          ? `QR & Verify · ${activeDocument.verificationCode}`
                          : 'Generate QR & Verify'}
                      </span>
                    </button>
                  </div>

                  <div>
                    <div className="px-3 py-1 text-[11px] font-semibold text-slate-400">
                      Record Lifecycle
                    </div>
                    {activeDocument && (
                      <button
                        type="button"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          void onCloneDocument(activeDocument, activeTemplate);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-navy hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-navy shrink-0" />
                        <span>Clone into Fresh Draft</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        onOpenFormImprovement();
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-navy hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Lightbulb className="w-3.5 h-3.5 text-navy shrink-0" />
                      <span>Suggest Template Field</span>
                    </button>
                    {activeDocument && activeDocument.status === 'FINALIZED' && canIssueAddendum(currentUserProfile?.role) && (
                      <button
                        type="button"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          onOpenLifecycleModal('addendum', activeDocument);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-navy hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <FilePlus2 className="w-3.5 h-3.5 text-navy shrink-0" />
                        <span>Issue Clinical Addendum</span>
                      </button>
                    )}
                    {activeDocument && activeDocument.status !== 'VOID' && canVoidDocument(currentUserProfile?.role) && (
                      <button
                        type="button"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          onOpenLifecycleModal('void', activeDocument);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-red-700 hover:bg-red-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                        <span>Void Clinical Record</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Export / Share Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                onSetExportMenuOpen(!exportMenuOpen);
                setToolsMenuOpen(false);
                setPageSetupOpen(false);
              }}
              aria-expanded={exportMenuOpen}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-navy" />
              Export
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>
            {exportMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => onSetExportMenuOpen(false)}
                />
                <div className="absolute right-0 mt-1.5 z-30 w-64 rounded-md border border-slate-200 bg-white py-1">
                  <button
                    type="button"
                    disabled={downloadingKey === 'editor-pdf'}
                    onClick={() => {
                      onSetExportMenuOpen(false);
                      void onDownloadEditorPdf();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="font-semibold text-navy">
                      {downloadingKey === 'editor-pdf'
                        ? 'Generating PDF…'
                        : `Download ${editorMode === 'blank' ? 'Blank ' : ''}${PAPER_SIZE_SPECS[editorPaperSize].shortLabel} PDF`}
                    </div>
                    <div className="text-[11px] text-slate-500">Preserves {editorPaperSize} layout, QR &amp; seal</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSetExportMenuOpen(false);
                      void onDownloadEditorHtml();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer border-b border-slate-100"
                  >
                    <div className="font-semibold text-navy">Standalone HTML (.html)</div>
                    <div className="text-[11px] text-slate-500">Exact offline web snapshot</div>
                  </button>
                  {activeDocument && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onSetExportMenuOpen(false);
                          onOpenDeliveryModal();
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer border-b border-slate-100"
                      >
                        <div className="font-semibold text-teal-clinical">Deliver / Share (Email, WhatsApp, Link)</div>
                        <div className="text-[11px] text-slate-500">Send authenticated clinical record</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSetExportMenuOpen(false);
                          void onExportDocument(activeDocument.id, activeDocument.uid, 'json');
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="font-semibold text-navy">Canonical JSON (.json)</div>
                        <div className="text-[11px] text-slate-500">opes.clinical.document/v1</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSetExportMenuOpen(false);
                          void onExportDocument(activeDocument.id, activeDocument.uid, 'fhir');
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="font-semibold text-navy">HL7 FHIR R4 Bundle</div>
                        <div className="text-[11px] text-slate-500">Standard EMR ingestion (.fhir.json)</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSetExportMenuOpen(false);
                          void onExportDocument(activeDocument.id, activeDocument.uid, 'hl7');
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="font-semibold text-navy">HL7 v2.5.1 Message (.hl7)</div>
                        <div className="text-[11px] text-slate-500">ADT / ORU pipe-delimited feed</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSetExportMenuOpen(false);
                          void onExportDocument(activeDocument.id, activeDocument.uid, 'erp_csv');
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="font-semibold text-navy">ERP Accounting CSV (.erp.csv)</div>
                        <div className="text-[11px] text-slate-500">PO &amp; Invoice lines, tax &amp; totals</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSetExportMenuOpen(false);
                          void onExportDocument(activeDocument.id, activeDocument.uid, 'csv');
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="font-semibold text-navy">CSV Spreadsheet (.csv)</div>
                        <div className="text-[11px] text-slate-500">Flat key/value table</div>
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          {!isLocked && editorMode === 'fill' && (
            <button
              type="button"
              onClick={handleQuickStamp}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              title="Auto-fill today’s date, current time, and clinician name (Alt+D)"
            >
              <Clock className="w-3.5 h-3.5 text-navy" />
              Auto-Stamp
            </button>
          )}

          <button
            type="button"
            onClick={() => void onPrint()}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            title={`Print ${editorMode === 'blank' ? 'Blank ' : ''}${PAPER_SIZE_SPECS[editorPaperSize].shortLabel}`}
          >
            <Printer className="w-3.5 h-3.5 text-navy" />
            Print
          </button>

          {activeDocument && !isLocked && activeDocument.status === 'DRAFT' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSubmitForReview(activeDocument)}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-navy" />
              Submit Review
            </button>
          )}

          {!isLocked && editorMode === 'fill' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSave(!activeDocument)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-navy bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-navy" />
              {activeDocument ? 'Save' : 'Save Draft'}
            </button>
          )}

          {!isLocked && editorMode === 'fill' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveAndPrint()}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 whitespace-nowrap cursor-pointer"
              title="Save this document and print immediately"
            >
              <Printer className="w-3.5 h-3.5 text-white" />
              Save &amp; Print
            </button>
          )}

          {!isLocked && editorMode === 'fill' && canFinalizeDocument(currentUserProfile?.role) && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void onFinalize(false)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-teal-clinical text-xs font-semibold text-white hover:bg-[#0A705C] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-white" />
              Finalize
            </button>
          )}

          {activeDocument && (
            <button
              type="button"
              onClick={onToggleCollabMobile}
              className="xl:hidden h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              {showCollabMobile ? 'Hide Notes' : 'History'}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col xl:flex-row gap-5 xl:gap-6 items-start">
        <div ref={editorSheetRef} className="flex-1 w-full min-w-0 space-y-3">
          {activeDocument?.legalHold && (
            <div className="no-print rounded-md border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
              <strong>LEGAL HOLD ACTIVE:</strong> {activeDocument.legalHoldReason || 'Litigation / compliance preservation'}{' '}
              {activeDocument.legalHoldByName ? `(${activeDocument.legalHoldByName})` : ''} — deletion and archival are blocked.
            </div>
          )}

          {activeDocument?.checkedOutByEmail && (
            <div className="no-print rounded-md border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-950">
              <strong>FORMALLY CHECKED OUT:</strong> Held by{' '}
              <strong>{activeDocument.checkedOutByName || activeDocument.checkedOutByEmail}</strong>
              {activeDocument.checkedOutNote ? ` — ${activeDocument.checkedOutNote}` : ''}.
            </div>
          )}

          {activeDocument?.status === 'VOID' && (
            <div className="no-print rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
              <strong>VOID — Record Invalidated:</strong> {activeDocument.voidReason || 'Invalidated'}{' '}
              <span className="font-mono text-xs text-red-800">
                (Voided by {activeDocument.voidedByName || 'Authorized Clinician'}
                {activeDocument.voidedAt ? ` · ${new Date(activeDocument.voidedAt).toLocaleString()}` : ''})
              </span>
            </div>
          )}

          {resumedDraftBanner && (
            <div className="no-print rounded-md border border-teal-200 bg-teal-50/70 px-4 py-2.5 text-xs text-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                {resumedDraftBanner.kind === 'cloned' ? (
                  <>
                    <strong className="text-navy">Cloned from {resumedDraftBanner.sourceUid}:</strong>{' '}
                    Previous signatures were cleared for safety. Review details, sign fresh, and save or download to generate a brand-new UID &amp; QR verification code.
                  </>
                ) : resumedDraftBanner.kind === 'local-document' ? (
                  <>
                    <strong className="text-navy">Resumed Unsaved Local Edits</strong>
                    {resumedDraftBanner.savedAt
                      ? ` from ${new Date(resumedDraftBanner.savedAt).toLocaleString()}`
                      : ''}{' '}
                    — click Save to sync to the clinical registry.
                  </>
                ) : (
                  <>
                    <strong className="text-navy">Resumed Half-Finished Draft</strong>
                    {resumedDraftBanner.savedAt
                      ? ` saved locally on ${new Date(resumedDraftBanner.savedAt).toLocaleString()}`
                      : ''}{' '}
                    — pick up right where you left off.
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {resumedDraftBanner.kind === 'cloned' && (
                  <button
                    type="button"
                    onClick={onClearClonedPatientFields}
                    className="px-2.5 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                  >
                    Clear Patient Details
                  </button>
                )}
                {resumedDraftBanner.kind === 'local-template' && (
                  <button
                    type="button"
                    onClick={onDiscardLocalTemplateDraft}
                    className="px-2.5 py-1 rounded-sm border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    Discard &amp; Start Blank
                  </button>
                )}
                {resumedDraftBanner.kind === 'local-document' &&
                  resumedDraftBanner.serverFormData &&
                  activeDocument && (
                    <button
                      type="button"
                      onClick={() => onRevertLocalDocumentDraft(resumedDraftBanner.serverFormData!)}
                      className="px-2.5 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                    >
                      Revert to Saved
                    </button>
                  )}
                <button
                  type="button"
                  onClick={onDismissDraftBanner}
                  aria-label="Dismiss draft banner"
                  className="p-1 rounded text-slate-500 hover:text-navy cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {activeDocument?.parentUid && (
            <div className="no-print rounded-md border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-semibold text-navy">Linked Addendum</span> to{' '}
                <span className="font-mono font-semibold text-navy">{activeDocument.parentUid}</span>
                {activeDocument.amendmentReason ? ` — ${activeDocument.amendmentReason}` : ''}
              </div>
              {activeDocument.parentDocumentId && (
                <button
                  type="button"
                  onClick={() => onOpenDocument(activeDocument.parentDocumentId!)}
                  className="px-2.5 py-1 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                >
                  View Original
                </button>
              )}
            </div>
          )}

          {!isLocked && editorMode === 'fill' && (
            <div className="no-print flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-md px-3.5 py-2 text-xs">
              <span className="font-semibold text-navy mr-1">Auto-Fill:</span>
              {((NON_PATIENT_DEPARTMENTS as readonly string[]).includes(activeTemplate.departmentCode) ||
                activeTemplate.departmentCode === 'PHARM') && (
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const found = vendorsList.find((v) => String(v.id) === e.target.value);
                    if (found) onApplyVendorAutofill(found);
                    e.target.value = '';
                  }}
                  className="rounded-sm border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 focus:border-navy focus:outline-none max-w-[240px]"
                >
                  <option value="">Choose approved vendor…</option>
                  {vendorsList.map((v) => (
                    <option key={v.id} value={String(v.id)}>
                      {v.name} ({v.code})
                    </option>
                  ))}
                </select>
              )}
              {!(NON_PATIENT_DEPARTMENTS as readonly string[]).includes(activeTemplate.departmentCode) && (
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const found = patientsList.find((p) => String(p.id) === e.target.value);
                    if (found) onApplyPatientAutofill(found);
                    e.target.value = '';
                  }}
                  className="rounded-sm border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 focus:border-navy focus:outline-none max-w-[240px]"
                >
                  <option value="">Choose saved patient…</option>
                  {patientsList.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.fullName} ({p.mrn})
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={onApplyStaffAutofill}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                <UserCheck className="w-3 h-3 text-white" />
                Fill My Credentials
              </button>

              <div className="ml-auto inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-sm">
                <button
                  type="button"
                  onClick={() => onSetEditorPresentation('edit')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                    editorPresentation === 'edit'
                      ? 'bg-navy text-white'
                      : 'text-navy hover:bg-slate-200/70'
                  }`}
                >
                  Edit Fields
                </button>
                <button
                  type="button"
                  onClick={() => onSetEditorPresentation('document')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                    editorPresentation === 'document'
                      ? 'bg-navy text-white'
                      : 'text-navy hover:bg-slate-200/70'
                  }`}
                >
                  Completed Preview
                </button>
              </div>
            </div>
          )}

          {editorMode === 'fill' && !isLocked && (
            <>
              <BedsideVoiceBar
                primaryLang={editorLangPrefs.primaryLang}
                bedsideMode={bedsideMode}
                onToggleBedsideMode={onToggleBedsideMode}
                onTranscriptCommit={(spoken) => {
                  const allFields = activeTemplate.schemaJson.sections.flatMap((s) => s.fields);
                  const targetField =
                    (lastFocusedFieldKey && allFields.some((f) => f.key === lastFocusedFieldKey)
                      ? lastFocusedFieldKey
                      : allFields.find(
                          (f) =>
                            /note|summary|assessment|impression|comment|triage|plan|history|chief/i.test(f.key) ||
                            f.type === 'textarea',
                        )?.key) ?? null;
                  if (!targetField) {
                    onToast('Click any text field first, then dictate.');
                    return;
                  }
                  const currentVal = String(formData[targetField] ?? '').trim();
                  onFieldChange(targetField, currentVal ? `${currentVal} ${spoken}` : spoken);
                }}
              />
              <ClinicalSafetyHud
                formData={formData}
                linkedPatientAllergies={linkedPatient?.allergies ?? ''}
                patientDob={patientDob}
                documentId={activeDocument?.id}
                documentUid={activeDocument?.uid}
                patientMrn={patientMrn}
                patientName={patientName}
                onInsertSummary={(summaryText) => {
                  const allFields = activeTemplate.schemaJson.sections.flatMap((s) => s.fields);
                  const targetField =
                    (lastFocusedFieldKey && allFields.some((f) => f.key === lastFocusedFieldKey)
                      ? lastFocusedFieldKey
                      : allFields.find(
                          (f) =>
                            /note|summary|assessment|impression|comment|triage|plan/i.test(f.key) ||
                            f.type === 'textarea',
                        )?.key) ?? null;
                  if (!targetField) {
                    onToast('Clinical summary copied—select a notes field to insert.');
                    return;
                  }
                  const currentVal = String(formData[targetField] ?? '').trim();
                  onFieldChange(targetField, currentVal ? `${currentVal}\n${summaryText}` : summaryText);
                  onToast('Inserted live clinical safety summary into chart.');
                }}
              />
            </>
          )}

          <div className={`overflow-x-auto print:overflow-visible ${bedsideMode ? 'text-[15px] [&_input]:min-h-[46px] [&_select]:min-h-[46px] [&_textarea]:min-h-[110px]' : ''}`}>
            <ClinicalFormRenderer
              template={activeTemplate}
              document={activeDocument}
              formData={formData}
              mode={editorMode}
              presentation={editorPresentation}
              branding={resolvedBranding}
              paperSize={editorPaperSize}
              primaryLang={editorLangPrefs.primaryLang}
              secondaryLang={editorLangPrefs.secondaryLang}
              readOnly={isLocked}
              collaborators={collabMembers}
              localClientId={collabClientId}
              onFieldChange={onFieldChange}
              onFieldFocus={onFieldFocus}
              profileSignatureUrl={currentUserProfile?.signatureDataUrl}
              copyLabel={editorCopyLabel}
              patients={patientsList}
              documents={documents}
              onOpenQrModal={onOpenQrVerifyModal}
            />
          </div>
        </div>

        {activeDocument && (
          <div className={`${showCollabMobile ? 'block' : 'hidden'} xl:block w-full xl:w-auto`}>
            <CollabDrawer
              document={activeDocument}
              template={activeTemplate}
              versions={versions}
              comments={comments}
              isSignedIn={Boolean(activeSession)}
              currentUserRole={currentUserProfile?.role}
              currentUserEmail={activeSession?.email ?? undefined}
              collabMembers={collabMembers}
              collabConnected={collabConnected}
              collabReconnecting={collabReconnecting}
              onAddComment={onAddComment}
              onToggleResolve={onToggleResolve}
              onRestoreVersion={onRestoreVersion}
              onCosign={onCosign}
              onCompareVersions={onCompareVersions}
              onDocumentMetaChanged={onDocumentMetaChanged}
              onOpenDocument={onOpenDocument}
              onWorkflowChanged={onWorkflowChanged}
              onConvertedDocument={onConvertedDocument}
              onExportFormat={(format) => {
                void onExportDocument(activeDocument.id, activeDocument.uid, format);
              }}
              canCosign={canCosignDocument(
                currentUserProfile?.role,
                Boolean(
                  activeSession?.email &&
                    activeDocument.authorEmail.toLowerCase() === activeSession.email.toLowerCase(),
                ),
              )}
              cosignDisabledReason={
                activeSession?.email &&
                activeDocument.authorEmail.toLowerCase() === activeSession.email.toLowerCase()
                  ? 'Authors cannot self co-sign. Ask a second attending clinician to co-sign.'
                  : 'Only Attending Physicians, Surgeons, or Administrators can co-sign.'
              }
              onOpenVerify={onOpenVerify}
            />
          </div>
        )}
      </div>

      {terminologyOpen && (
        <ClinicalTerminologyPicker
          onSelect={handleInsertTerminology}
          onClose={() => setTerminologyOpen(false)}
        />
      )}

      {dicomOpen && (
        <DicomStudyModal
          documentId={activeDocument?.id}
          patientMrn={patientMrn}
          patientName={patientName}
          onClose={() => setDicomOpen(false)}
          onToast={onToast}
        />
      )}

      {zplOpen && (
        <ThermalLabelModal
          patientName={patientName}
          patientMrn={patientMrn}
          patientDob={patientDob}
          patientSex={patientSex}
          wardRoom={wardRoom}
          verificationCode={activeDocument?.verificationCode ?? ''}
          onClose={() => setZplOpen(false)}
          onToast={onToast}
        />
      )}

      {printPreviewSheetOpen && (
        <MobilePrintPreviewSheet
          template={activeTemplate}
          document={activeDocument}
          formData={formData}
          branding={resolvedBranding}
          mode={editorMode}
          paperSize={editorPaperSize}
          primaryLang={editorLangPrefs.primaryLang}
          secondaryLang={editorLangPrefs.secondaryLang}
          copyLabel={editorCopyLabel}
          patients={patientsList}
          documents={documents}
          profileSignatureUrl={currentUserProfile?.signatureDataUrl}
          downloadingKey={downloadingKey}
          onSetPaperSize={onSetEditorPaperSize}
          onSetMode={onSetEditorMode}
          onPrint={onPrint}
          onDownloadPdf={onDownloadEditorPdf}
          onOpenQrModal={onOpenQrVerifyModal}
          onClose={() => setPrintPreviewSheetOpen(false)}
        />
      )}

      {/* Fixed Mobile Bottom Action Bar — always 1 tap above MobileBottomNav */}
      <div className="no-print sm:hidden fixed bottom-[58px] inset-x-0 z-20 bg-white border-t border-slate-200 px-1.5 py-1.5 safe-pb">
        <div className="grid grid-cols-5 gap-1">
          {!isLocked && editorMode === 'fill' ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSave(!activeDocument)}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-md bg-navy text-white text-[10px] font-semibold disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 text-white animate-spin" />
              ) : (
                <Save className="w-4 h-4 text-white" />
              )}
              <span>{saving ? 'Saving' : 'Save'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onSetEditorMode('fill');
                onSetEditorPresentation(editorPresentation === 'document' ? 'edit' : 'document');
              }}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-md border border-slate-200 bg-white text-navy text-[10px] font-semibold cursor-pointer"
            >
              <Eye className="w-4 h-4 text-navy" />
              <span>Preview</span>
            </button>
          )}

          <button
            type="button"
            disabled={downloadingKey === 'editor-pdf'}
            onClick={() => void onDownloadEditorPdf()}
            className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-md border border-slate-200 bg-white text-navy text-[10px] font-semibold disabled:opacity-60 cursor-pointer"
          >
            {downloadingKey === 'editor-pdf' ? (
              <Loader2 className="w-4 h-4 text-navy animate-spin" />
            ) : (
              <Download className="w-4 h-4 text-navy" />
            )}
            <span>{downloadingKey === 'editor-pdf' ? 'PDF…' : 'PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => void onPrint()}
            className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-md border border-slate-200 bg-white text-navy text-[10px] font-semibold cursor-pointer"
          >
            <Printer className="w-4 h-4 text-navy" />
            <span>Print</span>
          </button>

          {canPublishFinalize ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void onFinalize(false)}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-md border border-navy bg-slate-50 text-navy text-[10px] font-semibold disabled:opacity-50 cursor-pointer"
            >
              <Lock className="w-4 h-4 text-navy" />
              <span>Publish</span>
            </button>
          ) : canSubmitDraft && activeDocument ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSubmitForReview(activeDocument)}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-md border border-navy bg-slate-50 text-navy text-[10px] font-semibold disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4 text-navy" />
              <span>Review</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenQrVerifyModal}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-md border border-slate-200 bg-white text-navy text-[10px] font-semibold cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-navy" />
              <span>QR</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (activeDocument) {
                onOpenDeliveryModal();
              } else {
                void onCopyFormLink(activeTemplate.code, {mode: editorMode});
              }
            }}
            className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-md border border-slate-200 bg-white text-navy text-[10px] font-semibold cursor-pointer"
          >
            {copiedLinkKey === `form:${activeTemplate.code.toUpperCase()}` ? (
              <Check className="w-4 h-4 text-navy" />
            ) : (
              <Share2 className="w-4 h-4 text-navy" />
            )}
            <span>{copiedLinkKey === `form:${activeTemplate.code.toUpperCase()}` ? 'Copied' : 'Share'}</span>
          </button>
        </div>
      </div>

      <EditorAiAssistModal
        open={aiAssistOpen}
        mode={aiAssistMode}
        onClose={() => setAiAssistOpen(false)}
        onSwitchMode={setAiAssistMode}
        activeTemplate={activeTemplate}
        activeDocument={activeDocument}
        formData={formData}
      />
    </div>
  );
}
