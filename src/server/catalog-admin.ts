import type {DocumentTypeCode, TemplateSchema, TemplateSection} from '../shared/types.ts';
import type {SeedDepartment, SeedTemplate} from './catalog-data.ts';

export const ADMIN_DEPARTMENTS: SeedDepartment[] = [
  {
    code: 'HR',
    name: 'Human Resources & Staffing',
    description: 'Recruitment, onboarding, employment contracts, credentialing, leave requests, shift rosters, appraisals, training, disciplinary actions, and exit clearance.',
    floorWing: 'Admin Block · Level 2',
    sortOrder: 25,
  },
  {
    code: 'INV',
    name: 'Inventory, Stocks & Supply Chain',
    description: 'Purchase requisitions, stock issues, goods received notes (GRN), physical bin counts, expiry disposal, vendor evaluations, CSSD sterilization, and asset registers.',
    floorWing: 'Central Stores · Ground Wing',
    sortOrder: 26,
  },
  {
    code: 'FIN',
    name: 'Finance, Accounts & Procurement',
    description: 'Petty cash vouchers, expense reimbursements, departmental budgets, invoice verification, payment approvals, CapEx requests, tenders, and revenue reconciliations.',
    floorWing: 'Admin Block · Level 3',
    sortOrder: 27,
  },
  {
    code: 'FAC',
    name: 'Facilities, Maintenance & Biomed',
    description: 'Maintenance work orders, biomedical PM/calibration logs, oxygen/medical gas checks, generator/UPS tests, HVAC/water logs, waste manifests, fire safety, and fleet records.',
    floorWing: 'Engineering Yard · Level B1',
    sortOrder: 28,
  },
  {
    code: 'IT',
    name: 'IT, Security & Corporate Governance',
    description: 'System/EHR access provisioning, IT downtime tickets, backups, cybersecurity/breach reports, access badges, policy/SOP approvals, board minutes, and official memos.',
    floorWing: 'Admin Block · Level 4',
    sortOrder: 29,
  },
];

const ORG_HEADER_SECTION: TemplateSection = {
  id: 'org-ident',
  title: 'Institutional Document & Departmental Reference Header',
  columns: 4,
  fields: [
    {key: 'org_facility', label: 'Hospital Facility / Campus', type: 'text', placeholder: 'Main Campus / Satellite Unit', required: true, span: 2},
    {key: 'org_ref_no', label: 'Document Reference / Control #', type: 'text', placeholder: 'e.g. ADM-2026-0041', required: true},
    {key: 'org_date', label: 'Document Date', type: 'date', required: true},
    {key: 'org_department', label: 'Originating Department / Unit', type: 'text', required: true, span: 2},
    {key: 'org_cost_center', label: 'Cost Center / Budget Code', type: 'text', placeholder: 'CC-0000'},
    {key: 'org_fiscal_period', label: 'Fiscal Year / Reporting Period', type: 'text', placeholder: 'FY 2026 · Q4'},
    {key: 'org_prepared_by', label: 'Prepared / Submitted By (Name & Title)', type: 'text', required: true, span: 2},
    {key: 'org_employee_id', label: 'Staff ID / Extension / Email', type: 'text'},
    {key: 'org_priority', label: 'Processing Priority', type: 'select', options: ['Routine', 'Priority', 'Urgent', 'Executive / Immediate']},
  ],
};

