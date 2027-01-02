/**
 * @module components/PublicDownloadsView
 *
 * Public Desktop & Mobile Apps Download Page (/downloads).
 * Flat monochrome clinical hairline design — zero icon fills, zero glow effects, zero shadows.
 * Documents every implemented capability of OPES CDMS Desktop (v1.0.5, Electron + SQLite)
 * and OPES CDMS Mobile (Expo SDK 52 native iOS/Android + instant installable PWA).
 */
import {useEffect, useState} from 'react';
import {
  ArrowRight,
  BedDouble,
  Camera,
  Check,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderSync,
  HeartPulse,
  KeyRound,
  Laptop,
  LayoutTemplate,
  Lock,
  Moon,
  PenTool,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Smartphone,
  Terminal,
  UserCheck,
  Users,
  Wifi,
} from 'lucide-react';
import type {HospitalBranding} from '../shared/types.ts';
import {usePWAInstall} from '../hooks/usePWAInstall.ts';
import {PublicChrome} from './PublicChrome.tsx';

type DownloadsSectionTab = 'all' | 'desktop' | 'mobile' | 'compare';

interface FeatureItem {
  icon: typeof Laptop;
  title: string;
  tag: string;
  summary: string;
  bullets: string[];
}

interface ComparisonRow {
  capability: string;
  desktop: string;
  mobile: string;
  bestFor: string;
}

interface BuiltReleaseArtifact {
  filename: string;
  label: string;
  platform: 'windows' | 'macos' | 'linux';
  arch: string;
  kind: string;
  sizeBytes: number;
  downloadUrl: string;
  sha256: string | null;
}

const DESKTOP_VERSION = '1.3.0';
const GITHUB_RELEASES_URL = 'https://github.com/exerateanalytical/Opes-CDMS/releases';
const GITHUB_WORKFLOW_URL =
  'https://github.com/exerateanalytical/Opes-CDMS/actions/workflows/desktop-release.yml';

