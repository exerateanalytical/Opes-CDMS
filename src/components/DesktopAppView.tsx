/**
 * @module components/DesktopAppView
 *
 * OPES CDMS Desktop Edition Hub — Powered by OPES Health Systems.
 * Provides:
 * 1. Overview & live v1.0.5 `.zip` bundle & native installer downloads (1,560+ forms, Electron, SQLite, LAN peer hub)
 * 2. Hospital Online Onboarding (instant `.opeslic` + LAN pairing code) & Offline 7-Day Guide
 * 3. Desktop Layout, Branding, Color System & Native OS Features blueprint
 * 4. Same-Network (LAN) Offline Collaboration for Desktop ↔ Desktop & Mobile ↔ Desktop
 * 5. 1-Year Ed25519 License Manager (admin), certificate verifier & OPES Health Systems Contact
 */
import {useCallback, useEffect, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileKey2,
  Globe,
  KeyRound,
  Laptop,
  Mail,
  MapPin,
  MonitorDown,
  Phone,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wifi,
} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall.ts';
import {apiFetch} from '../lib/api.ts';
import {AppSplashScreen} from './AppSplashScreen.tsx';
import {DesktopFleetControlPanel} from './DesktopFleetControlPanel.tsx';
import {OpesBrandLockup} from './OpesBrandMark.tsx';

type DesktopTab = 'overview' | 'fleet' | 'onboarding' | 'layout' | 'lan' | 'licenses';

interface PublicKeyInfo {
  keyId: string;
  algorithm: string;
  authority: string;
  desktopVersion: string;
  syncEndpoint: string;
  defaultValidityDays: number;
  graceMode: string;
  publicKeyPem: string;
}

interface IssuedLicenseItem {
  id: number;
  licenseId: string;
  keyId: string;
  organizationName: string;
  licensedToEmail: string;
  maxSeats: number;
  deviceFingerprint: string;
  syncEndpoint: string;
  status: string;
  revokedReason: string;
  issuedAt: string;
  expiresAt: string;
  certificate: Record<string, unknown>;
}

interface VerifyVerdict {
  valid: boolean;
  readOnlyAllowed: boolean;
  status: string;
  daysRemaining: number | null;
  message: string;
  license?: {
    licenseId: string;
    organizationName: string;
    maxSeats: number;
    expiresAt: string;
    syncEndpoint: string;
  };
}

interface OnboardResult {
  verificationMode: string;
  syncRequiredWithinDays: number;
  syncEndpoint: string;
  hospital: {name: string; adminName: string; adminEmail: string; workstations: number};
  lanCollaboration: {
    enabled: boolean;
    discoveryPort: number;
    syncPort: number;
    pairingCode: string;
    qrPayload: string;
  };
  license: {licenseId: string; validityDays: number; maxSeats: number; expiresAt: string};
  certificate: Record<string, unknown>;
}

interface DesktopAppViewProps {
  standalone?: boolean;
  isAdmin?: boolean;
  onBack?: () => void;
  onOpenLogin?: () => void;
  totalTemplates?: number;
  totalDepartments?: number;
}

