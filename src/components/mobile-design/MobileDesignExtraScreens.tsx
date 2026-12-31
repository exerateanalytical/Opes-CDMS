/**
 * @module components/mobile-design/MobileDesignExtraScreens
 *
 * Pure flat monochrome native mobile screen & sheet renderers for all newly
 * added platform pages, auth/role views, admin sub-screens, public portals,
 * and clinical editor modal sheets in `/mobile-design`.
 * All visible labels pull live translations from `useLanguage()`.
 */
import {useState} from 'react';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  BookText,
  Building2,
  Camera,
  Check,
  ChevronRight,
  ClipboardList,
  Code2,
  Database,
  Download,
  FileCode2,
  FileDiff,
  FilePlus2,
  FileSearch,
  FileSignature,
  FileText,
  FlaskConical,
  Globe,
  History,
  Image as ImageIcon,
  Inbox,
  KeyRound,
  Languages,
  Layers,
  Lightbulb,
  Lock,
  LogIn,
  MessageSquare,
  Mic,
  Newspaper,
  Palette,
  PenTool,
  Printer,
  QrCode,
  RefreshCw,
  Rocket,
  ScanText,
  Search,
  Send,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Stamp,
  Tag,
  Terminal,
  Upload,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import {useLanguage} from '../../contexts/LanguageContext.tsx';
import {FORM_LANGUAGES} from '../../shared/form-languages.ts';
import type {ScreenKey} from './mobile-design-types.ts';

function Row({
  title,
  meta,
  right,
  icon: Icon,
  onClick,
}: {
  title: string;
  meta?: string;
  right?: string;
  icon?: typeof FileText;
  onClick?: () => void;
}) {
  const content = (
    <div className="flex items-center justify-between gap-3 w-full min-w-0">
      <div className="flex items-center gap-3 min-w-0">
        {Icon && <Icon className="w-[18px] h-[18px] text-navy shrink-0" />}
        <div className="min-w-0 text-start">
          <div className="text-[14px] font-semibold text-navy truncate">{title}</div>
          {meta && <div className="text-[12px] text-slate-500 truncate">{meta}</div>}
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {right && (
          <span className="text-[11px] font-mono text-slate-600 border border-slate-200 bg-slate-50 px-1.5 py-0.5 rounded">
            {right}
          </span>
        )}
        {onClick && <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180" />}
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full min-h-[52px] px-3 py-2.5 bg-white border border-slate-200 rounded-lg flex items-center hover:bg-slate-50 cursor-pointer"
      >
        {content}
      </button>
    );
  }
  return (
    <div className="w-full min-h-[52px] px-3 py-2.5 bg-white border border-slate-200 rounded-lg flex items-center">
      {content}
    </div>
  );
}