const DESKTOP_FEATURES: FeatureItem[] = [
  {
    icon: Database,
    title: 'Offline-First SQLite Engine & Full Form Library',
    tag: 'Zero Internet Needed',
    summary:
      'Runs completely offline on hospital workstations with a local SQLite database (plus automatic local JSON fallback if native bindings are unavailable), pre-seeded with the full master catalog.',
    bullets: [
      '1,560+ structured clinical, operational, billing, and research templates across 31 departments',
      'Instant keyword search, department filtering, document type filtering, and pagination',
      'Full bilingual English / French interface (146 verified EN/FR UI keys) with live switching',
      'Drafts, finalized records, templates, and audit logs stay readable and exportable even offline',
    ],
  },
  {
    icon: LayoutTemplate,
    title: 'Offline Document & Receipt Studio',
    tag: 'Custom Builder',
    summary:
      'Design, customize, and save your own hospital forms, vouchers, payment receipts, quotations, and proforma invoices directly inside the desktop app with zero internet access.',
    bullets: [
      'Built-in presets: Blank A4 Form, 80mm Thermal Receipt, 58mm Thermal Receipt, A6 Receipt Slip, Quotation / Estimate, and Proforma Invoice',
      'Clone or edit existing templates, reorder sections and fields up/down, and browse all custom templates in one strip',
      'Faithful Live Preview modal showing hospital masthead, adaptive Client/Patient header grid, real tables, QR seal block, and footer',
      'Bundled master templates are protected with overwrite warnings and role-based delete guards',
    ],
  },
  {
    icon: Receipt,
    title: 'Billing Math, Receipts & Multi-Shape Printing',
    tag: '6 Paper Sizes',
    summary:
      'Purpose-built for hospital cash desks, pharmacies, and billing offices that issue slips and invoices in multiple physical sizes — from wide A4 sheets down to continuous thermal rolls.',
    bullets: [
      'Live auto-calculation inside billing tables: Qty × Unit Price = Line Total, live Subtotal bar, plus automatic Discount / Tax / Grand Total syncing',
      'Adaptive headers switch automatically from Patient/MRN to Client / Recipient, Ref / ID, Date, and Order / Ref # for billing and admin forms',
      'Supports A4, A5, A6 Receipt/Voucher, US Letter, 80mm Thermal Roll, and 58mm Thermal Roll with stacked compact thermal layouts',
      'Dynamic PDF roll height sizing prevents thermal receipts from splitting awkwardly across blank pages; forwards copy counts (1–500) directly to the printer',
    ],
  },
  {
    icon: FileSpreadsheet,
    title: 'Multi-Format Export (PDF, Excel, CSV, JSON)',
    tag: 'Archive Ready',
    summary:
      'Export any open document, register, or analytics report into standard office and archive formats directly from the workstation toolbar — no cloud conversion service required.',
    bullets: [
      'Print-ready PDF export respecting orientation (Portrait / Landscape) and exact paper dimensions',
      'Native Excel (.xlsx) workbook export for registers, tables, statistics, and billing logs',
      'Standard CSV export for external reporting, DHIS2 workflows, and spreadsheet analysis',
      'Signed JSON record envelope export containing the Ed25519 signature, SHA-256 hash, and public key for offline verification',
    ],
  },
  {
    icon: PenTool,
    title: 'Electronic Signatures (Type, Draw & Image Upload)',
    tag: '3 Capture Modes',
    summary:
      'Complete consent forms, purchase approvals, memos, and receipts cleanly using whichever signing method fits the workstation hardware.',
    bullets: [
      '1-click Stamp My Name inserts active staff full name, role label, and local timestamp',
      'Built-in drawable HTML5 canvas signature pad for mouse, trackpad, stylus, or touchscreen laptops',
      'Upload PNG, JPEG, or WebP handwritten signature or stamp images (2 MB cap, safe MIME validation)',
      'Signature images render directly inside both the editor preview and printed A4/receipt PDFs',
    ],
  },
  {
    icon: Share2,
    title: 'Document Sharing & Instruction Workflows',
    tag: '@username Routing',
    summary:
      'Route documents and files to a specific colleague (@username) or hospital desk with explicit action instructions, copy counts, paper size, and a closed-loop return button.',
    bullets: [
      '11 built-in desks: Printing House, Director, Executive Secretary, HR, Stock/Stores, Laboratory, Pharmacy, Statistician, Health Records, Finance & Billing, and All Departments',
      'Instruction types: Print & Bring Physical Copy, Fill Parts & Send Back, Sign & Send Back, Review / Approve & Return, For Printing, Print & Archive, and Collaboration',
      'Priority tags (Normal, Urgent, STAT / Immediate), target copy count, comment threads, and real-time in-app toast alerts when a new task arrives',
      'Example workflow: Director sends a memo to @sec.marie with "Print & Bring Copy · 3 copies · A4 · Urgent" and receives confirmation once delivered',
    ],
  },
  {
    icon: Wifi,
    title: 'Encrypted Same-Network (LAN) Collaboration',
    tag: 'AES-256-GCM',
    summary:
      'Connect multiple hospital workstations over local Wi-Fi or Ethernet without any internet connection, keeping documents, Shared Folder queues, custom templates, and staff usernames in sync.',
    bullets: [
      'Automatic UDP peer discovery beacon on port 41234 (metadata only — never patient data)',
      '6-digit hospital pairing code handshake with replay protection (timestamp + nonce window)',
      'Application-layer AES-256-GCM encryption + HMAC-SHA256 authentication on synced LAN payloads',
      'SHA-256 file manifest skips re-transferring large Shared Folder attachments peers already hold; syncs custom Studio templates and safe @username directory (never PIN hashes)',
    ],
  },
  {
    icon: ShieldCheck,
    title: 'Ed25519 Document Seals, Audit Chain & Backups',
    tag: 'Tamper Evident',
    summary:
      'Every clinical record and printed form is cryptographically verifiable offline so forged or altered printouts are immediately detected.',
    bullets: [
      'OS-protected Ed25519 digital signature generated for every saved record and embedded into its QR verification stamp',
      'Built-in offline verifier checks both printed QR/Record UIDs and exported signed .json envelopes',
      'Append-only SHA-256 hash-chained local audit log tracks every sign-in, edit, share, print, sync, and template change',
      'Checksum-verified offline backup export and restore (.json) protects against tampered or corrupted archives',
    ],
  },
  {
    icon: Users,
    title: '18 Hospital Roles, PIN Security & 7-Day Rule',
    tag: 'Role Governed',
    summary:
      'Run shared department computers safely with individual staff usernames, scrypt-hashed PINs, admin lifecycle controls, and predictable offline licensing.',
    bullets: [
      'Supports all 18 hospital roles (Physician, Nurse, Lab, Statistician, Stock, HR, Printing House, Director, Secretary, Pharmacy, Radiology, Finance, Admin, and more)',
      'Role-gated staff creation, PIN reset, and deletion; self-service Change My Own PIN form for every signed-in staff member',
      'Start offline immediately; sync and verify with opescdms.com within 7 days (existing records remain readable and exportable after Day 7 or expiry)',
      '1-year Ed25519 .opeslic license certificates and signed software & catalog auto-updates',
    ],
  },
];

