import type {TemplateSchema} from '../shared/types.ts';
import type {SeedTemplate} from './catalog-data.ts';

function opsHeader(refHint: string, docLabel: string) {
  return {
    id: 'ops-header',
    title: `${docLabel} — Reference & Party Details`,
    columns: 4 as const,
    fields: [
      {key: 'org_ref_no', label: 'Reference / Control #', type: 'text' as const, placeholder: refHint, required: true},
      {key: 'org_date', label: 'Issue Date', type: 'date' as const, required: true},
      {key: 'org_department', label: 'Requesting Department', type: 'text' as const, required: true},
      {key: 'org_cost_center', label: 'Cost Center / Budget Code', type: 'text' as const, placeholder: 'CC-4100'},
      {key: 'org_prepared_by', label: 'Prepared By (Name & Title)', type: 'text' as const, span: 2 as const, required: true},
      {key: 'org_currency', label: 'Currency', type: 'select' as const, options: ['USD', 'EUR', 'GBP', 'KES', 'NGN', 'ZAR', 'CAD', 'AUD'], defaultValue: 'USD'},
      {key: 'org_priority', label: 'Priority', type: 'select' as const, options: ['Routine', 'Priority', 'Urgent', 'Emergency']},
    ],
  };
}

function approvalChainSection(includeThird: boolean = true) {
  return {
    id: 'ops-approvals',
    title: 'Multi-Step Authorization & Execution Sign-Off',
    columns: 2 as const,
    fields: [
      {key: 'mgr_name', label: '1. Department Manager Name', type: 'text' as const, required: true},
      {key: 'fin_name', label: '2. Finance / Procurement Officer', type: 'text' as const, required: true},
      {key: 'mgr_sig', label: 'Department Manager Signature', type: 'signature' as const},
      {key: 'fin_sig', label: 'Finance / Procurement Signature', type: 'signature' as const},
      ...(includeThird
        ? [
            {key: 'ceo_name', label: '3. CEO / Medical Director', type: 'text' as const, span: 2 as const},
            {key: 'ceo_sig', label: 'Executive / CEO Signature', type: 'signature' as const, span: 2 as const},
          ]
        : []),
      {key: 'approval_notes', label: 'Approval Conditions / Budget Verification Notes', type: 'textarea' as const, rows: 2, span: 2 as const},
    ],
  };
}

