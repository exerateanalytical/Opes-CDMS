import {useState} from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Mail,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import type {HospitalBranding} from '../shared/types.ts';
import {OpesBrandLockup} from './OpesBrandMark.tsx';

const JUDE_PORTRAIT_URL = '/assets/aistudio/Jude_Nshome_8ca35a4f.jpg';

const CONTACT_CHANNELS = [
  {
    id: 'email',
    label: 'Email Support & Partnerships',
    value: 'contact@opeshealthsystems.com',
    copyValue: 'contact@opeshealthsystems.com',
    href: 'mailto:contact@opeshealthsystems.com',
    actionLabel: 'Send Email',
    detail: 'Hospital onboarding, licensing, and technical support',
    icon: Mail,
  },
  {
    id: 'website',
    label: 'Official Website',
    value: 'www.opeshealthsystems.com',
    copyValue: 'https://www.opeshealthsystems.com',
    href: 'https://www.opeshealthsystems.com',
    actionLabel: 'Visit Website',
    detail: 'Product updates, regional deployments, and documentation',
    icon: Globe,
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp Direct Line',
    value: '+237 670 41 62 38',
    copyValue: '+237670416238',
    href: 'https://wa.me/237670416238',
    actionLabel: 'Chat on WhatsApp',
    detail: 'Fast hospital support, installation help, and demo requests',
    icon: MessageCircle,
  },
] as const;

export interface AboutViewProps {
  branding?: HospitalBranding;
  totalTemplates?: number;
  totalDepartments?: number;
  onOpenDesktop?: () => void;
  onOpenVerify?: () => void;
}

/**
 * Clean institutional About & Contact view for the authenticated OPES CDMS
 * workspace, featuring Opes Health Systems, Lead Developer Jude Nshome, and
 * direct email, web, and WhatsApp channels.
 */
export function AboutView({
  branding,
  totalTemplates = 1446,
  totalDepartments = 31,
  onOpenDesktop,
  onOpenVerify,
}: AboutViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [portraitFailed, setPortraitFailed] = useState(false);

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2200);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9 space-y-8">
      {/* 1. Institutional Overview */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-teal-clinical">Opes Health Systems</span>
              <span aria-hidden="true">·</span>
              <span>OPES CDMS v1.0.5</span>
              {branding?.hospitalName && branding.hospitalName !== 'OPES CDMS' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{branding.hospitalName}</span>
                </>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy leading-tight text-balance">
              Clinical Document Infrastructure Built for Reliable Hospital Care
            </h1>
            <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed">
              OPES CDMS is engineered by <strong className="font-semibold text-slate-900">Opes Health Systems</strong> to
              give hospitals, clinics, laboratories, and diagnostic centers structured clinical documentation that works
              dependably online, offline on local desktop workstations, and across hospital Wi-Fi networks.
            </p>
          </div>
          <div className="shrink-0 flex flex-col items-start md:items-end gap-3">
            <OpesBrandLockup markSize={32} />
            <div className="flex flex-wrap items-center gap-2">
              {onOpenDesktop && (
                <button
                  type="button"
                  onClick={onOpenDesktop}
                  className="px-4 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Desktop Edition &amp; Licenses
                </button>
              )}
              {onOpenVerify && (
                <button
                  type="button"
                  onClick={onOpenVerify}
                  className="px-4 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Verify Document QR
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Quantified Capabilities Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-slate-100">
          {[
            {
              metric: `${totalTemplates.toLocaleString()}+`,
              title: 'Clinical Forms & Reports',
              caption: 'Structured A4, A5, and Letter layouts available offline',
            },
            {
              metric: String(totalDepartments),
              title: 'Hospital Departments',
              caption: 'Clinical wards, laboratory, pharmacy, stock, HR & admin',
            },
            {
              metric: '20',
              title: 'Clinical Languages',
              caption: 'Dual-language EN/FR and international clinical printing',
            },
            {
              metric: 'Ed25519',
              title: 'Cryptographic Custody',
              caption: 'Signed document seals, QR verification & SHA-256 audit chain',
            },
          ].map((item) => (
            <div key={item.title} className="space-y-1">
              <div className="font-display text-xl sm:text-2xl font-bold text-navy tabular-nums">
                {item.metric}
              </div>
              <div className="text-xs sm:text-sm font-semibold text-slate-900">{item.title}</div>
              <p className="text-xs text-slate-500 leading-relaxed">{item.caption}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Lead Developer & Architecture */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 sm:p-7 flex flex-col sm:flex-row gap-6 items-start">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center">
            {!portraitFailed ? (
              <img
                src={JUDE_PORTRAIT_URL}
                alt="Jude Nshome — Lead Developer at Opes Health Systems"
                referrerPolicy="no-referrer"
                onError={() => setPortraitFailed(true)}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <span className="font-display text-2xl font-bold text-navy">JN</span>
            )}
          </div>
          <div className="space-y-2.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-teal-clinical">Leadership &amp; Engineering</span>
              <span aria-hidden="true">·</span>
              <span>Opes Health Systems</span>
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-navy">Jude Nshome</h2>
              <p className="text-sm font-medium text-slate-700">
                Lead Developer &amp; Founder, Opes Health Systems
              </p>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Jude Nshome leads the architecture and engineering of OPES CDMS and the Opes Health Systems clinical
              platform—combining hospital workflow design, offline-first SQLite desktop software, local LAN
              collaboration, and forensic-grade document security for healthcare teams across Africa and worldwide.
            </p>
            <div className="pt-2 border-t border-slate-100 text-xs text-slate-500">
              Clinical Standardization · Offline-First Healthcare Systems · Cryptographic Record Integrity
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 sm:p-7 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-teal-clinical">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Trust &amp; Clinical Governance</span>
            </div>
            <h2 className="font-display text-lg font-bold text-navy">
              Designed for Continuity Under Real Hospital Conditions
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every record created in OPES CDMS maintains a verifiable audit trail from first draft to final signature.
              Hospitals can run both the cloud portal and the offline Desktop Edition with automatic signed updates and
              same-network mobile QR handoff.
            </p>
          </div>
          <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Organization</span>
              <span className="font-semibold text-slate-900">Opes Health Systems</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Lead Developer</span>
              <span className="font-semibold text-slate-900">Jude Nshome</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Compliance Alignment</span>
              <span className="font-medium text-slate-800">ISO 15489 · HIPAA · 21 CFR Part 11</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Direct Contact Channels */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-navy">Contact Opes Health Systems</h2>
          <p className="text-sm text-slate-600">
            Reach our team directly for hospital deployments, desktop licensing, custom department forms, or technical
            support.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CONTACT_CHANNELS.map((channel) => {
            const Icon = channel.icon;
            const isCopied = copiedId === channel.id;
            const isExternal = channel.href.startsWith('https://');
            return (
              <div
                key={channel.id}
                className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500">{channel.label}</span>
                    <Icon className="w-4 h-4 text-navy shrink-0" />
                  </div>
                  <div className="font-mono text-sm font-semibold text-navy break-all tabular-nums">
                    {channel.value}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{channel.detail}</p>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                  <a
                    href={channel.href}
                    target={isExternal ? '_blank' : undefined}
                    rel={isExternal ? 'noopener noreferrer' : undefined}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover transition-colors whitespace-nowrap"
                  >
                    <span>{channel.actionLabel}</span>
                    {isExternal && <ExternalLink className="w-3.5 h-3.5 shrink-0" />}
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopy(channel.id, channel.copyValue)}
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-navy hover:text-navy transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    aria-label={`Copy ${channel.label}`}
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-teal-clinical" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
