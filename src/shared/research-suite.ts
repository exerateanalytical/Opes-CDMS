export interface DiaTmfZoneDef {
  code: string;
  name: string;
  shortName: string;
  description: string;
  coreArtifacts: Array<{
    artifactCode: string;
    sectionCode: string;
    name: string;
    level: 'TRIAL' | 'COUNTRY' | 'SITE';
    templateCode: string;
    inspectionCritical: boolean;
    tracksExpiry?: boolean;
  }>;
}

export const DIA_TMF_ZONES: DiaTmfZoneDef[] = [
  {
    code: '01',
    name: 'Zone 01 · Trial Management',
    shortName: 'Trial Mgmt',
    description: 'TMF plan, governance charters, risk management (QTL), team contacts, and master tracking.',
    coreArtifacts: [
      {artifactCode: '01.01.01', sectionCode: '01.01', name: 'Trial Master File (TMF) Plan', level: 'TRIAL', templateCode: 'ETMF-Z01-001', inspectionCritical: true},
      {artifactCode: '01.01.03', sectionCode: '01.01', name: 'Clinical Trial Governance & Communication Plan', level: 'TRIAL', templateCode: 'ETMF-Z01-002', inspectionCritical: false},
      {artifactCode: '01.01.09', sectionCode: '01.01', name: 'Trial Risk Management & QTL Plan', level: 'TRIAL', templateCode: 'ETMF-Z01-003', inspectionCritical: true},
      {artifactCode: '01.03.01', sectionCode: '01.03', name: 'Clinical Trial Monitoring Plan (CMP) & SDV Strategy', level: 'TRIAL', templateCode: 'ETMF-Z01-004', inspectionCritical: true},
      {artifactCode: '01.01.05', sectionCode: '01.01', name: 'Trial Team Roster, Contact Directory & Kick-Off Minutes', level: 'TRIAL', templateCode: 'ETMF-Z01-005', inspectionCritical: true},
    ],
  },
  {
    code: '02',
    name: 'Zone 02 · Central Trial Documents',
    shortName: 'Central Docs',
    description: 'Master protocol, amendments, Investigator’s Brochure (IB), master ICF, aCRF guidelines, and clinical trial insurance.',
    coreArtifacts: [
      {artifactCode: '02.01.02', sectionCode: '02.01', name: 'Clinical Study Protocol & Signature Page', level: 'TRIAL', templateCode: 'ETMF-Z02-001', inspectionCritical: true},
      {artifactCode: '02.01.01', sectionCode: '02.01', name: 'Investigator’s Brochure (IB) & Receipt Log', level: 'TRIAL', templateCode: 'ETMF-Z02-002', inspectionCritical: true},
      {artifactCode: '02.02.01', sectionCode: '02.02', name: 'Master Informed Consent Form (ICF)', level: 'TRIAL', templateCode: 'ETMF-Z02-003', inspectionCritical: true},
      {artifactCode: '02.03.01', sectionCode: '02.03', name: 'Clinical Trial Insurance & Sponsor Indemnity', level: 'TRIAL', templateCode: 'ETMF-Z02-004', inspectionCritical: true, tracksExpiry: true},
      {artifactCode: '02.01.04', sectionCode: '02.01', name: 'CRF Completion Guidelines & Annotated aCRF (CDISC)', level: 'TRIAL', templateCode: 'ETMF-Z02-005', inspectionCritical: true},
      {artifactCode: '02.01.03', sectionCode: '02.01', name: 'Protocol Amendment Log & Summary of Changes', level: 'TRIAL', templateCode: 'ETMF-Z02-006', inspectionCritical: true},
    ],
  },
  {
    code: '03',
    name: 'Zone 03 · Regulatory',
    shortName: 'Regulatory',
    description: 'CTA / IND / Ministry of Health dossiers, import permits, annual renewals, and public registry confirmations.',
    coreArtifacts: [
      {artifactCode: '03.01.01', sectionCode: '03.01', name: 'Regulatory Authority (CTA/IND/MoH) Submission', level: 'COUNTRY', templateCode: 'ETMF-Z03-001', inspectionCritical: true},
      {artifactCode: '03.01.02', sectionCode: '03.01', name: 'Regulatory Approval & IP Import Permit', level: 'COUNTRY', templateCode: 'ETMF-Z03-002', inspectionCritical: true, tracksExpiry: true},
      {artifactCode: '03.04.01', sectionCode: '03.04', name: 'Public Trial Registry (PACTR / ClinicalTrials.gov)', level: 'TRIAL', templateCode: 'ETMF-Z03-003', inspectionCritical: false},
      {artifactCode: '03.02.01', sectionCode: '03.02', name: 'Annual Regulatory Progress Report & IND/CTA Renewal', level: 'COUNTRY', templateCode: 'ETMF-Z03-004', inspectionCritical: true, tracksExpiry: true},
    ],
  },
  {
    code: '04',
    name: 'Zone 04 · IRB / IEC & Other Committees',
    shortName: 'IRB / Ethics',
    description: 'Ethics committee submissions, approval letters, continuing renewals, committee rosters, and DSMB charters/minutes.',
    coreArtifacts: [
      {artifactCode: '04.01.02', sectionCode: '04.01', name: 'IRB / Ethics Committee Approval Letter', level: 'SITE', templateCode: 'ETMF-Z04-001', inspectionCritical: true, tracksExpiry: true},
      {artifactCode: '04.01.04', sectionCode: '04.01', name: 'IRB / IEC Composition & Compliance Statement', level: 'SITE', templateCode: 'ETMF-Z04-002', inspectionCritical: true},
      {artifactCode: '04.03.01', sectionCode: '04.03', name: 'DSMB Charter & Safety Review Minutes', level: 'TRIAL', templateCode: 'ETMF-Z04-003', inspectionCritical: true},
      {artifactCode: '04.01.03', sectionCode: '04.01', name: 'IRB Continuing Review, Annual Renewal & Closure Notice', level: 'SITE', templateCode: 'ETMF-Z04-004', inspectionCritical: true, tracksExpiry: true},
    ],
  },
  {
    code: '05',
    name: 'Zone 05 · Site Management',
    shortName: 'Site Mgmt',
    description: 'Site qualification, CTA agreements, facility calibration, initiation, delegation logs, CVs/GCP, financial disclosure, monitoring, and close-out.',
    coreArtifacts: [
      {artifactCode: '05.01.02', sectionCode: '05.01', name: 'Site Qualification & Feasibility Report', level: 'SITE', templateCode: 'ETMF-Z05-001', inspectionCritical: false},
      {artifactCode: '05.04.01', sectionCode: '05.04', name: 'Site Initiation Visit (SIV) Report', level: 'SITE', templateCode: 'ETMF-Z05-002', inspectionCritical: true},
      {artifactCode: '05.02.18', sectionCode: '05.02', name: 'Site Delegation of Authority (DOA) & Signature Log', level: 'SITE', templateCode: 'ETMF-Z05-003', inspectionCritical: true},
      {artifactCode: '05.02.04', sectionCode: '05.02', name: 'Investigator CV, Medical License & GCP Certificate', level: 'SITE', templateCode: 'ETMF-Z05-004', inspectionCritical: true, tracksExpiry: true},
      {artifactCode: '05.02.02', sectionCode: '05.02', name: 'Financial Disclosure (FDA 1572 / COI)', level: 'SITE', templateCode: 'ETMF-Z05-005', inspectionCritical: true},
      {artifactCode: '05.04.03', sectionCode: '05.04', name: 'Interim Monitoring Visit (IMV) Report', level: 'SITE', templateCode: 'ETMF-Z05-006', inspectionCritical: true},
      {artifactCode: '05.04.06', sectionCode: '05.04', name: 'Subject Screening & Enrollment Master Log', level: 'SITE', templateCode: 'ETMF-Z05-007', inspectionCritical: true},
      {artifactCode: '05.04.08', sectionCode: '05.04', name: 'Site Close-Out Visit (COV) & Archive Report', level: 'SITE', templateCode: 'ETMF-Z05-008', inspectionCritical: true},
      {artifactCode: '05.02.10', sectionCode: '05.02', name: 'Site Protocol & EDC/eTMF Staff Training Log', level: 'SITE', templateCode: 'ETMF-Z05-009', inspectionCritical: true},
      {artifactCode: '05.02.01', sectionCode: '05.02', name: 'Executed Clinical Trial Agreement (CTA) & Site Budget', level: 'SITE', templateCode: 'ETMF-Z05-010', inspectionCritical: true},
      {artifactCode: '05.03.01', sectionCode: '05.03', name: 'Site Facility, Equipment Calibration & Pharmacy Inspection Checklist', level: 'SITE', templateCode: 'ETMF-Z05-011', inspectionCritical: true, tracksExpiry: true},
    ],
  },
  {
    code: '06',
    name: 'Zone 06 · IP & Trial Supplies',
    shortName: 'IP & Supplies',
    description: 'Investigational product labeling/IWRS specs, accountability, cold-chain temperature logs, CoA, and destruction records.',
    coreArtifacts: [
      {artifactCode: '06.02.01', sectionCode: '06.02', name: 'IP Pharmacy Accountability & Dispensing Log', level: 'SITE', templateCode: 'ETMF-Z06-001', inspectionCritical: true},
      {artifactCode: '06.02.03', sectionCode: '06.02', name: 'Cold-Chain Storage & Excursion Log', level: 'SITE', templateCode: 'ETMF-Z06-002', inspectionCritical: true},
      {artifactCode: '06.02.06', sectionCode: '06.02', name: 'IP Shipment, CoA & Destruction Certificate', level: 'SITE', templateCode: 'ETMF-Z06-003', inspectionCritical: true},
      {artifactCode: '06.01.01', sectionCode: '06.01', name: 'IP Labeling, Randomization & Emergency Unblinding IWRS Spec', level: 'TRIAL', templateCode: 'ETMF-Z06-004', inspectionCritical: true},
    ],
  },
  {
    code: '07',
    name: 'Zone 07 · Safety Reporting',
    shortName: 'Safety',
    description: 'Pharmacovigilance plans, SAE/SUSAR expedited notifications, Investigator Safety Letters, and annual DSUR submissions.',
    coreArtifacts: [
      {artifactCode: '07.01.01', sectionCode: '07.01', name: 'Pharmacovigilance Safety Management Plan', level: 'TRIAL', templateCode: 'ETMF-Z07-001', inspectionCritical: true},
      {artifactCode: '07.02.01', sectionCode: '07.02', name: 'Expedited SUSAR & DSUR Notification Log', level: 'TRIAL', templateCode: 'ETMF-Z07-002', inspectionCritical: true},
      {artifactCode: '07.02.02', sectionCode: '07.02', name: 'Investigator Safety Letter (CIOMS/MedWatch) Receipt & PI Sign-Off', level: 'SITE', templateCode: 'ETMF-Z07-003', inspectionCritical: true},
    ],
  },
  {
    code: '08',
    name: 'Zone 08 · Central & Local Testing',
    shortName: 'Labs & Testing',
    description: 'Laboratory accreditation, normal reference ranges, EQA proficiency testing, and specimen chain-of-custody records.',
    coreArtifacts: [
      {artifactCode: '08.01.01', sectionCode: '08.01', name: 'Lab Accreditation & Normal Reference Ranges', level: 'SITE', templateCode: 'ETMF-Z08-001', inspectionCritical: true, tracksExpiry: true},
      {artifactCode: '08.02.02', sectionCode: '08.02', name: 'Biological Specimen Chain-of-Custody Log', level: 'SITE', templateCode: 'ETMF-Z08-002', inspectionCritical: false},
      {artifactCode: '08.01.02', sectionCode: '08.01', name: 'Lab Equipment Calibration & EQA Proficiency Testing Certificate', level: 'SITE', templateCode: 'ETMF-Z08-003', inspectionCritical: true, tracksExpiry: true},
    ],
  },
  {
    code: '09',
    name: 'Zone 09 · Third Parties',
    shortName: 'Third Parties',
    description: 'CRO / vendor qualification audits, Transfer of Regulatory Obligations (TORO), and ongoing vendor oversight CAPAs.',
    coreArtifacts: [
      {artifactCode: '09.01.01', sectionCode: '09.01', name: 'CRO Qualification & Transfer of Obligations (TORO)', level: 'TRIAL', templateCode: 'ETMF-Z09-001', inspectionCritical: true},
      {artifactCode: '09.02.01', sectionCode: '09.02', name: 'Third-Party Vendor Oversight, Audit & CAPA Log', level: 'TRIAL', templateCode: 'ETMF-Z09-002', inspectionCritical: true},
    ],
  },
  {
    code: '10',
    name: 'Zone 10 · Data Management',
    shortName: 'Data Mgmt',
    description: 'Data Management Plan (DMP), MedDRA/WHO-DD coding, SAE-to-EDC safety reconciliation, edit check specs, and 21 CFR Part 11 CSV validation.',
    coreArtifacts: [
      {artifactCode: '10.01.01', sectionCode: '10.01', name: 'Data Management Plan (DMP) & Edit Checks', level: 'TRIAL', templateCode: 'ETMF-Z10-001', inspectionCritical: true},
      {artifactCode: '10.02.01', sectionCode: '10.02', name: 'Computer System Validation (CSV IQ/OQ/PQ) Record', level: 'TRIAL', templateCode: 'ETMF-Z10-002', inspectionCritical: true},
      {artifactCode: '10.01.02', sectionCode: '10.01', name: 'Medical Coding Plan (MedDRA/WHO-DD) & SAE-to-EDC Reconciliation', level: 'TRIAL', templateCode: 'ETMF-Z10-003', inspectionCritical: true},
    ],
  },
  {
    code: '11',
    name: 'Zone 11 · Statistics',
    shortName: 'Statistics',
    description: 'Statistical Analysis Plan (SAP), Blinded Data Review Meeting (BDRM) minutes, randomization code custody, and Clinical Study Report sign-off.',
    coreArtifacts: [
      {artifactCode: '11.01.01', sectionCode: '11.01', name: 'Statistical Analysis Plan (SAP) & Randomization Code', level: 'TRIAL', templateCode: 'ETMF-Z11-001', inspectionCritical: true},
      {artifactCode: '11.02.01', sectionCode: '11.02', name: 'Clinical Study Report (ICH E3 CSR) & Lay Summary', level: 'TRIAL', templateCode: 'ETMF-Z11-002', inspectionCritical: true},
      {artifactCode: '11.01.02', sectionCode: '11.01', name: 'Blinded Data Review Meeting (BDRM) Minutes & TFL QC Sign-Off', level: 'TRIAL', templateCode: 'ETMF-Z11-003', inspectionCritical: true},
    ],
  },
];

