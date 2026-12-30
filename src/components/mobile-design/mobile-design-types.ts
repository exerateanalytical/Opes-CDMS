/**
 * @module components/mobile-design/mobile-design-types
 *
 * Canonical screen registry, role bottom-bar configurations, campus options,
 * typography scale, and touch target standards for the OPES CDMS native mobile
 * app design showcase (/mobile-design).
 */
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  BookText,
  Briefcase,
  Building2,
  CheckSquare,
  ClipboardList,
  Code2,
  Compass,
  CreditCard,
  Database,
  Download,
  FileCode2,
  FileDiff,
  FilePlus2,
  FileSearch,
  FileSignature,
  FileStack,
  FileText,
  FileArchive,
  FlaskConical,
  FolderOpen,
  Globe,
  History,
  Home,
  Image as ImageIcon,
  Inbox,
  KeyRound,
  Languages,
  Layers,
  LayoutTemplate,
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
  ScanLine,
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
} from 'lucide-react';

export type DeviceKey = 'se' | 'standard' | 'pro';
export type MobileRoleMode = 'clinician' | 'admin' | 'ops' | 'public';

export type PageGroupKey = 'workspace' | 'ops' | 'public' | 'sheets';

export type ScreenKey =
  // Core Workspace (14)
  | 'home'
  | 'how-to'
  | 'forms'
  | 'editor'
  | 'patients'
  | 'queue'
  | 'records'
  | 'dms-vault'
  | 'intake-queue'
  | 'packets'
  | 'studio'
  | 'hospital-book'
  | 'register-ledgers'
  | 'offline-sync'
  | 'ocr-scan'
  | 'ota-updates'
  // Auth, Ops & Governance (20)
  | 'login'
  | 'ops-hub'
  | 'rcm-billing'
  | 'vendors'
  | 'enterprise-dms'
  | 'enterprise-suite'
  | 'research-suite'
  | 'analytics'
  | 'audit'
  | 'verify'
  | 'verify-pki'
  | 'branding'
  | 'seal-studio'
  | 'account'
  | 'admin-panel'
  | 'admin-charts'
  | 'admin-cms'
  | 'admin-cpanel'
  | 'admin-inbox'
  | 'admin-audit'
  // Public Portal & External Flows (22)
  | 'public'
  | 'directory'
  | 'form-detail'
  | 'certificates'
  | 'departments'
  | 'categories'
  | 'docs'
  | 'pricing'
  | 'blog'
  | 'api'
  | 'patient-portal'
  | 'get-started'
  | 'what-is'
  | 'color-coding'
  | 'lab-ranges'
  | 'public-research'
  | 'roi-portal'
  | 'sign-envelope'
  | 'public-intake'
  | 'shared-doc'
  | 'embed-host'
  | 'company-legal'
  // Clinical Editor, Capture & Modal Sheets (23)
  | 'launcher'
  | 'requisition'
  | 'cosign'
  | 'pin-switch'
  | 'command-palette'
  | 'voice-dictation'
  | 'safety-hud'
  | 'terminology'
  | 'macros'
  | 'bilingual-pair'
  | 'signature-pad'
  | 'pdf-studio'
  | 'form-preview'
  | 'qr-verify-modal'
  | 'version-diff'
  | 'collab-drawer'
  | 'delivery'
  | 'lifecycle-action'
  | 'suggestions'
  | 'import-doc'
  | 'csv-import'
  | 'thermal-label'
  | 'dicom-study'
  | 'pwa-install';

export interface ScreenMeta {
  key: ScreenKey;
  label: string;
  short: string;
  group: PageGroupKey;
  icon: typeof Home;
  headerTitle: string;
  isPublic?: boolean;
  isSheet?: boolean;
}