const MOBILE_FEATURES: FeatureItem[] = [
  {
    icon: BedDouble,
    title: 'Inpatient Care Hub (5-Tab Ward Console)',
    tag: 'Native Ward App',
    summary:
      'Designed for fast one-handed rounds across inpatient wards, emergency departments, and clinics without carrying a laptop or rolling workstation.',
    bullets: [
      'Bed Management: live ward bed occupancy, quick patient lookup, and room assignment visibility',
      'SBAR Shift Handovers: compose structured Situation / Background / Assessment / Recommendation handovers and formally acknowledge receipt',
      '5-Rights eMAR: bedside medication administration verification with timestamps and nurse attribution',
      'ED/OPD Triage Queue (ESI 1–5) and CPOE Lab & Imaging order entry straight from the bedside',
    ],
  },
  {
    icon: HeartPulse,
    title: 'Bedside Vitals, NEWS2 & Trend Sparklines',
    tag: 'Early Warning',
    summary:
      'Capture vital signs right at the patient bedside with instant deterioration scoring and clean monochrome visual trend lines.',
    bullets: [
      'Live NEWS2 early warning score preview as blood pressure, heart rate, respiratory rate, temperature, and SpO2 are entered',
      'Inline SVG trend sparklines for Heart Rate, SpO2, Systolic BP, and NEWS2 history',
      'Longitudinal lab result trend views inside each patient dossier (/patient/[mrn])',
      'Edit patient demographics, execute bed transfers, and process ward discharges natively',
    ],
  },
  {
    icon: Users,
    title: 'Patient Registration & Ward Admission',
    tag: 'Intake Ready',
    summary:
      'Admit incoming patients natively at reception, triage, or the ward desk so their dossier is immediately available across the whole care team.',
    bullets: [
      'Native patient registration with automatic MRN association and ward/bed assignment',
      'Prominent allergy alerts surfaced directly inside patient headers and bedside workflows',
      'Seamless jump from newly admitted record into vitals capture, orders, or clinical forms',
    ],
  },
  {
    icon: FileText,
    title: 'Offline-Capable Native Form Filler',
    tag: 'Auto-Sync Queue',
    summary:
      'Keep charting in dead zones, basements, ambulances, and rural outreach clinics — forms save locally and sync automatically when signal returns.',
    bullets: [
      'Caches clinical form schemas directly on-device for instant opening with weak or zero connectivity',
      'Bedside dictation phrase macros speed up repetitive clinical assessment notes on phone keyboards',
      'Queues offline submissions safely on-device and auto-syncs via background hook once reconnected',
      'Same-Wi-Fi Desktop QR Handoff lets phones continue editing a form open on a PC (including radios, tables, and units) with zero internet',
    ],
  },
  {
    icon: Camera,
    title: 'Clinical Document Scanner & OCR-to-Ward',
    tag: 'Camera Pipeline',
    summary:
      'Turn paper lab slips, referral letters, prescriptions, and multi-page charts into structured digital records in seconds.',
    bullets: [
      'Capture directly via phone camera, import from photo gallery, or upload existing PDF files',
      'Multi-page auto-split separates bundled scans into individual document items',
      'Mandatory clinician review step before saving keeps data accuracy under clinical control',
      'One-tap commit pushes verified scans straight into the DMS Vault and patient eMAR',
    ],
  },
  {
    icon: CreditCard,
    title: 'Hospital Billing & Insurance Claims (RCM)',
    tag: 'Mobile Money Ready',
    summary:
      'Track hospital revenue and issue or settle patient bills from pharmacy, OPD cash desks, or administrative offices.',
    bullets: [
      'Live revenue KPIs and recent invoice tracking right on the mobile billing screen',
      'Create invoices supporting Cash, CNPS, NHIS, Mutuelle, Private Insurance, and Mobile Money',
      'Record partial or full patient payments with immediate balance updates',
      'Submit and track insurance claim adjudication statuses on the go',
    ],
  },
  {
    icon: Search,
    title: 'Unified Global Search with Offline Fallback',
    tag: 'Instant Lookup',
    summary:
      'Find any patient, completed clinical record, master template, or archived vault file from a single fast search bar.',
    bullets: [
      'Searches Patients, Clinical Records, Templates, and DMS Vault simultaneously',
      'Gracefully falls back to cached local records whenever network connectivity drops',
      'Deep-links straight to the matching patient chart, form editor, or vault item',
    ],
  },
  {
    icon: UserCheck,
    title: 'Reusable E-Signature, Multi-Campus & Ward PIN',
    tag: 'Shared Devices',
    summary:
      'Built for real hospital shift work where multiple campuses and shared ward tablets are part of everyday operations.',
    bullets: [
      'Save a reusable 1-tap touch e-signature inside your clinician profile for rapid sign-offs',
      'Multi-campus switcher automatically scopes every API request to the active facility (X-Tenant-Id)',
      'Ward PIN shift handoff lets incoming nurses or doctors switch accounts on a shared tablet in seconds',
    ],
  },
  {
    icon: Moon,
    title: 'Night-Shift Dark Mode, Biometrics & OTA Updates',
    tag: 'Field Hardened',
    summary:
      'Engineered for long hospital shifts with hardware security, reliable deep-linking, and zero-friction updates.',
    bullets: [
      'Night-shift dark theme reduces glare inside darkened wards and ICUs during night rounds',
      'Biometric device lock (Face ID / Touch ID / Fingerprint) protects patient records between bedside checks',
      'Push notification deep-linking, Apple Universal Links, Android App Links, and global crash recovery',
      'Over-the-air (OTA) updates via Expo Updates deliver clinical fixes without manual reinstalls',
    ],
  },
];