export const PART_11_SIGNATURE_MEANINGS = [
  {code: 'AUTHORSHIP', label: 'Authorship — I attest that I entered/authored this clinical record accurately.'},
  {code: 'PRINCIPAL_INVESTIGATOR_APPROVAL', label: 'Principal Investigator Approval — I have reviewed and approve this casebook/document per ICH-GCP.'},
  {code: 'SDV_VERIFICATION', label: 'CRA Source Data Verification (SDV) — Verified against original hospital source records.'},
  {code: 'QUALITY_REVIEW', label: 'eTMF Quality Control Approval — Artifact verified complete, legible, and properly filed.'},
  {code: 'DATA_MANAGEMENT_LOCK', label: 'Data Management Lock — All queries resolved; record locked for statistical analysis.'},
  {code: 'REGULATORY_SUBMISSION', label: 'Regulatory / Ethics Submission Approval — Authorized for official regulatory filing.'},
] as const;

export interface StudyVisitScheduleItem {
  visitCode: string;
  visitLabel: string;
  targetDay: number;
  windowDays: number;
  crfTemplateCodes: string[];
}

export const DEFAULT_STUDY_VISIT_SCHEDULE: StudyVisitScheduleItem[] = [
  {
    visitCode: 'V1_SCREEN',
    visitLabel: 'V1 · Screening & Consent',
    targetDay: -3,
    windowDays: 3,
    crfTemplateCodes: ['EDC-CRF-001', 'EDC-CRF-002', 'EDC-CRF-004'],
  },
  {
    visitCode: 'V2_BASE',
    visitLabel: 'V2 · Day 0 Randomization',
    targetDay: 0,
    windowDays: 0,
    crfTemplateCodes: ['EDC-CRF-003', 'EDC-CRF-007', 'EDC-CRF-009', 'EDC-CRF-013'],
  },
  {
    visitCode: 'V3_D7',
    visitLabel: 'V3 · Day 7 Safety & Labs',
    targetDay: 7,
    windowDays: 2,
    crfTemplateCodes: ['EDC-CRF-007', 'EDC-CRF-010', 'EDC-CRF-016', 'EDC-CRF-021'],
  },
  {
    visitCode: 'V4_D28',
    visitLabel: 'V4 · Day 28 Endpoint',
    targetDay: 28,
    windowDays: 3,
    crfTemplateCodes: ['EDC-CRF-020', 'EDC-CRF-015', 'EDC-CRF-016'],
  },
  {
    visitCode: 'V5_EOS',
    visitLabel: 'V5 · End of Study & PI Sign-Off',
    targetDay: 42,
    windowDays: 5,
    crfTemplateCodes: ['EDC-CRF-027', 'EDC-CRF-031'],
  },
];