const APPROVAL_CHAIN_SECTION: TemplateSection = {
  id: 'org-approvals',
  title: 'Verification, Review & Multi-Level Authorization Chain',
  columns: 4,
  fields: [
    {key: 'app_status', label: 'Disposition / Decision', type: 'select', options: ['Approved', 'Approved with Conditions', 'Pending Additional Info', 'Deferred', 'Rejected'], required: true},
    {key: 'app_effective_date', label: 'Effective / Implementation Date', type: 'date'},
    {key: 'app_review_due', label: 'Next Review / Renewal Date', type: 'date'},
    {key: 'app_archive_class', label: 'Classification / Retention', type: 'select', options: ['Internal Use', 'Confidential — HR/Finance', 'Restricted — Executive', 'Statutory Audit Copy']},
    {key: 'app_comments', label: 'Reviewer Remarks, Conditions or Justification', type: 'textarea', rows: 2, span: 4},
    {key: 'app_prepared_name', label: 'Initiator / Requester Printed Name & Role', type: 'text', span: 2, required: true},
    {key: 'app_dept_head_name', label: 'Department Head / Reviewer Name & Role', type: 'text', span: 2, required: true},
    {key: 'app_prepared_sig', label: 'Initiator / Preparer Signature', type: 'signature', span: 2, required: true},
    {key: 'app_dept_head_sig', label: 'Department Head / Manager Signature', type: 'signature', span: 2, required: true},
    {key: 'app_director_name', label: 'Final Approver (Director / CFO / HR / CEO) Name', type: 'text', span: 2},
    {key: 'app_approval_ref', label: 'Board / Committee / ERP Posting Ref #', type: 'text', span: 2},
    {key: 'app_director_sig', label: 'Executive / Final Approver Signature & Stamp', type: 'signature', span: 4},
  ],
};