export const DEVICES: Array<{
  key: DeviceKey;
  label: string;
  width: number;
  height: number;
  note: string;
}> = [
  {key: 'se', label: 'SE · 375', width: 375, height: 667, note: 'Compact 4.7"'},
  {key: 'standard', label: 'Standard · 390', width: 390, height: 780, note: 'Standard 6.1"'},
  {key: 'pro', label: 'Large · 430', width: 430, height: 820, note: 'Pro Max 6.7"'},
];

export const CAMPUS_OPTIONS: Array<{id: string; name: string; city: string}> = [
  {id: 'all', name: 'All Campuses', city: '3 sites'},
  {id: 'main', name: 'Main Teaching Hospital', city: 'Central'},
  {id: 'west', name: 'West Wing Specialty', city: 'West'},
  {id: 'annex', name: 'Outpatient Annex', city: 'North'},
];

export const ALL_SCREENS: ScreenMeta[] = [
  // Core Workspace — Home & How-To pinned at top (14)
  {key: 'home', label: 'Home', short: 'Home', group: 'workspace', icon: Home, headerTitle: 'Home'},
  {key: 'ocr-scan', label: 'Scan Results → Ward (OCR)', short: 'Scan OCR', group: 'workspace', icon: ScanText, headerTitle: 'Scan to Ward'},
  {key: 'ota-updates', label: 'Expo OTA Auto-Updates', short: 'OTA', group: 'workspace', icon: RefreshCw, headerTitle: 'OTA Updates'},
  {key: 'how-to', label: 'How-To Playbooks', short: 'How-To', group: 'workspace', icon: Compass, headerTitle: 'How-To Playbooks'},
  {key: 'forms', label: 'Clinical Forms Catalog', short: 'Forms', group: 'workspace', icon: ClipboardList, headerTitle: 'Forms'},
  {key: 'editor', label: 'Form Editor', short: 'Editor', group: 'workspace', icon: FileText, headerTitle: 'Clinical Note'},
  {key: 'patients', label: 'Patient Directory', short: 'Patients', group: 'workspace', icon: Users, headerTitle: 'Patients'},
  {key: 'queue', label: 'Review Queue', short: 'Queue', group: 'workspace', icon: CheckSquare, headerTitle: 'Review Queue'},
  {key: 'records', label: 'Clinical Records', short: 'Records', group: 'workspace', icon: FolderOpen, headerTitle: 'Records'},
  {key: 'dms-vault', label: 'DMS File Vault', short: 'DMS Vault', group: 'workspace', icon: FileArchive, headerTitle: 'DMS Vault'},
  {key: 'intake-queue', label: 'QR Intake Queue', short: 'QR Intake', group: 'workspace', icon: QrCode, headerTitle: 'QR Intake'},
  {key: 'packets', label: 'Visit Packets', short: 'Packets', group: 'workspace', icon: FileStack, headerTitle: 'Visit Packets'},
  {key: 'studio', label: 'Form Studio', short: 'Studio', group: 'workspace', icon: LayoutTemplate, headerTitle: 'Form Studio'},
  {key: 'hospital-book', label: 'Hospital Book', short: 'Book', group: 'workspace', icon: BookText, headerTitle: 'Hospital Book'},
  {key: 'register-ledgers', label: 'Register Ledgers & Reports', short: 'Ledgers', group: 'workspace', icon: Database, headerTitle: 'Ledgers'},
  {key: 'offline-sync', label: 'Offline Sync & Conflicts', short: 'Offline Sync', group: 'workspace', icon: RefreshCw, headerTitle: 'Offline Sync'},

  // Auth, Ops & Governance (20)
  {key: 'login', label: 'Sign In, MFA & SSO', short: 'Sign In', group: 'ops', icon: LogIn, headerTitle: 'Sign In'},
  {key: 'ops-hub', label: 'Operations Hub', short: 'Ops Hub', group: 'ops', icon: Briefcase, headerTitle: 'Operations'},
  {key: 'rcm-billing', label: 'Billing & Claims (RCM)', short: 'Billing', group: 'ops', icon: CreditCard, headerTitle: 'Billing (RCM)'},
  {key: 'vendors', label: 'Vendor Contracts', short: 'Vendors', group: 'ops', icon: FileSignature, headerTitle: 'Vendors'},
  {key: 'enterprise-dms', label: 'HIM Governance', short: 'HIM Gov', group: 'ops', icon: Layers, headerTitle: 'HIM Governance'},
  {key: 'enterprise-suite', label: 'Enterprise Suite & SSO', short: 'SSO Suite', group: 'ops', icon: KeyRound, headerTitle: 'Enterprise Suite'},
  {key: 'research-suite', label: 'Research (EDC & eTMF)', short: 'Research', group: 'ops', icon: FlaskConical, headerTitle: 'Research Suite'},
  {key: 'analytics', label: 'Clinical Analytics', short: 'Analytics', group: 'ops', icon: BarChart3, headerTitle: 'Analytics'},
  {key: 'audit', label: 'Audit Trail', short: 'Audit', group: 'ops', icon: History, headerTitle: 'Audit Trail'},
  {key: 'verify', label: 'QR Verification', short: 'Verify QR', group: 'ops', icon: ShieldCheck, headerTitle: 'Verify QR'},
  {key: 'verify-pki', label: 'PKI / X.509 Verify Tab', short: 'PKI Verify', group: 'ops', icon: FileCode2, headerTitle: 'Verify PKI'},
  {key: 'branding', label: 'Letterhead & Branding', short: 'Branding', group: 'ops', icon: Building2, headerTitle: 'Branding'},
  {key: 'seal-studio', label: 'Hospital Seal Studio', short: 'Seal Studio', group: 'ops', icon: Stamp, headerTitle: 'Seal Studio'},
  {key: 'account', label: 'Account, PIN & Scale', short: 'Account', group: 'ops', icon: UserCircle, headerTitle: 'Account'},
  {key: 'admin-panel', label: 'Admin Control Panel', short: 'Admin', group: 'ops', icon: ShieldCheck, headerTitle: 'Admin Panel'},
  {key: 'admin-charts', label: 'Admin Overview Charts', short: 'KPI Charts', group: 'ops', icon: Activity, headerTitle: 'Admin KPIs'},
  {key: 'admin-cms', label: 'Admin Content CMS', short: 'CMS', group: 'ops', icon: Newspaper, headerTitle: 'Content CMS'},
  {key: 'admin-cpanel', label: 'Admin cPanel Deep Ops', short: 'cPanel Ops', group: 'ops', icon: Settings, headerTitle: 'Platform Ops'},
  {key: 'admin-inbox', label: 'Admin Inbox & Triage', short: 'Inbox', group: 'ops', icon: Inbox, headerTitle: 'Admin Inbox'},
  {key: 'admin-audit', label: 'Admin Platform Audit', short: 'Sys Audit', group: 'ops', icon: FileSearch, headerTitle: 'Platform Audit'},

  // Public Portal & External Flows (22)
  {key: 'public', label: 'Public Home', short: 'Public', group: 'public', icon: Globe, headerTitle: 'OPES CDMS', isPublic: true},
  {key: 'directory', label: 'Forms Directory', short: 'Directory', group: 'public', icon: ClipboardList, headerTitle: 'Directory', isPublic: true},
  {key: 'form-detail', label: 'Form Detail & Fill', short: 'Form View', group: 'public', icon: FileText, headerTitle: 'Form Detail', isPublic: true},
  {key: 'certificates', label: 'Certificates Directory', short: 'Certs', group: 'public', icon: Award, headerTitle: 'Certificates', isPublic: true},
  {key: 'departments', label: 'Departments (31)', short: 'Depts', group: 'public', icon: Building2, headerTitle: 'Departments', isPublic: true},
  {key: 'categories', label: 'Form Categories (75)', short: 'Categories', group: 'public', icon: Layers, headerTitle: 'Categories', isPublic: true},
  {key: 'docs', label: 'Documentation (13 Ch.)', short: 'Docs', group: 'public', icon: BookOpen, headerTitle: 'Documentation', isPublic: true},
  {key: 'pricing', label: 'Plans & Pricing', short: 'Pricing', group: 'public', icon: CreditCard, headerTitle: 'Pricing', isPublic: true},
  {key: 'blog', label: 'Blog & Guides', short: 'Blog', group: 'public', icon: Newspaper, headerTitle: 'Blog & Guides', isPublic: true},
  {key: 'api', label: 'EMR / IHIS Forms API', short: 'API', group: 'public', icon: Code2, headerTitle: 'Forms API', isPublic: true},
  {key: 'patient-portal', label: 'Patient Health Portal', short: 'Portal', group: 'public', icon: UserCircle, headerTitle: 'Patient Portal', isPublic: true},
  {key: 'get-started', label: 'Get Started / Launch', short: 'Launch', group: 'public', icon: Rocket, headerTitle: 'Get Started', isPublic: true},
  {key: 'what-is', label: 'What Is OPES CDMS?', short: 'Overview', group: 'public', icon: Sparkles, headerTitle: 'About OPES', isPublic: true},
  {key: 'color-coding', label: 'Clinical Color Coding', short: 'Color Guide', group: 'public', icon: Palette, headerTitle: 'Color Coding', isPublic: true},
  {key: 'lab-ranges', label: 'Proposed Lab Ranges', short: 'Lab Ranges', group: 'public', icon: FlaskConical, headerTitle: 'Lab Ranges', isPublic: true},
  {key: 'public-research', label: 'Public Research Overview', short: 'Research Info', group: 'public', icon: FlaskConical, headerTitle: 'Research Suite', isPublic: true},
  {key: 'roi-portal', label: 'Patient Records (ROI)', short: 'ROI Portal', group: 'public', icon: FilePlus2, headerTitle: 'Records Request', isPublic: true},
  {key: 'sign-envelope', label: 'External E-Sign Envelope', short: 'E-Sign', group: 'public', icon: PenTool, headerTitle: 'Sign Document', isPublic: true},
  {key: 'public-intake', label: 'Public QR Intake Portal', short: 'Intake Link', group: 'public', icon: QrCode, headerTitle: 'Patient Intake', isPublic: true},
  {key: 'shared-doc', label: 'Shared Document Link', short: 'Shared Doc', group: 'public', icon: Share2, headerTitle: 'Shared Record', isPublic: true},
  {key: 'embed-host', label: 'Embeddable Form Host', short: 'Embed', group: 'public', icon: Code2, headerTitle: 'Embedded Form', isPublic: true},
  {key: 'company-legal', label: 'About, Contact, FAQ & Legal', short: 'Info & Legal', group: 'public', icon: ShieldCheck, headerTitle: 'Info & Legal', isPublic: true},

  // Clinical Editor, Capture & Modal Sheets (24)
  {key: 'launcher', label: 'Patient-to-Chart Sheet', short: 'Launcher', group: 'sheets', icon: Search, headerTitle: 'Home', isSheet: true},
  {key: 'requisition', label: 'Batch Requisition Sheet', short: 'Requisition', group: 'sheets', icon: ScanLine, headerTitle: 'Review Queue', isSheet: true},
  {key: 'cosign', label: 'Bulk Co-Sign Sheet', short: 'Co-Sign', group: 'sheets', icon: Lock, headerTitle: 'Review Queue', isSheet: true},
  {key: 'pin-switch', label: 'Ward PIN Switcher', short: 'PIN Switch', group: 'sheets', icon: KeyRound, headerTitle: 'Account', isSheet: true},
  {key: 'command-palette', label: 'Command Palette (Ctrl+K)', short: 'Palette', group: 'sheets', icon: Terminal, headerTitle: 'Home', isSheet: true},
  {key: 'voice-dictation', label: 'Bedside Voice Dictation', short: 'Voice Bar', group: 'sheets', icon: Mic, headerTitle: 'Clinical Note', isSheet: true},
  {key: 'safety-hud', label: 'Clinical Safety HUD', short: 'Safety HUD', group: 'sheets', icon: ShieldAlert, headerTitle: 'Clinical Note', isSheet: true},
  {key: 'terminology', label: 'ICD / LOINC / SNOMED', short: 'Terminology', group: 'sheets', icon: BookText, headerTitle: 'Clinical Note', isSheet: true},
  {key: 'macros', label: 'Macro / Snippet Picker', short: 'Macros', group: 'sheets', icon: FileCode2, headerTitle: 'Clinical Note', isSheet: true},
  {key: 'bilingual-pair', label: 'Bilingual Language Pair', short: 'Bilingual', group: 'sheets', icon: Languages, headerTitle: 'Clinical Note', isSheet: true},
  {key: 'signature-pad', label: 'Signature Pad Sheet', short: 'Signature', group: 'sheets', icon: PenTool, headerTitle: 'Clinical Note', isSheet: true},
  {key: 'pdf-studio', label: 'PDF Studio & Print Sheet', short: 'PDF Studio', group: 'sheets', icon: Printer, headerTitle: 'Records', isSheet: true},
  {key: 'form-preview', label: 'Form Preview Sheet', short: 'Preview', group: 'sheets', icon: FileSearch, headerTitle: 'Forms', isSheet: true},
  {key: 'qr-verify-modal', label: 'Document QR Verify Sheet', short: 'Doc QR', group: 'sheets', icon: QrCode, headerTitle: 'Records', isSheet: true},
  {key: 'version-diff', label: 'Version Diff Comparison', short: 'Diff View', group: 'sheets', icon: FileDiff, headerTitle: 'Records', isSheet: true},
  {key: 'collab-drawer', label: 'Collaboration & Comments', short: 'Comments', group: 'sheets', icon: MessageSquare, headerTitle: 'Clinical Note', isSheet: true},
  {key: 'delivery', label: 'Document Delivery / Send', short: 'Send Doc', group: 'sheets', icon: Send, headerTitle: 'Records', isSheet: true},
  {key: 'lifecycle-action', label: 'Void / Amend / Hold Sheet', short: 'Lifecycle', group: 'sheets', icon: Lock, headerTitle: 'Records', isSheet: true},
  {key: 'suggestions', label: 'Form & Field Suggestions', short: 'Suggest', group: 'sheets', icon: Lightbulb, headerTitle: 'Forms', isSheet: true},
  {key: 'import-doc', label: 'Import Document Sheet', short: 'Import Doc', group: 'sheets', icon: Upload, headerTitle: 'Records', isSheet: true},
  {key: 'csv-import', label: 'CSV Bulk Import Sheet', short: 'CSV Import', group: 'sheets', icon: Download, headerTitle: 'Patients', isSheet: true},
  {key: 'thermal-label', label: 'Thermal / ZPL Label Sheet', short: 'ZPL Label', group: 'sheets', icon: Tag, headerTitle: 'Clinical Note', isSheet: true},
  {key: 'dicom-study', label: 'DICOM Study Viewer Sheet', short: 'DICOM', group: 'sheets', icon: ImageIcon, headerTitle: 'Clinical Note', isSheet: true},
  {key: 'pwa-install', label: 'Install App (PWA) Prompt', short: 'Install App', group: 'sheets', icon: Smartphone, headerTitle: 'Home', isSheet: true},
];

