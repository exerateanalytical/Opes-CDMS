export type DeveloperPlanCode = 'SANDBOX' | 'STARTER' | 'GROWTH' | 'ENTERPRISE_OEM';

export interface DeveloperApiPlan {
  code: DeveloperPlanCode;
  name: string;
  audience: string;
  tagline: string;
  monthlyUsd: number;
  monthlyXaf: number;
  competitorTypicalMonthlyUsd: number;
  competitorBenchmarkNote: string;
  savingsLabel: string;
  annualDiscountPct: number;
  monthlyCallLimit: number;
  monthlyRenderLimit: number;
  templateAccessLimit: number | 'ALL';
  overagePer1kCallsUsd: number;
  overagePer1kCallsCents: number;
  overagePerRenderUsd: number;
  whiteLabel: boolean;
  languagesIncluded: number;
  includesCssBundle: boolean;
  includesEmbedSdk: boolean;
  includesCdsAndFhir: boolean;
  includesWebhooks: boolean;
  includesQrVerification: boolean;
  slaUptime: string;
  highlights: string[];
}

export const DEVELOPER_API_PLANS: DeveloperApiPlan[] = [
  {
    code: 'SANDBOX',
    name: 'Developer Sandbox',
    audience: 'For solo builders & prototypes',
    tagline: 'Test blueprint imports, CSS styling, and interactive iframe embeds free forever.',
    monthlyUsd: 0,
    monthlyXaf: 0,
    competitorTypicalMonthlyUsd: 0,
    competitorBenchmarkNote: 'Others cap free sandboxes at 14-day trials',
    savingsLabel: 'Free forever sandbox',
    annualDiscountPct: 0,
    monthlyCallLimit: 5_000,
    monthlyRenderLimit: 100,
    templateAccessLimit: 25,
    overagePer1kCallsUsd: 0,
    overagePer1kCallsCents: 0,
    overagePerRenderUsd: 0,
    whiteLabel: false,
    languagesIncluded: 2,
    includesCssBundle: true,
    includesEmbedSdk: true,
    includesCdsAndFhir: false,
    includesWebhooks: false,
    includesQrVerification: true,
    slaUptime: 'Best-effort',
    highlights: [
      '5,000 API calls / month & 100 live form submissions',
      '25 curated clinical forms across ER, Lab, Maternity & Rx',
      'Full field schema, semantic color tokens & standalone CSS',
      'Embeddable JS SDK & iframe renderer with OPES attribution',
    ],
  },
  {
    code: 'STARTER',
    name: 'Clinic EMR Starter',
    audience: 'For early-stage EMR & clinic SaaS',
    tagline: 'Ship all 1,358+ clinical documents inside your EMR without hiring a forms team.',
    monthlyUsd: 99,
    monthlyXaf: 60_000,
    competitorTypicalMonthlyUsd: 249,
    competitorBenchmarkNote: 'Comparable form APIs charge $200–$300/mo without clinical templates',
    savingsLabel: '2×+ cheaper · Save 60%',
    annualDiscountPct: 20,
    monthlyCallLimit: 100_000,
    monthlyRenderLimit: 2_500,
    templateAccessLimit: 'ALL',
    overagePer1kCallsUsd: 0.4,
    overagePer1kCallsCents: 40,
    overagePerRenderUsd: 0.03,
    whiteLabel: false,
    languagesIncluded: 6,
    includesCssBundle: true,
    includesEmbedSdk: true,
    includesCdsAndFhir: true,
    includesWebhooks: true,
    includesQrVerification: true,
    slaUptime: '99.5%',
    highlights: [
      '100,000 API calls & 2,500 verified form submissions / month',
      'All 1,358+ templates (Hospital, Lab, Imaging, WHO IDSR, Dental)',
      'LOINC/ICD-10 coding, clinical safety CDS & FHIR R4 export',
      'Real-time signed webhooks & QR authenticity certificates',
    ],
  },
  {
    code: 'GROWTH',
    name: 'IHIS & Multi-Hospital SaaS',
    audience: 'For scaling EMRs & health networks',
    tagline: 'Full white-label theming, 20 languages, and high-throughput clinical rendering.',
    monthlyUsd: 349,
    monthlyXaf: 210_000,
    competitorTypicalMonthlyUsd: 799,
    competitorBenchmarkNote: 'Form.io / white-label form engines average $700–$1,200/mo',
    savingsLabel: '2×+ cheaper · Save 56%',
    annualDiscountPct: 20,
    monthlyCallLimit: 500_000,
    monthlyRenderLimit: 15_000,
    templateAccessLimit: 'ALL',
    overagePer1kCallsUsd: 0.25,
    overagePer1kCallsCents: 25,
    overagePerRenderUsd: 0.015,
    whiteLabel: true,
    languagesIncluded: 20,
    includesCssBundle: true,
    includesEmbedSdk: true,
    includesCdsAndFhir: true,
    includesWebhooks: true,
    includesQrVerification: true,
    slaUptime: '99.9%',
    highlights: [
      '500,000 API calls & 15,000 verified form submissions / month',
      '100% White-Label: inject your EMR colors, logo, fonts & zero OPES badge',
      'All 20 clinical languages (EN, FR, AR, SW, HA, PT, ES, ZH & RTL)',
      'Pediatric/Renal CDS engine, DICOM links & DHIS2 IDSR export',
    ],
  },
  {
    code: 'ENTERPRISE_OEM',
    name: 'National Health & EMR OEM',
    audience: 'For large EMR vendors & Ministries',
    tagline: 'OEM sub-key provisioning, air-gapped sync, BAA/HIPAA, and per-hospital revenue share.',
    monthlyUsd: 1_250,
    monthlyXaf: 750_000,
    competitorTypicalMonthlyUsd: 2_500,
    competitorBenchmarkNote: 'HIPAA FHIR + form library suites average $2,500–$3,800/mo',
    savingsLabel: '2× cheaper · Save 50%+',
    annualDiscountPct: 25,
    monthlyCallLimit: 5_000_000,
    monthlyRenderLimit: 100_000,
    templateAccessLimit: 'ALL',
    overagePer1kCallsUsd: 0.12,
    overagePer1kCallsCents: 12,
    overagePerRenderUsd: 0.008,
    whiteLabel: true,
    languagesIncluded: 20,
    includesCssBundle: true,
    includesEmbedSdk: true,
    includesCdsAndFhir: true,
    includesWebhooks: true,
    includesQrVerification: true,
    slaUptime: '99.95% Dedicated',
    highlights: [
      '5,000,000 API calls & 100,000 submissions / month (volume tiers available)',
      'Multi-tenant OEM sub-keys so you resell OPES forms to your hospital clients',
      'Offline/Air-gapped template bundle snapshots & custom MOH disease packs',
      'Dedicated SLA, HIPAA/GDPR BAA & private VPC or on-premise mirror',
    ],
  },
];

