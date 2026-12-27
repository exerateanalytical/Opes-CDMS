import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useEffect, useRef, useState} from 'react';
import {Check, Download, FileCode2, FilePenLine, Link2, Loader2, Printer, QrCode, UserCheck, X} from 'lucide-react';
import {downloadClinicalHtmlSnapshot} from '../lib/clinical-html.ts';
import {buildFormPath, buildFormUrl, copyTextToClipboard} from '../lib/form-urls.ts';
import {applyPrintPageSize} from '../lib/print-utils.ts';
import {
  buildAdmissionRowFromPatient,
  computeNextMonthlyOrderNumber,
  createEmptyAdmissionRow,
  formatTodayDdMmYyyy,
  isAdmissionRowEmpty,
  type AdmissionRegisterRow,
} from '../shared/admission-register.ts';
import {
  buildConsultationRowFromPatient,
  buildSampleConsultationRows,
  computeNextConsultationOrderNumber,
  isConsultationRowEmpty,
  type ConsultationRegisterRow,
} from '../shared/consultation-register.ts';
import type {
  DocumentInstance,
  DocumentTemplate,
  HospitalBranding,
  PaperSize,
  PatientRecord,
} from '../shared/types.ts';
import {
  DOCUMENT_TYPE_LABELS,
  PAPER_SIZE_LIST,
  PAPER_SIZE_SPECS,
  formatPaperDimensionsLabel,
  isLongBookPaper,
  normalizePaperSize,
} from '../shared/types.ts';
import {
  getSavedFormLanguagePrefs,
  saveFormLanguagePrefs,
  translateDocType,
  translateFormTitle,
  translateUiText,
  type FormLanguageCode,
} from '../shared/form-languages.ts';
import {LANG_CHANGE_EVENT, emitLanguageChange} from '../shared/seo-i18n.ts';
import {ClinicalFormRenderer} from './ClinicalFormRenderer.tsx';
import {DocumentQrVerifyModal} from './DocumentQrVerifyModal.tsx';
import {DocumentTypeIcon} from './DocumentTypeIcon.tsx';
import {LanguagePairPicker} from './LanguagePairPicker.tsx';

interface FormPreviewModalProps {
  template: DocumentTemplate;
  branding: HospitalBranding;
  initialMode?: 'fill' | 'blank';
  initialPaperSize?: PaperSize;
  patients?: PatientRecord[];
  documents?: DocumentInstance[];
  onClose: () => void;
  onOpenInEditor: (
    tpl: DocumentTemplate,
    mode: 'fill' | 'blank',
    paperSize: PaperSize,
    prefillData?: Record<string, unknown>,
  ) => void;
  onSwitchFormCode?: (code: string) => void;
  onDownloaded?: (message: string) => void;
  onDownloadRecorded?: (code: string) => void;
  onSaveToRegistry?: (
    tpl: DocumentTemplate,
    formData: Record<string, unknown>,
  ) => Promise<DocumentInstance | null>;
  onOpenVerifyPortal?: (code: string) => void;
}

