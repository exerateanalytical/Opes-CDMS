import {relations, sql} from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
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
    parentCommentId: integer('parent_comment_id'),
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
    allowDownload: boolean('allow_download').notNull().default(true),
    passcodeHash: text('passcode_hash').notNull().default(''),
    maxViews: integer('max_views'),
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
  requireDesktopApproval: boolean('require_desktop_approval').notNull().default(false),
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
    selectedDocumentIdsJson: jsonb('selected_document_ids_json').$type<number[]>().notNull().default([]),
    redactionChecklistJson: jsonb('redaction_checklist_json')
      .$type<Array<{key: string; label: string; checked: boolean}>>()
      .notNull()
      .default([]),
    feeAmountCents: integer('fee_amount_cents').notNull().default(0),
    feeCurrency: text('fee_currency').notNull().default('XAF'),
    feeStatus: text('fee_status').notNull().default('WAIVED'), // WAIVED | PENDING | PAID
    passcodeHash: text('passcode_hash').notNull().default(''),
    deliveryExpiresAt: timestamp('delivery_expires_at'),
    receiptConfirmedAt: timestamp('receipt_confirmed_at'),
    receiptConfirmedBy: text('receipt_confirmed_by').notNull().default(''),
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

// ═══════════════════════════════════════════════════════════════════════════════
// INDUSTRY-LEADER PACK: TERMINOLOGY, CRITICAL CDS ALERTS, DICOM/PACS, KMS,
// SSO PKCE RUNTIME, PATIENT PORTAL OTP, RCM BILLING/CLAIMS & DURABLE JOB QUEUE
// ═══════════════════════════════════════════════════════════════════════════════

export const terminologyCodes = pgTable(
  'terminology_codes',
  {
    id: serial('id').primaryKey(),
    system: text('system').notNull(), // ICD10 | LOINC | SNOMED | RXNORM
    code: text('code').notNull(),
    display: text('display').notNull(),
    category: text('category').notNull().default('General'),
    isNotifiableIdsr: boolean('is_notifiable_idsr').notNull().default(false),
    defaultSeverity: text('default_severity').notNull().default('NORMAL'), // NORMAL | CAUTION | HIGH | CRITICAL
    unit: text('unit').notNull().default(''),
    refRange: text('ref_range').notNull().default(''),
    synonyms: text('synonyms').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_terminology_sys_code').on(table.system, table.code),
    index('idx_terminology_system').on(table.system),
    index('idx_terminology_idsr').on(table.isNotifiableIdsr),
  ],
);

export const criticalValueAlerts = pgTable(
  'critical_value_alerts',
  {
    id: serial('id').primaryKey(),
    alertUid: text('alert_uid').notNull().unique(),
    tenantId: integer('tenant_id'),
    documentId: integer('document_id'),
    documentUid: text('document_uid').notNull().default(''),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull().default(''),
    parameterName: text('parameter_name').notNull(),
    observedValue: text('observed_value').notNull(),
    unit: text('unit').notNull().default(''),
    thresholdRule: text('threshold_rule').notNull().default(''),
    severity: text('severity').notNull().default('CRITICAL'), // CRITICAL | HIGH
    status: text('status').notNull().default('OPEN'), // OPEN | ACKNOWLEDGED | ESCALATED
    detectedByEmail: text('detected_by_email').notNull().default(''),
    escalatedToEmail: text('escalated_to_email').notNull().default(''),
    acknowledgedByName: text('acknowledged_by_name').notNull().default(''),
    acknowledgedByEmail: text('acknowledged_by_email').notNull().default(''),
    readBackNote: text('read_back_note').notNull().default(''),
    actionTaken: text('action_taken').notNull().default(''),
    slaDueAt: timestamp('sla_due_at').notNull(),
    acknowledgedAt: timestamp('acknowledged_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_crit_alerts_status').on(table.status),
    index('idx_crit_alerts_tenant').on(table.tenantId),
    index('idx_crit_alerts_mrn').on(table.patientMrn),
  ],
);

export const dicomStudyLinks = pgTable(
  'dicom_study_links',
  {
    id: serial('id').primaryKey(),
    studyCode: text('study_code').notNull().unique(),
    tenantId: integer('tenant_id'),
    documentId: integer('document_id'),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull().default(''),
    modality: text('modality').notNull().default('CR'), // CR | CT | MR | US | DX | MG | XA
    studyInstanceUid: text('study_instance_uid').notNull(),
    accessionNumber: text('accession_number').notNull().default(''),
    seriesCount: integer('series_count').notNull().default(1),
    instanceCount: integer('instance_count').notNull().default(1),
    dicomwebUrl: text('dicomweb_url').notNull().default(''),
    viewerLaunchUrl: text('viewer_launch_url').notNull().default(''),
    studyDescription: text('study_description').notNull().default(''),
    radiologistFindings: text('radiologist_findings').notNull().default(''),
    studyDate: text('study_date').notNull().default(''),
    linkedByEmail: text('linked_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_dicom_doc_id').on(table.documentId),
    index('idx_dicom_mrn').on(table.patientMrn),
    index('idx_dicom_tenant').on(table.tenantId),
  ],
);