const COMPARISON_ROWS: ComparisonRow[] = [
  {
    capability: 'Offline-first local database',
    desktop: 'Full local SQLite + JSON fallback',
    mobile: 'On-device schema cache + offline queue',
    bestFor: 'Desktop for archives; Mobile for rounds',
  },
  {
    capability: '1,560+ clinical & operational forms',
    desktop: 'All bundled locally (zero internet)',
    mobile: 'Cached on-device + live sync',
    bestFor: 'Both',
  },
  {
    capability: 'Custom Form & Receipt Studio',
    desktop: 'Full builder, clone, reorder, Live Preview',
    mobile: 'View & fill Studio-created templates',
    bestFor: 'Desktop',
  },
  {
    capability: 'Thermal receipts (80mm / 58mm) & A6 / A5 / A4',
    desktop: 'Full layout + dynamic roll PDF + copies',
    mobile: 'Standard mobile preview & sharing',
    bestFor: 'Desktop',
  },
  {
    capability: 'Auto-calc billing tables (Qty × Price, Discount, Tax)',
    desktop: 'Built-in live calculations',
    mobile: 'Invoice & Mobile Money RCM console',
    bestFor: 'Desktop (items) · Mobile (RCM)',
  },
  {
    capability: 'Export PDF, Excel (.xlsx), CSV & signed JSON',
    desktop: 'All 4 formats offline',
    mobile: 'Cloud PDF / link share',
    bestFor: 'Desktop',
  },
  {
    capability: 'Shared Folder (@username print & return tasks)',
    desktop: 'Full desk routing, copies, return loop & toasts',
    mobile: 'QR continuation & notifications',
    bestFor: 'Desktop',
  },
  {
    capability: 'PC ↔ PC encrypted LAN sync (no internet)',
    desktop: 'AES-256-GCM + HMAC-SHA256 + 6-digit pair',
    mobile: 'Scan Desktop QR on same Wi-Fi',
    bestFor: 'Desktop hub',
  },
  {
    capability: 'Ed25519 digital seals & SHA-256 audit chain',
    desktop: 'Signs, embeds QR & verifies offline',
    mobile: 'Verifies QR & syncs to server audit',
    bestFor: 'Desktop (offline) · Both (online)',
  },
  {
    capability: '5-Tab Inpatient Care Hub (Beds, SBAR, eMAR, Triage, CPOE)',
    desktop: 'Via Web Workspace when online',
    mobile: 'Native 5-tab bedside console',
    bestFor: 'Mobile',
  },
  {
    capability: 'Bedside vitals, live NEWS2 & SVG sparklines',
    desktop: 'Form entry + charts when online',
    mobile: 'Native bedside capture & sparklines',
    bestFor: 'Mobile',
  },
  {
    capability: 'Camera document scanner & OCR-to-Ward',
    desktop: 'File upload / shared drop',
    mobile: 'Native camera + auto-split + OCR commit',
    bestFor: 'Mobile',
  },
  {
    capability: 'Electronic signatures',
    desktop: 'Name stamp, canvas draw & image upload',
    mobile: 'Saved 1-tap reusable touch signature',
    bestFor: 'Both',
  },
  {
    capability: 'Staff login, roles & PIN switching',
    desktop: '18 roles, scrypt PIN, admin reset/delete',
    mobile: 'Biometric lock + Ward PIN shift handoff',
    bestFor: 'Both',
  },
  {
    capability: 'Dark mode for night rounds',
    desktop: 'Flat light clinical high-contrast UI',
    mobile: 'Built-in Night-Shift Dark Mode',
    bestFor: 'Mobile',
  },
  {
    capability: 'Software updates',
    desktop: 'Signed auto-updates + catalog delta sync',
    mobile: 'Expo OTA updates + store releases',
    bestFor: 'Both',
  },
];

interface PublicDownloadsViewProps {
  branding?: HospitalBranding;
  totalTemplates?: number;
  totalDepartments?: number;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
}