export function FormPreviewModal({
  template,
  branding,
  initialMode = 'fill',
  initialPaperSize,
  patients = [],
  documents = [],
  onClose,
  onOpenInEditor,
  onSwitchFormCode,
  onDownloaded,
  onDownloadRecorded,
  onSaveToRegistry,
  onOpenVerifyPortal,
}: FormPreviewModalProps) {
  const {t} = useLanguage();
  const [mode, setMode] = useState<'fill' | 'blank'>(initialMode);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [savedPreviewDoc, setSavedPreviewDoc] = useState<DocumentInstance | null>(null);
  const [langPrefs, setLangPrefs] = useState(() => getSavedFormLanguagePrefs());
  useEffect(() => {
    const onLangEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        primaryLang: FormLanguageCode;
        secondaryLang: FormLanguageCode | null;
      }>).detail;
      if (detail?.primaryLang) {
        setLangPrefs({primaryLang: detail.primaryLang, secondaryLang: detail.secondaryLang ?? null});
      }
    };
    window.addEventListener(LANG_CHANGE_EVENT, onLangEvent);
    return () => window.removeEventListener(LANG_CHANGE_EVENT, onLangEvent);
  }, []);
  const [paperSize, setPaperSize] = useState<PaperSize>(() => {
    if (initialPaperSize) return initialPaperSize;
    if (isLongBookPaper(template.pageSize)) return normalizePaperSize(template.pageSize);
    return branding.defaultPaperSize ?? 'A4';
  });
  const [previewFormData, setPreviewFormData] = useState<Record<string, unknown>>(() => {
    if (template.code === 'NURS-REG-HOSP-01') {
      return {
        regional_delegation: branding.regionalDelegation || 'Centre',
        health_district: branding.healthDistrict || 'Biyem-Assi',
        health_area: branding.healthArea || 'Melen',
        health_unit_name: branding.hospitalName || 'OPES CDMS Medical Center',
        facility_category: branding.facilityCategory || 'CMA / MAC',
        facility_status: branding.facilityStatus || 'Public / Public',
        opening_date: new Date().toISOString().slice(0, 10),
        closing_date: '',
        ward_service: 'Inpatient Medical Ward',
        register_volume: `Vol. ${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`,
        admission_register_rows: [
          {
            col1Date: '15/01/2026',
            col2OrderMonth: '1',
            col3Case: '1',
            col4Name: 'THADEE Christian',
            col5Sex: 'M',
            col6Age: '15 yrs',
            col7Marital: 'CE/S',
            col8Pregnant: '2',
            col9PatientCode: '130325TC-M',
            col10Occupation: 'Student / Élève',
            col11Residence: 'Melen',
            col12Contact: '677 75 92 19',
            col13History: 'Hypertension known for 2 yrs',
            col14EntryDate: '15/01/2026',
            col15EntryDiagnosis: 'Severe Malaria (ICD-10: B50.0)',
            col16Investigations: 'TDR, TCK, NFS',
            col17ReceivedTreatment: 'Injectable Artesunate',
            col18DischargeDate: '20/01/2026',
            col19HospDays: '6',
            col20DischargeDiagnosis: 'Severe Malaria — Resolved (B50.0)',
            col21RelayTreatment: 'ASAQ, Paracetamol',
            col22Future: 'Guéri / Cured',
            col23ReceiptIndigence: 'Receipt No. 4021',
            col24Observations: 'Follow-up in 7 days',
          },
          {
            col1Date: '16/01/2026',
            col2OrderMonth: '2',
            col3Case: '1',
            col4Name: 'NGONO Marie Claire',
            col5Sex: 'F',
            col6Age: '28 yrs',
            col7Marital: 'MM',
            col8Pregnant: '1',
            col9PatientCode: '980412NM-A',
            col10Occupation: 'Trader / Commerçante',
            col11Residence: 'Mendong',
            col12Contact: '699 42 18 05',
            col13History: 'G2P1 · No known drug allergies',
            col14EntryDate: '16/01/2026',
            col15EntryDiagnosis: 'Severe Pre-eclampsia (O14.1)',
            col16Investigations: 'Urinalysis, CBC, LFT, Cr',
            col17ReceivedTreatment: 'MgSO4 IV, Nifedipine PO',
            col18DischargeDate: '18/01/2026',
            col19HospDays: '3',
            col20DischargeDiagnosis: 'Stabilized Pre-eclampsia (O14.1)',
            col21RelayTreatment: 'Methyldopa 250mg TID',
            col22Future: 'Référé / Referred',
            col23ReceiptIndigence: 'Receipt No. 4038',
            col24Observations: 'Referred to Central Maternity OB/GYN',
          },
          createEmptyAdmissionRow(3, formatTodayDdMmYyyy()),
        ],
      };
    }
    if (template.code === 'NOTES-REG-CONS-01') {
      return {
        regional_delegation: branding.regionalDelegation || '',
        health_district: branding.healthDistrict || '',
        health_area: branding.healthArea || '',
        health_unit_name: branding.hospitalName || '',
        clinic_service: 'General Outpatient & Internal Medicine',
        consultation_room: 'Consultation Desk 02',
        attending_doctor: 'Dr. K. Ndongo',
        book_volume: `Vol. ${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')} (Long 3×A4 Book)`,
        consultation_register_rows: buildSampleConsultationRows(),
      };
    }
    return {};
  });
  const [downloading, setDownloading] = useState<'pdf' | 'html' | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const sheetContainerRef = useRef<HTMLDivElement | null>(null);

  const formPath = buildFormPath(template.code);
  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(buildFormUrl(template.code));
    if (ok) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
      onDownloaded?.(`Copied form link: ${formPath}`);
    }
  };

  const fieldCount = template.schemaJson.sections.reduce((acc, s) => acc + s.fields.length, 0);
  const hasRegisterTable = template.schemaJson.sections.some((sec) =>
    sec.fields.some(
      (f) => f.type === 'admission_register_table' || f.type === 'consultation_register_table',
    ),
  );
  const effectiveOrientation: 'PORTRAIT' | 'LANDSCAPE' = isLongBookPaper(paperSize)
    ? 'LANDSCAPE'
    : template.orientation;

  const handlePreviewPatientAutofill = (patient: PatientRecord) => {
    setMode('fill');
    setPreviewFormData((prev) => {
      const next: Record<string, unknown> = {
        ...prev,
        patient_name: patient.fullName,
        patient_mrn: patient.mrn,
        patient_dob: patient.dateOfBirth || prev['patient_dob'] || '',
        ...(patient.sex ? {patient_sex: patient.sex, sex: patient.sex} : {}),
        ...(patient.phone ? {patient_phone: patient.phone, phone: patient.phone} : {}),
        ...(patient.address ? {patient_address: patient.address} : {}),
        ...(patient.bloodGroup ? {blood_group: patient.bloodGroup} : {}),
        ...(patient.allergies ? {allergies: patient.allergies} : {}),
      };
      const allFields = template.schemaJson.sections.flatMap((s) => s.fields);
      const admField = allFields.find((f) => f.type === 'admission_register_table');
      if (admField) {
        const cur = Array.isArray(prev[admField.key])
          ? ([...(prev[admField.key] as AdmissionRegisterRow[])])
          : [];
        const emptyIdx = cur.findIndex((r) => isAdmissionRowEmpty(r));
        const orderNumber = computeNextMonthlyOrderNumber(documents, cur, formatTodayDdMmYyyy());
        const {row} = buildAdmissionRowFromPatient(patient, {orderNumber, existingDocuments: documents});
        if (emptyIdx >= 0) cur[emptyIdx] = row;
        else cur.push(row);
        next[admField.key] = cur;
      }
      const consField = allFields.find((f) => f.type === 'consultation_register_table');
      if (consField) {
        const cur = Array.isArray(prev[consField.key])
          ? ([...(prev[consField.key] as ConsultationRegisterRow[])])
          : [];
        const emptyIdx = cur.findIndex((r) => isConsultationRowEmpty(r));
        const orderNumber = computeNextConsultationOrderNumber(documents, cur, formatTodayDdMmYyyy());
        const {row} = buildConsultationRowFromPatient(patient, {orderNumber, existingDocuments: documents});
        if (emptyIdx >= 0) cur[emptyIdx] = row;
        else cur.push(row);
        next[consField.key] = cur;
      }
      return next;
    });
    onDownloaded?.(`Auto-filled saved profile for ${patient.fullName} (${patient.mrn}).`);
  };

  useEffect(() => {
    applyPrintPageSize(paperSize, template.orientation);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, paperSize, template.orientation]);

  const handlePrint = () => {
    applyPrintPageSize(paperSize, template.orientation);
    document.body.classList.add('printing-preview');
    const cleanup = () => {
      document.body.classList.remove('printing-preview');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 1200);
    }, 60);
  };

  const handleDownloadPdf = async () => {
    setDownloading('pdf');
    setDownloadError(null);
    try {
      const sheetEl = sheetContainerRef.current?.querySelector('.print-sheet') as HTMLElement | null;
      const {downloadClinicalPdf} = await import('../lib/clinical-pdf.ts');
      const fileName = await downloadClinicalPdf({
        template,
        formData: mode === 'fill' ? previewFormData : {},
        mode,
        branding,
        paperSize,
        primaryLang: langPrefs.primaryLang,
        secondaryLang: langPrefs.secondaryLang,
        sheetElement: sheetEl,
      });
      onDownloadRecorded?.(template.code);
      onDownloaded?.(`Downloaded ${fileName}`);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadHtml = async () => {
    setDownloading('html');
    setDownloadError(null);
    try {
      const sheetEl = sheetContainerRef.current?.querySelector('.print-sheet') as HTMLElement | null;
      const fileName = await downloadClinicalHtmlSnapshot(sheetEl, {
        fileNameBase: `${template.code}-${mode}-${paperSize}`,
        title: `${template.title} (${template.code})`,
        paperSize,
        orientation: template.orientation,
      });
      onDownloadRecorded?.(template.code);
      onDownloaded?.(`Downloaded ${fileName}`);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'HTML download failed.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div
      className="preview-modal-portal print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`${translateUiText('Preview', langPrefs.primaryLang)} ${translateFormTitle(template.title, langPrefs.primaryLang)}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`print-modal-card glass-modal-surface w-full ${
          effectiveOrientation === 'LANDSCAPE' || hasRegisterTable ? 'max-w-[98vw]' : 'max-w-[1120px]'
        } max-h-[94vh] bg-white border border-slate-200 rounded-lg shadow-2xl flex flex-col overflow-hidden`}
      >
        {/* Modal Control Header */}
        <div className="no-print px-3 sm:px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 glass-chrome shrink-0">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <DocumentTypeIcon type={template.documentType} className="w-5 h-5 text-navy shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-bold text-navy leading-snug break-words">
                {translateFormTitle(template.title, langPrefs.primaryLang)}
              </h2>
              <p className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
                {formPath} · {translateDocType(template.documentType, langPrefs.primaryLang, DOCUMENT_TYPE_LABELS[template.documentType])} ·{' '}
                {formatPaperDimensionsLabel(paperSize, effectiveOrientation)} · {fieldCount} {translateUiText('Fields', langPrefs.primaryLang).toLowerCase()} · v{template.currentVersion} · {(template.downloadCount ?? 0).toLocaleString()} {translateUiText('Downloads', langPrefs.primaryLang).toLowerCase()}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onSwitchFormCode &&
              (template.code === 'NURS-REG-HOSP-01' || template.code === 'NOTES-REG-CONS-01') && (
                <button
                  type="button"
                  onClick={() =>
                    onSwitchFormCode(
                      template.code === 'NURS-REG-HOSP-01'
                        ? 'NOTES-REG-CONS-01'
                        : 'NURS-REG-HOSP-01',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-teal-clinical bg-teal-50 text-xs font-semibold text-navy hover:bg-teal-100 whitespace-nowrap cursor-pointer"
                >
                  {template.code === 'NURS-REG-HOSP-01'
                    ? "Switch to Doctor's Consultation Book (3×A4)"
                    : 'Switch to Admission Register (24-Col)'}
                </button>
              )}

            {/* Digital Fill / Blank Toggle */}
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-sm">
              <button
                type="button"
                onClick={() => setMode('fill')}
                className={`px-2.5 py-1 text-xs font-medium rounded-sm whitespace-nowrap cursor-pointer ${
                  mode === 'fill' ? 'bg-navy text-white' : 'text-navy hover:bg-slate-200/70'
                }`}
              >
                Fillable Form
              </button>
              <button
                type="button"
                onClick={() => setMode('blank')}
                className={`px-2.5 py-1 text-xs font-medium rounded-sm whitespace-nowrap cursor-pointer ${
                  mode === 'blank' ? 'bg-navy text-white' : 'text-navy hover:bg-slate-200/70'
                }`}
              >
                Blank Print
              </button>
            </div>

            <LanguagePairPicker
              compact
              primaryLang={langPrefs.primaryLang}
              secondaryLang={langPrefs.secondaryLang}
              onChange={(primary: FormLanguageCode, secondary: FormLanguageCode | null) => {
                setLangPrefs({primaryLang: primary, secondaryLang: secondary});
                saveFormLanguagePrefs(primary, secondary);
                emitLanguageChange(primary, secondary);
                setPreviewFormData((prev) => ({
                  ...prev,
                  __lang: {primary, secondary},
                }));
              }}
            />

            {/* Paper Size Toggle: A4, A5, 3×A4 Long Book, 4×A4 Long Book */}
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-sm">
              {PAPER_SIZE_LIST.map((size) => (
                <button
                  key={size}
                  type="button"
                  title={PAPER_SIZE_SPECS[size].label}
                  onClick={() => setPaperSize(size)}
                  className={`px-2 py-1 text-xs font-semibold rounded-sm whitespace-nowrap cursor-pointer ${
                    paperSize === size ? 'bg-navy text-white' : 'text-navy hover:bg-slate-200/70'
                  }`}
                >
                  {PAPER_SIZE_SPECS[size].shortLabel}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              title={`Copy direct link (${formPath})`}
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-navy" />
              ) : (
                <Link2 className="w-3.5 h-3.5 text-navy" />
              )}
              {copiedLink ? 'Copied' : 'Copy Link'}
            </button>

            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-teal-600/40 bg-white text-xs font-semibold text-teal-800 hover:bg-teal-50 whitespace-nowrap cursor-pointer"
              title="Generate instant QR code & verify live document authenticity"
            >
              <QrCode className="w-3.5 h-3.5 text-teal-clinical" />
              {savedPreviewDoc?.verificationCode ? `QR · ${savedPreviewDoc.verificationCode}` : 'QR & Verify'}
            </button>

            <button
              type="button"
              disabled={downloading !== null}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-teal-clinical text-xs font-semibold text-white hover:bg-[#0A705C] disabled:opacity-60 whitespace-nowrap cursor-pointer"
              title={`Download formatted ${paperSize} PDF`}
            >
              {downloading === 'pdf' ? (
                <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 text-white" />
              )}
              {downloading === 'pdf' ? 'Saving PDF…' : `Download PDF`}
            </button>

            <button
              type="button"
              disabled={downloading !== null}
              onClick={() => void handleDownloadHtml()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              title="Download standalone formatted HTML file (exact layout offline)"
            >
              {downloading === 'html' ? (
                <Loader2 className="w-3.5 h-3.5 text-navy animate-spin" />
              ) : (
                <FileCode2 className="w-3.5 h-3.5 text-navy" />
              )}
              HTML
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-navy" />
              Print {PAPER_SIZE_SPECS[paperSize].shortLabel} {effectiveOrientation === 'LANDSCAPE' ? 'Landscape' : ''}
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenInEditor(
                  template,
                  mode,
                  paperSize,
                  mode === 'fill' ? previewFormData : undefined,
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover whitespace-nowrap cursor-pointer"
            >
              <FilePenLine className="w-3.5 h-3.5 text-white" />
              Save / Full Editor
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-navy hover:bg-slate-100 rounded-sm cursor-pointer"
              aria-label={t('wsx.close')}
            >
              <X className="w-4 h-4 text-navy" />
            </button>
          </div>
        </div>

        {/* Standard Clinical Form Patient Auto-Fill Bar (non-register forms; register has its own rich inline picker) */}
        {mode === 'fill' && !hasRegisterTable && patients.length > 0 && (
          <div className="no-print px-5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-navy">
              <UserCheck className="w-3.5 h-3.5 text-teal-clinical" />
              Auto-Fill Patient:
            </span>
            <select
              aria-label="Select patient to auto-fill form"
              defaultValue=""
              onChange={(e) => {
                const found = patients.find((p) => String(p.id) === e.target.value);
                if (found) handlePreviewPatientAutofill(found);
                e.target.value = '';
              }}
              className="rounded-sm border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 focus:border-navy focus:outline-none max-w-[280px]"
            >
              <option value="">Choose saved patient to auto-fill…</option>
              {patients.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.fullName} ({p.mrn})
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-500">
              Or type directly into any field below.
            </span>
          </div>
        )}

        {downloadError && (
          <div className="no-print px-5 py-2 bg-red-50 border-b border-red-200 text-xs text-red-800 flex items-center justify-between gap-3">
            <span>{downloadError}</span>
            <button
              type="button"
              onClick={() => setDownloadError(null)}
              className="px-2.5 py-1 rounded-sm border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Scrollable Sheet Preview */}
        <div
          ref={sheetContainerRef}
          className="flex-1 overflow-y-auto print:overflow-visible bg-white p-3 sm:p-6 lg:p-8 print:bg-white print:p-0"
        >
          <ClinicalFormRenderer
            template={template}
            document={savedPreviewDoc}
            formData={mode === 'fill' || hasRegisterTable ? previewFormData : {}}
            mode={mode}
            presentation={mode === 'fill' ? 'document' : 'edit'}
            branding={branding}
            paperSize={paperSize}
            primaryLang={langPrefs.primaryLang}
            secondaryLang={langPrefs.secondaryLang}
            readOnly={mode === 'blank'}
            patients={patients}
            documents={documents}
            onOpenQrModal={() => setQrModalOpen(true)}
            onFieldChange={(key, val) =>
              setPreviewFormData((prev) => ({
                ...prev,
                [key]: val,
              }))
            }
          />
        </div>
      </div>

      {qrModalOpen && (
        <DocumentQrVerifyModal
          template={template}
          document={savedPreviewDoc}
          branding={branding}
          onSaveAndMintQr={
            onSaveToRegistry
              ? async () => {
                  const created = await onSaveToRegistry(
                    template,
                    mode === 'fill' ? previewFormData : {},
                  );
                  if (created) setSavedPreviewDoc(created);
                  return created;
                }
              : undefined
          }
          onOpenFullVerifier={
            onOpenVerifyPortal
              ? (code) => {
                  setQrModalOpen(false);
                  onClose();
                  onOpenVerifyPortal(code);
                }
              : undefined
          }
          onClose={() => setQrModalOpen(false)}
        />
      )}
    </div>
  );
}