export const RICH_OPS_TEMPLATES: SeedTemplate[] = [
  {
    code: 'PRO-PO-101',
    title: 'Official Supplier Purchase Order (PO)',
    departmentCode: 'INV',
    documentType: 'ORDER',
    category: 'Procurement & Orders',
    currentVersion: '2.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Formal supplier purchase order with auto-calculating line-item quantities, unit prices, VAT/tax, grand total, payment terms, delivery schedule, and Manager → Finance → CEO approvals.',
    retentionYears: 10,
    requiresCosign: true,
    schemaJson: {
      hospitalBanner: 'Supply Chain & Procurement · Official Purchase Order',
      footerNote: 'Official binding Purchase Order upon final authorization. Quote PO number on all packing slips and invoices.',
      sections: [
        opsHeader('PO-2026-0104', 'Purchase Order'),
        {
          id: 'po-vendor',
          title: 'Vendor & Delivery Terms',
          columns: 4,
          fields: [
            {key: 'vendor_name', label: 'Supplier / Vendor Legal Name', type: 'text', span: 2, required: true},
            {key: 'vendor_code', label: 'Vendor ID / Tax PIN', type: 'text'},
            {key: 'vendor_contact', label: 'Account Rep / Phone / Email', type: 'text'},
            {key: 'delivery_address', label: 'Ship-To Facility / Store', type: 'text', span: 2, defaultValue: 'Central Medical Stores — Main Campus'},
            {key: 'delivery_due', label: 'Required Delivery Date', type: 'date', required: true},
            {key: 'payment_terms', label: 'Payment Terms', type: 'select', options: ['Net 30', 'Net 45', 'Net 60', '50% Advance / 50% Delivery', 'COD', 'Letter of Credit'], defaultValue: 'Net 30'},
            {key: 'incoterms', label: 'Delivery Basis / Incoterms', type: 'select', options: ['DDP — Delivered Duty Paid', 'CIF — Cost, Insurance & Freight', 'FOB — Free On Board', 'EXW — Ex Works']},
            {key: 'quote_ref', label: 'Supplier Quotation Ref #', type: 'text'},
            {key: 'tax_rate', label: 'VAT / Tax Rate (%)', type: 'number', defaultValue: '0', placeholder: 'e.g. 16'},
            {key: 'warranty_terms', label: 'Warranty / Quality Guarantee', type: 'text', placeholder: 'e.g. 12 months'},
          ],
        },
        {
          id: 'po-items',
          title: 'Order Line Items (Auto-Calculates Totals)',
          columns: 1,
          fields: [
            {
              key: 'line_items',
              label: 'Goods / Services Ordered',
              type: 'items_table',
              tableHeaders: ['SKU / Code', 'Item Description & Specification', 'Qty', 'Unit Price', 'Line Total'],
              helperText: 'Enter Qty and Unit Price to automatically calculate line totals, subtotal, tax, and grand total.',
            },
            {key: 'delivery_instructions', label: 'Special Delivery, Cold-Chain or Packaging Instructions', type: 'textarea', rows: 2},
          ],
        },
        approvalChainSection(true),
      ],
    } satisfies TemplateSchema,
  },
  {
    code: 'PHARM-ORD-101',
    title: 'Bulk Drug & Formulary Requisition Order',
    departmentCode: 'PHARM',
    documentType: 'ORDER',
    category: 'Drug Orders & Pharmacy',
    currentVersion: '2.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Hospital wholesale drug procurement order with NDC/generic drug table, auto-calculated totals, cold-chain 2–8°C flags, controlled-substance licensing, and batch/expiry compliance.',
    retentionYears: 15,
    requiresCosign: true,
    schemaJson: {
      hospitalBanner: 'Pharmacy & Therapeutics · Bulk Drug Procurement Order',
      footerNote: 'Minimum 18 months remaining shelf-life required upon receipt unless approved in writing by Chief Pharmacist.',
      sections: [
        opsHeader('DRG-2026-0412', 'Bulk Drug Order'),
        {
          id: 'drug-vendor',
          title: 'Pharmaceutical Wholesaler & Compliance',
          columns: 4,
          fields: [
            {key: 'supplier_name', label: 'Licensed Wholesaler / Manufacturer', type: 'text', span: 2, required: true},
            {key: 'supplier_license', label: 'Distributor Pharmacy License #', type: 'text', required: true},
            {key: 'dea_reg', label: 'Controlled Drug Permit # (if applicable)', type: 'text'},
            {key: 'cold_chain', label: 'Cold-Chain (2–8°C) Required', type: 'select', options: ['No — Ambient (<25°C)', 'Yes — Refrigerated (2–8°C)', 'Yes — Frozen (-20°C)', 'Mixed — Segregate on Delivery']},
            {key: 'controlled_flag', label: 'Contains Schedule II / Narcotic Items', type: 'select', options: ['No', 'Yes — Dual Witness Receipt Required']},
            {key: 'min_shelf_life', label: 'Minimum Shelf Life on Delivery', type: 'text', defaultValue: '18 Months'},
            {key: 'tax_rate', label: 'Tax / Levy (%)', type: 'number', defaultValue: '0'},
          ],
        },
        {
          id: 'drug-items',
          title: 'Formulary Drug Line Items (Auto-Calculates Totals)',
          columns: 1,
          fields: [
            {
              key: 'drug_line_items',
              label: 'Medications Requested',
              type: 'items_table',
              tableHeaders: ['NDC / Code', 'Generic Name, Strength & Dosage Form', 'Qty', 'Unit Price', 'Line Total'],
            },
            {key: 'drug_notes', label: 'Substitution Policy, Batch Certificates (CoA) & Delivery Notes', type: 'textarea', rows: 2},
          ],
        },
        approvalChainSection(true),
      ],
    } satisfies TemplateSchema,
  },
  {
    code: 'FIN-INV-101',
    title: 'Supplier Invoice & 3-Way Match Voucher',
    departmentCode: 'FIN',
    documentType: 'FORM',
    category: 'Finance & Invoices',
    currentVersion: '2.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Accounts payable voucher matching Supplier Invoice, Purchase Order (PO), and Goods Received Note (GRN) with auto-calculating invoice totals and variance approval.',
    retentionYears: 10,
    requiresCosign: true,
    schemaJson: {
      hospitalBanner: 'Finance & Accounts Payable · 3-Way Invoice Match',
      footerNote: 'Do not release EFT/cheque disbursement until PO, GRN, and Supplier Invoice match within policy tolerance.',
      sections: [
        opsHeader('AP-2026-0881', 'Invoice Match Voucher'),
        {
          id: 'match-refs',
          title: '3-Way Match References',
          columns: 4,
          fields: [
            {key: 'vendor_name', label: 'Supplier Name', type: 'text', span: 2, required: true},
            {key: 'invoice_no', label: 'Supplier Invoice #', type: 'text', required: true},
            {key: 'invoice_date', label: 'Invoice Date', type: 'date', required: true},
            {key: 'po_ref', label: 'Matched Purchase Order (PO) #', type: 'text', required: true},
            {key: 'grn_ref', label: 'Matched Goods Received Note (GRN) #', type: 'text', required: true},
            {key: 'due_date', label: 'Payment Due Date', type: 'date'},
            {key: 'tax_rate', label: 'VAT / Withholding Tax (%)', type: 'number', defaultValue: '0'},
            {key: 'match_status', label: '3-Way Match Outcome', type: 'select', options: ['Exact Match — Clear to Pay', 'Minor Variance (<2%) — Approved', 'Discrepancy — Hold Payment'], span: 2},
            {key: 'bank_details', label: 'Verified Remittance Bank / Account', type: 'text', span: 2},
          ],
        },
        {
          id: 'inv-lines',
          title: 'Verified Invoice Lines (Auto-Calculates Totals)',
          columns: 1,
          fields: [
            {
              key: 'invoice_lines',
              label: 'Billed Items & Services',
              type: 'items_table',
              tableHeaders: ['GL / Item', 'Description', 'Qty', 'Unit Price', 'Line Total'],
            },
            {key: 'variance_note', label: 'Variance Explanation / Credit Memo Reference', type: 'textarea', rows: 2},
          ],
        },
        approvalChainSection(true),
      ],
    } satisfies TemplateSchema,
  },
  {
    code: 'ADM-CON-101',
    title: 'Master Vendor Supply & Service Contract',
    departmentCode: 'IT',
    documentType: 'FORM',
    category: 'Contracts & Legal',
    currentVersion: '2.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Executable hospital master contract covering parties, contract value, term, auto-renewal notice window, SLA penalties, indemnity, termination rights, and authorized signatures.',
    retentionYears: 15,
    requiresCosign: true,
    schemaJson: {
      hospitalBanner: 'Legal & Governance · Master Vendor Contract',
      footerNote: 'Track renewal deadline in Vendors & Contracts Hub. Legal review mandatory prior to executive signature.',
      sections: [
        opsHeader('CON-2026-0092', 'Master Vendor Contract'),
        {
          id: 'con-parties',
          title: 'Contracting Parties & Term',
          columns: 4,
          fields: [
            {key: 'contract_title', label: 'Agreement Title', type: 'text', span: 2, required: true},
            {key: 'vendor_name', label: 'Counterparty Legal Name', type: 'text', span: 2, required: true},
            {key: 'vendor_reg', label: 'Company Registration / Tax ID', type: 'text'},
            {key: 'contract_value', label: 'Total Contract Value', type: 'text', placeholder: 'e.g. 240,000'},
            {key: 'start_date', label: 'Effective Start Date', type: 'date', required: true},
            {key: 'end_date', label: 'Expiry / End Date', type: 'date', required: true},
            {key: 'notice_days', label: 'Renewal / Termination Notice (days)', type: 'number', defaultValue: '60'},
            {key: 'auto_renew', label: 'Auto-Renewal Clause', type: 'select', options: ['No — Explicit Renewal Required', 'Yes — 1-Year Evergreen', 'Yes — Month-to-Month']},
            {key: 'governing_law', label: 'Governing Law / Jurisdiction', type: 'text', span: 2},
          ],
        },
        {
          id: 'con-clauses',
          title: 'Scope, SLA, Liability & Termination Terms',
          columns: 2,
          fields: [
            {key: 'scope_services', label: 'Scope of Supply / Services & Deliverables', type: 'textarea', rows: 4, span: 2, required: true},
            {key: 'pricing_schedule', label: 'Pricing Schedule, Escalation Cap & Payment Terms', type: 'textarea', rows: 3},
            {key: 'sla_remedies', label: 'Service Levels, Penalties & Warranty Credits', type: 'textarea', rows: 3},
            {key: 'data_hipaa', label: 'Confidentiality, Data Protection & Compliance Obligations', type: 'textarea', rows: 3},
            {key: 'indemnity_term', label: 'Indemnification, Insurance & Termination for Cause', type: 'textarea', rows: 3},
            {key: 'vendor_sig', label: 'Authorized Vendor Signatory Signature', type: 'signature'},
            {key: 'hospital_sig', label: 'Hospital Authorized Signatory Signature', type: 'signature'},
          ],
        },
        approvalChainSection(true),
      ],
    } satisfies TemplateSchema,
  },
  {
    code: 'ADM-NDA-101',
    title: 'Mutual Non-Disclosure Agreement (NDA)',
    departmentCode: 'IT',
    documentType: 'CONSENT',
    category: 'Contracts & Legal',
    currentVersion: '2.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Mutual confidentiality agreement for vendor demos, IT integrations, audits, partnerships, and tender evaluations with health-data protection obligations.',
    retentionYears: 10,
    requiresCosign: true,
    schemaJson: {
      hospitalBanner: 'Legal & Governance · Mutual Non-Disclosure Agreement',
      footerNote: 'Execute prior to sharing financial records, architectural diagrams, clinical workflows, or patient-adjacent data.',
      sections: [
        opsHeader('NDA-2026-0047', 'Mutual NDA'),
        {
          id: 'nda-details',
          title: 'Parties & Confidentiality Term',
          columns: 4,
          fields: [
            {key: 'counterparty_name', label: 'Counterparty Legal Name', type: 'text', span: 2, required: true},
            {key: 'counterparty_address', label: 'Registered Address', type: 'text', span: 2},
            {key: 'purpose', label: 'Permitted Evaluation / Business Purpose', type: 'text', span: 2, required: true},
            {key: 'effective_date', label: 'Effective Date', type: 'date', required: true},
            {key: 'term_years', label: 'Confidentiality Survival Period', type: 'select', options: ['2 Years', '3 Years', '5 Years', 'Perpetual for PHI / Trade Secrets']},
            {key: 'scope_clause', label: 'Definition of Confidential Information & Exclusions', type: 'textarea', rows: 3, span: 4, defaultValue: 'Includes all technical, operational, financial, vendor pricing, security, and patient-related information disclosed orally or in writing. Excludes publicly available information or independently developed material.'},
            {key: 'return_clause', label: 'Return / Destruction & Breach Remedies', type: 'textarea', rows: 2, span: 4, defaultValue: 'Upon termination or written request, receiving party shall destroy or return all copies within 14 calendar days and certify destruction in writing.'},
            {key: 'party_a_sig', label: 'OPES CDMS Representative Signature', type: 'signature', span: 2},
            {key: 'party_b_sig', label: 'Counterparty Authorized Signature', type: 'signature', span: 2},
          ],
        },
      ],
    } satisfies TemplateSchema,
  },
  {
    code: 'ADM-SLA-101',
    title: 'Service Level Agreement (SLA) & Uptime Schedule',
    departmentCode: 'IT',
    documentType: 'REPORT',
    category: 'Contracts & Legal',
    currentVersion: '2.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Vendor uptime, response-time tiers, maintenance windows, and service-credit penalty schedule for hospital IT, EMR interfaces, biomed, and facility contractors.',
    retentionYears: 10,
    requiresCosign: true,
    schemaJson: {
      hospitalBanner: 'IT & Vendor Governance · Service Level Agreement (SLA)',
      footerNote: 'Attach to Master Vendor Contract and review quarterly against actual incident logs.',
      sections: [
        opsHeader('SLA-2026-0033', 'Service Level Agreement'),
        {
          id: 'sla-meta',
          title: 'Service Coverage & Availability Commitments',
          columns: 4,
          fields: [
            {key: 'vendor_name', label: 'Service Provider', type: 'text', span: 2, required: true},
            {key: 'linked_contract', label: 'Master Contract Ref #', type: 'text'},
            {key: 'uptime_target', label: 'Monthly Uptime Target', type: 'select', options: ['99.99% (Mission Critical)', '99.9% (Clinical Systems)', '99.5% (Operations)', '99.0% (Standard)']},
            {key: 'support_window', label: 'Support Coverage Window', type: 'select', options: ['24/7/365 Clinical Priority', 'Business Hours + On-Call', 'Business Hours Only']},
            {key: 'maint_window', label: 'Scheduled Maintenance Window', type: 'text', placeholder: 'e.g. Sun 02:00–04:00'},
            {key: 'escalation_contact', label: 'Vendor Escalation Manager & Phone', type: 'text', span: 2},
          ],
        },
        {
          id: 'sla-tiers',
          title: 'Incident Response & Service Credit Matrix',
          columns: 1,
          fields: [
            {
              key: 'sla_matrix',
              label: 'Severity Tier Targets',
              type: 'items_table',
              tableHeaders: ['Severity', 'Definition / Clinical Impact', 'Acknowledge SLA', 'Restore SLA', 'Credit %'],
            },
            {key: 'sla_notes', label: 'Reporting Cadence, Root Cause Analysis & Cure Period', type: 'textarea', rows: 2},
          ],
        },
        approvalChainSection(false),
      ],
    } satisfies TemplateSchema,
  },
  {
    code: 'HR-OFF-101',
    title: 'Employment Contract & Executive Offer Letter',
    departmentCode: 'HR',
    documentType: 'FORM',
    category: 'HR & Staffing',
    currentVersion: '2.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Formal employment offer & contract letter detailing role, reporting line, compensation breakdown table, credential/license expiry tracking, probation, and acceptance signature.',
    retentionYears: 15,
    requiresCosign: true,
    schemaJson: {
      hospitalBanner: 'Human Resources · Employment Offer & Contract',
      footerNote: 'Confidential HR record. Employment subject to primary-source credential verification and background screening.',
      sections: [
        opsHeader('HR-OFF-2026-019', 'Employment Offer Letter'),
        {
          id: 'hr-offer-role',
          title: 'Candidate & Position Details',
          columns: 4,
          fields: [
            {key: 'candidate_name', label: 'Candidate Full Legal Name', type: 'text', span: 2, required: true},
            {key: 'candidate_id', label: 'National ID / Passport #', type: 'text'},
            {key: 'offer_expiry', label: 'Offer Acceptance Deadline', type: 'date'},
            {key: 'job_title', label: 'Position / Job Title', type: 'text', span: 2, required: true},
            {key: 'contract_type', label: 'Contract Type', type: 'select', options: ['Permanent Full-Time', 'Fixed-Term (1 Year)', 'Fixed-Term (2 Years)', 'Part-Time', 'Executive Appointment']},
            {key: 'start_date', label: 'Proposed Start Date', type: 'date', required: true},
            {key: 'reports_to', label: 'Reports To (Title & Dept)', type: 'text', span: 2},
            {key: 'probation_months', label: 'Probation Period', type: 'select', options: ['3 Months', '6 Months', 'None']},
            {key: 'license_expiry', label: 'Clinical License Expiry (if applicable)', type: 'date'},
          ],
        },
        {
          id: 'hr-comp',
          title: 'Compensation & Benefits Package',
          columns: 1,
          fields: [
            {
              key: 'compensation_items',
              label: 'Monthly / Annual Compensation Breakdown',
              type: 'items_table',
              tableHeaders: ['Component', 'Basis / Description', 'Qty', 'Unit Price', 'Line Total'],
            },
            {key: 'benefits_summary', label: 'Leave Entitlement, Medical Cover, Pension, CME & Confidentiality Terms', type: 'textarea', rows: 3},
            {key: 'candidate_sig', label: 'Candidate Acceptance Signature & Date', type: 'signature'},
          ],
        },
        approvalChainSection(true),
      ],
    } satisfies TemplateSchema,
  },
  {
    code: 'HR-CON-102',
    title: 'Locum / Visiting Consultant Agreement',
    departmentCode: 'HR',
    documentType: 'FORM',
    category: 'HR & Staffing',
    currentVersion: '2.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Independent locum or visiting specialist contract with active license verification, malpractice insurance check, shift/session fee table, and term dates.',
    retentionYears: 10,
    requiresCosign: true,
    schemaJson: {
      hospitalBanner: 'Human Resources & Medical Staff · Locum Agreement',
      footerNote: 'Do not schedule clinical shifts without verified active license and malpractice coverage.',
      sections: [
        opsHeader('LOC-2026-0118', 'Locum Agreement'),
        {
          id: 'locum-details',
          title: 'Clinician Credentials & Engagement Term',
          columns: 4,
          fields: [
            {key: 'clinician_name', label: 'Doctor / Clinician Full Name', type: 'text', span: 2, required: true},
            {key: 'specialty', label: 'Specialty / Department', type: 'text', required: true},
            {key: 'license_no', label: 'Medical / Nursing Board Reg #', type: 'text', required: true},
            {key: 'license_expiry', label: 'License Expiry Date', type: 'date', required: true},
            {key: 'malpractice_carrier', label: 'Indemnity Insurer & Policy #', type: 'text', span: 2},
            {key: 'term_end', label: 'Agreement End Date', type: 'date'},
          ],
        },
        {
          id: 'locum-rates',
          title: 'Session & On-Call Rate Schedule',
          columns: 1,
          fields: [
            {
              key: 'rate_items',
              label: 'Agreed Fee Schedule',
              type: 'items_table',
              tableHeaders: ['Code', 'Shift / Session / Procedure Type', 'Qty', 'Unit Price', 'Line Total'],
            },
            {key: 'clinician_sig', label: 'Locum Clinician Signature', type: 'signature'},
          ],
        },
        approvalChainSection(true),
      ],
    } satisfies TemplateSchema,
  },
  {
    code: 'FIN-CAP-101',
    title: 'Capital Expenditure (CapEx) & Tender Request',
    departmentCode: 'FIN',
    documentType: 'ORDER',
    category: 'Finance & Invoices',
    currentVersion: '2.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Business case and competitive 3-bid evaluation form for medical equipment, facility upgrades, vehicles, or IT investments with ROI payback and executive sign-off.',
    retentionYears: 15,
    requiresCosign: true,
    schemaJson: {
      hospitalBanner: 'Finance & Capital Committee · CapEx & Tender Request',
      footerNote: 'Minimum 3 competitive quotations required for capital spend above institutional threshold.',
      sections: [
        opsHeader('CAP-2026-0021', 'CapEx Business Case'),
        {
          id: 'cap-case',
          title: 'Investment Justification & Financial Impact',
          columns: 4,
          fields: [
            {key: 'project_title', label: 'Project / Asset Title', type: 'text', span: 2, required: true},
            {key: 'asset_category', label: 'Asset Class', type: 'select', options: ['Biomedical / Diagnostic Equipment', 'IT / Infrastructure', 'Facility / Civil Works', 'Ambulance / Fleet', 'Furniture & Fixtures']},
            {key: 'payback_months', label: 'Est. Payback (months)', type: 'number'},
            {key: 'budget_line', label: 'Approved CapEx Budget Line?', type: 'select', options: ['Yes — Budgeted', 'No — Unbudgeted / Emergency', 'Partial — Reallocation Needed']},
            {key: 'tax_rate', label: 'VAT / Import Duty (%)', type: 'number', defaultValue: '0'},
            {key: 'recommended_vendor', label: 'Recommended Vendor', type: 'text', span: 2},
            {key: 'business_case', label: 'Clinical Need, Strategic Rationale & Risk of Deferral', type: 'textarea', rows: 3, span: 4, required: true},
          ],
        },
        {
          id: 'cap-bids',
          title: 'Competitive Bid / Cost Breakdown',
          columns: 1,
          fields: [
            {
              key: 'capex_items',
              label: 'Equipment / Vendor Bid Lines',
              type: 'items_table',
              tableHeaders: ['Vendor / Item', 'Specification & Warranty', 'Qty', 'Unit Price', 'Line Total'],
            },
          ],
        },
        approvalChainSection(true),
      ],
    } satisfies TemplateSchema,
  },
  {
    code: 'INV-REQ-101',
    title: 'Departmental Stock & Consumables Requisition',
    departmentCode: 'INV',
    documentType: 'ORDER',
    category: 'Procurement & Orders',
    currentVersion: '2.0',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    description:
      'Internal ward-to-central-stores requisition for PPE, surgical consumables, stationery, linens, and ward supplies with par-level check and issue sign-off.',
    retentionYears: 7,
    requiresCosign: false,
    schemaJson: {
      hospitalBanner: 'Central Stores & Supply Chain · Internal Requisition',
      footerNote: 'Submit routine ward requisitions 48 hours prior to scheduled distribution run.',
      sections: [
        opsHeader('REQ-2026-0915', 'Stock Requisition'),
        {
          id: 'req-items',
          title: 'Requested Supplies (Auto-Calculates Totals if Unit Costs Entered)',
          columns: 1,
          fields: [
            {
              key: 'stock_items',
              label: 'Consumables & Items Needed',
              type: 'items_table',
              tableHeaders: ['Item Code', 'Description & Pack Size', 'Qty', 'Unit Price', 'Line Total'],
            },
            {key: 'req_notes', label: 'Urgent Clinical Reason / Substitution Notes', type: 'textarea', rows: 2},
          ],
        },
        approvalChainSection(false),
      ],
    } satisfies TemplateSchema,
  },
];
