import {relations, sql} from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  role: text('role').notNull().default('CLINICIAN'),
  departmentCode: text('department_code'),
  jobTitle: text('job_title').notNull().default(''),
  facility: text('facility').notNull().default('Opes Health DMS — Main Campus'),
  education: text('education').notNull().default(''),
  licenseNumber: text('license_number').notNull().default(''),
  licensingBody: text('licensing_body').notNull().default(''),
  phone: text('phone').notNull().default(''),
  signatureDataUrl: text('signature_data_url').notNull().default(''),
  staffId: text('staff_id').notNull().default(''),
  passwordHash: text('password_hash').notNull().default(''),
  pinHash: text('pin_hash').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  defaultTenantId: integer('default_tenant_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  floorWing: text('floor_wing').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const documentTemplates = pgTable(
  'document_templates',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    title: text('title').notNull(),
    departmentCode: text('department_code')
      .notNull()
      .references(() => departments.code),
    documentType: text('document_type').notNull(),
    category: text('category').notNull(),
    currentVersion: text('current_version').notNull().default('1.0'),
    status: text('status').notNull().default('ACTIVE'),
    pageSize: text('page_size').notNull().default('A4'),
    orientation: text('orientation').notNull().default('PORTRAIT'),
    description: text('description').notNull(),
    retentionYears: integer('retention_years').notNull().default(7),
    requiresCosign: boolean('requires_cosign').notNull().default(false),
    downloadCount: integer('download_count').notNull().default(0),
    isCustom: boolean('is_custom').notNull().default(false),
    clonedFromCode: text('cloned_from_code'),
    createdByEmail: text('created_by_email').notNull().default(''),
    schemaJson: jsonb('schema_json').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_templates_department').on(table.departmentCode),
    index('idx_templates_doc_type').on(table.documentType),
    index('idx_templates_status').on(table.status),
  ],
);

export const userFavoriteTemplates = pgTable(
  'user_favorite_templates',
  {
    id: serial('id').primaryKey(),
    userEmail: text('user_email').notNull(),
    templateCode: text('template_code').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_user_fav_unique').on(table.userEmail, table.templateCode),
    index('idx_user_fav_email').on(table.userEmail),
  ],
);

export const patients = pgTable(
  'patients',
  {
    id: serial('id').primaryKey(),
    mrn: text('mrn').notNull().unique(),
    fullName: text('full_name').notNull(),
    dateOfBirth: text('date_of_birth').notNull().default(''),
    sex: text('sex').notNull().default(''),
    phone: text('phone').notNull().default(''),
    address: text('address').notNull().default(''),
    bloodGroup: text('blood_group').notNull().default(''),
    allergies: text('allergies').notNull().default(''),
    wardUnit: text('ward_unit').notNull().default('General Ward'),
    bedLabel: text('bed_label').notNull().default(''),
    maritalStatus: text('marital_status').notNull().default(''),
    occupation: text('occupation').notNull().default(''),
    emergencyContact: text('emergency_contact').notNull().default(''),
    motherInitial: text('mother_initial').notNull().default(''),
    indigenceStatus: text('indigence_status').notNull().default(''),
    notes: text('notes').notNull().default(''),
    opesHealthId: text('opes_health_id').notNull().default(''),
    healthIdConsent: boolean('health_id_consent').notNull().default(false),
    healthIdVerifiedAt: timestamp('health_id_verified_at'),
    tenantId: integer('tenant_id'),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_patients_mrn').on(table.mrn),
    index('idx_patients_name').on(table.fullName),
    index('idx_patients_tenant').on(table.tenantId),
    index('idx_patients_health_id').on(table.opesHealthId),
  ],
);

export const documentInstances = pgTable(
  'document_instances',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    templateId: integer('template_id')
      .notNull()
      .references(() => documentTemplates.id),
    templateCode: text('template_code').notNull(),
    templateVersion: text('template_version').notNull(),
    title: text('title').notNull(),
    departmentCode: text('department_code').notNull(),
    documentType: text('document_type').notNull(),
    patientName: text('patient_name').notNull().default(''),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientDob: text('patient_dob').notNull().default(''),
    encounterNumber: text('encounter_number').notNull().default(''),
    status: text('status').notNull().default('DRAFT'),
    workflowStage: text('workflow_stage').notNull().default('DRAFT'),
    approvalMeta: jsonb('approval_meta').notNull().default({}),
    versionNumber: integer('version_number').notNull().default(1),
    formData: jsonb('form_data').notNull().default({}),
    verificationCode: text('verification_code').notNull().unique(),
    contentHash: text('content_hash').notNull(),
    authorUserId: integer('author_user_id').references(() => users.id),
    authorName: text('author_name').notNull().default(''),
    authorEmail: text('author_email').notNull().default(''),
    requiresCosign: boolean('requires_cosign').notNull().default(false),
    cosignedByName: text('cosigned_by_name'),
    cosignedAt: timestamp('cosigned_at'),
    parentDocumentId: integer('parent_document_id'),
    parentUid: text('parent_uid'),
    amendmentReason: text('amendment_reason'),
    voidReason: text('void_reason'),
    voidedByName: text('voided_by_name'),
    voidedAt: timestamp('voided_at'),
    lockedAt: timestamp('locked_at'),
    legalHold: boolean('legal_hold').notNull().default(false),
    legalHoldReason: text('legal_hold_reason').notNull().default(''),
    legalHoldByName: text('legal_hold_by_name').notNull().default(''),
    legalHoldAt: timestamp('legal_hold_at'),
    retentionUntil: timestamp('retention_until'),
    archivedAt: timestamp('archived_at'),
    checkedOutByEmail: text('checked_out_by_email').notNull().default(''),
    checkedOutByName: text('checked_out_by_name').notNull().default(''),
    checkedOutAt: timestamp('checked_out_at'),
    checkedOutNote: text('checked_out_note').notNull().default(''),
    tags: jsonb('tags').notNull().default([]),
    pkiSignatureJson: jsonb('pki_signature_json'),
    dispositionStatus: text('disposition_status').notNull().default('ACTIVE'),
    printCount: integer('print_count').notNull().default(0),
    lastPrintedAt: timestamp('last_printed_at'),
    tenantId: integer('tenant_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_instances_department').on(table.departmentCode),
    index('idx_instances_status').on(table.status),
    index('idx_instances_verification').on(table.verificationCode),
    index('idx_instances_parent').on(table.parentDocumentId),
    index('idx_instances_legal_hold').on(table.legalHold),
    index('idx_instances_tenant').on(table.tenantId),
    index('idx_fts_document_instances_gin').using(
      'gin',
      sql`(to_tsvector('english', coalesce(${table.uid},'') || ' ' || coalesce(${table.title},'') || ' ' || coalesce(${table.templateCode},'') || ' ' || coalesce(${table.patientName},'') || ' ' || coalesce(${table.patientMrn},'')) || to_tsvector('english', ${table.formData}))`,
    ),
  ],
);