function downloadJsonFile(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const OPES_CONTACT = {
  company: 'OPES Health Systems',
  email: 'contact@opeshealthsystems.com',
  phone: '+237 670 41 62 38',
  address: 'Bonamousadi, Douala, Cameroon',
  website: 'https://opeshealthsystems.com',
  syncPortal: 'https://opescdms.com',
};

const TABS: Array<{id: DesktopTab; label: string}> = [
  {id: 'overview', label: 'Overview & Download'},
  {id: 'fleet', label: 'Installed Workstations & Access Control'},
  {id: 'onboarding', label: 'Onboarding & 7-Day Sync'},
  {id: 'layout', label: 'Layout & Native Features'},
  {id: 'lan', label: 'LAN Collaboration'},
  {id: 'licenses', label: 'Licenses & About'},
];

export function DesktopAppView({
  standalone = false,
  isAdmin = false,
  onBack,
  onOpenLogin,
  totalTemplates = 1560,
  totalDepartments = 31,
}: DesktopAppViewProps) {
  const [activeTab, setActiveTab] = useState<DesktopTab>('overview');
  const [keyInfo, setKeyInfo] = useState<PublicKeyInfo | null>(null);
  const [licenses, setLicenses] = useState<IssuedLicenseItem[]>([]);
  const [loadingLicenses, setLoadingLicenses] = useState(false);
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [replaySplash, setReplaySplash] = useState(false);

  // Hospital Online Onboarding state
  const [obHospital, setObHospital] = useState('');
  const [obCategory, setObCategory] = useState('General Hospital');
  const [obCountry, setObCountry] = useState('Cameroon');
  const [obAdminName, setObAdminName] = useState('');
  const [obAdminEmail, setObAdminEmail] = useState('');
  const [obWorkstations, setObWorkstations] = useState('10');
  const [obLanEnabled, setObLanEnabled] = useState(true);
  const [onboardingBusy, setOnboardingBusy] = useState(false);
  const [onboardError, setOnboardError] = useState<string | null>(null);
  const [onboardResult, setOnboardResult] = useState<OnboardResult | null>(null);

  // Admin license issuance form
  const [orgName, setOrgName] = useState('');
  const [licEmail, setLicEmail] = useState('');
  const [maxSeats, setMaxSeats] = useState('10');
  const [deviceFp, setDeviceFp] = useState('');
  const [validityDays, setValidityDays] = useState('365');
  const [issuing, setIssuing] = useState(false);
  const [issueFeedback, setIssueFeedback] = useState<{ok: boolean; text: string} | null>(null);

  // Public certificate verification form
  const [verifyInput, setVerifyInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyVerdict | null>(null);

  // Live compiled release binaries served from /api/v1/desktop/releases
  const [releaseArtifacts, setReleaseArtifacts] = useState<
    Array<{
      filename: string;
      label: string;
      platform: 'windows' | 'macos' | 'linux';
      arch: string;
      sizeBytes: number;
      downloadUrl: string;
      sha256: string | null;
    }>
  >([]);
  const [releaseChecksumsUrl, setReleaseChecksumsUrl] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/v1/desktop/public-key')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PublicKeyInfo | null) => {
        if (data) setKeyInfo(data);
      })
      .catch(() => {});
    fetch('/api/v1/desktop/releases')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            artifacts?: Array<{
              filename: string;
              label: string;
              platform: 'windows' | 'macos' | 'linux';
              arch: string;
              sizeBytes: number;
              downloadUrl: string;
              sha256: string | null;
            }>;
            checksumsUrl?: string | null;
          } | null,
        ) => {
          if (data?.artifacts) setReleaseArtifacts(data.artifacts);
          if (data?.checksumsUrl) setReleaseChecksumsUrl(data.checksumsUrl);
        },
      )
      .catch(() => {});
  }, []);

  const loadLicenses = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingLicenses(true);
    try {
      const data = await apiFetch<{keyInfo: PublicKeyInfo; licenses: IssuedLicenseItem[]}>(
        '/api/v1/desktop/licenses',
      );
      if (data.keyInfo) setKeyInfo(data.keyInfo);
      setLicenses(data.licenses || []);
    } catch {
      // Quiet fallback
    } finally {
      setLoadingLicenses(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadLicenses();
  }, [loadLicenses]);

  const handleDownloadBundle = async () => {
    setDownloading(true);
    setDownloadError(null);
    setDownloadNote(null);
    try {
      const res = await fetch('/api/v1/desktop/download');
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as {error?: string};
        throw new Error(errData.error || `Download failed (HTTP ${res.status}).`);
      }
      const tplCount = res.headers.get('X-OPES-Template-Count') || String(totalTemplates);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `opes-cdms-desktop-v${keyInfo?.desktopVersion || '1.3.1'}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDownloadNote(
        `Downloaded v${keyInfo?.desktopVersion || '1.3.1'} bundle with ${Number(tplCount).toLocaleString()} forms, IT deployment helpers, LAN peer server, and https://opescdms.com sync config.`,
      );
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Unable to download desktop package.');
    } finally {
      setDownloading(false);
    }
  };

  const directDownloadUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/v1/desktop/download`
      : '/api/v1/desktop/download';

  const handleCopyDownloadLink = async () => {
    try {
      await navigator.clipboard.writeText(directDownloadUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Quiet fallback
    }
  };

  const handleHospitalOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    setOnboardError(null);
    setOnboardResult(null);
    setOnboardingBusy(true);
    try {
      const data = isAdmin
        ? await apiFetch<OnboardResult>('/api/v1/desktop/onboard-hospital', {
            method: 'POST',
            body: JSON.stringify({
              hospitalName: obHospital.trim(),
              facilityCategory: obCategory.trim(),
              country: obCountry.trim(),
              adminName: obAdminName.trim(),
              adminEmail: obAdminEmail.trim(),
              estimatedWorkstations: Number(obWorkstations) || 5,
              enableLanCollaboration: obLanEnabled,
            }),
          })
        : await fetch('/api/v1/desktop/onboard-hospital', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
              hospitalName: obHospital.trim(),
              facilityCategory: obCategory.trim(),
              country: obCountry.trim(),
              adminName: obAdminName.trim(),
              adminEmail: obAdminEmail.trim(),
              estimatedWorkstations: Number(obWorkstations) || 5,
              enableLanCollaboration: obLanEnabled,
            }),
          }).then(async (r) => {
            const j = (await r.json().catch(() => ({}))) as OnboardResult & {error?: string};
            if (!r.ok) throw new Error(j.error || 'Unable to complete onboarding.');
            return j;
          });
      setOnboardResult(data);
      if (isAdmin) void loadLicenses();
    } catch (err) {
      setOnboardError(err instanceof Error ? err.message : 'Unable to complete onboarding.');
    } finally {
      setOnboardingBusy(false);
    }
  };

  const handleIssueLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) {
      setIssueFeedback({ok: false, text: 'Enter the hospital or organization name.'});
      return;
    }
    setIssuing(true);
    setIssueFeedback(null);
    try {
      const result = await apiFetch<{license: IssuedLicenseItem; certificate: Record<string, unknown>}>(
        '/api/v1/desktop/licenses',
        {
          method: 'POST',
          body: JSON.stringify({
            organizationName: orgName.trim(),
            licensedToEmail: licEmail.trim(),
            maxSeats: Number(maxSeats) || 5,
            deviceFingerprint: deviceFp.trim(),
            validityDays: Number(validityDays) || 365,
            syncEndpoint: keyInfo?.syncEndpoint || OPES_CONTACT.syncPortal,
          }),
        },
      );
      downloadJsonFile(`${result.license.licenseId}.opeslic`, result.certificate);
      setIssueFeedback({
        ok: true,
        text: `Issued ${result.license.licenseId} valid for ${validityDays} days and downloaded .opeslic certificate.`,
      });
      setOrgName('');
      setLicEmail('');
      setDeviceFp('');
      await loadLicenses();
    } catch (err) {
      setIssueFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to issue license.',
      });
    } finally {
      setIssuing(false);
    }
  };

  const handleRevoke = async (licenseId: string) => {
    try {
      await apiFetch(`/api/v1/desktop/licenses/${encodeURIComponent(licenseId)}/revoke`, {
        method: 'POST',
        body: JSON.stringify({reason: 'Revoked from Desktop Hub'}),
      });
      await loadLicenses();
    } catch (err) {
      setVerifyResult({
        valid: false,
        readOnlyAllowed: true,
        status: 'REVOKE_ERROR',
        daysRemaining: null,
        message: err instanceof Error ? err.message : 'Unable to revoke desktop license.',
      });
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyResult(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(verifyInput.trim());
    } catch {
      setVerifyResult({
        valid: false,
        readOnlyAllowed: true,
        status: 'INVALID_FORMAT',
        daysRemaining: null,
        message: 'Paste valid JSON from an .opeslic license certificate file.',
      });
      return;
    }
    setVerifying(true);
    try {
      const res = await fetch('/api/v1/desktop/licenses/verify', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({certificate: parsed}),
      });
      const data = (await res.json().catch(() => null)) as (VerifyVerdict & {error?: string}) | null;
      if (!res.ok || !data || typeof data.valid !== 'boolean') {
        setVerifyResult({
          valid: false,
          readOnlyAllowed: true,
          status: 'VERIFICATION_FAILED',
          daysRemaining: null,
          message: data?.error || data?.message || `Verification failed (HTTP ${res.status}).`,
        });
        return;
      }
      setVerifyResult(data);
    } catch {
      setVerifyResult({
        valid: false,
        readOnlyAllowed: true,
        status: 'NETWORK_ERROR',
        daysRemaining: null,
        message: 'Unable to reach verification endpoint.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const syncEndpoint = keyInfo?.syncEndpoint || OPES_CONTACT.syncPortal;

  return (
    <div className={standalone ? 'min-h-screen bg-white flex flex-col' : 'w-full'}>
      {replaySplash && (
        <AppSplashScreen forceVisible onComplete={() => setReplaySplash(false)} />
      )}

      {standalone && (
        <header className="h-16 px-6 sm:px-10 flex items-center justify-between gap-6 border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <OpesBrandLockup markSize={28} />
          </button>
          <div className="flex items-center gap-5 shrink-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy transition-colors whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
            )}
            {onOpenLogin && (
              <button
                type="button"
                onClick={onOpenLogin}
                className="h-9 px-4 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover transition-colors whitespace-nowrap cursor-pointer"
              >
                Sign in
              </button>
            )}
          </div>
        </header>
      )}

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
        {/* Hero Header */}
        <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="text-xs font-medium text-slate-500">
              <span>OPES CDMS Desktop</span>
              <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
              <span className="font-mono tabular-nums">v{keyInfo?.desktopVersion || '1.1.0'}</span>
              <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
              <span>Powered by OPES Health Systems</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-navy">
              Offline desktop workstation, synced to opescdms.com
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Install on individual hospital computers with all{' '}
              <span className="tabular-nums font-medium text-slate-900">
                {totalTemplates.toLocaleString()}+
              </span>{' '}
              clinical forms offline, collaborate over local Wi-Fi with nearby computers and mobile
              apps, and verify/back up online within 7 days.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {!isInstalled && (
              <button
                type="button"
                onClick={async () => {
                  if (isInstallable) {
                    const ok = await install();
                    if (!ok) setShowInstallHelp(true);
                  } else {
                    setShowInstallHelp((prev) => !prev);
                  }
                }}
                className="h-11 px-5 rounded-md bg-navy text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-navy-hover transition-colors whitespace-nowrap cursor-pointer"
              >
                <MonitorDown className="w-4 h-4" />
                <span>{isIOS ? 'Install on iPhone/iPad' : 'Install Desktop App'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleDownloadBundle()}
              disabled={downloading}
              className={`h-11 px-4 rounded-md text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer ${
                isInstalled
                  ? 'bg-navy text-white hover:bg-navy-hover'
                  : 'border border-slate-300 bg-white text-navy hover:border-navy'
              }`}
            >
              <Download className="w-4 h-4" />
              <span>{downloading ? 'Packaging…' : 'Offline SQLite Bundle (.zip)'}</span>
            </button>
            <button
              type="button"
              onClick={() => setReplaySplash(true)}
              className="h-11 px-4 rounded-md border border-slate-300 bg-white text-navy text-sm font-semibold inline-flex items-center gap-2 hover:border-navy transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>Preview splash</span>
            </button>
          </div>
        </section>

        {showInstallHelp && !isInstalled && (
          <div className="rounded-md border border-slate-200 bg-slate-50 px-5 py-4 text-xs sm:text-sm text-slate-700 space-y-2">
            <div className="font-semibold text-navy">
              Install OPES CDMS directly to your computer (no .zip or Node.js required)
            </div>
            <p className="leading-relaxed">
              <strong>Windows / macOS / Linux (Chrome or Edge):</strong> Open this page in a normal browser tab and click the <strong>Install icon</strong> in the right side of the address bar (or menu → <em>Save and share → Install OPES CDMS</em>). It launches in its own standalone desktop window with offline caching.
            </p>
            <p className="leading-relaxed">
              <strong>macOS Safari:</strong> Click <em>File → Add to Dock</em>. <strong>iPhone / iPad:</strong> Tap <em>Share → Add to Home Screen</em>.
            </p>
          </div>
        )}

        {(downloadNote || downloadError) && (
          <div
            role={downloadError ? 'alert' : 'status'}
            className={`flex items-start gap-2.5 rounded-md border px-4 py-3 text-xs ${
              downloadError
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            {downloadError ? (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-slate-700" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-slate-700" />
            )}
            <span>{downloadError || downloadNote}</span>
          </div>
        )}

        {/* Segmented Navigation Bar */}
        <div
          role="tablist"
          aria-label="Desktop Edition Sections"
          className="flex items-center gap-1 overflow-x-auto tab-strip border-b border-slate-200 pb-px"
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'border-navy text-navy'
                  : 'border-transparent text-slate-500 hover:text-navy'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Overview & Download */}
        {activeTab === 'overview' && (
          <div className="space-y-9">
            <section className="grid grid-cols-1 md:grid-cols-3 gap-8 border-b border-slate-200 pb-9">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-navy font-semibold text-sm">
                  <Database className="w-4 h-4 text-slate-700" />
                  <span>Bundled offline SQLite</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Seeds <span className="tabular-nums font-medium">{totalTemplates.toLocaleString()}+</span>{' '}
                  templates across <span className="tabular-nums font-medium">{totalDepartments}</span>{' '}
                  departments automatically on first launch, with saved offline drafts and a local
                  hash-chained audit log.
                </p>
              </div>
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-navy font-semibold text-sm">
                  <Wifi className="w-4 h-4 text-slate-700" />
                  <span>Same-network LAN collab</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Discovers nearby OPES Desktop computers on the same Wi-Fi/Ethernet network and
                  pairs with the mobile app using a 6-digit hospital pairing code—zero internet
                  required.
                </p>
              </div>
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-navy font-semibold text-sm">
                  <Globe className="w-4 h-4 text-slate-700" />
                  <span>7-day verify &amp; sync</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Syncs to <span className="font-mono text-slate-900">{syncEndpoint}</span> within 7
                  days to verify the hospital account and safely back up data. Read-only export is
                  always preserved.
                </p>
              </div>
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-5 space-y-2">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-navy">
                  <Laptop className="w-4 h-4" />
                  <span>Offline SQLite bundle &amp; native installers</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  The <span className="font-mono text-slate-900">.zip</span> package includes double-click setup scripts that install dependencies, seed all {totalTemplates.toLocaleString()}+ forms into local SQLite, add a desktop shortcut, and launch OPES CDMS. Compiled <span className="font-mono">.exe</span>, <span className="font-mono">.dmg</span>, and <span className="font-mono">.AppImage</span> installers build outside this cloud environment via the included GitHub Actions workflow.
                </p>
              </div>
              <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-md p-4 font-mono text-xs text-slate-800 space-y-1.5 overflow-x-auto">
                <div className="text-slate-500"># 1. Double-click setup inside the extracted zip (requires Node.js 22):</div>
                <div>Windows: Install-OPES-CDMS-Windows.bat</div>
                <div>macOS:   Install-OPES-CDMS-Mac.command</div>
                <div>Linux:   ./install-opes-cdms-linux.sh</div>
                <div className="pt-2 text-slate-500"># 2. Build standalone installers (no Node.js needed on hospital PCs):</div>
                <div>npm run dist:win   <span className="text-slate-500"># Windows .exe (NSIS) + latest.yml</span></div>
                <div>npm run dist:mac   <span className="text-slate-500"># macOS .dmg + latest-mac.yml</span></div>
                <div>npm run dist:linux <span className="text-slate-500"># Linux .AppImage &amp; .deb + latest-linux.yml</span></div>
              </div>
            </section>

            {releaseArtifacts.length > 0 && (
              <section className="space-y-3 border-t border-slate-200 pt-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-navy">
                      Standalone v{keyInfo?.desktopVersion || '1.3.1'} Installers (Ready to Download)
                    </div>
                    <div className="text-xs text-slate-600">
                      Self-contained hospital executables with bundled SQLite engine and all {totalTemplates.toLocaleString()} clinical forms — zero Node.js required on target PCs.
                    </div>
                  </div>
                  {releaseChecksumsUrl && (
                    <a
                      href={releaseChecksumsUrl}
                      download="SHA256SUMS.txt"
                      className="text-xs font-mono font-semibold text-navy underline underline-offset-2"
                    >
                      Download SHA256SUMS.txt
                    </a>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {releaseArtifacts.map((art) => (
                    <a
                      key={art.filename}
                      href={art.downloadUrl}
                      download={art.filename}
                      className="flex flex-col justify-between gap-2 p-3.5 rounded-md border border-slate-300 bg-white hover:border-navy hover:bg-slate-50 transition-colors"
                    >
                      <div className="space-y-1">
                        <div className="text-xs font-semibold text-navy">{art.label}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {(art.sizeBytes / (1024 * 1024)).toFixed(1)} MB · {art.arch}
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy">
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </div>
                    </a>
                  ))}
                </div>
                <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 space-y-1">
                  <div className="font-semibold text-navy">Windows Defender SmartScreen &amp; Code-Signing</div>
                  <p className="leading-relaxed">
                    Unsigned local builds trigger Windows SmartScreen (<span className="font-medium text-slate-900">Unknown publisher</span>). Confirm the download hash in <span className="font-mono">SHA256SUMS.txt</span>, then choose <span className="font-semibold text-navy">More info → Run anyway</span> or run <span className="font-mono">Unblock-File</span> before silent IT rollout (<span className="font-mono">/S /allusers</span>). To display a verified publisher certificate across all hospital PCs, run the bundled <span className="font-mono">deploy-helpers/sign-windows.ps1</span> helper with Microsoft Azure Trusted Signing or an Authenticode <span className="font-mono">.pfx</span> certificate.
                  </p>
                </div>
              </section>
            )}

            <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-slate-200 pt-7">
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-semibold text-navy">Direct download link &amp; signed updates</div>
                <div className="text-xs text-slate-600">
                  Built-in Ed25519-signed update checks and SHA-256-verified clinical form catalog updates run automatically when online.
                </div>
                <a
                  href="/api/v1/desktop/download"
                  download={`opes-cdms-desktop-v${keyInfo?.desktopVersion || '1.3.1'}.zip`}
                  className="block truncate font-mono text-xs text-teal-clinical hover:underline pt-1"
                >
                  {directDownloadUrl}
                </a>
                <a
                  href="/downloads"
                  className="inline-block text-xs font-medium text-navy hover:underline pt-1"
                >
                  Native Installers (.exe, .zip, .AppImage) &amp; SHA-256 Checksums →
                </a>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyDownloadLink()}
                className="h-9 px-3.5 rounded-md border border-slate-300 bg-white text-navy text-xs font-semibold inline-flex items-center gap-1.5 hover:border-navy shrink-0 cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-slate-700" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Copied link' : 'Copy link'}</span>
              </button>
            </section>
          </div>
        )}

        {/* Tab 2: Hospital Online Onboarding + Offline 7-Day Guide */}
        {activeTab === 'onboarding' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Offline Onboarding Guide */}
            <section className="lg:col-span-5 space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-navy">Offline Onboarding Guide</h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Follow these four steps when setting up OPES CDMS Desktop at a facility with
                  limited or no internet.
                </p>
              </div>
              <ol className="space-y-4 border-t border-slate-200 pt-4 text-sm">
                <li className="space-y-1">
                  <div className="font-semibold text-navy">01. Install &amp; seed offline forms</div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Launch the desktop app. On first start, the splash screen initializes the local
                    SQLite database with all {totalTemplates.toLocaleString()}+ clinical templates.
                  </p>
                </li>
                <li className="space-y-1">
                  <div className="font-semibold text-navy">02. Complete the 2-minute setup wizard</div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Enter hospital name, ward/campus, admin email, and enable LAN discovery to
                    auto-generate your 6-digit hospital pairing code.
                  </p>
                </li>
                <li className="space-y-1">
                  <div className="font-semibold text-navy">03. Pair nearby desktops &amp; mobile phones</div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Share the pairing code shown in the Local Network (LAN) tab so wards can draft
                    and share records together over hospital Wi-Fi with zero internet.
                  </p>
                </li>
                <li className="space-y-1">
                  <div className="font-semibold text-navy">04. Sync &amp; verify online within 7 days</div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Connect briefly to <span className="font-mono text-slate-900">{syncEndpoint}</span>{' '}
                    within 7 days to back up records and verify your account. After Day 7 without
                    verification, editing pauses while read-only export stays unlocked.
                  </p>
                </li>
              </ol>
            </section>

            {/* Hospital Online Onboarding Form */}
            <section className="lg:col-span-7 space-y-5 lg:border-l lg:border-slate-200 lg:pl-10">
              <div>
                <h2 className="font-display text-xl font-bold text-navy">
                  Hospital Online Onboarding
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Register your facility right now to start online and download your{' '}
                  {isAdmin ? '1-year verified' : '7-day instant-start'} desktop license certificate
                  plus LAN pairing code.
                </p>
              </div>

              <form onSubmit={(e) => void handleHospitalOnboard(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label htmlFor="ob-hosp" className="block text-xs font-semibold text-slate-700 mb-1">
                    Hospital or clinic name
                  </label>
                  <input
                    id="ob-hosp"
                    required
                    value={obHospital}
                    onChange={(e) => setObHospital(e.target.value)}
                    placeholder="St. Jude General Hospital"
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-navy focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ob-cat" className="block text-xs font-semibold text-slate-700 mb-1">
                    Facility category
                  </label>
                  <input
                    id="ob-cat"
                    value={obCategory}
                    onChange={(e) => setObCategory(e.target.value)}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-navy focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ob-country" className="block text-xs font-semibold text-slate-700 mb-1">
                    Country
                  </label>
                  <input
                    id="ob-country"
                    value={obCountry}
                    onChange={(e) => setObCountry(e.target.value)}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-navy focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ob-admin" className="block text-xs font-semibold text-slate-700 mb-1">
                    Administrator name
                  </label>
                  <input
                    id="ob-admin"
                    required
                    value={obAdminName}
                    onChange={(e) => setObAdminName(e.target.value)}
                    placeholder="Dr. Samuel Mensah"
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-navy focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ob-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    Administrator email
                  </label>
                  <input
                    id="ob-email"
                    type="email"
                    required
                    value={obAdminEmail}
                    onChange={(e) => setObAdminEmail(e.target.value)}
                    placeholder="admin@hospital.org"
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-navy focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ob-seats" className="block text-xs font-semibold text-slate-700 mb-1">
                    Estimated workstations
                  </label>
                  <input
                    id="ob-seats"
                    type="number"
                    min={1}
                    max={2000}
                    value={obWorkstations}
                    onChange={(e) => setObWorkstations(e.target.value)}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-navy focus:outline-none"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700 pt-5">
                  <input
                    type="checkbox"
                    checked={obLanEnabled}
                    onChange={(e) => setObLanEnabled(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <span>Enable offline LAN collaboration</span>
                </label>
                <div className="sm:col-span-2 pt-1">
                  <button
                    type="submit"
                    disabled={onboardingBusy}
                    className="h-11 px-5 rounded-md bg-navy text-white text-sm font-semibold hover:bg-navy-hover disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {onboardingBusy ? 'Provisioning workspace…' : 'Onboard hospital & generate starter kit'}
                  </button>
                </div>
              </form>

              {onboardError && (
                <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  {onboardError}
                </div>
              )}

              {onboardResult && (
                <div className="rounded-md border border-emerald-200 bg-emerald-50 p-4 space-y-3 text-xs text-emerald-950">
                  <div className="font-semibold text-sm">
                    {onboardResult.hospital.name} onboarded ({onboardResult.license.validityDays}-day certificate issued)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-xs">
                    <div>License: {onboardResult.license.licenseId}</div>
                    <div>LAN Pairing Code: <strong>{onboardResult.lanCollaboration.pairingCode}</strong></div>
                    <div>Sync Portal: {onboardResult.syncEndpoint}</div>
                    <div>Sync Port: {onboardResult.lanCollaboration.syncPort}</div>
                  </div>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => downloadJsonFile(`${onboardResult.license.licenseId}.opeslic`, onboardResult.certificate)}
                      className="h-9 px-3.5 rounded-md bg-navy text-white text-xs font-semibold cursor-pointer"
                    >
                      Download .opeslic certificate
                    </button>
                    {onOpenLogin && (
                      <button
                        type="button"
                        onClick={onOpenLogin}
                        className="h-9 px-3.5 rounded-md border border-navy bg-white text-navy text-xs font-semibold cursor-pointer"
                      >
                        Go to sign in
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* Tab 3: Desktop Layout, Branding & Native Features */}
        {activeTab === 'layout' && (
          <div className="space-y-8">
            <section className="space-y-4">
              <h2 className="font-display text-xl font-bold text-navy">Brand &amp; Color Architecture</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  {name: 'Deep Clinical Navy', hex: '#0B2239', use: 'Splash, login hero & sidebar'},
                  {name: 'Primary Action Navy', hex: '#0F2942', use: 'Buttons, headings & active tabs'},
                  {name: 'Clinical Teal', hex: '#0F6B66', use: 'Sync action & verified icons'},
                  {name: 'Canvas White', hex: '#FFFFFF', use: 'Workspace & printable forms'},
                ].map((c) => (
                  <div key={c.hex} className="border border-slate-200 rounded-md overflow-hidden bg-white">
                    <div className="h-14 w-full" style={{backgroundColor: c.hex}} />
                    <div className="p-3 space-y-0.5">
                      <div className="text-xs font-semibold text-navy">{c.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">{c.hex}</div>
                      <div className="text-[11px] text-slate-500">{c.use}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-slate-200 pt-7">
              <div className="space-y-2">
                <h3 className="font-semibold text-sm text-navy">Window &amp; Navigation Layout</h3>
                <ul className="space-y-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                  <li>· 560×390 frameless launch splash with instant offline brand mark</li>
                  <li>· Split-screen onboarding &amp; login (44% navy panel / 56% form canvas)</li>
                  <li>· 248px persistent left rail: Form Library, Offline Drafts, Local Network (LAN), Sync &amp; License, About &amp; Contact</li>
                  <li>· 30px quiet bottom status strip showing OPES Health Systems attribution &amp; local draft count</li>
                </ul>
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold text-sm text-navy">Native Desktop Functionalities</h3>
                <ul className="space-y-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                  <li>· Embedded SQLite (WAL mode) auto-seeded with {totalTemplates.toLocaleString()}+ forms</li>
                  <li>· Sandboxed Electron renderer with strict CSP &amp; `contextIsolation`</li>
                  <li>· Local SHA-256 hash-chained audit trail &amp; native file import dialog</li>
                  <li>· Native A4/A5 printing &amp; OS-level GitHub Actions installers (.exe, .dmg, .AppImage)</li>
                </ul>
              </div>
            </section>
          </div>
        )}

        {/* Tab 4: Same-Network Offline LAN Collaboration */}
        {activeTab === 'lan' && (
          <div className="space-y-8">
            <section className="grid grid-cols-1 md:grid-cols-2 gap-8 border-b border-slate-200 pb-8">
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-2 text-navy font-semibold text-sm">
                  <Laptop className="w-4 h-4 text-slate-700" />
                  <span>Desktop ↔ Desktop (Zero Internet)</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Every OPES Desktop workstation broadcasts a lightweight, non-PHI discovery beacon
                  on UDP port <span className="font-mono text-slate-900">41234</span>. Nearby
                  computers on the same hospital Wi-Fi or Ethernet switch appear automatically in
                  the Local Network tab and exchange drafts directly over port{' '}
                  <span className="font-mono text-slate-900">47821</span>.
                </p>
              </div>
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-2 text-navy font-semibold text-sm">
                  <Smartphone className="w-4 h-4 text-slate-700" />
                  <span>Mobile App ↔ Desktop (Hospital Wi-Fi)</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  The OPES Mobile app pairs with any desktop workstation on the same Wi-Fi using the
                  6-digit hospital pairing code (stored securely in device keystore). Offline ward
                  notes and scanned documents sync to the desktop hub locally—then relay to{' '}
                  <span className="font-mono text-slate-900">{syncEndpoint}</span> when any device
                  reconnects.
                </p>
              </div>
            </section>
            <section className="bg-slate-50 border border-slate-200 rounded-md p-5 space-y-2 text-xs sm:text-sm text-slate-700">
              <div className="font-semibold text-navy">Security guarantees for offline LAN sync</div>
              <p>· Discovery beacons carry only workstation name, hospital hash, and port — zero patient names or medical records.</p>
              <p>· Every sync request requires HMAC-SHA256 signature verification derived from your hospital pairing key, plus timestamp and nonce replay protection.</p>
              <p>· Conflicting edits are never silently overwritten; newer local records are preserved and flagged for review.</p>
            </section>
          </div>
        )}

        {/* Tab 5: 1-Year Licenses, Verifier & About / Contact */}
        {activeTab === 'licenses' && (
          <div className="space-y-10">
            {isAdmin && (
              <section className="space-y-6 border-b border-slate-200 pb-9">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold text-navy">
                      1-Year Desktop License Manager
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Issue signed <span className="font-mono">.opeslic</span> certificates verified offline by desktop installations.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadLicenses()}
                    className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy inline-flex items-center gap-1.5 hover:border-navy cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingLicenses ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                <form
                  onSubmit={(e) => void handleIssueLicense(e)}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
                >
                  <div className="lg:col-span-2">
                    <label htmlFor="lic-org" className="block text-xs font-semibold text-slate-700 mb-1">
                      Hospital / Organization
                    </label>
                    <input
                      id="lic-org"
                      required
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="St. Jude General Hospital"
                      className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-navy focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="lic-email" className="block text-xs font-semibold text-slate-700 mb-1">
                      Contact email
                    </label>
                    <input
                      id="lic-email"
                      type="email"
                      value={licEmail}
                      onChange={(e) => setLicEmail(e.target.value)}
                      placeholder="it@hospital.org"
                      className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-navy focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="lic-seats" className="block text-xs font-semibold text-slate-700 mb-1">
                      Seats
                    </label>
                    <input
                      id="lic-seats"
                      type="number"
                      min={1}
                      max={5000}
                      value={maxSeats}
                      onChange={(e) => setMaxSeats(e.target.value)}
                      className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-xs font-mono tabular-nums text-slate-900 focus:border-navy focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="lic-days" className="block text-xs font-semibold text-slate-700 mb-1">
                      Days valid
                    </label>
                    <input
                      id="lic-days"
                      type="number"
                      min={1}
                      max={1095}
                      value={validityDays}
                      onChange={(e) => setValidityDays(e.target.value)}
                      className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-xs font-mono tabular-nums text-slate-900 focus:border-navy focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={issuing}
                    className="h-10 px-4 rounded-md bg-navy text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-navy-hover disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{issuing ? 'Issuing…' : 'Issue license'}</span>
                  </button>
                  <div className="sm:col-span-2 lg:col-span-6">
                    <label htmlFor="lic-fp" className="block text-xs font-semibold text-slate-700 mb-1">
                      Optional workstation fingerprint lock
                    </label>
                    <input
                      id="lic-fp"
                      value={deviceFp}
                      onChange={(e) => setDeviceFp(e.target.value)}
                      placeholder="Leave blank for seat-based license"
                      className="w-full max-w-md h-10 rounded-md border border-slate-300 bg-white px-3 text-xs font-mono text-slate-900 focus:border-navy focus:outline-none"
                    />
                  </div>
                </form>

                {issueFeedback && (
                  <div
                    className={`rounded-md border px-3.5 py-2.5 text-xs ${
                      issueFeedback.ok
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-red-200 bg-red-50 text-red-800'
                    }`}
                  >
                    {issueFeedback.text}
                  </div>
                )}

                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">License ID</th>
                        <th className="px-3.5 py-2.5 font-semibold">Organization</th>
                        <th className="px-3.5 py-2.5 font-semibold text-right">Seats</th>
                        <th className="px-3.5 py-2.5 font-semibold">Expires</th>
                        <th className="px-3.5 py-2.5 font-semibold">Status</th>
                        <th className="px-3.5 py-2.5 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {licenses.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-3.5 py-6 text-center text-slate-500">
                            No desktop licenses issued yet.
                          </td>
                        </tr>
                      ) : (
                        licenses.map((lic) => (
                          <tr key={lic.licenseId} className="hover:bg-slate-50/70">
                            <td className="px-3.5 py-2.5 font-mono text-navy">{lic.licenseId}</td>
                            <td className="px-3.5 py-2.5 text-slate-900">{lic.organizationName}</td>
                            <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">{lic.maxSeats}</td>
                            <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-600">
                              {new Date(lic.expiresAt).toLocaleDateString()}
                            </td>
                            <td className="px-3.5 py-2.5 font-medium text-slate-700">{lic.status}</td>
                            <td className="px-3.5 py-2.5 text-right space-x-3 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => downloadJsonFile(`${lic.licenseId}.opeslic`, lic.certificate)}
                                className="text-navy hover:underline font-semibold cursor-pointer"
                              >
                                Download
                              </button>
                              {lic.status === 'ACTIVE' && (
                                <button
                                  type="button"
                                  onClick={() => void handleRevoke(lic.licenseId)}
                                  className="text-red-700 hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Revoke</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Verify Certificate */}
            <section className="space-y-4 border-b border-slate-200 pb-9">
              <h2 className="font-display text-lg font-bold text-navy inline-flex items-center gap-2">
                <FileKey2 className="w-4 h-4 text-slate-700" />
                <span>Verify a desktop license certificate</span>
              </h2>
              <form onSubmit={(e) => void handleVerify(e)} className="space-y-3">
                <textarea
                  rows={4}
                  value={verifyInput}
                  onChange={(e) => setVerifyInput(e.target.value)}
                  placeholder='{"payload": {...}, "canonicalPayload": "...", "signatureB64": "..."}'
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-navy focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={verifying || !verifyInput.trim()}
                  className="h-9 px-4 rounded-md border border-navy bg-white text-navy text-xs font-semibold hover:bg-navy hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {verifying ? 'Verifying…' : 'Verify certificate'}
                </button>
              </form>
              {verifyResult && (
                <div
                  className={`rounded-md border px-4 py-3 text-xs space-y-1 ${
                    verifyResult.valid
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  <div className="font-semibold">
                    {verifyResult.status.replace(/_/g, ' ')} — {verifyResult.message}
                  </div>
                </div>
              )}
            </section>

            {/* About & OPES Health Systems Contact */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-2 text-navy font-semibold text-sm">
                  <ShieldCheck className="w-4 h-4 text-slate-700" />
                  <span>About &amp; Contact</span>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  OPES CDMS Desktop Edition is <strong className="text-navy">Powered by {OPES_CONTACT.company}</strong>.
                  Reach our team for hospital deployments, annual licensing, offline LAN setup, and
                  support.
                </p>
              </div>
              <div className="space-y-2 text-xs sm:text-sm text-slate-700">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-slate-700 shrink-0" />
                  <a href={`mailto:${OPES_CONTACT.email}`} className="font-mono text-navy hover:underline">
                    {OPES_CONTACT.email}
                  </a>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-slate-700 shrink-0" />
                  <span className="font-mono tabular-nums">{OPES_CONTACT.phone}</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-slate-700 shrink-0" />
                  <span>{OPES_CONTACT.address}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-slate-700 shrink-0" />
                  <span className="font-mono text-slate-600">
                    {OPES_CONTACT.website} · {OPES_CONTACT.syncPortal}
                  </span>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Tab: Installed Workstations & Remote Access Control */}
        {activeTab === 'fleet' && (
          <DesktopFleetControlPanel
            isAdmin={isAdmin}
            isAuthenticated={!standalone || isAdmin}
            onSignIn={onOpenLogin}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 px-6 sm:px-10 py-4 bg-slate-50 text-xs text-slate-500">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>
            Powered by <strong className="font-semibold text-navy">{OPES_CONTACT.company}</strong>
            <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
            <span>{OPES_CONTACT.address}</span>
          </span>
          <span className="font-mono">
            {OPES_CONTACT.email} · {OPES_CONTACT.phone}
          </span>
        </div>
      </footer>
    </div>
  );
}