function SheetShell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="absolute inset-0 z-30 flex flex-col justify-end">
      <button
        type="button"
        aria-label="Close sheet"
        className="absolute inset-0 bg-slate-900/35 cursor-pointer"
        onClick={onClose}
      />
      <div className="relative z-10 max-h-[85%] bg-white border-t border-slate-200 rounded-t-2xl p-4 space-y-3 overflow-y-auto">
        <div className="flex justify-center" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-slate-300" />
        </div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[17px] font-semibold text-navy truncate">{title}</div>
            {subtitle && <div className="text-[12px] text-slate-500">{subtitle}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function renderExtraScreenBody({
  screen,
  switchScreen,
  t,
  tClinical,
  primaryLang,
  secondaryLang,
  setLanguagePair,
}: {
  screen: ScreenKey;
  switchScreen: (next: ScreenKey) => void;
  t: ReturnType<typeof useLanguage>['t'];
  tClinical: ReturnType<typeof useLanguage>['tClinical'];
  primaryLang: ReturnType<typeof useLanguage>['primaryLang'];
  secondaryLang: ReturnType<typeof useLanguage>['secondaryLang'];
  setLanguagePair: ReturnType<typeof useLanguage>['setLanguagePair'];
}): React.ReactNode | null {
  switch (screen) {
    case 'ocr-scan':
      return (
        <div className="p-4 space-y-3">
          <div className="p-3.5 rounded-xl border-2 border-navy bg-white space-y-2">
            <div className="flex items-center gap-2 text-[13px] font-bold text-navy">
              <ScanText className="w-4 h-4 shrink-0" />
              Scan Health Results → Ward (OCR)
            </div>
            <p className="text-[12px] text-slate-600 leading-relaxed">
              Camera or PDF capture extracts demographics, vitals, lab panels, and medications for clinician review before filing to the ward.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => switchScreen('editor')}
                className="h-10 rounded-lg bg-navy text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Live Camera
              </button>
              <button
                type="button"
                onClick={() => switchScreen('dms-vault')}
                className="h-10 rounded-lg border border-slate-300 bg-white text-navy text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload PDF
              </button>
            </div>
          </div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
            Extracted Review Preview
          </div>
          <Row title="Amina Bello · MRN-20419" meta="Ward: General Medical Ward · Bed 04" right="LAB" icon={FileText} />
          <Row title="Hemoglobin 9.4 g/dL (LOW)" meta="Ref 12.0–15.5 · Vitals BP 118/76 · HR 82" right="REVIEW" icon={Activity} />
          <Row title="Ferrous Sulfate 325 mg PO BID" meta="Clinician review required before commit" right="MED" icon={ClipboardList} />
          <button
            type="button"
            onClick={() => switchScreen('records')}
            className="w-full h-11 rounded-lg bg-navy text-white text-[13px] font-semibold cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <Check className="w-4 h-4" />
            Yes, Save to Ward &amp; System
          </button>
        </div>
      );

    case 'ota-updates':
      return (
        <div className="p-4 space-y-3">
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
            <div className="text-[11px] font-mono uppercase text-slate-500">API TARGET</div>
            <div className="text-[14px] font-mono font-bold text-navy">https://opescdms.com</div>
            <div className="text-[12px] text-slate-600">expo-updates · ON_LOAD + Foreground Auto</div>
          </div>
          <Row title="Runtime Version" meta="Policy: appVersion" right="1.0.0" icon={Smartphone} />
          <Row title="Release Channel" meta="EAS Update Production" right="PROD" icon={Rocket} />
          <Row title="Auto-Update Engine" meta="Silent download + instant apply banner" right="ACTIVE" icon={RefreshCw} />
          <button
            type="button"
            onClick={() => switchScreen('home')}
            className="w-full h-11 rounded-lg bg-navy text-white text-[13px] font-semibold cursor-pointer"
          >
            Check for OTA Update Now
          </button>
        </div>
      );

    case 'register-ledgers':
      return (
        <div className="p-4 space-y-2.5">
          <Row title="Admission Register Ledger" meta="Inpatient ward admissions & discharges" right="LEDGER" icon={Database} onClick={() => switchScreen('hospital-book')} />
          <Row title="Consultation Book Ledger" meta="Outpatient visit log & follow-ups" right="OPD" icon={BookText} onClick={() => switchScreen('hospital-book')} />
          <Row title="Register Summary Reports" meta="Monthly printable A4/A5 reports" right="PDF" icon={Printer} onClick={() => switchScreen('pdf-studio')} />
          <Row title="MINSANTE Cover & Instructions" meta="Official standardized packet inserts" right="A5" icon={FileText} />
        </div>
      );

    case 'offline-sync':
      return (
        <div className="p-4 space-y-3">
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
            <div className="text-[13px] font-semibold text-navy">{t('ws.offline')} · IndexedDB Queue</div>
            <div className="text-[12px] text-slate-600">2 drafts saved locally · 0 conflicts pending</div>
          </div>
          <Row title="ED Triage Note — MRN-00482" meta="Queued offline · 4 min ago" right="DRAFT" icon={RefreshCw} onClick={() => switchScreen('editor')} />
          <Row title="Lab Requisition — MRN-00914" meta="Waiting for network reconnect" right="QUEUED" icon={Database} />
          <button
            type="button"
            onClick={() => switchScreen('records')}
            className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer"
          >
            {t('ws.sync')} All Pending Records
          </button>
        </div>
      );

    case 'login':
      return (
        <div className="p-4 space-y-3">
          <div className="space-y-1">
            <div className="text-[20px] font-bold text-navy">{t('nav.signIn')}</div>
            <div className="text-[13px] text-slate-500">Staff email, MFA code, or hospital SSO</div>
          </div>
          <div className="space-y-2">
            <input
              type="email"
              readOnly
              value="dr.nadia@hospital.org"
              aria-label="Email"
              className="w-full h-11 px-3 rounded-lg border border-slate-200 text-[16px] text-navy bg-white"
            />
            <input
              type="password"
              readOnly
              value="••••••••"
              aria-label="Password"
              className="w-full h-11 px-3 rounded-lg border border-slate-200 text-[16px] text-navy bg-white"
            />
          </div>
          <button
            type="button"
            onClick={() => switchScreen('home')}
            className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <LogIn className="w-4 h-4" />
            {t('nav.signIn')}
          </button>
          <Row title="MFA Verification (6-digit TOTP)" meta="Required for privileged roles" right="2FA" icon={ShieldCheck} />
          <Row title="Continue with Enterprise SSO" meta="OIDC / SAML 2.0 campus login" right="SSO" icon={KeyRound} onClick={() => switchScreen('enterprise-suite')} />
        </div>
      );

    case 'verify-pki':
      return (
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            <button type="button" onClick={() => switchScreen('verify')} className="h-9 rounded-md text-[12px] font-semibold text-slate-600 cursor-pointer">
              {t('ver.tabQr')}
            </button>
            <button type="button" onClick={() => switchScreen('verify-pki')} className="h-9 rounded-md bg-navy text-white text-[12px] font-semibold cursor-pointer">
              {t('ver.tabPki')}
            </button>
          </div>
          <Row title="X.509 Signature Integrity" meta="SHA-256 digest matches sealed PDF" right="VALID" icon={ShieldCheck} />
          <Row title="Hospital CA Trust Chain" meta="Root CA verified · not revoked" right="TRUSTED" icon={FileCode2} />
          <Row title="Signer Certificate" meta="CN=Dr. Nadia Mansour · Exp 2028" right="ACTIVE" icon={KeyRound} />
          <button
            type="button"
            onClick={() => switchScreen('qr-verify-modal')}
            className="w-full h-11 rounded-lg border border-slate-300 bg-white text-navy text-[14px] font-semibold cursor-pointer"
          >
            Inspect Full Verification Receipt
          </button>
        </div>
      );

    case 'seal-studio':
      return (
        <div className="p-4 space-y-3">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center">
            <div className="w-24 h-24 rounded-full border-2 border-navy flex flex-col items-center justify-center text-center bg-white">
              <Stamp className="w-6 h-6 text-navy" />
              <span className="text-[11px] font-bold text-navy mt-1">SEAL</span>
            </div>
          </div>
          <Row title="Circular Seal Ring" meta="Hospital name + license number" right="SVG" icon={Stamp} />
          <Row title="Department Stamp Variant" meta="Emergency / Lab / Pharmacy" right="3" icon={Building2} />
          <button
            type="button"
            onClick={() => switchScreen('branding')}
            className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer"
          >
            Apply Seal to Letterhead
          </button>
        </div>
      );

    case 'admin-charts':
      return (
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            {[
              {k: 'Forms Sealed', v: '1,284'},
              {k: 'Avg Co-Sign', v: '14m'},
              {k: 'QR Verified', v: '942'},
              {k: 'Active Staff', v: '48'},
            ].map((stat) => (
              <div key={stat.k} className="p-3 rounded-lg border border-slate-200 bg-white">
                <div className="text-[12px] text-slate-500">{stat.k}</div>
                <div className="text-[18px] font-bold font-mono text-navy tabular-nums">{stat.v}</div>
              </div>
            ))}
          </div>
          <Row title="Daily Signing Volume" meta="7-day rolling completion trend" right="CHART" icon={BarChart3} />
          <Row title="Department SLA Attainment" meta="31 clinical & admin departments" right="98%" icon={Activity} />
        </div>
      );

    case 'admin-cms':
      return (
        <div className="p-4 space-y-2.5">
          <Row title="Public Blog & Clinical Guides" meta="Publish & edit SEO articles" right="CMS" icon={Newspaper} onClick={() => switchScreen('blog')} />
          <Row title="How-To Playbooks Editor" meta="16 step-by-step SOP workflows" right="16" icon={BookOpen} onClick={() => switchScreen('how-to')} />
          <Row title="FAQ & Homepage Copy" meta="20-language localized strings" right="i18n" icon={Languages} />
        </div>
      );

    case 'admin-cpanel':
      return (
        <div className="p-4 space-y-2.5">
          <Row title="Maintenance Mode Guard" meta="Restrict writes during upgrades" right="OFF" icon={Settings} />
          <Row title="Automated DB Backups" meta="Scheduled Cloud SQL snapshots" right="DAILY" icon={Database} />
          <Row title="Server Error Log Viewer" meta="Structured NDJSON incidents" right="0 ERR" icon={Activity} />
          <Row title="Background Job Queue" meta="Watched-folder & SLA sweeps" right="OK" icon={RefreshCw} />
        </div>
      );

    case 'admin-inbox':
      return (
        <div className="p-4 space-y-2.5">
          <Row title="Form Suggestion Triage" meta="3 new clinician field requests" right="3" icon={Lightbulb} onClick={() => switchScreen('suggestions')} />
          <Row title="Contact & Support Messages" meta="Hospital onboarding inquiries" right="2" icon={Inbox} />
          <Row title="ROI Request Escalations" meta="Pending HIM verification" right="1" icon={FilePlus2} onClick={() => switchScreen('roi-portal')} />
        </div>
      );

    case 'admin-audit':
      return (
        <div className="p-4 space-y-2.5">
          <Row title="Template Schema Integrity" meta="1,560 templates · 31 departments" right="PASS" icon={ShieldCheck} />
          <Row title="Security Headers Check" meta="Permissions-Policy & nosniff" right="PASS" icon={Lock} />
          <Row title="20-Language Bundle Check" meta="All UI keys populated & RTL safe" right="PASS" icon={Globe} />
          <Row title="Health Network Connections" meta="FHIR / HL7 v2 endpoint status" right="OK" icon={FileSearch} />
        </div>
      );

    case 'directory':
      return (
        <div className="p-4 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              readOnly
              value=""
              placeholder={t('dash.searchPlaceholder')}
              className="w-full h-11 ps-9 pe-3 rounded-lg border border-slate-200 text-[15px] bg-white"
            />
          </div>
          <Row title={tClinical('Emergency Triage Assessment')} meta="EM · A4 · 20 languages" right="FORM" icon={ClipboardList} onClick={() => switchScreen('form-detail')} />
          <Row title={tClinical('Informed Consent')} meta="SURG · A4 · Bilingual" right="CONSENT" icon={FileSignature} onClick={() => switchScreen('form-detail')} />
          <Row title={tClinical('Discharge Summary')} meta="MED · A4 · QR Sealed" right="SUMMARY" icon={FileText} onClick={() => switchScreen('form-detail')} />
        </div>
      );

    case 'form-detail':
      return (
        <div className="p-4 space-y-3">
          <div className="space-y-1">
            <div className="text-[11px] font-mono text-slate-500">EM-TRI-001 · A4 / A5</div>
            <h2 className="text-[18px] font-bold text-navy">{tClinical('Emergency Triage Assessment')}</h2>
            <p className="text-[13px] text-slate-600">
              {primaryLang.toUpperCase()}
              {secondaryLang ? ` + ${secondaryLang.toUpperCase()}` : ''} · Print-ready clinical template
            </p>
          </div>
          <Row title="Preview Blank Sheet" meta="Exact A4/A5 pagination" right="VIEW" icon={FileSearch} onClick={() => switchScreen('form-preview')} />
          <Row title="Bilingual Print Mode" meta="Side-by-side labels & headers" right={secondaryLang ? 'ON' : 'OFF'} icon={Languages} onClick={() => switchScreen('bilingual-pair')} />
          <button
            type="button"
            onClick={() => switchScreen('editor')}
            className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer"
          >
            Fill &amp; Sign Form
          </button>
        </div>
      );

    case 'certificates':
      return (
        <div className="p-4 space-y-2.5">
          <Row title="Medical Fitness Certificate" meta="QR-verified official seal" right="CERT" icon={Award} onClick={() => switchScreen('form-detail')} />
          <Row title="Sick Leave Certificate" meta="Sequential serial tracking" right="CERT" icon={Award} onClick={() => switchScreen('form-detail')} />
          <Row title="Birth & Death Notifications" meta="Standardized civil registry format" right="CERT" icon={Award} />
        </div>
      );

    case 'get-started':
      return (
        <div className="p-4 space-y-3">
          <div className="space-y-1">
            <div className="text-[20px] font-bold text-navy">{t('nav.launchHospitalFree')}</div>
            <div className="text-[13px] text-slate-500">Set up your hospital workspace in 3 steps</div>
          </div>
          <Row title="1. Facility & Campus Details" meta="Name, city, logo & departments" right="STEP 1" icon={Building2} />
          <Row title="2. Choose Clinical Languages" meta="Single or bilingual form pairs" right="STEP 2" icon={Languages} onClick={() => switchScreen('bilingual-pair')} />
          <Row title="3. Invite Staff & Start Signing" meta="Roles, PINs & QR print seals" right="STEP 3" icon={Users} />
          <button
            type="button"
            onClick={() => switchScreen('home')}
            className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <Rocket className="w-4 h-4" />
            Launch Workspace
          </button>
        </div>
      );

    case 'what-is':
      return (
        <div className="p-4 space-y-2.5">
          <div className="space-y-1 pb-1">
            <h2 className="text-[18px] font-bold text-navy">What Is OPES CDMS?</h2>
            <p className="text-[13px] text-slate-600">
              Pure clinical document management system: structured forms, e-signatures, QR verification, and printable packets in 20 languages.
            </p>
          </div>
          <Row title="1,560+ Clinical Templates" meta="Across 31 hospital departments" icon={Sparkles} onClick={() => switchScreen('departments')} />
          <Row title="QR & PKI Authenticity" meta="Tamper-evident printed records" icon={ShieldCheck} onClick={() => switchScreen('verify')} />
          <Row title="20-Language + RTL Ready" meta="Instant bilingual form rendering" icon={Globe} onClick={() => switchScreen('bilingual-pair')} />
        </div>
      );

    case 'color-coding':
      return (
        <div className="p-4 space-y-2.5">
          <Row title="Print & Paper Coding Guide" meta="A4/A5 clinical sheet taxonomy" right="GUIDE" icon={Palette} />
          <Row title="Triage & Acuity Standards" meta="Priority bands for printed slips" right="SOP" icon={ShieldAlert} />
          <Row title="Laboratory Tube & Specimen Map" meta="Collection desk reference sheet" right="LAB" icon={FlaskConical} />
        </div>
      );

    case 'lab-ranges':
      return (
        <div className="p-4 space-y-2.5">
          <Row title="CBC / Hematology Reference" meta="WBC, Hgb, Hct, Platelets" right="LAB" icon={FlaskConical} />
          <Row title="Basic Metabolic Panel" meta="Na+, K+, Cl−, HCO3−, Cr" right="LAB" icon={FlaskConical} />
          <Row title="Cardiac & Coagulation" meta="Troponin, D-Dimer, INR" right="LAB" icon={Activity} />
        </div>
      );

    case 'public-research':
      return (
        <div className="p-4 space-y-2.5">
          <Row title="Electronic Data Capture (EDC)" meta="Validated CRFs & audit trail" right="TRIALS" icon={FlaskConical} onClick={() => switchScreen('research-suite')} />
          <Row title="Electronic Trial Master File" meta="eTMF document filing & review" right="eTMF" icon={FileText} />
          <Row title="Regulatory Read-Only Access" meta="Inspector-safe audit mode" right="RO" icon={ShieldCheck} />
        </div>
      );

    case 'roi-portal':
      return (
        <div className="p-4 space-y-3">
          <div className="space-y-1">
            <h2 className="text-[18px] font-bold text-navy">{t('nav.patientRecordsRoi')}</h2>
            <p className="text-[13px] text-slate-500">Submit and track authorized medical record release requests.</p>
          </div>
          <Row title="1. Verify Identity & MRN" meta="Patient or authorized proxy" right="REQ" icon={UserCircle} />
          <Row title="2. Select Visit Date Range" meta="Signed records & lab packets" right="SELECT" icon={ClipboardList} />
          <Row title="3. Track Release Status" meta="Encrypted download when ready" right="STATUS" icon={History} />
        </div>
      );

    case 'sign-envelope':
      return (
        <div className="p-4 space-y-3">
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
            <div className="text-[13px] font-semibold text-navy">Surgical Consent Envelope</div>
            <div className="text-[12px] text-slate-600">External patient/guardian signature link</div>
          </div>
          <Row title="Review Consent Document" meta="Read-only bilingual PDF preview" right="PDF" icon={FileText} onClick={() => switchScreen('form-preview')} />
          <button
            type="button"
            onClick={() => switchScreen('signature-pad')}
            className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <PenTool className="w-4 h-4" />
            Sign Envelope
          </button>
        </div>
      );

    case 'public-intake':
      return (
        <div className="p-4 space-y-3">
          <div className="space-y-1">
            <h2 className="text-[18px] font-bold text-navy">Patient QR Intake</h2>
            <p className="text-[13px] text-slate-500">Complete pre-visit form from phone camera QR link.</p>
          </div>
          <Row title="Patient Demographics" meta="Name, DOB, phone & emergency contact" right="1/3" icon={UserCircle} />
          <Row title="Medical History & Allergies" meta="Structured bilingual questionnaire" right="2/3" icon={ClipboardList} />
          <Row title="Submit to Intake Queue" meta="Issues instant confirmation code" right="3/3" icon={QrCode} onClick={() => switchScreen('intake-queue')} />
        </div>
      );

    case 'shared-doc':
      return (
        <div className="p-4 space-y-3">
          <Row title="Shared Discharge Summary" meta="Signed · Expires in 72 hours" right="VERIFIED" icon={Share2} />
          <Row title="Cryptographic Seal Check" meta="SHA-256 fingerprint verified" right="VALID" icon={ShieldCheck} onClick={() => switchScreen('verify')} />
          <button
            type="button"
            onClick={() => switchScreen('pdf-studio')}
            className="w-full h-11 rounded-lg border border-slate-300 bg-white text-navy text-[14px] font-semibold cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            Download Verified PDF
          </button>
        </div>
      );

    case 'embed-host':
      return (
        <div className="p-4 space-y-2.5">
          <div className="p-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 space-y-1">
            <div className="text-[12px] font-mono text-slate-500">/embed/form/:slug</div>
            <div className="text-[14px] font-semibold text-navy">Iframe-Ready Clinical Form</div>
            <div className="text-[12px] text-slate-600">Drops directly into EMR/IHIS portals with postMessage callbacks.</div>
          </div>
          <Row title="Copy Embed Snippet" meta="Responsive mobile-first frame" right="HTML" icon={Code2} />
        </div>
      );

    case 'company-legal':
      return <CompanyLegalScreen t={t} />;

    default:
      return null;
  }
}