function buildAdminSchema(
  deptCode: string,
  deptName: string,
  title: string,
  docType: DocumentTypeCode,
  topic: string,
): TemplateSchema {
  const banner = `${deptName} · ${title}`;
  const footerNote = `Official non-patient ${deptName} operational record (${topic}). Retain per institutional governance policy.`;

  const deptDetailsSection = (): TemplateSection => {
    if (deptCode === 'HR') {
      return {
        id: 'hr-details',
        title: `Human Resources & Personnel Details — ${topic}`,
        columns: 4,
        fields: [
          {key: 'hr_emp_name', label: 'Employee Full Legal Name', type: 'text', span: 2, required: true},
          {key: 'hr_emp_id', label: 'Employee / Payroll ID', type: 'text', required: true},
          {key: 'hr_hire_date', label: 'Date of Hire / Effective Date', type: 'date'},
          {key: 'hr_job_title', label: 'Job Title / Designation', type: 'text', span: 2, required: true},
          {key: 'hr_emp_type', label: 'Employment Category', type: 'select', options: ['Full-Time', 'Part-Time', 'Contract / Locum', 'Probationary', 'Intern / Resident', 'Temporary']},
          {key: 'hr_grade', label: 'Salary Grade / Step', type: 'text'},
          {key: 'hr_manager', label: 'Direct Supervisor / Line Manager', type: 'text', span: 2},
          {key: 'hr_license', label: 'Professional License / Board Reg # (if clinical)', type: 'text'},
          {key: 'hr_license_exp', label: 'License / BLS / ACLS Expiry', type: 'date'},
          {key: 'hr_start_date', label: 'Action / Leave / Roster Start Date', type: 'date'},
          {key: 'hr_end_date', label: 'Action / Leave / Roster End Date', type: 'date'},
          {key: 'hr_days_hours', label: 'Total Days / Hours / Shifts', type: 'number'},
          {key: 'hr_coverage', label: 'Relief / Backfill Coverage Assigned', type: 'text'},
          {key: 'hr_summary', label: `Detailed Statement / Justification / Objectives (${topic})`, type: 'textarea', rows: 4, span: 4, required: true},
          {key: 'hr_policy_ack', label: 'Employee & supervisor confirm compliance with Hospital HR Policy, Confidentiality & Labor Regulations', type: 'checkbox', span: 4},
        ],
      };
    }

    if (deptCode === 'INV') {
      return {
        id: 'inv-details',
        title: `Stock, Warehouse & Supply Chain Specifications — ${topic}`,
        columns: 4,
        fields: [
          {key: 'inv_store_loc', label: 'Warehouse / Store / Ward Location', type: 'text', span: 2, required: true},
          {key: 'inv_txn_type', label: 'Transaction / Movement Type', type: 'select', options: ['Stock Requisition', 'Goods Receipt (GRN)', 'Internal Issue / Transfer', 'Physical Count / Audit', 'Return to Vendor', 'Expired / Damaged Write-Off', 'Emergency Purchase'], required: true},
          {key: 'inv_po_ref', label: 'PO / Waybill / Batch Ref #', type: 'text'},
          {key: 'inv_vendor', label: 'Supplier / Vendor Name', type: 'text', span: 2},
          {key: 'inv_delivery_date', label: 'Delivery / Count / Issue Date', type: 'date'},
          {key: 'inv_cold_chain', label: 'Cold-Chain / Storage Temp Verified', type: 'select', options: ['Not Applicable', '2–8°C Verified', '-20°C Verified', '15–25°C Ambient', 'Deviation — Quarantined']},
          {key: 'inv_items', label: 'Stock / Supply Line Items', type: 'items_table', span: 4, tableHeaders: ['SKU / Batch / Lot', 'Item Description & Spec', 'Unit / Expiry', 'Qty Req / Rec', 'Unit Cost / Remarks']},
          {key: 'inv_variance_note', label: 'Quantity Variance, Damage, Recall or Expiry Notes', type: 'textarea', rows: 3, span: 4},
          {key: 'inv_par_checked', label: 'Stock bin cards updated, FIFO/FEFO rotation checked, and reorder levels verified', type: 'checkbox', span: 4},
        ],
      };
    }

    if (deptCode === 'FIN') {
      return {
        id: 'fin-details',
        title: `Financial Controls, Budget & Procurement Details — ${topic}`,
        columns: 4,
        fields: [
          {key: 'fin_vendor_payee', label: 'Payee / Vendor / Staff Name', type: 'text', span: 2, required: true},
          {key: 'fin_tax_id', label: 'Vendor Tax ID / Account #', type: 'text'},
          {key: 'fin_currency', label: 'Currency', type: 'select', options: ['USD', 'EUR', 'GBP', 'ZAR', 'KES', 'NGN', 'Other']},
          {key: 'fin_gl_code', label: 'GL Account / Budget Line Code', type: 'text', required: true},
          {key: 'fin_budget_avail', label: 'Approved Budget Remaining', type: 'text'},
          {key: 'fin_total_amount', label: 'Total Amount (Incl. Tax)', type: 'text', required: true},
          {key: 'fin_payment_mode', label: 'Payment Method', type: 'select', options: ['Bank Transfer (EFT/ACH)', 'Check', 'Corporate Card', 'Petty Cash', 'Journal Adjustment']},
          {key: 'fin_items', label: 'Invoice / Expense / Budget Line Items', type: 'items_table', span: 4, tableHeaders: ['Line / Code', 'Expense / Asset Description', 'Invoice / Receipt #', 'Qty / Rate', 'Amount']},
          {key: 'fin_justification', label: `Business Justification, Quotes Comparison & ROI (${topic})`, type: 'textarea', rows: 3, span: 4, required: true},
          {key: 'fin_three_way', label: 'Three-way match verified (Purchase Order + Goods Received Note + Supplier Invoice)', type: 'checkbox', span: 2},
          {key: 'fin_tax_exempt', label: 'Tax withholding / VAT compliance & supporting receipts attached', type: 'checkbox', span: 2},
        ],
      };
    }

    if (deptCode === 'FAC') {
      return {
        id: 'fac-details',
        title: `Facilities, Engineering & Biomedical Specifications — ${topic}`,
        columns: 4,
        fields: [
          {key: 'fac_location', label: 'Building / Floor / Room / System', type: 'text', span: 2, required: true},
          {key: 'fac_asset_tag', label: 'Asset Tag / Serial Number', type: 'text'},
          {key: 'fac_category', label: 'System Category', type: 'select', options: ['Biomedical Equipment', 'HVAC / Air Quality', 'Electrical / Generator / UPS', 'Medical Gas / Vacuum', 'Plumbing / Water Quality', 'Fire / Life Safety', 'Building / Civil', 'Waste / Environmental', 'Fleet / Ambulance']},
          {key: 'fac_manufacturer', label: 'Make / Model / Contractor', type: 'text', span: 2},
          {key: 'fac_last_service', label: 'Last PM / Inspection Date', type: 'date'},
          {key: 'fac_next_due', label: 'Next Scheduled Due Date', type: 'date'},
          {key: 'fac_readings', label: 'Recorded Readings / Parts / Consumables', type: 'items_table', span: 4, tableHeaders: ['Part / Test Item', 'Specification / Target', 'Measured Reading', 'Qty / Action', 'Pass / Fail / Notes']},
          {key: 'fac_work_desc', label: `Detailed Inspection Findings, Defect or Maintenance Performed (${topic})`, type: 'textarea', rows: 4, span: 4, required: true},
          {key: 'fac_safety_tag', label: 'Safety / Lockout-Tagout & Serviceability Status', type: 'select', options: ['Safe — Returned to Service', 'Conditional Use — Monitored', 'Out of Service — Red Tagged', 'Decommissioned'], span: 2},
          {key: 'fac_downtime_hrs', label: 'System Downtime (Hours)', type: 'number', unit: 'hrs', span: 2},
        ],
      };
    }

    // IT, Security & Governance
    return {
      id: 'it-details',
      title: `IT Systems, Security & Corporate Governance — ${topic}`,
      columns: 4,
      fields: [
        {key: 'it_system', label: 'System / Application / Policy / Committee', type: 'text', span: 2, required: true},
        {key: 'it_ticket_ref', label: 'Ticket / Incident / Policy ID', type: 'text'},
        {key: 'it_environment', label: 'Scope / Classification', type: 'select', options: ['Production EHR', 'Network / Infrastructure', 'Identity & Access (IAM)', 'Medical IoT / PACS', 'Data Privacy / Compliance', 'Executive / Board', 'All Staff']},
        {key: 'it_requester_role', label: 'Role / Access Level / Audience', type: 'text', span: 2},
        {key: 'it_effective_start', label: 'Effective / Outage Start', type: 'text'},
        {key: 'it_effective_end', label: 'Expiry / Resolution Time', type: 'text'},
        {key: 'it_items', label: 'Access Entitlements / Controls / Action Items', type: 'items_table', span: 4, tableHeaders: ['Item / Control ID', 'Module / Action Description', 'Owner / Role', 'Target Date', 'Status / Evidence']},
        {key: 'it_narrative', label: `Technical Details, Impact Analysis or Policy Provisions (${topic})`, type: 'textarea', rows: 4, span: 4, required: true},
        {key: 'it_least_priv', label: 'Least-privilege access, encryption, MFA & audit logging verified', type: 'checkbox', span: 2},
        {key: 'it_data_privacy', label: 'Data privacy / regulatory compliance impact reviewed and cleared', type: 'checkbox', span: 2},
      ],
    };
  };

  const secondarySection = (): TemplateSection => {
    if (docType === 'CHECKLIST') {
      return {
        id: 'ops-checklist',
        title: `Operational Compliance & Verification Checklist (${topic})`,
        columns: 1,
        fields: [
          {key: 'op_chk_1', label: 'All supporting documentation, quotes, certificates, or reference attachments verified', type: 'checklist_row'},
          {key: 'op_chk_2', label: 'Authorized budget, policy threshold, and regulatory requirements confirmed', type: 'checklist_row'},
          {key: 'op_chk_3', label: 'Segregation of duties maintained (requester is not the sole approver)', type: 'checklist_row'},
          {key: 'op_chk_4', label: 'Affected department stakeholders and safety officers notified of scheduled changes', type: 'checklist_row'},
          {key: 'op_chk_5', label: 'Final audit record logged in hospital ERP / HRIS / CMMS / DMS repository', type: 'checklist_row'},
          {key: 'op_chk_6', label: 'Non-conformances or exceptions escalated with corrective action owner and deadline', type: 'checklist_row'},
          {key: 'op_exceptions', label: 'Deviations / Corrective Actions Required', type: 'textarea', rows: 2},
        ],
      };
    }

    if (docType === 'REPORT') {
      return {
        id: 'ops-report-body',
        title: 'Executive Findings, Metrics & Corrective Action Plan',
        columns: 2,
        fields: [
          {key: 'rep_period', label: 'Review / Audit Period Covered', type: 'text'},
          {key: 'rep_overall_rating', label: 'Overall Rating / Compliance Status', type: 'select', options: ['Fully Compliant / On Target', 'Minor Variances — Action Plan', 'Significant Gap — Escalated', 'Critical Finding — Immediate Action']},
          {key: 'rep_exec_summary', label: 'Executive Summary & Key Observations', type: 'textarea', rows: 4, span: 2, required: true},
          {key: 'rep_metrics', label: 'KPI / Variance / Trend Analysis', type: 'textarea', rows: 3, span: 2},
          {key: 'rep_recommendations', label: 'Corrective / Preventive Actions (CAPA), Owners & Target Dates', type: 'textarea', rows: 3, span: 2},
        ],
      };
    }

    return {
      id: 'ops-supporting',
      title: 'Supporting Attachments, Schedule & Compliance Notes',
      columns: 4,
      fields: [
        {key: 'sup_attachments', label: 'Attached Documents / Evidence List', type: 'textarea', rows: 2, span: 4},
        {key: 'sup_owner', label: 'Action Owner / Follow-Up Officer', type: 'text', span: 2},
        {key: 'sup_due_date', label: 'Target Completion / Filing Date', type: 'date'},
        {key: 'sup_ref_system', label: 'ERP / HRIS / Asset System Entry #', type: 'text'},
      ],
    };
  };

  return {
    hospitalBanner: banner,
    sections: [
      ORG_HEADER_SECTION,
      deptDetailsSection(),
      secondarySection(),
      APPROVAL_CHAIN_SECTION,
    ],
    footerNote,
  };
}