export const tenantEncryptionKeys = pgTable(
  'tenant_encryption_keys',
  {
    id: serial('id').primaryKey(),
    keyId: text('key_id').notNull().unique(),
    tenantId: integer('tenant_id').notNull().default(0),
    keyVersion: integer('key_version').notNull().default(1),
    wrappedDek: text('wrapped_dek').notNull(),
    algorithm: text('algorithm').notNull().default('AES-256-GCM'),
    status: text('status').notNull().default('ACTIVE'), // ACTIVE | ROTATED
    rotatedByEmail: text('rotated_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    rotatedAt: timestamp('rotated_at'),
  },
  (table) => [
    index('idx_tenant_dek_tenant_status').on(table.tenantId, table.status),
  ],
);

export const ssoAuthStates = pgTable(
  'sso_auth_states',
  {
    id: serial('id').primaryKey(),
    state: text('state').notNull().unique(),
    providerCode: text('provider_code').notNull(),
    codeVerifier: text('code_verifier').notNull(),
    nonce: text('nonce').notNull(),
    redirectTo: text('redirect_to').notNull().default('/'),
    expiresAt: timestamp('expires_at').notNull(),
    consumedAt: timestamp('consumed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_sso_states_expires').on(table.expiresAt)],
);

export const patientOtpChallenges = pgTable(
  'patient_otp_challenges',
  {
    id: serial('id').primaryKey(),
    challengeUid: text('challenge_uid').notNull().unique(),
    patientMrn: text('patient_mrn').notNull(),
    opesHealthId: text('opes_health_id').notNull().default(''),
    contactHint: text('contact_hint').notNull().default(''),
    otpHash: text('otp_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: timestamp('expires_at').notNull(),
    verifiedAt: timestamp('verified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_patient_otp_mrn').on(table.patientMrn)],
);

export const rcmInvoices = pgTable(
  'rcm_invoices',
  {
    id: serial('id').primaryKey(),
    invoiceNumber: text('invoice_number').notNull().unique(),
    tenantId: integer('tenant_id'),
    documentId: integer('document_id'),
    patientMrn: text('patient_mrn').notNull(),
    patientName: text('patient_name').notNull(),
    encounterNumber: text('encounter_number').notNull().default(''),
    departmentCode: text('department_code').notNull().default('GEN'),
    payerType: text('payer_type').notNull().default('CASH'), // CASH | CNPS | NHIS | MUTUELLE | PRIVATE_INSURANCE | MTN_MOMO
    payerName: text('payer_name').notNull().default('Self-Pay'),
    currency: text('currency').notNull().default('XAF'),
    subtotalAmount: integer('subtotal_amount').notNull().default(0),
    insuranceCoveredAmount: integer('insurance_covered_amount').notNull().default(0),
    patientDueAmount: integer('patient_due_amount').notNull().default(0),
    paidAmount: integer('paid_amount').notNull().default(0),
    status: text('status').notNull().default('ISSUED'), // DRAFT | ISSUED | PARTIALLY_PAID | PAID | CLAIMED | VOID
    lineItemsJson: jsonb('line_items_json')
      .$type<Array<{code: string; description: string; qty: number; unitPrice: number; total: number}>>()
      .notNull()
      .default([]),
    issuedByEmail: text('issued_by_email').notNull().default(''),
    paidAt: timestamp('paid_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_rcm_inv_mrn').on(table.patientMrn),
    index('idx_rcm_inv_status').on(table.status),
    index('idx_rcm_inv_tenant').on(table.tenantId),
  ],
);

export const rcmClaims = pgTable(
  'rcm_claims',
  {
    id: serial('id').primaryKey(),
    claimNumber: text('claim_number').notNull().unique(),
    tenantId: integer('tenant_id'),
    invoiceId: integer('invoice_id').references(() => rcmInvoices.id, {onDelete: 'cascade'}),
    invoiceNumber: text('invoice_number').notNull().default(''),
    patientMrn: text('patient_mrn').notNull(),
    patientName: text('patient_name').notNull(),
    payerName: text('payer_name').notNull(),
    memberNumber: text('member_number').notNull().default(''),
    icd10CodesJson: jsonb('icd10_codes_json').$type<string[]>().notNull().default([]),
    claimedAmount: integer('claimed_amount').notNull().default(0),
    approvedAmount: integer('approved_amount').notNull().default(0),
    currency: text('currency').notNull().default('XAF'),
    status: text('status').notNull().default('SUBMITTED'), // SUBMITTED | IN_REVIEW | APPROVED | PARTIAL | REJECTED | SETTLED
    denialReason: text('denial_reason').notNull().default(''),
    submittedByEmail: text('submitted_by_email').notNull().default(''),
    adjudicatedAt: timestamp('adjudicated_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_rcm_claim_status').on(table.status),
    index('idx_rcm_claim_tenant').on(table.tenantId),
  ],
);

export const backgroundJobs = pgTable(
  'background_jobs',
  {
    id: serial('id').primaryKey(),
    jobUid: text('job_uid').notNull().unique(),
    jobType: text('job_type').notNull(),
    dedupKey: text('dedup_key').notNull().default(''),
    payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('PENDING'), // PENDING | RUNNING | COMPLETED | FAILED
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    runAt: timestamp('run_at').defaultNow().notNull(),
    lockedBy: text('locked_by').notNull().default(''),
    lockedAt: timestamp('locked_at'),
    completedAt: timestamp('completed_at'),
    lastError: text('last_error').notNull().default(''),
    resultJson: jsonb('result_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_bg_jobs_status_run').on(table.status, table.runAt),
    index('idx_bg_jobs_type').on(table.jobType),
  ],
);

// ─── External EMR / IHIS Developer Forms API & Monetization Metering ─────────

export const developerApiKeys = pgTable(
  'developer_api_keys',
  {
    id: serial('id').primaryKey(),
    keyPrefix: text('key_prefix').notNull().unique(), // e.g. opes_live_8f4a21c9
    keyHash: text('key_hash').notNull().unique(), // SHA-256 hex of full secret
    organizationName: text('organization_name').notNull(),
    productName: text('product_name').notNull().default(''),
    contactEmail: text('contact_email').notNull(),
    planCode: text('plan_code').notNull().default('SANDBOX'), // SANDBOX | STARTER | GROWTH | ENTERPRISE_OEM
    environment: text('environment').notNull().default('LIVE'), // TEST | LIVE
    scopesJson: jsonb('scopes_json')
      .$type<string[]>()
      .notNull()
      .default(['templates:read', 'blueprints:read', 'embed:create', 'submissions:write']),
    allowedOriginsJson: jsonb('allowed_origins_json').$type<string[]>().notNull().default([]),
    monthlyCallLimit: integer('monthly_call_limit').notNull().default(5000),
    monthlyRenderLimit: integer('monthly_render_limit').notNull().default(100),
    callsThisMonth: integer('calls_this_month').notNull().default(0),
    rendersThisMonth: integer('renders_this_month').notNull().default(0),
    overagePricePer1kCents: integer('overage_price_per_1k_cents').notNull().default(50),
    whiteLabelEnabled: boolean('white_label_enabled').notNull().default(false),
    webhookUrl: text('webhook_url').notNull().default(''),
    webhookSecretHash: text('webhook_secret_hash').notNull().default(''),
    status: text('status').notNull().default('ACTIVE'), // ACTIVE | SUSPENDED | REVOKED
    tenantId: integer('tenant_id'),
    createdByEmail: text('created_by_email').notNull().default(''),
    lastUsedAt: timestamp('last_used_at'),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_dev_api_keys_status').on(table.status),
    index('idx_dev_api_keys_plan').on(table.planCode),
    index('idx_dev_api_keys_email').on(table.contactEmail),
  ],
);

export const developerApiUsageLogs = pgTable(
  'developer_api_usage_logs',
  {
    id: serial('id').primaryKey(),
    apiKeyId: integer('api_key_id').references(() => developerApiKeys.id, {onDelete: 'cascade'}),
    keyPrefix: text('key_prefix').notNull().default(''),
    organizationName: text('organization_name').notNull().default(''),
    endpoint: text('endpoint').notNull(),
    method: text('method').notNull().default('GET'),
    templateCode: text('template_code').notNull().default(''),
    actionType: text('action_type').notNull().default('CATALOG_READ'), // CATALOG_READ | BLUEPRINT_FETCH | HTML_RENDER | EMBED_CREATE | SUBMISSION_CREATE | FHIR_EXPORT
    statusCode: integer('status_code').notNull().default(200),
    latencyMs: integer('latency_ms').notNull().default(0),
    billableUnits: integer('billable_units').notNull().default(1),
    estimatedCostMicroUsd: integer('estimated_cost_micro_usd').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_dev_usage_key_created').on(table.apiKeyId, table.createdAt),
    index('idx_dev_usage_action').on(table.actionType),
  ],
);

export const developerEmbedSessions = pgTable(
  'developer_embed_sessions',
  {
    id: serial('id').primaryKey(),
    sessionToken: text('session_token').notNull().unique(),
    apiKeyId: integer('api_key_id').references(() => developerApiKeys.id, {onDelete: 'cascade'}),
    organizationName: text('organization_name').notNull().default(''),
    templateCode: text('template_code').notNull(),
    externalPatientRef: text('external_patient_ref').notNull().default(''),
    externalPatientName: text('external_patient_name').notNull().default(''),
    externalEncounterRef: text('external_encounter_ref').notNull().default(''),
    primaryLang: text('primary_lang').notNull().default('en'),
    secondaryLang: text('secondary_lang').notNull().default(''),
    themeJson: jsonb('theme_json')
      .$type<{
        hospitalName?: string;
        primaryColor?: string;
        accentColor?: string;
        logoUrl?: string;
        hidePoweredBy?: boolean;
        borderRadiusPx?: number;
        fontFamily?: string;
      }>()
      .notNull()
      .default({}),
    prefillDataJson: jsonb('prefill_data_json').$type<Record<string, unknown>>().notNull().default({}),
    callbackOrigin: text('callback_origin').notNull().default(''),
    webhookUrl: text('webhook_url').notNull().default(''),
    status: text('status').notNull().default('OPEN'), // OPEN | SUBMITTED | EXPIRED
    submittedDocumentId: integer('submitted_document_id'),
    submittedDocumentUid: text('submitted_document_uid').notNull().default(''),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_dev_embed_token').on(table.sessionToken),
    index('idx_dev_embed_expires').on(table.expiresAt),
  ],
);

// ─── OPES Research & Trials Suite: Research CDMS (EDC) & eTMF (DIA v3.3.1) ──

export const clinicalStudies = pgTable(
  'clinical_studies',
  {
    id: serial('id').primaryKey(),
    protocolId: text('protocol_id').notNull().unique(), // e.g. OPES-MAL-2026-01
    title: text('title').notNull(),
    shortTitle: text('short_title').notNull().default(''),
    phase: text('phase').notNull().default('PHASE_III'), // PHASE_I | PHASE_II | PHASE_III | PHASE_IV | OBSERVATIONAL | OUTBREAK_COHORT
    therapeuticArea: text('therapeutic_area').notNull().default('Infectious Disease'),
    sponsorName: text('sponsor_name').notNull().default(''),
    regulatoryFramework: text('regulatory_framework').notNull().default('ICH-GCP E6(R3) / 21 CFR Part 11'),
    registryId: text('registry_id').notNull().default(''), // PACTR / NCT / WHO ICTRP
    status: text('status').notNull().default('RECRUITING'), // SETUP | RECRUITING | ACTIVE | DATABASE_LOCKED | CLOSED
    targetEnrollment: integer('target_enrollment').notNull().default(200),
    armsJson: jsonb('arms_json').$type<string[]>().notNull().default(['Arm A · Standard of Care', 'Arm B · Investigational']),
    visitScheduleJson: jsonb('visit_schedule_json')
      .$type<
        Array<{
          visitCode: string;
          visitLabel: string;
          targetDay: number;
          windowDays: number;
          crfTemplateCodes: string[];
        }>
      >()
      .notNull()
      .default([]),
    databaseLockedAt: timestamp('database_locked_at'),
    databaseLockedBy: text('database_locked_by').notNull().default(''),
    databaseLockHash: text('database_lock_hash').notNull().default(''),
    tenantId: integer('tenant_id'),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_clinical_studies_status').on(table.status),
    index('idx_clinical_studies_tenant').on(table.tenantId),
  ],
);

export const clinicalStudySites = pgTable(
  'clinical_study_sites',
  {
    id: serial('id').primaryKey(),
    studyId: integer('study_id')
      .notNull()
      .references(() => clinicalStudies.id, {onDelete: 'cascade'}),
    siteNumber: text('site_number').notNull(), // e.g. SITE-001
    siteName: text('site_name').notNull(),
    country: text('country').notNull().default('Cameroon'),
    principalInvestigator: text('principal_investigator').notNull().default(''),
    irbApprovalNumber: text('irb_approval_number').notNull().default(''),
    irbExpiryDate: text('irb_expiry_date').notNull().default(''),
    status: text('status').notNull().default('ENROLLING'), // FEASIBILITY | INITIATED | ENROLLING | CLOSED
    enrollmentTarget: integer('enrollment_target').notNull().default(50),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_study_site_unique').on(table.studyId, table.siteNumber),
    index('idx_study_sites_study').on(table.studyId),
  ],
);

export const studySubjects = pgTable(
  'study_subjects',
  {
    id: serial('id').primaryKey(),
    studyId: integer('study_id')
      .notNull()
      .references(() => clinicalStudies.id, {onDelete: 'cascade'}),
    siteId: integer('site_id')
      .notNull()
      .references(() => clinicalStudySites.id, {onDelete: 'cascade'}),
    subjectCode: text('subject_code').notNull(), // e.g. SUBJ-001-001
    linkedPatientMrn: text('linked_patient_mrn').notNull().default(''), // eSource EHR-to-EDC bridge
    initials: text('initials').notNull().default(''),
    armName: text('arm_name').notNull().default(''),
    randomizationCode: text('randomization_code').notNull().default(''),
    screeningDate: text('screening_date').notNull().default(''),
    consentVersion: text('consent_version').notNull().default('v1.0'),
    consentSignedAt: timestamp('consent_signed_at'),
    status: text('status').notNull().default('ENROLLED'), // SCREENED | ENROLLED | COMPLETED | WITHDRAWN | SCREEN_FAILURE
    lockedAt: timestamp('locked_at'),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_study_subject_unique').on(table.studyId, table.subjectCode),
    index('idx_study_subjects_study').on(table.studyId),
    index('idx_study_subjects_site').on(table.siteId),
  ],
);

export const edcCrfRecords = pgTable(
  'edc_crf_records',
  {
    id: serial('id').primaryKey(),
    studyId: integer('study_id')
      .notNull()
      .references(() => clinicalStudies.id, {onDelete: 'cascade'}),
    siteId: integer('site_id')
      .notNull()
      .references(() => clinicalStudySites.id, {onDelete: 'cascade'}),
    subjectId: integer('subject_id')
      .notNull()
      .references(() => studySubjects.id, {onDelete: 'cascade'}),
    visitCode: text('visit_code').notNull(),
    visitLabel: text('visit_label').notNull().default(''),
    templateCode: text('template_code').notNull(), // e.g. EDC-CRF-007
    documentInstanceId: integer('document_instance_id'), // Optional link to full signed OPES document
    formDataJson: jsonb('form_data_json').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('IN_PROGRESS'), // NOT_STARTED | IN_PROGRESS | COMPLETED | SDV_VERIFIED | PI_SIGNED | LOCKED
    sdvVerifiedBy: text('sdv_verified_by').notNull().default(''),
    sdvVerifiedAt: timestamp('sdv_verified_at'),
    piSignedBy: text('pi_signed_by').notNull().default(''),
    piSignatureMeaning: text('pi_signature_meaning').notNull().default(''),
    piSignedAt: timestamp('pi_signed_at'),
    contentHash: text('content_hash').notNull().default(''),
    lockedAt: timestamp('locked_at'),
    updatedByEmail: text('updated_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_edc_crf_unique').on(table.subjectId, table.visitCode, table.templateCode),
    index('idx_edc_crf_study').on(table.studyId),
    index('idx_edc_crf_status').on(table.status),
  ],
);

export const edcDataQueries = pgTable(
  'edc_data_queries',
  {
    id: serial('id').primaryKey(),
    studyId: integer('study_id')
      .notNull()
      .references(() => clinicalStudies.id, {onDelete: 'cascade'}),
    crfRecordId: integer('crf_record_id').references(() => edcCrfRecords.id, {onDelete: 'cascade'}),
    subjectCode: text('subject_code').notNull().default(''),
    visitCode: text('visit_code').notNull().default(''),
    templateCode: text('template_code').notNull().default(''),
    fieldKey: text('field_key').notNull().default(''),
    queryType: text('query_type').notNull().default('MANUAL'), // MANUAL | AUTO_RANGE | MISSING_REQUIRED | PROTOCOL_DEVIATION
    severity: text('severity').notNull().default('WARNING'), // INFO | WARNING | CRITICAL
    status: text('status').notNull().default('OPEN'), // OPEN | ANSWERED | CLOSED
    questionText: text('question_text').notNull(),
    responseText: text('response_text').notNull().default(''),
    openedBy: text('opened_by').notNull().default(''),
    answeredBy: text('answered_by').notNull().default(''),
    closedBy: text('closed_by').notNull().default(''),
    openedAt: timestamp('opened_at').defaultNow().notNull(),
    answeredAt: timestamp('answered_at'),
    closedAt: timestamp('closed_at'),
  },
  (table) => [
    index('idx_edc_queries_study_status').on(table.studyId, table.status),
    index('idx_edc_queries_crf').on(table.crfRecordId),
  ],
);

export const etmfArtifacts = pgTable(
  'etmf_artifacts',
  {
    id: serial('id').primaryKey(),
    studyId: integer('study_id')
      .notNull()
      .references(() => clinicalStudies.id, {onDelete: 'cascade'}),
    siteId: integer('site_id').references(() => clinicalStudySites.id, {onDelete: 'set null'}),
    zoneCode: text('zone_code').notNull(), // '01' .. '11'
    sectionCode: text('section_code').notNull().default(''),
    artifactCode: text('artifact_code').notNull(), // e.g. '04.01.02'
    artifactName: text('artifact_name').notNull(),
    level: text('level').notNull().default('TRIAL'), // TRIAL | COUNTRY | SITE
    templateCode: text('template_code').notNull().default(''),
    documentInstanceId: integer('document_instance_id'),
    versionLabel: text('version_label').notNull().default('v1.0'),
    status: text('status').notNull().default('EXPECTED'), // EXPECTED | DRAFT | IN_QC | APPROVED | SUPERSEDED | EXPIRED
    effectiveDate: text('effective_date').notNull().default(''),
    expiryDate: text('expiry_date').notNull().default(''),
    fileReference: text('file_reference').notNull().default(''),
    notes: text('notes').notNull().default(''),
    contentHash: text('content_hash').notNull().default(''),
    qcReviewerName: text('qc_reviewer_name').notNull().default(''),
    qcReviewedAt: timestamp('qc_reviewed_at'),
    signatureMeaning: text('signature_meaning').notNull().default(''),
    signedByName: text('signed_by_name').notNull().default(''),
    signedAt: timestamp('signed_at'),
    inspectionCritical: boolean('inspection_critical').notNull().default(true),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_etmf_study_zone').on(table.studyId, table.zoneCode),
    index('idx_etmf_status').on(table.status),
  ],
);

// ═══════════════════════════════════════════════════════════════════════════════
// CLINICAL WARD OPERATIONS, PHARMACY INVENTORY, NOTIFICATIONS & MESSAGE LOGS
// ═══════════════════════════════════════════════════════════════════════════════

export const wardBedStatuses = pgTable(
  'ward_bed_statuses',
  {
    id: serial('id').primaryKey(),
    wardUnit: text('ward_unit').notNull(),
    bedLabel: text('bed_label').notNull(),
    status: text('status').notNull().default('AVAILABLE'),
    isolationType: text('isolation_type').notNull().default(''),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull().default(''),
    notes: text('notes').notNull().default(''),
    updatedBy: text('updated_by').notNull().default(''),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_ward_bed_unit_label').on(table.wardUnit, table.bedLabel)],
);

export const sbarShiftHandovers = pgTable('sbar_shift_handovers', {
  id: serial('id').primaryKey(),
  wardUnit: text('ward_unit').notNull(),
  bedLabel: text('bed_label').notNull().default(''),
  patientMrn: text('patient_mrn').notNull().default(''),
  patientName: text('patient_name').notNull(),
  shiftLabel: text('shift_label').notNull().default('Day → Night'),
  acuity: text('acuity').notNull().default('STABLE'),
  situation: text('situation').notNull(),
  background: text('background').notNull().default(''),
  assessment: text('assessment').notNull().default(''),
  recommendation: text('recommendation').notNull().default(''),
  outgoingClinician: text('outgoing_clinician').notNull(),
  outgoingEmail: text('outgoing_email').notNull().default(''),
  acknowledgedBy: text('acknowledged_by').notNull().default(''),
  acknowledgedAt: timestamp('acknowledged_at', {withTimezone: true}),
  createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
});

export const emarMedicationOrders = pgTable('emar_medication_orders', {
  id: serial('id').primaryKey(),
  patientMrn: text('patient_mrn').notNull(),
  patientName: text('patient_name').notNull(),
  wardUnit: text('ward_unit').notNull().default('General Medical Ward'),
  bedLabel: text('bed_label').notNull().default(''),
  medication: text('medication').notNull(),
  dose: text('dose').notNull().default(''),
  route: text('route').notNull().default('PO'),
  frequency: text('frequency').notNull().default('BID'),
  scheduledTime: text('scheduled_time').notNull().default(''),
  pharmacyStatus: text('pharmacy_status').notNull().default('VERIFIED'),
  status: text('status').notNull().default('DUE'),
  barcodeVerified: boolean('barcode_verified').notNull().default(false),
  administeredBy: text('administered_by').notNull().default(''),
  administeredAt: timestamp('administered_at', {withTimezone: true}),
  notes: text('notes').notNull().default(''),
  orderedBy: text('ordered_by').notNull().default(''),
  createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
});

export const outpatientTriageQueue = pgTable('outpatient_triage_queue', {
  id: serial('id').primaryKey(),
  patientMrn: text('patient_mrn').notNull().default(''),
  patientName: text('patient_name').notNull(),
  departmentCode: text('department_code').notNull().default('OPD'),
  providerName: text('provider_name').notNull().default(''),
  appointmentTime: text('appointment_time').notNull().default(''),
  visitType: text('visit_type').notNull().default('OUTPATIENT'),
  esiLevel: integer('esi_level').notNull().default(3),
  chiefComplaint: text('chief_complaint').notNull().default(''),
  vitalsSummary: text('vitals_summary').notNull().default(''),
  status: text('status').notNull().default('CHECKED_IN'),
  roomLabel: text('room_label').notNull().default(''),
  createdBy: text('created_by').notNull().default(''),
  updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
});

export const cpoeDiagnosticOrders = pgTable('cpoe_diagnostic_orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  patientMrn: text('patient_mrn').notNull(),
  patientName: text('patient_name').notNull(),
  wardUnit: text('ward_unit').notNull().default('General Medical Ward'),
  category: text('category').notNull().default('LAB'),
  testName: text('test_name').notNull(),
  priority: text('priority').notNull().default('ROUTINE'),
  status: text('status').notNull().default('ORDERED'),
  specimenId: text('specimen_id').notNull().default(''),
  resultSummary: text('result_summary').notNull().default(''),
  isCritical: boolean('is_critical').notNull().default(false),
  criticalCallbackLog: text('critical_callback_log').notNull().default(''),
  orderedBy: text('ordered_by').notNull().default(''),
  updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
});

export const userNotificationReads = pgTable(
  'user_notification_reads',
  {
    userEmail: text('user_email').notNull(),
    notificationId: text('notification_id').notNull(),
    readAt: timestamp('read_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [primaryKey({columns: [table.userEmail, table.notificationId]})],
);

export const mobilePushTokens = pgTable('mobile_push_tokens', {
  id: serial('id').primaryKey(),
  userEmail: text('user_email').notNull(),
  userRole: text('user_role').notNull().default('CLINICIAN'),
  expoPushToken: text('expo_push_token').notNull().unique(),
  platform: text('platform').notNull().default('unknown'),
  updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
});

export const pharmacyInventoryItems = pgTable('pharmacy_inventory_items', {
  id: serial('id').primaryKey(),
  sku: text('sku').notNull().unique(),
  medicationName: text('medication_name').notNull(),
  genericName: text('generic_name').notNull().default(''),
  category: text('category').notNull().default('Essential Medicine'),
  strength: text('strength').notNull().default(''),
  unit: text('unit').notNull().default('tablets'),
  stockQty: integer('stock_qty').notNull().default(0),
  reorderLevel: integer('reorder_level').notNull().default(25),
  lotNumber: text('lot_number').notNull().default(''),
  expiryDate: text('expiry_date').notNull().default(''),
  location: text('location').notNull().default('Main Hospital Pharmacy'),
  updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
});

export const clinicalMessageLogs = pgTable('clinical_message_logs', {
  id: serial('id').primaryKey(),
  recipientPhone: text('recipient_phone').notNull(),
  patientName: text('patient_name').notNull().default(''),
  patientMrn: text('patient_mrn').notNull().default(''),
  channel: text('channel').notNull().default('SMS'),
  templateKind: text('template_kind').notNull().default('CUSTOM'),
  messageBody: text('message_body').notNull(),
  provider: text('provider').notNull().default('none'),
  providerMessageId: text('provider_message_id').notNull().default(''),
  status: text('status').notNull().default('NOT_CONFIGURED'),
  errorMessage: text('error_message').notNull().default(''),
  sentBy: text('sent_by').notNull().default(''),
  sentByEmail: text('sent_by_email').notNull().default(''),
  createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
});

// ═══════════════════════════════════════════════════════════════════════════════
// CDMS INDUSTRY-LEADER PLATFORM: REFERRAL EXCHANGE, EMR BRIDGE, SMART ROUTING,
// SHIFT DELEGATION, ACCREDITATION BINDERS & REGULATORY TEMPLATE PACKS
// ═══════════════════════════════════════════════════════════════════════════════

export const referralPackets = pgTable(
  'referral_packets',
  {
    id: serial('id').primaryKey(),
    packetCode: text('packet_code').notNull().unique(),
    accessToken: text('access_token').notNull().unique(),
    tenantId: integer('tenant_id'),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    fromDepartmentCode: text('from_department_code').notNull().default('GEN'),
    fromFacilityName: text('from_facility_name').notNull().default(''),
    toFacilityName: text('to_facility_name').notNull(),
    toClinicianName: text('to_clinician_name').notNull().default(''),
    toClinicianEmail: text('to_clinician_email').notNull().default(''),
    urgency: text('urgency').notNull().default('ROUTINE'), // ROUTINE | URGENT | STAT
    clinicalSummary: text('clinical_summary').notNull().default(''),
    documentIdsJson: jsonb('document_ids_json').$type<number[]>().notNull().default([]),
    documentSnapshotsJson: jsonb('document_snapshots_json')
      .$type<Array<{id: number; uid: string; title: string; templateCode: string; status: string; contentHash: string}>>()
      .notNull()
      .default([]),
    sealHash: text('seal_hash').notNull().default(''),
    passcodeHash: text('passcode_hash').notNull().default(''),
    status: text('status').notNull().default('SENT'), // SENT | VIEWED | ACKNOWLEDGED | REVOKED | EXPIRED
    viewCount: integer('view_count').notNull().default(0),
    expiresAt: timestamp('expires_at', {withTimezone: true}).notNull(),
    lastViewedAt: timestamp('last_viewed_at', {withTimezone: true}),
    acknowledgedAt: timestamp('acknowledged_at', {withTimezone: true}),
    acknowledgedByName: text('acknowledged_by_name').notNull().default(''),
    acknowledgedByEmail: text('acknowledged_by_email').notNull().default(''),
    acknowledgedFacility: text('acknowledged_facility').notNull().default(''),
    acknowledgementNote: text('acknowledgement_note').notNull().default(''),
    createdByName: text('created_by_name').notNull().default(''),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [
    index('idx_referral_packets_status').on(table.status),
    index('idx_referral_packets_tenant').on(table.tenantId),
    index('idx_referral_packets_mrn').on(table.patientMrn),
  ],
);

export const bridgeIngestTokens = pgTable(
  'bridge_ingest_tokens',
  {
    id: serial('id').primaryKey(),
    tokenPrefix: text('token_prefix').notNull().unique(),
    tokenHash: text('token_hash').notNull().unique(),
    tenantId: integer('tenant_id'),
    label: text('label').notNull(),
    sourceEmrName: text('source_emr_name').notNull().default('External EMR'),
    defaultDepartmentCode: text('default_department_code').notNull().default('HIM'),
    callbackUrl: text('callback_url').notNull().default(''),
    ingestCount: integer('ingest_count').notNull().default(0),
    status: text('status').notNull().default('ACTIVE'), // ACTIVE | REVOKED
    lastUsedAt: timestamp('last_used_at', {withTimezone: true}),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_bridge_tokens_status').on(table.status)],
);

export const bridgeIngestedItems = pgTable(
  'bridge_ingested_items',
  {
    id: serial('id').primaryKey(),
    ingestCode: text('ingest_code').notNull().unique(),
    tokenId: integer('token_id').references(() => bridgeIngestTokens.id, {onDelete: 'set null'}),
    tenantId: integer('tenant_id'),
    sourceEmrName: text('source_emr_name').notNull().default('External EMR'),
    externalRefId: text('external_ref_id').notNull().default(''),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull().default(''),
    departmentCode: text('department_code').notNull().default('HIM'),
    documentTitle: text('document_title').notNull(),
    fileName: text('file_name').notNull().default('document.pdf'),
    mimeType: text('mime_type').notNull().default('application/pdf'),
    sizeBytes: integer('size_bytes').notNull().default(0),
    contentHash: text('content_hash').notNull().default(''),
    qrSealCode: text('qr_seal_code').notNull().default(''),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('RECEIVED'), // RECEIVED | SEALED | LINKED | PUSHED_BACK | REJECTED
    linkedDocumentId: integer('linked_document_id'),
    fileBase64: text('file_base64').notNull().default(''),
    pushBackStatusCode: integer('push_back_status_code'),
    pushBackError: text('push_back_error').notNull().default(''),
    reviewedByEmail: text('reviewed_by_email').notNull().default(''),
    pushedBackAt: timestamp('pushed_back_at', {withTimezone: true}),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [
    index('idx_bridge_items_status').on(table.status),
    index('idx_bridge_items_mrn').on(table.patientMrn),
  ],
);

export const routingEscalationRules = pgTable(
  'routing_escalation_rules',
  {
    id: serial('id').primaryKey(),
    ruleCode: text('rule_code').notNull().unique(),
    tenantId: integer('tenant_id'),
    name: text('name').notNull(),
    departmentCode: text('department_code').notNull().default('ALL'),
    documentType: text('document_type').notNull().default('ALL'),
    riskLevel: text('risk_level').notNull().default('ANY'), // ANY | STANDARD | HIGH | CRITICAL
    requiredExtraRole: text('required_extra_role').notNull().default('ATTENDING'), // ATTENDING | DEPT_HEAD | RECORDS_OFFICER | ADMIN | ANESTHESIA
    slaHours: integer('sla_hours').notNull().default(24),
    escalationEmail: text('escalation_email').notNull().default(''),
    autoDelegateOnLeave: boolean('auto_delegate_on_leave').notNull().default(true),
    priority: integer('priority').notNull().default(100),
    isActive: boolean('is_active').notNull().default(true),
    hitCount: integer('hit_count').notNull().default(0),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_routing_rules_active').on(table.isActive)],
);

export const signerDelegations = pgTable(
  'signer_delegations',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id'),
    delegatorEmail: text('delegator_email').notNull(),
    delegatorName: text('delegator_name').notNull().default(''),
    delegateEmail: text('delegate_email').notNull(),
    delegateName: text('delegate_name').notNull().default(''),
    departmentCode: text('department_code').notNull().default('ALL'),
    reason: text('reason').notNull().default('Shift Handover'),
    startsAt: timestamp('starts_at', {withTimezone: true}).notNull(),
    endsAt: timestamp('ends_at', {withTimezone: true}).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [
    index('idx_signer_delegations_active').on(table.isActive),
    index('idx_signer_delegations_delegator').on(table.delegatorEmail),
  ],
);

export const accreditationBinders = pgTable(
  'accreditation_binders',
  {
    id: serial('id').primaryKey(),
    binderCode: text('binder_code').notNull().unique(),
    tenantId: integer('tenant_id'),
    framework: text('framework').notNull().default('JCI'), // JCI | ISO_15189 | MOH_MINSANTE | WHO_PATIENT_SAFETY | MALPRACTICE_DEFENSE
    title: text('title').notNull(),
    departmentCode: text('department_code').notNull().default('ALL'),
    dateFrom: text('date_from').notNull().default(''),
    dateTo: text('date_to').notNull().default(''),
    documentCount: integer('document_count').notNull().default(0),
    auditEventCount: integer('audit_event_count').notNull().default(0),
    legalHoldCount: integer('legal_hold_count').notNull().default(0),
    manifestHash: text('manifest_hash').notNull(),
    summaryJson: jsonb('summary_json').$type<Record<string, unknown>>().notNull().default({}),
    createdByName: text('created_by_name').notNull().default(''),
    createdByEmail: text('created_by_email').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_accred_binders_framework').on(table.framework)],
);

export const installedTemplatePacks = pgTable(
  'installed_template_packs',
  {
    id: serial('id').primaryKey(),
    packCode: text('pack_code').notNull(),
    tenantId: integer('tenant_id').notNull().default(0),
    installedVersion: text('installed_version').notNull(),
    departmentCodesJson: jsonb('department_codes_json').$type<string[]>().notNull().default([]),
    installedByName: text('installed_by_name').notNull().default(''),
    installedByEmail: text('installed_by_email').notNull().default(''),
    installedAt: timestamp('installed_at', {withTimezone: true}).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_installed_pack_tenant').on(table.packCode, table.tenantId)],
);

// ═══════════════════════════════════════════════════════════════════════════════
// SELF-HOSTED CRYPTOGRAPHIC TSA, NOTIFICATION DISPATCH OUTBOX & PDF REDACTION
// ═══════════════════════════════════════════════════════════════════════════════

export const tsaTimestamps = pgTable(
  'tsa_timestamps',
  {
    id: serial('id').primaryKey(),
    serialNumber: text('serial_number').notNull().unique(),
    keyId: text('key_id').notNull(),
    algorithm: text('algorithm').notNull().default('Ed25519-SHA256'),
    subjectType: text('subject_type').notNull(), // BINDER | ENVELOPE | REFERRAL | BRIDGE_ITEM | REDACTION | DOCUMENT
    subjectRef: text('subject_ref').notNull(),
    digestHex: text('digest_hex').notNull(),
    canonicalPayload: text('canonical_payload').notNull(),
    signatureB64: text('signature_b64').notNull(),
    tokenHash: text('token_hash').notNull(),
    issuedByEmail: text('issued_by_email').notNull().default('system'),
    issuedAt: timestamp('issued_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [
    index('idx_tsa_subject').on(table.subjectType, table.subjectRef),
    index('idx_tsa_digest').on(table.digestHex),
  ],
);

export const notificationOutbox = pgTable(
  'notification_outbox',
  {
    id: serial('id').primaryKey(),
    messageCode: text('message_code').notNull().unique(),
    channel: text('channel').notNull().default('IN_APP'), // IN_APP | EMAIL | SMS | WHATSAPP | WEBHOOK
    category: text('category').notNull().default('GENERAL'), // OTP | REFERRAL | SLA_ESCALATION | ROI_DELIVERY | ENVELOPE | RETENTION
    recipient: text('recipient').notNull(),
    subject: text('subject').notNull().default(''),
    body: text('body').notNull(),
    referenceCode: text('reference_code').notNull().default(''),
    status: text('status').notNull().default('DELIVERED'), // QUEUED | DELIVERED | RELAYED | FAILED
    providerMode: text('provider_mode').notNull().default('OPES_NATIVE'),
    attempts: integer('attempts').notNull().default(1),
    lastError: text('last_error').notNull().default(''),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().notNull().default({}),
    sentAt: timestamp('sent_at', {withTimezone: true}).defaultNow().notNull(),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [
    index('idx_notif_outbox_cat').on(table.category),
    index('idx_notif_outbox_recipient').on(table.recipient),
  ],
);

export const redactionRecords = pgTable(
  'redaction_records',
  {
    id: serial('id').primaryKey(),
    redactionCode: text('redaction_code').notNull().unique(),
    sourceType: text('source_type').notNull().default('ROI_REQUEST'), // ROI_REQUEST | DOCUMENT | UPLOAD
    sourceRef: text('source_ref').notNull().default(''),
    title: text('title').notNull(),
    reason: text('reason').notNull().default('Privacy / PII redaction'),
    originalHash: text('original_hash').notNull(),
    redactedHash: text('redacted_hash').notNull(),
    regionsJson: jsonb('regions_json')
      .$type<Array<{pageIndex: number; x: number; y: number; width: number; height: number; label?: string}>>()
      .notNull()
      .default([]),
    redactedPdfBase64: text('redacted_pdf_base64').notNull().default(''),
    tsaSerialNumber: text('tsa_serial_number').notNull().default(''),
    redactedByName: text('redacted_by_name').notNull().default(''),
    redactedByEmail: text('redacted_by_email').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_redaction_source').on(table.sourceType, table.sourceRef)],
);

export const customTemplatePacks = pgTable(
  'custom_template_packs',
  {
    id: serial('id').primaryKey(),
    packCode: text('pack_code').notNull().unique(),
    title: text('title').notNull(),
    authority: text('authority').notNull(),
    latestVersion: text('latest_version').notNull(),
    previousVersion: text('previous_version').notNull().default('1.0.0'),
    summary: text('summary').notNull(),
    departmentCodesJson: jsonb('department_codes_json').$type<string[]>().notNull().default([]),
    highlightChangesJson: jsonb('highlight_changes_json').$type<string[]>().notNull().default([]),
    keyFormsJson: jsonb('key_forms_json').$type<string[]>().notNull().default([]),
    publisherName: text('publisher_name').notNull().default(''),
    publisherEmail: text('publisher_email').notNull().default(''),
    status: text('status').notNull().default('PUBLISHED'),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_custom_packs_status').on(table.status)],
);

export const desktopLicenses = pgTable(
  'desktop_licenses',
  {
    id: serial('id').primaryKey(),
    licenseId: text('license_id').notNull().unique(),
    keyId: text('key_id').notNull(),
    organizationName: text('organization_name').notNull(),
    licensedToEmail: text('licensed_to_email').notNull().default(''),
    tenantId: integer('tenant_id'),
    maxSeats: integer('max_seats').notNull().default(1),
    deviceFingerprint: text('device_fingerprint').notNull().default(''),
    syncEndpoint: text('sync_endpoint').notNull().default('https://opescdms.com'),
    featuresJson: jsonb('features_json').$type<string[]>().notNull().default([]),
    canonicalPayload: text('canonical_payload').notNull(),
    signatureB64: text('signature_b64').notNull(),
    status: text('status').notNull().default('ACTIVE'),
    issuedByEmail: text('issued_by_email').notNull().default(''),
    revokedReason: text('revoked_reason').notNull().default(''),
    revokedAt: timestamp('revoked_at', {withTimezone: true}),
    issuedAt: timestamp('issued_at', {withTimezone: true}).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', {withTimezone: true}).notNull(),
  },
  (table) => [
    index('idx_desktop_licenses_tenant').on(table.tenantId),
    index('idx_desktop_licenses_status').on(table.status),
  ],
);

export interface DesktopWorkstationPolicy {
  allowedDepartments: string[]; // empty = all departments allowed
  canPrint: boolean;
  canExportPdf: boolean;
  canUseStudio: boolean;
  canUseLan: boolean;
  canSignUpStaff: boolean;
  offlineMaxDays: number;
}

export const DEFAULT_DESKTOP_WORKSTATION_POLICY: DesktopWorkstationPolicy = {
  allowedDepartments: [],
  canPrint: true,
  canExportPdf: true,
  canUseStudio: true,
  canUseLan: true,
  canSignUpStaff: true,
  offlineMaxDays: 7,
};

export const desktopWorkstations = pgTable(
  'desktop_workstations',
  {
    id: serial('id').primaryKey(),
    workstationId: text('workstation_id').notNull().unique(),
    tenantId: integer('tenant_id'),
    hospitalSlug: text('hospital_slug').notNull().default('default'),
    hostname: text('hostname').notNull().default('Unknown Workstation'),
    osPlatform: text('os_platform').notNull().default('win32'),
    osRelease: text('os_release').notNull().default(''),
    appVersion: text('app_version').notNull().default('1.1.0'),
    lastUserEmail: text('last_user_email').notNull().default(''),
    lastUserName: text('last_user_name').notNull().default(''),
    lastUserRole: text('last_user_role').notNull().default(''),
    lastIp: text('last_ip').notNull().default(''),
    lanHubActive: boolean('lan_hub_active').notNull().default(false),
    connectedPeersCount: integer('connected_peers_count').notNull().default(0),
    approvalStatus: text('approval_status').notNull().default('APPROVED'), // PENDING_APPROVAL | APPROVED | SUSPENDED | LOCKED | REVOKED
    statusReason: text('status_reason').notNull().default(''),
    policyJson: jsonb('policy_json')
      .$type<DesktopWorkstationPolicy>()
      .notNull()
      .default(DEFAULT_DESKTOP_WORKSTATION_POLICY),
    pendingCommand: text('pending_command').notNull().default('NONE'), // NONE | FORCE_LOGOUT | WIPE_LOCAL_DATA | FORCE_SYNC_BRANDING | LOCK_NOW
    commandNonce: text('command_nonce').notNull().default(''),
    lastCommandAckNonce: text('last_command_ack_nonce').notNull().default(''),
    brandingVersionApplied: text('branding_version_applied').notNull().default(''),
    lastHeartbeatAt: timestamp('last_heartbeat_at', {withTimezone: true}).defaultNow().notNull(),
    approvedBy: text('approved_by').notNull().default(''),
    approvedAt: timestamp('approved_at', {withTimezone: true}),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [
    index('idx_desktop_workstations_tenant').on(table.tenantId),
    index('idx_desktop_workstations_status').on(table.approvalStatus),
    index('idx_desktop_workstations_heartbeat').on(table.lastHeartbeatAt),
  ],
);

export interface CashierShiftTransaction {
  id: string;
  timestamp: string;
  channel: 'CASH' | 'MTN_MOMO' | 'ORANGE_MONEY' | 'CARD_BANK' | 'INSURANCE' | 'REFUND';
  amount: number;
  reference: string;
  patientName: string;
  patientMrn: string;
  receiptNumber: string;
  note: string;
  recordedBy: string;
}

export const cashierShifts = pgTable(
  'cashier_shifts',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id'),
    shiftCode: text('shift_code').notNull().unique(),
    shiftPeriod: text('shift_period').notNull().default('MORNING'), // MORNING | AFTERNOON | NIGHT | FULL_DAY
    registerName: text('register_name').notNull().default('Main Cash Desk 01'),
    cashierName: text('cashier_name').notNull(),
    cashierEmail: text('cashier_email').notNull(),
    currency: text('currency').notNull().default('XAF'),
    openingFloat: integer('opening_float').notNull().default(0),
    cashTotal: integer('cash_total').notNull().default(0),
    mtnMomoTotal: integer('mtn_momo_total').notNull().default(0),
    mtnMomoCount: integer('mtn_momo_count').notNull().default(0),
    orangeMoneyTotal: integer('orange_money_total').notNull().default(0),
    orangeMoneyCount: integer('orange_money_count').notNull().default(0),
    cardBankTotal: integer('card_bank_total').notNull().default(0),
    insuranceTotal: integer('insurance_total').notNull().default(0),
    refundsTotal: integer('refunds_total').notNull().default(0),
    expectedCash: integer('expected_cash').notNull().default(0),
    countedCash: integer('counted_cash'),
    variance: integer('variance').notNull().default(0),
    transactionsJson: jsonb('transactions_json').$type<CashierShiftTransaction[]>().notNull().default([]),
    notes: text('notes').notNull().default(''),
    status: text('status').notNull().default('OPEN'), // OPEN | CLOSED
    openedAt: timestamp('opened_at', {withTimezone: true}).defaultNow().notNull(),
    closedAt: timestamp('closed_at', {withTimezone: true}),
    closedBy: text('closed_by').notNull().default(''),
  },
  (table) => [
    index('idx_cashier_shifts_tenant').on(table.tenantId),
    index('idx_cashier_shifts_status').on(table.status),
    index('idx_cashier_shifts_opened').on(table.openedAt),
  ],
);

// ═══════════════════════════════════════════════════════════════════════════════
// v1.4.0 INPATIENT NURSING, PATIENT RECALLS & REVENUE INTEGRITY CONTROLS
// ═══════════════════════════════════════════════════════════════════════════════

export const wardBedNursingMeta = pgTable(
  'ward_bed_nursing_meta',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id'),
    wardUnit: text('ward_unit').notNull(),
    bedLabel: text('bed_label').notNull(),
    assignedNurse: text('assigned_nurse').notNull().default(''),
    acuityLevel: text('acuity_level').notNull().default('STABLE'), // STABLE | WATCH | UNSTABLE | CRITICAL
    fallRisk: boolean('fall_risk').notNull().default(false),
    oxygenSupport: text('oxygen_support').notNull().default(''),
    updatedBy: text('updated_by').notNull().default(''),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_bed_nursing_unit_label').on(table.wardUnit, table.bedLabel)],
);

export const nursingFlowsheetEntries = pgTable(
  'nursing_flowsheet_entries',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id'),
    patientMrn: text('patient_mrn').notNull(),
    patientName: text('patient_name').notNull(),
    wardUnit: text('ward_unit').notNull().default('General Medical Ward'),
    bedLabel: text('bed_label').notNull().default(''),
    entryType: text('entry_type').notNull(), // FLUID_IN | FLUID_OUT | CARE_PLAN
    category: text('category').notNull().default('ORAL'),
    label: text('label').notNull(),
    amountMl: integer('amount_ml').notNull().default(0),
    shiftLabel: text('shift_label').notNull().default('Day Shift'),
    completed: boolean('completed').notNull().default(false),
    notes: text('notes').notNull().default(''),
    recordedBy: text('recorded_by').notNull().default(''),
    recordedAt: timestamp('recorded_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [
    index('idx_nursing_fs_mrn').on(table.patientMrn),
    index('idx_nursing_fs_type').on(table.entryType),
    index('idx_nursing_fs_recorded').on(table.recordedAt),
  ],
);

export const patientRecallItems = pgTable(
  'patient_recall_items',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id'),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    phone: text('phone').notNull().default(''),
    program: text('program').notNull().default('ANC'), // ANC | IMMUNIZATION | POSTNATAL | DISCHARGE_FOLLOWUP | CHRONIC
    visitLabel: text('visit_label').notNull(),
    dueDate: text('due_date').notNull(), // YYYY-MM-DD
    status: text('status').notNull().default('DUE'), // DUE | OVERDUE | REMINDED | COMPLETED
    channelPref: text('channel_pref').notNull().default('WHATSAPP'), // SMS | WHATSAPP | PHONE
    lastContactedAt: timestamp('last_contacted_at', {withTimezone: true}),
    notes: text('notes').notNull().default(''),
    createdBy: text('created_by').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [
    index('idx_recall_due_date').on(table.dueDate),
    index('idx_recall_status').on(table.status),
    index('idx_recall_program').on(table.program),
  ],
);

export const revenueApprovalRequests = pgTable(
  'revenue_approval_requests',
  {
    id: serial('id').primaryKey(),
    tenantId: integer('tenant_id'),
    requestCode: text('request_code').notNull().unique(),
    requestType: text('request_type').notNull(), // DISCOUNT | WAIVER | VOID
    invoiceId: integer('invoice_id').references(() => rcmInvoices.id, {onDelete: 'set null'}),
    invoiceNumber: text('invoice_number').notNull().default(''),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull().default(''),
    originalAmount: integer('original_amount').notNull().default(0),
    requestedAmount: integer('requested_amount').notNull().default(0),
    currency: text('currency').notNull().default('XAF'),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('PENDING'), // PENDING | APPROVED | REJECTED
    requestedBy: text('requested_by').notNull(),
    requestedByEmail: text('requested_by_email').notNull().default(''),
    reviewedBy: text('reviewed_by').notNull().default(''),
    reviewedAt: timestamp('reviewed_at', {withTimezone: true}),
    reviewNote: text('review_note').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [
    index('idx_rev_approval_status').on(table.status),
    index('idx_rev_approval_inv').on(table.invoiceId),
  ],
);

// ═══════════════════════════════════════════════════════════════════════════════
// v1.5.0 SPECIALTY UNITS, WORKFORCE, CIVIL REGISTRY & PHARMACY SUPPLY CHAIN
// ═══════════════════════════════════════════════════════════════════════════════

export const surgicalCases = pgTable(
  'surgical_cases',
  {
    id: serial('id').primaryKey(),
    caseNumber: text('case_number').notNull().unique(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    procedureName: text('procedure_name').notNull(),
    theatreRoom: text('theatre_room').notNull().default('OR-1'),
    surgeonName: text('surgeon_name').notNull().default(''),
    anesthetistName: text('anesthetist_name').notNull().default(''),
    scheduledAt: text('scheduled_at').notNull(),
    estimatedMinutes: integer('estimated_minutes').notNull().default(60),
    status: text('status').notNull().default('SCHEDULED'), // SCHEDULED | PRE_OP | IN_THEATRE | RECOVERY | COMPLETED | CANCELLED
    whoSignInDone: boolean('who_sign_in_done').notNull().default(false),
    whoTimeOutDone: boolean('who_time_out_done').notNull().default(false),
    whoSignOutDone: boolean('who_sign_out_done').notNull().default(false),
    checklistNotes: text('checklist_notes').notNull().default(''),
    createdBy: text('created_by').notNull().default(''),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_surg_status').on(table.status)],
);

export const bloodBankUnits = pgTable(
  'blood_bank_units',
  {
    id: serial('id').primaryKey(),
    unitCode: text('unit_code').notNull().unique(),
    bloodGroup: text('blood_group').notNull(), // O+ O- A+ A- B+ B- AB+ AB-
    component: text('component').notNull().default('WHOLE_BLOOD'), // WHOLE_BLOOD | PRBC | FFP | PLATELETS
    volumeMl: integer('volume_ml').notNull().default(450),
    donorRef: text('donor_ref').notNull().default(''),
    collectionDate: text('collection_date').notNull(),
    expiryDate: text('expiry_date').notNull(),
    status: text('status').notNull().default('AVAILABLE'), // AVAILABLE | RESERVED | TRANSFUSED | QUARANTINED | EXPIRED
    reservedForMrn: text('reserved_for_mrn').notNull().default(''),
    reservedForName: text('reserved_for_name').notNull().default(''),
    crossmatchResult: text('crossmatch_result').notNull().default(''), // COMPATIBLE | INCOMPATIBLE | PENDING
    transfusionNotes: text('transfusion_notes').notNull().default(''),
    reactionFlag: boolean('reaction_flag').notNull().default(false),
    updatedBy: text('updated_by').notNull().default(''),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_blood_group').on(table.bloodGroup), index('idx_blood_status').on(table.status)],
);

export const maternityPartographLogs = pgTable(
  'maternity_partograph_logs',
  {
    id: serial('id').primaryKey(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    deliveryRef: text('delivery_ref').notNull().default(''),
    gravidaPara: text('gravida_para').notNull().default(''),
    hoursInLabor: integer('hours_in_labor').notNull().default(0),
    cervicalDilationCm: integer('cervical_dilation_cm').notNull().default(0),
    fetalHeartRateBpm: integer('fetal_heart_rate_bpm').notNull().default(140),
    contractionsPer10m: integer('contractions_per_10m').notNull().default(3),
    membraneStatus: text('membrane_status').notNull().default('INTACT'), // INTACT | CLEAR | MECONIUM
    apgar1: integer('apgar_1'),
    apgar5: integer('apgar_5'),
    apgar10: integer('apgar_10'),
    birthWeightGrams: integer('birth_weight_grams'),
    deliveryMode: text('delivery_mode').notNull().default(''), // SVD | C_SECTION | ASSISTED
    notes: text('notes').notNull().default(''),
    recordedBy: text('recorded_by').notNull().default(''),
    recordedAt: timestamp('recorded_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_partograph_mrn').on(table.patientMrn)],
);

export const pediatricGrowthEpiLogs = pgTable(
  'pediatric_growth_epi_logs',
  {
    id: serial('id').primaryKey(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    ageMonths: integer('age_months').notNull().default(0),
    weightKg: text('weight_kg').notNull().default(''),
    heightCm: text('height_cm').notNull().default(''),
    muacCm: text('muac_cm').notNull().default(''),
    nutritionalStatus: text('nutritional_status').notNull().default('NORMAL'), // NORMAL | MODERATE | SEVERE
    vaccineCode: text('vaccine_code').notNull().default(''), // BCG | OPV | PENTA | PCV | ROTA | MR | YF
    vaccineDose: text('vaccine_dose').notNull().default(''),
    status: text('status').notNull().default('GIVEN'), // GIVEN | DUE | OVERDUE
    notes: text('notes').notNull().default(''),
    recordedBy: text('recorded_by').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_peds_epi_mrn').on(table.patientMrn)],
);

export const biomedicalAssets = pgTable(
  'biomedical_assets',
  {
    id: serial('id').primaryKey(),
    assetTag: text('asset_tag').notNull().unique(),
    equipmentName: text('equipment_name').notNull(),
    department: text('department').notNull().default('General'),
    serialNumber: text('serial_number').notNull().default(''),
    manufacturer: text('manufacturer').notNull().default(''),
    status: text('status').notNull().default('OPERATIONAL'), // OPERATIONAL | MAINTENANCE_DUE | DOWNTIME | RETIRED
    lastPmDate: text('last_pm_date').notNull().default(''),
    nextPmDate: text('next_pm_date').notNull().default(''),
    downtimeIssue: text('downtime_issue').notNull().default(''),
    updatedBy: text('updated_by').notNull().default(''),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_biomed_status').on(table.status)],
);

export const staffRosterShifts = pgTable(
  'staff_roster_shifts',
  {
    id: serial('id').primaryKey(),
    staffName: text('staff_name').notNull(),
    staffRole: text('staff_role').notNull().default('NURSE'),
    department: text('department').notNull().default('OPD'),
    shiftDate: text('shift_date').notNull(),
    shiftType: text('shift_type').notNull().default('MORNING'), // MORNING | AFTERNOON | NIGHT | ON_CALL
    status: text('status').notNull().default('SCHEDULED'), // SCHEDULED | SWAP_REQUESTED | SWAPPED | COMPLETED
    swapRequestedWith: text('swap_requested_with').notNull().default(''),
    swapReason: text('swap_reason').notNull().default(''),
    clockInAt: timestamp('clock_in_at', {withTimezone: true}),
    clockOutAt: timestamp('clock_out_at', {withTimezone: true}),
    overtimeMinutes: integer('overtime_minutes').notNull().default(0),
    createdBy: text('created_by').notNull().default(''),
  },
  (table) => [index('idx_roster_date').on(table.shiftDate)],
);

export const staffCredentials = pgTable(
  'staff_credentials',
  {
    id: serial('id').primaryKey(),
    staffName: text('staff_name').notNull(),
    staffRole: text('staff_role').notNull().default('DOCTOR'),
    department: text('department').notNull().default('Clinical'),
    credentialType: text('credential_type').notNull(), // MEDICAL_LICENSE | NURSING_LICENSE | BLS_ACLS | LAB_CERT
    licenseNumber: text('license_number').notNull(),
    issuingBody: text('issuing_body').notNull().default(''),
    expiryDate: text('expiry_date').notNull(),
    notes: text('notes').notNull().default(''),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_cred_expiry').on(table.expiryDate)],
);

export const civilRegistryCertificates = pgTable(
  'civil_registry_certificates',
  {
    id: serial('id').primaryKey(),
    certificateNumber: text('certificate_number').notNull().unique(),
    certType: text('cert_type').notNull(), // BIRTH | DEATH
    subjectName: text('subject_name').notNull(),
    parentOrNextOfKin: text('parent_or_next_of_kin').notNull().default(''),
    eventDate: text('event_date').notNull(),
    placeOfEvent: text('place_of_event').notNull().default('Hospital Maternity / Ward'),
    sex: text('sex').notNull().default(''),
    causeOrWeight: text('cause_or_weight').notNull().default(''),
    attendingClinician: text('attending_clinician').notNull().default(''),
    issuedBy: text('issued_by').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_civil_type').on(table.certType)],
);

export const pharmacyPurchaseOrders = pgTable(
  'pharmacy_purchase_orders',
  {
    id: serial('id').primaryKey(),
    poNumber: text('po_number').notNull().unique(),
    supplierName: text('supplier_name').notNull(),
    sku: text('sku').notNull(),
    medicationName: text('medication_name').notNull(),
    orderedQty: integer('ordered_qty').notNull().default(0),
    receivedQty: integer('received_qty').notNull().default(0),
    unitCost: integer('unit_cost').notNull().default(0),
    batchNumber: text('batch_number').notNull().default(''),
    expiryDate: text('expiry_date').notNull().default(''),
    status: text('status').notNull().default('ORDERED'), // ORDERED | PARTIAL | RECEIVED | CANCELLED
    createdBy: text('created_by').notNull().default(''),
    receivedAt: timestamp('received_at', {withTimezone: true}),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_po_status').on(table.status)],
);

export const wardStockRequisitions = pgTable(
  'ward_stock_requisitions',
  {
    id: serial('id').primaryKey(),
    reqNumber: text('req_number').notNull().unique(),
    wardUnit: text('ward_unit').notNull(),
    sku: text('sku').notNull(),
    medicationName: text('medication_name').notNull(),
    requestedQty: integer('requested_qty').notNull().default(0),
    issuedQty: integer('issued_qty').notNull().default(0),
    status: text('status').notNull().default('PENDING'), // PENDING | ISSUED | REJECTED
    requestedBy: text('requested_by').notNull().default(''),
    issuedBy: text('issued_by').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_ward_req_status').on(table.status)],
);

// ── v1.6.0 Diagnostics, Critical Care, Referrals, Support & Finance ERP ──────

export const radiologyOrders = pgTable(
  'radiology_orders',
  {
    id: serial('id').primaryKey(),
    accessionNumber: text('accession_number').notNull().unique(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    modality: text('modality').notNull().default('XRAY'), // XRAY | CT | MRI | ULTRASOUND | MAMMO | ECHO
    bodyPart: text('body_part').notNull(),
    priority: text('priority').notNull().default('ROUTINE'), // ROUTINE | URGENT | STAT
    status: text('status').notNull().default('ORDERED'), // ORDERED | SCHEDULED | IN_MODALITY | REPORTED | CRITICAL_ACK
    clinicalIndication: text('clinical_indication').notNull().default(''),
    findings: text('findings').notNull().default(''),
    impression: text('impression').notNull().default(''),
    radiologistName: text('radiologist_name').notNull().default(''),
    criticalFlag: boolean('critical_flag').notNull().default(false),
    studyRef: text('study_ref').notNull().default(''),
    orderedBy: text('ordered_by').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_rad_status').on(table.status), index('idx_rad_mrn').on(table.patientMrn)],
);

export const icuBundleLogs = pgTable(
  'icu_bundle_logs',
  {
    id: serial('id').primaryKey(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    bedLabel: text('bed_label').notNull().default('ICU-1'),
    ventilatorMode: text('ventilator_mode').notNull().default('SIMV'),
    fio2Pct: integer('fio2_pct').notNull().default(40),
    peepCmH2o: integer('peep_cm_h2o').notNull().default(5),
    spo2Pct: integer('spo2_pct').notNull().default(98),
    rassScore: integer('rass_score').notNull().default(0),
    centralLineDay: integer('central_line_day').notNull().default(0),
    foleyCatheterDay: integer('foley_catheter_day').notNull().default(0),
    vapBundleDone: boolean('vap_bundle_done').notNull().default(false),
    clabsiBundleDone: boolean('clabsi_bundle_done').notNull().default(false),
    notes: text('notes').notNull().default(''),
    recordedBy: text('recorded_by').notNull().default(''),
    recordedAt: timestamp('recorded_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_icu_mrn').on(table.patientMrn)],
);

export const ambulanceReferrals = pgTable(
  'ambulance_referrals',
  {
    id: serial('id').primaryKey(),
    transferCode: text('transfer_code').notNull().unique(),
    direction: text('direction').notNull().default('OUTBOUND'), // INBOUND | OUTBOUND | TRANSFER
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    originatingUnit: text('originating_unit').notNull().default('Emergency'),
    destinationFacility: text('destination_facility').notNull(),
    urgency: text('urgency').notNull().default('URGENT'), // ROUTINE | URGENT | STAT
    ambulanceUnit: text('ambulance_unit').notNull().default('AMB-01'),
    driverName: text('driver_name').notNull().default(''),
    gpsCoords: text('gps_coords').notNull().default(''),
    status: text('status').notNull().default('REQUESTED'), // REQUESTED | DISPATCHED | EN_ROUTE | ARRIVED | COMPLETED
    vitalsSnapshot: text('vitals_snapshot').notNull().default(''),
    clinicalSummary: text('clinical_summary').notNull().default(''),
    dispatchedAt: timestamp('dispatched_at', {withTimezone: true}),
    arrivedAt: timestamp('arrived_at', {withTimezone: true}),
    createdBy: text('created_by').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_amb_status').on(table.status)],
);

export const infectionControlAudits = pgTable(
  'infection_control_audits',
  {
    id: serial('id').primaryKey(),
    recordType: text('record_type').notNull().default('HAND_HYGIENE'), // HAI_CASE | HAND_HYGIENE | ISOLATION_AUDIT
    category: text('category').notNull().default('HAND_HYGIENE'), // CAUTI | CLABSI | VAP | SSI | MRSA | HAND_HYGIENE | ISOLATION
    wardUnit: text('ward_unit').notNull().default('General Medicine'),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull().default(''),
    pathogenOrCheck: text('pathogen_or_check').notNull().default(''),
    complianceScorePct: integer('compliance_score_pct').notNull().default(100),
    isolatedFlag: boolean('isolated_flag').notNull().default(false),
    actionPlan: text('action_plan').notNull().default(''),
    auditorName: text('auditor_name').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_ipc_type').on(table.recordType)],
);

export const mortuaryBays = pgTable(
  'mortuary_bays',
  {
    id: serial('id').primaryKey(),
    bayCode: text('bay_code').notNull().unique(),
    deceasedName: text('deceased_name').notNull().default(''),
    patientMrn: text('patient_mrn').notNull().default(''),
    dateOfDeath: text('date_of_death').notNull().default(''),
    causeOfDeath: text('cause_of_death').notNull().default(''),
    tempCelsius: text('temp_celsius').notNull().default('3.5'),
    status: text('status').notNull().default('AVAILABLE'), // AVAILABLE | OCCUPIED | RELEASED | MAINTENANCE
    nextOfKinName: text('next_of_kin_name').notNull().default(''),
    nextOfKinIdRef: text('next_of_kin_id_ref').notNull().default(''),
    releaseAuthRef: text('release_auth_ref').notNull().default(''),
    releasedAt: timestamp('released_at', {withTimezone: true}),
    releasedBy: text('released_by').notNull().default(''),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_mortuary_status').on(table.status)],
);

export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: serial('id').primaryKey(),
    voucherNo: text('voucher_no').notNull().unique(),
    entryType: text('entry_type').notNull().default('EXPENSE'), // REVENUE | EXPENSE | ADJUSTMENT
    category: text('category').notNull().default('Operations'),
    department: text('department').notNull().default('Administration'),
    description: text('description').notNull(),
    amountXaf: integer('amount_xaf').notNull().default(0),
    paymentMethod: text('payment_method').notNull().default('BANK'),
    referenceNo: text('reference_no').notNull().default(''),
    status: text('status').notNull().default('POSTED'), // POSTED | VOIDED
    createdBy: text('created_by').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_ledger_type').on(table.entryType)],
);

export const payrollRuns = pgTable(
  'payroll_runs',
  {
    id: serial('id').primaryKey(),
    periodMonth: text('period_month').notNull(), // YYYY-MM
    staffName: text('staff_name').notNull(),
    staffRole: text('staff_role').notNull().default('NURSE'),
    department: text('department').notNull().default('General'),
    baseSalaryXaf: integer('base_salary_xaf').notNull().default(0),
    shiftsWorked: integer('shifts_worked').notNull().default(0),
    overtimeMinutes: integer('overtime_minutes').notNull().default(0),
    overtimePayXaf: integer('overtime_pay_xaf').notNull().default(0),
    deductionsXaf: integer('deductions_xaf').notNull().default(0),
    netPayXaf: integer('net_pay_xaf').notNull().default(0),
    status: text('status').notNull().default('DRAFT'), // DRAFT | APPROVED | PAID
    approvedBy: text('approved_by').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_payroll_period').on(table.periodMonth)],
);

export const insuranceClaimBatches = pgTable(
  'insurance_claim_batches',
  {
    id: serial('id').primaryKey(),
    batchNumber: text('batch_number').notNull().unique(),
    insurerName: text('insurer_name').notNull(),
    claimCount: integer('claim_count').notNull().default(1),
    totalClaimedXaf: integer('total_claimed_xaf').notNull().default(0),
    approvedAmountXaf: integer('approved_amount_xaf').notNull().default(0),
    deniedAmountXaf: integer('denied_amount_xaf').notNull().default(0),
    status: text('status').notNull().default('SUBMITTED'), // SUBMITTED | PARTIAL | PAID | APPEALED
    denialReason: text('denial_reason').notNull().default(''),
    appealNotes: text('appeal_notes').notNull().default(''),
    submittedBy: text('submitted_by').notNull().default(''),
    submittedAt: timestamp('submitted_at', {withTimezone: true}).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_ins_batch_status').on(table.status)],
);

export const supplierInvoices = pgTable(
  'supplier_invoices',
  {
    id: serial('id').primaryKey(),
    invoiceNumber: text('invoice_number').notNull().unique(),
    poNumber: text('po_number').notNull(),
    supplierName: text('supplier_name').notNull(),
    sku: text('sku').notNull().default(''),
    grnReceivedQty: integer('grn_received_qty').notNull().default(0),
    billedQty: integer('billed_qty').notNull().default(0),
    unitCost: integer('unit_cost').notNull().default(0),
    totalAmountXaf: integer('total_amount_xaf').notNull().default(0),
    matchStatus: text('match_status').notNull().default('MATCHED'), // MATCHED | QTY_MISMATCH | PRICE_MISMATCH | PAID
    notes: text('notes').notNull().default(''),
    recordedBy: text('recorded_by').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_sup_inv_po').on(table.poNumber)],
);

export const scheduledReportConfigs = pgTable(
  'scheduled_report_configs',
  {
    id: serial('id').primaryKey(),
    reportType: text('report_type').notNull().default('DAILY_EXECUTIVE'), // DAILY_EXECUTIVE | WEEKLY_QUALITY | MONTHLY_DHIS2 | FINANCE_PL
    recipientEmail: text('recipient_email').notNull(),
    cadence: text('cadence').notNull().default('DAILY'), // DAILY | WEEKLY | MONTHLY
    format: text('format').notNull().default('PDF_PRINT'), // PDF_PRINT | CSV | JSON
    active: boolean('active').notNull().default(true),
    lastSentAt: timestamp('last_sent_at', {withTimezone: true}),
    createdBy: text('created_by').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_sched_rep_active').on(table.active)],
);

// ── v1.7.0 Wallboard, Security Backups, Outpatient Specialty Clinics & Bookings ─

export const dentalChartRecords = pgTable(
  'dental_chart_records',
  {
    id: serial('id').primaryKey(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    toothNumber: text('tooth_number').notNull(), // FDI notation 11-48
    condition: text('condition').notNull().default('CARIES'), // HEALTHY | CARIES | FILLED | CROWN | MISSING | ROOT_CANAL | EXTRACTION_NEEDED
    procedurePlan: text('procedure_plan').notNull().default(''),
    estimatedCostXaf: integer('estimated_cost_xaf').notNull().default(0),
    status: text('status').notNull().default('PLANNED'), // PLANNED | IN_PROGRESS | COMPLETED
    notes: text('notes').notNull().default(''),
    dentistName: text('dentist_name').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_dental_mrn').on(table.patientMrn)],
);

export const physioRehabSessions = pgTable(
  'physio_rehab_sessions',
  {
    id: serial('id').primaryKey(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    diagnosis: text('diagnosis').notNull().default(''),
    rehabGoal: text('rehab_goal').notNull(),
    sessionNumber: integer('session_number').notNull().default(1),
    painScoreBefore: integer('pain_score_before').notNull().default(5),
    painScoreAfter: integer('pain_score_after').notNull().default(3),
    exercisesDone: text('exercises_done').notNull().default(''),
    mobilityNotes: text('mobility_notes').notNull().default(''),
    status: text('status').notNull().default('COMPLETED'), // SCHEDULED | COMPLETED | MISSED
    therapistName: text('therapist_name').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_physio_mrn').on(table.patientMrn)],
);

export const chronicCohortEnrollments = pgTable(
  'chronic_cohort_enrollments',
  {
    id: serial('id').primaryKey(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    program: text('program').notNull().default('DIABETES'), // HIV | TB | DIABETES | HYPERTENSION | NUTRITION
    regNumber: text('reg_number').notNull().default(''),
    regimenOrPlan: text('regimen_or_plan').notNull().default(''),
    enrollmentDate: text('enrollment_date').notNull(),
    lastVisitDate: text('last_visit_date').notNull().default(''),
    nextVisitDate: text('next_visit_date').notNull().default(''),
    keyMetricLabel: text('key_metric_label').notNull().default(''),
    keyMetricValue: text('key_metric_value').notNull().default(''),
    adherenceStatus: text('adherence_status').notNull().default('GOOD'), // GOOD | AT_RISK | LTFU
    notes: text('notes').notNull().default(''),
    clinicianName: text('clinician_name').notNull().default(''),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_cohort_program').on(table.program)],
);

export const securityBackupSnapshots = pgTable(
  'security_backup_snapshots',
  {
    id: serial('id').primaryKey(),
    snapshotCode: text('snapshot_code').notNull().unique(),
    scope: text('scope').notNull().default('FULL_SCHEMA'), // FULL_SCHEMA | CLINICAL_OPS | AUDIT_CHAIN
    checksumSha256: text('checksum_sha256').notNull(),
    recordCount: integer('record_count').notNull().default(0),
    encryptedFlag: boolean('encrypted_flag').notNull().default(true),
    status: text('status').notNull().default('COMPLETED'), // COMPLETED | VERIFIED | FAILED
    retentionDays: integer('retention_days').notNull().default(90),
    notes: text('notes').notNull().default(''),
    createdBy: text('created_by').notNull().default(''),
    verifiedAt: timestamp('verified_at', {withTimezone: true}),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_sec_backup_status').on(table.status)],
);

export const publicAppointmentRequests = pgTable(
  'public_appointment_requests',
  {
    id: serial('id').primaryKey(),
    requestCode: text('request_code').notNull().unique(),
    patientName: text('patient_name').notNull(),
    phone: text('phone').notNull().default(''),
    department: text('department').notNull().default('General Medicine'),
    preferredDate: text('preferred_date').notNull(),
    preferredTime: text('preferred_time').notNull().default('09:00'),
    reason: text('reason').notNull().default(''),
    status: text('status').notNull().default('PENDING'), // PENDING | CONFIRMED | CANCELLED
    assignedClinician: text('assigned_clinician').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_pub_appt_status').on(table.status)],
);

// ── v1.8.0 Clinical Quality, Facility Support & Extended Specialty Clinics ───

export const safetyIncidentReports = pgTable(
  'safety_incident_reports',
  {
    id: serial('id').primaryKey(),
    incidentCode: text('incident_code').notNull().unique(),
    category: text('category').notNull().default('MEDICATION_ERROR'), // MEDICATION_ERROR | NEAR_MISS | FALL | EQUIPMENT | SURGICAL | INFECTION | OTHER
    severity: text('severity').notNull().default('LOW'), // LOW | MODERATE | SEVERE | SENTINEL
    wardUnit: text('ward_unit').notNull().default('General Medicine'),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull().default(''),
    description: text('description').notNull(),
    rootCause: text('root_cause').notNull().default(''),
    correctiveAction: text('corrective_action').notNull().default(''),
    status: text('status').notNull().default('OPEN'), // OPEN | INVESTIGATING | CLOSED
    reportedBy: text('reported_by').notNull().default(''),
    reviewedBy: text('reviewed_by').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_safety_inc_status').on(table.status)],
);

export const mmCaseReviews = pgTable(
  'mm_case_reviews',
  {
    id: serial('id').primaryKey(),
    caseRef: text('case_ref').notNull().unique(),
    specialty: text('specialty').notNull().default('Internal Medicine'),
    outcomeType: text('outcome_type').notNull().default('MORBIDITY'), // MORBIDITY | MORTALITY | NEAR_MISS
    patientMrn: text('patient_mrn').notNull().default(''),
    summary: text('summary').notNull(),
    systemFactors: text('system_factors').notNull().default(''),
    actionItems: text('action_items').notNull().default(''),
    ownerName: text('owner_name').notNull().default(''),
    reviewDate: text('review_date').notNull(),
    status: text('status').notNull().default('ACTION_OPEN'), // DRAFT | ACTION_OPEN | CLOSED
    presenterName: text('presenter_name').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_mm_status').on(table.status)],
);

export const cssdSterileLoads = pgTable(
  'cssd_sterile_loads',
  {
    id: serial('id').primaryKey(),
    loadCode: text('load_code').notNull().unique(),
    trayCode: text('tray_code').notNull(),
    trayName: text('tray_name').notNull(),
    autoclaveUnit: text('autoclave_unit').notNull().default('AUTOCLAVE-1'),
    tempCelsius: integer('temp_celsius').notNull().default(134),
    pressureBar: text('pressure_bar').notNull().default('2.1'),
    durationMin: integer('duration_min').notNull().default(18),
    chemicalIndicator: text('chemical_indicator').notNull().default('PASS'), // PASS | FAIL
    bioIndicator: text('bio_indicator').notNull().default('PENDING'), // PENDING | PASS | FAIL
    expiryDate: text('expiry_date').notNull().default(''),
    status: text('status').notNull().default('STERILIZED'), // STERILIZED | RELEASED | QUARANTINED
    operatorName: text('operator_name').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_cssd_status').on(table.status)],
);

export const dietaryMealOrders = pgTable(
  'dietary_meal_orders',
  {
    id: serial('id').primaryKey(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    wardUnit: text('ward_unit').notNull().default('General Medicine'),
    bedLabel: text('bed_label').notNull().default(''),
    dietType: text('diet_type').notNull().default('REGULAR'), // REGULAR | DIABETIC | LOW_SODIUM | SOFT | LIQUID | RENAL | NPO
    mealSlot: text('meal_slot').notNull().default('LUNCH'), // BREAKFAST | LUNCH | DINNER | SNACK
    allergies: text('allergies').notNull().default(''),
    specialInstructions: text('special_instructions').notNull().default(''),
    npoHoldFlag: boolean('npo_hold_flag').notNull().default(false),
    status: text('status').notNull().default('ORDERED'), // ORDERED | PREPARED | DELIVERED | HELD
    orderedBy: text('ordered_by').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_diet_status').on(table.status)],
);

export const housekeepingTasks = pgTable(
  'housekeeping_tasks',
  {
    id: serial('id').primaryKey(),
    wardUnit: text('ward_unit').notNull().default('General Medicine'),
    bedLabel: text('bed_label').notNull(),
    taskType: text('task_type').notNull().default('TERMINAL_CLEAN'), // TERMINAL_CLEAN | ROUTINE_CLEAN | ISOLATION_DISINFECTION | SPILL
    checklistSummary: text('checklist_summary').notNull().default('High-touch surfaces, rails, mattress, floor, bathroom'),
    chlorinePpm: integer('chlorine_ppm').notNull().default(1000),
    status: text('status').notNull().default('PENDING'), // PENDING | IN_PROGRESS | VERIFIED_CLEAN
    assignedTo: text('assigned_to').notNull().default(''),
    verifiedBy: text('verified_by').notNull().default(''),
    verifiedAt: timestamp('verified_at', {withTimezone: true}),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_hk_status').on(table.status)],
);

export const ophthalmologyExams = pgTable(
  'ophthalmology_exams',
  {
    id: serial('id').primaryKey(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    vaRight: text('va_right').notNull().default('6/6'),
    vaLeft: text('va_left').notNull().default('6/6'),
    iopRightMmhg: integer('iop_right_mmhg').notNull().default(14),
    iopLeftMmhg: integer('iop_left_mmhg').notNull().default(14),
    refractionOd: text('refraction_od').notNull().default(''),
    refractionOs: text('refraction_os').notNull().default(''),
    slitLampFindings: text('slit_lamp_findings').notNull().default(''),
    diagnosis: text('diagnosis').notNull().default(''),
    plan: text('plan').notNull().default(''),
    examinerName: text('examiner_name').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_ophtho_mrn').on(table.patientMrn)],
);

export const hemodialysisRuns = pgTable(
  'hemodialysis_runs',
  {
    id: serial('id').primaryKey(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    sessionNumber: integer('session_number').notNull().default(1),
    vascularAccess: text('vascular_access').notNull().default('AV_FISTULA'), // AV_FISTULA | AV_GRAFT | CATHETER
    preWeightKg: text('pre_weight_kg').notNull().default('70.0'),
    postWeightKg: text('post_weight_kg').notNull().default(''),
    targetUfMl: integer('target_uf_ml').notNull().default(2000),
    achievedUfMl: integer('achieved_uf_ml').notNull().default(0),
    durationMin: integer('duration_min').notNull().default(240),
    preBp: text('pre_bp').notNull().default(''),
    postBp: text('post_bp').notNull().default(''),
    complications: text('complications').notNull().default(''),
    status: text('status').notNull().default('IN_PROGRESS'), // IN_PROGRESS | COMPLETED | ABORTED
    nurseName: text('nurse_name').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_dialysis_mrn').on(table.patientMrn)],
);

export const oncologyChemoCycles = pgTable(
  'oncology_chemo_cycles',
  {
    id: serial('id').primaryKey(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    diagnosis: text('diagnosis').notNull().default(''),
    regimenName: text('regimen_name').notNull(),
    cycleNumber: integer('cycle_number').notNull().default(1),
    totalCycles: integer('total_cycles').notNull().default(6),
    plannedDate: text('planned_date').notNull(),
    bsaM2: text('bsa_m2').notNull().default('1.75'),
    preMedsChecked: boolean('pre_meds_checked').notNull().default(false),
    consentVerified: boolean('consent_verified').notNull().default(false),
    labsVerified: boolean('labs_verified').notNull().default(false),
    infusionStatus: text('infusion_status').notNull().default('PLANNED'), // PLANNED | CLEARED | INFUSING | COMPLETED | HELD
    toxicityNotes: text('toxicity_notes').notNull().default(''),
    oncologistName: text('oncologist_name').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_onco_mrn').on(table.patientMrn)],
);

// ── v1.9.0 Executive Rollup, Oxygen/Fleet Logistics, AMS, Cardiology & Derm ─

export const oxygenSupplyLogs = pgTable(
  'oxygen_supply_logs',
  {
    id: serial('id').primaryKey(),
    unitCode: text('unit_code').notNull(),
    location: text('location').notNull().default('Main Manifold'),
    gasType: text('gas_type').notNull().default('OXYGEN_CYLINDER'), // OXYGEN_CYLINDER | MANIFOLD | CONCENTRATOR | NITROUS_OXIDE
    sizeLiters: integer('size_liters').notNull().default(40),
    pressureBar: integer('pressure_bar').notNull().default(150),
    fillPct: integer('fill_pct').notNull().default(100),
    status: text('status').notNull().default('FULL'), // FULL | IN_USE | LOW | EMPTY | MAINTENANCE
    notes: text('notes').notNull().default(''),
    checkedBy: text('checked_by').notNull().default(''),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_o2_status').on(table.status)],
);

export const ambulanceFleetLogs = pgTable(
  'ambulance_fleet_logs',
  {
    id: serial('id').primaryKey(),
    vehicleCode: text('vehicle_code').notNull(),
    plateNumber: text('plate_number').notNull().default(''),
    odometerKm: integer('odometer_km').notNull().default(0),
    fuelLevelPct: integer('fuel_level_pct').notNull().default(100),
    oxygenReady: boolean('oxygen_ready').notNull().default(true),
    defibrillatorReady: boolean('defibrillator_ready').notNull().default(true),
    medsKitReady: boolean('meds_kit_ready').notNull().default(true),
    nextServiceDate: text('next_service_date').notNull().default(''),
    issuesNotes: text('issues_notes').notNull().default(''),
    status: text('status').notNull().default('READY'), // READY | DISPATCHED | MAINTENANCE
    inspectedBy: text('inspected_by').notNull().default(''),
    updatedAt: timestamp('updated_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_fleet_status').on(table.status)],
);

export const antimicrobialStewardshipReviews = pgTable(
  'antimicrobial_stewardship_reviews',
  {
    id: serial('id').primaryKey(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    wardUnit: text('ward_unit').notNull().default('Medical Ward'),
    antibioticName: text('antibiotic_name').notNull(),
    indication: text('indication').notNull(),
    cultureResult: text('culture_result').notNull().default('Pending'),
    doseDuration: text('dose_duration').notNull().default(''),
    approvalStatus: text('approval_status').notNull().default('PENDING'), // PENDING | APPROVED | DE_ESCALATE | RESTRICTED
    reviewerNotes: text('reviewer_notes').notNull().default(''),
    requestedBy: text('requested_by').notNull().default(''),
    reviewedBy: text('reviewed_by').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_ams_status').on(table.approvalStatus)],
);

export const cardiologyEcgLogs = pgTable(
  'cardiology_ecg_logs',
  {
    id: serial('id').primaryKey(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    testType: text('test_type').notNull().default('ECG_12LEAD'), // ECG_12LEAD | TREADMILL_STRESS | HOLTER | ECHO
    heartRateBpm: integer('heart_rate_bpm').notNull().default(75),
    rhythm: text('rhythm').notNull().default('Normal Sinus'),
    qtcMs: integer('qtc_ms').notNull().default(410),
    stChanges: text('st_changes').notNull().default('None'),
    interpretation: text('interpretation').notNull(),
    criticalFlag: boolean('critical_flag').notNull().default(false),
    cardiologistName: text('cardiologist_name').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_cardio_mrn').on(table.patientMrn)],
);

export const dermatologyLesionLogs = pgTable(
  'dermatology_lesion_logs',
  {
    id: serial('id').primaryKey(),
    patientMrn: text('patient_mrn').notNull().default(''),
    patientName: text('patient_name').notNull(),
    bodySite: text('body_site').notNull(),
    lesionType: text('lesion_type').notNull().default('PLAQUE'), // MACULE | PAPULE | PLAQUE | NODULE | ULCER | NEVUS | RASH
    sizeMm: text('size_mm').notNull().default(''),
    colorPattern: text('color_pattern').notNull().default(''),
    abcdeFlag: boolean('abcde_flag').notNull().default(false),
    biopsyStatus: text('biopsy_status').notNull().default('NONE'), // NONE | ORDERED | PENDING | BENIGN | MALIGNANT
    plan: text('plan').notNull().default(''),
    dermatologistName: text('dermatologist_name').notNull().default(''),
    createdAt: timestamp('created_at', {withTimezone: true}).defaultNow().notNull(),
  },
  (table) => [index('idx_derm_mrn').on(table.patientMrn)],
);