export function PublicDownloadsView({
  branding,
  totalTemplates = 1560,
  totalDepartments = 31,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenHospitalBook,
  onOpenRoiPortal,
}: PublicDownloadsViewProps) {
  const [activeTab, setActiveTab] = useState<DownloadsSectionTab>('all');
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [builtArtifacts, setBuiltArtifacts] = useState<BuiltReleaseArtifact[]>([]);
  const [checksumsUrl, setChecksumsUrl] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/v1/desktop/releases')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            artifacts?: BuiltReleaseArtifact[];
            checksumsUrl?: string | null;
          } | null,
        ) => {
          if (data?.artifacts) setBuiltArtifacts(data.artifacts);
          if (data?.checksumsUrl) setChecksumsUrl(data.checksumsUrl);
        },
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Desktop & Mobile App Downloads — OPES CDMS';
    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute('content') ?? null;
    if (metaDesc) {
      metaDesc.setAttribute(
        'content',
        `Download OPES CDMS Desktop v${DESKTOP_VERSION} (Windows, macOS, Linux, offline SQLite, Document Studio, LAN sync) and OPES CDMS Mobile (iOS, Android, Expo, instant PWA) with full feature breakdowns.`,
      );
    }
    return () => {
      document.title = prevTitle;
      if (metaDesc && prevDesc !== null) metaDesc.setAttribute('content', prevDesc);
    };
  }, []);

  const handleInstallApp = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowInstallHelp((prev) => !prev);
  };

  const formattedTemplates = totalTemplates.toLocaleString();

  return (
    <PublicChrome
      active="downloads"
      branding={branding}
      onNavigate={onNavigate}
      onOpenLogin={onOpenLogin}
      onOpenVerify={onOpenVerify}
      onOpenHospitalBook={onOpenHospitalBook}
      onOpenRoiPortal={onOpenRoiPortal}
    >
      <div className="bg-white">
        {/* Hero */}
        <section className="border-b border-slate-200 bg-white">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-12 sm:py-16">
            <div className="max-w-3xl space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-slate-600">
                <Download className="w-3.5 h-3.5 text-slate-700" strokeWidth={1.75} />
                <span>OPES CDMS v{DESKTOP_VERSION} · Offline-First Hospital Editions</span>
              </div>
              <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-navy leading-[1.1]">
                Desktop &amp; Mobile Apps
              </h1>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                Use <strong>OPES CDMS Desktop</strong> as your offline hospital workstation, Document
                &amp; Receipt Studio, and encrypted LAN hub — and pair it with{' '}
                <strong>OPES CDMS Mobile</strong> for bedside rounds, vitals, NEWS2, document
                scanning, offline forms, and billing on the move.
              </p>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-mono text-slate-600">
                <span>{formattedTemplates}+ clinical forms</span>
                <span>{totalDepartments} departments</span>
                <span>18 staff roles</span>
                <span>Ed25519 seals &amp; SHA-256 audit</span>
                <span>Zero internet LAN sync</span>
              </div>
            </div>

            {/* Dual Download Cards */}
            <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Desktop Card */}
              <div className="border border-slate-300 rounded-md bg-white p-6 sm:p-7 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="w-11 h-11 rounded-md border border-slate-300 bg-white flex items-center justify-center shrink-0">
                      <Laptop className="w-5 h-5 text-navy" strokeWidth={1.75} />
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-slate-700 border border-slate-300 rounded px-2 py-0.5 whitespace-nowrap">
                      v{DESKTOP_VERSION} · Win / Mac / Linux
                    </span>
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-navy">OPES CDMS Desktop</h2>
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                      Full offline Electron + SQLite workstation built for doctors&apos; desks,
                      printing houses, directors, secretaries, cash desks, HR, stock rooms, and
                      medical archives. Works completely without internet and syncs across local
                      hospital Wi-Fi.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-slate-700">
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-700 shrink-0" strokeWidth={2} />
                      <span>Local SQLite database</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-700 shrink-0" strokeWidth={2} />
                      <span>Document &amp; Receipt Studio</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-700 shrink-0" strokeWidth={2} />
                      <span>80mm / 58mm / A6 / A5 / A4</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-700 shrink-0" strokeWidth={2} />
                      <span>PDF, Excel (.xlsx), CSV, JSON</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-700 shrink-0" strokeWidth={2} />
                      <span>AES-256-GCM LAN peer sync</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-700 shrink-0" strokeWidth={2} />
                      <span>Ed25519 QR seals &amp; audit</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-200">
                  {builtArtifacts.length > 0 && (
                    <div className="space-y-2 pb-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-wider text-slate-600">
                        <span>Ready-to-Install v{DESKTOP_VERSION} Binaries (Direct Download)</span>
                        {checksumsUrl && (
                          <a
                            href={checksumsUrl}
                            download="SHA256SUMS.txt"
                            className="text-navy underline underline-offset-2 normal-case font-semibold"
                          >
                            SHA256SUMS.txt
                          </a>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {builtArtifacts.map((art) => (
                          <a
                            key={art.filename}
                            href={art.downloadUrl}
                            download={art.filename}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-slate-300 bg-slate-50 hover:border-navy hover:bg-white transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-navy truncate">{art.label}</div>
                              <div className="text-[11px] font-mono text-slate-500">
                                {(art.sizeBytes / (1024 * 1024)).toFixed(1)} MB · {art.arch}
                              </div>
                            </div>
                            <Download className="w-4 h-4 text-navy shrink-0" strokeWidth={1.75} />
                          </a>
                        ))}
                      </div>
                      <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 space-y-1">
                        <div className="font-semibold text-navy">Windows SmartScreen Notice (Unsigned Local Build)</div>
                        <p className="leading-relaxed">
                          If Windows shows <span className="font-medium text-slate-900">“Windows protected your PC / Unknown publisher”</span>, verify the installer with <span className="font-mono">SHA256SUMS.txt</span>, then click <span className="font-semibold text-navy">More info → Run anyway</span> (or run <span className="font-mono">Unblock-File .\OPES-CDMS-Setup-{DESKTOP_VERSION}-x64.exe</span> in PowerShell). Hospital IT teams can sign builds with <span className="font-mono">deploy-helpers/sign-windows.ps1</span> (Azure Trusted Signing or Authenticode <span className="font-mono">.pfx</span>).
                        </p>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2.5">
                    <a
                      href="/api/v1/desktop/download"
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-navy text-white text-sm font-semibold hover:bg-navy-hover transition-colors whitespace-nowrap"
                    >
                      <Download className="w-4 h-4 text-white" strokeWidth={1.75} />
                      <span>Download Starter Kit (.zip)</span>
                    </a>
                    <a
                      href={GITHUB_RELEASES_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-slate-300 bg-white text-navy text-sm font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      <span>GitHub Releases</span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-700" strokeWidth={1.75} />
                    </a>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    <button
                      type="button"
                      onClick={() => onNavigate('/desktop')}
                      className="inline-flex items-center gap-1 font-semibold text-navy hover:underline cursor-pointer"
                    >
                      <span>Open Desktop &amp; License Hub</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-700" strokeWidth={1.75} />
                    </button>
                    <a
                      href={GITHUB_WORKFLOW_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-navy underline underline-offset-2"
                    >
                      CI Build Workflow
                    </a>
                    <span className="text-slate-400">Windows 10/11 · macOS 12+ · Linux x64</span>
                  </div>
                </div>
              </div>

              {/* Mobile Card */}
              <div className="border border-slate-300 rounded-md bg-white p-6 sm:p-7 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="w-11 h-11 rounded-md border border-slate-300 bg-white flex items-center justify-center shrink-0">
                      <Smartphone className="w-5 h-5 text-navy" strokeWidth={1.75} />
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-slate-700 border border-slate-300 rounded px-2 py-0.5 whitespace-nowrap">
                      Expo SDK 52 · iOS / Android / PWA
                    </span>
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-navy">OPES CDMS Mobile</h2>
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                      Native iOS and Android ward companion (plus zero-install instant mobile web
                      app) built for bedside rounds, vitals, NEWS2, eMAR, triage, document scanning,
                      offline forms, and billing across shared ward phones and tablets.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-slate-700">
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-700 shrink-0" strokeWidth={2} />
                      <span>5-tab Inpatient Care Hub</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-700 shrink-0" strokeWidth={2} />
                      <span>Vitals, NEWS2 &amp; sparklines</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-700 shrink-0" strokeWidth={2} />
                      <span>Camera OCR-to-Ward scanner</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-700 shrink-0" strokeWidth={2} />
                      <span>Offline form queue &amp; sync</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-700 shrink-0" strokeWidth={2} />
                      <span>Billing &amp; Mobile Money RCM</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-slate-700 shrink-0" strokeWidth={2} />
                      <span>Dark mode, Biometrics &amp; PIN</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleInstallApp()}
                      disabled={isInstalled}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-navy text-white text-sm font-semibold hover:bg-navy-hover disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-4 h-4 text-white" strokeWidth={1.75} />
                      <span>{isInstalled ? 'Installed on This Device' : 'Install App Now (PWA)'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/mobile')}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-slate-300 bg-white text-navy text-sm font-semibold hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Interactive Mobile Preview</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-700" strokeWidth={1.75} />
                    </button>
                  </div>
                  {showInstallHelp && !isInstalled && (
                    <div className="border border-slate-200 rounded-md bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
                      {isIOS
                        ? 'On iPhone / iPad Safari: tap the Share icon, then select "Add to Home Screen" to install OPES CDMS immediately with offline caching.'
                        : 'On Android Chrome / Edge / Desktop browser: open the browser menu and select "Install app" or "Add to Home screen" for a full standalone app window.'}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    <span className="font-mono">Native source: expo-app/ (EAS Build)</span>
                    <span className="text-slate-400">iOS 15+ · Android 10+ · Any modern browser</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section Filter Bar */}
        <section className="sticky top-0 z-10 border-b border-slate-200 bg-white">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-3 flex flex-wrap items-center gap-2">
            {(
              [
                {id: 'all', label: 'All Details'},
                {id: 'desktop', label: 'What Desktop Can Do'},
                {id: 'mobile', label: 'What Mobile Can Do'},
                {id: 'compare', label: 'Side-by-Side Comparison'},
              ] as Array<{id: DownloadsSectionTab; label: string}>
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-navy text-white border-navy'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400 hover:text-navy'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Detailed Desktop Features */}
        {(activeTab === 'all' || activeTab === 'desktop') && (
          <section className="border-b border-slate-200 bg-white">
            <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-14">
              <div className="max-w-3xl mb-9 space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-slate-600">
                  <Laptop className="w-3.5 h-3.5 text-slate-700" strokeWidth={1.75} />
                  <span>OPES CDMS Desktop v{DESKTOP_VERSION}</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-navy tracking-tight">
                  Everything the Desktop App Can Do
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  Built for reliable, full-day hospital workstation operations — whether you have
                  fiber internet, spotty mobile data, or an air-gapped local LAN.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {DESKTOP_FEATURES.map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <article
                      key={feat.title}
                      className="border border-slate-200 rounded-md bg-white p-5 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="w-9 h-9 rounded-md border border-slate-200 bg-white flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-slate-700" strokeWidth={1.75} />
                        </div>
                        <span className="text-[10.5px] font-mono font-semibold text-slate-600 border border-slate-200 rounded px-1.5 py-0.5 whitespace-nowrap">
                          {feat.tag}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-navy leading-snug">{feat.title}</h3>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {feat.summary}
                      </p>
                      <ul className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-700 leading-relaxed">
                        {feat.bullets.map((b) => (
                          <li key={b} className="flex items-start gap-2">
                            <Check
                              className="w-3.5 h-3.5 text-slate-700 shrink-0 mt-0.5"
                              strokeWidth={2}
                            />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Detailed Mobile Features */}
        {(activeTab === 'all' || activeTab === 'mobile') && (
          <section className="border-b border-slate-200 bg-slate-50/60">
            <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-14">
              <div className="max-w-3xl mb-9 space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-slate-600">
                  <Smartphone className="w-3.5 h-3.5 text-slate-700" strokeWidth={1.75} />
                  <span>OPES CDMS Mobile · Expo SDK 52 (iOS &amp; Android)</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-navy tracking-tight">
                  Everything the Mobile App Can Do
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  Built for doctors, nurses, triage officers, pharmacists, and ward staff moving
                  between beds, clinics, labs, and campuses on phones or shared ward tablets.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {MOBILE_FEATURES.map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <article
                      key={feat.title}
                      className="border border-slate-200 rounded-md bg-white p-5 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="w-9 h-9 rounded-md border border-slate-200 bg-white flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-slate-700" strokeWidth={1.75} />
                        </div>
                        <span className="text-[10.5px] font-mono font-semibold text-slate-600 border border-slate-200 rounded px-1.5 py-0.5 whitespace-nowrap">
                          {feat.tag}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-navy leading-snug">{feat.title}</h3>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {feat.summary}
                      </p>
                      <ul className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-700 leading-relaxed">
                        {feat.bullets.map((b) => (
                          <li key={b} className="flex items-start gap-2">
                            <Check
                              className="w-3.5 h-3.5 text-slate-700 shrink-0 mt-0.5"
                              strokeWidth={2}
                            />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Side-by-Side Comparison Matrix */}
        {(activeTab === 'all' || activeTab === 'compare') && (
          <section className="border-b border-slate-200 bg-white">
            <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-14">
              <div className="max-w-3xl mb-8 space-y-2">
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-navy tracking-tight">
                  Desktop vs. Mobile Feature Comparison
                </h2>
                <p className="text-sm sm:text-base text-slate-600">
                  Both apps connect directly to <span className="font-mono text-navy">opescdms.com</span>{' '}
                  and share the same clinical templates, roles, and audit model — each optimized for
                  its physical setting.
                </p>
              </div>

              <div className="border border-slate-200 rounded-md overflow-x-auto bg-white">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-mono uppercase tracking-wider text-slate-600">
                      <th className="py-3 px-4 font-semibold">Capability</th>
                      <th className="py-3 px-4 font-semibold">Desktop App (v{DESKTOP_VERSION})</th>
                      <th className="py-3 px-4 font-semibold">Mobile App (iOS / Android)</th>
                      <th className="py-3 px-4 font-semibold">Recommended For</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
                    {COMPARISON_ROWS.map((row) => (
                      <tr key={row.capability} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-semibold text-navy">{row.capability}</td>
                        <td className="py-3 px-4 text-slate-700">{row.desktop}</td>
                        <td className="py-3 px-4 text-slate-700">{row.mobile}</td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {row.bestFor}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* How Desktop & Mobile Work Together */}
        <section className="border-b border-slate-200 bg-slate-50/60">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-14 space-y-8">
            <div className="max-w-3xl space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-navy tracking-tight">
                How Desktop &amp; Mobile Work Together in Your Hospital
              </h2>
              <p className="text-sm sm:text-base text-slate-600">
                Real daily workflows designed for mixed-connectivity facilities across clinical and
                administrative teams.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  icon: Printer,
                  step: 'Workflow 01',
                  title: 'Director → Secretary Print & Return',
                  desc: 'On Desktop, a Director opens any finalized memo or order, chooses @sec.marie, sets "Print & Bring Copy · 3 copies · A4 · Urgent", and sends it over encrypted local Wi-Fi. The Secretary sees a live toast alert, prints 3 copies straight from the queue, and clicks Return to confirm delivery.',
                },
                {
                  icon: QrCode,
                  step: 'Workflow 02',
                  title: 'Workstation → Mobile QR Handoff',
                  desc: 'Start an intake form, checklist, or clinical note on Desktop and click Continue on Mobile (QR). Scan the 20-minute private-LAN QR code with any phone or tablet on the same hospital Wi-Fi — finish entering fields, radios, or tables at the bedside and save straight back to SQLite live.',
                },
                {
                  icon: FolderSync,
                  step: 'Workflow 03',
                  title: 'Offline Ward → Archive & Cloud Sync',
                  desc: 'Nurses chart vitals, NEWS2 scores, and offline forms on Mobile during rounds, while cashiers issue 80mm thermal receipts and archive Excel registers on Desktop. Both reconnect automatically to opescdms.com for central backup, audit integrity, and cross-campus continuity.',
                },
              ].map((wf) => {
                const Icon = wf.icon;
                return (
                  <div
                    key={wf.step}
                    className="border border-slate-200 rounded-md bg-white p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <Icon className="w-5 h-5 text-slate-700" strokeWidth={1.75} />
                      <span className="text-[11px] font-mono text-slate-500">{wf.step}</span>
                    </div>
                    <h3 className="text-base font-bold text-navy">{wf.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{wf.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* System Requirements, IT Native Build Notes & Security */}
        <section className="bg-white">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-10 py-14 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="border border-slate-200 rounded-md p-6 space-y-4">
              <div className="flex items-center gap-2 text-navy font-bold text-base">
                <Lock className="w-4 h-4 text-slate-700" strokeWidth={1.75} />
                <span>System Requirements &amp; Security Specs</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-700 leading-relaxed">
                <div className="space-y-1.5">
                  <div className="font-semibold text-navy">Desktop Workstations</div>
                  <p>Windows 10 / 11 (64-bit), macOS 12+, or Linux x64 (AppImage / .deb).</p>
                  <p>4 GB RAM minimum, 400 MB free disk space for app + local SQLite + catalog.</p>
                  <p>LAN ports: UDP 41234 (discovery) · TCP 47821 (AES-256-GCM sync &amp; QR handoff).</p>
                </div>
                <div className="space-y-1.5">
                  <div className="font-semibold text-navy">Mobile Phones &amp; Tablets</div>
                  <p>iOS 15+ (iPhone / iPad) or Android 10+ for native Expo EAS builds.</p>
                  <p>Instant PWA works in Safari, Chrome, and Edge with zero store download.</p>
                  <p>Biometric unlock, TLS transport, Ward PIN shift switching, and X-Tenant-Id campus scoping.</p>
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigate('/security')}
                  className="font-semibold text-navy hover:underline cursor-pointer"
                >
                  Security &amp; Compliance →
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/desktop')}
                  className="font-semibold text-navy hover:underline cursor-pointer"
                >
                  1-Year Desktop Licensing →
                </button>
                <button
                  type="button"
                  onClick={onOpenVerify}
                  className="font-semibold text-navy hover:underline cursor-pointer"
                >
                  Verify a Printed QR Seal →
                </button>
              </div>
            </div>

            <div className="border border-slate-200 rounded-md p-6 space-y-4">
              <div className="flex items-center gap-2 text-navy font-bold text-base">
                <Terminal className="w-4 h-4 text-slate-700" strokeWidth={1.75} />
                <span>For Hospital IT Teams: Build Native Mobile Binaries</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Alongside the instant browser PWA, the full Expo SDK 52 native project lives in{' '}
                <span className="font-mono text-navy">expo-app/</span>, pre-configured for{' '}
                <span className="font-mono text-navy">https://opescdms.com</span> with OTA updates:
              </p>
              <pre className="border border-slate-200 rounded bg-slate-50 p-3.5 text-[11px] font-mono text-slate-800 overflow-x-auto leading-relaxed">
{`cd expo-app && npm install
npx eas build --platform android --profile production
npx eas build --platform ios --profile production
npx eas update --branch production --message "Ward release"`}
              </pre>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <KeyRound className="w-3.5 h-3.5 text-slate-700 shrink-0" strokeWidth={1.75} />
                <span>
                  Set <code className="font-mono text-navy">APPLE_TEAM_ID</code> and{' '}
                  <code className="font-mono text-navy">ANDROID_APP_SHA256_CERT_FINGERPRINT</code>{' '}
                  on the server to activate Universal Links &amp; App Links automatically.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/contact')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-700" strokeWidth={1.75} />
                  <span>Need help deploying to your hospital? Contact OPES Health Systems →</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </PublicChrome>
  );
}