export interface ResearchSuitePlan {
  code: 'ACADEMIC_NGO' | 'TRIAL_PRO' | 'CRO_ENTERPRISE';
  name: string;
  audience: string;
  monthlyUsd: number;
  monthlyXaf: number;
  competitorMonthlyUsd: number;
  savingsLabel: string;
  limits: string;
  highlights: string[];
  featured?: boolean;
}

export const RESEARCH_SUITE_PLANS: ResearchSuitePlan[] = [
  {
    code: 'ACADEMIC_NGO',
    name: 'Academic & NGO Study Starter',
    audience: 'For teaching hospitals, university trials & NGO cohorts',
    monthlyUsd: 299,
    monthlyXaf: 180_000,
    competitorMonthlyUsd: 900,
    savingsLabel: '3× cheaper · Save 67%',
    limits: 'Up to 2 active studies · 5 sites · 1,000 subjects',
    highlights: [
      'All 88 Research EDC eCRFs & DIA eTMF Templates (Zones 01–11)',
      'Automated Gap Scanner for missing forms, eTMF docs & incomplete fields',
      'eSource bridge from Hospital CDMS patient records (zero double entry)',
      'Offline-first PWA eCRF capture in 20 languages, SDV & CDISC ODM/SDTM export',
    ],
  },
  {
    code: 'TRIAL_PRO',
    name: 'Clinical Trial Pro (EDC + eTMF)',
    audience: 'For Phase I–IV multi-center studies & regional CROs',
    monthlyUsd: 699,
    monthlyXaf: 420_000,
    competitorMonthlyUsd: 2_500,
    savingsLabel: '3.5× cheaper · Save 72%',
    limits: 'Up to 10 active studies · 50 sites · 15,000 subjects',
    featured: true,
    highlights: [
      'Complete eTMF (DIA v3.3.1 Zones 01–11) + Automated Gap & Expiry Scanner',
      '21 CFR Part 11 / ICH-GCP E6(R3) electronic signatures & hash-chained audit',
      'Automated edit checks, SAE 24-hour alerts & Read-Only Regulatory Inspector Mode',
      'Study Database Soft/Hard Lock, IRB/License expiry alerts & QR-sealed PDFs',
    ],
  },
  {
    code: 'CRO_ENTERPRISE',
    name: 'Sponsor & CRO Enterprise Suite',
    audience: 'For multi-country sponsors, vaccine trials & national networks',
    monthlyUsd: 1_899,
    monthlyXaf: 1_140_000,
    competitorMonthlyUsd: 6_500,
    savingsLabel: '3.4× cheaper · Save 71%',
    limits: 'Unlimited studies · Unlimited sites & subjects · Dedicated SLA',
    highlights: [
      'Multi-sponsor tenant isolation, custom Protocol eCRF Studio & API access',
      'CSV Validation Pack (IQ/OQ/PQ templates) + HIPAA/GDPR BAA & private mirror',
      'Real-time FHIR R4, DHIS2 outbreak surveillance & CDISC ODM/SDTM pipelines',
      'Dedicated regulatory inspection onboarding & 24/7 clinical data management SLA',
    ],
  },
];