export const GROUP_META: Array<{key: PageGroupKey; label: string}> = [
  {key: 'workspace', label: 'Workspace'},
  {key: 'ops', label: 'Auth, Ops & Admin'},
  {key: 'public', label: 'Public Portal'},
  {key: 'sheets', label: 'Editor & Modal Sheets'},
];

export const ROLE_TABS: Array<{key: MobileRoleMode; label: string}> = [
  {key: 'clinician', label: 'Clinician'},
  {key: 'admin', label: 'Admin'},
  {key: 'ops', label: 'Operations'},
  {key: 'public', label: 'Public'},
];

export const TYPE_SPECS = [
  {token: 'Tab caption', size: '11px', line: '1.15', usage: 'Bottom navigation labels & compact badges'},
  {token: 'xs · Metadata', size: '12px', line: '1.35', usage: 'MRNs, timestamps, UIDs, audit hints'},
  {token: 'sm · Secondary', size: '14px', line: '1.42', usage: 'Subtitles, buttons, list descriptions'},
  {token: 'base · Body & Inputs', size: '16px', line: '1.50', usage: 'Prevents iOS Safari tap auto-zoom'},
  {token: 'lg · Card Heading', size: '18px', line: '1.35', usage: 'Section headings'},
  {token: 'xl · Sheet Title', size: '20px', line: '1.28', usage: 'Bottom sheet & drawer headings'},
  {token: '2xl · Page Title', size: '24px', line: '1.22', usage: 'Top-level screen headlines'},
];