export function getDeveloperApiPlan(code: string): DeveloperApiPlan {
  const upper = code.trim().toUpperCase();
  return (
    DEVELOPER_API_PLANS.find((p) => p.code === upper) ?? DEVELOPER_API_PLANS[0]!
  );
}

export interface ApiCostEstimateInput {
  facilitiesCount: number;
  formsPerFacilityPerMonth: number;
  apiCallsPerForm?: number; // blueprint + prefill + validation + submit + export (default ~8)
  needsWhiteLabel: boolean;
  needsMultilingual20: boolean;
  billingCycle: 'monthly' | 'annual';
}

export interface ApiCostEstimateResult {
  recommendedPlan: DeveloperApiPlan;
  estimatedMonthlyForms: number;
  estimatedMonthlyCalls: number;
  baseMonthlyUsd: number;
  overageCallsUsd: number;
  overageRendersUsd: number;
  totalMonthlyUsd: number;
  totalMonthlyXaf: number;
  effectiveCostPerFormUsd: number;
  inHouseBuildCostUsd: number;
  annualEngineeringSavingsUsd: number;
}

export function calculateDeveloperApiEstimate(
  input: ApiCostEstimateInput,
): ApiCostEstimateResult {
  const facilities = Math.max(1, Math.min(5000, Math.round(input.facilitiesCount || 1)));
  const formsPerFac = Math.max(10, Math.min(200_000, Math.round(input.formsPerFacilityPerMonth || 200)));
  const callsPerForm = Math.max(2, Math.min(40, Math.round(input.apiCallsPerForm || 8)));

  const estimatedMonthlyForms = facilities * formsPerFac;
  const estimatedMonthlyCalls = estimatedMonthlyForms * callsPerForm;

  // Choose lowest total-cost plan that satisfies feature flags
  const eligible = DEVELOPER_API_PLANS.filter((p) => {
    if (p.code === 'SANDBOX' && (estimatedMonthlyForms > 100 || estimatedMonthlyCalls > 5_000 || facilities > 1)) {
      return false;
    }
    if (input.needsWhiteLabel && !p.whiteLabel) return false;
    if (input.needsMultilingual20 && p.languagesIncluded < 20) return false;
    return true;
  });

  const candidates = eligible.length > 0 ? eligible : [DEVELOPER_API_PLANS[DEVELOPER_API_PLANS.length - 1]!];

  let best: {
    plan: DeveloperApiPlan;
    base: number;
    overCalls: number;
    overRenders: number;
    total: number;
  } | null = null;

  for (const plan of candidates) {
    const discountMult = input.billingCycle === 'annual' ? 1 - plan.annualDiscountPct / 100 : 1;
    const base = Math.round(plan.monthlyUsd * discountMult * 100) / 100;
    const extraCalls = Math.max(0, estimatedMonthlyCalls - plan.monthlyCallLimit);
    const extraRenders = Math.max(0, estimatedMonthlyForms - plan.monthlyRenderLimit);
    const overCalls = Math.round((extraCalls / 1000) * plan.overagePer1kCallsUsd * 100) / 100;
    const overRenders = Math.round(extraRenders * plan.overagePerRenderUsd * 100) / 100;
    const total = Math.round((base + overCalls + overRenders) * 100) / 100;
    if (!best || total < best.total) {
      best = {plan, base, overCalls, overRenders, total};
    }
  }

  const chosen = best!;
  const effectiveCostPerFormUsd =
    estimatedMonthlyForms > 0
      ? Number((chosen.total / estimatedMonthlyForms).toFixed(4))
      : 0;

  // Conservative benchmark: building & maintaining 1,358 clinical forms (design, medical review,
  // 20-language translation, color-coding, FHIR R4, CDS & QR security) takes ~2 engineers + 1 clinical informaticist (~$180k/yr)
  const inHouseBuildCostUsd = 180_000;
  const annualEngineeringSavingsUsd = Math.max(0, Math.round(inHouseBuildCostUsd - chosen.total * 12));

  return {
    recommendedPlan: chosen.plan,
    estimatedMonthlyForms,
    estimatedMonthlyCalls,
    baseMonthlyUsd: chosen.base,
    overageCallsUsd: chosen.overCalls,
    overageRendersUsd: chosen.overRenders,
    totalMonthlyUsd: chosen.total,
    totalMonthlyXaf: Math.round(chosen.total * 600),
    effectiveCostPerFormUsd,
    inHouseBuildCostUsd,
    annualEngineeringSavingsUsd,
  };
}