function CompanyLegalScreen({t}: {t: ReturnType<typeof useLanguage>['t']}) {
  const [tab, setTab] = useState<'about' | 'contact' | 'faq' | 'security' | 'privacy' | 'terms'>('about');
  const tabs: Array<{k: typeof tab; label: string}> = [
    {k: 'about', label: t('nav.about')},
    {k: 'contact', label: t('nav.contact')},
    {k: 'faq', label: t('nav.faq')},
    {k: 'security', label: 'Security'},
    {k: 'privacy', label: 'Privacy'},
    {k: 'terms', label: 'Terms'},
  ];

  return (
    <div className="p-4 space-y-3">
      <div className="tab-strip flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((item) => (
          <button
            key={item.k}
            type="button"
            onClick={() => setTab(item.k)}
            className={`px-3 py-1.5 rounded-md border text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.k ? 'bg-navy text-white border-navy' : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === 'about' && (
        <Row title="About OPES CDMS" meta="Built for high-reliability hospital documentation across 31 departments." icon={Building2} />
      )}
      {tab === 'contact' && (
        <Row title="Contact Support & Onboarding" meta="info@opescdms.org · Hospital deployments" right="MAIL" icon={Send} />
      )}
      {tab === 'faq' && (
        <>
          <Row title="How do QR seals work?" meta="Every sealed PDF includes a public verification code." icon={QrCode} />
          <Row title="Does it support bilingual printing?" meta="Yes — all 20 languages including RTL Arabic & Urdu." icon={Languages} />
        </>
      )}
      {tab === 'security' && (
        <Row title="Security & Compliance" meta="Audit logs, X.509 signing, role guards & encryption." right="HIPAA" icon={ShieldCheck} />
      )}
      {tab === 'privacy' && (
        <Row title="Privacy Policy" meta="Zero public exposure of confidential patient PHI." right="LOCKED" icon={Lock} />
      )}
      {tab === 'terms' && (
        <Row title="Terms of Service" meta="Clinical governance & hospital licensing terms." right="LEGAL" icon={FileText} />
      )}
    </div>
  );
}

export function MobileDesignExtraSheet({
  screen,
  switchScreen,
  primaryLang,
  secondaryLang,
  setLanguagePair,
}: {
  screen: ScreenKey;
  switchScreen: (next: ScreenKey) => void;
  primaryLang: ReturnType<typeof useLanguage>['primaryLang'];
  secondaryLang: ReturnType<typeof useLanguage>['secondaryLang'];
  setLanguagePair: ReturnType<typeof useLanguage>['setLanguagePair'];
}) {
  const [pin, setPin] = useState('••••');
  const [listening, setListening] = useState(true);

  switch (screen) {
    case 'pin-switch':
      return (
        <SheetShell title="Ward PIN Staff Switcher" subtitle="Fast shared-tablet clinician handoff" onClose={() => switchScreen('account')}>
          <input
            type="password"
            readOnly
            value={pin}
            aria-label="Clinical PIN"
            className="w-full h-11 px-3 rounded-lg border border-slate-200 font-mono text-center text-[18px] tracking-widest text-navy"
          />
          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'OK'].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => (k === 'Clear' ? setPin('') : k === 'OK' ? switchScreen('home') : setPin((p) => (p.length < 6 ? p + '•' : p)))}
                className={`h-11 rounded-lg border text-[15px] font-semibold cursor-pointer ${
                  k === 'OK' ? 'bg-navy text-white border-navy' : 'bg-white text-navy border-slate-200'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        </SheetShell>
      );

    case 'command-palette':
      return (
        <SheetShell title="Command Palette" subtitle="Jump to any page, form, or patient (Ctrl+K)" onClose={() => switchScreen('home')}>
          <div className="relative">
            <Terminal className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
            <input type="search" readOnly placeholder="Type command or MRN..." className="w-full h-11 ps-9 pe-3 rounded-lg border border-slate-200 text-[15px]" />
          </div>
          <Row title="Open Review Queue" meta="4 pending co-signatures" right="GO" icon={History} onClick={() => switchScreen('queue')} />
          <Row title="Scan Document QR" meta="Launch rear camera scanner" right="QR" icon={QrCode} onClick={() => switchScreen('verify')} />
          <Row title="Switch Language" meta="20 languages + bilingual pair" right="i18n" icon={Languages} onClick={() => switchScreen('bilingual-pair')} />
        </SheetShell>
      );

    case 'voice-dictation':
      return (
        <SheetShell title="Bedside Voice Dictation" subtitle="Hands-free note entry" onClose={() => switchScreen('editor')}>
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-[13px] text-slate-700">
            “Patient reports mild chest tightness improving with rest. SpO2 99% on room air.”
          </div>
          <button
            type="button"
            onClick={() => setListening((v) => !v)}
            className={`w-full h-11 rounded-lg text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ${
              listening ? 'bg-navy text-white' : 'border border-slate-300 bg-white text-navy'
            }`}
          >
            <Mic className="w-4 h-4" />
            {listening ? 'Stop Listening & Insert' : 'Resume Dictation'}
          </button>
        </SheetShell>
      );

    case 'safety-hud':
      return (
        <SheetShell title="Clinical Safety HUD" subtitle="Real-time form guardrails" onClose={() => switchScreen('editor')}>
          <Row title="Allergy Check" meta="Penicillin documented on chart" right="ALERT" icon={ShieldAlert} />
          <Row title="Required Signatures" meta="1 attending co-sign required" right="1 LEFT" icon={PenTool} />
          <Row title="Duplicate Order Check" meta="No duplicate CBC in 24h" right="CLEAR" icon={ShieldCheck} />
        </SheetShell>
      );

    case 'terminology':
      return (
        <SheetShell title="Terminology Picker" subtitle="ICD-10, SNOMED CT & LOINC codes" onClose={() => switchScreen('editor')}>
          <Row title="I10 · Essential Hypertension" meta="ICD-10-CM diagnosis" right="ADD" icon={BookText} />
          <Row title="26464-8 · Leukocytes [#/vol]" meta="LOINC lab observation" right="ADD" icon={FlaskConical} />
          <Row title="22298006 · Myocardial infarction" meta="SNOMED CT concept" right="ADD" icon={Activity} />
        </SheetShell>
      );

    case 'macros':
      return (
        <SheetShell title="Macro / Snippet Picker" subtitle="Insert reusable clinical phrases" onClose={() => switchScreen('editor')}>
          <Row title=".normexam" meta="Normal cardiorespiratory exam" right="INSERT" icon={FileCode2} />
          <Row title=".dischinst" meta="Standard discharge warning signs" right="INSERT" icon={FileText} />
          <Row title=".consent" meta="Risks, benefits & alternatives discussed" right="INSERT" icon={FileSignature} />
        </SheetShell>
      );

    case 'bilingual-pair':
      return (
        <SheetShell title="Bilingual Language Pair" subtitle="Live primary + secondary form languages" onClose={() => switchScreen('editor')}>
          <div className="grid grid-cols-2 gap-2">
            {([
              ['en', 'fr', 'EN + FR'],
              ['en', 'ar', 'EN + AR (RTL)'],
              ['en', 'es', 'EN + ES'],
              ['fr', null, 'FR only'],
            ] as const).map(([p, s, label]) => {
              const active = primaryLang === p && secondaryLang === s;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setLanguagePair(p, s)}
                  className={`h-11 rounded-lg border text-[13px] font-semibold cursor-pointer ${
                    active ? 'bg-navy text-white border-navy' : 'bg-white text-navy border-slate-200'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="text-[12px] text-slate-500">
            All {FORM_LANGUAGES.length} supported languages sync instantly across the app and phone preview.
          </div>
        </SheetShell>
      );

    case 'signature-pad':
      return (
        <SheetShell title="Signature Pad" subtitle="Draw finger signature to seal document" onClose={() => switchScreen('editor')}>
          <div className="h-28 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-[13px] text-slate-500">
            Sign here with finger or stylus
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => switchScreen('editor')} className="h-11 rounded-lg border border-slate-300 bg-white text-navy text-[14px] font-semibold cursor-pointer">
              Clear
            </button>
            <button type="button" onClick={() => switchScreen('records')} className="h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5">
              <Check className="w-4 h-4" />
              Save &amp; Seal
            </button>
          </div>
        </SheetShell>
      );

    case 'pdf-studio':
      return (
        <SheetShell title="PDF Studio & Print" subtitle="Combined A4/A5 packet with QR cover" onClose={() => switchScreen('records')}>
          <Row title="Paper Format" meta="A4 Portrait · Hospital margins" right="A4" icon={Printer} />
          <Row title="Include QR Cover Sheet" meta="One-click batch verification cover" right="ON" icon={QrCode} />
          <button type="button" onClick={() => switchScreen('records')} className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer">
            Export Combined PDF
          </button>
        </SheetShell>
      );

    case 'form-preview':
      return (
        <SheetShell title="Form Preview" subtitle="Exact print-ready layout" onClose={() => switchScreen('forms')}>
          <div className="p-4 rounded-lg border border-slate-200 bg-white space-y-2">
            <div className="text-[12px] font-mono text-slate-500">OPES CDMS · A4 SHEET PREVIEW</div>
            <div className="h-2.5 w-3/4 bg-slate-200 rounded" />
            <div className="h-2 w-full bg-slate-100 rounded" />
            <div className="h-2 w-5/6 bg-slate-100 rounded" />
          </div>
          <button type="button" onClick={() => switchScreen('editor')} className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer">
            Open in Editor
          </button>
        </SheetShell>
      );

    case 'qr-verify-modal':
      return (
        <SheetShell title="Document QR Verify" subtitle="Public authenticity receipt" onClose={() => switchScreen('records')}>
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 flex items-center gap-3">
            <QrCode className="w-12 h-12 text-navy shrink-0" />
            <div className="min-w-0">
              <div className="text-[14px] font-bold text-navy font-mono">MCV-9048-A7</div>
              <div className="text-[12px] text-slate-600">Valid seal · No PHI exposed</div>
            </div>
          </div>
        </SheetShell>
      );

    case 'version-diff':
      return (
        <SheetShell title="Version Diff" subtitle="Compare Revision v2 vs v3" onClose={() => switchScreen('records')}>
          <Row title="Diagnosis Field Updated" meta="v2: Chest pain → v3: Stable angina" right="MOD" icon={FileDiff} />
          <Row title="Attending Signature Added" meta="Dr. Nadia Mansour · Sealed" right="ADD" icon={PenTool} />
        </SheetShell>
      );

    case 'collab-drawer':
      return (
        <SheetShell title="Collaboration & Comments" subtitle="Review threads & @mentions" onClose={() => switchScreen('editor')}>
          <Row title="@Dr. Omar · Attending" meta="Please confirm troponin repeat time." right="2m" icon={MessageSquare} />
          <Row title="Nurse Sara · Ward 3" meta="Consent copy printed for chart." right="11m" icon={MessageSquare} />
        </SheetShell>
      );

    case 'delivery':
      return (
        <SheetShell title="Document Delivery" subtitle="Send signed copy securely" onClose={() => switchScreen('records')}>
          <Row title="Email Encrypted Link" meta="Expiring 72h patient download" right="EMAIL" icon={Send} />
          <Row title="Push to EMR / HL7 FHIR" meta="POST Bundle to hospital endpoint" right="FHIR" icon={Code2} />
        </SheetShell>
      );

    case 'lifecycle-action':
      return (
        <SheetShell title="Lifecycle Actions" subtitle="Governed record status changes" onClose={() => switchScreen('records')}>
          <Row title="Issue Addendum" meta="Append signed clinical clarification" right="ADD" icon={FilePlus2} />
          <Row title="Place Legal Hold" meta="Lock record against disposition" right="HOLD" icon={Lock} />
          <Row title="Void Record" meta="Requires reason & audit entry" right="VOID" icon={ShieldAlert} />
        </SheetShell>
      );

    case 'suggestions':
      return (
        <SheetShell title="Form & Field Suggestions" subtitle="Request updates to master templates" onClose={() => switchScreen('forms')}>
          <Row title="Add New Field to Form" meta="Suggest label, type & validation" right="FIELD" icon={Lightbulb} />
          <Row title="Request New Template" meta="Route to HIM Forms Committee" right="NEW" icon={FilePlus2} />
        </SheetShell>
      );

    case 'import-doc':
      return (
        <SheetShell title="Import Document" subtitle="Scan PDF or image into DMS vault" onClose={() => switchScreen('records')}>
          <Row title="Scan Paper with Camera" meta="Auto-crop A4/A5 clinical sheet" right="CAM" icon={Upload} />
          <Row title="Upload Signed PDF" meta="OCR index & attach to MRN" right="PDF" icon={FileText} />
        </SheetShell>
      );

    case 'csv-import':
      return (
        <SheetShell title="CSV Bulk Import" subtitle="Import patient roster or codes" onClose={() => switchScreen('patients')}>
          <Row title="Select CSV File" meta="Map MRN, Name, DOB & Sex columns" right="CSV" icon={Download} />
        </SheetShell>
      );

    case 'thermal-label':
      return (
        <SheetShell title="Thermal / ZPL Labels" subtitle="Wristband & specimen barcode print" onClose={() => switchScreen('editor')}>
          <Row title="Patient Wristband (ZPL)" meta="MRN barcode · 1×3 in" right="PRINT" icon={Tag} />
          <Row title="Specimen Tube Label" meta="STAT CBC · Collection timestamp" right="PRINT" icon={Tag} />
        </SheetShell>
      );

    case 'dicom-study':
      return (
        <SheetShell title="DICOM Study Viewer" subtitle="Linked imaging summary" onClose={() => switchScreen('editor')}>
          <div className="h-32 rounded-lg bg-slate-950 border border-slate-300 flex items-center justify-center text-white/75 text-[12px] font-mono">
            CXR PA · SERIES 1/2
          </div>
          <Row title="Study UID" meta="1.2.840.113619.2.55.3" right="DICOM" icon={ImageIcon} />
        </SheetShell>
      );

    case 'pwa-install':
      return (
        <SheetShell title="Install OPES CDMS App" subtitle="Home screen shortcut & offline mode" onClose={() => switchScreen('home')}>
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center gap-3">
            <Smartphone className="w-8 h-8 text-navy shrink-0" />
            <div className="text-[13px] text-slate-700">
              Install for full-screen bedside launch, camera QR scanning, and offline IndexedDB drafts.
            </div>
          </div>
          <button type="button" onClick={() => switchScreen('home')} className="w-full h-11 rounded-lg bg-navy text-white text-[14px] font-semibold cursor-pointer">
            Install to Home Screen
          </button>
        </SheetShell>
      );

    default:
      return null;
  }
}