export const documentVersions = pgTable(
  'document_versions',
  {
    id: serial('id').primaryKey(),
    documentId: integer('document_id')
      .notNull()
      .references(() => documentInstances.id, {onDelete: 'cascade'}),
    versionNumber: integer('version_number').notNull(),
    summary: text('summary').notNull(),
    status: text('status').notNull(),
    formData: jsonb('form_data').notNull(),
    contentHash: text('content_hash').notNull(),
    editedByUserId: integer('edited_by_user_id').references(() => users.id),
    editedByName: text('edited_by_name').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_versions_document').on(table.documentId)],
);

export const documentComments = pgTable(
  'document_comments',
  {
    id: serial('id').primaryKey(),
    documentId: integer('document_id')
      .notNull()
      .references(() => documentInstances.id, {onDelete: 'cascade'}),
    fieldKey: text('field_key'),
    sectionTitle: text('section_title'),
    body: text('body').notNull(),
    mentionedEmails: jsonb('mentioned_emails').notNull().default([]),
    resolved: boolean('resolved').notNull().default(false),
    authorUserId: integer('author_user_id').references(() => users.id),
    authorName: text('author_name').notNull().default(''),
    authorRole: text('author_role').notNull().default('CLINICIAN'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_comments_document').on(table.documentId)],
);

export const auditEvents = pgTable(
  'audit_events',
  {
    id: serial('id').primaryKey(),
    documentId: integer('document_id').references(() => documentInstances.id, {
      onDelete: 'set null',
    }),
    templateCode: text('template_code'),
    action: text('action').notNull(),
    actorName: text('actor_name').notNull(),
    actorEmail: text('actor_email').notNull().default(''),
    details: jsonb('details').notNull().default({}),
    prevHash: text('prev_hash').notNull().default(''),
    entryHash: text('entry_hash').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_audit_document').on(table.documentId)],
);

export const hospitalBranding = pgTable('hospital_branding', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  hospitalName: text('hospital_name').notNull().default('Opes Health DMS'),
  tagline: text('tagline').notNull().default('Trusted for a Healthier Tomorrow'),
  address: text('address').notNull().default('Plot 14, Medical Innovation Boulevard, Central District'),
  phone: text('phone').notNull().default('+1 (800) 555-0194'),
  emergencyPhone: text('emergency_phone').notNull().default('+1 (800) 555-0911'),
  email: text('email').notNull().default('records@opeshealthsystems.org'),
  website: text('website').notNull().default('www.opeshealthsystems.org'),
  licenseNumber: text('license_number').notNull().default('MOH-FAC-2026-0842'),
  authorizationNumber: text('authorization_number').notNull().default('AUTH-OHS-2026-4410'),
  regionalDelegation: text('regional_delegation').notNull().default(''),
  healthDistrict: text('health_district').notNull().default(''),
  healthArea: text('health_area').notNull().default(''),
  facilityCategory: text('facility_category').notNull().default(''),
  facilityStatus: text('facility_status').notNull().default(''),
  primaryColor: text('primary_color').notNull().default('#0B2545'),
  accentColor: text('accent_color').notNull().default('#0D8A72'),
  logoDataUrl: text('logo_data_url')
    .notNull()
    .default('/assets/aistudio/OPES_Health_Systems_Emblem_1__77c30901.png'),
  watermarkDataUrl: text('watermark_data_url').notNull().default(''),
  watermarkEnabled: boolean('watermark_enabled').notNull().default(true),
  watermarkOpacity: integer('watermark_opacity').notNull().default(7),
  signatureDataUrl: text('signature_data_url').notNull().default(''),
  signatureName: text('signature_name').notNull().default(''),
  signatureTitle: text('signature_title').notNull().default('Medical Director / Authorized Signatory'),
  stampDataUrl: text('stamp_data_url').notNull().default(''),
  certificateLogoDataUrl: text('certificate_logo_data_url').notNull().default(''),
  defaultCertificateBorderId: text('default_certificate_border_id').notNull().default(''),
  certificateSealConfig: jsonb('certificate_seal_config').$type<Record<string, unknown> | null>().default(null),
  headerLayout: text('header_layout').notNull().default('CLASSIC'),
  defaultPaperSize: text('default_paper_size').notNull().default('A4'),
  footerDisclaimer: text('footer_disclaimer')
    .notNull()
    .default('Official clinical document. Unauthorized alteration voids authenticity. Verify via QR code.'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const clinicalMacros = pgTable(
  'clinical_macros',
  {
    id: serial('id').primaryKey(),
    shortcut: text('shortcut').notNull().unique(),
    title: text('title').notNull(),
    category: text('category').notNull().default('SOAP'),
    content: text('content').notNull(),
    isShared: boolean('is_shared').notNull().default(true),
    createdByName: text('created_by_name').notNull().default(''),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_macros_category').on(table.category)],
);

export const vendors = pgTable(
  'vendors',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    category: text('category').notNull().default('MEDICAL_SUPPLIES'),
    contactName: text('contact_name').notNull().default(''),
    contactEmail: text('contact_email').notNull().default(''),
    contactPhone: text('contact_phone').notNull().default(''),
    taxId: text('tax_id').notNull().default(''),
    paymentTerms: text('payment_terms').notNull().default('Net 30'),
    status: text('status').notNull().default('ACTIVE'),
    rating: integer('rating').notNull().default(4),
    contractExpiryDate: text('contract_expiry_date').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_vendors_category').on(table.category)],
);

export const contracts = pgTable(
  'contracts',
  {
    id: serial('id').primaryKey(),
    contractCode: text('contract_code').notNull().unique(),
    title: text('title').notNull(),
    vendorId: integer('vendor_id').references(() => vendors.id, {onDelete: 'set null'}),
    vendorName: text('vendor_name').notNull().default(''),
    category: text('category').notNull().default('SUPPLY'),
    departmentCode: text('department_code').notNull().default('FIN'),
    valueAmount: text('value_amount').notNull().default(''),
    currency: text('currency').notNull().default('USD'),
    startDate: text('start_date').notNull().default(''),
    endDate: text('end_date').notNull().default(''),
    renewalNoticeDays: integer('renewal_notice_days').notNull().default(60),
    autoRenew: boolean('auto_renew').notNull().default(false),
    status: text('status').notNull().default('ACTIVE'),
    ownerName: text('owner_name').notNull().default(''),
    documentId: integer('document_id').references(() => documentInstances.id, {onDelete: 'set null'}),
    notes: text('notes').notNull().default(''),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_contracts_end_date').on(table.endDate),
    index('idx_contracts_status').on(table.status),
  ],
);

export const approvalSteps = pgTable(
  'approval_steps',
  {
    id: serial('id').primaryKey(),
    documentId: integer('document_id')
      .notNull()
      .references(() => documentInstances.id, {onDelete: 'cascade'}),
    stepOrder: integer('step_order').notNull(),
    roleLabel: text('role_label').notNull(),
    requiredRole: text('required_role').notNull().default('MANAGER'),
    status: text('status').notNull().default('PENDING'),
    approverName: text('approver_name').notNull().default(''),
    approverEmail: text('approver_email').notNull().default(''),
    decisionNote: text('decision_note').notNull().default(''),
    decidedAt: timestamp('decided_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_approval_steps_doc').on(table.documentId)],
);

export const documentShareLinks = pgTable(
  'document_share_links',
  {
    id: serial('id').primaryKey(),
    documentId: integer('document_id')
      .notNull()
      .references(() => documentInstances.id, {onDelete: 'cascade'}),
    tokenHash: text('token_hash').notNull().unique(),
    recipientLabel: text('recipient_label').notNull().default('External Recipient'),
    recipientEmail: text('recipient_email').notNull().default(''),
    allowSign: boolean('allow_sign').notNull().default(false),
    signedAt: timestamp('signed_at'),
    signerName: text('signer_name').notNull().default(''),
    signerTitle: text('signer_title').notNull().default(''),
    signerEmail: text('signer_email').notNull().default(''),
    signatureDataUrl: text('signature_data_url').notNull().default(''),
    signatureHash: text('signature_hash').notNull().default(''),
    signerNote: text('signer_note').notNull().default(''),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    viewCount: integer('view_count').notNull().default(0),
    createdByName: text('created_by_name').notNull().default(''),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_share_links_doc').on(table.documentId),
    index('idx_share_links_hash').on(table.tokenHash),
  ],
);

export const opsSettings = pgTable('ops_settings', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  ceoThresholdAmount: integer('ceo_threshold_amount').notNull().default(5000),
  financeThresholdAmount: integer('finance_threshold_amount').notNull().default(500),
  defaultCurrency: text('default_currency').notNull().default('USD'),
  restrictHrFinance: boolean('restrict_hr_finance').notNull().default(true),
  updatedByEmail: text('updated_by_email').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const vaultFiles = pgTable(
  'vault_files',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    title: text('title').notNull(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull().default(0),
    fileDataBase64: text('file_data_base64').notNull().default(''),
    storageDriver: text('storage_driver').notNull().default('local'),
    storageKey: text('storage_key').notNull().default(''),
    currentVersion: integer('current_version').notNull().default(1),
    pageCount: integer('page_count').notNull().default(1),
    sha256Hash: text('sha256_hash').notNull(),
    category: text('category').notNull().default('SCANNED_CONSENT'),
    departmentCode: text('department_code').notNull().default('ADMIN'),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull().default(''),
    vendorName: text('vendor_name').notNull().default(''),
    tags: jsonb('tags').notNull().default([]),
    ocrText: text('ocr_text').notNull().default(''),
    ocrSummary: text('ocr_summary').notNull().default(''),
    ocrStatus: text('ocr_status').notNull().default('PENDING'),
    retentionYears: integer('retention_years').notNull().default(7),
    retentionUntil: timestamp('retention_until'),
    legalHold: boolean('legal_hold').notNull().default(false),
    legalHoldReason: text('legal_hold_reason').notNull().default(''),
    legalHoldByName: text('legal_hold_by_name').notNull().default(''),
    legalHoldAt: timestamp('legal_hold_at'),
    archivedAt: timestamp('archived_at'),
    dispositionStatus: text('disposition_status').notNull().default('ACTIVE'),
    pkiSignatureJson: jsonb('pki_signature_json'),
    checkedOutByEmail: text('checked_out_by_email').notNull().default(''),
    checkedOutByName: text('checked_out_by_name').notNull().default(''),
    checkedOutAt: timestamp('checked_out_at'),
    checkedOutNote: text('checked_out_note').notNull().default(''),
    uploadedByName: text('uploaded_by_name').notNull().default(''),
    uploadedByEmail: text('uploaded_by_email').notNull().default(''),
    tenantId: integer('tenant_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_vault_files_dept').on(table.departmentCode),
    index('idx_vault_files_mrn').on(table.patientMrn),
    index('idx_vault_files_category').on(table.category),
    index('idx_vault_files_legal_hold').on(table.legalHold),
    index('idx_vault_files_tenant').on(table.tenantId),
    index('idx_fts_vault_files_gin').using(
      'gin',
      sql`(to_tsvector('english', coalesce(${table.uid},'') || ' ' || coalesce(${table.title},'') || ' ' || coalesce(${table.fileName},'') || ' ' || coalesce(${table.patientName},'') || ' ' || coalesce(${table.patientMrn},'') || ' ' || coalesce(${table.ocrSummary},'') || ' ' || coalesce(${table.ocrText},'')) || to_tsvector('english', ${table.tags}))`,
    ),
  ],
);

export const dmsBinders = pgTable(
  'dms_binders',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    binderType: text('binder_type').notNull().default('DEPARTMENT'),
    departmentCode: text('department_code').notNull().default('ADMIN'),
    patientMrn: text('patient_mrn').notNull().default(''),
    description: text('description').notNull().default(''),
    colorTag: text('color_tag').notNull().default('#0F2942'),
    createdByName: text('created_by_name').notNull().default(''),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_dms_binders_type').on(table.binderType),
    index('idx_dms_binders_mrn').on(table.patientMrn),
  ],
);

export const dmsBinderItems = pgTable(
  'dms_binder_items',
  {
    id: serial('id').primaryKey(),
    binderId: integer('binder_id')
      .notNull()
      .references(() => dmsBinders.id, {onDelete: 'cascade'}),
    itemType: text('item_type').notNull(), // DOCUMENT | VAULT_FILE | POLICY
    itemId: integer('item_id').notNull(),
    addedByName: text('added_by_name').notNull().default(''),
    addedAt: timestamp('added_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_binder_item_unique').on(table.binderId, table.itemType, table.itemId),
    index('idx_binder_items_binder').on(table.binderId),
  ],
);

export const policyDocuments = pgTable(
  'policy_documents',
  {
    id: serial('id').primaryKey(),
    policyCode: text('policy_code').notNull().unique(),
    title: text('title').notNull(),
    category: text('category').notNull().default('CLINICAL_SOP'),
    departmentCode: text('department_code').notNull().default('ADMIN'),
    version: text('version').notNull().default('1.0'),
    summary: text('summary').notNull().default(''),
    bodyMarkdown: text('body_markdown').notNull().default(''),
    effectiveDate: text('effective_date').notNull().default(''),
    nextReviewDate: text('next_review_date').notNull().default(''),
    targetRoles: jsonb('target_roles').notNull().default(['ALL']),
    mandatoryAck: boolean('mandatory_ack').notNull().default(true),
    status: text('status').notNull().default('PUBLISHED'),
    authorName: text('author_name').notNull().default(''),
    authorEmail: text('author_email').notNull().default(''),
    publishedAt: timestamp('published_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_policy_docs_status').on(table.status),
    index('idx_policy_docs_review').on(table.nextReviewDate),
    index('idx_fts_policy_documents_gin').using(
      'gin',
      sql`(to_tsvector('english', coalesce(${table.policyCode},'') || ' ' || coalesce(${table.title},'') || ' ' || coalesce(${table.summary},'') || ' ' || coalesce(${table.bodyMarkdown},'')))`,
    ),
  ],
);

export const policyAcknowledgements = pgTable(
  'policy_acknowledgements',
  {
    id: serial('id').primaryKey(),
    policyId: integer('policy_id')
      .notNull()
      .references(() => policyDocuments.id, {onDelete: 'cascade'}),
    policyVersion: text('policy_version').notNull(),
    userEmail: text('user_email').notNull(),
    userName: text('user_name').notNull().default(''),
    userRole: text('user_role').notNull().default('CLINICIAN'),
    attestationNote: text('attestation_note').notNull().default(''),
    signatureHash: text('signature_hash').notNull(),
    acknowledgedAt: timestamp('acknowledged_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_policy_ack_unique').on(table.policyId, table.policyVersion, table.userEmail),
    index('idx_policy_ack_policy').on(table.policyId),
  ],
);

export const roiReleases = pgTable(
  'roi_releases',
  {
    id: serial('id').primaryKey(),
    releaseCode: text('release_code').notNull().unique(),
    recipientName: text('recipient_name').notNull(),
    recipientOrg: text('recipient_org').notNull().default(''),
    purpose: text('purpose').notNull().default('PATIENT_REQUEST'),
    sourceType: text('source_type').notNull(), // DOCUMENT | VAULT_FILE
    sourceId: integer('source_id').notNull(),
    sourceUid: text('source_uid').notNull().default(''),
    redactedFields: jsonb('redacted_fields').notNull().default([]),
    customKeywords: jsonb('custom_keywords').notNull().default([]),
    redactionCount: integer('redaction_count').notNull().default(0),
    contentHash: text('content_hash').notNull(),
    releasedByName: text('released_by_name').notNull().default(''),
    releasedByEmail: text('released_by_email').notNull().default(''),
    releasedAt: timestamp('released_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_roi_releases_released_at').on(table.releasedAt),
    index('idx_roi_releases_source').on(table.sourceType, table.sourceId),
  ],
);

export const vaultFileVersions = pgTable(
  'vault_file_versions',
  {
    id: serial('id').primaryKey(),
    vaultFileId: integer('vault_file_id')
      .notNull()
      .references(() => vaultFiles.id, {onDelete: 'cascade'}),
    versionNumber: integer('version_number').notNull(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull().default(0),
    pageCount: integer('page_count').notNull().default(1),
    storageDriver: text('storage_driver').notNull().default('local'),
    storageKey: text('storage_key').notNull().default(''),
    fileDataBase64: text('file_data_base64').notNull().default(''),
    sha256Hash: text('sha256_hash').notNull(),
    changeNote: text('change_note').notNull().default(''),
    annotationsJson: jsonb('annotations_json').notNull().default([]),
    uploadedByName: text('uploaded_by_name').notNull().default(''),
    uploadedByEmail: text('uploaded_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_vault_version_unique').on(table.vaultFileId, table.versionNumber),
    index('idx_vault_versions_file').on(table.vaultFileId),
  ],
);

export const chartDeficiencyRules = pgTable(
  'chart_deficiency_rules',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    encounterType: text('encounter_type').notNull().default('INPATIENT'),
    departmentCode: text('department_code').notNull().default('ADMIN'),
    requiredTemplateCodes: jsonb('required_template_codes').notNull().default([]),
    requireFinalized: boolean('require_finalized').notNull().default(true),
    requireCosign: boolean('require_cosign').notNull().default(false),
    slaHours: integer('sla_hours').notNull().default(48),
    isActive: boolean('is_active').notNull().default(true),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_deficiency_rules_dept').on(table.departmentCode)],
);

export const chartDeficiencies = pgTable(
  'chart_deficiencies',
  {
    id: serial('id').primaryKey(),
    deficiencyCode: text('deficiency_code').notNull().unique(),
    patientMrn: text('patient_mrn').notNull(),
    patientName: text('patient_name').notNull().default(''),
    encounterNumber: text('encounter_number').notNull().default(''),
    departmentCode: text('department_code').notNull().default('ADMIN'),
    ruleId: integer('rule_id').references(() => chartDeficiencyRules.id, {onDelete: 'set null'}),
    deficiencyType: text('deficiency_type').notNull().default('MISSING_DOCUMENT'),
    templateCode: text('template_code').notNull().default(''),
    templateTitle: text('template_title').notNull().default(''),
    documentId: integer('document_id').references(() => documentInstances.id, {onDelete: 'set null'}),
    assignedToEmail: text('assigned_to_email').notNull().default(''),
    assignedToName: text('assigned_to_name').notNull().default(''),
    status: text('status').notNull().default('OPEN'),
    priority: text('priority').notNull().default('ROUTINE'),
    dueAt: timestamp('due_at'),
    resolvedAt: timestamp('resolved_at'),
    resolvedByName: text('resolved_by_name').notNull().default(''),
    resolutionNote: text('resolution_note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_deficiencies_status').on(table.status),
    index('idx_deficiencies_mrn').on(table.patientMrn),
    index('idx_deficiencies_assignee').on(table.assignedToEmail),
  ],
);

export const captureBatches = pgTable(
  'capture_batches',
  {
    id: serial('id').primaryKey(),
    batchUid: text('batch_uid').notNull().unique(),
    sourceType: text('source_type').notNull().default('SCANNER_BATCH'),
    sourceLabel: text('source_label').notNull().default(''),
    originalFileName: text('original_file_name').notNull().default(''),
    totalPages: integer('total_pages').notNull().default(0),
    splitCount: integer('split_count').notNull().default(0),
    indexedCount: integer('indexed_count').notNull().default(0),
    status: text('status').notNull().default('INDEXING'),
    uploadedByName: text('uploaded_by_name').notNull().default(''),
    uploadedByEmail: text('uploaded_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_capture_batches_status').on(table.status)],
);

export const captureQueueItems = pgTable(
  'capture_queue_items',
  {
    id: serial('id').primaryKey(),
    batchId: integer('batch_id')
      .notNull()
      .references(() => captureBatches.id, {onDelete: 'cascade'}),
    itemUid: text('item_uid').notNull().unique(),
    pageRange: text('page_range').notNull().default('1'),
    pageCount: integer('page_count').notNull().default(1),
    detectedSeparatorCode: text('detected_separator_code').notNull().default(''),
    extractedMrn: text('extracted_mrn').notNull().default(''),
    extractedPatientName: text('extracted_patient_name').notNull().default(''),
    suggestedCategory: text('suggested_category').notNull().default('SCANNED_CONSENT'),
    suggestedDepartment: text('suggested_department').notNull().default('ADMIN'),
    suggestedTitle: text('suggested_title').notNull().default(''),
    ocrText: text('ocr_text').notNull().default(''),
    storageDriver: text('storage_driver').notNull().default('local'),
    storageKey: text('storage_key').notNull().default(''),
    fileDataBase64: text('file_data_base64').notNull().default(''),
    mimeType: text('mime_type').notNull().default('application/pdf'),
    fileSizeBytes: integer('file_size_bytes').notNull().default(0),
    status: text('status').notNull().default('NEEDS_INDEXING'),
    assignedToEmail: text('assigned_to_email').notNull().default(''),
    indexedVaultFileId: integer('indexed_vault_file_id').references(() => vaultFiles.id, {
      onDelete: 'set null',
    }),
    indexedByName: text('indexed_by_name').notNull().default(''),
    indexedAt: timestamp('indexed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_capture_items_batch').on(table.batchId),
    index('idx_capture_items_status').on(table.status),
  ],
);

export const dispositionRequests = pgTable(
  'disposition_requests',
  {
    id: serial('id').primaryKey(),
    dispositionCode: text('disposition_code').notNull().unique(),
    targetType: text('target_type').notNull(), // DOCUMENT | VAULT_FILE
    targetId: integer('target_id').notNull(),
    targetUid: text('target_uid').notNull().default(''),
    targetTitle: text('target_title').notNull().default(''),
    departmentCode: text('department_code').notNull().default('ADMIN'),
    retentionUntil: timestamp('retention_until'),
    status: text('status').notNull().default('QUEUED'), // QUEUED | FIRST_APPROVED | DESTROYED | CANCELLED
    reason: text('reason').notNull().default('Scheduled retention expiration'),
    firstApproverName: text('first_approver_name').notNull().default(''),
    firstApproverEmail: text('first_approver_email').notNull().default(''),
    firstApprovedAt: timestamp('first_approved_at'),
    secondApproverName: text('second_approver_name').notNull().default(''),
    secondApproverEmail: text('second_approver_email').notNull().default(''),
    secondApprovedAt: timestamp('second_approved_at'),
    destroyedAt: timestamp('destroyed_at'),
    certificateCode: text('certificate_code').notNull().default(''),
    certificateHash: text('certificate_hash').notNull().default(''),
    createdByName: text('created_by_name').notNull().default(''),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_disposition_status').on(table.status),
    index('idx_disposition_target').on(table.targetType, table.targetId),
  ],
);

export const routingRules = pgTable(
  'routing_rules',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    triggerEvent: text('trigger_event').notNull().default('VAULT_UPLOAD'),
    conditionDept: text('condition_dept').notNull().default('ALL'),
    conditionCategory: text('condition_category').notNull().default('ALL'),
    conditionTag: text('condition_tag').notNull().default(''),
    conditionMissingMrn: boolean('condition_missing_mrn').notNull().default(false),
    slaHours: integer('sla_hours').notNull().default(24),
    actionType: text('action_type').notNull().default('CREATE_ESCALATION_TASK'),
    actionTarget: text('action_target').notNull().default('ADMIN'),
    isActive: boolean('is_active').notNull().default(true),
    lastRunAt: timestamp('last_run_at'),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_routing_rules_trigger').on(table.triggerEvent)],
);

export const routingTasks = pgTable(
  'routing_tasks',
  {
    id: serial('id').primaryKey(),
    taskCode: text('task_code').notNull().unique(),
    ruleId: integer('rule_id').references(() => routingRules.id, {onDelete: 'set null'}),
    ruleName: text('rule_name').notNull().default(''),
    targetType: text('target_type').notNull(), // DOCUMENT | VAULT_FILE | CONTRACT | CAPTURE_ITEM
    targetId: integer('target_id').notNull(),
    targetLabel: text('target_label').notNull().default(''),
    assignedRole: text('assigned_role').notNull().default('ADMIN'),
    assignedEmail: text('assigned_email').notNull().default(''),
    status: text('status').notNull().default('OPEN'), // OPEN | ESCALATED | COMPLETED
    dueAt: timestamp('due_at'),
    escalatedAt: timestamp('escalated_at'),
    completedByName: text('completed_by_name').notNull().default(''),
    completedAt: timestamp('completed_at'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_routing_tasks_status').on(table.status),
    index('idx_routing_tasks_target').on(table.targetType, table.targetId),
  ],
);

export const savedMetadataViews = pgTable(
  'saved_metadata_views',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    entityType: text('entity_type').notNull().default('ALL'), // ALL | DOCUMENTS | VAULT_FILES | POLICIES
    filtersJson: jsonb('filters_json').notNull().default({}),
    isShared: boolean('is_shared').notNull().default(true),
    ownerEmail: text('owner_email').notNull().default(''),
    ownerName: text('owner_name').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_saved_views_owner').on(table.ownerEmail)],
);

export const documentAcls = pgTable(
  'document_acls',
  {
    id: serial('id').primaryKey(),
    resourceType: text('resource_type').notNull(), // DOCUMENT | VAULT_FILE | BINDER
    resourceId: integer('resource_id').notNull(),
    granteeType: text('grantee_type').notNull().default('USER_EMAIL'), // USER_EMAIL | ROLE
    granteeValue: text('grantee_value').notNull(),
    permission: text('permission').notNull().default('VIEW'), // VIEW | EDIT | ADMIN | DENY
    isRestrictedMode: boolean('is_restricted_mode').notNull().default(false),
    expiresAt: timestamp('expires_at'),
    reason: text('reason').notNull().default(''),
    grantedByName: text('granted_by_name').notNull().default(''),
    grantedByEmail: text('granted_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_doc_acls_resource').on(table.resourceType, table.resourceId),
    index('idx_doc_acls_grantee').on(table.granteeType, table.granteeValue),
  ],
);

export const documentLinks = pgTable(
  'document_links',
  {
    id: serial('id').primaryKey(),
    sourceType: text('source_type').notNull(), // DOCUMENT | VAULT_FILE
    sourceId: integer('source_id').notNull(),
    targetType: text('target_type').notNull(), // DOCUMENT | VAULT_FILE
    targetId: integer('target_id').notNull(),
    relationType: text('relation_type').notNull().default('SUPPORTS'),
    notes: text('notes').notNull().default(''),
    createdByName: text('created_by_name').notNull().default(''),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_doc_links_unique').on(
      table.sourceType,
      table.sourceId,
      table.targetType,
      table.targetId,
      table.relationType,
    ),
    index('idx_doc_links_source').on(table.sourceType, table.sourceId),
    index('idx_doc_links_target').on(table.targetType, table.targetId),
  ],
);

export const pkiCertificates = pgTable('pki_certificates', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  commonName: text('common_name').notNull(),
  organization: text('organization').notNull(),
  serialNumber: text('serial_number').notNull(),
  fingerprintSha256: text('fingerprint_sha256').notNull(),
  algorithm: text('algorithm').notNull().default('RSA-2048-SHA256'),
  certificatePem: text('certificate_pem').notNull(),
  publicKeyPem: text('public_key_pem').notNull(),
  privateKeyPem: text('private_key_pem').notNull(),
  validFrom: timestamp('valid_from').notNull(),
  validUntil: timestamp('valid_until').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const departmentsRelations = relations(departments, ({many}) => ({
  templates: many(documentTemplates),
}));

export const documentTemplatesRelations = relations(documentTemplates, ({one, many}) => ({
  department: one(departments, {
    fields: [documentTemplates.departmentCode],
    references: [departments.code],
  }),
  instances: many(documentInstances),
}));

export const documentInstancesRelations = relations(documentInstances, ({one, many}) => ({
  template: one(documentTemplates, {
    fields: [documentInstances.templateId],
    references: [documentTemplates.id],
  }),
  author: one(users, {
    fields: [documentInstances.authorUserId],
    references: [users.id],
  }),
  versions: many(documentVersions),
  comments: many(documentComments),
  auditEvents: many(auditEvents),
}));

export const documentVersionsRelations = relations(documentVersions, ({one}) => ({
  document: one(documentInstances, {
    fields: [documentVersions.documentId],
    references: [documentInstances.id],
  }),
}));

export const documentCommentsRelations = relations(documentComments, ({one}) => ({
  document: one(documentInstances, {
    fields: [documentComments.documentId],
    references: [documentInstances.id],
  }),
}));

// ═══════════════════════════════════════════════════════════════════════════
// ENTERPRISE ECM/DMS PARITY TABLES (OnBase / M-Files / Laserfiche / OpenText)
// ═══════════════════════════════════════════════════════════════════════════

export const mfaSecrets = pgTable('mfa_secrets', {
  id: serial('id').primaryKey(),
  userEmail: text('user_email').notNull().unique(),
  totpSecret: text('totp_secret').notNull(),
  enabled: boolean('enabled').notNull().default(false),
  recoveryHashes: jsonb('recovery_hashes').notNull().default([]),
  lastVerifiedAt: timestamp('last_verified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const ssoProviders = pgTable('sso_providers', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  protocol: text('protocol').notNull().default('OIDC'), // OIDC | SAML2 | LDAP | SCIM2
  issuerUrl: text('issuer_url').notNull().default(''),
  metadataUrl: text('metadata_url').notNull().default(''),
  clientId: text('client_id').notNull().default(''),
  attributeMappingJson: jsonb('attribute_mapping_json').notNull().default({}),
  scimEnabled: boolean('scim_enabled').notNull().default(false),
  scimTokenHash: text('scim_token_hash').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  lastSyncAt: timestamp('last_sync_at'),
  createdByEmail: text('created_by_email').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const breakTheGlassGrants = pgTable(
  'break_the_glass_grants',
  {
    id: serial('id').primaryKey(),
    grantCode: text('grant_code').notNull().unique(),
    userEmail: text('user_email').notNull(),
    userName: text('user_name').notNull().default(''),
    userRole: text('user_role').notNull().default(''),
    targetType: text('target_type').notNull(), // DOCUMENT | VAULT_FILE | PATIENT_MRN
    targetRef: text('target_ref').notNull(),
    justification: text('justification').notNull(),
    emergencyCode: text('emergency_code').notNull().default('CLINICAL_EMERGENCY'),
    status: text('status').notNull().default('ACTIVE'), // ACTIVE | EXPIRED | REVOKED
    expiresAt: timestamp('expires_at').notNull(),
    revokedByEmail: text('revoked_by_email').notNull().default(''),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_btg_user_target').on(table.userEmail, table.targetType, table.targetRef),
    index('idx_btg_status').on(table.status),
  ],
);

export const captureChannels = pgTable('capture_channels', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  channelType: text('channel_type').notNull().default('EMAIL_IMAP'), // EMAIL_IMAP | EFAX | GRAPH_API | WATCHED_FOLDER | TWAIN_BRIDGE | MOBILE_SCAN
  endpoint: text('endpoint').notNull().default(''),
  defaultDepartment: text('default_department').notNull().default('HIM'),
  defaultCategory: text('default_category').notNull().default('SCANNED_OTHER'),
  autoOcr: boolean('auto_ocr').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  ingestedCount: integer('ingested_count').notNull().default(0),
  lastPolledAt: timestamp('last_polled_at'),
  lastStatus: text('last_status').notNull().default('READY'),
  configJson: jsonb('config_json').notNull().default({}),
  createdByEmail: text('created_by_email').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const zonalOcrTemplates = pgTable('zonal_ocr_templates', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  documentCategory: text('document_category').notNull().default('SIGNED_CONSENT'),
  departmentCode: text('department_code').notNull().default('ALL'),
  minConfidence: integer('min_confidence').notNull().default(85),
  zonesJson: jsonb('zones_json').notNull().default([]),
  isActive: boolean('is_active').notNull().default(true),
  createdByEmail: text('created_by_email').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const physicalLocations = pgTable('physical_locations', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  facility: text('facility').notNull().default('Main Hospital'),
  room: text('room').notNull().default(''),
  aisle: text('aisle').notNull().default(''),
  rackShelf: text('rack_shelf').notNull().default(''),
  storageType: text('storage_type').notNull().default('ONSITE_ARCHIVE'), // ONSITE_ARCHIVE | OFFSITE_WAREHOUSE | CLINIC_FILING | COLD_STORAGE
  capacity: integer('capacity').notNull().default(100),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const physicalRecords = pgTable(
  'physical_records',
  {
    id: serial('id').primaryKey(),
    barcode: text('barcode').notNull().unique(),
    title: text('title').notNull(),
    recordType: text('record_type').notNull().default('CHART'), // CHART | BOX | MICROFILM | MEDIA | LEDGER
    patientMrn: text('patient_mrn').notNull().default(''),
    departmentCode: text('department_code').notNull().default('HIM'),
    locationId: integer('location_id').references(() => physicalLocations.id, {onDelete: 'set null'}),
    status: text('status').notNull().default('IN_STORAGE'), // IN_STORAGE | CHECKED_OUT | IN_TRANSIT | DESTROYED
    checkedOutToEmail: text('checked_out_to_email').notNull().default(''),
    checkedOutToName: text('checked_out_to_name').notNull().default(''),
    dueBackAt: timestamp('due_back_at'),
    retentionUntil: timestamp('retention_until'),
    legalHold: boolean('legal_hold').notNull().default(false),
    notes: text('notes').notNull().default(''),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_phys_records_mrn').on(table.patientMrn),
    index('idx_phys_records_status').on(table.status),
  ],
);

export const physicalCustodyEvents = pgTable(
  'physical_custody_events',
  {
    id: serial('id').primaryKey(),
    physicalRecordId: integer('physical_record_id')
      .notNull()
      .references(() => physicalRecords.id, {onDelete: 'cascade'}),
    eventType: text('event_type').notNull(), // CREATED | CHECK_OUT | CHECK_IN | TRANSFER | HOLD_CHANGED | DESTROYED
    actorName: text('actor_name').notNull().default(''),
    actorEmail: text('actor_email').notNull().default(''),
    custodianName: text('custodian_name').notNull().default(''),
    locationLabel: text('location_label').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_phys_custody_record').on(table.physicalRecordId)],
);

export const workflowDefinitions = pgTable('workflow_definitions', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  triggerEvent: text('trigger_event').notNull().default('MANUAL'), // MANUAL | DOCUMENT_CREATED | VAULT_UPLOAD | ROI_REQUEST | DEFICIENCY_OPENED
  nodesJson: jsonb('nodes_json').notNull().default([]),
  edgesJson: jsonb('edges_json').notNull().default([]),
  isActive: boolean('is_active').notNull().default(true),
  runCount: integer('run_count').notNull().default(0),
  createdByEmail: text('created_by_email').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const workflowInstances = pgTable(
  'workflow_instances',
  {
    id: serial('id').primaryKey(),
    instanceCode: text('instance_code').notNull().unique(),
    workflowId: integer('workflow_id')
      .notNull()
      .references(() => workflowDefinitions.id, {onDelete: 'cascade'}),
    targetType: text('target_type').notNull().default('VAULT_FILE'),
    targetId: integer('target_id').notNull().default(0),
    targetLabel: text('target_label').notNull().default(''),
    currentNodeId: text('current_node_id').notNull().default(''),
    status: text('status').notNull().default('RUNNING'), // RUNNING | COMPLETED | CANCELLED
    stepLogJson: jsonb('step_log_json').notNull().default([]),
    startedByEmail: text('started_by_email').notNull().default(''),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_wf_instances_status').on(table.status)],
);

export const retentionEventRules = pgTable('retention_event_rules', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  departmentCode: text('department_code').notNull().default('ALL'),
  recordCategory: text('record_category').notNull().default('ALL'),
  triggerEvent: text('trigger_event').notNull().default('DISCHARGE_DATE'), // DISCHARGE_DATE | AGE_21 | EMPLOYMENT_END | CONTRACT_EXPIRY | CASE_CLOSED
  yearsAfterEvent: integer('years_after_event').notNull().default(7),
  dispositionAction: text('disposition_action').notNull().default('FOUR_EYES_REVIEW'), // FOUR_EYES_REVIEW | ARCHIVE_COLD | PERMANENT_KEEP
  authorityCitation: text('authority_citation').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdByEmail: text('created_by_email').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const legalMatters = pgTable('legal_matters', {
  id: serial('id').primaryKey(),
  matterCode: text('matter_code').notNull().unique(),
  docketNumber: text('docket_number').notNull().default(''),
  title: text('title').notNull(),
  leadCounsel: text('lead_counsel').notNull().default(''),
  custodiansJson: jsonb('custodians_json').notNull().default([]),
  description: text('description').notNull().default(''),
  status: text('status').notNull().default('OPEN_HOLD'), // OPEN_HOLD | DISCOVERY_EXPORTED | CLOSED
  openedByEmail: text('opened_by_email').notNull().default(''),
  closedAt: timestamp('closed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const legalMatterItems = pgTable(
  'legal_matter_items',
  {
    id: serial('id').primaryKey(),
    matterId: integer('matter_id')
      .notNull()
      .references(() => legalMatters.id, {onDelete: 'cascade'}),
    targetType: text('target_type').notNull(), // DOCUMENT | VAULT_FILE | PHYSICAL_RECORD
    targetId: integer('target_id').notNull(),
    targetUid: text('target_uid').notNull().default(''),
    targetTitle: text('target_title').notNull().default(''),
    addedByEmail: text('added_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_legal_matter_item_unique').on(table.matterId, table.targetType, table.targetId),
  ],
);

export const interopMessages = pgTable(
  'interop_messages',
  {
    id: serial('id').primaryKey(),
    messageCode: text('message_code').notNull().unique(),
    protocol: text('protocol').notNull().default('HL7_V2'), // HL7_V2 | FHIR_R4
    messageType: text('message_type').notNull().default('ADT^A01'),
    direction: text('direction').notNull().default('INBOUND'), // INBOUND | OUTBOUND
    patientMrn: text('patient_mrn').notNull().default(''),
    status: text('status').notNull().default('PROCESSED'), // PROCESSED | ERROR | IGNORED
    rawPayload: text('raw_payload').notNull().default(''),
    parsedSummaryJson: jsonb('parsed_summary_json').notNull().default({}),
    actorEmail: text('actor_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_interop_mrn').on(table.patientMrn)],
);

export const patientMerges = pgTable('patient_merges', {
  id: serial('id').primaryKey(),
  mergeCode: text('merge_code').notNull().unique(),
  survivingMrn: text('surviving_mrn').notNull(),
  retiredMrn: text('retired_mrn').notNull(),
  movedCountsJson: jsonb('moved_counts_json').notNull().default({}),
  movedRefsJson: jsonb('moved_refs_json').notNull().default({}),
  reason: text('reason').notNull().default(''),
  status: text('status').notNull().default('MERGED'), // MERGED | UNMERGED
  actorName: text('actor_name').notNull().default(''),
  actorEmail: text('actor_email').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  unmergedAt: timestamp('unmerged_at'),
});

export const signatureEnvelopes = pgTable('signature_envelopes', {
  id: serial('id').primaryKey(),
  envelopeCode: text('envelope_code').notNull().unique(),
  title: text('title').notNull(),
  targetType: text('target_type').notNull().default('DOCUMENT'), // DOCUMENT | VAULT_FILE
  targetId: integer('target_id').notNull(),
  targetUid: text('target_uid').notNull().default(''),
  message: text('message').notNull().default(''),
  status: text('status').notNull().default('SENT'), // SENT | PARTIALLY_SIGNED | COMPLETED | VOIDED
  requireOtp: boolean('require_otp').notNull().default(false),
  expiresAt: timestamp('expires_at'),
  completedAt: timestamp('completed_at'),
  createdByName: text('created_by_name').notNull().default(''),
  createdByEmail: text('created_by_email').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const envelopeSigners = pgTable(
  'envelope_signers',
  {
    id: serial('id').primaryKey(),
    envelopeId: integer('envelope_id')
      .notNull()
      .references(() => signatureEnvelopes.id, {onDelete: 'cascade'}),
    signOrder: integer('sign_order').notNull().default(1),
    signerName: text('signer_name').notNull(),
    signerEmail: text('signer_email').notNull(),
    signerRole: text('signer_role').notNull().default('PATIENT'), // PATIENT | GUARDIAN | VENDOR | WITNESS | PHYSICIAN
    accessToken: text('access_token').notNull().unique(),
    otpCodeHash: text('otp_code_hash').notNull().default(''),
    status: text('status').notNull().default('PENDING'), // PENDING | SIGNED | DECLINED
    signatureDataUrl: text('signature_data_url').notNull().default(''),
    signedIp: text('signed_ip').notNull().default(''),
    signedAt: timestamp('signed_at'),
    declineReason: text('decline_reason').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_envelope_signers_env').on(table.envelopeId)],
);

export const roiRequests = pgTable(
  'roi_requests',
  {
    id: serial('id').primaryKey(),
    requestCode: text('request_code').notNull().unique(),
    requesterName: text('requester_name').notNull(),
    requesterEmail: text('requester_email').notNull(),
    requesterPhone: text('requester_phone').notNull().default(''),
    relationship: text('relationship').notNull().default('SELF'), // SELF | LEGAL_GUARDIAN | ATTORNEY | INSURER | REFERRING_PROVIDER
    patientMrn: text('patient_mrn').notNull(),
    patientName: text('patient_name').notNull(),
    patientDob: text('patient_dob').notNull().default(''),
    purpose: text('purpose').notNull().default('PERSONAL_COPY'),
    dateRange: text('date_range').notNull().default(''),
    deliveryFormat: text('delivery_format').notNull().default('ENCRYPTED_PDF'),
    status: text('status').notNull().default('SUBMITTED'), // SUBMITTED | IDENTITY_VERIFIED | IN_FULFILLMENT | APPROVED_READY | DENIED
    reviewerNotes: text('reviewer_notes').notNull().default(''),
    fulfilledReleaseCode: text('fulfilled_release_code').notNull().default(''),
    downloadToken: text('download_token').notNull().unique(),
    processedByEmail: text('processed_by_email').notNull().default(''),
    processedAt: timestamp('processed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_roi_requests_status').on(table.status)],
);

export const tenants = pgTable('tenants', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  region: text('region').notNull().default('primary'),
  kmsKeyFingerprint: text('kms_key_fingerprint').notNull().default(''),
  storageBucket: text('storage_bucket').notNull().default('local-vault'),
  retentionDefaultYears: integer('retention_default_years').notNull().default(7),
  complianceProfile: text('compliance_profile').notNull().default('HIPAA_ISO15489'),
  isPrimary: boolean('is_primary').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const outboundMessages = pgTable('outbound_messages', {
  id: serial('id').primaryKey(),
  messageCode: text('message_code').notNull().unique(),
  channel: text('channel').notNull().default('EMAIL'), // EMAIL | SMS | WEBHOOK
  recipient: text('recipient').notNull(),
  subject: text('subject').notNull().default(''),
  bodyPreview: text('body_preview').notNull().default(''),
  status: text('status').notNull().default('QUEUED'), // QUEUED | SENT | FAILED
  provider: text('provider').notNull().default('SMTP_LOG'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ═══════════════════════════════════════════════════════════════════════════════
// ADMIN PLATFORM CONTROLS, BLOG CMS, PATIENT QR INTAKE & PAYMENTS LEDGER
// ═══════════════════════════════════════════════════════════════════════════════

export const platformSettings = pgTable('platform_settings', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(), // 'default'
  billingEnabled: boolean('billing_enabled').notNull().default(false),
  freeTierNotice: text('free_tier_notice')
    .notNull()
    .default('OPES CDMS is currently running 100% free for all hospital departments and clinics.'),
  enabledDemoRoles: jsonb('enabled_demo_roles')
    .notNull()
    .default(['ADMIN', 'PHYSICIAN', 'NURSE', 'EXECUTIVE']),
  deletedDemoEmails: jsonb('deleted_demo_emails').notNull().default([]),
  paypalMode: text('paypal_mode').notNull().default('sandbox'), // sandbox | live
  mtnMomoEnvironment: text('mtn_momo_environment').notNull().default('sandbox'),
  billingPlansJson: jsonb('billing_plans_json').notNull().default([]),
  campusIsolationMode: text('campus_isolation_mode').notNull().default('STRICT_CAMPUS'), // STRICT_CAMPUS | SHARED_PATIENTS | INTAKE_ONLY
  onboardingMode: text('onboarding_mode').notNull().default('INSTANT'), // INSTANT | APPROVAL_REQUIRED | ADMIN_ONLY
  alertRecipientEmail: text('alert_recipient_email').notNull().default(''),
  maintenanceMode: boolean('maintenance_mode').notNull().default(false),
  maintenanceMessage: text('maintenance_message')
    .notNull()
    .default('Scheduled platform maintenance is in progress. Please check back shortly.'),
  featureFlagsJson: jsonb('feature_flags_json').$type<Record<string, boolean>>().notNull().default({}),
  backupScheduleEnabled: boolean('backup_schedule_enabled').notNull().default(false),
  backupScheduleIntervalHours: integer('backup_schedule_interval_hours').notNull().default(24),
  backupRetentionCount: integer('backup_retention_count').notNull().default(10),
  faqContentJson: jsonb('faq_content_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
  howToContentJson: jsonb('how_to_content_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
  robotsTxtOverride: text('robots_txt_override').notNull().default(''),
  llmsTxtOverride: text('llms_txt_override').notNull().default(''),
  updatedByEmail: text('updated_by_email').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const blogPosts = pgTable(
  'blog_posts',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    category: text('category').notNull().default('Clinical Governance'),
    summary: text('summary').notNull().default(''),
    content: text('content').notNull().default(''),
    authorName: text('author_name').notNull().default('OPES Editorial Team'),
    authorEmail: text('author_email').notNull().default(''),
    coverImageUrl: text('cover_image_url').notNull().default(''),
    seoDescription: text('seo_description').notNull().default(''),
    seoKeywords: text('seo_keywords').notNull().default(''),
    readingMinutes: integer('reading_minutes').notNull().default(6),
    relatedFormCodes: jsonb('related_form_codes').$type<string[]>().notNull().default([]),
    versionNumber: integer('version_number').notNull().default(1),
    contentHash: text('content_hash').notNull().default(''),
    ratingSum: integer('rating_sum').notNull().default(0),
    ratingCount: integer('rating_count').notNull().default(0),
    featured: boolean('featured').notNull().default(false),
    status: text('status').notNull().default('DRAFT'), // DRAFT | PUBLISHED
    publishedAt: timestamp('published_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_blog_posts_status').on(table.status),
    index('idx_blog_posts_category').on(table.category),
    index('idx_blog_posts_featured').on(table.featured),
  ],
);

export const blogPostRatings = pgTable(
  'blog_post_ratings',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .notNull()
      .references(() => blogPosts.id, {onDelete: 'cascade'}),
    voterKey: text('voter_key').notNull(),
    voterName: text('voter_name').notNull().default(''),
    rating: integer('rating').notNull(), // 1..5
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_blog_post_ratings_post_voter').on(table.postId, table.voterKey),
    index('idx_blog_post_ratings_post').on(table.postId),
  ],
);

export const blogPostComments = pgTable(
  'blog_post_comments',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .notNull()
      .references(() => blogPosts.id, {onDelete: 'cascade'}),
    authorName: text('author_name').notNull(),
    authorRole: text('author_role').notNull().default(''),
    authorEmail: text('author_email').notNull().default(''),
    isVerifiedStaff: boolean('is_verified_staff').notNull().default(false),
    body: text('body').notNull(),
    status: text('status').notNull().default('VISIBLE'), // VISIBLE | HIDDEN
    moderatedBy: text('moderated_by').notNull().default(''),
    moderatedAt: timestamp('moderated_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_blog_post_comments_post_status').on(table.postId, table.status),
  ],
);

export const blogPostRevisions = pgTable(
  'blog_post_revisions',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .notNull()
      .references(() => blogPosts.id, {onDelete: 'cascade'}),
    versionNumber: integer('version_number').notNull(),
    title: text('title').notNull(),
    summary: text('summary').notNull().default(''),
    content: text('content').notNull().default(''),
    contentHash: text('content_hash').notNull().default(''),
    changeSummary: text('change_summary').notNull().default('Initial publication'),
    editorName: text('editor_name').notNull().default('OPES Editorial Team'),
    editorEmail: text('editor_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_blog_post_revisions_post_ver').on(table.postId, table.versionNumber),
    index('idx_blog_post_revisions_post').on(table.postId),
  ],
);

export const intakeSessions = pgTable(
  'intake_sessions',
  {
    id: serial('id').primaryKey(),
    token: text('token').notNull().unique(),
    title: text('title').notNull(),
    templateCode: text('template_code').notNull(),
    departmentCode: text('department_code').notNull(),
    tenantId: integer('tenant_id'),
    isActive: boolean('is_active').notNull().default(true),
    expiresAt: timestamp('expires_at'),
    submissionCount: integer('submission_count').notNull().default(0),
    createdByName: text('created_by_name').notNull().default(''),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_intake_sessions_dept').on(table.departmentCode),
    index('idx_intake_sessions_tenant').on(table.tenantId),
  ],
);

export const intakeSubmissions = pgTable(
  'intake_submissions',
  {
    id: serial('id').primaryKey(),
    confirmationCode: text('confirmation_code').notNull().unique(),
    sessionId: integer('session_id')
      .notNull()
      .references(() => intakeSessions.id, {onDelete: 'cascade'}),
    templateCode: text('template_code').notNull(),
    departmentCode: text('department_code').notNull(),
    tenantId: integer('tenant_id'),
    language: text('language').notNull().default('en'),
    patientName: text('patient_name').notNull(),
    patientPhone: text('patient_phone').notNull().default(''),
    patientDob: text('patient_dob').notNull().default(''),
    formData: jsonb('form_data').notNull().default({}),
    signatureDataUrl: text('signature_data_url').notNull().default(''),
    status: text('status').notNull().default('PENDING'), // PENDING | CONVERTED | ARCHIVED
    convertedDocumentId: integer('converted_document_id'),
    convertedPatientId: integer('converted_patient_id'),
    reviewedByEmail: text('reviewed_by_email').notNull().default(''),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_intake_submissions_status').on(table.status),
    index('idx_intake_submissions_session').on(table.sessionId),
    index('idx_intake_submissions_tenant').on(table.tenantId),
  ],
);

export const paymentTransactions = pgTable(
  'payment_transactions',
  {
    id: serial('id').primaryKey(),
    reference: text('reference').notNull().unique(),
    provider: text('provider').notNull(), // PAYPAL | MTN_MOMO
    planCode: text('plan_code').notNull().default('STANDARD'),
    amountCents: integer('amount_cents').notNull().default(0),
    currency: text('currency').notNull().default('USD'),
    payerIdentifier: text('payer_identifier').notNull().default(''),
    externalId: text('external_id').notNull().default(''),
    status: text('status').notNull().default('PENDING'), // PENDING | COMPLETED | FAILED | CANCELLED
    tenantId: integer('tenant_id'),
    metadataJson: jsonb('metadata_json').notNull().default({}),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_payment_tx_provider').on(table.provider),
    index('idx_payment_tx_status').on(table.status),
    index('idx_payment_tx_tenant').on(table.tenantId),
  ],
);

// ═══════════════════════════════════════════════════════════════════════════════
// HOSPITAL SELF-ONBOARDING, WARD CENSUS, SBAR HANDOFFS, CLINICAL ORDERS & DEPT SLA
// ═══════════════════════════════════════════════════════════════════════════════

export const hospitalOnboardingRequests = pgTable(
  'hospital_onboarding_requests',
  {
    id: serial('id').primaryKey(),
    requestCode: text('request_code').notNull().unique(),
    hospitalName: text('hospital_name').notNull(),
    hospitalCode: text('hospital_code').notNull(),
    city: text('city').notNull().default(''),
    country: text('country').notNull().default(''),
    facilityType: text('facility_type').notNull().default('General Hospital'),
    adminName: text('admin_name').notNull(),
    adminEmail: text('admin_email').notNull(),
    adminPhone: text('admin_phone').notNull().default(''),
    selectedDepartmentsJson: jsonb('selected_departments_json').notNull().default([]),
    modeUsed: text('mode_used').notNull().default('INSTANT'), // INSTANT | APPROVAL_REQUIRED
    status: text('status').notNull().default('PENDING'), // PENDING | APPROVED | REJECTED
    provisionedTenantId: integer('provisioned_tenant_id'),
    provisionedStaffId: text('provisioned_staff_id').notNull().default(''),
    reviewerEmail: text('reviewer_email').notNull().default(''),
    reviewerNotes: text('reviewer_notes').notNull().default(''),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_onboarding_status').on(table.status)],
);

export const departmentOverrides = pgTable(
  'department_overrides',
  {
    id: serial('id').primaryKey(),
    departmentCode: text('department_code').notNull().unique(),
    tenantId: integer('tenant_id'),
    customHeaderTitle: text('custom_header_title').notNull().default(''),
    customSubtitle: text('custom_subtitle').notNull().default(''),
    accentHex: text('accent_hex').notNull().default('#0F2942'),
    slaHours: integer('sla_hours').notNull().default(24),
    escalationEmail: text('escalation_email').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    updatedByEmail: text('updated_by_email').notNull().default(''),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_dept_overrides_tenant').on(table.tenantId)],
);

export const healthNetworkConfigs = pgTable(
  'health_network_configs',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique().default('opes-health-network'),
    tenantId: integer('tenant_id'),
    enabled: boolean('enabled').notNull().default(false),
    baseUrl: text('base_url').notNull().default('https://opeshealthnetwork.com'),
    pushPath: text('push_path').notNull().default('/api/v1/fhir/bundle'),
    apiKey: text('api_key').notNull().default(''),
    apiKeyLast4: text('api_key_last4').notNull().default(''),
    autoPushOnFinalize: boolean('auto_push_on_finalize').notNull().default(true),
    environment: text('environment').notNull().default('SANDBOX'), // SANDBOX | PRODUCTION
    facilityNetworkId: text('facility_network_id').notNull().default(''),
    lastTestedAt: timestamp('last_tested_at'),
    lastStatus: text('last_status').notNull().default('UNCONFIGURED'),
    lastError: text('last_error').notNull().default(''),
    updatedByEmail: text('updated_by_email').notNull().default(''),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_hn_configs_tenant').on(table.tenantId)],
);

export const healthNetworkSyncQueue = pgTable(
  'health_network_sync_queue',
  {
    id: serial('id').primaryKey(),
    syncUid: text('sync_uid').notNull().unique(),
    tenantId: integer('tenant_id'),
    documentId: integer('document_id'),
    documentUid: text('document_uid').notNull().default(''),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull().default(''),
    opesHealthId: text('opes_health_id').notNull().default(''),
    resourceType: text('resource_type').notNull().default('Bundle'),
    payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('PENDING'), // PENDING | SENT | FAILED | SKIPPED
    attempts: integer('attempts').notNull().default(0),
    httpStatus: integer('http_status'),
    lastError: text('last_error').notNull().default(''),
    remoteRef: text('remote_ref').notNull().default(''),
    sentAt: timestamp('sent_at'),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_hn_sync_status').on(table.status),
    index('idx_hn_sync_doc').on(table.documentId),
    index('idx_hn_sync_health_id').on(table.opesHealthId),
    index('idx_hn_sync_tenant').on(table.tenantId),
  ],
);

export const formSuggestions = pgTable(
  'form_suggestions',
  {
    id: serial('id').primaryKey(),
    suggestionUid: text('suggestion_uid').notNull().unique(),
    tenantId: integer('tenant_id'),
    suggestionType: text('suggestion_type').notNull().default('NEW_FORM'), // NEW_FORM | IMPROVE_EXISTING
    targetTemplateCode: text('target_template_code').notNull().default(''),
    targetTemplateTitle: text('target_template_title').notNull().default(''),
    proposedTitle: text('proposed_title').notNull().default(''),
    departmentCode: text('department_code').notNull().default('GEN'),
    documentType: text('document_type').notNull().default('FORM'),
    suggestedFieldsJson: jsonb('suggested_fields_json')
      .$type<
        Array<{
          label: string;
          fieldType: string;
          section: string;
          required: boolean;
          notes: string;
        }>
      >()
      .notNull()
      .default([]),
    rationale: text('rationale').notNull().default(''),
    status: text('status').notNull().default('PENDING'), // PENDING | UNDER_REVIEW | APPROVED | IMPLEMENTED | DECLINED
    reviewNote: text('review_note').notNull().default(''),
    reviewedByName: text('reviewed_by_name').notNull().default(''),
    reviewedByEmail: text('reviewed_by_email').notNull().default(''),
    reviewedAt: timestamp('reviewed_at'),
    submittedByEmail: text('submitted_by_email').notNull().default(''),
    submittedByName: text('submitted_by_name').notNull().default(''),
    submittedByRole: text('submitted_by_role').notNull().default(''),
    upvotes: integer('upvotes').notNull().default(1),
    upvotedByJson: jsonb('upvoted_by_json').$type<string[]>().notNull().default([]),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_form_suggestions_type').on(table.suggestionType),
    index('idx_form_suggestions_status').on(table.status),
    index('idx_form_suggestions_tpl').on(table.targetTemplateCode),
    index('idx_form_suggestions_tenant').on(table.tenantId),
  ],
);

// ═══════════════════════════════════════════════════════════════════════════════
// CPANEL SECURITY, SESSIONS, ERROR LOGS, SCHEDULED BACKUPS & WEBHOOK DELIVERY LOG
// ═══════════════════════════════════════════════════════════════════════════════

export const staffSessions = pgTable(
  'staff_sessions',
  {
    id: serial('id').primaryKey(),
    jti: text('jti').notNull().unique(),
    userUid: text('user_uid').notNull(),
    userEmail: text('user_email').notNull(),
    userName: text('user_name').notNull().default(''),
    userRole: text('user_role').notNull().default('PHYSICIAN'),
    authType: text('auth_type').notNull().default('staff-password'), // staff-password | pin-switch | demo | mfa
    ipAddress: text('ip_address').notNull().default(''),
    userAgent: text('user_agent').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    revokedByEmail: text('revoked_by_email').notNull().default(''),
  },
  (table) => [
    index('idx_staff_sessions_email').on(table.userEmail),
    index('idx_staff_sessions_revoked').on(table.revokedAt),
    index('idx_staff_sessions_expires').on(table.expiresAt),
  ],
);

export const authFailedAttempts = pgTable(
  'auth_failed_attempts',
  {
    id: serial('id').primaryKey(),
    identifier: text('identifier').notNull().default(''),
    ipAddress: text('ip_address').notNull().default(''),
    userAgent: text('user_agent').notNull().default(''),
    authChannel: text('auth_channel').notNull().default('PASSWORD'), // PASSWORD | PIN | MFA
    reason: text('reason').notNull().default('INVALID_CREDENTIALS'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_auth_failed_created').on(table.createdAt),
    index('idx_auth_failed_identifier').on(table.identifier),
  ],
);

export const serverErrorLogs = pgTable(
  'server_error_logs',
  {
    id: serial('id').primaryKey(),
    level: text('level').notNull().default('error'), // error | warn
    requestId: text('request_id').notNull().default(''),
    method: text('method').notNull().default(''),
    route: text('route').notNull().default(''),
    statusCode: integer('status_code').notNull().default(500),
    message: text('message').notNull().default(''),
    detailsJson: jsonb('details_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_server_error_logs_created').on(table.createdAt),
    index('idx_server_error_logs_level').on(table.level),
  ],
);

export const scheduledBackups = pgTable(
  'scheduled_backups',
  {
    id: serial('id').primaryKey(),
    backupCode: text('backup_code').notNull().unique(),
    triggerType: text('trigger_type').notNull().default('MANUAL'), // MANUAL | SCHEDULED
    status: text('status').notNull().default('COMPLETED'), // COMPLETED | FAILED
    sizeBytes: integer('size_bytes').notNull().default(0),
    recordCountsJson: jsonb('record_counts_json').$type<Record<string, number>>().notNull().default({}),
    snapshotJson: jsonb('snapshot_json').$type<Record<string, unknown>>().notNull().default({}),
    createdByEmail: text('created_by_email').notNull().default('system'),
    errorMessage: text('error_message').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_scheduled_backups_created').on(table.createdAt)],
);

export const webhookDeliveries = pgTable(
  'webhook_deliveries',
  {
    id: serial('id').primaryKey(),
    deliveryCode: text('delivery_code').notNull().unique(),
    eventType: text('event_type').notNull().default('system.test'),
    targetUrl: text('target_url').notNull(),
    payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('PENDING'), // PENDING | DELIVERED | FAILED
    httpStatus: integer('http_status'),
    attemptCount: integer('attempt_count').notNull().default(0),
    lastError: text('last_error').notNull().default(''),
    responsePreview: text('response_preview').notNull().default(''),
    deliveredAt: timestamp('delivered_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_webhook_deliveries_status').on(table.status),
    index('idx_webhook_deliveries_created').on(table.createdAt),
  ],
);