export interface MonetizationPlaybookItem {
  id: string;
  title: string;
  modelType: string;
  pricingRange: string;
  marginProfile: string;
  howItWorks: string;
  targetBuyers: string;
}

export const API_MONETIZATION_PLAYBOOK: MonetizationPlaybookItem[] = [
  {
    id: 'hybrid-platform-metered',
    title: '1. Hybrid SaaS Base + Metered Form Submissions',
    modelType: 'Recurring + Usage',
    pricingRange: '$99–$1,250/mo + $0.008–$0.03 per submitted form',
    marginProfile: '85–92% gross margin',
    howItWorks:
      'Charge a predictable monthly platform fee for catalog access and embed SDK, then meter billable clinical submissions and PDF/FHIR generations. Costs scale effortlessly with the customer EMR’s hospital growth (like Stripe or Twilio).',
    targetBuyers: 'EMR startups, clinic SaaS, telemedicine apps, LIMS vendors',
  },
  {
    id: 'oem-per-facility',
    title: '2. White-Label OEM Per-Facility Seat Licensing',
    modelType: 'B2B2B OEM Revenue Share',
    pricingRange: '$15–$45 / active hospital / month (or 10% module rev-share)',
    marginProfile: 'High LTV, near-zero churn',
    howItWorks:
      'Allow major African & global IHIS vendors (e.g., Medicuria, OpenMRS integrators, hospital ERP vendors) to embed all 1,358 OPES templates under their own brand via OEM sub-keys. You collect recurring wholesale fees per deployed facility.',
    targetBuyers: 'Enterprise IHIS vendors, regional hospital networks, ERP platforms',
  },
  {
    id: 'qr-verification-seal',
    title: '3. Cryptographic QR Authenticity & Trust Seal Micro-Fee',
    modelType: 'Transaction Fee',
    pricingRange: '$0.05–$0.25 per verified official certificate (Medical Fitness, Birth, Yellow Fever, Lab)',
    marginProfile: '95%+ gross margin',
    howItWorks:
      'Embassies, airlines, insurers, and employers need forgery-proof lab reports and medical certificates. Charge a tiny verification-minting fee whenever an external EMR seals an official certificate with an OPES QR + RFC 3161 timestamp.',
    targetBuyers: 'Diagnostic labs, travel vaccination clinics, occupational health centers, insurers',
  },
  {
    id: 'specialty-packs',
    title: '4. Regulated Specialty & National Surveillance Form Packs',
    modelType: 'Add-On Subscription',
    pricingRange: '$49–$299/mo per compliance pack',
    marginProfile: 'High expansion ARPU',
    howItWorks:
      'Keep standard OPD/admission templates on Starter, and monetize continuously updated regulatory packs: WHO IDSR Epidemic Pack (Malaria/Ebola/Mpox/Yellow Fever), MOH National Registers, Oncology/ICU, Dental/Ophthalmology, and CNPS/NHIS Insurance Claim Packs.',
    targetBuyers: 'Multi-specialty hospitals, NGOs, Ministries of Health, research cohorts',
  },
  {
    id: 'cds-fhir-intelligence',
    title: '5. Clinical Decision Support (CDS) & FHIR/DHIS2 Pipeline Add-On',
    modelType: 'Value-Based Tier Upgrade',
    pricingRange: '+$149–$499/mo per tenant',
    marginProfile: 'Strong enterprise moat',
    howItWorks:
      'EMRs don’t just want blank forms—they want panic-value alerts, pediatric mg/kg/day dosing checks, LOINC/ICD-10 auto-coding, and 1-click DHIS2/FHIR R4 export. Gate these automated intelligence engines on Growth & Enterprise tiers.',
    targetBuyers: 'Accredited hospitals, JCI/ISO labs, national health agencies',
  },
  {
    id: 'template-marketplace',
    title: '6. Custom Form Digitization Service & Clinical Template Marketplace',
    modelType: 'Services + 70/30 Marketplace Split',
    pricingRange: '$250–$1,500 one-time custom hospital pack + 30% platform cut',
    marginProfile: 'Immediate cashflow + network effect',
    howItWorks:
      'Offer rapid 48-hour AI-assisted digitization of a hospital’s legacy paper registers into OPES API blueprints, and let specialist medical societies publish certified specialty forms on a marketplace with a 70/30 revenue split.',
    targetBuyers: 'Teaching hospitals, medical associations, international NGOs',
  },
];
