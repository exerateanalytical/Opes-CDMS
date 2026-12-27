import {useEffect, useMemo, useState} from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Clock,
  Code2,
  CreditCard,
  DollarSign,
  FlaskConical,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {DEVELOPER_API_PLANS} from '../shared/developer-api-plans.ts';
import {RESEARCH_SUITE_PLANS} from '../shared/research-suite.ts';
import type {HospitalBranding} from '../shared/types.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {PublicChrome} from './PublicChrome.tsx';

interface PricingPlan {
  code: string;
  name: string;
  monthlyUsdCents: number;
  monthlyXaf: number;
  description: string;
  features: string[];
}

const DEFAULT_PUBLIC_PLANS: PricingPlan[] = [
  {
    code: 'COMMUNITY_FREE',
    name: 'Community Hospital (Free)',
    monthlyUsdCents: 0,
    monthlyXaf: 0,
    description: 'Full access to all 1,358+ bilingual clinical forms, QR verification, and core DMS.',
    features: [
      'All 35+ hospital departments & WHO IDSR packs',
      '20-language clinical forms & exact ISO 216 PDF export',
      'Instant SHA-256 QR authenticity verification',
      'Hash-chained audit trail & offline PWA sync',
    ],
  },
  {
    code: 'MULTI_CAMPUS_PRO',
    name: 'Multi-Campus Clinical Pro',
    monthlyUsdCents: 14900,
    monthlyXaf: 90000,
    description: 'Multi-campus governance, HL7/FHIR integration, unlimited vault storage, and SLA routing.',
    features: [
      'Multi-campus tenant isolation & unlimited staff seats',
      'Unlimited Vault OCR, Custom Template Studio & e-Signatures',
      'Hospital Seal Studio, letterhead & bilingual print packets',
      'PayPal & MTN MoMo billing · Priority SMTP & PKI signing',
    ],
  },
  {
    code: 'HEALTH_NETWORK',
    name: 'National Health Network',
    monthlyUsdCents: 39900,
    monthlyXaf: 240000,
    description: 'Enterprise district & regional hospital network deployment with dedicated compliance suite.',
    features: [
      'Unlimited campuses, departments & clinicians',
      'Custom Ministry of Health / MINSANTE & DHIS2 reporting',
      'Dedicated legal hold, ROI portal & retention governance',
      '24/7 clinical deployment SLA & Medicuria EMR bridge',
    ],
  },
];

interface PublicPricingViewProps {
  branding?: HospitalBranding;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
}

