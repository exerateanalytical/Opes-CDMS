/**
 * @module components/workspace/FormEditorWorkspace
 *
 * Interactive Clinical Document Editor workspace extracted from App.tsx.
 * Hosts Digital Fill / Live Preview / Blank Print modes, Paper size & Bilingual picker,
 * Bedside voice dictation, Live CDS & Critical Read-Back Escalation,
 * Clinical Terminology Picker (ICD-10/LOINC/SNOMED/RxNorm), PACS/DICOM Study Linker,
 * Zebra ZPL-II Thermal Label Studio, ClinicalFormRenderer, and CollabDrawer.
 */
import {useState, type RefObject} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookText,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  Lightbulb,
  Link2,
  Lock,
  Printer,
  QrCode,
  Save,
  Send,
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
  onAddComment: (payload: {body: string; sectionTitle?: string; mentionedEmails?: string[]}) => Promise<void>;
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

  const patientMrn = String(formData['patient_mrn'] ?? activeDocument?.patientMrn ?? '');
  const patientName = String(formData['patient_name'] ?? activeDocument?.patientName ?? '');
  const linkedPatient = patientsList.find((p) => patientMrn && p.mrn === patientMrn);
  const patientDob = String(formData['patient_dob'] ?? activeDocument?.patientDob ?? linkedPatient?.dateOfBirth ?? '');
  const patientSex = String(formData['patient_sex'] ?? formData['sex'] ?? linkedPatient?.sex ?? '');
  const wardRoom = String(formData['ward_room'] ?? formData['ward'] ?? formData['bed_no'] ?? '');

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

  return (
    <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-5">
      {/* Workspace Action Toolbar */}
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-2.5 bg-white border border-slate-200 rounded-lg px-3.5 sm:px-4 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-navy" />
            Back
          </button>
          <span className="h-4 w-px bg-slate-200" aria-hidden="true" />
          <div className="flex items-center gap-2 min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate max-w-[240px] sm:max-w-[380px]">
              {activeDocument?.uid ? `${activeDocument.uid} · ` : ''}{activeTemplate.code}
              {!activeDocument && autoSaveStatus === 'saving'
                ? ' · Auto-saving…'
                : activeDocument && autoSaveStatus === 'saving'
                  ? ' · Auto-saving…'
                  : autoSaveStatus === 'saved' && autoSaveTime
                    ? ` · Saved ${autoSaveTime}`
                    : isDirty && !isLocked
                      ? ' · Unsaved changes'
                      : ''}
              {typeof activeTemplate.downloadCount === 'number' && (
                <span className="ml-2 font-mono font-normal text-slate-500 tabular-nums">
                  · {activeTemplate.downloadCount.toLocaleString()} DL
                </span>
              )}
            </div>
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
            onClick={() =>
              activeDocument
                ? void onCopyDocumentLink(activeDocument.uid)
                : void onCopyFormLink(activeTemplate.code, {mode: editorMode})
            }
            className="hidden md:inline-flex items-center gap-1.5 px-2 py-1 rounded-sm border border-slate-300 bg-slate-50 text-xs font-mono text-navy hover:bg-slate-100 whitespace-nowrap cursor-pointer"
            title="Copy direct shareable URL"
          >
            {copiedLinkKey ===
            (activeDocument
              ? `doc:${activeDocument.uid.toUpperCase()}`
              : `form:${activeTemplate.code.toUpperCase()}`) ? (
              <Check className="w-3 h-3 text-navy" />
            ) : (
              <Link2 className="w-3 h-3 text-navy" />
            )}
            <span>
              {activeDocument
                ? buildDocumentPath(activeDocument.uid)
                : buildFormPath(activeTemplate.code)}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeDocument && collabMembers.length > 0 && (
            <div
              className="hidden sm:inline-flex items-center gap-1.5 pr-2 mr-1 border-r border-slate-200 text-xs text-navy"
              title={collabMembers.map((m) => m.name).join(', ')}
            >
              <Users className="w-3.5 h-3.5 text-navy" />
              <span className="font-mono tabular-nums">{collabMembers.length}</span>
            </div>
          )}

          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-sm">
            <button
              type="button"
              onClick={() => {
                onSetEditorMode('fill');
                onSetEditorPresentation('edit');
              }}
              className={`px-2.5 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                editorMode === 'fill' && editorPresentation === 'edit'
                  ? 'bg-navy text-white'
                  : 'text-navy hover:bg-slate-200/70'
              }`}
            >
              Digital Fill
            </button>
            <button
              type="button"
              onClick={() => {
                onSetEditorMode('fill');
                onSetEditorPresentation(editorPresentation === 'document' ? 'edit' : 'document');
              }}
              className={`px-2.5 py-1 text-xs font-semibold rounded-sm whitespace-nowrap inline-flex items-center gap-1 cursor-pointer ${
                editorMode === 'fill' && editorPresentation === 'document'
                  ? 'bg-navy text-white'
                  : 'text-navy hover:bg-slate-200/70'
              }`}
              title="Preview your live filled document, signatures, seal, and QR code"
            >
              <Eye className={`w-3.5 h-3.5 ${editorMode === 'fill' && editorPresentation === 'document' ? 'text-white' : 'text-blue-600'}`} />
              Live Preview
            </button>
            <button
              type="button"
              onClick={() => onSetEditorMode('blank')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                editorMode === 'blank' ? 'bg-navy text-white' : 'text-navy hover:bg-slate-200/70'
              }`}
            >
              Blank Print
            </button>
          </div>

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

          {/* Paper Size Switcher */}
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-sm">
            {PAPER_SIZE_LIST.map((size) => (
              <button
                key={size}
                type="button"
                title={PAPER_SIZE_SPECS[size].label}
                onClick={() => onSetEditorPaperSize(size)}
                className={`px-2 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                  editorPaperSize === size
                    ? 'bg-navy text-white'
                    : 'text-navy hover:bg-slate-200/70'
                }`}
              >
                {PAPER_SIZE_SPECS[size].shortLabel}
              </button>
            ))}
          </div>

          <select
            value={editorCopyLabel}
            onChange={(e) => onSetEditorCopyLabel(e.target.value)}
            aria-label="Printable copy label"
            className="rounded-sm border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-navy focus:border-navy focus:outline-none cursor-pointer"
          >
            {COPY_LABEL_OPTIONS.map((opt) => (
              <option key={opt.value || 'none'} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {!isLocked && editorMode === 'fill' && (
            <>
              <button
                type="button"
                onClick={() => setTerminologyOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-teal-600/40 bg-white text-xs font-semibold text-navy hover:bg-teal-50 whitespace-nowrap cursor-pointer"
                title="Search and insert ICD-10, LOINC, SNOMED CT, or RxNorm clinical codes"
              >
                <Code2 className="w-3.5 h-3.5 text-teal-clinical" />
                ICD-10 / Codes
              </button>
              <button
                type="button"
                onClick={() => setDicomOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                title="Link DICOM/PACS radiology imaging studies"
              >
                <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                PACS / DICOM
              </button>
              <button
                type="button"
                onClick={() => setZplOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                title="Generate Zebra ZPL-II Wristband, Specimen, or Pharmacy labels"
              >
                <Tag className="w-3.5 h-3.5 text-teal-700" />
                ZPL Labels
              </button>
              <button
                type="button"
                onClick={onOpenSuggestModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5 text-navy" />
                Suggest Fields
              </button>
              <button
                type="button"
                onClick={onOpenMacroModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <BookText className="w-3.5 h-3.5 text-navy" />
                Smart Phrases
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void onSave(!activeDocument)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-white" />
                {activeDocument ? 'Save' : 'Save to Registry'}
              </button>
              {activeDocument && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={onOpenVersionModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-navy" />
                  Save Version
                </button>
              )}
            </>
          )}

          {isLocked && (
            <>
              <button
                type="button"
                onClick={() => setDicomOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                PACS / DICOM
              </button>
              <button
                type="button"
                onClick={() => setZplOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5 text-teal-700" />
                ZPL Labels
              </button>
            </>
          )}

          {activeDocument && !isLocked && activeDocument.status === 'DRAFT' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSubmitForReview(activeDocument)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-navy" />
              Submit Review
            </button>
          )}

          {!isLocked && editorMode === 'fill' && canFinalizeDocument(currentUserProfile?.role) && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void onFinalize(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-teal-clinical text-xs font-semibold text-white hover:bg-[#0A705C] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-white" />
              Sign &amp; Finalize
            </button>
          )}

          {activeDocument && (
            <button
              type="button"
              onClick={() => void onCloneDocument(activeDocument, activeTemplate)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              title="Clone this filled record into a fresh draft (signatures cleared)"
            >
              <Copy className="w-3.5 h-3.5 text-navy" />
              Clone
            </button>
          )}

          <button
            type="button"
            onClick={onOpenQrVerifyModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-teal-600/40 bg-white text-xs font-semibold text-teal-800 hover:bg-teal-50 whitespace-nowrap cursor-pointer"
            title={
              activeDocument?.verificationCode
                ? `Inspect QR & verify ${activeDocument.verificationCode} live in clinical registry`
                : 'Generate live QR verification code for this clinical document'
            }
          >
            <QrCode className="w-3.5 h-3.5 text-teal-clinical" />
            {activeDocument?.verificationCode
              ? `QR & Verify · ${activeDocument.verificationCode}`
              : 'Generate QR & Verify'}
          </button>

          <button
            type="button"
            onClick={onOpenFormImprovement}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            title="Suggest a new clinical field or improvement for this existing form"
          >
            <Lightbulb className="w-3.5 h-3.5 text-teal-clinical" />
            Suggest Field
          </button>

          {activeDocument && activeDocument.status === 'FINALIZED' && canIssueAddendum(currentUserProfile?.role) && (
            <button
              type="button"
              onClick={() => onOpenLifecycleModal('addendum', activeDocument)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-navy" />
              Addendum
            </button>
          )}

          {activeDocument && activeDocument.status !== 'VOID' && canVoidDocument(currentUserProfile?.role) && (
            <button
              type="button"
              onClick={() => onOpenLifecycleModal('void', activeDocument)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-red-700" />
              Void
            </button>
          )}

          {activeDocument && (
            <div className="relative">
              <button
                type="button"
                onClick={() => onSetExportMenuOpen(!exportMenuOpen)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-navy" />
                Export
              </button>
              {exportMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => onSetExportMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 z-30 w-60 rounded-md border border-slate-200 bg-white py-1">
                    <button
                      type="button"
                      onClick={() => void onDownloadEditorPdf()}
                      className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="font-semibold text-navy">Formatted PDF (.pdf)</div>
                      <div className="text-xs text-slate-500">Preserves {editorPaperSize} layout, QR &amp; seal</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDownloadEditorHtml()}
                      className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer border-b border-slate-100"
                    >
                      <div className="font-semibold text-navy">Standalone HTML (.html)</div>
                      <div className="text-xs text-slate-500">Exact offline web snapshot</div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onExportDocument(activeDocument.id, activeDocument.uid, 'json')
                      }
                      className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="font-semibold text-navy">Canonical JSON (.json)</div>
                      <div className="text-xs text-slate-500">opes.clinical.document/v1</div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onExportDocument(activeDocument.id, activeDocument.uid, 'fhir')
                      }
                      className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="font-semibold text-navy">HL7 FHIR R4 Bundle</div>
                      <div className="text-xs text-slate-500">Standard EMR ingestion (.fhir.json)</div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onExportDocument(activeDocument.id, activeDocument.uid, 'hl7')
                      }
                      className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="font-semibold text-navy">HL7 v2.5.1 Message (.hl7)</div>
                      <div className="text-xs text-slate-500">ADT / ORU pipe-delimited feed</div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onExportDocument(activeDocument.id, activeDocument.uid, 'erp_csv')
                      }
                      className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="font-semibold text-navy">ERP Accounting CSV (.erp.csv)</div>
                      <div className="text-xs text-slate-500">PO &amp; Invoice lines, tax &amp; totals</div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onExportDocument(activeDocument.id, activeDocument.uid, 'csv')
                      }
                      className="w-full px-3.5 py-2 text-left text-xs text-navy hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="font-semibold text-navy">CSV Spreadsheet (.csv)</div>
                      <div className="text-xs text-slate-500">Flat key/value table</div>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={downloadingKey === 'editor-pdf'}
            onClick={() => void onDownloadEditorPdf()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-white" />
            {downloadingKey === 'editor-pdf'
              ? 'Saving PDF…'
              : `Download ${editorMode === 'blank' ? 'Blank ' : ''}${PAPER_SIZE_SPECS[editorPaperSize].shortLabel} PDF`}
          </button>

          <button
            type="button"
            onClick={() => void onPrint()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-white" />
            {editorMode === 'blank'
              ? `Print Blank ${PAPER_SIZE_SPECS[editorPaperSize].shortLabel}`
              : `Print ${PAPER_SIZE_SPECS[editorPaperSize].shortLabel}`}
          </button>

          {activeDocument && (
            <button
              type="button"
              onClick={onOpenDeliveryModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-teal-600 bg-white text-xs font-semibold text-teal-800 hover:bg-teal-50 whitespace-nowrap cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-teal-600" />
              Deliver / Share
            </button>
          )}

          {activeDocument && (
            <button
              type="button"
              onClick={onToggleCollabMobile}
              className="xl:hidden px-2.5 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
            >
              {showCollabMobile ? 'Hide Panel' : 'History & Notes'}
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

          <div className={bedsideMode ? 'text-[15px] [&_input]:min-h-[46px] [&_select]:min-h-[46px] [&_textarea]:min-h-[110px]' : ''}>
            <ClinicalFormRenderer
              template={activeTemplate}
              document={activeDocument}
              formData={formData}
              mode={editorMode}
              presentation={editorPresentation}
              branding={(() => {
                const ov = departmentOverrides[(activeTemplate.departmentCode || '').toUpperCase()];
                if (!ov) return branding;
                return {
                  ...branding,
                  hospitalName: ov.customHeaderTitle || branding.hospitalName,
                  tagline: ov.customSubtitle || branding.tagline,
                  accentColor: ov.accentHex || branding.accentColor,
                };
              })()}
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
    </div>
  );
}