interface AdminDeptSpec {
  code: string;
  name: string;
  topics: string[];
  variants: Array<{
    suffix: string;
    type: DocumentTypeCode;
    category: string;
    cosign?: boolean;
    retention?: number;
  }>;
}

const ADMIN_SPECS: AdminDeptSpec[] = [
  {
    code: 'HR',
    name: 'Human Resources & Staffing',
    topics: [
      'Staff Recruitment & Job Requisition',
      'New Hire Onboarding & Orientation',
      'Employment Contract & Offer Packet',
      'Clinical Staff Credentialing & Licensing',
      'Annual / Sick / Study Leave Request',
      'Departmental Shift Roster & On-Call Schedule',
      'Overtime & Locum Timesheet',
      'Annual Performance Appraisal',
      'Mandatory Training & CME Record',
      'Disciplinary / Grievance & Corrective Action',
      'Payroll Change / Allowance Authorization',
      'Employee Exit Clearance & Handover',
    ],
    variants: [
      {suffix: 'Official Form', type: 'FORM', category: 'HR & Staffing', cosign: true, retention: 10},
      {suffix: 'Compliance Checklist', type: 'CHECKLIST', category: 'HR & Staffing', retention: 10},
      {suffix: 'Approval Report', type: 'REPORT', category: 'HR & Staffing', cosign: true, retention: 10},
    ],
  },
  {
    code: 'INV',
    name: 'Inventory, Stocks & Supply Chain',
    topics: [
      'Departmental Stock Requisition',
      'Purchase Order & Vendor Dispatch',
      'Goods Received Note (GRN)',
      'Inter-Ward Stock Transfer Voucher',
      'Physical Inventory & Bin Count Audit',
      'Expired / Damaged Stock Disposal',
      'Reorder / Par-Level Replenishment',
      'CSSD Sterile Supply Batch Log',
      'Vendor Evaluation & Scorecard',
      'New Supplier Onboarding & Due Diligence',
      'Controlled Pharmacy Stock Ledger',
      'Hospital Fixed Asset Register',
    ],
    variants: [
      {suffix: 'Operational Form', type: 'FORM', category: 'Inventory & Stocks', cosign: true, retention: 7},
      {suffix: 'Stock Verification Checklist', type: 'CHECKLIST', category: 'Inventory & Stocks', retention: 7},
      {suffix: 'Inventory Audit Report', type: 'REPORT', category: 'Inventory & Stocks', cosign: true, retention: 10},
    ],
  },
  {
    code: 'FIN',
    name: 'Finance, Accounts & Procurement',
    topics: [
      'Petty Cash Voucher & Reconciliation',
      'Staff Expense & Travel Reimbursement',
      'Departmental Annual Budget Request',
      'Supplier Invoice 3-Way Match Verification',
      'Payment Authorization & EFT Requisition',
      'Capital Expenditure (CapEx) Approval',
      'Competitive Tender & Bid Evaluation',
      'Daily Revenue & Cashier Shift Close',
      'Bad Debt / Fee Waiver Authorization',
      'Grant & Donor Financial Compliance',
    ],
    variants: [
      {suffix: 'Authorization Form', type: 'FORM', category: 'Finance & Procurement', cosign: true, retention: 10},
      {suffix: 'Control Checklist', type: 'CHECKLIST', category: 'Finance & Procurement', retention: 10},
      {suffix: 'Reconciliation Report', type: 'REPORT', category: 'Finance & Procurement', cosign: true, retention: 10},
    ],
  },
  {
    code: 'FAC',
    name: 'Facilities, Maintenance & Biomed',
    topics: [
      'General Maintenance Work Order',
      'Biomedical Equipment PM & Calibration',
      'Medical Gas & Oxygen Manifold Check',
      'Backup Generator & UPS Load Test',
      'HVAC, HEPA & Water Quality Log',
      'Environmental Cleaning & Housekeeping Audit',
      'Hazardous / Sharps / Biohazard Waste Manifest',
      'Fire Safety Drill & Extinguisher Inspection',
      'Ambulance & Fleet Vehicle Inspection',
      'Utility Outage & Contingency Log',
    ],
    variants: [
      {suffix: 'Inspection Form', type: 'FORM', category: 'Facilities & Biomed', retention: 7},
      {suffix: 'Safety Checklist', type: 'CHECKLIST', category: 'Facilities & Biomed', cosign: true, retention: 10},
      {suffix: 'Compliance Log / Report', type: 'REPORT', category: 'Facilities & Biomed', cosign: true, retention: 10},
    ],
  },
  {
    code: 'IT',
    name: 'IT, Security & Corporate Governance',
    topics: [
      'EHR & Network User Access Request',
      'IT Incident & System Downtime Report',
      'Data Backup & Restore Verification',
      'Cybersecurity & Privacy Breach Report',
      'Facility Access Badge & Key Control',
      'Visitor / External Contractor Pass Log',
      'Hospital Policy & SOP Approval Control',
      'Board & Executive Committee Minutes',
      'Contract & Vendor SLA Register',
      'Official Internal Memo & Circular',
    ],
    variants: [
      {suffix: 'Official Form', type: 'FORM', category: 'IT & Governance', cosign: true, retention: 10},
      {suffix: 'Verification Checklist', type: 'CHECKLIST', category: 'IT & Governance', retention: 10},
      {suffix: 'Governance Report', type: 'REPORT', category: 'IT & Governance', cosign: true, retention: 15},
    ],
  },
];

export function generateAdminCatalog(existingCodes: Set<string>): SeedTemplate[] {
  const generated: SeedTemplate[] = [];

  for (const dept of ADMIN_SPECS) {
    let idx = 500;
    for (const topic of dept.topics) {
      for (const variant of dept.variants) {
        idx += 1;
        const code = `${dept.code}-${variant.type.slice(0, 3)}-${idx}`;
        if (existingCodes.has(code)) continue;
        existingCodes.add(code);

        const title = `${topic} — ${variant.suffix}`;
        generated.push({
          code,
          title,
          departmentCode: dept.code,
          documentType: variant.type,
          category: variant.category,
          currentVersion: '1.0',
          pageSize: 'A4',
          orientation: dept.code === 'INV' && topic.includes('Ledger') ? 'LANDSCAPE' : 'PORTRAIT',
          description: `Complete non-patient ${dept.name} ${variant.suffix.toLowerCase()} for ${topic}, with institutional header, structured operational fields, approval chain, A4/A5 printing, and QR verification.`,
          retentionYears: variant.retention ?? 10,
          requiresCosign: Boolean(variant.cosign),
          schemaJson: buildAdminSchema(dept.code, dept.name, title, variant.type, topic),
        });
      }
    }
  }

  return generated;
}