export const TOUCH_SPECS = [
  {control: 'Header icons (375px)', size: '32–36 px', detail: 'Menu/Back, Scan QR, Search, Language, Bell, Profile'},
  {control: 'Drawer navigation rows', size: '44 px min', detail: 'Home & How-To pinned at top + campus switcher'},
  {control: 'List & launcher rows', size: '48 px min', detail: 'Patients, records, forms, audit & register items'},
  {control: 'Bottom navigation tabs', size: '58 px bar', detail: 'Role-aware 4 tabs (Clinician / Admin / Ops / Public)'},
  {control: 'Home quick buttons', size: '112 px height', detail: 'Strict 4-button 2×2 grid in thumb zone'},
  {control: 'Sheet sticky CTAs', size: '44 px height', detail: 'Full-width with Home Indicator safe-area clearance'},
];

export const DRAWER_GROUPS: Array<{label: string; keys: ScreenKey[]}> = [
  {
    label: 'Pinned',
    keys: ['home', 'ocr-scan', 'how-to'],
  },
  {
    label: 'Workspace',
    keys: [
      'forms',
      'editor',
      'patients',
      'queue',
      'records',
      'dms-vault',
      'intake-queue',
      'packets',
      'studio',
      'hospital-book',
      'register-ledgers',
      'offline-sync',
      'ota-updates',
    ],
  },
  {
    label: 'Auth, Ops & Governance',
    keys: [
      'login',
      'ops-hub',
      'rcm-billing',
      'vendors',
      'enterprise-dms',
      'enterprise-suite',
      'research-suite',
      'analytics',
      'audit',
      'verify',
      'verify-pki',
      'branding',
      'seal-studio',
      'account',
      'admin-panel',
      'admin-charts',
      'admin-cms',
      'admin-cpanel',
      'admin-inbox',
      'admin-audit',
    ],
  },
  {
    label: 'Public Portal & External',
    keys: [
      'public',
      'directory',
      'form-detail',
      'certificates',
      'departments',
      'categories',
      'docs',
      'pricing',
      'blog',
      'api',
      'patient-portal',
      'get-started',
      'what-is',
      'color-coding',
      'lab-ranges',
      'public-research',
      'roi-portal',
      'sign-envelope',
      'public-intake',
      'shared-doc',
      'embed-host',
      'company-legal',
    ],
  },
  {
    label: 'Editor & Modal Sheets',
    keys: [
      'launcher',
      'requisition',
      'cosign',
      'pin-switch',
      'command-palette',
      'voice-dictation',
      'safety-hud',
      'terminology',
      'macros',
      'bilingual-pair',
      'signature-pad',
      'pdf-studio',
      'form-preview',
      'qr-verify-modal',
      'version-diff',
      'collab-drawer',
      'delivery',
      'lifecycle-action',
      'suggestions',
      'import-doc',
      'csv-import',
      'thermal-label',
      'dicom-study',
      'pwa-install',
    ],
  },
];