export function PublicPricingView({
  branding,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenHospitalBook,
  onOpenRoiPortal,
}: PublicPricingViewProps) {
  const {t} = useLanguage();
  const [billingEnabled, setBillingEnabled] = useState(false);
  const [freeTierNotice, setFreeTierNotice] = useState<string | null>(null);
  const [plans, setPlans] = useState<PricingPlan[]>(DEFAULT_PUBLIC_PLANS);
  const [currencyView, setCurrencyView] = useState<'USD' | 'XAF'>('USD');
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'ANNUAL'>('MONTHLY');

  // Checkout Modal State (used when Admin enables paid billing)
  const [checkoutPlan, setCheckoutPlan] = useState<PricingPlan | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'PAYPAL' | 'MTN_MOMO'>('PAYPAL');
  const [hospitalName, setHospitalName] = useState('');
  const [payerEmail, setPayerEmail] = useState('');
  const [momoPhone, setMomoPhone] = useState('');
  const [momoCurrency, setMomoCurrency] = useState<'XAF' | 'XOF' | 'EUR' | 'UGX' | 'GHS' | 'RWF' | 'ZMW'>('XAF');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutMessage, setCheckoutMessage] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Interactive Hospital Paper, Time, Space & Error Savings Estimator
  const [monthlyVisits, setMonthlyVisits] = useState<number>(2500);
  const [campuses, setCampuses] = useState<number>(2);

  const hospitalSavings = useMemo(() => {
    const annualVisits = monthlyVisits * 12 * campuses;
    // Avg 4.5 printed/photocopied sheets per patient visit (intake, consult, lab, Rx, consent/receipt)
    const sheetsAvoided = Math.round(annualVisits * 4.5);
    // Print shop + toner + paper + periodic graphic redesign (~$0.09/sheet blended + $1,800/yr/campus graphic redesign & obsolete stock)
    const annualPrintAndDesignUsd = Math.round(sheetsAvoided * 0.09 + campuses * 1800);
    // Clinician & medical records time saved: ~6 min/visit (no hand-copying demographics, hunting blank forms, phone certificate verification)
    const annualStaffHoursSaved = Math.round((annualVisits * 6) / 60);
    // Physical space reclaimed: ~2,200 sheets per filing drawer, 4 drawers/cabinet (~8,800 sheets), ~1.4 m² floor footprint per cabinet + aisle
    const cabinetsEliminated = Math.max(2, Math.round(sheetsAvoided / 8800));
    const floorSpaceSqmFreed = Math.round(cabinetsEliminated * 1.4);
    // Archival storage / space opportunity value (~$140/m²/yr)
    const annualSpaceValueUsd = floorSpaceSqmFreed * 140;
    // Prevented documentation errors/deficiencies (~8% of paper visits have missing allergy/signature/legibility defects)
    const errorsPrevented = Math.round(annualVisits * 0.08);
    const totalAnnualSavingsUsd = annualPrintAndDesignUsd + annualSpaceValueUsd;
    return {
      sheetsAvoided,
      annualPrintAndDesignUsd,
      annualStaffHoursSaved,
      cabinetsEliminated,
      floorSpaceSqmFreed,
      annualSpaceValueUsd,
      errorsPrevented,
      totalAnnualSavingsUsd,
    };
  }, [monthlyVisits, campuses]);

  const formatMoney = (usd: number) =>
    currencyView === 'USD'
      ? `$${usd.toLocaleString()}`
      : `${(usd * 600).toLocaleString()} XAF`;

  useEffect(() => {
    fetch('/api/v1/public/pricing')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setBillingEnabled(Boolean(data.billingEnabled));
          if (data.freeTierNotice) setFreeTierNotice(data.freeTierNotice);
          if (Array.isArray(data.plans) && data.plans.length > 0) setPlans(data.plans);
        }
      })
      .catch(() => {});
  }, []);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutPlan) return;
    setSubmitting(true);
    setCheckoutError(null);
    setCheckoutMessage(null);
    try {
      if (paymentMethod === 'PAYPAL') {
        const res = await fetch('/api/v1/public/checkout/paypal', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            planCode: checkoutPlan.code,
            currency: 'USD',
            payerEmail,
            hospitalName,
          }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || 'Unable to start PayPal checkout');
        if (body.approveUrl && /^https?:\/\//i.test(body.approveUrl)) {
          setCheckoutMessage(
            `PayPal Order ${body.orderId} created. Approve checkout at PayPal to activate your plan.`,
          );
        } else {
          setCheckoutMessage(`PayPal checkout recorded (Ref: ${body.reference || body.orderId}).`);
        }
      } else {
        const res = await fetch('/api/v1/public/checkout/mtn-momo', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            planCode: checkoutPlan.code,
            payerMsisdn: momoPhone,
            currency: momoCurrency,
            payerEmail,
            hospitalName,
          }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || 'Unable to send MTN MoMo payment prompt');
        setCheckoutMessage(
          `MTN MoMo Request-to-Pay sent to ${momoPhone} (Ref: ${body.reference}). Confirm the prompt on your handset.`,
        );
      }
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicChrome
      active="pricing"
      branding={branding}
      onNavigate={onNavigate}
      onOpenLogin={onOpenLogin}
      onOpenVerify={onOpenVerify}
      onOpenHospitalBook={onOpenHospitalBook}
      onOpenRoiPortal={onOpenRoiPortal}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-semibold text-blue-700">{t('price.eyebrow')}</div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-navy [text-wrap:balance]">
              {t('price.title')}
            </h1>
            <p className="text-sm sm:text-base text-slate-600">
              Structured like enterprise hospital documentation suites—at <strong>2× lower cost (50%+ savings)</strong> with zero per-clinician seat fees.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setBillingCycle('MONTHLY')}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
                  billingCycle === 'MONTHLY' ? 'bg-white text-navy' : 'text-slate-600 hover:text-navy'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('ANNUAL')}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
                  billingCycle === 'ANNUAL' ? 'bg-white text-navy' : 'text-slate-600 hover:text-navy'
                }`}
              >
                Annual (-20%)
              </button>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setCurrencyView('USD')}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
                  currencyView === 'USD' ? 'bg-white text-navy' : 'text-slate-600 hover:text-navy'
                }`}
              >
                USD ($)
              </button>
              <button
                type="button"
                onClick={() => setCurrencyView('XAF')}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
                  currencyView === 'XAF' ? 'bg-white text-navy' : 'text-slate-600 hover:text-navy'
                }`}
              >
                FCFA (XAF)
              </button>
            </div>
          </div>
        </div>

        {!billingEnabled && (
          <div className="bg-white border border-emerald-200 rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-emerald-900">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">{t('price.freeBannerTitle')}</div>
                <div className="text-xs text-slate-600 mt-0.5">
                  {freeTierNotice ?? t('price.freeBannerBody')}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/get-started')}
              className="min-h-[44px] px-4 py-2 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover cursor-pointer whitespace-nowrap shrink-0"
            >
              {t('price.startFreeWorkspace')}
            </button>
          </div>
        )}

        {/* ── HOSPITAL & CLINIC PRICING CARDS ─────────────────────────────── */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-navy">Hospital &amp; Clinic Workspace Plans</h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Flat institutional pricing—unlimited clinicians per facility, PayPal &amp; MTN MoMo supported.
              </p>
            </div>
            <div className="text-xs font-mono text-emerald-800 font-semibold">
              All plans include 1,358+ hospital forms (+88 optional trial forms) · $0 setup fee
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {plans.map((plan, idx) => {
              const isFreePlan = plan.monthlyUsdCents === 0;
              const baseMonthlyUsd = Math.round(plan.monthlyUsdCents / 100);
              const baseMonthlyXaf = plan.monthlyXaf;
              const effectiveMonthlyUsd =
                billingCycle === 'ANNUAL' && !isFreePlan ? Math.round(baseMonthlyUsd * 0.8) : baseMonthlyUsd;
              const effectiveMonthlyXaf =
                billingCycle === 'ANNUAL' && !isFreePlan ? Math.round(baseMonthlyXaf * 0.8) : baseMonthlyXaf;

              const primaryPriceLabel = isFreePlan
                ? currencyView === 'USD'
                  ? '$0'
                  : '0 XAF'
                : currencyView === 'USD'
                  ? `$${effectiveMonthlyUsd.toLocaleString()}`
                  : `${effectiveMonthlyXaf.toLocaleString()} XAF`;

              const secondaryPriceLabel = isFreePlan
                ? 'Free forever for single clinics'
                : currencyView === 'USD'
                  ? `${effectiveMonthlyXaf.toLocaleString()} XAF / mo${billingCycle === 'ANNUAL' ? ` · Billed $${(effectiveMonthlyUsd * 12).toLocaleString()}/yr` : ' · Billed monthly'}`
                  : `$${effectiveMonthlyUsd.toLocaleString()} USD / mo${billingCycle === 'ANNUAL' ? ` · Billed ${(effectiveMonthlyXaf * 12).toLocaleString()} XAF/yr` : ' · Billed monthly'}`;

              const competitorUsd = idx === 1 ? 300 : 850;
              const competitorXaf = competitorUsd * 600;
              const competitorLabel =
                currencyView === 'USD'
                  ? `$${competitorUsd.toLocaleString()}/mo`
                  : `${competitorXaf.toLocaleString()} XAF/mo`;

              return (
                <div
                  key={plan.code}
                  className={`bg-white rounded-md p-6 flex flex-col justify-between gap-6 border ${
                    idx === 1 ? 'border-navy ring-1 ring-navy/10' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                        <span>
                          {idx === 0
                            ? t('price.tierClinics')
                            : idx === 1
                              ? t('price.tierHospitals')
                              : t('price.tierSystems')}
                        </span>
                        {idx === 1 && (
                          <span className="font-semibold text-teal-800">Most Popular</span>
                        )}
                      </div>
                      <h3 className="text-lg font-bold text-navy">{plan.name}</h3>
                    </div>

                    <div className="space-y-1.5 pb-3 border-b border-slate-100">
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span dir="ltr" className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-navy">
                          {primaryPriceLabel}
                        </span>
                        <span className="text-xs font-medium text-slate-500">
                          {t('price.perMonth')}
                        </span>
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-600">
                        {secondaryPriceLabel}
                      </div>
                      {!isFreePlan ? (
                        <div className="text-xs font-mono tabular-nums text-emerald-800 pt-0.5">
                          <span className="line-through text-slate-400 me-1.5">{competitorLabel}</span>
                          <span className="font-semibold">
                            {idx === 1 ? '2× cheaper than legacy DMS (Save 50%+)' : '2×+ cheaper than legacy DMS (Save 53%+)'}
                          </span>
                        </div>
                      ) : (
                        <div className="text-xs font-medium text-emerald-800 pt-0.5">
                          Typical clinic DMS costs $150–$250/mo
                        </div>
                      )}
                      {!billingEnabled && !isFreePlan && (
                        <div className="text-[11px] font-semibold text-teal-800 pt-0.5">
                          Early-access launch: $0 today — start free now
                        </div>
                      )}
                    </div>

                    <p className="text-sm text-slate-600 leading-relaxed">{plan.description}</p>

                    <ul className="space-y-2 pt-2 border-t border-slate-100">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2 text-xs text-slate-700">
                          <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {!billingEnabled || isFreePlan ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('/get-started')}
                      className={`min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-sm font-semibold cursor-pointer ${
                        idx === 1
                          ? 'bg-navy text-white hover:bg-navy-hover'
                          : 'border border-slate-300 bg-white text-navy hover:bg-slate-50'
                      }`}
                    >
                      <span>{t('price.launchFree')}</span>
                      <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutPlan(plan);
                        setCheckoutError(null);
                        setCheckoutMessage(null);
                      }}
                      className={`min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-sm font-semibold cursor-pointer ${
                        idx === 1
                          ? 'bg-navy text-white hover:bg-navy-hover'
                          : 'border border-slate-300 bg-white text-navy hover:bg-slate-50'
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>{t('price.subscribeBtn')}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* ── EMR & IHIS CLINICAL FORMS API PRICING CARDS ─────────────────── */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-navy">
                EMR &amp; IHIS Clinical Forms API Plans
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                For software teams importing our 1,358+ forms, styling CSS, JSON Schema, and Embed SDK into their own EMR or IHIS—at 2× lower cost than Form.io or enterprise FHIR suites.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/developers')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:text-navy cursor-pointer whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Open Interactive API Portal &amp; Sandbox</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {DEVELOPER_API_PLANS.map((plan) => {
              const isFreeApi = plan.monthlyUsd === 0;
              const effectiveUsd =
                billingCycle === 'ANNUAL' && !isFreeApi ? Math.round(plan.monthlyUsd * 0.8) : plan.monthlyUsd;
              const effectiveXaf =
                billingCycle === 'ANNUAL' && !isFreeApi ? Math.round(plan.monthlyXaf * 0.8) : plan.monthlyXaf;
              const apiPrice = isFreeApi
                ? currencyView === 'USD'
                  ? '$0'
                  : '0 XAF'
                : currencyView === 'USD'
                  ? `$${effectiveUsd.toLocaleString()}`
                  : `${effectiveXaf.toLocaleString()} XAF`;
              const compPrice =
                plan.competitorTypicalMonthlyUsd > 0
                  ? currencyView === 'USD'
                    ? `$${plan.competitorTypicalMonthlyUsd.toLocaleString()}/mo`
                    : `${(plan.competitorTypicalMonthlyUsd * 600).toLocaleString()} XAF/mo`
                  : null;

              const isFeatured = plan.code === 'GROWTH';

              return (
                <div
                  key={plan.code}
                  className={`bg-white rounded-md p-5 flex flex-col justify-between gap-4 border ${
                    isFeatured ? 'border-navy ring-1 ring-navy/10' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                        <span>{plan.audience}</span>
                        {isFeatured && <span className="text-teal-800">Most Popular</span>}
                      </div>
                      <h3 className="text-base font-bold text-navy mt-0.5">{plan.name}</h3>
                    </div>

                    <div className="space-y-1 pb-2.5 border-b border-slate-100">
                      <div className="flex items-baseline gap-1.5">
                        <span dir="ltr" className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-navy">
                          {apiPrice}
                        </span>
                        <span className="text-xs text-slate-500">/ mo</span>
                      </div>
                      {!isFreeApi && (
                        <div className="text-[11px] font-mono tabular-nums text-slate-500">
                          {currencyView === 'USD'
                            ? `${effectiveXaf.toLocaleString()} XAF / mo`
                            : `$${effectiveUsd.toLocaleString()} USD / mo`}
                        </div>
                      )}
                      {compPrice ? (
                        <div className="text-[11px] font-mono tabular-nums text-emerald-800">
                          <span className="line-through text-slate-400 me-1.5">{compPrice}</span>
                          <span className="font-semibold">{plan.savingsLabel}</span>
                        </div>
                      ) : (
                        <div className="text-[11px] font-semibold text-emerald-800">{plan.savingsLabel}</div>
                      )}
                    </div>

                    <div className="text-[11px] font-mono text-slate-600 space-y-0.5">
                      <div>{plan.monthlyCallLimit.toLocaleString()} API calls / mo</div>
                      <div>{plan.monthlyRenderLimit.toLocaleString()} verified submissions / mo</div>
                    </div>

                    <ul className="space-y-1.5 pt-2 border-t border-slate-100">
                      {plan.highlights.slice(0, 4).map((feat: string) => (
                        <li key={feat} className="flex items-start gap-1.5 text-xs text-slate-700">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('/developers')}
                    className={`min-h-[40px] w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold cursor-pointer ${
                      isFeatured
                        ? 'bg-navy text-white hover:bg-navy-hover'
                        : 'border border-slate-300 bg-white text-navy hover:bg-slate-50'
                    }`}
                  >
                    <span>{isFreeApi ? 'Generate Free API Key' : 'Get Started with API'}</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── OPTIONAL EXTENSION: RESEARCH & TRIALS SUITE (EDC + eTMF) ─────── */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-teal-800">
                Optional Enterprise Extension · For Teaching Hospitals, CROs &amp; Global Health Trials
              </div>
              <h2 className="font-display text-xl font-bold text-navy mt-0.5">
                OPES Research &amp; Trials Suite (EDC + eTMF)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                88 gap-audited EDC eCRF &amp; DIA Zones 01–11 regulatory templates, live Automated Gap Scanner, dedicated PI/CRA/DM/Inspector dashboards, 21 CFR Part 11 e-signatures, SDV, and CDISC exports — 3× cheaper than legacy EDC/eTMF suites.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/research-suite')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:underline cursor-pointer shrink-0"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Explore EDC &amp; eTMF Suite</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {RESEARCH_SUITE_PLANS.map((plan) => {
              const effUsd = billingCycle === 'ANNUAL' ? Math.round(plan.monthlyUsd * 0.8) : plan.monthlyUsd;
              const effXaf = billingCycle === 'ANNUAL' ? Math.round(plan.monthlyXaf * 0.8) : plan.monthlyXaf;
              const priceDisplay =
                currencyView === 'USD'
                  ? `$${effUsd.toLocaleString()}`
                  : `${effXaf.toLocaleString()} XAF`;
              const compDisplay =
                currencyView === 'USD'
                  ? `$${plan.competitorMonthlyUsd.toLocaleString()}/mo`
                  : `${(plan.competitorMonthlyUsd * 600).toLocaleString()} XAF/mo`;
              const isFeatured = plan.code === 'TRIAL_PRO';

              return (
                <div
                  key={plan.code}
                  className={`bg-white rounded-md p-6 flex flex-col justify-between gap-5 border ${
                    isFeatured ? 'border-navy ring-1 ring-navy/10' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                        <span>{plan.audience}</span>
                        {isFeatured && <span className="font-semibold text-teal-800">Most Popular</span>}
                      </div>
                      <h3 className="text-lg font-bold text-navy mt-0.5">{plan.name}</h3>
                    </div>

                    <div className="space-y-1 pb-3 border-b border-slate-100">
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span dir="ltr" className="text-3xl font-bold font-mono tabular-nums text-navy">
                          {priceDisplay}
                        </span>
                        <span className="text-xs text-slate-500">/ mo</span>
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-600">
                        {currencyView === 'USD'
                          ? `${effXaf.toLocaleString()} XAF / mo`
                          : `$${effUsd.toLocaleString()} USD / mo`}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-emerald-800">
                        <span className="line-through text-slate-400 me-1.5">{compDisplay}</span>
                        <span className="font-semibold">3×+ cheaper than legacy EDC/eTMF</span>
                      </div>
                    </div>

                    <div className="text-xs font-mono text-slate-700">
                      {plan.limits}
                    </div>

                    <ul className="space-y-1.5 pt-2 border-t border-slate-100">
                      {plan.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-xs text-slate-700">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('/research-suite')}
                    className={`min-h-[42px] w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold cursor-pointer ${
                      isFeatured
                        ? 'bg-navy text-white hover:bg-navy-hover'
                        : 'border border-slate-300 bg-white text-navy hover:bg-slate-50'
                    }`}
                  >
                    <span>Explore Research Suite</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── 2× CHEAPER INDUSTRY BENCHMARK TABLE ───────────────────────────── */}
        <section className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-3xl">
              <div className="text-xs font-semibold text-teal-800">
                Transparent Price Benchmark · Half the Cost of Comparable Vendors
              </div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-navy">
                Same Enterprise Capability — 2× Cheaper Than Legacy Hospital DMS &amp; Forms APIs
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Traditional hospital e-forms suites, HIPAA form builders, and FHIR platforms routinely charge double to quadruple our rates—plus steep $15,000+ implementation fees—while still forcing hospitals to build clinical templates from scratch.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/developers')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:border-navy whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5 text-cyan-700" />
              <span>Compare EMR Forms API Plans</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-start border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <th className="py-3 px-4 text-start font-semibold">Deployment Tier</th>
                  <th className="py-3 px-4 text-start font-semibold">Typical Other Vendors</th>
                  <th className="py-3 px-4 text-start font-bold text-navy">OPES CDMS Price</th>
                  <th className="py-3 px-4 text-start font-semibold text-emerald-800">Your Advantage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                <tr>
                  <td className="py-3 px-4 font-sans font-semibold text-slate-900">Single Clinic / Hospital Workspace</td>
                  <td className="py-3 px-4 text-slate-500 line-through">
                    {formatMoney(199)} – {formatMoney(350)} / mo
                  </td>
                  <td className="py-3 px-4 font-bold text-navy">Free ($0) · Pro {formatMoney(149)}/mo</td>
                  <td className="py-3 px-4 font-sans font-semibold text-emerald-800">2×+ cheaper · 1,358 forms included</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-sans font-semibold text-slate-900">Multi-Campus &amp; Regional Hospital Network</td>
                  <td className="py-3 px-4 text-slate-500 line-through">
                    {formatMoney(850)} – {formatMoney(1900)} / mo
                  </td>
                  <td className="py-3 px-4 font-bold text-navy">{formatMoney(399)} / mo</td>
                  <td className="py-3 px-4 font-sans font-semibold text-emerald-800">2× to 4× cheaper · $0 setup fee</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-sans font-semibold text-slate-900">EMR / IHIS Forms API — Starter</td>
                  <td className="py-3 px-4 text-slate-500 line-through">
                    {formatMoney(200)} – {formatMoney(300)} / mo
                  </td>
                  <td className="py-3 px-4 font-bold text-navy">{formatMoney(99)} / mo</td>
                  <td className="py-3 px-4 font-sans font-semibold text-emerald-800">2× cheaper · Full FHIR R4 &amp; CSS</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-sans font-semibold text-slate-900">EMR / IHIS White-Label API — Growth</td>
                  <td className="py-3 px-4 text-slate-500 line-through">
                    {formatMoney(700)} – {formatMoney(1200)} / mo
                  </td>
                  <td className="py-3 px-4 font-bold text-navy">{formatMoney(349)} / mo</td>
                  <td className="py-3 px-4 font-sans font-semibold text-emerald-800">2×+ cheaper · White-label &amp; 20 langs</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-sans font-semibold text-slate-900">National / OEM Enterprise FHIR API</td>
                  <td className="py-3 px-4 text-slate-500 line-through">
                    {formatMoney(2500)} – {formatMoney(3800)} / mo
                  </td>
                  <td className="py-3 px-4 font-bold text-navy">{formatMoney(1250)} / mo</td>
                  <td className="py-3 px-4 font-sans font-semibold text-emerald-800">2× to 3× cheaper · Dedicated SLA</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-sans font-semibold text-slate-900">Research &amp; Trials Suite (EDC + eTMF)</td>
                  <td className="py-3 px-4 text-slate-500 line-through">
                    {formatMoney(2500)} – {formatMoney(6500)} / mo
                  </td>
                  <td className="py-3 px-4 font-bold text-navy">{formatMoney(299)} – {formatMoney(699)} / mo</td>
                  <td className="py-3 px-4 font-sans font-semibold text-emerald-800">3×+ cheaper · DIA v3.3.1 &amp; CDISC</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* ── STOP DESIGNING & PRINTING FORMS EVERY TIME: MONEY, TIME, SPACE, ERRORS ── */}
        <section className="bg-white border border-slate-200 rounded-md p-6 sm:p-8 space-y-7">
          <div className="space-y-2 max-w-3xl">
            <div className="text-xs font-semibold text-teal-800">
              Real Hospital ROI · End Endless Form Design &amp; Bulk Re-Printing
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-navy">
              How OPES CDMS Eliminates Designing &amp; Printing Forms Over and Over
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Every time a hospital adds a department, updates a logo, changes a Ministry reporting field, or runs out of ward copies, traditional facilities lose money to graphic designers and offset print shops, burn clinical staff hours on crooked photocopies, fill valuable hospital rooms with steel filing cabinets, and suffer preventable medical errors.
            </p>
          </div>

          {/* 4 Impact Pillars: Money, Time, Space, Errors */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                icon: DollarSign,
                color: 'text-emerald-700',
                title: 'Money Saved',
                headline: 'Cut print & form costs 60–80%',
                body: 'Eliminate external graphic designers, bulk print-shop minimum runs, obsolete paper stock thrown away after edits, and expensive legacy DMS fees.',
              },
              {
                icon: Clock,
                color: 'text-blue-700',
                title: 'Time Reclaimed',
                headline: 'Zero form formatting delays',
                body: 'Launch any of 1,358+ hospital-ready forms in one click with auto-filled seals and patient headers—and verify certificates by QR in 3 seconds instead of 20-minute calls.',
              },
              {
                icon: Building2,
                color: 'text-teal-700',
                title: 'Physical Space Freed',
                headline: 'Reclaim 15–40 m² of rooms',
                body: 'Replace overflowing steel filing cabinets, dusty archive warehouses, and bulky pre-printed form stockrooms with encrypted digital charts—turning storage back into care rooms.',
              },
              {
                icon: ShieldAlert,
                color: 'text-red-700',
                title: 'Errors Eliminated',
                headline: 'Safer charts, zero forgery',
                body: 'Stop illegible handwriting, cut-off photocopy margins, outdated ward templates missing drug allergies, wrong lab units, and counterfeit medical certificates.',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.title} className="border border-slate-200 rounded-md p-5 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <Icon className={`w-4 h-4 ${card.color}`} />
                    <span>{card.title}</span>
                  </div>
                  <div className="font-display text-base font-bold text-navy">{card.headline}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{card.body}</p>
                </div>
              );
            })}
          </div>

          {/* Interactive Hospital Savings Calculator */}
          <div className="border border-slate-200 bg-slate-50/70 rounded-md p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base sm:text-lg font-bold text-navy">
                  Estimate Your Hospital&apos;s Annual Money, Time, Space &amp; Error Savings
                </h3>
                <p className="text-xs text-slate-600">
                  Adjust patient visit volume and campus count to see what replacing ad hoc form design and re-printing saves every year.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-mono text-teal-800 font-semibold">
                <Printer className="w-3.5 h-3.5" />
                <span>Print on demand only when needed</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs font-semibold text-navy">
                  <span>Monthly Patient Visits per Campus</span>
                  <span className="font-mono tabular-nums">{monthlyVisits.toLocaleString()} visits/mo</span>
                </div>
                <input
                  type="range"
                  min={300}
                  max={15000}
                  step={100}
                  value={monthlyVisits}
                  onChange={(e) => setMonthlyVisits(Number(e.target.value))}
                  className="w-full accent-navy cursor-pointer"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs font-semibold text-navy">
                  <span>Hospital Campuses / Clinics</span>
                  <span className="font-mono tabular-nums">{campuses} {campuses === 1 ? 'campus' : 'campuses'}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={25}
                  step={1}
                  value={campuses}
                  onChange={(e) => setCampuses(Number(e.target.value))}
                  className="w-full accent-navy cursor-pointer"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <div className="bg-white border border-slate-200 rounded-md p-4 space-y-1">
                <div className="text-xs text-slate-500">Annual Money Saved</div>
                <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-emerald-800">
                  {formatMoney(hospitalSavings.totalAnnualSavingsUsd)}
                </div>
                <div className="text-[11px] text-slate-500">
                  {hospitalSavings.sheetsAvoided.toLocaleString()} sheets + redesigns avoided
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-md p-4 space-y-1">
                <div className="text-xs text-slate-500">Staff Time Saved / Yr</div>
                <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-navy">
                  {hospitalSavings.annualStaffHoursSaved.toLocaleString()} hrs
                </div>
                <div className="text-[11px] text-slate-500">
                  Clinician, nursing &amp; records hours
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-md p-4 space-y-1">
                <div className="text-xs text-slate-500">Floor Space Reclaimed</div>
                <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-teal-800">
                  {hospitalSavings.floorSpaceSqmFreed} m²
                </div>
                <div className="text-[11px] text-slate-500">
                  ~{hospitalSavings.cabinetsEliminated} steel cabinets eliminated/yr
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-md p-4 space-y-1">
                <div className="text-xs text-slate-500">Chart Errors Prevented</div>
                <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-red-700">
                  {hospitalSavings.errorsPrevented.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500">
                  Missing fields, illegible notes &amp; drift
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <p className="text-xs text-slate-600">
              Want the full breakdown of everything OPES CDMS does (and does not do) before deciding?
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/what-is-opes-cdms')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy hover:text-teal-800 cursor-pointer"
            >
              <span>Read “What Is OPES CDMS?”</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>
        </section>
      </div>

      {checkoutPlan && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-md max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-navy">{checkoutPlan.name}</h3>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  ${(checkoutPlan.monthlyUsdCents / 100).toFixed(2)} USD / {checkoutPlan.monthlyXaf.toLocaleString()} XAF
                  monthly
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label={t('price.closeCheckout')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('PAYPAL')}
                className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md border text-xs font-semibold cursor-pointer ${
                  paymentMethod === 'PAYPAL'
                    ? 'border-navy bg-navy text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>PayPal</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('MTN_MOMO')}
                className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md border text-xs font-semibold cursor-pointer ${
                  paymentMethod === 'MTN_MOMO'
                    ? 'border-navy bg-navy text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span>MTN MoMo</span>
              </button>
            </div>

            {checkoutError && (
              <div className="border border-red-200 bg-red-50 text-red-800 rounded-md px-3 py-2 text-xs">
                {checkoutError}
              </div>
            )}
            {checkoutMessage && (
              <div className="border border-emerald-200 bg-emerald-50 text-emerald-900 rounded-md px-3 py-2 text-xs">
                {checkoutMessage}
              </div>
            )}

            <form onSubmit={handleCheckout} className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{t('price.hospitalOrgName')} *</span>
                <input
                  type="text"
                  required
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{t('price.billingEmail')} *</span>
                <input
                  type="email"
                  required
                  value={payerEmail}
                  onChange={(e) => setPayerEmail(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                />
              </label>

              {paymentMethod === 'MTN_MOMO' && (
                <div className="grid grid-cols-3 gap-2">
                  <label className="col-span-2 block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">{t('price.momoPhone')} *</span>
                    <input
                      type="tel"
                      dir="ltr"
                      required
                      value={momoPhone}
                      onChange={(e) => setMomoPhone(e.target.value)}
                      placeholder="237670000000"
                      className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">{t('price.currency')}</span>
                    <select
                      value={momoCurrency}
                      onChange={(e) => setMomoCurrency(e.target.value as typeof momoCurrency)}
                      className="w-full h-10 rounded-md border border-slate-300 bg-white px-2 text-sm"
                    >
                      <option value="XAF">XAF</option>
                      <option value="XOF">XOF</option>
                      <option value="EUR">EUR</option>
                      <option value="UGX">UGX</option>
                      <option value="GHS">GHS</option>
                      <option value="RWF">RWF</option>
                      <option value="ZMW">ZMW</option>
                    </select>
                  </label>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] w-full rounded-md bg-navy text-white text-sm font-semibold hover:bg-navy-hover disabled:opacity-60 cursor-pointer"
              >
                {submitting
                  ? t('price.processing')
                  : paymentMethod === 'PAYPAL'
                    ? t('price.continuePaypal')
                    : t('price.sendMomo')}
              </button>
            </form>
          </div>
        </div>
      )}
    </PublicChrome>
  );
}
