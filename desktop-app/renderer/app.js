'use strict';

let bootState = null;
let activeEditor = null; // { uid, template, formData, mode, docMeta, qrDataUrl }
let pendingDeleteUid = null;
let pendingDeleteSharedId = null;
let sharedFilterMineOnly = false;
let pendingDeleteStudioCode = null;
let studioDraft = null;
let currentLang = 'en';
let catalogOffset = 0;
let catalogTotal = 0;
let activeDraftFilter = 'ALL';
let activeDraftStatusFilter = 'ALL';
let studioHistory = [];
let studioHistoryIndex = -1;
let draggedStudioField = null;
const CATALOG_PAGE_SIZE = 80;

const $ = (id) => document.getElementById(id);

const I18N = {
  en: {
    tagline: 'Clinical Document Management System',
    signIn: 'Sign in',
    signInSub:
      'All hospital roles supported — Physician, Nurse, Laboratory, Statistician, Stock, HR, Printing House, Director & Secretary.',
    offlinePin: 'Sign In',
    onlineAccount: 'Online',
    staffIdLabel: 'Username, Staff ID, or Email',
    pinLabel: 'Local Staff PIN',
    showInput: 'Show what I typed',
    hideInput: 'Hide what I typed',
    createPinPrompt: 'First time on this workstation? Create a local Username & PIN',
    openOfflineWorkspace: 'Open Offline Workspace',
    importLicense: 'Import 1-Year License (.opeslic)',
    authorisedOnly:
      'Authorised hospital staff only. Every document is sealed with Ed25519 & logged in the SHA-256 audit chain.',
    navWorkspace: 'Clinical Workspace',
    dashboard: 'Dashboard',
    formLibrary: 'Form Library',
    savedDocuments: 'Saved Documents',
    reportsAnalytics: 'Reports & Analytics',
    aiAssistant: 'AI Clinical Assist',
    navHospital: 'LAN & Collaboration Hub',
    sharedFolder: 'Shared Folder',
    localNetwork: 'LAN & Collaboration Hub',
    hospitalSetup: 'Hospital & Roles',
    syncLicense: 'Sync & License',
    auditBackup: 'Trust, Audit & Backup',
    navInfo: 'Information',
    aboutContact: 'About & Contact',
    activeSession: 'Workstation & DB',
    sevenDayCheckin: '7-Day Check-In',
    syncOnline: 'Sync & Verify Online',
    lockWorkstation: 'Lock / Switch Staff',
    clinicalDashboard: 'Clinical Dashboard',
    dropSharedFile: 'Drop to Shared Folder',
    newDocument: '+ New Clinical Document',
    quickLaunchTitle: 'Quick-Launch Clinical Forms',
    quickLaunchSub: 'Most-used hospital forms ready to preview, fill, or print offline immediately',
    viewAllForms: 'View All Forms',
    recentOfflineDocs: 'Recent Offline Documents',
    deptDirectory: 'Departments Directory',
    lanReadiness: 'Offline LAN Hub & Trust',
    offlineFormLibrary: 'Offline Clinical Form Library',
    savedOfflineDocs: 'Saved Offline Documents',
    openMyDeskQueue: 'Open My Desk Queue',
    backToLibrary: 'Back to Library',
    editForm: 'Edit Form',
    printPreviewA4: 'Print Preview A4',
    saveAndSign: 'Save & Sign',
    continueOnMobile: 'Continue on Mobile (QR)',
    sendToShared: 'Send to Shared Folder',
    aiCheck: 'AI Check',
    verifySeal: 'Verify Seal',
    printA4: 'Print A4',
    printDoc: 'Print',
    exportPdf: 'Export PDF',
    exportExcelXlsx: 'Export Excel (.xlsx)',
    exportExcelCsv: 'CSV',
    exportJson: 'Export JSON',
    assignedToMe: 'Assigned to Me',
    documentStudio: 'Document Studio',
    studioHeading: 'Offline Document & Receipt Studio',
    patientDocHeader: 'Patient & Document Header',
    runAiHeading: 'Run Clinical AI Governance Assist',
    loadSavedDocLabel: 'Load Saved Offline Document (Optional)',
    aiModeLabel: 'Assistant Mode',
    aiLangLabel: 'Output Language (Plain-Language Explainer)',
    aiDocTitleLabel: 'Document Title / Context',
    aiPromptLabel: 'Clinical Draft Text or Policy Question',
    runCloudAi: 'Run Cloud AI Assist',
    runOfflineCheck: 'Run Offline Local Rule Check',
    lanHeading: 'Local Network (LAN) Collaboration & Mobile QR Handoff',
    scanNetwork: 'Scan Network',
    lanAutoSyncLabel:
      'Automatically sync clinical documents & Shared Folder every 45s with paired hospital computers on the same LAN',
    trustAuditHeading: 'Workstation Trust, Audit Chain & Offline Backup',
    verifyExternalBtn: 'Verify Signed File (.json)',
    verifyChainBtn: 'Verify Chain',
    exportBackupBtn: 'Export Offline Backup (.json)',
    restoreBackupBtn: 'Restore Backup (.json)',
    qrVerifyLabel: 'Verify Document QR Code / Record UID',
    verifyNow: 'Verify',
    sendSharedModalTitle: 'Send Clinical Document PDF to Shared Folder',
    closeBtn: 'Close',
    confirmSendShared: 'Generate A4 PDF & Send to Shared Folder',
    installUpdateNow: 'Download & Restart',
    dismissBtn: 'Later',
    restoreDraftBtn: 'Restore Draft',
    discardDraftBtn: 'Discard',
    refreshStatsBtn: 'Refresh Stats',
    printReportSummaryBtn: 'Print Report Summary',
    hospitalSetupHeading: 'Hospital Setup, Staff Accounts (All 18 Roles) & Online Sync',
    syncLicenseHeading: 'Online Sync, Auto-Updates & 1-Year License',
    importLicenseShort: 'Import .opeslic License',
    checkUpdatesBtn: 'Check for Updates',
    updateCatalogBtn: 'Update Form Catalog',
    autoUpdateToggleLabel:
      'Automatically check, download & install signed updates (and clinical form updates) when online',
    aboutSubtitle: 'OPES CDMS Desktop Edition · Engineered by Opes Health Systems',
    aboutVisitSite: 'Visit Website',
    aboutChatWhatsApp: 'Chat on WhatsApp',
    aboutMetricForms: 'Offline Forms',
    aboutMetricDepts: 'Departments',
    aboutMetricRoles: 'Staff Roles',
    aboutMetricTrust: 'Document Seals',
    aboutLeadershipLabel: 'Leadership & Engineering',
    aboutLeadRole: 'Lead Developer & Founder · Opes Health Systems',
    aboutContactHeading: 'Direct Contact & Hospital Support',
    aboutContactSub:
      'Reach Opes Health Systems for hospital onboarding, licensing, custom clinical forms, or technical support',
    aboutEmailLabel: 'Email',
    aboutSendEmail: 'Send Email',
    aboutWebsiteLabel: 'Website',
    aboutWhatsAppLabel: 'WhatsApp Direct Line',
    aboutCopyBtn: 'Copy',
    draftFilterAll: 'All',
    draftFilterLocal: 'My Local Docs',
    draftFilterShared: 'Shared from Web',
    draftFilterPending: 'Pending Sync',
    livePreviewBtn: 'Live Preview',
    changeMyPinHeading: 'Change My Own PIN',
    updateMyPinBtn: 'Update My PIN',
    resetPinBtn: 'Reset PIN',
    removeStaffBtn: 'Delete',
    drawSignatureBtn: 'Draw Signature',
    clearSignatureBtn: 'Clear',
    subtotalLabel: 'Subtotal',
    customTemplatesHeading: 'My Custom Studio Templates',
    bundledOverwriteWarning: 'This code matches a bundled master template. Saving will override it (or click Clone Copy to use a new code).',
    newTaskArrivedTitle: 'New Assigned Task',
    studioSaveOpenBtn: 'Save & Open in Editor',
    studioSaveBtn: 'Save to Library',
    studioDeleteBtn: 'Delete Template',
    studioPresetHeading: 'Start from a Preset or Clone Any Existing Template',
    studioPresetA4: 'Blank A4 Form',
    studioPreset80: '80mm Thermal Receipt',
    studioPreset58: '58mm Thermal Receipt',
    studioPresetA6: 'A6 Receipt Slip',
    studioPresetQuote: 'Quotation / Estimate',
    studioPresetProforma: 'Proforma Invoice',
    studioCloneCopyBtn: 'Clone Copy',
    studioEditExistingBtn: 'Edit Existing',
    studioPropsHeading: 'Document Properties & Paper Shape',
    studioSectionsHeading: 'Sections & Fields Builder',
    studioAddSectionBtn: '+ Add Section',
    studioPreviewModalTitle: 'Document Studio Live Preview',
    sharedSendHeading: 'Send Document with Instructions to a Staff Member or Desk',
    sharedDestLabel: 'Send To (Department / Desk)',
    sharedRecipientLabel: 'Specific Recipient (@username, optional)',
    sharedTaskLabel: 'Instruction / Task',
    sharedPriorityLabel: 'Priority',
    sharedCopiesLabel: 'Copies',
    sharedPaperLabel: 'Paper Size',
    sharedNoteLabel: 'Detailed Instructions (parts to fill/sign, delivery location)',
    staffUsernameLabel: 'Username / Staff ID',
    staffFullNameLabel: 'Full Name',
    staffRoleLabel: 'Hospital Role',
    staffPinMinLabel: 'Local PIN (4+)',
    addUpdateStaffBtn: 'Add / Update Staff',
    currentPinLabel: 'Current PIN',
    newPinMinLabel: 'New PIN (4+)',
    uploadSignatureBtn: 'Upload Image',
    signUpTab: 'Sign Up',
    receiptsProforma: 'Receipts & Proforma',
    brandingStudio: 'Branding & Letterhead',
    signAsDirector: 'Sign as Director & Seal',
    historyComments: 'History & Comments',
    filesReceived: 'Files Received',
    filesSent: 'Files Sent',
    pendingDirector: 'Pending Director',
    allActivity: 'All Activity',
    clearFilters: 'Clear Filters',
    quickChipAll: 'All Forms',
    quickChipCert: 'Certificates',
    quickChipConsent: 'Consents',
    quickChipRx: 'Prescriptions',
    quickChipReport: 'Reports',
    quickChipChart: 'Charts & Registers',
    quickChipFinance: 'Receipts & Finance',
    resumeLatestDraft: 'Resume Latest',
    discardAllDrafts: 'Clear All',
    fitPageBtn: 'Fit Page',
    pageGuidesBtn: 'A4 Page Guides',
    blankFormBtn: 'Blank Form',
    copyPairingCode: 'Copy Pairing Code',
    openFormForQr: 'Open Form for QR',
    receiptsHeading: 'Receipts, Proforma Invoices & Quotations',
    receiptsSub: 'Issue 80mm / 58mm thermal cash desk receipts, A6 vouchers, A4 proforma invoices, quotations, and patient billing statements offline',
    refreshLedgerBtn: 'Refresh Ledger',
    customReceiptStudioBtn: 'Custom Receipt Studio',
    brandingHeading: 'Hospital Branding, Colors, Seal & Letterhead Studio',
    brandingSub: 'Configure your hospital colors, crest/logo, official round seal, background watermark, letterhead layout, and default Director signature — applied 1:1 across all forms, receipts, and Web sync',
    pullCloudBtn: 'Pull from Web Cloud',
    pushCloudBtn: 'Push to Web Cloud',
    saveBrandingBtn: 'Save & Apply Branding',
    brandingColorsHeading: 'Colors, Letterhead Layout & Watermark',
    brandingPresetsLabel: 'Quick Presets:',
    savedOfflineDocsSub: 'Cryptographically sealed in your local database · Preview, edit, verify trust, print, share, or sync',
    browseFormLibraryBtn: 'Browse Form Library',
    refreshListBtn: 'Refresh List',
    exportSelectedJsonBtn: 'Export Selected JSON',
    markFinalizedBtn: 'Mark Finalized',
    deleteSelectedBtn: 'Delete Selected',
    clearSelectionBtn: 'Clear',
    reportsSub: 'Complete catalog breakdown across all clinical reports, registers, certificates, discharges, and local workstation activity',
    exportCsvBtn: 'Export CSV',
    trustAuditSub: 'Ed25519 document signing identity, external signed file & QR verifier, tamper-evident SHA-256 audit log, and checksummed offline backups',
    exportAuditCsvBtn: 'Export Audit CSV',
    aiPresetsLabel: 'Quick Offline Rule Presets:',
    aiPresetCompleteness: 'Pre-Sign Completeness',
    aiPresetPii: 'PII Redaction Check',
    aiPresetConsent: 'Consent Readability',
    aiPresetRequired: 'Empty Required Check',
    aiOutputHeading: 'Assistant Output & Recommendations',
    copyOutputBtn: 'Copy Output',
    sharedStatTotalLabel: 'Total Files',
    sharedStatPrintLabel: 'For Printing',
    sharedStatDirectorLabel: 'Pending Director',
    sharedStatReturnedLabel: 'Returned / Delivered',
    diagnosticsHeading: 'Workstation Diagnostics Summary (No Secrets)',
    diagnosticsSub: 'Share this non-sensitive snapshot with Opes Health Systems support when troubleshooting sync or LAN issues',
    copyDiagnosticsBtn: 'Copy Diagnostics',
    shortcutsHeading: 'Keyboard Shortcuts Cheat Sheet',
    shortcutsSub: 'Speed up daily clinical form editing, A4 printing, and panel navigation',
    shortcutSave: 'Save active clinical document locally (Ed25519 signed)',
    shortcutPrint: 'Print active A4 form, certificate, or thermal receipt',
    shortcutEscape: 'Close active modal dialog or print preview overlay',
    shortcutNav: 'Move across form fields, buttons, and submit dialogs',
    shortcutPalette: 'Open Quick Search palette for forms, documents & panels',
    gateFirstRunHint: 'First time on this workstation? Select Sign Up above to create your hospital staff account & PIN.',
    passwordLabel: 'Password',
    signInOnlineBtn: 'Sign in to opescdms.com',
    signInOnlineHeading: 'Sign in online',
    signInOnlineSub: 'Connect to your hospital account on opescdms.com to sync forms, staff roles, and signed records.',
    quickPaletteBtn: 'Quick Jump · Ctrl+K',
    onboardingBannerTitle: 'Finish Setting Up This Workstation',
    onboardingBannerSub: 'Complete these quick steps once so every A4 printout and receipt carries your hospital letterhead.',
    dismissBtn: 'Dismiss',
    obStepFacility: 'Facility Profile & Campus',
    obStepStaff: 'Add Staff PIN Accounts',
    obStepBranding: 'Hospital Seal & Colors',
    tileBrowseForms: 'Browse 1,560+ Forms',
    tileBrowseFormsSub: 'Search by department or type',
    tileIssueReceipt: 'Issue Receipt / Proforma',
    tileIssueReceiptSub: '80mm, 58mm, A6 & A4 billing',
    tileSharedFolder: 'Shared Folder Queue',
    tileSharedFolderSub: 'Print, review & return files',
    tileDocStudio: 'Document Studio',
    tileDocStudioSub: 'Build custom hospital forms',
    autosaveSaved: 'Saved locally',
    autosaveDirty: 'Unsaved changes…',
    autosaveSaving: 'Autosaving…',
    autosaveRecovered: 'Draft autosaved',
    saveAndSignOffline: 'Save & Sign Offline',
    validationReady: 'Ready to sign',
    validationMissing: 'missing field(s)',
    paletteTitle: 'Quick Search & Jump',
    paletteAll: 'All',
    palettePanels: 'Panels',
    paletteForms: 'Forms',
    paletteDocs: 'Saved Docs',
    paletteHint: 'Use ↑/↓ arrows to highlight · Enter to open · Esc to close',
    paletteEmpty: 'No matching panels, forms, or saved documents.',
    colDocument: 'Document',
    colPatientMrn: 'Patient / MRN',
    colDept: 'Dept',
    colSealStatus: 'Seal / Status',
    colUpdated: 'Updated',
    colActions: 'Actions',
    colUsernameCollab: '@Username (Login & Collaboration)',
    colFullName: 'Full Name',
    colHospitalRole: 'Hospital Role',
    colLastOfflineLogin: 'Last Offline Sign-In',
    actPreview: 'Preview',
    actEdit: 'Edit',
    actPrint: 'Print',
    actLoad: 'Load',
    actConfirm: 'Confirm?',
    kpiFormsSub: 'Bundled Forms',
    kpiDocsSub: 'Saved Offline · Ed25519 Signed',
    kpiSharedSub: 'Shared Folder · Print & Review',
    toastSavedTitle: 'Document Saved',
    toastCopiedTitle: 'Copied',
    toastMissingTitle: 'Required Fields Missing',
    toastOfflineEmptyTitle: 'No offline clinical documents saved yet',
    toastOfflineEmptySub: 'Click "Edit" on any Quick-Launch form above to create, sign, and save your first local record.',
    toastPrintFailed: 'Print dialog failed to open.',
    toastViewOnly: 'This web-shared document is VIEW-only and cannot be modified.',
    toastNever: 'Never',
    pinnedFormsLabel: 'Pinned Favorite Forms',
    recentFormsLabel: 'Recently Opened Forms',
    saveAndPrintBtn: 'Save & Print',
    rcpStatValueLabel: 'Ledger Total Value',
    rcpStatTaxLabel: 'Est. Tax Total',
    rcpSettingsLabel: 'Currency & Tax Settings:',
    rcpTaxRateLabel: 'Tax Rate (%)',
    rcpApplySettingsBtn: 'Apply',
    studioImportJsonBtn: 'Import JSON',
    studioExportJsonBtn: 'Export JSON',
    mobileQrTitle: 'Continue Document on Mobile (Same Wi-Fi)',
    mobileQrSub: 'Scan this QR code with any phone or tablet on the same hospital network',
    peerDrawerTitle: 'Connected Hospital Computers (LAN)',
    peerDrawerSub: 'Workstations live on the same hospital Wi-Fi or Ethernet network',
    peerScanBtn: 'Scan Network Now',
    peerOpenLanBtn: 'Open Full LAN Hub',
    directorSignTitle: 'Apply Official Director Signature & Seal',
    directorSignSub: 'Stamps verified Director signature + hospital round seal and finalizes with Ed25519',
    fleetLockTitle: 'Web Admin Approval Required',
    fleetLockReason: 'Your Hospital Web Administrator controls access to this desktop installation.',
    fleetLockRefreshBtn: 'Check Approval & Access Status Now',
    compactModeBtn: 'Compact View',
    compactModeActiveBtn: 'Standard View',
    batchPrintSelectedBtn: 'Batch Print',
    undoBtn: 'Undo',
    redoBtn: 'Redo',
    printDensityLabel: 'Density',
    printMarginsLabel: 'Margins',
    showHeaderLabel: 'Header',
    showWatermarkLabel: 'Watermark',
    showFooterLabel: 'Footer',
    fillPresetsLabel: 'Fill Presets:',
    applyPresetBtn: 'Apply',
    savePresetBtn: 'Save Preset',
    deletePresetBtn: 'Delete',
    presetNamePlaceholder: 'Preset name (e.g. Pediatric Desk)',
    previewControlsLabel: 'Print Layout:',
    toastBatchPrintEmpty: 'Select at least one saved document to batch print.',
    toastPresetSaved: 'Local fill preset saved.',
    toastPresetApplied: 'Preset applied to matching form fields.',
    toastPresetDeleted: 'Fill preset removed.',
    copyUidBtn: 'Copy UID',
    copyLanIpBtn: 'Copy IP:Port',
    copyLinkBtn: 'Copy Link',
    lanSub: 'Sync clinical documents & Shared Folder files across hospital computers and continue open forms on Mobile over the same Wi-Fi',
    lanPairHelpSub: 'Enter this address and pairing code on another OPES Desktop computer or scan a document’s Mobile QR code on the same hospital Wi-Fi. All paired peer sync traffic is encrypted with AES-256-GCM + HMAC-SHA256.',
    lanManualHeading: 'Manual Pair & Sync by IP Address (Hospital VLANs)',
    lanPairSyncBtn: 'Pair & Sync',
    lanDetectedHeading: 'Detected Workstations on This Network',
    hospitalSetupSub: 'Configure facility headers, local offline Username & PIN accounts for every department role, and online sync at',
    mobileQrLinkLabel: 'One-Time Local Network Link (20-min Expiry)',
    mobileQrExpiresSub: 'Valid on local hospital Wi-Fi only · No internet needed',
    mobileQrSyncNote: 'Edits saved on your phone immediately update this Desktop workstation and record in the SHA-256 audit log.',
    dateFromLabel: 'From',
    dateToLabel: 'To',
    applyDateFilterBtn: 'Apply Filter',
    clearDateFilterBtn: 'All Time',
    toastCopied: 'Copied to clipboard',
    quickBackupBtn: 'Backup JSON',
    aiSubtitle: 'Human-in-the-loop clinical quality coaching, plain-language patient explanations (EN/FR), PII redaction scan & policy Q&A',
    aiCloudNote: 'Cloud AI connects securely via your authenticated opescdms.com session (zero API keys stored on desktop). Advisory only — clinicians always review before signing.',
    downloadTxtBtn: 'Download .txt',
    syncSubtitlePrefix: 'Synchronizes with',
    syncLicStatusLabel: '1-Year License Status',
    syncGraceStatusLabel: '7-Day Account Verification',
    auditEventsHeading: 'Recent Local Workstation Audit Events',
    toastAiEmptyDownload: 'Generate or paste Assistant output before downloading.',
    studioSubtitle: 'Build custom clinical forms, payment receipts (80mm / 58mm / A6 / A5 / A4), quotations, and proforma invoices — works 100% offline and saves straight to your Form Library',
    exportStaffCsvBtn: 'Export Staff CSV',
    aboutCopyDiagBtn: 'Copy Support Diagnostics',
    shortcutSlashSearch: 'Focus search box inside the active workspace panel',
    shortcutStudioUndo: 'Undo last layout change inside Document Studio',
    shortcutStudioRedo: 'Redo layout change inside Document Studio',
    phDashSearch: 'Search 1,560 clinical forms…',
    phReceiptsSearch: 'Search receipts, proforma, patient, UID…',
    phDraftsSearch: 'Search title, patient, MRN, or UID…',
    phStaffSearch: 'Search staff by name, @username, or role…',
    phLanPeerSearch: 'Filter workstation name, hospital, or IP…',
    phAuditSearch: 'Search action, actor, or hash…',
    toastStaffExported: 'Staff directory exported (zero PINs or secrets)',
    statusAll: 'All',
    statusDraft: 'Draft',
    statusInReview: 'In Review',
    statusFinalized: 'Finalized',
    toastPinnedAdded: 'Pinned to favorites',
    toastPinnedRemoved: 'Removed from favorites',
    toastStudioExported: 'Template JSON exported',
    toastStudioImported: 'Template JSON loaded into Studio',
    toastStudioInvalidJson: 'Invalid template JSON file',
    formsSortDefault: 'Default Order',
    formsSortTitleAsc: 'Title (A–Z)',
    formsSortTitleDesc: 'Title (Z–A)',
    formsSortCodeAsc: 'Code (A–Z)',
    formsSortDeptAsc: 'Department',
    sharedSubtitle: 'Drop files for Printing House, Hospital Director, Secretary, HR, Stock, or Laboratory — syncs across local hospital Wi-Fi with SHA-256 verification',
    sharedAllDestinations: 'All Destinations',
    sharedPrintSlipBtn: 'Print Dispatch Slip',
    sharedClearCompletedBtn: 'Clear Completed',
    sharedRefreshBtn: 'Refresh Folder',
    sharedConfirmClearBtn: 'Confirm Clear',
    sharedCancelClearBtn: 'Cancel',
    sharedDropHeading: 'Drag & Drop a PDF, Word, Excel, Image, or CSV file here',
    sharedDropHint: 'Max 25 MB · Automatic SHA-256 checksum & LAN sync to hospital workstations',
    sharedPickFileBtn: 'Browse & Drop File into Shared Folder',
    sharedTabReceived: 'Files Received',
    sharedTabSent: 'Files Sent',
    sharedTabDirector: 'Pending Director',
    sharedTabAll: 'All Activity',
    sharedPriorityAll: 'All Priorities',
    sharedPriorityStat: 'STAT',
    sharedPriorityUrgent: 'Urgent',
    sharedPriorityNormal: 'Normal',
    sharedShowingAll: 'Showing all shared files',
    sharedSummaryTpl: 'Showing {shown} of {total} shared file(s) · View: {view}',
    sharedEmptySearchTitle: 'No shared files match your search or priority filter',
    sharedEmptySearchBody: 'Try clearing the search box or switching Priority back to All Priorities.',
    sharedEmptyMineTitle: 'No documents currently assigned to @{user}',
    sharedEmptyMineBody: 'Documents sent directly to your @username (or returned back to you) will appear here.',
    sharedEmptyDefaultTitle: 'No documents in this Shared Folder view',
    sharedEmptyDefaultBody: 'Drag & drop any PDF, Office file, spreadsheet, or image above — or click "Send to Shared Folder" inside any clinical document.',
    sharedClearConfirmMsg: 'Remove {count} completed shared file(s) from this workstation? Active or pending files will stay intact.',
    toastSharedCleared: 'Cleared completed shared file(s)',
    toastSharedClearNone: 'No completed shared files to clear right now.',
    toastDispatchSlipEmpty: 'No shared files in the current view to print.',
    phFormsSearch: 'AJAX search forms by name, code, or specialty…',
    phEditorComment: 'Add a clinical review note, handoff instruction, or Director comment…',
    phBrandingDisclaimer: 'Confidential medical record — Verify authenticity via QR code.',
    phAiDocTitle: 'e.g. Surgical Informed Consent or Discharge Summary',
    phAiPrompt: 'Paste draft notes, consent wording, or ask a documentation policy question…',
    phStudioClone: 'Enter template code to clone or edit (e.g. FIN-RCP-80MM-004 or FIN-QUO-001)',
    phStudioCode: 'e.g. CUST-RCP-80-01',
    phStudioTitle: 'e.g. Clinic Payment Receipt (80mm)',
    phStudioCategory: 'e.g. Receipts & Cash Desk',
    phStudioBanner: 'e.g. Official Payment Receipt',
    phStudioFooter: 'e.g. Thank you for visiting our facility.',
    phSharedRecipient: 'e.g. sec.marie or dir.paul',
    phSharedNote: 'e.g. Print 3 copies A4, sign page 2, and bring to Director’s office',
    phSharedSearch: 'Search filename, sender, @recipient, note…',
    skipToMain: 'Skip to main content',
    secCategorizedExplorer: 'Categorized Template Explorer',
    secQuickIssueFinance: 'Quick-Issue Financial Documents',
    secIssuedLedger: 'Issued Financial Ledger',
    secBrandingLetterhead: 'Hospital Letterhead & Accreditation Details',
    secBrandingAssets: 'Official Logo, Round Stamp/Seal & Watermark Assets',
    secBrandingDirSig: 'Default Hospital Director Signature',
    secBrandingLivePreview: 'Live Branded Clinical Paper Preview',
    secReportsDocTypes: 'Document Types Across Catalog',
    secReportsLocalDept: 'Local Records by Department',
    secReportsBundled: 'Bundled Hospital Reports, Certificates & Discharges',
    secSetupFacility: 'Facility & Workstation Profile',
    secSetupOnline: 'Connect Online Account (opescdms.com)',
    secSetupStaff: 'Offline Staff Accounts (Username + Role + scrypt PIN)',
    secSetupMySig: 'My Personal / Director Digital Signature',
    secSyncBackups: 'Scheduled Encrypted Backups (AES-256-GCM)',
    brandingExportJsonBtn: 'Export JSON',
    brandingImportJsonBtn: 'Import JSON',
    brandingResetBtn: 'Reset Defaults',
    exportDeptCsvBtn: 'Export Dept CSV',
    toastBrandingExported: 'Exported hospital branding JSON profile.',
    toastBrandingImported: 'Imported branding profile into preview. Click Save & Apply Branding to persist.',
    toastBrandingInvalidJson: 'Could not parse branding JSON file.',
    toastBrandingReset: 'Reset form to default OPES navy/teal branding. Click Save & Apply Branding to persist.',
    toastDeptCsvExported: 'Exported local records breakdown by department (CSV).',
    toastDeptCsvEmpty: 'No local records match the current date filter to export.',
    phGateStaffId: 'dr.mensah, lab.nadia, stat.jean, stock.claire, hr.paul',
    phGatePin: 'Enter your PIN',
    phNewStaffId: 'e.g. stat.jean, lab.nadia, stock.claire, print.house',
    phNewStaffName: 'Full Name',
    phNewStaffPin: 'Create local PIN',
    phSignUpFullName: 'e.g. Dr. Marie Ngo / Director Paul',
    phSignUpUsername: 'e.g. dr.marie or dir.paul',
    phSignUpPassword: 'Create password',
    phSignUpPasswordConfirm: 'Repeat password',
    phSignUpPin: 'Optional quick PIN',
    phGateOnlineIdent: 'username or dr.mensah@hospital.org',
    phGateOnlinePwd: 'Enter your password',
    phEdPatientName: 'Surname, Given Name',
    phEdPatientMrn: 'MRN-000000',
    phEdEncounter: 'ENC-2026-001',
    kpiDashForms: 'Bundled Forms · Click to Categorize',
    kpiDashDocs: 'Saved Offline · Ed25519 Signed',
    kpiDashShared: 'Shared Folder · Print & Review',
    kpiDashGrace: '7-Day Verification Window',
    kpiRepTotal: 'Reports, Charts & Certificates',
    kpiRepFinalized: 'Finalized Offline Records',
    kpiRepDrafts: 'Drafts & In Review',
    kpiRepSharedQueue: 'Shared Folder Print Queue',
    collabCommentsTab: 'Comments',
    collabVersionsTab: 'Version History',
    collabLogsTab: 'Audit Logs',
    hidePanelBtn: 'Hide Panel',
    postCommentBtn: 'Post Comment',
    saveScheduleBtn: 'Save Schedule',
    backupNowBtn: 'Backup Now',
    draftSortNewest: 'Sort: Newest Updated',
    draftSortOldest: 'Sort: Oldest Updated',
    draftSortTitleAsc: 'Sort: Title A–Z',
    draftSortTitleDesc: 'Sort: Title Z–A',
    draftSortCreatedNewest: 'Sort: Created Newest',
    draftSortCreatedOldest: 'Sort: Created Oldest',
    draftSortDeptAsc: 'Sort: Department A–Z',
    draftSortDeptDesc: 'Sort: Department Z–A',
    draftSortPatientAsc: 'Sort: Patient / Client A–Z',
    draftSortStatus: 'Sort: Status',
    deptAllCountLabel: 'All {depts} departments [{count}]',
    deptFormsBadgeCount: '{count} forms',
    exportDraftsCsvBtn: 'Export Ledger CSV',
    toastDraftsCsvExported: 'Exported Saved Documents ledger CSV.',
    toastDraftsCsvEmpty: 'No saved documents in the current view to export.',
    backupInspectorHeading: 'Read-Only Backup JSON Inspector',
    backupInspectorSub: 'Inspect a local offline backup file’s record counts and integrity metadata without changing live data',
    inspectBackupBtn: 'Inspect Backup JSON',
    toastBackupInspected: 'Backup JSON inspected (read-only).',
    toastBackupInvalid: 'Could not inspect backup JSON file.',
    phStudioDesc: 'Brief summary shown in the Form Library',
    phObCampus: 'Main Campus',
    phObAdminName: 'Administrator Full Name',
    phQrVerifyInput: 'Scan or paste QR link or Record UID (DOC-…)',
    exportReceiptsCsvBtn: 'Export CSV',
    printDailySummaryBtn: 'Print Daily Summary',
    toastReceiptsCsvExported: 'Receipts ledger exported (CSV)',
    toastReceiptsCsvEmpty: 'No financial documents in the current view to export.',
    toastReceiptsSummaryEmpty: 'No financial documents in the current view to print.',
    confirmDeleteSelectedBtn: 'Confirm Delete',
    draftsDeleteConfirmMsg: 'Permanently delete {count} selected local document(s) from this workstation?',
    toastDraftsDeleted: 'Deleted selected local document(s).',
    auditPillAll: 'All',
    auditPillDoc: 'Documents',
    auditPillAuth: 'Auth & Staff',
    auditPillLan: 'LAN & Shared',
    auditPillSync: 'Sync & License',
    auditPillBackup: 'Backups',
    lanStepHostTitle: 'Workstation Hub Ready',
    lanStepHostDesc: 'Share your IP & 6-digit pairing code with another OPES Desktop PC.',
    lanStepPeersTitle: 'Auto-Discovery',
    lanStepPeersDesc: 'Scanning local Wi-Fi for paired OPES computers…',
    lanStepSecurityTitle: 'Encrypted Sync',
    lanStepSecurityDesc: 'AES-256-GCM + HMAC-SHA256 verified document & Shared Folder sync.',
    lanHostHubLabel: 'This Workstation LAN Hub & 6-Digit Pairing Code',
    aboutPrintDeskCardBtn: 'Print Desk Reference Card',
    quickActionBarLabel: 'Document quick actions',
    quickActionPrint: 'Print',
    quickActionVerifyQr: 'Verify QR',
    quickActionShare: 'Share',
    quickActionClose: 'Dismiss quick actions',
    toastQrVerifiedOk: 'QR verified for {id}: {reason}',
    toastQrVerifiedFail: 'QR check failed for {id}: {reason}',
    toastPrintReady: 'Opening print preview for {id}…',
    quickActionCopyUid: 'Copy UID',
    toastUidCopied: 'Copied ID: {id}',
    toastUidCopyFailed: 'Unable to copy ID',
    gateSaveAccountBtn: 'Save Account & Sign In',
    gateBackToPinBtn: 'Back to Username & PIN sign-in',
    gateSigClearBtn: 'Clear',
    gateCreateStaffBtn: 'Create Staff Account & Sign In',
    gateVerifyMfaBtn: 'Verify MFA & Sign In',
    signOutOnlineBtn: 'Sign Out Online Session',
    quickChipPinned: '★ Pinned Only',
    pinFormTitle: 'Pin favorite form',
    unpinFormTitle: 'Unpin favorite form',
    unpinChipAria: 'Unpin {name}',
    pinnedEmptyTitle: 'No pinned favorite forms yet',
    pinnedEmptyDesc: 'Click the ☆ star icon on any clinical form to pin it here for one-click access.',
    draftCardPreview: 'Preview',
    draftCardOpenReadOnly: 'Open Read-Only',
    draftCardEdit: 'Edit',
    draftCardDuplicate: 'Duplicate',
    draftCardVerifySeal: 'Verify Seal',
    draftCardExportJson: 'Export JSON',
    draftCardDelete: 'Delete',
    draftCardConfirmDelete: 'Confirm Delete',
    draftSharedFromWebTag: 'Shared from Web',
    draftSharedByPrefix: 'Shared by',
    draftSelectedSuffix: 'selected',
    draftsEmptySharedTitle: 'No web-shared documents synced yet',
    draftsEmptySharedDesc: 'When someone shares a form with you or your role on opescdms.com, click "Sync & Verify Online" to bring it onto this workstation.',
    draftsEmptySearchTitle: 'No saved documents match your search',
    draftsEmptyDefaultTitle: 'No saved offline documents yet',
    draftsEmptyDefaultDesc: 'Open any form from the Dashboard or Form Library, fill in clinical details, and click "Save & Sign".',
    draftsToastDuplicated: 'Duplicated {id} into a new unsaved draft.',
    draftsToastExported: 'Exported signed clinical record to {path}',
    draftsToastDeletedSingle: 'Deleted local document {id}.',
    syncStorageHeading: 'Local Storage & Backup Freshness',
    syncStorageSub: 'Live workstation record counts, estimated local footprint, and last offline backup status',
    syncSumTotalLabel: 'Total Local Docs',
    syncSumStatusLabel: 'Draft / Review / Final',
    syncSumPendingLabel: 'Pending Sync',
    syncSumSizeLabel: 'Est. Data Size',
    syncSumLastBackupLabel: 'Last Backup',
    syncBackupFresh: 'Up to date',
    syncBackupStale: 'Backup overdue ({days}d)',
    syncBackupNone: 'No backup recorded',
    aboutShortcutsBtn: 'Keyboard Shortcuts (?)',
    shortcutsModalTitle: 'Keyboard Shortcuts',
    shortcutsModalSub: 'Navigate Pure CDMS Desktop faster from any screen',
    scPalette: 'Open Quick Search & Jump palette',
    scSearch: 'Focus the search box in the current panel',
    scSave: 'Save active document in Editor',
    scPrint: 'Print active document preview',
    scUndo: 'Undo last change in Template Studio',
    scRedo: 'Redo last change in Template Studio',
    scHelp: 'Open or close this keyboard shortcuts guide',
    scEsc: 'Close active modal, popover, or quick-actions bar',
    soundOnLabel: 'Sound: On',
    soundMutedLabel: 'Sound: Muted',
    soundTestBtnLabel: 'Test Chime',
    dashCatModeCategory: 'Categories',
    dashCatModeDept: 'Departments',
    dashCatModeType: 'Doc Types',
    dashCatCloseBtn: 'Close',
    dashViewAllDraftsBtn: 'View All Saved',
    dashOpenLanBtn: 'Open LAN Hub',
    formsRecentClearBtn: 'Clear',
    toastRecentCleared: 'Cleared recently opened forms history',
    formsExportCsvBtn: 'Export CSV',
    toastFormsCsvExported: 'Exported {count} clinical form(s) to CSV',
    toastFormsCsvEmpty: 'No clinical forms currently shown to export.',
    editorDirtyGuardMsg: 'You have unsaved changes in this document. Save before leaving?',
    editorDirtySaveLeaveBtn: 'Save & Leave',
    editorDirtyDiscardLeaveBtn: 'Discard & Leave',
    editorDirtyStayBtn: 'Stay Editing',
    lanExportCsvBtn: 'Export Peers CSV',
    toastLanCsvExported: 'Exported {count} LAN workstation(s) to CSV',
    toastLanCsvEmpty: 'No LAN workstations detected to export.',
    auditPrintReportBtn: 'Print Verification Report',
    toastAuditReportReady: 'Opening Audit Chain Verification Report…',
    lblNewStaffId: 'Username or Staff ID',
    lblNewStaffName: 'Full Name',
    lblNewStaffRole: 'Hospital Role / Department Type',
    lblNewStaffPin: 'Create Local PIN (4+ characters)',
    lblSignUpFullName: 'Full Name *',
    lblSignUpRole: 'Hospital Role *',
    lblSignUpDept: 'Department *',
    lblSignUpUsername: 'Username (@handle) *',
    lblSignUpPassword: 'Password (6+ chars) *',
    lblSignUpPasswordConfirm: 'Confirm Password *',
    lblSignUpPin: 'Quick Shift-Switch PIN (Optional, 4–6 digits)',
    lblSignUpSig: 'Director / Clinician Signature (Optional)',
    lblGateOnlineIdent: 'Username, Staff ID, or Email',
    lblGateMfaCode: 'Authenticator 6-Digit MFA Code',
    dashOpenAuditBtn: 'Trust & Backup',
    reseedFormsBtn: 'Restore Bundled Forms',
    loadMoreFormsBtn: 'Load More Forms',
    quickStampBtn: 'Auto-Stamp',
    moreToolsBtn: 'More Tools ▾',
    moreToolsHideBtn: 'Hide Tools ▴',
    printBlankQuickBtn: 'Print Blank',
    toastQuickStamped: 'Stamped {count} field(s) with today’s date, time & clinician details',
    toastQuickStampNone: 'All date, time, and clinician fields are already filled',
    editorDirectorSignBtn: 'Director Sign & Seal',
    editorCollabToggleBtn: 'Comments & History',
    dashBackupNoneMsg: 'No offline backup recorded yet on this workstation. Create a backup to protect local records.',
    dashBackupStaleMsg: 'Last offline backup was {days} day(s) ago. Back up now to stay protected.',
    dashBackupNowBtn: 'Back Up Now',
    dashBackupDismissBtn: 'Dismiss',
    staffPrintRosterBtn: 'Print Roster',
    toastStaffRosterReady: 'Opening printable Staff Directory Roster…',
    receiptsResetFiltersBtn: 'Reset Filters',
    quickActionDuplicate: 'Duplicate',
    toastDocDuplicated: 'Duplicated {id} into a new unsaved draft.',
    resetFiltersBtn: 'Reset',
    clearInspectorBtn: 'Clear',
    rcpIssueBtn: 'Issue',
    rcpPreviewBtn: 'Preview',
    quickActionExportJson: 'Export JSON',
    toastDocExportedJson: 'Exported {id} JSON to {path}',
    lblEdPatientName: 'Patient Full Name',
    lblEdPatientMrn: 'Medical Record No. (MRN)',
    lblEdPatientDob: 'Date of Birth',
    lblEdEncounter: 'Encounter / Visit No.',
    lblEdStatus: 'Document Status',
    lblBrHeaderLayout: 'Letterhead Layout',
    lblBrPrimaryHex: 'Hospital Primary Color',
    lblBrAccentHex: 'Hospital Accent Color',
    lblBrWatermarkOpacity: 'Watermark Opacity',
    lblBrShowWatermark: 'Show faint hospital watermark crest behind printed & previewed documents',
    lblBrHospitalName: 'Hospital / Facility Name',
    lblBrTagline: 'Tagline / Motto',
    lblBrAddress1: 'Address Line 1',
    lblBrAddress2: 'Address Line 2 / Campus',
    lblBrCityCountry: 'City & Country',
    lblBrPhonePrimary: 'Primary Phone',
    lblBrPhoneEmergency: 'Emergency Hotline',
    lblBrEmail: 'Official Email',
    lblBrWebsite: 'Website',
    lblBrMohLicense: 'Ministry of Health License #',
    lblBrAuthNumber: 'Authorization / Accreditation #',
    lblBrRegionalDel: 'Regional Delegation',
    lblBrHealthDistrict: 'Health District',
    lblBrFooterDisclaimer: 'Document Footer Disclaimer',
    lblBrDirectorName: 'Director Full Name',
    lblBrDirectorTitle: 'Official Director Title',
    rcpFilterAll: 'All',
    rcpFilterReceipt: 'Receipts',
    rcpFilterProforma: 'Proforma',
    rcpFilterQuotation: 'Quotations',
    rcpFilterInvoice: 'Invoices',
    rcpStatusAllLabel: 'All',
    rcpStatusDraftLabel: 'Draft',
    rcpStatusReviewLabel: 'In Review',
    rcpStatusFinalLabel: 'Finalized',
    brLogoClearBtn: 'Reset Default',
    brSealClearBtn: 'Remove Seal',
    brWatermarkClearBtn: 'Remove Watermark',
    brDirSigUseBtn: 'Use Drawn Signature',
    clearPadBtn: 'Clear Pad',
    brDirSigClearBtn: 'Remove Saved',
    lblStudioCode: 'Template Code *',
    lblStudioTitle: 'Document Title *',
    lblStudioDept: 'Department',
    lblStudioDocType: 'Document Type',
    lblStudioPageSize: 'Paper Size / Receipt Shape',
    lblStudioOrientation: 'Orientation',
    lblStudioCategory: 'Category',
    lblStudioBanner: 'Header Banner Subtitle',
    lblStudioFooter: 'Footer Note',
    lblStudioDesc: 'Short Description',
    lblObHospital: 'Hospital or Clinic Name',
    lblObCampus: 'Ward or Campus (optional)',
    lblObAdminName: 'Administrator Name',
    lblObAdminEmail: 'Administrator Email',
    lblObLan: 'Enable local hospital Wi-Fi / LAN discovery, Shared Folder sync & Mobile QR handoff',
    saveFacilityBtn: 'Save Facility Profile',
    lblOnlineIdent: 'Username, Staff ID, or Email',
    lblOnlinePwd: 'Password',
    signInOnlineBtn: 'Sign In to opescdms.com',
    lblOnlineMfa: 'Authenticator 6-Digit MFA Code',
    lblMySigTitle: 'Official Title on Signed Documents',
    lblMySigDept: 'Department',
    lblMySigFile: 'Upload Signature Image (PNG / JPG)',
    lblMySigDraw: 'Draw Signature or Preview Uploaded Signature',
    saveMySigBtn: 'Save My Digital Signature',
    lblLanManualIp: 'Peer IP Address (Private LAN)',
    lblLanManualPort: 'Port',
    lblLanManualCode: '6-Digit Pairing Code',
    syncEndpointHeading: 'Sync Server Endpoint (HTTPS Required)',
    saveServerBtn: 'Save Server',
    lblDirSignName: 'Director / Signatory Full Name',
    lblDirSignRoleTitle: 'Official Title',
    lblDirSignNote: 'Approval Note (Optional)',
    lblDirSignPreview: 'Signature Preview (or upload override image)',
    lblDirSignIncludeSeal: 'Stamp official hospital round seal alongside Director signature',
    dirSignSubmitBtn: 'Apply Official Director Signature & Seal',
    dashCatExplorerSub: 'Browse clinical forms grouped by category, department, or document type',
    dashRecentDocsSub: 'Cryptographically signed in your local workstation database',
    dashDeptDirSub: 'Click any department to open its clinical forms',
    dashLanAddrLabel: 'Workstation Address & Pairing Code',
    docTypeAll: 'All types',
    docTypeForm: 'Clinical Forms',
    docTypeReport: 'Reports',
    docTypeAssessment: 'Assessments',
    docTypeChart: 'Charts & Registers',
    docTypeChecklist: 'Checklists',
    docTypeConsent: 'Consents',
    docTypeCertificate: 'Certificates',
    docTypePrescription: 'Prescriptions',
    docTypeOrder: 'Orders / Requisitions',
    docTypeNote: 'Clinical Notes',
    docTypeDischarge: 'Discharge Summaries',
    stampNone: 'Copy Stamp: None',
    stampOriginal: 'ORIGINAL',
    stampPatientCopy: 'PATIENT COPY',
    stampDuplicate: 'DUPLICATE',
    stampConfidential: 'CONFIDENTIAL',
    stampDraftCopy: 'DRAFT COPY',
    edStatusDraft: 'Draft',
    edStatusInReview: 'In Review',
    edStatusFinalized: 'Finalized',
    secIssuedLedgerSub: 'Recent receipts, proforma invoices, quotations, and statements stored locally on this workstation',
    brLayoutClassic: 'Classic (Logo Left · Document Meta Right)',
    brLayoutCentered: 'Centered Crest (Formal Ministry / Hospital Banner)',
    brLayoutMinimal: 'Minimal Clean Clinical Header',
    brAssetLogoLabel: 'Hospital Logo / Crest',
    brAssetSealLabel: 'Official Round Seal / Stamp',
    brAssetWatermarkLabel: 'Custom Watermark Image',
    brDirSigDrawLabel: 'Upload PNG/JPG or Draw Institutional Director Signature',
    draftsDeptFilterAll: 'All Departments',
    aiLoadDocManualOpt: '— Paste text manually or pick a saved record —',
    aiModePresignCoach: 'Pre-Sign Document Quality & Completeness Coach',
    aiModePlainLang: 'Plain-Language Patient Consent / Discharge Explainer',
    aiModeReferral: 'Clinical Referral & Handoff Auto-Summary',
    aiModePiiScan: 'PII & Patient Privacy Redaction Scan',
    aiModePolicyQa: 'Hospital Policy & Clinical Documentation Q&A',
    syncAutoUpdateHeading: 'Software & Clinical Form Catalog Auto-Updates',
    syncAutoUpdateDesc: 'Signed with Ed25519 · Catalog deltas verified with SHA-256',
    trustAuthorityHeading: 'Workstation Cryptographic Document Trust Authority',
    trustProtectionSummary: 'Every clinical document saved or printed on this workstation is signed with an OS-protected Ed25519 key and embedded in its A4 QR code for instant offline verification.',
    encBackupStatusDefault: 'Automatic encrypted snapshots protect clinical documents, templates, audit logs & seals against power outages.',
    encBackupEvery24: 'Every 24 hours (Daily)',
    encBackupEvery8: 'Every 8 hours (Per Shift)',
    encBackupEvery1: 'Every 1 hour',
    encBackupManualOnly: 'Manual Only',
    paperOptA4: 'A4 (210 × 297 mm)',
    paperOptA5: 'A5 Half-Page',
    paperOptA6: 'A6 Receipt / Slip',
    paperOptLetter: 'US Letter',
    paperOptThermal80: 'Thermal Receipt 80mm',
    paperOptThermal58: 'Thermal Receipt 58mm',
    staffAllRolesOpt: 'All Roles',
    setupChecklistHeading: 'Hospital First-Run Setup Checklist',
    setupChecklistSub: 'Complete each step on every new computer before clinical rollout',
    setupPrintTestA4Btn: 'Print A4 & QR Test',
    setupPrintTest80Btn: 'Print 80mm Test',
    setupPrintVlanChecklistBtn: 'Print IT Port & VLAN Sheet',
    setupStepDone: 'Done',
    setupStepPending: 'Open',
    setupStepFacility: 'Facility & Workstation Profile',
    setupStepBranding: 'Hospital Branding & Seal',
    setupStepStaff: 'Staff PIN Accounts (18 Roles)',
    setupStepPrinter: 'Printer & QR Test Verified',
    setupStepLan: 'LAN Discovery Enabled',
    setupStepBackup: 'First Backup Completed',
    backupMirrorLabel: 'External NAS / USB Mirror Folder',
    backupMirrorNone: 'No external mirror folder configured — snapshots saved locally only.',
    backupMirrorChooseBtn: 'Select Mirror Folder',
    toastIdleLocked: 'Station auto-locked after 10 minutes of inactivity. Sign in with your PIN.',
    toastTestPageReady: 'Opening printable diagnostic test page…',
    allDepartmentsOpt: 'All departments',
    densityCompactOpt: 'Compact',
    densityComfortableOpt: 'Comfortable',
    densitySpaciousOpt: 'Spacious',
    marginNarrowOpt: 'Narrow',
    marginNormalOpt: 'Normal',
    marginWideOpt: 'Wide',
    selectPresetOpt: 'Select preset…',
    orientPortraitOpt: 'Portrait',
    orientLandscapeOpt: 'Landscape',
    setupIdleLockLabel: 'Auto-Lock',
    idleMin5Opt: '5 min',
    idleMin10Opt: '10 min',
    idleMin15Opt: '15 min',
    idleMin30Opt: '30 min',
    idleDisabledOpt: 'Disabled',
    dashMirrorActive: 'Backup Mirror: Active',
    dashMirrorUnset: 'Backup Mirror: Local Only',
    toastIdleTimeoutSaved: 'Workstation idle auto-lock timeout updated.',
    sideCatTypesTab: 'Categories',
    sideCatDeptsTab: 'Departments',
    sideCatReset: 'Reset',
    sideCatPinned: 'Pinned',
    sideCatAllTypes: 'All Categories',
    sideCatAllDepts: 'All Departments',
    sideCatSearchDeptsPh: 'Filter departments…',
    sideCatNoMatch: 'No matching departments.',
    sideCatSortLabel: 'Sort',
    formsSortCreatedDesc: 'Creation Date (Newest)',
    formsSortCreatedAsc: 'Creation Date (Oldest)',
    lanConnectBtn: 'Connect',
    lanSyncNowBtn: 'Sync Now',
    lanRePairBtn: 'Re-Pair',
    lanPairConnectBtn: 'Pair & Connect',
    lanEnterCodePh: 'Enter peer 6-digit code',
    lanShareYourCode: 'Your Code:',
    lanCancelBtn: 'Cancel',
    lanPairedBadge: 'Connected',
    lanPairingRequired: 'Pairing code required',
    lanEnterValidCodeErr: 'Enter the 6-digit pairing code shown on the target computer.',
  },
  fr: {
    tagline: 'Système de Gestion des Documents Cliniques',
    signIn: 'Connexion',
    signInSub:
      'Tous les rôles hospitaliers pris en charge — Médecin, Infirmier, Laboratoire, Statisticien, Stock, RH, Imprimerie, Directeur & Secrétaire.',
    offlinePin: 'Connexion',
    onlineAccount: 'En ligne',
    staffIdLabel: "Nom d'utilisateur, ID ou Email",
    pinLabel: 'Code PIN Local',
    showInput: 'Afficher la saisie',
    hideInput: 'Masquer la saisie',
    createPinPrompt: "Première utilisation ? Créer un nom d'utilisateur et PIN local",
    openOfflineWorkspace: 'Ouvrir l’espace hors ligne',
    importLicense: 'Importer la licence 1 an (.opeslic)',
    authorisedOnly:
      'Personnel hospitalier autorisé uniquement. Chaque document est scellé par Ed25519 et journalisé en SHA-256.',
    navWorkspace: 'Espace Clinique',
    dashboard: 'Tableau de bord',
    formLibrary: 'Bibliothèque de formulaires',
    savedDocuments: 'Documents enregistrés',
    reportsAnalytics: 'Rapports & Statistiques',
    aiAssistant: 'Assistant IA Clinique',
    navHospital: 'Hub LAN & Collaboration',
    sharedFolder: 'Dossier Partagé',
    localNetwork: 'Hub LAN & Collaboration',
    hospitalSetup: 'Hôpital & Rôles',
    syncLicense: 'Synchro & Licence',
    auditBackup: 'Confiance, Audit & Sauvegarde',
    navInfo: 'Informations',
    aboutContact: 'À propos & Contact',
    activeSession: 'Poste & Base Locale',
    sevenDayCheckin: 'Vérification 7 Jours',
    syncOnline: 'Synchroniser en ligne',
    lockWorkstation: 'Verrouiller / Changer',
    clinicalDashboard: 'Tableau de bord clinique',
    dropSharedFile: 'Déposer au Dossier Partagé',
    newDocument: '+ Nouveau document clinique',
    quickLaunchTitle: 'Formulaires cliniques rapides',
    quickLaunchSub: 'Formulaires hospitaliers les plus utilisés, prêts à prévisualiser, remplir ou imprimer hors ligne',
    viewAllForms: 'Tous les formulaires',
    recentOfflineDocs: 'Documents hors ligne récents',
    deptDirectory: 'Répertoire des services',
    lanReadiness: 'Hub LAN & Confiance',
    offlineFormLibrary: 'Bibliothèque de formulaires hors ligne',
    savedOfflineDocs: 'Documents enregistrés hors ligne',
    openMyDeskQueue: 'Ouvrir la file de mon service',
    backToLibrary: 'Retour à la bibliothèque',
    editForm: 'Modifier le formulaire',
    printPreviewA4: 'Aperçu avant impression A4',
    saveAndSign: 'Enregistrer & Sceller',
    continueOnMobile: 'Continuer sur Mobile (QR)',
    sendToShared: 'Envoyer au Dossier Partagé',
    aiCheck: 'Vérification IA',
    verifySeal: 'Vérifier le sceau',
    printA4: 'Imprimer A4',
    printDoc: 'Imprimer',
    exportPdf: 'Exporter PDF',
    exportExcelXlsx: 'Exporter Excel (.xlsx)',
    exportExcelCsv: 'CSV',
    exportJson: 'Exporter JSON',
    assignedToMe: 'Assignés à moi',
    documentStudio: 'Studio de Documents',
    studioHeading: 'Studio Hors Ligne de Documents & Reçus',
    patientDocHeader: 'En-tête Patient & Document',
    runAiHeading: 'Lancer l’Assistant IA Clinique',
    loadSavedDocLabel: 'Charger un document hors ligne enregistré (Optionnel)',
    aiModeLabel: "Mode d'assistance",
    aiLangLabel: 'Langue de sortie (Explication patient)',
    aiDocTitleLabel: 'Titre du document / Contexte',
    aiPromptLabel: 'Texte clinique ou question de politique hospitalière',
    runCloudAi: 'Exécuter l’IA Cloud',
    runOfflineCheck: 'Vérification locale hors ligne',
    lanHeading: 'Collaboration Réseau Local (LAN) & Transfert Mobile QR',
    scanNetwork: 'Scanner le réseau',
    lanAutoSyncLabel:
      'Synchroniser automatiquement les documents cliniques et le Dossier Partagé toutes les 45 s avec les postes appairés du même LAN',
    trustAuditHeading: 'Confiance du poste, Chaîne d’audit & Sauvegarde',
    verifyExternalBtn: 'Vérifier fichier signé (.json)',
    verifyChainBtn: 'Vérifier la chaîne',
    exportBackupBtn: 'Exporter sauvegarde (.json)',
    restoreBackupBtn: 'Restaurer sauvegarde (.json)',
    qrVerifyLabel: 'Vérifier un code QR ou identifiant UID',
    verifyNow: 'Vérifier',
    sendSharedModalTitle: 'Envoyer le PDF clinique au Dossier Partagé',
    closeBtn: 'Fermer',
    confirmSendShared: 'Générer le PDF A4 & Envoyer',
    installUpdateNow: 'Télécharger & Redémarrer',
    dismissBtn: 'Plus tard',
    restoreDraftBtn: 'Restaurer le brouillon',
    discardDraftBtn: 'Ignorer',
    refreshStatsBtn: 'Actualiser',
    printReportSummaryBtn: 'Imprimer le résumé',
    hospitalSetupHeading: 'Configuration Hôpital, Comptes Staff (18 Rôles) & Synchro',
    syncLicenseHeading: 'Synchro en ligne, Mises à jour auto & Licence 1 an',
    importLicenseShort: 'Importer licence .opeslic',
    checkUpdatesBtn: 'Vérifier les mises à jour',
    updateCatalogBtn: 'Mettre à jour le catalogue',
    autoUpdateToggleLabel:
      'Vérifier, télécharger et installer automatiquement les mises à jour signées (et formulaires) en ligne',
    aboutSubtitle: 'OPES CDMS Édition Bureau · Développé par Opes Health Systems',
    aboutVisitSite: 'Visiter le site',
    aboutChatWhatsApp: 'Discuter sur WhatsApp',
    aboutMetricForms: 'Formulaires hors ligne',
    aboutMetricDepts: 'Services',
    aboutMetricRoles: 'Rôles Staff',
    aboutMetricTrust: 'Sceaux numériques',
    aboutLeadershipLabel: 'Direction & Ingénierie',
    aboutLeadRole: 'Développeur Principal & Fondateur · Opes Health Systems',
    aboutContactHeading: 'Contact Direct & Support Hospitalier',
    aboutContactSub:
      'Contactez Opes Health Systems pour le déploiement hospitalier, les licences, les formulaires personnalisés ou le support technique',
    aboutEmailLabel: 'E-mail',
    aboutSendEmail: 'Envoyer un e-mail',
    aboutWebsiteLabel: 'Site web',
    aboutWhatsAppLabel: 'Ligne directe WhatsApp',
    aboutCopyBtn: 'Copier',
    draftFilterAll: 'Tous',
    draftFilterLocal: 'Mes documents',
    draftFilterShared: 'Partagés du Web',
    draftFilterPending: 'En attente de synchro',
    livePreviewBtn: 'Aperçu en direct',
    changeMyPinHeading: 'Modifier mon code PIN',
    updateMyPinBtn: 'Mettre à jour mon PIN',
    resetPinBtn: 'Réinitialiser PIN',
    removeStaffBtn: 'Supprimer',
    drawSignatureBtn: 'Dessiner la signature',
    clearSignatureBtn: 'Effacer',
    subtotalLabel: 'Sous-total',
    customTemplatesHeading: 'Mes modèles personnalisés du Studio',
    bundledOverwriteWarning: 'Ce code correspond à un modèle maître intégré. L’enregistrement le remplacera (utilisez Cloner pour un nouveau code).',
    newTaskArrivedTitle: 'Nouvelle tâche assignée',
    studioSaveOpenBtn: 'Enregistrer & Ouvrir',
    studioSaveBtn: 'Enregistrer',
    studioDeleteBtn: 'Supprimer le modèle',
    studioPresetHeading: 'Partir d’un modèle ou cloner un modèle existant',
    studioPresetA4: 'Formulaire A4 vierge',
    studioPreset80: 'Reçu thermique 80mm',
    studioPreset58: 'Reçu thermique 58mm',
    studioPresetA6: 'Reçu / Coupon A6',
    studioPresetQuote: 'Devis / Estimation',
    studioPresetProforma: 'Facture Proforma',
    studioCloneCopyBtn: 'Cloner',
    studioEditExistingBtn: 'Modifier existant',
    studioPropsHeading: 'Propriétés & Format papier',
    studioSectionsHeading: 'Sections & Champs du formulaire',
    studioAddSectionBtn: '+ Ajouter une section',
    studioPreviewModalTitle: 'Aperçu en direct du Studio',
    sharedSendHeading: 'Envoyer un document avec instructions à un agent ou service',
    sharedDestLabel: 'Destinataire (Service / Bureau)',
    sharedRecipientLabel: 'Destinataire précis (@identifiant, optionnel)',
    sharedTaskLabel: 'Instruction / Tâche',
    sharedPriorityLabel: 'Priorité',
    sharedCopiesLabel: 'Copies',
    sharedPaperLabel: 'Format papier',
    sharedNoteLabel: 'Instructions détaillées (sections à remplir/signer, lieu de remise)',
    staffUsernameLabel: "Nom d'utilisateur / ID",
    staffFullNameLabel: 'Nom complet',
    staffRoleLabel: 'Rôle hospitalier',
    staffPinMinLabel: 'PIN local (4+)',
    addUpdateStaffBtn: 'Ajouter / Mettre à jour',
    currentPinLabel: 'PIN actuel',
    newPinMinLabel: 'Nouveau PIN (4+)',
    uploadSignatureBtn: 'Importer une image',
    signUpTab: 'Inscription',
    receiptsProforma: 'Reçus & Proforma',
    brandingStudio: 'Identité & En-tête',
    signAsDirector: 'Signature Directeur & Cachet',
    historyComments: 'Historique & Commentaires',
    filesReceived: 'Fichiers reçus',
    filesSent: 'Fichiers envoyés',
    pendingDirector: 'En attente Directeur',
    allActivity: 'Toute l’activité',
    clearFilters: 'Réinitialiser',
    quickChipAll: 'Tous',
    quickChipCert: 'Certificats',
    quickChipConsent: 'Consentements',
    quickChipRx: 'Ordonnances',
    quickChipReport: 'Rapports',
    quickChipChart: 'Registres',
    quickChipFinance: 'Reçus & Finance',
    resumeLatestDraft: 'Reprendre le dernier',
    discardAllDrafts: 'Tout effacer',
    fitPageBtn: 'Ajuster',
    pageGuidesBtn: 'Repères A4',
    blankFormBtn: 'Formulaire vierge',
    copyPairingCode: 'Copier le code',
    openFormForQr: 'Ouvrir pour QR',
    receiptsHeading: 'Reçus, Factures Proforma & Devis',
    receiptsSub: 'Émettez hors ligne des reçus thermiques 80mm / 58mm, coupons A6, factures proforma A4, devis et relevés de facturation',
    refreshLedgerBtn: 'Actualiser le registre',
    customReceiptStudioBtn: 'Studio Reçus Personnalisés',
    brandingHeading: 'Identité, Couleurs, Cachet & En-tête de l’Hôpital',
    brandingSub: 'Configurez couleurs, logo, cachet officiel, filigrane, mise en page d’en-tête et signature du Directeur — appliqué à l’identique sur tous les documents',
    pullCloudBtn: 'Récupérer du Cloud',
    pushCloudBtn: 'Envoyer vers le Cloud',
    saveBrandingBtn: 'Enregistrer & Appliquer',
    brandingColorsHeading: 'Couleurs, Mise en page & Filigrane',
    brandingPresetsLabel: 'Thèmes rapides :',
    savedOfflineDocsSub: 'Scellés cryptographiquement en local · Aperçu, édition, vérification, impression, partage ou synchronisation',
    browseFormLibraryBtn: 'Parcourir les formulaires',
    refreshListBtn: 'Actualiser',
    exportSelectedJsonBtn: 'Exporter la sélection JSON',
    markFinalizedBtn: 'Marquer Finalisé',
    deleteSelectedBtn: 'Supprimer la sélection',
    clearSelectionBtn: 'Effacer',
    reportsSub: 'Répartition complète des rapports, registres, certificats, sorties et de l’activité locale du poste',
    exportCsvBtn: 'Exporter CSV',
    trustAuditSub: 'Identité Ed25519, vérification externe de fichiers/QR, journal d’audit SHA-256 et sauvegardes chiffrées hors ligne',
    exportAuditCsvBtn: 'Exporter l’audit CSV',
    aiPresetsLabel: 'Règles locales rapides :',
    aiPresetCompleteness: 'Complétude pré-signature',
    aiPresetPii: 'Contrôle anonymisation PII',
    aiPresetConsent: 'Lisibilité du consentement',
    aiPresetRequired: 'Champs requis vides',
    aiOutputHeading: 'Sortie & Recommandations de l’assistant',
    copyOutputBtn: 'Copier la sortie',
    sharedStatTotalLabel: 'Total fichiers',
    sharedStatPrintLabel: 'À imprimer',
    sharedStatDirectorLabel: 'Attente Directeur',
    sharedStatReturnedLabel: 'Retournés / Livrés',
    diagnosticsHeading: 'Résumé diagnostic du poste (Sans secrets)',
    diagnosticsSub: 'Partagez cet extrait non sensible avec le support Opes Health Systems pour le diagnostic sync ou LAN',
    copyDiagnosticsBtn: 'Copier le diagnostic',
    shortcutsHeading: 'Aide-mémoire des raccourcis clavier',
    shortcutsSub: 'Accélérez l’édition des formulaires cliniques, l’impression A4 et la navigation',
    shortcutSave: 'Enregistrer le document clinique en local (signé Ed25519)',
    shortcutPrint: 'Imprimer le formulaire A4, certificat ou reçu thermique',
    shortcutEscape: 'Fermer la fenêtre modale ou l’aperçu avant impression',
    shortcutNav: 'Naviguer entre les champs, boutons et validations',
    shortcutPalette: 'Ouvrir la recherche rapide (formulaires, documents et panneaux)',
    gateFirstRunHint: 'Première utilisation sur ce poste ? Cliquez sur Inscription ci-dessus pour créer votre compte et PIN.',
    passwordLabel: 'Mot de passe',
    signInOnlineBtn: 'Connexion à opescdms.com',
    signInOnlineHeading: 'Connexion en ligne',
    signInOnlineSub: 'Connectez-vous à opescdms.com pour synchroniser formulaires, rôles et documents signés.',
    quickPaletteBtn: 'Accès rapide · Ctrl+K',
    onboardingBannerTitle: 'Terminer la configuration de ce poste',
    onboardingBannerSub: 'Effectuez ces étapes une seule fois pour appliquer votre en-tête hospitalier à chaque impression.',
    dismissBtn: 'Masquer',
    obStepFacility: 'Profil de l’établissement',
    obStepStaff: 'Comptes PIN du personnel',
    obStepBranding: 'Cachet & couleurs de l’hôpital',
    tileBrowseForms: 'Parcourir 1 560+ formulaires',
    tileBrowseFormsSub: 'Filtrer par service ou type',
    tileIssueReceipt: 'Émettre reçu / proforma',
    tileIssueReceiptSub: '80mm, 58mm, A6 et A4',
    tileSharedFolder: 'Dossier partagé',
    tileSharedFolderSub: 'Imprimer, réviser et retourner',
    tileDocStudio: 'Studio de documents',
    tileDocStudioSub: 'Créer des formulaires sur mesure',
    autosaveSaved: 'Enregistré localement',
    autosaveDirty: 'Modifications non enregistrées…',
    autosaveSaving: 'Sauvegarde auto…',
    autosaveRecovered: 'Brouillon sauvegardé',
    saveAndSignOffline: 'Enregistrer & Signer hors ligne',
    validationReady: 'Prêt à signer',
    validationMissing: 'champ(s) manquant(s)',
    paletteTitle: 'Recherche rapide & Navigation',
    paletteAll: 'Tout',
    palettePanels: 'Panneaux',
    paletteForms: 'Formulaires',
    paletteDocs: 'Documents',
    paletteHint: 'Flèches ↑/↓ pour sélectionner · Entrée pour ouvrir · Échap pour fermer',
    paletteEmpty: 'Aucun panneau, formulaire ou document correspondant.',
    colDocument: 'Document',
    colPatientMrn: 'Patient / N° Dossier',
    colDept: 'Service',
    colSealStatus: 'Sceau / Statut',
    colUpdated: 'Mis à jour',
    colActions: 'Actions',
    colUsernameCollab: '@Utilisateur (Connexion & Partage)',
    colFullName: 'Nom complet',
    colHospitalRole: 'Rôle hospitalier',
    colLastOfflineLogin: 'Dernière connexion locale',
    actPreview: 'Aperçu',
    actEdit: 'Éditer',
    actPrint: 'Imprimer',
    actLoad: 'Charger',
    actConfirm: 'Confirmer ?',
    kpiFormsSub: 'Formulaires intégrés',
    kpiDocsSub: 'Enregistrés hors ligne · Ed25519',
    kpiSharedSub: 'Dossier partagé · Impression & Revue',
    toastSavedTitle: 'Document enregistré',
    toastCopiedTitle: 'Copié',
    toastMissingTitle: 'Champs requis manquants',
    toastOfflineEmptyTitle: 'Aucun document clinique enregistré hors ligne',
    toastOfflineEmptySub: 'Cliquez sur « Éditer » sur un formulaire rapide ci-dessus pour créer et signer votre premier document.',
    toastPrintFailed: 'Impossible d’ouvrir la fenêtre d’impression.',
    toastViewOnly: 'Ce document partagé depuis le Web est en lecture seule.',
    toastNever: 'Jamais',
    pinnedFormsLabel: 'Formulaires favoris épinglés',
    recentFormsLabel: 'Formulaires ouverts récemment',
    saveAndPrintBtn: 'Enregistrer & Imprimer',
    rcpStatValueLabel: 'Valeur totale du registre',
    rcpStatTaxLabel: 'Taxe estimée',
    rcpSettingsLabel: 'Devise & Taxe :',
    rcpTaxRateLabel: 'Taux de taxe (%)',
    rcpApplySettingsBtn: 'Appliquer',
    studioImportJsonBtn: 'Importer JSON',
    studioExportJsonBtn: 'Exporter JSON',
    mobileQrTitle: 'Continuer sur mobile (même Wi-Fi)',
    mobileQrSub: 'Scannez ce code QR avec un téléphone ou une tablette sur le réseau de l’hôpital',
    peerDrawerTitle: 'Ordinateurs hospitaliers connectés (LAN)',
    peerDrawerSub: 'Postes actifs sur le même réseau Wi-Fi ou Ethernet hospitalier',
    peerScanBtn: 'Analyser le réseau',
    peerOpenLanBtn: 'Ouvrir le Hub LAN',
    directorSignTitle: 'Apposer la signature du Directeur & le cachet',
    directorSignSub: 'Ajoute la signature vérifiée du Directeur, le cachet officiel et scelle avec Ed25519',
    fleetLockTitle: 'Approbation administrateur requise',
    fleetLockReason: 'L’administrateur Web de votre hôpital contrôle l’accès à cette installation.',
    fleetLockRefreshBtn: 'Vérifier l’approbation maintenant',
    compactModeBtn: 'Vue compacte',
    compactModeActiveBtn: 'Vue standard',
    batchPrintSelectedBtn: 'Impression groupée',
    undoBtn: 'Annuler',
    redoBtn: 'Rétablir',
    printDensityLabel: 'Densité',
    printMarginsLabel: 'Marges',
    showHeaderLabel: 'En-tête',
    showWatermarkLabel: 'Filigrane',
    showFooterLabel: 'Pied de page',
    fillPresetsLabel: 'Préréglages :',
    applyPresetBtn: 'Appliquer',
    savePresetBtn: 'Enregistrer',
    deletePresetBtn: 'Supprimer',
    presetNamePlaceholder: 'Nom (ex. Bureau Pédiatrie)',
    previewControlsLabel: 'Mise en page :',
    toastBatchPrintEmpty: 'Sélectionnez au moins un document à imprimer.',
    toastPresetSaved: 'Préréglage local enregistré.',
    toastPresetApplied: 'Préréglage appliqué aux champs correspondants.',
    toastPresetDeleted: 'Préréglage supprimé.',
    copyUidBtn: 'Copier UID',
    copyLanIpBtn: 'Copier IP:Port',
    copyLinkBtn: 'Copier le lien',
    lanSub: 'Synchronisez les documents cliniques et le Dossier partagé sur le réseau de l’hôpital et poursuivez vos formulaires sur mobile via le même Wi-Fi',
    lanPairHelpSub: 'Saisissez cette adresse et ce code sur un autre poste OPES Desktop ou scannez le code QR mobile sur le même Wi-Fi hospitalier. Tout le trafic est chiffré en AES-256-GCM + HMAC-SHA256.',
    lanManualHeading: 'Appairage manuel par adresse IP (VLAN hospitaliers)',
    lanPairSyncBtn: 'Appairer & Synchroniser',
    lanDetectedHeading: 'Postes détectés sur ce réseau',
    hospitalSetupSub: 'Configurez l’établissement, les comptes locaux hors ligne (identifiant & PIN) pour les 18 rôles et la synchronisation sur',
    mobileQrLinkLabel: 'Lien réseau local à usage unique (expire dans 20 min)',
    mobileQrExpiresSub: 'Valide uniquement sur le Wi-Fi local de l’hôpital · Aucun internet requis',
    mobileQrSyncNote: 'Les modifications enregistrées sur mobile mettent à jour ce poste immédiatement et sont tracées dans le journal SHA-256.',
    dateFromLabel: 'Du',
    dateToLabel: 'Au',
    applyDateFilterBtn: 'Filtrer',
    clearDateFilterBtn: 'Tout',
    toastCopied: 'Copié dans le presse-papiers',
    quickBackupBtn: 'Sauvegarde JSON',
    aiSubtitle: 'Coaching qualité clinique avec validation humaine, explications patients en langage clair (EN/FR), détection PII et questions de politique',
    aiCloudNote: 'L’IA Cloud se connecte via votre session opescdms.com sécurisée (aucune clé API stockée sur le poste). Conseil uniquement — vérifiez toujours avant signature.',
    downloadTxtBtn: 'Télécharger .txt',
    syncSubtitlePrefix: 'Synchronise avec',
    syncLicStatusLabel: 'Statut de la licence 1 an',
    syncGraceStatusLabel: 'Vérification du compte (7 jours)',
    auditEventsHeading: 'Événements récents du journal d’audit local',
    toastAiEmptyDownload: 'Générez ou collez une réponse avant de télécharger.',
    studioSubtitle: 'Créez des formulaires cliniques, reçus (80mm / 58mm / A6 / A5 / A4), devis et factures proforma — 100 % hors ligne et enregistrés dans votre bibliothèque',
    exportStaffCsvBtn: 'Exporter CSV personnel',
    aboutCopyDiagBtn: 'Copier diagnostic support',
    shortcutSlashSearch: 'Activer la recherche dans le panneau ouvert',
    shortcutStudioUndo: 'Annuler la dernière modification dans Studio',
    shortcutStudioRedo: 'Rétablir la modification dans Studio',
    phDashSearch: 'Rechercher parmi 1 560 formulaires…',
    phReceiptsSearch: 'Rechercher reçus, proforma, patient, UID…',
    phDraftsSearch: 'Rechercher titre, patient, MRN ou UID…',
    phStaffSearch: 'Rechercher par nom, @identifiant ou rôle…',
    phLanPeerSearch: 'Filtrer poste, hôpital ou IP…',
    phAuditSearch: 'Rechercher action, acteur ou hachage…',
    toastStaffExported: 'Annuaire du personnel exporté (sans PIN ni secret)',
    statusAll: 'Tous',
    statusDraft: 'Brouillon',
    statusInReview: 'En révision',
    statusFinalized: 'Finalisé',
    toastPinnedAdded: 'Ajouté aux favoris',
    toastPinnedRemoved: 'Retiré des favoris',
    toastStudioExported: 'Modèle JSON exporté',
    toastStudioImported: 'Modèle JSON chargé dans le Studio',
    toastStudioInvalidJson: 'Fichier modèle JSON invalide',
    formsSortDefault: 'Ordre par défaut',
    formsSortTitleAsc: 'Titre (A–Z)',
    formsSortTitleDesc: 'Titre (Z–A)',
    formsSortCodeAsc: 'Code (A–Z)',
    formsSortDeptAsc: 'Service',
    sharedSubtitle: 'Déposez des fichiers pour l’imprimerie, le directeur, le secrétariat, les RH, le stock ou le laboratoire — synchronisation Wi-Fi locale vérifiée SHA-256',
    sharedAllDestinations: 'Toutes destinations',
    sharedPrintSlipBtn: 'Imprimer bordereau',
    sharedClearCompletedBtn: 'Purger terminés',
    sharedRefreshBtn: 'Actualiser dossier',
    sharedConfirmClearBtn: 'Confirmer purge',
    sharedCancelClearBtn: 'Annuler',
    sharedDropHeading: 'Glissez-déposez un fichier PDF, Word, Excel, Image ou CSV ici',
    sharedDropHint: 'Max 25 Mo · Empreinte SHA-256 automatique & synchronisation LAN locale',
    sharedPickFileBtn: 'Parcourir & déposer dans le Dossier Partagé',
    sharedTabReceived: 'Fichiers reçus',
    sharedTabSent: 'Fichiers envoyés',
    sharedTabDirector: 'Attente Directeur',
    sharedTabAll: 'Toute l’activité',
    sharedPriorityAll: 'Toutes priorités',
    sharedPriorityStat: 'STAT',
    sharedPriorityUrgent: 'Urgent',
    sharedPriorityNormal: 'Normal',
    sharedShowingAll: 'Affichage de tous les fichiers partagés',
    sharedSummaryTpl: '{shown} sur {total} fichier(s) · Vue : {view}',
    sharedEmptySearchTitle: 'Aucun fichier ne correspond à votre recherche ou priorité',
    sharedEmptySearchBody: 'Effacez la recherche ou sélectionnez Toutes priorités.',
    sharedEmptyMineTitle: 'Aucun document assigné à @{user}',
    sharedEmptyMineBody: 'Les documents envoyés à votre @identifiant (ou retournés) apparaîtront ici.',
    sharedEmptyDefaultTitle: 'Aucun document dans cette vue du Dossier Partagé',
    sharedEmptyDefaultBody: 'Glissez-déposez un fichier ci-dessus ou cliquez sur « Envoyer au Dossier Partagé » dans un document.',
    sharedClearConfirmMsg: 'Supprimer {count} fichier(s) terminé(s) de ce poste ? Les fichiers en cours seront conservés.',
    toastSharedCleared: 'Fichier(s) terminé(s) supprimé(s)',
    toastSharedClearNone: 'Aucun fichier terminé à supprimer.',
    toastDispatchSlipEmpty: 'Aucun fichier dans cette vue à imprimer.',
    phFormsSearch: 'Recherche rapide par nom, code ou spécialité…',
    phEditorComment: 'Ajouter une note de révision, consigne de transmission ou avis Directeur…',
    phBrandingDisclaimer: 'Dossier médical confidentiel — Vérifier l’authenticité via le QR code.',
    phAiDocTitle: 'ex. Consentement éclairé chirurgical ou Compte rendu de sortie',
    phAiPrompt: 'Collez vos notes, un consentement ou une question de politique documentaire…',
    phStudioClone: 'Code du modèle à cloner ou modifier (ex. FIN-RCP-80MM-004 ou FIN-QUO-001)',
    phStudioCode: 'ex. CUST-RCP-80-01',
    phStudioTitle: 'ex. Reçu de paiement clinique (80mm)',
    phStudioCategory: 'ex. Reçus & Caisse',
    phStudioBanner: 'ex. Reçu officiel de paiement',
    phStudioFooter: 'ex. Merci pour votre visite dans notre établissement.',
    phSharedRecipient: 'ex. sec.marie ou dir.paul',
    phSharedNote: 'ex. Imprimer 3 exemplaires A4, signer p. 2 et remettre au Directeur',
    phSharedSearch: 'Rechercher fichier, expéditeur, @destinataire, note…',
    skipToMain: 'Aller au contenu principal',
    secCategorizedExplorer: 'Explorateur des modèles par catégorie',
    secQuickIssueFinance: 'Émission rapide de documents financiers',
    secIssuedLedger: 'Registre financier émis',
    secBrandingLetterhead: 'En-tête hospitalier et accréditation',
    secBrandingAssets: 'Logo officiel, cachet rond et filigrane',
    secBrandingDirSig: 'Signature par défaut du Directeur',
    secBrandingLivePreview: 'Aperçu en direct du papier clinique',
    secReportsDocTypes: 'Types de documents du catalogue',
    secReportsLocalDept: 'Dossiers locaux par service',
    secReportsBundled: 'Rapports, certificats et sorties intégrés',
    secSetupFacility: 'Profil de l’établissement et du poste',
    secSetupOnline: 'Connecter un compte en ligne (opescdms.com)',
    secSetupStaff: 'Comptes personnel hors ligne (Identifiant + Rôle + PIN scrypt)',
    secSetupMySig: 'Ma signature numérique personnelle / Directeur',
    secSyncBackups: 'Sauvegardes chiffrées planifiées (AES-256-GCM)',
    brandingExportJsonBtn: 'Exporter JSON',
    brandingImportJsonBtn: 'Importer JSON',
    brandingResetBtn: 'Réinitialiser',
    exportDeptCsvBtn: 'Exporter CSV services',
    toastBrandingExported: 'Profil de marque hospitalière exporté en JSON.',
    toastBrandingImported: 'Profil importé dans l’aperçu. Cliquez sur Enregistrer pour appliquer.',
    toastBrandingInvalidJson: 'Impossible de lire le fichier JSON de marque.',
    toastBrandingReset: 'Formulaire réinitialisé au thème OPES par défaut. Cliquez sur Enregistrer.',
    toastDeptCsvExported: 'Répartition locale par service exportée (CSV).',
    toastDeptCsvEmpty: 'Aucun dossier local ne correspond au filtre de date.',
    phGateStaffId: 'dr.mensah, lab.nadia, stat.jean, stock.claire, hr.paul',
    phGatePin: 'Entrez votre code PIN',
    phNewStaffId: 'ex. stat.jean, lab.nadia, stock.claire, print.house',
    phNewStaffName: 'Nom complet',
    phNewStaffPin: 'Créer un code PIN local',
    phSignUpFullName: 'ex. Dr. Marie Ngo / Directeur Paul',
    phSignUpUsername: 'ex. dr.marie ou dir.paul',
    phSignUpPassword: 'Créer un mot de passe',
    phSignUpPasswordConfirm: 'Répéter le mot de passe',
    phSignUpPin: 'PIN rapide optionnel',
    phGateOnlineIdent: 'identifiant ou dr.mensah@hospital.org',
    phGateOnlinePwd: 'Entrez votre mot de passe',
    phEdPatientName: 'Nom, Prénom',
    phEdPatientMrn: 'MRN-000000',
    phEdEncounter: 'ENC-2026-001',
    kpiDashForms: 'Formulaires intégrés · Cliquer pour trier',
    kpiDashDocs: 'Enregistrés hors ligne · Signés Ed25519',
    kpiDashShared: 'Dossier partagé · Impression & révision',
    kpiDashGrace: 'Fenêtre de vérification (7 jours)',
    kpiRepTotal: 'Rapports, registres & certificats',
    kpiRepFinalized: 'Dossiers hors ligne finalisés',
    kpiRepDrafts: 'Brouillons & en révision',
    kpiRepSharedQueue: 'File d’impression Dossier Partagé',
    collabCommentsTab: 'Commentaires',
    collabVersionsTab: 'Historique des versions',
    collabLogsTab: 'Journal d’audit',
    hidePanelBtn: 'Masquer le panneau',
    postCommentBtn: 'Publier',
    saveScheduleBtn: 'Enregistrer planning',
    backupNowBtn: 'Sauvegarder maintenant',
    draftSortNewest: 'Tri : Plus récents',
    draftSortOldest: 'Tri : Plus anciens',
    draftSortTitleAsc: 'Tri : Titre A–Z',
    draftSortTitleDesc: 'Tri : Titre Z–A',
    draftSortCreatedNewest: 'Tri : Création récente',
    draftSortCreatedOldest: 'Tri : Création ancienne',
    draftSortDeptAsc: 'Tri : Département A–Z',
    draftSortDeptDesc: 'Tri : Département Z–A',
    draftSortPatientAsc: 'Tri : Patient / Client A–Z',
    draftSortStatus: 'Tri : Statut',
    deptAllCountLabel: 'Tous ({depts} dép.) [{count}]',
    deptFormsBadgeCount: '{count} modèles',
    exportDraftsCsvBtn: 'Exporter registre CSV',
    toastDraftsCsvExported: 'Registre des documents enregistrés exporté (CSV).',
    toastDraftsCsvEmpty: 'Aucun document enregistré dans cette vue à exporter.',
    backupInspectorHeading: 'Inspecteur de sauvegarde JSON (lecture seule)',
    backupInspectorSub: 'Vérifiez le contenu et les métadonnées d’une sauvegarde locale sans modifier vos données',
    inspectBackupBtn: 'Inspecter sauvegarde JSON',
    toastBackupInspected: 'Sauvegarde JSON inspectée (lecture seule).',
    toastBackupInvalid: 'Impossible d’inspecter le fichier JSON de sauvegarde.',
    phStudioDesc: 'Bref résumé affiché dans la bibliothèque',
    phObCampus: 'Campus principal',
    phObAdminName: 'Nom complet de l’administrateur',
    phQrVerifyInput: 'Scannez ou collez le lien QR ou UID (DOC-…)',
    exportReceiptsCsvBtn: 'Exporter CSV',
    printDailySummaryBtn: 'Imprimer résumé du jour',
    toastReceiptsCsvExported: 'Registre des reçus exporté (CSV)',
    toastReceiptsCsvEmpty: 'Aucun document financier dans cette vue à exporter.',
    toastReceiptsSummaryEmpty: 'Aucun document financier dans cette vue à imprimer.',
    confirmDeleteSelectedBtn: 'Confirmer suppression',
    draftsDeleteConfirmMsg: 'Supprimer définitivement {count} document(s) local(aux) sélectionné(s) ?',
    toastDraftsDeleted: 'Document(s) local(aux) supprimé(s).',
    auditPillAll: 'Tous',
    auditPillDoc: 'Documents',
    auditPillAuth: 'Auth & Personnel',
    auditPillLan: 'LAN & Partagé',
    auditPillSync: 'Synchro & Licence',
    auditPillBackup: 'Sauvegardes',
    lanStepHostTitle: 'Poste hub prêt',
    lanStepHostDesc: 'Partagez votre IP et code à 6 chiffres avec un autre PC OPES.',
    lanStepPeersTitle: 'Découverte auto',
    lanStepPeersDesc: 'Recherche sur le Wi-Fi local des postes OPES jumelés…',
    lanStepSecurityTitle: 'Synchronisation chiffrée',
    lanStepSecurityDesc: 'Synchronisation AES-256-GCM + HMAC-SHA256 vérifiée.',
    lanHostHubLabel: 'Hub LAN de ce poste & code de jumelage à 6 chiffres',
    aboutPrintDeskCardBtn: 'Imprimer fiche mémo',
    quickActionBarLabel: 'Actions rapides du document',
    quickActionPrint: 'Imprimer',
    quickActionVerifyQr: 'Vérifier QR',
    quickActionShare: 'Partager',
    quickActionClose: 'Fermer les actions rapides',
    toastQrVerifiedOk: 'QR vérifié pour {id} : {reason}',
    toastQrVerifiedFail: 'Vérification QR échouée pour {id} : {reason}',
    toastPrintReady: 'Ouverture de l’aperçu avant impression pour {id}…',
    quickActionCopyUid: 'Copier ID',
    toastUidCopied: 'ID copié : {id}',
    toastUidCopyFailed: 'Impossible de copier l’ID',
    gateSaveAccountBtn: 'Enregistrer et se connecter',
    gateBackToPinBtn: 'Retour à la connexion par PIN',
    gateSigClearBtn: 'Effacer',
    gateCreateStaffBtn: 'Créer le compte et se connecter',
    gateVerifyMfaBtn: 'Vérifier MFA et se connecter',
    signOutOnlineBtn: 'Déconnecter la session en ligne',
    quickChipPinned: '★ Épinglés',
    pinFormTitle: 'Épingler ce formulaire',
    unpinFormTitle: 'Retirer des favoris',
    unpinChipAria: 'Retirer {name} des favoris',
    pinnedEmptyTitle: 'Aucun formulaire favori épinglé',
    pinnedEmptyDesc: 'Cliquez sur l’étoile ☆ d’un formulaire pour l’épingler ici et y accéder en un clic.',
    draftCardPreview: 'Aperçu',
    draftCardOpenReadOnly: 'Lecture seule',
    draftCardEdit: 'Modifier',
    draftCardDuplicate: 'Dupliquer',
    draftCardVerifySeal: 'Vérifier sceau',
    draftCardExportJson: 'Exporter JSON',
    draftCardDelete: 'Supprimer',
    draftCardConfirmDelete: 'Confirmer',
    draftSharedFromWebTag: 'Partagé depuis le Web',
    draftSharedByPrefix: 'Partagé par',
    draftSelectedSuffix: 'sélectionné(s)',
    draftsEmptySharedTitle: 'Aucun document partagé depuis le Web',
    draftsEmptySharedDesc: 'Lorsqu’un collègue partage un formulaire sur opescdms.com, cliquez sur « Synchroniser et vérifier » pour l’importer.',
    draftsEmptySearchTitle: 'Aucun document ne correspond à votre recherche',
    draftsEmptyDefaultTitle: 'Aucun document hors ligne enregistré',
    draftsEmptyDefaultDesc: 'Ouvrez un formulaire depuis le tableau de bord ou la bibliothèque, complétez-le puis cliquez sur « Enregistrer et signer ».',
    draftsToastDuplicated: '{id} dupliqué dans un nouveau brouillon non enregistré.',
    draftsToastExported: 'Dossier clinique signé exporté vers {path}',
    draftsToastDeletedSingle: 'Document local {id} supprimé.',
    syncStorageHeading: 'Stockage local et fraîcheur de sauvegarde',
    syncStorageSub: 'Compteurs locaux en direct, taille estimée et date de la dernière sauvegarde hors ligne',
    syncSumTotalLabel: 'Documents locaux',
    syncSumStatusLabel: 'Brouillon / Revue / Final',
    syncSumPendingLabel: 'En attente de synchro',
    syncSumSizeLabel: 'Taille estimée',
    syncSumLastBackupLabel: 'Dernière sauvegarde',
    syncBackupFresh: 'À jour',
    syncBackupStale: 'Sauvegarde ancienne ({days}j)',
    syncBackupNone: 'Aucune sauvegarde enregistrée',
    aboutShortcutsBtn: 'Raccourcis clavier (?)',
    shortcutsModalTitle: 'Raccourcis clavier',
    shortcutsModalSub: 'Naviguez plus vite dans Pure CDMS Desktop depuis n’importe quel écran',
    scPalette: 'Ouvrir la recherche rapide et navigation',
    scSearch: 'Focus sur le champ de recherche du panneau actif',
    scSave: 'Enregistrer le document actif dans l’éditeur',
    scPrint: 'Imprimer l’aperçu du document actif',
    scUndo: 'Annuler la dernière modification dans Studio',
    scRedo: 'Rétablir la dernière modification dans Studio',
    scHelp: 'Ouvrir ou fermer ce guide des raccourcis',
    scEsc: 'Fermer la fenêtre active ou la barre d’actions rapides',
    soundOnLabel: 'Son : Activé',
    soundMutedLabel: 'Son : Coupé',
    soundTestBtnLabel: 'Tester son',
    dashCatModeCategory: 'Catégories',
    dashCatModeDept: 'Départements',
    dashCatModeType: 'Types',
    dashCatCloseBtn: 'Fermer',
    dashViewAllDraftsBtn: 'Tout voir',
    dashOpenLanBtn: 'Ouvrir hub LAN',
    formsRecentClearBtn: 'Effacer',
    toastRecentCleared: 'Historique des formulaires récents effacé',
    formsExportCsvBtn: 'Exporter CSV',
    toastFormsCsvExported: '{count} formulaire(s) clinique(s) exporté(s) en CSV',
    toastFormsCsvEmpty: 'Aucun formulaire clinique affiché à exporter.',
    editorDirtyGuardMsg: 'Vous avez des modifications non enregistrées. Enregistrer avant de quitter ?',
    editorDirtySaveLeaveBtn: 'Enregistrer et quitter',
    editorDirtyDiscardLeaveBtn: 'Ignorer et quitter',
    editorDirtyStayBtn: 'Continuer l’édition',
    lanExportCsvBtn: 'Exporter postes CSV',
    toastLanCsvExported: '{count} poste(s) LAN exporté(s) en CSV',
    toastLanCsvEmpty: 'Aucun poste LAN détecté à exporter.',
    auditPrintReportBtn: 'Imprimer rapport vérif.',
    toastAuditReportReady: 'Ouverture du rapport de vérification de la chaîne d’audit…',
    lblNewStaffId: 'Nom d’utilisateur ou ID',
    lblNewStaffName: 'Nom complet',
    lblNewStaffRole: 'Rôle hospitalier / Service',
    lblNewStaffPin: 'Créer un PIN local (4+ caractères)',
    lblSignUpFullName: 'Nom complet *',
    lblSignUpRole: 'Rôle hospitalier *',
    lblSignUpDept: 'Département *',
    lblSignUpUsername: 'Nom d’utilisateur (@pseudo) *',
    lblSignUpPassword: 'Mot de passe (6+ car.) *',
    lblSignUpPasswordConfirm: 'Confirmer le mot de passe *',
    lblSignUpPin: 'PIN rapide (Optionnel, 4–6 chiffres)',
    lblSignUpSig: 'Signature Directeur / Clinicien (Optionnel)',
    lblGateOnlineIdent: 'Nom d’utilisateur, ID ou E-mail',
    lblGateMfaCode: 'Code MFA à 6 chiffres',
    dashOpenAuditBtn: 'Confiance & Sauvegarde',
    reseedFormsBtn: 'Restaurer formulaires',
    loadMoreFormsBtn: 'Charger plus',
    quickStampBtn: 'Horodater',
    moreToolsBtn: 'Plus d’outils ▾',
    moreToolsHideBtn: 'Masquer outils ▴',
    printBlankQuickBtn: 'Imprimer vierge',
    toastQuickStamped: '{count} champ(s) complété(s) avec date, heure et clinicien',
    toastQuickStampNone: 'Tous les champs date, heure et clinicien sont déjà remplis',
    editorDirectorSignBtn: 'Signature Directeur',
    editorCollabToggleBtn: 'Commentaires & Hist.',
    dashBackupNoneMsg: 'Aucune sauvegarde hors ligne enregistrée sur ce poste. Créez une sauvegarde pour protéger vos dossiers.',
    dashBackupStaleMsg: 'La dernière sauvegarde date de {days} jour(s). Sauvegardez maintenant.',
    dashBackupNowBtn: 'Sauvegarder',
    dashBackupDismissBtn: 'Masquer',
    staffPrintRosterBtn: 'Imprimer liste',
    toastStaffRosterReady: 'Ouverture de la liste imprimable du personnel…',
    receiptsResetFiltersBtn: 'Réinitialiser',
    quickActionDuplicate: 'Dupliquer',
    toastDocDuplicated: '{id} dupliqué dans un nouveau brouillon non enregistré.',
    resetFiltersBtn: 'Réinitialiser',
    clearInspectorBtn: 'Effacer',
    rcpIssueBtn: 'Émettre',
    rcpPreviewBtn: 'Aperçu',
    quickActionExportJson: 'Exporter JSON',
    toastDocExportedJson: 'JSON de {id} exporté vers {path}',
    lblEdPatientName: 'Nom complet du patient',
    lblEdPatientMrn: 'N° de dossier médical (MRN)',
    lblEdPatientDob: 'Date de naissance',
    lblEdEncounter: 'N° de consultation / visite',
    lblEdStatus: 'Statut du document',
    lblBrHeaderLayout: 'Mise en page de l’en-tête',
    lblBrPrimaryHex: 'Couleur principale de l’hôpital',
    lblBrAccentHex: 'Couleur d’accent de l’hôpital',
    lblBrWatermarkOpacity: 'Opacité du filigrane',
    lblBrShowWatermark: 'Afficher un léger filigrane du blason de l’hôpital derrière les documents imprimés et prévisualisés',
    lblBrHospitalName: 'Nom de l’hôpital / établissement',
    lblBrTagline: 'Slogan / Devise',
    lblBrAddress1: 'Adresse (ligne 1)',
    lblBrAddress2: 'Adresse (ligne 2 / Campus)',
    lblBrCityCountry: 'Ville & Pays',
    lblBrPhonePrimary: 'Téléphone principal',
    lblBrPhoneEmergency: 'Ligne d’urgence',
    lblBrEmail: 'Email officiel',
    lblBrWebsite: 'Site web',
    lblBrMohLicense: 'N° de licence du Ministère de la Santé',
    lblBrAuthNumber: 'N° d’autorisation / accréditation',
    lblBrRegionalDel: 'Délégation régionale',
    lblBrHealthDistrict: 'District de santé',
    lblBrFooterDisclaimer: 'Mention légale de pied de page',
    lblBrDirectorName: 'Nom complet du directeur',
    lblBrDirectorTitle: 'Titre officiel du directeur',
    rcpFilterAll: 'Tous',
    rcpFilterReceipt: 'Reçus',
    rcpFilterProforma: 'Proforma',
    rcpFilterQuotation: 'Devis',
    rcpFilterInvoice: 'Factures',
    rcpStatusAllLabel: 'Tous',
    rcpStatusDraftLabel: 'Brouillon',
    rcpStatusReviewLabel: 'En révision',
    rcpStatusFinalLabel: 'Finalisé',
    brLogoClearBtn: 'Réinitialiser',
    brSealClearBtn: 'Retirer le sceau',
    brWatermarkClearBtn: 'Retirer le filigrane',
    brDirSigUseBtn: 'Utiliser la signature',
    clearPadBtn: 'Effacer',
    brDirSigClearBtn: 'Supprimer',
    lblStudioCode: 'Code du modèle *',
    lblStudioTitle: 'Titre du document *',
    lblStudioDept: 'Département',
    lblStudioDocType: 'Type de document',
    lblStudioPageSize: 'Format papier / reçu',
    lblStudioOrientation: 'Orientation',
    lblStudioCategory: 'Catégorie',
    lblStudioBanner: 'Sous-titre d’en-tête',
    lblStudioFooter: 'Note de pied de page',
    lblStudioDesc: 'Description courte',
    lblObHospital: 'Nom de l’hôpital ou clinique',
    lblObCampus: 'Service ou campus (optionnel)',
    lblObAdminName: 'Nom de l’administrateur',
    lblObAdminEmail: 'Email de l’administrateur',
    lblObLan: 'Activer la découverte Wi-Fi / LAN locale, le Dossier partagé et le transfert QR mobile',
    saveFacilityBtn: 'Enregistrer l’établissement',
    lblOnlineIdent: 'Nom d’utilisateur, ID ou email',
    lblOnlinePwd: 'Mot de passe',
    signInOnlineBtn: 'Connexion à opescdms.com',
    lblOnlineMfa: 'Code MFA à 6 chiffres',
    lblMySigTitle: 'Titre officiel sur les documents signés',
    lblMySigDept: 'Département',
    lblMySigFile: 'Importer une signature (PNG / JPG)',
    lblMySigDraw: 'Dessiner ou prévisualiser la signature',
    saveMySigBtn: 'Enregistrer ma signature',
    lblLanManualIp: 'Adresse IP du pair (LAN privé)',
    lblLanManualPort: 'Port',
    lblLanManualCode: 'Code d’appairage à 6 chiffres',
    syncEndpointHeading: 'Serveur de synchronisation (HTTPS requis)',
    saveServerBtn: 'Enregistrer',
    lblDirSignName: 'Nom complet du directeur / signataire',
    lblDirSignRoleTitle: 'Titre officiel',
    lblDirSignNote: 'Note d’approbation (optionnel)',
    lblDirSignPreview: 'Aperçu de la signature (ou importer une image)',
    lblDirSignIncludeSeal: 'Apposer le sceau officiel rond avec la signature du directeur',
    dirSignSubmitBtn: 'Appliquer signature & sceau du directeur',
    dashCatExplorerSub: 'Parcourez les formulaires cliniques par catégorie, département ou type',
    dashRecentDocsSub: 'Signés cryptographiquement dans la base locale de ce poste',
    dashDeptDirSub: 'Cliquez sur un département pour ouvrir ses formulaires',
    dashLanAddrLabel: 'Adresse du poste & code d’appairage',
    docTypeAll: 'Tous les types',
    docTypeForm: 'Formulaires cliniques',
    docTypeReport: 'Rapports',
    docTypeAssessment: 'Évaluations',
    docTypeChart: 'Tableaux & registres',
    docTypeChecklist: 'Listes de contrôle',
    docTypeConsent: 'Consentements',
    docTypeCertificate: 'Certificats',
    docTypePrescription: 'Ordonnances',
    docTypeOrder: 'Bons / Demandes',
    docTypeNote: 'Notes cliniques',
    docTypeDischarge: 'Comptes rendus de sortie',
    stampNone: 'Tampon : Aucun',
    stampOriginal: 'ORIGINAL',
    stampPatientCopy: 'COPIE PATIENT',
    stampDuplicate: 'DUPLICATA',
    stampConfidential: 'CONFIDENTIEL',
    stampDraftCopy: 'COPIE BROUILLON',
    edStatusDraft: 'Brouillon',
    edStatusInReview: 'En révision',
    edStatusFinalized: 'Finalisé',
    secIssuedLedgerSub: 'Reçus, proformas, devis et factures récents enregistrés localement sur ce poste',
    brLayoutClassic: 'Classique (Logo à gauche · Métadonnées à droite)',
    brLayoutCentered: 'Blason centré (Bannière officielle hôpital / ministère)',
    brLayoutMinimal: 'En-tête clinique minimaliste',
    brAssetLogoLabel: 'Logo / blason de l’hôpital',
    brAssetSealLabel: 'Sceau / tampon officiel rond',
    brAssetWatermarkLabel: 'Image de filigrane personnalisée',
    brDirSigDrawLabel: 'Importer PNG/JPG ou dessiner la signature du directeur',
    draftsDeptFilterAll: 'Tous les dép.',
    aiLoadDocManualOpt: '— Coller du texte ou choisir un document enregistré —',
    aiModePresignCoach: 'Coach qualité & complétude avant signature',
    aiModePlainLang: 'Vulgarisation consentement / sortie patient',
    aiModeReferral: 'Résumé automatique de transfert / référence',
    aiModePiiScan: 'Détection des données personnelles (PII)',
    aiModePolicyQa: 'Questions sur la politique & documentation clinique',
    syncAutoUpdateHeading: 'Mises à jour auto du logiciel & du catalogue clinique',
    syncAutoUpdateDesc: 'Signé avec Ed25519 · Deltas catalogue vérifiés en SHA-256',
    trustAuthorityHeading: 'Autorité cryptographique de confiance du poste',
    trustProtectionSummary: 'Chaque document clinique enregistré ou imprimé sur ce poste est signé par une clé Ed25519 protégée par le système et intégré à son QR code A4 pour vérification hors ligne.',
    encBackupStatusDefault: 'Les sauvegardes chiffrées automatiques protègent vos documents, modèles, journaux d’audit et sceaux.',
    encBackupEvery24: 'Toutes les 24 heures (Quotidien)',
    encBackupEvery8: 'Toutes les 8 heures (Par garde)',
    encBackupEvery1: 'Toutes les heures',
    encBackupManualOnly: 'Manuel uniquement',
    paperOptA4: 'A4 (210 × 297 mm)',
    paperOptA5: 'A5 Demi-page',
    paperOptA6: 'A6 Reçu / Bordereau',
    paperOptLetter: 'Lettre US',
    paperOptThermal80: 'Reçu thermique 80mm',
    paperOptThermal58: 'Reçu thermique 58mm',
    staffAllRolesOpt: 'Tous les rôles',
    setupChecklistHeading: 'Liste de mise en service hospitalière',
    setupChecklistSub: 'Validez chaque étape sur chaque nouvel ordinateur avant déploiement',
    setupPrintTestA4Btn: 'Test A4 & QR',
    setupPrintTest80Btn: 'Test 80mm',
    setupPrintVlanChecklistBtn: 'Fiche ports & VLAN IT',
    setupStepDone: 'Fait',
    setupStepPending: 'Ouvrir',
    setupStepFacility: 'Profil établissement & poste',
    setupStepBranding: 'Identité & sceau de l’hôpital',
    setupStepStaff: 'Comptes PIN personnel (18 rôles)',
    setupStepPrinter: 'Test imprimante & QR validé',
    setupStepLan: 'Découverte LAN activée',
    setupStepBackup: 'Première sauvegarde créée',
    backupMirrorLabel: 'Dossier miroir externe NAS / USB',
    backupMirrorNone: 'Aucun dossier miroir externe — sauvegardes locales uniquement.',
    backupMirrorChooseBtn: 'Choisir un dossier miroir',
    toastIdleLocked: 'Poste verrouillé automatiquement après 10 minutes d’inactivité.',
    toastTestPageReady: 'Ouverture de la page de test imprimable…',
    allDepartmentsOpt: 'Tous les départements',
    densityCompactOpt: 'Compact',
    densityComfortableOpt: 'Confortable',
    densitySpaciousOpt: 'Spacieux',
    marginNarrowOpt: 'Étroites',
    marginNormalOpt: 'Normales',
    marginWideOpt: 'Larges',
    selectPresetOpt: 'Choisir un préréglage…',
    orientPortraitOpt: 'Portrait',
    orientLandscapeOpt: 'Paysage',
    setupIdleLockLabel: 'Verrouillage auto',
    idleMin5Opt: '5 min',
    idleMin10Opt: '10 min',
    idleMin15Opt: '15 min',
    idleMin30Opt: '30 min',
    idleDisabledOpt: 'Désactivé',
    dashMirrorActive: 'Miroir sauvegarde : Actif',
    dashMirrorUnset: 'Miroir sauvegarde : Local seul',
    toastIdleTimeoutSaved: 'Délai de verrouillage automatique mis à jour.',
    sideCatTypesTab: 'Catégories',
    sideCatDeptsTab: 'Départements',
    sideCatReset: 'Réinit.',
    sideCatPinned: 'Épinglés',
    sideCatAllTypes: 'Toutes catégories',
    sideCatAllDepts: 'Tous départements',
    sideCatSearchDeptsPh: 'Filtrer les départements…',
    sideCatNoMatch: 'Aucun département trouvé.',
    sideCatSortLabel: 'Trier',
    formsSortCreatedDesc: 'Date de création (Récent)',
    formsSortCreatedAsc: 'Date de création (Ancien)',
    lanConnectBtn: 'Connecter',
    lanSyncNowBtn: 'Synchroniser',
    lanRePairBtn: 'Réassocier',
    lanPairConnectBtn: 'Associer et connecter',
    lanEnterCodePh: 'Code à 6 chiffres du poste',
    lanShareYourCode: 'Votre code :',
    lanCancelBtn: 'Annuler',
    lanPairedBadge: 'Connecté',
    lanPairingRequired: 'Code d’association requis',
    lanEnterValidCodeErr: 'Saisissez le code à 6 chiffres affiché sur le poste cible.',
  },
};

const DESK_LABELS = {
  PRINTING_HOUSE: 'Printing House',
  DIRECTOR: 'Hospital / Medical Director',
  SECRETARY: 'Executive Secretary',
  HR_OFFICER: 'Human Resources (HR)',
  STOCK_MANAGER: 'Stock / Inventory Stores',
  LABORATORY: 'Laboratory',
  PHARMACIST: 'Pharmacy',
  STATISTICIAN: 'Medical Statistician',
  RECORDS_OFFICER: 'Health Records / Archives',
  FINANCE_BILLING: 'Finance & Billing',
  ALL_DEPARTMENTS: 'All Hospital Departments',
};

const PURPOSE_LABELS = {
  FOR_PRINTING: 'For Printing',
  FOR_REVIEW: 'For Review / Approval',
  FOR_COLLABORATION: 'For Collaboration',
};

const INSTRUCTION_LABELS = {
  PRINT_AND_BRING: 'Print & Bring Copy',
  FILL_AND_RETURN: 'Fill & Send Back',
  SIGN_AND_RETURN: 'Sign & Send Back',
  REVIEW_AND_RETURN: 'Review & Return',
  FOR_PRINTING: 'For Printing',
  PRINT_AND_ARCHIVE: 'Print & Archive',
  FOR_COLLABORATION: 'Collaboration',
};

const INSTRUCTION_LABELS_FR = {
  PRINT_AND_BRING: 'Imprimer & apporter la copie',
  FILL_AND_RETURN: 'Remplir & renvoyer',
  SIGN_AND_RETURN: 'Signer & renvoyer',
  REVIEW_AND_RETURN: 'Vérifier & retourner',
  FOR_PRINTING: 'Pour impression',
  PRINT_AND_ARCHIVE: 'Imprimer & archiver',
  FOR_COLLABORATION: 'Collaboration',
};

function getInstructionLabel(code) {
  if (currentLang === 'fr' && INSTRUCTION_LABELS_FR[code]) return INSTRUCTION_LABELS_FR[code];
  return INSTRUCTION_LABELS[code] || PURPOSE_LABELS[code] || String(code || '');
}

const PAPER_SIZE_CLASS = {
  A4: '',
  A5: 'size-a5',
  A6: 'size-a6',
  LETTER: 'size-letter',
  THERMAL_80: 'size-thermal-80',
  THERMAL_58: 'size-thermal-58',
};

function mapInstructionToPurpose(instr) {
  if (instr === 'PRINT_AND_BRING' || instr === 'FOR_PRINTING' || instr === 'PRINT_AND_ARCHIVE') return 'FOR_PRINTING';
  if (instr === 'FOR_COLLABORATION') return 'FOR_COLLABORATION';
  return 'FOR_REVIEW';
}

function getActiveUsername() {
  if (bootState && bootState.activeStaff) {
    return bootState.activeStaff.username || bootState.activeStaff.staffId || '';
  }
  if (bootState && bootState.signedInEmail) {
    return bootState.signedInEmail;
  }
  return '';
}

function populateStaffDatalist(staffList) {
  const dl = $('sharedStaffDatalist');
  if (!dl) return;
  dl.textContent = '';
  for (const s of staffList || []) {
    const uname = s.username || s.staff_id;
    if (!uname) continue;
    const opt = document.createElement('option');
    opt.value = uname;
    opt.label = (s.full_name || uname) + ' · ' + getRoleLabel(s.role);
    dl.appendChild(opt);
  }
}

async function refreshStaffDatalist() {
  try {
    const staff = await window.opesDesktop.listLocalStaff();
    populateStaffDatalist(staff);
  } catch {
    // non-fatal if staff list cannot be loaded yet
  }
}

function t(key) {
  return (I18N[currentLang] && I18N[currentLang][key]) || I18N.en[key] || key;
}

function getRoleLabel(code) {
  const roles = (bootState && bootState.roles) || [];
  const found = roles.find((r) => r.code === code);
  if (found) return currentLang === 'fr' ? found.labelFr || found.labelEn : found.labelEn;
  return DESK_LABELS[code] || String(code || 'Staff').replace(/_/g, ' ');
}

function populateRoleSelects(roles) {
  const list = Array.isArray(roles) && roles.length ? roles : [];
  for (const id of ['newStaffRole', 'setupStaffRole', 'signUpRole']) {
    const sel = $(id);
    if (!sel) continue;
    const prev = sel.value;
    sel.textContent = '';
    for (const r of list) {
      const opt = document.createElement('option');
      opt.value = r.code;
      opt.textContent = currentLang === 'fr' ? r.labelFr || r.labelEn : r.labelEn;
      sel.appendChild(opt);
    }
    if (prev && list.some((r) => r.code === prev)) {
      sel.value = prev;
    }
  }
  const filterSel = $('staffRoleFilter');
  if (filterSel) {
    const prevFilter = filterSel.value;
    filterSel.textContent = '';
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = currentLang === 'fr' ? 'Tous les rôles' : 'All Roles';
    filterSel.appendChild(allOpt);
    for (const r of list) {
      const opt = document.createElement('option');
      opt.value = r.code;
      opt.textContent = currentLang === 'fr' ? r.labelFr || r.labelEn : r.labelEn;
      filterSel.appendChild(opt);
    }
    if (prevFilter && list.some((r) => r.code === prevFilter)) {
      filterSel.value = prevFilter;
    }
  }
}

function computeLicenseExpiryInfo(license) {
  const lic = license || {};
  const status = String(lic.status || '').toUpperCase();
  const hasDays = typeof lic.daysRemaining === 'number' && Number.isFinite(lic.daysRemaining);
  const days = hasDays ? lic.daysRemaining : null;
  const expiresDate = lic.expiresAt ? String(lic.expiresAt).slice(0, 10) : '';
  if (!status || status === 'MISSING' || status === 'NO_LICENSE' || status === 'UNLICENSED') {
    return {
      tone: 'warn',
      text: 'No 1-year .opeslic license imported yet. Import a signed license file to avoid interruption after the local grace period.',
    };
  }
  if (status === 'EXPIRED' || (days !== null && days <= 0)) {
    return {
      tone: 'danger',
      text: 'License expired' + (expiresDate ? ' on ' + expiresDate : '') + '. Import a renewed .opeslic license file from Opes Health Systems.',
    };
  }
  if (status === 'EXPIRING_SOON' || (days !== null && days <= 30)) {
    return {
      tone: 'warn',
      text: 'License expires soon' + (days !== null ? ' (' + days + ' day(s) remaining)' : '') + (expiresDate ? ' · Expires ' + expiresDate : '') + '. Renew early to keep uninterrupted sync.',
    };
  }
  if (status === 'VALID' || status === 'ACTIVE') {
    return {
      tone: 'ok',
      text: 'License active' + (days !== null ? ' (' + days + ' days remaining)' : '') + (expiresDate ? ' · Valid through ' + expiresDate : '') + '.',
    };
  }
  return {
    tone: 'warn',
    text: lic.message || ('License status: ' + status.replace(/_/g, ' ')),
  };
}

function buildDiagnosticsSnapshot(state) {
  const s = state || {};
  const stats = s.stats || {};
  const lan = s.lan || {};
  const lic = s.license || {};
  const upd = s.updates || {};
  return {
    app: 'OPES CDMS Desktop (Pure CDMS · ADR-007)',
    version: upd.currentVersion || '1.3.0',
    storageEngine: stats.storageEngine || 'Local Database',
    templates: Number(stats.templates || 0),
    departments: Number(stats.departments || 0),
    savedDocuments: Number(stats.documents || 0),
    sharedFiles: Number(stats.sharedFiles || 0),
    licenseStatus: lic.status || 'UNKNOWN',
    licenseDaysRemaining: typeof lic.daysRemaining === 'number' ? lic.daysRemaining : null,
    accountVerified: Boolean(s.syncGrace && s.syncGrace.accountVerified),
    lanEndpoint: lan.localIp && lan.syncPort ? lan.localIp + ':' + lan.syncPort : 'Inactive',
    lanAutoSync: lan.autoSyncEnabled !== false,
    syncEndpoint: (s.config && s.config.syncEndpoint) || '',
    onlineConnected: Boolean(s.signedInEmail),
    generatedAt: new Date().toISOString(),
  };
}

function filterSharedItems(items, query, priority) {
  const list = Array.isArray(items) ? items : [];
  const q = String(query || '').trim().toLowerCase();
  const pr = String(priority || 'ALL').toUpperCase();
  return list.filter((item) => {
    if (pr && pr !== 'ALL' && String(item.priority || 'NORMAL').toUpperCase() !== pr) {
      return false;
    }
    if (!q) return true;
    const hay = [
      item.filename,
      item.from_actor,
      item.to_username,
      item.target_desk,
      item.note,
      item.instruction_type,
      item.status,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

async function copyTextSafe(text) {
  const str = String(text || '');
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(str);
    return true;
  }
  const ta = document.createElement('textarea');
  ta.value = str;
  ta.setAttribute('readonly', 'true');
  ta.className = 'sr-only';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand && document.execCommand('copy');
  document.body.removeChild(ta);
  return Boolean(ok);
}

function applyLanguage(lang) {
  currentLang = lang === 'fr' ? 'fr' : 'en';
  document.documentElement.lang = currentLang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key));
  });
  syncCompactModeButton();
  const sBtn = $('soundToggleBtn');
  if (sBtn) {
    const mutedNow = window.OpesSoundEngine && typeof window.OpesSoundEngine.isMuted === 'function' ? window.OpesSoundEngine.isMuted() : false;
    sBtn.textContent = mutedNow ? t('soundMutedLabel') : t('soundOnLabel');
  }
  document.querySelectorAll('.sidebar .nav-btn').forEach((btn) => {
    const labelSpan = btn.querySelector('.nav-btn-left span');
    const lbl = labelSpan ? labelSpan.textContent.trim() : '';
    if (lbl) {
      btn.setAttribute('title', lbl);
      btn.setAttribute('aria-label', lbl);
    }
  });
  $('gateLangEnBtn').classList.toggle('active', currentLang === 'en');
  $('gateLangFrBtn').classList.toggle('active', currentLang === 'fr');
  $('sideLangEnBtn').classList.toggle('active', currentLang === 'en');
  $('sideLangFrBtn').classList.toggle('active', currentLang === 'fr');
  if (bootState && bootState.roles) {
    populateRoleSelects(bootState.roles);
  }
  if (typeof renderSideCatalogDropdown === 'function') {
    renderSideCatalogDropdown();
  }
}

function showNotice(el, msg, tone) {
  if (!el) return;
  el.textContent = msg;
  const isGate = el.id === 'gateNotice';
  const base = isGate ? 'gate-notice' : 'alert';
  el.className =
    tone === 'warn'
      ? base + ' warn'
      : tone === 'ok'
        ? base + ' ok'
        : tone === 'err'
          ? base + ' err'
          : base;
  el.classList.remove('hidden');
}

function hideNotice(el) {
  if (!el) return;
  el.classList.add('hidden');
}

function updateGateClock() {
  const el = $('gateClock');
  if (!el) return;
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
  const dateStr = now.toLocaleDateString([], {month: 'short', day: 'numeric', year: 'numeric'});
  el.textContent = timeStr + ' · ' + dateStr;
}

function formatBytes(bytes) {
  const b = Number(bytes || 0);
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
  return (b / (1024 * 1024)).toFixed(2) + ' MB';
}

const PANELS = [
  'dashboard',
  'forms',
  'receipts',
  'editor',
  'drafts',
  'reports',
  'studio',
  'ai',
  'shared',
  'setup',
  'branding',
  'lan',
  'sync',
  'audit',
  'about',
];

function announceSr(message) {
  const el = $('srAnnouncer');
  if (!el || !message) return;
  el.textContent = '';
  setTimeout(() => {
    el.textContent = String(message);
  }, 20);
}

function buildLocalDeptBreakdownCsvRows(docs) {
  const buckets = new Map();
  for (const d of Array.isArray(docs) ? docs : []) {
    const dept = String((d && d.department_code) || 'GEN').toUpperCase();
    const st = String((d && d.status) || 'DRAFT').toUpperCase();
    let row = buckets.get(dept);
    if (!row) {
      row = {dept, total: 0, draft: 0, inReview: 0, finalized: 0};
      buckets.set(dept, row);
    }
    row.total += 1;
    if (st === 'FINALIZED') row.finalized += 1;
    else if (st === 'IN_REVIEW') row.inReview += 1;
    else row.draft += 1;
  }
  return Array.from(buckets.values())
    .sort((a, b) => (b.total - a.total) || a.dept.localeCompare(b.dept))
    .map((r) => [r.dept, r.total, r.draft, r.inReview, r.finalized]);
}

function buildDraftsLedgerCsvRows(docs) {
  return (Array.isArray(docs) ? docs : []).map((d) => [
    String((d && d.uid) || ''),
    String((d && d.template_code) || ''),
    String((d && d.title) || ''),
    String((d && d.patient_name) || ''),
    String((d && d.patient_mrn) || ''),
    String((d && d.department_code) || 'GEN'),
    String((d && d.status) || 'DRAFT'),
    String((d && d.updated_at) || ''),
  ]);
}

function inspectBackupJsonSummary(rawObj) {
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    return {valid: false, error: 'Backup JSON root must be an object.', lines: [], stats: null};
  }
  const arrLen = (v) => (Array.isArray(v) ? v.length : 0);
  const data = rawObj.data && typeof rawObj.data === 'object' && !Array.isArray(rawObj.data) ? rawObj.data : rawObj;
  const docsCount = arrLen(data.documents || data.localDocuments || data.savedDocuments);
  const tplsCount = arrLen(data.customTemplates || data.templates);
  const staffCount = arrLen(data.staff || data.staffUsers || data.users);
  const sharedCount = arrLen(data.sharedFolder || data.sharedItems);
  const auditCount = arrLen(data.auditLogs || data.auditEvents || data.audit);
  const hasBranding = Boolean(data.branding && typeof data.branding === 'object');
  const format = String(rawObj.format || rawObj.type || (rawObj.encrypted ? 'encrypted-backup' : 'opes-backup-json'));
  const version = String(rawObj.version || rawObj.appVersion || rawObj.schemaVersion || 'unknown');
  const exportedAt = String(rawObj.exportedAt || rawObj.createdAt || rawObj.timestamp || 'not specified');
  const hasChecksum = Boolean(rawObj.checksum || rawObj.sha256 || rawObj.digest || rawObj.signature);
  const stats = {format, version, exportedAt, docsCount, tplsCount, staffCount, sharedCount, auditCount, hasBranding, hasChecksum};
  const lines = [
    'Format: ' + format + ' · Version: ' + version,
    'Exported At: ' + exportedAt,
    'Saved Documents: ' + docsCount,
    'Templates / Custom: ' + tplsCount,
    'Shared Folder Items: ' + sharedCount,
    'Staff Accounts: ' + staffCount + ' (credentials omitted from preview)',
    'Audit Events: ' + auditCount,
    'Branding Profile Included: ' + (hasBranding ? 'Yes' : 'No'),
    'Integrity Checksum / Signature Field: ' + (hasChecksum ? 'Present' : 'Not present'),
    'Mode: Read-only preview (no live data modified)',
  ];
  return {valid: true, lines, stats};
}

let isEditorDirty = false;
let pendingLeavePanel = null;
let lastAuditVerification = {valid: false, checked: 0, headHash: ''};
let lastRenderedTemplates = [];

function switchPanel(name, bypassDirtyGuard) {
  if (
    !bypassDirtyGuard &&
    name !== 'editor' &&
    activeEditor &&
    isEditorDirty &&
    $('panelEditor') &&
    !$('panelEditor').classList.contains('hidden')
  ) {
    pendingLeavePanel = name;
    const guardBar = $('editorDirtyGuardBar');
    if (guardBar) {
      guardBar.classList.remove('hidden');
      guardBar.scrollIntoView({block: 'nearest', behavior: 'smooth'});
    }
    announceSr(t('editorDirtyGuardMsg'));
    return;
  }
  if (name === 'editor' && $('editorDirtyGuardBar')) {
    $('editorDirtyGuardBar').classList.add('hidden');
    pendingLeavePanel = null;
  }
  for (const p of PANELS) {
    const cap = p.charAt(0).toUpperCase() + p.slice(1);
    const panel = $('panel' + cap);
    const btn = $('tab' + cap + 'Btn');
    if (panel) panel.classList.toggle('hidden', p !== name);
    if (btn) btn.classList.toggle('active', p === name);
  }
  const activeNavBtn = $('tab' + name.charAt(0).toUpperCase() + name.slice(1) + 'Btn');
  if (activeNavBtn) {
    const navLbl = activeNavBtn.getAttribute('aria-label') || name;
    announceSr(navLbl);
  }
  if (name === 'studio') {
    ensureStudioReady();
  }
  if (name === 'receipts') {
    if (window.OpesV110) window.OpesV110.loadReceiptsHub().catch(() => {});
  }
  if (name === 'branding' && window.OpesV110) {
    window.OpesV110.loadBrandingPanel().catch(() => {});
  }
  if (name === 'dashboard') {
    loadDashboard().catch(() => {});
  }
  if (name === 'drafts') {
    loadDrafts().catch((err) => showNotice($('syncBanner'), err.message || 'Could not load saved documents.', 'err'));
  }
  if (name === 'reports') {
    loadReports().catch((err) => showNotice($('syncBanner'), err.message || 'Could not load reports.', 'warn'));
  }
  if (name === 'ai') {
    refreshAiConnectionLabel();
    loadAiSavedDocsDropdown().catch(() => {});
  }
  if (name === 'shared') {
    refreshStaffDatalist();
    loadSharedFolder().catch((err) =>
      showNotice($('syncBanner'), err.message || 'Could not load Shared Folder.', 'warn'),
    );
  }
  if (name === 'lan') {
    refreshPeers().catch((err) => showNotice($('syncBanner'), err.message || 'Could not inspect local network.', 'warn'));
  }
  if (name === 'setup') {
    loadStaffList().catch(() => {});
    if (window.OpesV110) window.OpesV110.loadMySignatureForm().catch(() => {});
  }
  if (name === 'audit') {
    loadAuditTrail().catch((err) => showNotice($('syncBanner'), err.message || 'Could not load audit trail.', 'warn'));
  }
  if (name === 'sync') {
    refreshSyncStorageSummary().catch(() => {});
  }
}

function enterWorkspace(initialPanel) {
  $('loginGateView').classList.add('hidden');
  $('workspaceView').classList.remove('hidden');
  hideNotice($('gateNotice'));
  loadDepartments().catch(() => {});
  loadDashboard().catch(() => {});
  loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value).catch(() => {});
  if (window.OpesV120) {
    window.OpesV120.applyRoleSidebarFocus();
  }
  switchPanel(initialPanel || 'dashboard');
}

function showLoginGate() {
  $('workspaceView').classList.add('hidden');
  $('loginGateView').classList.remove('hidden');
  updateGateClock();
}

function refreshAiConnectionLabel() {
  const el = $('aiConnectionState');
  if (!el) return;
  if (bootState && bootState.signedInEmail) {
    el.textContent = 'Cloud AI Ready · ' + bootState.signedInEmail + ' (' + bootState.config.syncEndpoint + ')';
  } else {
    el.textContent = 'Offline Mode · Sign in online for Cloud AI, or use Offline Local Rule Check';
  }
}

async function loadAiSavedDocsDropdown() {
  const sel = $('aiLoadDocSelect');
  if (!sel) return;
  const prev = sel.value;
  const docs = await window.opesDesktop.listLocalDocuments();
  sel.textContent = '';
  const blank = document.createElement('option');
  blank.value = '';
  blank.textContent = t('aiLoadDocManualOpt') + ' (' + (docs ? docs.length : 0) + ')';
  sel.appendChild(blank);
  for (const d of docs || []) {
    const opt = document.createElement('option');
    opt.value = d.uid;
    opt.textContent =
      d.title +
      ' · ' +
      (d.patient_name || d.uid) +
      ' (' +
      d.department_code +
      ' · ' +
      (d.status || 'DRAFT') +
      ')';
    sel.appendChild(opt);
  }
  if (prev && (docs || []).some((d) => d.uid === prev)) {
    sel.value = prev;
  }
}

let updateBannerDismissed = false;
let draftAutosaveTimer = null;

function getDraftStorageKey(templateCode, uid) {
  return 'opes_draft_v1_' + String(templateCode || 'FORM') + '_' + String(uid || 'NEW');
}

function computeEditorValidationSummary(tpl, formData, headerVals) {
  const hdr = headerVals || {};
  const data = formData || {};
  const missing = [];
  const missingKeys = [];
  if (!String(hdr.patientName || '').trim()) {
    missing.push('Patient Full Name');
    missingKeys.push({key: '__PATIENT_NAME__', label: 'Patient Full Name'});
  }
  if (!String(hdr.patientMrn || '').trim()) {
    missing.push('MRN');
    missingKeys.push({key: '__PATIENT_MRN__', label: 'MRN'});
  }
  const sections = tpl && Array.isArray(tpl.sections) ? tpl.sections : [];
  for (const sec of sections) {
    const fields = sec && Array.isArray(sec.fields) ? sec.fields : [];
    for (const f of fields) {
      if (!f || !f.required || !f.key) continue;
      const val = data[f.key];
      const isEmpty =
        val === undefined ||
        val === null ||
        (typeof val === 'string' && !val.trim()) ||
        (Array.isArray(val) && val.length === 0);
      if (isEmpty) {
        const lbl = f.label || f.key;
        missing.push(lbl);
        missingKeys.push({key: f.key, label: lbl});
      }
    }
  }
  return {
    ready: missing.length === 0,
    missingCount: missing.length,
    missing,
    missingKeys,
  };
}

function getPinnedForms() {
  try {
    const list = JSON.parse(localStorage.getItem('opes_pinned_forms_v1') || '[]');
    return Array.isArray(list) ? list.filter((i) => i && i.code) : [];
  } catch {
    return [];
  }
}

function isFormPinned(code) {
  const target = String(code || '').toUpperCase();
  return getPinnedForms().some((i) => String(i.code || '').toUpperCase() === target);
}

function togglePinnedForm(tpl) {
  if (!tpl || !tpl.code) return false;
  const code = String(tpl.code).toUpperCase();
  let list = getPinnedForms();
  const exists = list.some((i) => String(i.code || '').toUpperCase() === code);
  if (exists) {
    list = list.filter((i) => String(i.code || '').toUpperCase() !== code);
  } else {
    list.unshift({code: tpl.code, title: tpl.title || tpl.code, dept: tpl.department_code || ''});
    list = list.slice(0, 10);
  }
  try {
    localStorage.setItem('opes_pinned_forms_v1', JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
  renderFormsPinAndRecentStrips();
  syncEditorPinButton();
  return !exists;
}

function getRecentForms() {
  try {
    const list = JSON.parse(localStorage.getItem('opes_recent_forms_v1') || '[]');
    return Array.isArray(list) ? list.filter((i) => i && i.code) : [];
  } catch {
    return [];
  }
}

function recordRecentForm(tpl) {
  if (!tpl || !tpl.code) return;
  const code = String(tpl.code).toUpperCase();
  const next = [
    {code: tpl.code, title: tpl.title || tpl.code, dept: tpl.department_code || '', at: new Date().toISOString()},
    ...getRecentForms().filter((i) => String(i.code || '').toUpperCase() !== code),
  ].slice(0, 6);
  try {
    localStorage.setItem('opes_recent_forms_v1', JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  renderFormsPinAndRecentStrips();
}

function syncEditorPinButton() {
  const btn = $('editorPinBtn');
  if (!btn || !activeEditor || !activeEditor.template) return;
  const pinned = isFormPinned(activeEditor.template.code);
  btn.textContent = pinned ? '★' : '☆';
  btn.classList.toggle('is-pinned', pinned);
}

let formsPinnedOnly = false;

function computeLocalStorageSummary(docs, lastBackupIso, nowMs) {
  const list = Array.isArray(docs) ? docs : [];
  let drafts = 0;
  let inReview = 0;
  let finalized = 0;
  let pending = 0;
  let sizeBytes = 0;
  for (const d of list) {
    if (!d) continue;
    const st = String(d.status || 'DRAFT').toUpperCase();
    if (st === 'FINALIZED') finalized += 1;
    else if (st === 'IN_REVIEW') inReview += 1;
    else drafts += 1;
    if (d.sync_state === 'PENDING' && !(Number(d.is_shared) === 1 && d.shared_permission === 'VIEW')) {
      pending += 1;
    }
    try {
      sizeBytes += JSON.stringify(d).length;
    } catch {
      sizeBytes += 256;
    }
  }
  const sizeLabel =
    sizeBytes >= 1024 * 1024
      ? (sizeBytes / (1024 * 1024)).toFixed(2) + ' MB'
      : Math.max(sizeBytes > 0 ? 1 : 0, Math.round(sizeBytes / 1024)) + ' KB';
  let backupStatus = 'none';
  let backupAgeDays = null;
  if (lastBackupIso) {
    const parsed = Date.parse(String(lastBackupIso));
    if (Number.isFinite(parsed)) {
      const refNow = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
      backupAgeDays = Math.max(0, Math.floor((refNow - parsed) / 86400000));
      backupStatus = backupAgeDays <= 7 ? 'fresh' : 'stale';
    }
  }
  return {
    total: list.length,
    drafts,
    inReview,
    finalized,
    pending,
    sizeBytes,
    sizeLabel,
    backupStatus,
    backupAgeDays,
  };
}

function recordLastBackupTimestamp(iso) {
  try {
    localStorage.setItem('opes_last_backup_at', iso || new Date().toISOString());
  } catch {
    // ignore storage errors
  }
}

async function refreshSyncStorageSummary() {
  if (!$('syncStorageSummaryCard')) return;
  let docs = [];
  try {
    docs = await window.opesDesktop.listLocalDocuments();
  } catch {
    docs = [];
  }
  let lastBackupIso = '';
  try {
    lastBackupIso = localStorage.getItem('opes_last_backup_at') || '';
  } catch {
    lastBackupIso = '';
  }
  const s = computeLocalStorageSummary(docs, lastBackupIso, Date.now());
  if ($('syncSumTotalDocs')) $('syncSumTotalDocs').textContent = String(s.total);
  if ($('syncSumByStatus')) $('syncSumByStatus').textContent = s.drafts + ' / ' + s.inReview + ' / ' + s.finalized;
  if ($('syncSumPending')) $('syncSumPending').textContent = String(s.pending);
  if ($('syncSumSizeKb')) $('syncSumSizeKb').textContent = s.sizeLabel;
  if ($('syncSumLastBackup')) {
    $('syncSumLastBackup').textContent = lastBackupIso ? new Date(lastBackupIso).toLocaleDateString() : '—';
  }
  const badge = $('syncSumBackupBadge');
  if (badge) {
    if (s.backupStatus === 'fresh') {
      badge.className = 'backup-freshness-badge is-ok';
      badge.textContent = t('syncBackupFresh');
    } else if (s.backupStatus === 'stale') {
      badge.className = 'backup-freshness-badge is-warn';
      badge.textContent = t('syncBackupStale').replace('{days}', String(s.backupAgeDays));
    } else {
      badge.className = 'backup-freshness-badge is-muted';
      badge.textContent = t('syncBackupNone');
    }
  }
}

async function copyTextSafe(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.className = 'sr-only';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(ta);
  if (!ok) throw new Error('Copy failed');
}

function renderFormsPinAndRecentStrips() {
  const pinStrip = $('formsPinnedStrip');
  const pinRow = $('formsPinnedRow');
  if (pinStrip && pinRow) {
    const pins = getPinnedForms();
    pinRow.textContent = '';
    pinStrip.classList.toggle('hidden', pins.length === 0);
    for (const p of pins) {
      const wrap = document.createElement('span');
      wrap.className = 'pin-chip-wrap';
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'pin-chip-btn';
      chip.textContent = '★ ' + (p.title || p.code);
      chip.title = p.code + (p.dept ? ' · ' + p.dept : '');
      chip.addEventListener('click', () => openFormEditor(p.code, null, 'edit'));
      const unpinBtn = document.createElement('button');
      unpinBtn.type = 'button';
      unpinBtn.className = 'pin-chip-unpin';
      unpinBtn.textContent = '×';
      const lbl = t('unpinChipAria').replace('{name}', p.title || p.code);
      unpinBtn.title = lbl;
      unpinBtn.setAttribute('aria-label', lbl);
      unpinBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePinnedForm({code: p.code, title: p.title || p.code, department_code: p.dept || ''});
        showToast(t('toastPinnedRemoved'), p.title || p.code, 'ok');
        if (formsPinnedOnly) {
          loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value).catch(() => {});
        }
      });
      wrap.appendChild(chip);
      wrap.appendChild(unpinBtn);
      pinRow.appendChild(wrap);
    }
  }
  const recStrip = $('formsRecentStrip');
  const recRow = $('formsRecentRow');
  if (recStrip && recRow) {
    const recs = getRecentForms();
    recRow.textContent = '';
    recStrip.classList.toggle('hidden', recs.length === 0);
    for (const r of recs) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'pin-chip-btn';
      chip.textContent = r.title || r.code;
      chip.title = r.code + (r.dept ? ' · ' + r.dept : '');
      chip.addEventListener('click', () => openFormEditor(r.code, null, 'edit'));
      recRow.appendChild(chip);
    }
  }
}

function validateStudioTemplateJson(rawObj) {
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    return {valid: false, error: 'JSON root must be an object.'};
  }
  const title = String(rawObj.title || '').trim();
  if (!title) {
    return {valid: false, error: 'Template title is required.'};
  }
  if (!Array.isArray(rawObj.sections) || rawObj.sections.length === 0) {
    return {valid: false, error: 'Template must include at least one section.'};
  }
  const cleanSections = [];
  for (let i = 0; i < rawObj.sections.length; i += 1) {
    const s = rawObj.sections[i];
    if (!s || typeof s !== 'object' || !Array.isArray(s.fields)) {
      return {valid: false, error: 'Section ' + (i + 1) + ' must include a fields array.'};
    }
    cleanSections.push({
      id: String(s.id || 'sec-' + (i + 1)),
      title: String(s.title || 'Section ' + (i + 1)),
      columns: Number(s.columns) === 1 ? 1 : 2,
      pageBreakBefore: Boolean(s.pageBreakBefore),
      fields: s.fields.map((f, fi) => ({
        key: String((f && f.key) || 'field_' + (i + 1) + '_' + (fi + 1)).replace(/[^a-zA-Z0-9_-]/g, '_'),
        label: String((f && f.label) || 'Field ' + (fi + 1)),
        type: String((f && f.type) || 'text'),
        required: Boolean(f && f.required),
        span: Number(f && f.span) === 2 ? 2 : 1,
        options: Array.isArray(f && f.options) ? f.options.map(String) : undefined,
        tableHeaders: Array.isArray(f && f.tableHeaders) ? f.tableHeaders.map(String) : undefined,
      })),
    });
  }
  return {
    valid: true,
    template: {
      code: String(rawObj.code || 'IMP-' + Math.floor(1000 + Math.random() * 9000)).toUpperCase(),
      title,
      departmentCode: String(rawObj.departmentCode || rawObj.department_code || 'GEN').toUpperCase(),
      documentType: String(rawObj.documentType || rawObj.document_type || 'FORM').toUpperCase(),
      category: String(rawObj.category || 'Imported Templates'),
      pageSize: String(rawObj.pageSize || rawObj.page_size || 'A4').toUpperCase(),
      orientation: String(rawObj.orientation || 'PORTRAIT').toUpperCase(),
      banner: String(rawObj.banner || title),
      footer: String(rawObj.footer || ''),
      description: String(rawObj.description || ''),
      sections: cleanSections,
    },
  };
}

function sanitizePrintPrefs(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    density: ['compact', 'comfortable', 'spacious'].includes(src.density) ? src.density : 'comfortable',
    margins: ['narrow', 'normal', 'wide'].includes(src.margins) ? src.margins : 'normal',
    showHeader: src.showHeader !== false,
    showWatermark: src.showWatermark !== false,
    showFooter: src.showFooter !== false,
  };
}

function getPrintPrefs() {
  try {
    return sanitizePrintPrefs(JSON.parse(localStorage.getItem('opes_print_prefs_v1') || '{}'));
  } catch {
    return sanitizePrintPrefs({});
  }
}

function applyPrintPrefsToElement(el, prefs) {
  if (!el) return;
  const p = sanitizePrintPrefs(prefs);
  el.classList.remove(
    'sheet-density-compact',
    'sheet-density-comfortable',
    'sheet-density-spacious',
    'sheet-margin-narrow',
    'sheet-margin-normal',
    'sheet-margin-wide',
    'sheet-hide-header',
    'sheet-hide-watermark',
    'sheet-hide-footer',
  );
  el.classList.add('sheet-density-' + p.density, 'sheet-margin-' + p.margins);
  if (!p.showHeader) el.classList.add('sheet-hide-header');
  if (!p.showWatermark) el.classList.add('sheet-hide-watermark');
  if (!p.showFooter) el.classList.add('sheet-hide-footer');
}

function syncPrintPrefsUiAndSheets(prefs) {
  const p = sanitizePrintPrefs(prefs || getPrintPrefs());
  if ($('editorPrintDensitySelect')) $('editorPrintDensitySelect').value = p.density;
  if ($('editorPrintMarginsSelect')) $('editorPrintMarginsSelect').value = p.margins;
  if ($('editorShowHeaderCb')) $('editorShowHeaderCb').checked = p.showHeader;
  if ($('editorShowWatermarkCb')) $('editorShowWatermarkCb').checked = p.showWatermark;
  if ($('editorShowFooterCb')) $('editorShowFooterCb').checked = p.showFooter;
  applyPrintPrefsToElement($('editorPaperSheet'), p);
  applyPrintPrefsToElement($('a4PreviewSheet'), p);
}

function savePrintPrefs(partial) {
  const next = sanitizePrintPrefs(Object.assign({}, getPrintPrefs(), partial || {}));
  try {
    localStorage.setItem('opes_print_prefs_v1', JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('opes-print-prefs-changed', {detail: next}));
  } catch {
    // ignore storage quota errors
  }
  syncPrintPrefsUiAndSheets(next);
  return next;
}

function isCompactModeActive() {
  try {
    return localStorage.getItem('opes_ui_density_v1') === 'compact';
  } catch {
    return false;
  }
}

function syncCompactModeButton() {
  const btn = $('compactModeToggleBtn');
  if (!btn) return;
  const active = document.body.classList.contains('compact-ui');
  btn.classList.toggle('active', active);
  btn.textContent = active ? t('compactModeActiveBtn') : t('compactModeBtn');
}

function applyCompactMode(enabled) {
  document.body.classList.toggle('compact-ui', Boolean(enabled));
  try {
    localStorage.setItem('opes_ui_density_v1', enabled ? 'compact' : 'standard');
  } catch {
    // ignore storage errors
  }
  syncCompactModeButton();
}

function pushStudioHistorySnapshot(history, index, snapshot, maxSteps) {
  const limit = Math.max(2, Number(maxSteps) || 30);
  const base = Array.isArray(history) ? history.slice(0, Math.max(0, index + 1)) : [];
  const cloned = JSON.parse(JSON.stringify(snapshot || []));
  const last = base.length ? JSON.stringify(base[base.length - 1]) : null;
  if (last === JSON.stringify(cloned)) {
    return {history: base, index: base.length - 1};
  }
  base.push(cloned);
  if (base.length > limit) {
    base.splice(0, base.length - limit);
  }
  return {history: base, index: base.length - 1};
}

function resetStudioHistory() {
  studioHistory = [];
  studioHistoryIndex = -1;
  commitStudioHistory();
}

function commitStudioHistory() {
  if (!studioDraft || !Array.isArray(studioDraft.sections)) return;
  const res = pushStudioHistorySnapshot(studioHistory, studioHistoryIndex, studioDraft.sections, 30);
  studioHistory = res.history;
  studioHistoryIndex = res.index;
  syncStudioUndoRedoButtons();
}

function syncStudioUndoRedoButtons() {
  if ($('studioUndoBtn')) $('studioUndoBtn').disabled = studioHistoryIndex <= 0;
  if ($('studioRedoBtn')) $('studioRedoBtn').disabled = studioHistoryIndex < 0 || studioHistoryIndex >= studioHistory.length - 1;
}

function undoStudioChange() {
  if (!studioDraft || studioHistoryIndex <= 0) return;
  studioHistoryIndex -= 1;
  studioDraft.sections = JSON.parse(JSON.stringify(studioHistory[studioHistoryIndex]));
  syncStudioUndoRedoButtons();
  renderStudioSections();
}

function redoStudioChange() {
  if (!studioDraft || studioHistoryIndex >= studioHistory.length - 1) return;
  studioHistoryIndex += 1;
  studioDraft.sections = JSON.parse(JSON.stringify(studioHistory[studioHistoryIndex]));
  syncStudioUndoRedoButtons();
  renderStudioSections();
}

function buildFormFillPreset(name, formData) {
  const cleanName = String(name || '').trim().slice(0, 48);
  if (!cleanName) return null;
  const src = formData && typeof formData === 'object' ? formData : {};
  const fields = {};
  const blockedKeys = /patient_?name|mrn|patient_?dob|dob|birth_?date|encounter/i;
  for (const [k, v] of Object.entries(src)) {
    if (!k || blockedKeys.test(k)) continue;
    if (v === undefined || v === null) continue;
    if (typeof v === 'string' && !v.trim()) continue;
    if (typeof v === 'string' && v.startsWith('data:image/')) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    fields[k] = JSON.parse(JSON.stringify(v));
  }
  return {
    id: 'preset-' + Date.now() + '-' + Math.floor(Math.random() * 900 + 100),
    name: cleanName,
    fields,
    savedAt: new Date().toISOString(),
  };
}

function getFormFillPresets() {
  try {
    const arr = JSON.parse(localStorage.getItem('opes_fill_presets_v1') || '[]');
    return Array.isArray(arr) ? arr.filter((p) => p && p.id && p.name && p.fields) : [];
  } catch {
    return [];
  }
}

function saveFormFillPresets(list) {
  try {
    localStorage.setItem('opes_fill_presets_v1', JSON.stringify(list.slice(0, 30)));
  } catch {
    // ignore storage errors
  }
}

function refreshEditorPresetSelect(selectedId) {
  const sel = $('editorPresetSelect');
  if (!sel) return;
  const list = getFormFillPresets();
  sel.textContent = '';
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = list.length ? 'Select preset (' + list.length + ')…' : 'No saved presets yet';
  sel.appendChild(placeholder);
  for (const p of list) {
    const opt = document.createElement('option');
    opt.value = p.id;
    const count = Object.keys(p.fields || {}).length;
    opt.textContent = p.name + ' (' + count + ')';
    sel.appendChild(opt);
  }
  if (selectedId) sel.value = selectedId;
}

async function runBatchPrintSelectedDocs() {
  return runBatchPrintForUids(Array.from(selectedDraftUids));
}

async function runBatchPrintForUids(rawUids) {
  const uids = Array.isArray(rawUids) ? rawUids.filter(Boolean) : [];
  if (!uids.length) {
    showNotice($('syncBanner'), t('toastBatchPrintEmpty'), 'warn');
    return;
  }
  const container = $('batchPrintContainer');
  if (!container) return;
  container.textContent = '';
  const branding = (bootState && bootState.branding) || {};
  const prefs = getPrintPrefs();
  let built = 0;

  for (const uid of uids) {
    try {
      const doc = await window.opesDesktop.getLocalDocument(uid);
      if (!doc) continue;
      let tpl = null;
      try {
        tpl = await window.opesDesktop.getTemplate(doc.template_code);
      } catch {
        tpl = null;
      }
      const sheet = document.createElement('section');
      sheet.className = 'batch-print-sheet paper-sheet';
      applyPrintPrefsToElement(sheet, prefs);
      if (window.OpesPaperEngine) {
        window.OpesPaperEngine.applyBrandingTheme(sheet, branding);
        if (prefs.showWatermark) {
          const wm = window.OpesPaperEngine.buildWatermarkElement(branding);
          if (wm) sheet.appendChild(wm);
        }
        if (prefs.showHeader) {
          const lh = window.OpesPaperEngine.buildBrandedLetterhead(branding, {
            templateCode: doc.template_code || 'DOC',
            version: String(doc.version_number || 1),
            departmentCode: doc.department_code || 'GEN',
            uid: doc.uid || '',
            status: doc.status || 'DRAFT',
            copyStamp: 'ORIGINAL',
          });
          sheet.appendChild(lh);
        }
      }

      const banner = document.createElement('div');
      banner.className = 'batch-doc-banner';
      const bTitle = document.createElement('span');
      bTitle.textContent = doc.title || (tpl && tpl.title) || doc.template_code || 'Clinical Document';
      const bCode = document.createElement('span');
      bCode.textContent = doc.template_code || doc.uid || '';
      banner.appendChild(bTitle);
      banner.appendChild(bCode);
      sheet.appendChild(banner);

      const meta = document.createElement('div');
      meta.className = 'batch-meta-grid';
      const addMeta = (lbl, val) => {
        const d = document.createElement('div');
        const l = document.createElement('div');
        l.className = 'batch-field-label';
        l.textContent = lbl;
        const v = document.createElement('div');
        v.textContent = val || '—';
        d.appendChild(l);
        d.appendChild(v);
        meta.appendChild(d);
      };
      addMeta('Patient', doc.patient_name);
      addMeta('MRN', doc.patient_mrn);
      addMeta('Status', doc.status || 'DRAFT');
      addMeta('Encounter', doc.encounter_number);
      addMeta('DOB', doc.patient_dob);
      addMeta('Document UID', doc.uid);
      sheet.appendChild(meta);

      const fd = doc.formData && typeof doc.formData === 'object' ? doc.formData : {};
      const fieldLabelMap = {};
      if (tpl) {
        for (const sec of getFormSections(tpl)) {
          for (const f of (sec && sec.fields) || []) {
            if (f && f.key) fieldLabelMap[f.key] = f.label || f.key;
          }
        }
      }
      const grid = document.createElement('div');
      grid.className = 'batch-fields-grid';
      for (const [fk, fv] of Object.entries(fd)) {
        if (fv === undefined || fv === null || fv === '') continue;
        if (typeof fv === 'string' && fv.startsWith('data:image/')) continue;
        const cell = document.createElement('div');
        cell.className = 'batch-field-cell';
        const lbl = document.createElement('div');
        lbl.className = 'batch-field-label';
        lbl.textContent = fieldLabelMap[fk] || fk.replace(/_/g, ' ');
        const val = document.createElement('div');
        val.textContent = Array.isArray(fv) ? fv.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(', ') : String(fv);
        cell.appendChild(lbl);
        cell.appendChild(val);
        grid.appendChild(cell);
      }
      if (grid.children.length > 0) sheet.appendChild(grid);

      if (prefs.showFooter) {
        const ft = document.createElement('div');
        ft.className = 'a4-footer';
        const fLeft = document.createElement('span');
        fLeft.textContent = branding.footerDisclaimer || 'OPES CDMS · Locally Sealed Clinical Document';
        const fRight = document.createElement('span');
        fRight.textContent = (built + 1) + ' / ' + uids.length;
        ft.appendChild(fLeft);
        ft.appendChild(fRight);
        sheet.appendChild(ft);
      }
      container.appendChild(sheet);
      built += 1;
    } catch {
      // skip unreadable document
    }
  }

  if (!built) {
    showNotice($('syncBanner'), t('toastBatchPrintEmpty'), 'warn');
    return;
  }

  const cleanup = () => {
    document.body.classList.remove('is-batch-printing');
    container.textContent = '';
    window.removeEventListener('afterprint', cleanup);
  };
  document.body.classList.add('is-batch-printing');
  window.addEventListener('afterprint', cleanup);
  await waitPaintFrames();
  try {
    await window.opesDesktop.printView({landscape: false});
  } catch {
    window.print();
  }
  setTimeout(cleanup, 2500);
}

function filterQuickPaletteItems(items, query, category) {
  const list = Array.isArray(items) ? items : [];
  const q = String(query || '').trim().toLowerCase();
  const cat = String(category || 'ALL').toUpperCase();
  return list.filter((item) => {
    if (cat && cat !== 'ALL' && String(item.kind || '').toUpperCase() !== cat) {
      return false;
    }
    if (!q) return true;
    const hay = [item.title, item.sub, item.code, item.kind].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  });
}

function filterDocsByDateRange(docs, fromIso, toIso) {
  const list = Array.isArray(docs) ? docs : [];
  const fromMs = fromIso ? Date.parse(String(fromIso).slice(0, 10) + 'T00:00:00.000Z') : NaN;
  const toMs = toIso ? Date.parse(String(toIso).slice(0, 10) + 'T23:59:59.999Z') : NaN;
  if (!Number.isFinite(fromMs) && !Number.isFinite(toMs)) return list;
  return list.filter((d) => {
    const raw = d && (d.updated_at || d.created_at || d.signed_at);
    const ts = raw ? Date.parse(String(raw)) : NaN;
    if (!Number.isFinite(ts)) return false;
    if (Number.isFinite(fromMs) && ts < fromMs) return false;
    if (Number.isFinite(toMs) && ts > toMs) return false;
    return true;
  });
}

function filterLanPeers(peers, query) {
  const list = Array.isArray(peers) ? peers : [];
  const q = String(query || '').trim().toLowerCase();
  if (!q) return list;
  return list.filter((p) => {
    const hay = [p && p.deviceName, p && p.hospitalName, p && p.address, p && p.syncPort].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  });
}

let lastLanPeers = [];
let lastAuditEvents = [];
let activeAuditTypeFilter = 'ALL';
let lastStaffRows = [];

function buildSafeStaffCsvRows(staffList) {
  const list = Array.isArray(staffList) ? staffList : [];
  return list.map((s) => [
    String((s && s.username) || (s && s.staff_id) || ''),
    String((s && s.full_name) || ''),
    String((s && s.role) || ''),
    String((s && s.department) || ''),
    String((s && s.last_login_at) || ''),
  ]);
}

function computeTextStats(text) {
  const s = String(text || '').trim();
  if (!s) return {words: 0, chars: 0};
  return {
    words: s.split(/\s+/).filter(Boolean).length,
    chars: s.length,
  };
}

function classifyAuditAction(action) {
  const a = String(action || '').toUpperCase();
  if (/BACKUP|RESTORE|SNAPSHOT/.test(a)) return 'BACKUP';
  if (/LAN|PEER|SHARED|MOBILE_QR/.test(a)) return 'LAN';
  if (/SYNC|LICENSE|UPDATE|FLEET/.test(a)) return 'SYNC';
  if (/AUTH|LOGIN|PIN|STAFF|ROLE|LOGOUT|LOCK/.test(a)) return 'AUTH';
  return 'DOC';
}

function filterAuditEvents(events, query, category) {
  const list = Array.isArray(events) ? events : [];
  const q = String(query || '').trim().toLowerCase();
  const cat = String(category || 'ALL').toUpperCase();
  return list.filter((ev) => {
    if (cat && cat !== 'ALL' && classifyAuditAction(ev && ev.action) !== cat) return false;
    if (!q) return true;
    const hay = [ev && ev.id, ev && ev.action, ev && ev.actor_email, ev && ev.entry_hash]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

function updateAiOutputStats() {
  const el = $('aiOutputStats');
  const box = $('aiOutputBox');
  if (!el || !box) return;
  const st = computeTextStats(box.textContent || '');
  el.textContent = st.words + (st.words === 1 ? ' word · ' : ' words · ') + st.chars + ' chars';
}

function updateDashboardStorageFootprint(state) {
  const el = $('dashStorageFootprint');
  if (!el) return;
  let bytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i) || '';
      const v = localStorage.getItem(k) || '';
      bytes += (k.length + v.length) * 2;
    }
  } catch {
    bytes = 0;
  }
  const kb = (bytes / 1024).toFixed(1);
  const docs = Number((state && state.stats && state.stats.documents) || 0);
  const engine = (state && state.stats && state.stats.storageEngine) || 'Local SQLite';
  el.textContent =
    'Local Engine: ' + engine + ' · ' + docs.toLocaleString() + ' saved record(s) · Browser prefs/cache: ' + kb + ' KB';
}

function renderAuditEventsTable() {
  const wrap = $('auditTableWrap');
  if (!wrap) return;
  wrap.textContent = '';
  const query = ($('auditSearchInput') && $('auditSearchInput').value) || '';
  const filtered = filterAuditEvents(lastAuditEvents, query, activeAuditTypeFilter);
  if ($('auditMatchCount')) {
    $('auditMatchCount').textContent = filtered.length + (filtered.length === 1 ? ' event' : ' events');
  }
  if (!filtered.length) {
    const p = document.createElement('div');
    p.className = 'row-sub';
    p.textContent = lastAuditEvents.length ? 'No audit events match this filter.' : 'No audit events recorded yet.';
    wrap.appendChild(p);
    return;
  }
  const table = document.createElement('table');
  table.className = 'data-table';
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  for (const h of ['#', 'Time', 'Action', 'Actor', 'Hash']) {
    const th = document.createElement('th');
    th.textContent = h;
    hr.appendChild(th);
  }
  thead.appendChild(hr);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const ev of filtered) {
    const tr = document.createElement('tr');
    const c1 = document.createElement('td');
    c1.textContent = String(ev.id);
    const c2 = document.createElement('td');
    c2.textContent = ev.created_at ? new Date(ev.created_at).toLocaleString() : '—';
    const c3 = document.createElement('td');
    c3.className = 'text-navy';
    c3.textContent = ev.action;
    const c4 = document.createElement('td');
    c4.textContent = ev.actor_email;
    const c5 = document.createElement('td');
    c5.textContent = String(ev.entry_hash || '').slice(0, 14) + '…';
    tr.appendChild(c1);
    tr.appendChild(c2);
    tr.appendChild(c3);
    tr.appendChild(c4);
    tr.appendChild(c5);
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  wrap.appendChild(table);
}

function setEditorAutosaveState(stateKey, timeText) {
  if (stateKey === 'dirty') {
    isEditorDirty = true;
  } else if (stateKey === 'saved' || stateKey === 'recovered') {
    isEditorDirty = false;
    if ($('editorDirtyGuardBar')) $('editorDirtyGuardBar').classList.add('hidden');
  }
  const pill = $('editorAutosavePill');
  if (!pill) return;
  if (stateKey === 'dirty') {
    pill.className = 'status-tag warn';
    pill.textContent = t('autosaveDirty');
  } else if (stateKey === 'saving') {
    pill.className = 'status-tag info';
    pill.textContent = t('autosaveSaving');
  } else if (stateKey === 'recovered') {
    pill.className = 'status-tag ok';
    pill.textContent = t('autosaveRecovered') + (timeText ? ' · ' + timeText : '');
  } else {
    pill.className = 'status-tag ok';
    pill.textContent = t('autosaveSaved') + (timeText ? ' · ' + timeText : '');
  }
}

function buildSafeLanPeersCsvRows(peers) {
  const list = Array.isArray(peers) ? peers : [];
  return list.map((p) => [
    String((p && (p.deviceName || p.name)) || ''),
    String((p && (p.hospitalName || p.hospital)) || ''),
    String((p && (p.ip || p.address)) || ''),
    String((p && (p.port || p.syncPort)) || ''),
    p && p.paired ? 'PAIRED' : 'DISCOVERED',
    String((p && p.lastSeen) || ''),
  ]);
}

function buildFormsCatalogCsvRows(templates) {
  const list = Array.isArray(templates) ? templates : [];
  return list.map((tpl) => [
    String((tpl && tpl.code) || ''),
    String((tpl && tpl.title) || ''),
    String((tpl && tpl.department_code) || ''),
    String((tpl && tpl.document_type) || ''),
    String((tpl && tpl.category) || ''),
    String((tpl && tpl.current_version) || '1'),
  ]);
}

async function printAuditVerificationReport() {
  const container = $('batchPrintContainer');
  if (!container) return;
  showNotice($('syncBanner'), t('toastAuditReportReady'), 'ok');
  const branding = (bootState && bootState.branding) || {};
  const deviceId = (bootState && bootState.deviceFingerprint) || '—';
  const v = lastAuditVerification || {valid: false, checked: 0, headHash: ''};
  const query = ($('auditSearchInput') && $('auditSearchInput').value) || '';
  const events = filterAuditEvents(lastAuditEvents, query, activeAuditTypeFilter).slice(0, 120);

  container.textContent = '';
  const sheet = document.createElement('section');
  sheet.className = 'batch-print-sheet paper-sheet audit-report-sheet';
  const h = document.createElement('h1');
  h.textContent = 'SHA-256 Audit Chain Verification Report';
  sheet.appendChild(h);
  const sub = document.createElement('div');
  sub.className = 'row-sub';
  sub.textContent = (branding.facilityName || 'OPES CDMS Desktop Workstation') + ' · Generated ' + new Date().toLocaleString();
  sheet.appendChild(sub);

  const meta = document.createElement('div');
  meta.className = 'audit-report-meta';
  const addMeta = (k, val) => {
    const cell = document.createElement('div');
    const lbl = document.createElement('strong');
    lbl.textContent = k + ': ';
    const sp = document.createElement('span');
    sp.textContent = val;
    cell.appendChild(lbl);
    cell.appendChild(sp);
    meta.appendChild(cell);
  };
  addMeta('Chain Status', v.valid ? 'VERIFIED INTACT' : 'DISCREPANCY DETECTED');
  addMeta('Events Checked', String(v.checked || lastAuditEvents.length));
  addMeta('Workstation ID', String(deviceId));
  addMeta('Head Hash', String(v.headHash || '—').slice(0, 32));
  sheet.appendChild(meta);

  const table = document.createElement('table');
  table.className = 'audit-report-table';
  const thead = document.createElement('thead');
  const htr = document.createElement('tr');
  for (const col of ['#', 'Timestamp', 'Action', 'Actor', 'Entry Hash']) {
    const th = document.createElement('th');
    th.textContent = col;
    htr.appendChild(th);
  }
  thead.appendChild(htr);
  table.appendChild(thead);
  const tbody = document.createElement('tbody');
  for (const ev of events) {
    const tr = document.createElement('tr');
    for (const val of [
      String(ev.id),
      ev.created_at ? new Date(ev.created_at).toLocaleString() : '—',
      String(ev.action || ''),
      String(ev.actor_email || ''),
      String(ev.entry_hash || '').slice(0, 20) + '…',
    ]) {
      const td = document.createElement('td');
      td.textContent = val;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  sheet.appendChild(table);
  container.appendChild(sheet);

  const cleanup = () => {
    document.body.classList.remove('is-batch-printing');
    container.textContent = '';
    window.removeEventListener('afterprint', cleanup);
  };
  document.body.classList.add('is-batch-printing');
  window.addEventListener('afterprint', cleanup);
  await waitPaintFrames();
  try {
    await window.opesDesktop.printView({landscape: false});
  } catch {
    window.print();
  }
  setTimeout(cleanup, 2500);
}

function refreshEditorValidationBadge(showJumpChips) {
  const badge = $('editorValidationBadge');
  const jumpList = $('editorMissingJumpList');
  const progressPill = $('editorFillProgressPill');
  if (!badge || !activeEditor) return;
  const sections = getFormSections(activeEditor.template);
  const tplWithSections = {sections};
  if (progressPill) {
    let totalFields = 0;
    let filledFields = 0;
    const headerVals = [
      $('edPatientName') ? $('edPatientName').value.trim() : '',
      $('edPatientMrn') ? $('edPatientMrn').value.trim() : '',
      $('edPatientDob') ? $('edPatientDob').value.trim() : '',
      $('edEncounter') ? $('edEncounter').value.trim() : '',
    ];
    totalFields += headerVals.length;
    filledFields += headerVals.filter(Boolean).length;
    for (const sec of sections) {
      for (const f of (sec && sec.fields) || []) {
        if (!f || !f.key || f.type === 'section_note' || f.type === 'divider') continue;
        totalFields += 1;
        const v = activeEditor.formData ? activeEditor.formData[f.key] : '';
        if (Array.isArray(v) ? v.length > 0 : typeof v === 'boolean' ? v : String(v ?? '').trim().length > 0) {
          filledFields += 1;
        }
      }
    }
    const pct = totalFields > 0 ? Math.round((filledFields / totalFields) * 100) : 0;
    progressPill.textContent = filledFields + ' / ' + totalFields + ' (' + pct + '%)';
  }
  const summary = computeEditorValidationSummary(tplWithSections, activeEditor.formData, {
    patientName: $('edPatientName') ? $('edPatientName').value : '',
    patientMrn: $('edPatientMrn') ? $('edPatientMrn').value : '',
  });
  if (summary.ready) {
    badge.className = 'editor-val-badge is-ok';
    badge.textContent = t('validationReady');
    badge.title = t('validationReady');
    if (jumpList) {
      jumpList.textContent = '';
      jumpList.classList.add('hidden');
    }
  } else {
    badge.className = 'editor-val-badge is-warn';
    badge.textContent = summary.missingCount + ' ' + t('validationMissing');
    badge.title = summary.missing.slice(0, 6).join(', ');
    if (jumpList && (showJumpChips || !jumpList.classList.contains('hidden'))) {
      jumpList.textContent = '';
      for (const mk of (summary.missingKeys || []).slice(0, 8)) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'missing-jump-chip';
        chip.textContent = '→ ' + mk.label;
        chip.addEventListener('click', () => {
          let targetEl = null;
          if (mk.key === '__PATIENT_NAME__') targetEl = $('edPatientName');
          else if (mk.key === '__PATIENT_MRN__') targetEl = $('edPatientMrn');
          else targetEl = document.querySelector(`[data-field-key="${mk.key}"]`);
          if (targetEl) {
            targetEl.scrollIntoView({behavior: 'smooth', block: 'center'});
            targetEl.focus();
          }
        });
        jumpList.appendChild(chip);
      }
      jumpList.classList.remove('hidden');
    }
  }
}

function quickStampActiveForm() {
  if (!activeEditor || !activeEditor.template) return 0;
  const now = new Date();
  const isoDate = now.toISOString().slice(0, 10);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const timeStr = hh + ':' + mm;
  const staff = bootState && bootState.activeStaff;
  const staffName =
    (staff && (staff.fullName || staff.full_name || staff.username || staff.staffId)) ||
    (bootState && bootState.signedInEmail) ||
    'Attending Clinician';
  const staffRole = (staff && staff.role) || '';
  let stamped = 0;

  // Stamp Visit / Encounter No. if empty
  const encInput = $('edEncounter');
  if (encInput && !encInput.disabled && !encInput.value.trim()) {
    const suffix = String(Math.floor(1000 + Math.random() * 9000));
    encInput.value = 'ENC-' + isoDate.replace(/-/g, '') + '-' + suffix;
    stamped += 1;
  }

  const sections = getFormSections(activeEditor.template);
  for (const sec of sections) {
    for (const f of (sec && sec.fields) || []) {
      if (!f || !f.key) continue;
      const curVal = activeEditor.formData ? activeEditor.formData[f.key] : '';
      if (curVal !== undefined && curVal !== null && String(curVal).trim() !== '') continue;
      const k = String(f.key + ' ' + (f.label || '')).toLowerCase();
      let nextVal = null;
      if (f.type === 'date' && !/(dob|birth|naissance|expiry|expir)/.test(k)) {
        nextVal = isoDate;
      } else if (f.type === 'time') {
        nextVal = timeStr;
      } else if (
        (!f.type || f.type === 'text') &&
        /(clinician|physician|doctor|nurse|author|prepared_by|recorded_by|completed_by|attending|provider|examiner|signatory|medecin|infirmier)/.test(k) &&
        !/(patient|guardian|witness|next_of_kin|emergency)/.test(k)
      ) {
        nextVal = staffRole ? staffName + ' (' + staffRole + ')' : staffName;
      }
      if (nextVal !== null) {
        activeEditor.formData[f.key] = nextVal;
        const inputEl = document.querySelector(`[data-field-key="${f.key}"]`);
        if (inputEl && 'value' in inputEl) inputEl.value = nextVal;
        stamped += 1;
      }
    }
  }

  if (stamped > 0) {
    scheduleDraftAutosave();
    if (activeEditor.mode === 'preview') renderA4Preview();
    showToast(t('quickStampBtn'), t('toastQuickStamped').replace('{count}', String(stamped)), 'ok');
  } else {
    showToast(t('quickStampBtn'), t('toastQuickStampNone'), 'info');
  }
  return stamped;
}

function scheduleDraftAutosave() {
  if (!activeEditor || !activeEditor.template) return;
  setEditorAutosaveState('dirty');
  refreshEditorValidationBadge();
  clearTimeout(draftAutosaveTimer);
  draftAutosaveTimer = setTimeout(() => {
    try {
      if (!activeEditor) return;
      setEditorAutosaveState('saving');
      const key = getDraftStorageKey(activeEditor.template.code, activeEditor.uid);
      const nowTime = new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
      localStorage.setItem(
        key,
        JSON.stringify({
          savedAt: new Date().toISOString(),
          patientName: $('edPatientName').value.trim(),
          patientMrn: $('edPatientMrn').value.trim(),
          patientDob: $('edPatientDob').value,
          encounterNumber: $('edEncounter').value.trim(),
          status: $('edStatus').value,
          formData: activeEditor.formData,
        }),
      );
      setEditorAutosaveState('recovered', nowTime);
      $('editorSaveHint').textContent =
        'Autosaved local recovery draft at ' +
        nowTime +
        ' · Press Ctrl+S or click Save & Sign to seal in SQLite.';
    } catch {
      // Ignore storage quota errors
    }
  }, 1200);
}

function clearDraftAutosave(templateCode, uid) {
  try {
    localStorage.removeItem(getDraftStorageKey(templateCode, uid));
  } catch {
    // ignore
  }
}

function listLocalDraftEntries() {
  const entries = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith('opes_draft_v1_')) continue;
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.savedAt) continue;
      const rest = k.slice('opes_draft_v1_'.length);
      const sep = rest.lastIndexOf('_');
      const templateCode = sep > 0 ? rest.slice(0, sep) : rest;
      const uid = sep > 0 && rest.slice(sep + 1) !== 'NEW' ? rest.slice(sep + 1) : null;
      entries.push({key: k, templateCode, uid, savedAt: parsed.savedAt, patientName: parsed.patientName || ''});
    }
  } catch {
    // Ignore storage read issues
  }
  entries.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  return entries;
}

function getDraftBadgeSet() {
  const set = new Set();
  for (const e of listLocalDraftEntries()) {
    set.add(String(e.templateCode || '').toUpperCase());
  }
  return set;
}

function refreshFormsDraftBanner() {
  const banner = $('formsDraftRecoveryBanner');
  const txt = $('formsDraftRecoveryText');
  if (!banner || !txt) return;
  const entries = listLocalDraftEntries();
  if (!entries.length) {
    banner.classList.add('hidden');
    return;
  }
  const latest = entries[0];
  txt.textContent =
    entries.length === 1
      ? '1 unsaved offline draft found (' + latest.templateCode + ' · ' + new Date(latest.savedAt).toLocaleString() + ').'
      : entries.length + ' unsaved offline drafts waiting (latest: ' + latest.templateCode + ').';
  banner.classList.remove('hidden');
}

function renderUpdateState(upd) {
  if (!upd) return;
  $('updTitle').textContent = 'OPES CDMS Desktop v' + upd.currentVersion;
  $('aboutVersionLine').textContent = 'Version ' + upd.currentVersion + ' · Powered by OPES Health Systems';
  const checkedLabel = upd.lastCheckedAt
    ? 'Last checked ' + new Date(upd.lastCheckedAt).toLocaleString()
    : 'Not checked yet';
  const sourceLabel = upd.githubRepo ? 'GitHub Releases (' + upd.githubRepo + ')' : 'GitHub Releases';
  const nativeMsg = upd.native && upd.native.message ? ' · ' + upd.native.message : '';
  $('updDesc').textContent = checkedLabel + ' · ' + sourceLabel + nativeMsg;
  $('autoUpdateToggle').checked = upd.autoCheckEnabled !== false;
  const installBtn = $('installUpdateBtn');
  const bar = $('updateNoticeBar');
  const barText = $('updateNoticeText');
  const barAction = $('updateBannerActionBtn');
  const st = upd.native && upd.native.state;
  if (st === 'available' || st === 'downloading' || st === 'downloaded') {
    installBtn.classList.remove('hidden');
    installBtn.textContent = upd.native.downloaded ? 'Restart to Install' : 'Download & Install';
    if (!updateBannerDismissed) {
      bar.classList.remove('hidden');
      const ver = upd.native.availableVersion ? 'v' + upd.native.availableVersion : 'new version';
      if (st === 'downloading') {
        barText.textContent =
          'Downloading OPES CDMS Desktop ' + ver + ' from GitHub Releases (' + (upd.native.progressPercent || 0) + '%)…';
        barAction.classList.add('hidden');
      } else if (upd.native.downloaded) {
        barText.textContent = 'Update ' + ver + ' downloaded from GitHub Releases and ready to install on restart.';
        barAction.classList.remove('hidden');
        barAction.textContent = 'Restart & Install Now';
      } else {
        barText.textContent = 'OPES CDMS Desktop ' + ver + ' is available on GitHub Releases.';
        barAction.classList.remove('hidden');
        barAction.textContent = upd.packagedBinaryUpdater ? 'Download & Install' : 'Open Updates';
      }
    }
  } else {
    installBtn.classList.add('hidden');
    bar.classList.add('hidden');
  }
}

function renderStatus(state) {
  bootState = state;
  const tplCount = Number(state.stats.templates || 0);
  const deptCount = Number(state.stats.departments || 0);
  const docCount = Number(state.stats.documents || 0);
  const sharedCount = Number(state.stats.sharedFiles || 0);
  const engine = state.stats.storageEngine || 'SQLite (WAL)';

  if (state.roles) {
    populateRoleSelects(state.roles);
  }
  if (state.language) {
    applyLanguage(state.language);
  }
  applyCompactMode(isCompactModeActive());
  syncPrintPrefsUiAndSheets();
  refreshEditorPresetSelect();

  $('gateDbStatus').textContent = engine + ': Ready · ' + tplCount.toLocaleString() + ' Forms';
  $('gateCatalogMeta').textContent =
    tplCount.toLocaleString() + ' Clinical Forms · ' + deptCount + ' Departments · Ed25519 Signed · LAN & QR Ready';

  $('statTemplates').textContent = tplCount.toLocaleString();
  $('statDepts').textContent = String(deptCount);
  $('statDocs').textContent = docCount.toLocaleString();
  $('statEngine').textContent = engine;
  $('badgeFormsCount').textContent = tplCount.toLocaleString();
  $('badgeDraftsCount').textContent = String(docCount);
  $('badgeSharedCount').textContent = String(sharedCount);

  $('dashKpiForms').textContent = tplCount.toLocaleString();
  $('dashKpiFormsSub').textContent = t('kpiFormsSub') + ' · ' + deptCount + ' Depts';
  $('dashKpiDocs').textContent = docCount.toLocaleString();
  $('dashKpiDocsSub').textContent = t('kpiDocsSub');
  updateDashboardStorageFootprint(state);
  $('dashKpiShared').textContent = String(sharedCount);
  $('dashKpiSharedSub').textContent = t('kpiSharedSub');
  $('dashKpiGrace').textContent = state.syncGrace.accountVerified
    ? 'Verified'
    : state.syncGrace.daysRemaining + 'd';
  $('dashKpiGraceSub').textContent = state.syncGrace.accountVerified
    ? 'Account Verified · ' + state.license.status.replace(/_/g, ' ')
    : '7-Day Verification · ' + state.syncGrace.daysRemaining + 'd left';

  $('formsSubtitle').textContent =
    tplCount.toLocaleString() +
    ' bundled clinical forms & reports across ' +
    deptCount +
    ' departments · Works 100% offline (' +
    engine +
    ')';

  $('reseedBtn').classList.toggle('hidden', tplCount > 0);

  $('setupSyncHost').textContent = state.config.syncEndpoint;
  $('syncSubtitleUrl').textContent = state.config.syncEndpoint;
  $('syncEndpointInput').value = state.config.syncEndpoint;

  const ob = state.onboarding || {};
  const br = state.branding || {};
  $('sideHospitalName').textContent = br.hospitalName || ob.hospitalName || 'Offline Workstation';
  if (!$('obHospital').value && ob.hospitalName) $('obHospital').value = ob.hospitalName;
  if (!$('obCampus').value && ob.campusName) $('obCampus').value = ob.campusName;
  if (!$('obAdminName').value && ob.adminName) $('obAdminName').value = ob.adminName;
  if (!$('obAdminEmail').value && ob.adminEmail) $('obAdminEmail').value = ob.adminEmail;
  $('obLan').checked = ob.lanEnabled !== false;
  if (window.OpesPaperEngine && br) {
    window.OpesPaperEngine.applyBrandingTheme(document.documentElement, br);
  }
  if (window.OpesV110 && state.fleet) {
    window.OpesV110.applyFleetState(state.fleet);
  }

  // First-run hint on Login Gate and setup checklist on Dashboard
  const hasStaffAccounts = Number(state.stats.staffCount || state.stats.staffAccounts || 0) > 0 || Boolean(state.activeStaff);
  if ($('gateFirstRunHint')) {
    $('gateFirstRunHint').classList.toggle('hidden', hasStaffAccounts);
  }
  const obBanner = $('dashOnboardingBanner');
  if (obBanner) {
    let dismissed = false;
    try {
      dismissed = localStorage.getItem('opes_ob_dismissed') === '1';
    } catch {
      dismissed = false;
    }
    const doneFacility = Boolean(ob.hospitalName);
    const doneStaff = hasStaffAccounts;
    const doneBrand = Boolean(br.hospitalName || br.logoDataUrl || br.sealDataUrl);
    if ($('obStepFacilityBtn')) $('obStepFacilityBtn').classList.toggle('is-done', doneFacility);
    if ($('obStepStaffBtn')) $('obStepStaffBtn').classList.toggle('is-done', doneStaff);
    if ($('obStepBrandingBtn')) $('obStepBrandingBtn').classList.toggle('is-done', doneBrand);
    const allDone = doneFacility && doneStaff && doneBrand;
    obBanner.classList.toggle('hidden', dismissed || allDone);
  }

  if (state.signedInEmail) {
    showNotice($('signedInBox'), 'Connected online as ' + state.signedInEmail + ' (' + state.config.syncEndpoint + ')', 'ok');
    $('signOutBtn').classList.remove('hidden');
  } else {
    hideNotice($('signedInBox'));
    $('signOutBtn').classList.add('hidden');
  }

  const actorText = state.signedInEmail
    ? state.signedInEmail
    : state.activeStaff
      ? state.activeStaff.fullName + ' (@' + (state.activeStaff.username || state.activeStaff.staffId) + ')'
      : 'Offline Workstation';
  const roleText = state.activeStaff
    ? getRoleLabel(state.activeStaff.role)
    : state.signedInEmail
      ? 'Online Verified Account'
      : 'Offline Workstation';

  $('sideActiveRole').textContent = 'Role: ' + roleText;
  $('wsGrace').textContent = state.syncGrace.message;
  $('wsDbInfo').textContent = actorText + ' · ' + tplCount.toLocaleString() + ' forms · ' + docCount + ' saved';
  $('dashActorSummary').textContent = 'Active: ' + actorText + ' · ' + roleText;

  $('syncLicTitle').textContent = state.license.status.replace(/_/g, ' ');
  $('syncLicDesc').textContent = state.license.message;
  const expiryBanner = $('syncExpiryBanner');
  if (expiryBanner) {
    const expInfo = computeLicenseExpiryInfo(state.license);
    expiryBanner.className = 'sync-expiry-banner is-' + expInfo.tone;
    expiryBanner.textContent = expInfo.text;
  }
  const diagBox = $('syncDiagnosticsBox');
  if (diagBox) {
    diagBox.textContent = JSON.stringify(buildDiagnosticsSnapshot(state), null, 2);
  }
  refreshSyncStorageSummary().catch(() => {});
  $('syncGraceTitle').textContent = state.syncGrace.accountVerified
    ? 'Verified Account'
    : state.syncGrace.daysRemaining + ' day(s) remaining';
  $('syncGraceDesc').textContent = state.syncGrace.message;
  $('syncDeviceInfo').textContent =
    'Device ID: ' + state.deviceFingerprint + ' · Engine: ' + engine + ' · File: ' + state.stats.dbPath;

  if (state.trust) {
    $('trustKeySummary').textContent =
      state.trust.algorithm +
      ' · Key ID: ' +
      state.trust.keyId +
      ' · Storage: ' +
      state.trust.keyProtection;
    $('trustProtectionSummary').textContent =
      'Every clinical document saved or printed on this workstation is signed with ' +
      state.trust.algorithm +
      ' (protected by ' +
      state.trust.keyProtection +
      ') and stamped with a scannable QR verification seal.';
  }

  const lanText =
    state.lan.localIp + ':' + state.lan.syncPort + '  ·  Pairing Code: ' + (state.lan.pairingCode || '—');
  $('lanHostInfo').textContent = lanText;
  $('dashLanSummary').textContent = lanText;
  $('lanAutoSyncToggle').checked = state.lan.autoSyncEnabled !== false;
  if ($('lanStepHost')) $('lanStepHost').classList.toggle('is-ready', Boolean(state.lan.pairingCode));
  if ($('lanStepHostDesc')) {
    $('lanStepHostDesc').textContent = state.lan.pairingCode
      ? 'Code ' + state.lan.pairingCode + ' active on ' + state.lan.localIp + ':' + state.lan.syncPort
      : 'Starting local LAN hub…';
  }
  if ($('lanStepSecurity')) $('lanStepSecurity').classList.add('is-ready');

  $('footerSyncState').textContent =
    engine + ' · ' + tplCount.toLocaleString() + ' forms · ' + docCount + ' docs · ' + sharedCount + ' shared';

  refreshAiConnectionLabel();

  if (state.updates) {
    renderUpdateState(state.updates);
  }
  if (state.syncGrace.readOnlyEnforced) {
    showNotice($('syncBanner'), state.syncGrace.message, 'warn');
  }
}

let dashBackupDismissed = false;

function shouldShowBackupReminder(lastBackupIso, nowMs, dismissed) {
  if (dismissed) return {show: false, status: 'dismissed', ageDays: null};
  if (!lastBackupIso) return {show: true, status: 'none', ageDays: null};
  const parsed = Date.parse(String(lastBackupIso));
  if (!Number.isFinite(parsed)) return {show: true, status: 'none', ageDays: null};
  const refNow = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const ageDays = Math.max(0, Math.floor((refNow - parsed) / 86400000));
  if (ageDays > 7) return {show: true, status: 'stale', ageDays};
  return {show: false, status: 'fresh', ageDays};
}

function refreshDashboardBackupBanner() {
  const banner = $('dashBackupOverdueBanner');
  const textEl = $('dashBackupOverdueText');
  if (!banner || !textEl) return;
  let lastBackupIso = '';
  try {
    lastBackupIso = localStorage.getItem('opes_last_backup_at') || '';
  } catch {
    lastBackupIso = '';
  }
  const info = shouldShowBackupReminder(lastBackupIso, Date.now(), dashBackupDismissed);
  if (!info.show) {
    banner.classList.add('hidden');
    return;
  }
  textEl.textContent =
    info.status === 'stale'
      ? t('dashBackupStaleMsg').replace('{days}', String(info.ageDays))
      : t('dashBackupNoneMsg');
  banner.classList.remove('hidden');
}

async function printStaffDirectoryRoster() {
  const container = $('batchPrintContainer');
  if (!container) return;
  showNotice($('syncBanner'), t('toastStaffRosterReady'), 'ok');
  const branding = (bootState && bootState.branding) || {};
  const list = Array.isArray(lastStaffRows) ? lastStaffRows : [];
  container.textContent = '';

  const sheet = document.createElement('section');
  sheet.className = 'batch-print-sheet paper-sheet staff-roster-sheet';
  const h = document.createElement('h1');
  h.textContent = 'Staff Directory Roster';
  sheet.appendChild(h);
  const sub = document.createElement('div');
  sub.className = 'row-sub';
  sub.textContent = (branding.facilityName || 'OPES CDMS Desktop Workstation') + ' · Generated ' + new Date().toLocaleString();
  sheet.appendChild(sub);

  const summary = document.createElement('div');
  summary.className = 'staff-roster-summary';
  summary.textContent = 'Total Accounts: ' + list.length + ' · Local Workstation Directory (No PINs or Secrets Included)';
  sheet.appendChild(summary);

  const table = document.createElement('table');
  table.className = 'audit-report-table';
  const thead = document.createElement('thead');
  const htr = document.createElement('tr');
  for (const col of ['Username', 'Full Name', 'Role', 'Department', 'Last Login']) {
    const th = document.createElement('th');
    th.textContent = col;
    htr.appendChild(th);
  }
  thead.appendChild(htr);
  table.appendChild(thead);
  const tbody = document.createElement('tbody');
  for (const st of list) {
    const tr = document.createElement('tr');
    for (const val of [
      String((st && st.username) || ''),
      String((st && st.full_name) || ''),
      String((st && st.role_code) || ''),
      String((st && st.department_code) || '—'),
      st && st.last_login_at ? new Date(st.last_login_at).toLocaleString() : '—',
    ]) {
      const td = document.createElement('td');
      td.textContent = val;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  sheet.appendChild(table);
  container.appendChild(sheet);

  const cleanup = () => {
    document.body.classList.remove('is-batch-printing');
    container.textContent = '';
    window.removeEventListener('afterprint', cleanup);
  };
  document.body.classList.add('is-batch-printing');
  window.addEventListener('afterprint', cleanup);
  await waitPaintFrames();
  try {
    await window.opesDesktop.printView({landscape: false});
  } catch {
    window.print();
  }
  setTimeout(cleanup, 2500);
}

async function loadDashboard() {
  refreshDashboardBackupBanner();
  const summary = await window.opesDesktop.getDashboardSummary();
  if (!summary) return;

  const deskBanner = $('dashRoleDeskBanner');
  const assignedCount = Number(summary.assignedToDeskCount || 0);
  if (assignedCount > 0) {
    const roleLabel = summary.roleCode ? getRoleLabel(summary.roleCode) : 'your desk';
    $('dashRoleDeskText').textContent =
      assignedCount +
      ' open file(s) waiting in the Shared Folder for ' +
      roleLabel +
      ' (print, review, or collaborate).';
    deskBanner.classList.remove('hidden');
  } else {
    deskBanner.classList.add('hidden');
  }

  const qGrid = $('dashQuickFormsGrid');
  qGrid.textContent = '';
  for (const f of summary.quickForms || []) {
    const card = document.createElement('div');
    card.className = 'quick-form-card';

    const top = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'qf-title';
    title.textContent = f.title;
    const meta = document.createElement('div');
    meta.className = 'qf-meta';
    meta.textContent = f.code + ' · ' + f.department_code + ' · v' + f.current_version;
    top.appendChild(title);
    top.appendChild(meta);

    const acts = document.createElement('div');
    acts.className = 'qf-actions';
    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'btn-sm';
    prevBtn.textContent = 'Preview';
    prevBtn.addEventListener('click', () => openFormEditor(f.code, null, 'preview'));

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-sm btn-sm-primary';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => openFormEditor(f.code, null, 'edit'));

    acts.appendChild(prevBtn);
    acts.appendChild(editBtn);
    card.appendChild(top);
    card.appendChild(acts);
    qGrid.appendChild(card);
  }

  const recentWrap = $('dashRecentDocsWrap');
  recentWrap.textContent = '';
  const docs = summary.recentDocuments || [];
  if (!docs.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    const strong = document.createElement('strong');
    strong.textContent = t('toastOfflineEmptyTitle');
    const p = document.createElement('span');
    p.textContent = t('toastOfflineEmptySub');
    empty.appendChild(strong);
    empty.appendChild(p);
    recentWrap.appendChild(empty);
  } else {
    const table = document.createElement('table');
    table.className = 'data-table';
    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    for (const h of [t('colDocument'), t('colPatientMrn'), t('colDept'), t('colSealStatus'), t('colUpdated'), t('colActions')]) {
      const th = document.createElement('th');
      th.textContent = h;
      hr.appendChild(th);
    }
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const d of docs) {
      const tr = document.createElement('tr');
      const tdTitle = document.createElement('td');
      tdTitle.className = 'text-navy';
      tdTitle.textContent = d.title;

      const tdPat = document.createElement('td');
      tdPat.textContent = (d.patient_name || '—') + (d.patient_mrn ? ' · ' + d.patient_mrn : '');

      const tdDept = document.createElement('td');
      tdDept.className = '';
      tdDept.textContent = d.department_code;

      const tdStatus = document.createElement('td');
      const tag = document.createElement('span');
      tag.className = d.doc_signature_b64 ? 'status-tag ok' : 'status-tag';
      tag.textContent = d.status + (d.doc_signature_b64 ? ' · Ed25519' : '');
      tdStatus.appendChild(tag);

      const tdDate = document.createElement('td');
      tdDate.className = '';
      tdDate.textContent = d.updated_at ? new Date(d.updated_at).toLocaleDateString() : '—';

      const tdAct = document.createElement('td');
      const actRow = document.createElement('div');
      actRow.className = 'row-actions';
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = 'btn-sm';
      pBtn.textContent = t('actPreview');
      pBtn.addEventListener('click', async () => {
        const full = await window.opesDesktop.getLocalDocument(d.uid);
        if (full) openFormEditor(full.template_code, full, 'preview');
      });
      const eBtn = document.createElement('button');
      eBtn.type = 'button';
      eBtn.className = 'btn-sm btn-sm-primary';
      eBtn.textContent = t('actEdit');
      eBtn.addEventListener('click', async () => {
        const full = await window.opesDesktop.getLocalDocument(d.uid);
        if (full) openFormEditor(full.template_code, full, 'edit');
      });
      const prBtn = document.createElement('button');
      prBtn.type = 'button';
      prBtn.className = 'btn-sm';
      prBtn.textContent = t('actPrint');
      prBtn.addEventListener('click', async () => {
        const full = await window.opesDesktop.getLocalDocument(d.uid);
        if (full) {
          await openFormEditor(full.template_code, full, 'preview');
          triggerPrintActiveView();
        }
      });
      actRow.appendChild(pBtn);
      actRow.appendChild(eBtn);
      actRow.appendChild(prBtn);
      tdAct.appendChild(actRow);

      tr.appendChild(tdTitle);
      tr.appendChild(tdPat);
      tr.appendChild(tdDept);
      tr.appendChild(tdStatus);
      tr.appendChild(tdDate);
      tr.appendChild(tdAct);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    recentWrap.appendChild(table);
  }

  const dList = $('dashDeptList');
  dList.textContent = '';
  for (const dept of summary.topDepartments || []) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dept-dir-btn';
    const nameSpan = document.createElement('span');
    nameSpan.textContent = dept.name;
    const countSpan = document.createElement('span');
    countSpan.className = 'dept-dir-count';
    countSpan.textContent = String(dept.template_count || 0) + ' ›';
    btn.appendChild(nameSpan);
    btn.appendChild(countSpan);
    btn.addEventListener('click', () => {
      $('deptFilter').value = dept.code;
      $('docTypeFilter').value = '';
      $('searchInput').value = '';
      switchPanel('forms');
      loadTemplates('', dept.code, false, '');
    });
    dList.appendChild(btn);
  }
}

let cachedDepartments = [];

function updateDepartmentCountBadges() {
  const depts = cachedDepartments;
  const totalCount = depts.reduce((sum, d) => sum + (Number(d.template_count) || 0), 0);
  const deptSel = $('deptFilter');
  const deptBadge = $('deptFilterCountBadge');
  if (deptBadge) {
    const code = deptSel ? deptSel.value : '';
    const match = code ? depts.find((d) => d.code === code) : null;
    const count = match ? Number(match.template_count) || 0 : totalCount;
    deptBadge.textContent = t('deptFormsBadgeCount').replace('{count}', count.toLocaleString('en-US'));
  }
  const studioSel = $('studioDept');
  const studioBadge = $('studioDeptCountBadge');
  if (studioBadge) {
    const sCode = studioSel ? studioSel.value : '';
    const sMatch = sCode ? depts.find((d) => d.code === sCode) : null;
    const sCount = sMatch ? Number(sMatch.template_count) || 0 : 0;
    studioBadge.textContent = t('deptFormsBadgeCount').replace('{count}', sCount.toLocaleString('en-US'));
  }
}

async function loadDepartments() {
  const depts = await window.opesDesktop.listDepartments();
  cachedDepartments = Array.isArray(depts) ? depts : [];
  const totalForms = cachedDepartments.reduce((sum, d) => sum + (Number(d.template_count) || 0), 0);
  const sel = $('deptFilter');
  const prev = sel.value;
  sel.textContent = '';
  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = t('deptAllCountLabel')
    .replace('{depts}', String(cachedDepartments.length))
    .replace('{count}', totalForms.toLocaleString('en-US'));
  sel.appendChild(allOpt);
  for (const d of cachedDepartments) {
    const cnt = Number(d.template_count) || 0;
    const opt = document.createElement('option');
    opt.value = d.code;
    opt.textContent = d.name + ' (' + d.code + ') [' + cnt + ']';
    sel.appendChild(opt);
  }
  if (prev) sel.value = prev;
  const studioDept = $('studioDept');
  if (studioDept) {
    const sPrev = studioDept.value;
    studioDept.textContent = '';
    for (const d of cachedDepartments) {
      const cnt = Number(d.template_count) || 0;
      const opt = document.createElement('option');
      opt.value = d.code;
      opt.textContent = d.name + ' (' + d.code + ') [' + cnt + ']';
      studioDept.appendChild(opt);
    }
    if (sPrev && cachedDepartments.some((d) => d.code === sPrev)) {
      studioDept.value = sPrev;
    } else if (cachedDepartments.some((d) => d.code === 'FIN')) {
      studioDept.value = 'FIN';
    }
  }
  updateDepartmentCountBadges();
  if (typeof renderSideCatalogDropdown === 'function') {
    renderSideCatalogDropdown();
  }
  if (typeof loadSideCatalogTypeCounts === 'function') {
    loadSideCatalogTypeCounts(false).catch(() => {});
  }
}

const SIDE_DOC_TYPE_ITEMS = [
  {code: 'FORM', i18nKey: 'docTypeForm'},
  {code: 'REPORT', i18nKey: 'docTypeReport'},
  {code: 'ASSESSMENT', i18nKey: 'docTypeAssessment'},
  {code: 'CHART', i18nKey: 'docTypeChart'},
  {code: 'CHECKLIST', i18nKey: 'docTypeChecklist'},
  {code: 'CONSENT', i18nKey: 'docTypeConsent'},
  {code: 'CERTIFICATE', i18nKey: 'docTypeCertificate'},
  {code: 'PRESCRIPTION', i18nKey: 'docTypePrescription'},
  {code: 'ORDER', i18nKey: 'docTypeOrder'},
  {code: 'NOTE', i18nKey: 'docTypeNote'},
  {code: 'DISCHARGE', i18nKey: 'docTypeDischarge'},
];

let sideCatOpen = false;
let sideCatTab = 'types';
let sideCatTypeCounts = {};
let sideCatTypeCountsLoaded = false;

async function loadSideCatalogTypeCounts(force) {
  if (sideCatTypeCountsLoaded && !force) return;
  if (!window.opesDesktop || typeof window.opesDesktop.searchTemplates !== 'function') return;
  try {
    const [allRes, ...perType] = await Promise.all([
      window.opesDesktop.searchTemplates({query: '', departmentCode: '', documentType: '', limit: 1, offset: 0}),
      ...SIDE_DOC_TYPE_ITEMS.map((item) =>
        window.opesDesktop.searchTemplates({query: '', departmentCode: '', documentType: item.code, limit: 1, offset: 0}),
      ),
    ]);
    const nextCounts = {
      ALL: Array.isArray(allRes) ? allRes.length : Number((allRes && allRes.total) || 0),
    };
    SIDE_DOC_TYPE_ITEMS.forEach((item, idx) => {
      const r = perType[idx];
      nextCounts[item.code] = Array.isArray(r) ? r.length : Number((r && r.total) || 0);
    });
    sideCatTypeCounts = nextCounts;
    sideCatTypeCountsLoaded = true;
    renderSideCatalogDropdown();
  } catch {
    // non-fatal count fetch
  }
}

function setSideCatalogOpen(open) {
  sideCatOpen = Boolean(open);
  const dd = $('sideCatalogDropdown');
  const btn = $('tabFormsBtn');
  const chev = $('tabFormsChevron');
  if (sideCatOpen) {
    const ws = $('workspaceView');
    if (ws && ws.classList.contains('sidebar-collapsed')) {
      ws.classList.remove('sidebar-collapsed');
      if ($('sidebarToggleBtn')) $('sidebarToggleBtn').textContent = '‹';
    }
  }
  if (dd) dd.classList.toggle('hidden', !sideCatOpen);
  if (btn) {
    btn.setAttribute('aria-expanded', sideCatOpen ? 'true' : 'false');
    btn.classList.toggle('is-expanded', sideCatOpen);
  }
  if (chev) chev.classList.toggle('is-open', sideCatOpen);
  if (sideCatOpen) {
    renderSideCatalogDropdown();
    loadSideCatalogTypeCounts(false).catch(() => {});
  }
}

function renderSideCatalogDropdown() {
  const list = $('sideCatList');
  if (!list) return;
  const tabTypes = $('sideCatTabTypes');
  const tabDepts = $('sideCatTabDepts');
  const resetBtn = $('sideCatResetBtn');
  const searchWrap = $('sideCatSearchWrap');
  const searchInput = $('sideCatDeptSearch');

  const deptVal = ($('deptFilter') && $('deptFilter').value) || '';
  const typeVal = ($('docTypeFilter') && $('docTypeFilter').value) || '';
  const sortVal = ($('formsSortSelect') && $('formsSortSelect').value) || 'DEFAULT';
  const hasActiveFilter = Boolean(deptVal || typeVal || formsPinnedOnly || (sortVal && sortVal !== 'DEFAULT'));

  if ($('sideCatSortSelect')) {
    const allowedSideSort = ['DEFAULT', 'TITLE_ASC', 'TITLE_DESC', 'CREATED_DESC', 'CREATED_ASC', 'DEPT_ASC'];
    $('sideCatSortSelect').value = allowedSideSort.includes(sortVal) ? sortVal : 'DEFAULT';
  }
  if (tabTypes) {
    tabTypes.textContent = t('sideCatTypesTab');
    tabTypes.classList.toggle('active', sideCatTab === 'types');
    tabTypes.setAttribute('aria-selected', sideCatTab === 'types' ? 'true' : 'false');
  }
  if (tabDepts) {
    const deptLen = cachedDepartments.length;
    tabDepts.textContent = deptLen > 0 ? t('sideCatDeptsTab') + ' (' + deptLen + ')' : t('sideCatDeptsTab');
    tabDepts.classList.toggle('active', sideCatTab === 'departments');
    tabDepts.setAttribute('aria-selected', sideCatTab === 'departments' ? 'true' : 'false');
  }
  if (resetBtn) {
    resetBtn.textContent = t('sideCatReset');
    resetBtn.classList.toggle('hidden', !hasActiveFilter);
  }
  if (searchWrap) {
    searchWrap.classList.toggle('hidden', sideCatTab !== 'departments');
  }

  list.textContent = '';

  const buildRow = (label, countText, isActive, onClick, isPinnedRow) => {
    const itemBtn = document.createElement('button');
    itemBtn.type = 'button';
    itemBtn.className = 'side-cat-item' + (isActive ? ' active' : '') + (isPinnedRow ? ' is-pinned-row' : '');
    itemBtn.setAttribute('role', 'listitem');
    const lblSpan = document.createElement('span');
    lblSpan.className = 'side-cat-item-label';
    lblSpan.textContent = label;
    itemBtn.appendChild(lblSpan);
    if (countText !== null && countText !== undefined && countText !== '') {
      const cntSpan = document.createElement('span');
      cntSpan.className = 'side-cat-item-count';
      cntSpan.textContent = String(countText);
      itemBtn.appendChild(cntSpan);
    }
    itemBtn.addEventListener('click', onClick);
    return itemBtn;
  };

  if (sideCatTab === 'types') {
    const pins = getPinnedForms();
    list.appendChild(
      buildRow(
        '★ ' + t('sideCatPinned'),
        String(pins.length),
        Boolean(formsPinnedOnly),
        () => {
          formsPinnedOnly = !formsPinnedOnly;
          if ($('formsPinnedOnlyBtn')) {
            $('formsPinnedOnlyBtn').classList.toggle('active', formsPinnedOnly);
            $('formsPinnedOnlyBtn').setAttribute('aria-pressed', formsPinnedOnly ? 'true' : 'false');
          }
          switchPanel('forms');
          loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value).catch(() => {});
          renderSideCatalogDropdown();
        },
        true,
      ),
    );

    const totalAll =
      sideCatTypeCounts.ALL !== undefined
        ? sideCatTypeCounts.ALL
        : cachedDepartments.reduce((sum, d) => sum + (Number(d.template_count) || 0), 0);
    list.appendChild(
      buildRow(
        t('sideCatAllTypes'),
        totalAll > 0 ? totalAll.toLocaleString('en-US') : '0',
        !formsPinnedOnly && !typeVal,
        () => {
          formsPinnedOnly = false;
          if ($('formsPinnedOnlyBtn')) {
            $('formsPinnedOnlyBtn').classList.remove('active');
            $('formsPinnedOnlyBtn').setAttribute('aria-pressed', 'false');
          }
          if ($('docTypeFilter')) $('docTypeFilter').value = '';
          switchPanel('forms');
          loadTemplates($('searchInput').value, $('deptFilter').value, false, '').catch(() => {});
          renderSideCatalogDropdown();
        },
        false,
      ),
    );

    const divEl = document.createElement('div');
    divEl.className = 'side-cat-divider';
    list.appendChild(divEl);

    for (const item of SIDE_DOC_TYPE_ITEMS) {
      const cnt = sideCatTypeCounts[item.code];
      const active = !formsPinnedOnly && typeVal === item.code;
      list.appendChild(
        buildRow(
          t(item.i18nKey),
          cnt !== undefined ? cnt.toLocaleString('en-US') : '—',
          active,
          () => {
            formsPinnedOnly = false;
            if ($('formsPinnedOnlyBtn')) {
              $('formsPinnedOnlyBtn').classList.remove('active');
              $('formsPinnedOnlyBtn').setAttribute('aria-pressed', 'false');
            }
            if ($('docTypeFilter')) $('docTypeFilter').value = item.code;
            switchPanel('forms');
            loadTemplates($('searchInput').value, $('deptFilter').value, false, item.code).catch(() => {});
            renderSideCatalogDropdown();
          },
          false,
        ),
      );
    }
    return;
  }

  // Departments tab (all 31 hospital departments with live search & tabular counts)
  const q = searchInput ? searchInput.value.trim().toLowerCase() : '';
  const totalDeptForms = cachedDepartments.reduce((sum, d) => sum + (Number(d.template_count) || 0), 0);
  if (!q) {
    list.appendChild(
      buildRow(
        t('sideCatAllDepts'),
        totalDeptForms.toLocaleString('en-US'),
        !deptVal,
        () => {
          if ($('deptFilter')) $('deptFilter').value = '';
          switchPanel('forms');
          loadTemplates($('searchInput').value, '', false, $('docTypeFilter').value).catch(() => {});
          renderSideCatalogDropdown();
        },
        false,
      ),
    );
  }

  const matching = q
    ? cachedDepartments.filter(
        (d) =>
          String(d.name || '').toLowerCase().includes(q) ||
          String(d.code || '').toLowerCase().includes(q),
      )
    : cachedDepartments;

  if (!matching.length) {
    const emptyEl = document.createElement('div');
    emptyEl.className = 'side-cat-empty';
    emptyEl.textContent = t('sideCatNoMatch');
    list.appendChild(emptyEl);
    return;
  }

  for (const dept of matching) {
    const cnt = Number(dept.template_count) || 0;
    const active = deptVal === dept.code;
    list.appendChild(
      buildRow(
        dept.name,
        cnt.toLocaleString('en-US'),
        active,
        () => {
          if ($('deptFilter')) $('deptFilter').value = dept.code;
          switchPanel('forms');
          loadTemplates($('searchInput').value, dept.code, false, $('docTypeFilter').value).catch(() => {});
          renderSideCatalogDropdown();
        },
        false,
      ),
    );
  }
}

function getFormSections(tpl) {
  if (tpl && tpl.schemaJson && Array.isArray(tpl.schemaJson.sections) && tpl.schemaJson.sections.length > 0) {
    return tpl.schemaJson.sections;
  }
  return [
    {
      title: 'Clinical Notes & Assessment',
      fields: [
        {key: 'clinical_summary', label: 'Clinical Summary / Findings', type: 'textarea', span: 2},
        {key: 'assessment_plan', label: 'Assessment & Management Plan', type: 'textarea', span: 2},
        {key: 'clinician_signature', label: 'Clinician Name & Signature', type: 'signature', span: 2},
      ],
    },
  ];
}

function getTableColumns(field) {
  const type = field.type || 'items_table';
  if (Array.isArray(field.tableHeaders) && field.tableHeaders.length) {
    return field.tableHeaders.map((c) => (typeof c === 'string' ? c : c.label || c.key || 'Column'));
  }
  if (Array.isArray(field.columns) && field.columns.length) {
    return field.columns.map((c) => (typeof c === 'string' ? c : c.label || c.key || 'Column'));
  }
  if (type === 'vitals_grid') return ['Time', 'BP (mmHg)', 'HR (bpm)', 'Temp (°C)', 'SpO2 (%)', 'RR'];
  if (type === 'lab_grid') return ['Test / Analyte', 'Result', 'Units', 'Reference Range', 'Flag'];
  if (type === 'medication_table') return ['Medication', 'Dose', 'Route', 'Frequency', 'Notes'];
  if (type === 'consultation_register_table') {
    return ['Date', 'Patient Name', 'MRN', 'Age / Sex', 'Chief Complaint / Dx', 'Plan / Disposition'];
  }
  if (type === 'admission_register_table') {
    return ['Date', 'Patient Name', 'MRN', 'Ward / Bed', 'Admission Diagnosis', 'Attending'];
  }
  return ['Item', 'Details', 'Quantity / Value', 'Remarks'];
}

function isTableFieldType(type) {
  return (
    type === 'vitals_grid' ||
    type === 'lab_grid' ||
    type === 'items_table' ||
    type === 'medication_table' ||
    type === 'admission_register_table' ||
    type === 'consultation_register_table'
  );
}

function renderFieldControl(field, formData) {
  const key = field.key || field.id || field.label || 'field';
  const type = field.type || 'text';
  const val = formData[key];

  if (type === 'textarea') {
    const ta = document.createElement('textarea');
    ta.placeholder = field.placeholder || '';
    if (field.rows && Number(field.rows) > 0) {
      ta.rows = Math.min(16, Math.max(2, Number(field.rows)));
    }
    ta.value = typeof val === 'string' ? val : '';
    ta.addEventListener('input', () => {
      formData[key] = ta.value;
    });
    return ta;
  }

  if (type === 'select') {
    const sel = document.createElement('select');
    const blank = document.createElement('option');
    blank.value = '';
    blank.textContent = 'Select…';
    sel.appendChild(blank);
    for (const optVal of field.options || []) {
      const opt = document.createElement('option');
      const label = typeof optVal === 'string' ? optVal : optVal.label || optVal.value || '';
      const value = typeof optVal === 'string' ? optVal : optVal.value || label;
      opt.value = value;
      opt.textContent = label;
      sel.appendChild(opt);
    }
    sel.value = typeof val === 'string' ? val : '';
    const applySelectFlag = () => {
      if (!window.OpesPaperEngine) return;
      sel.classList.remove('flag-abnormal', 'flag-normal', 'flag-pending');
      const flag = window.OpesPaperEngine.detectResultFlagTone(sel.value, (field.key || '') + ' ' + (field.label || ''), false);
      if (flag) sel.classList.add('flag-' + flag);
    };
    applySelectFlag();
    sel.addEventListener('change', () => {
      formData[key] = sel.value;
      applySelectFlag();
    });
    return sel;
  }

  if (type === 'radio') {
    const wrap = document.createElement('div');
    wrap.className = 'radio-row';
    const name = 'rad_' + key + '_' + Math.random().toString(36).slice(2, 7);
    for (const optVal of field.options || ['Yes', 'No', 'N/A']) {
      const labelText = typeof optVal === 'string' ? optVal : optVal.label || optVal.value || '';
      const optLabel = document.createElement('label');
      optLabel.className = 'radio-option';
      const inp = document.createElement('input');
      inp.type = 'radio';
      inp.name = name;
      inp.value = labelText;
      inp.checked = val === labelText;
      inp.addEventListener('change', () => {
        if (inp.checked) formData[key] = labelText;
      });
      const sp = document.createElement('span');
      sp.textContent = labelText;
      optLabel.appendChild(inp);
      optLabel.appendChild(sp);
      wrap.appendChild(optLabel);
    }
    return wrap;
  }

  if (type === 'checkbox' || type === 'checklist_row') {
    const chkLabel = document.createElement('label');
    chkLabel.className = 'check-row';
    const inp = document.createElement('input');
    inp.type = 'checkbox';
    inp.checked = Boolean(val);
    inp.addEventListener('change', () => {
      formData[key] = inp.checked;
    });
    const sp = document.createElement('span');
    sp.textContent = (field.label || field.key || 'Confirmed') + (field.required ? ' *' : '');
    chkLabel.appendChild(inp);
    chkLabel.appendChild(sp);
    return chkLabel;
  }

  if (isTableFieldType(type)) {
    const cols = getTableColumns(field);
    const rows = Array.isArray(val) && val.length ? val : [{}];
    formData[key] = rows;

    const findCol = (patterns) => cols.findIndex((c) => patterns.some((rx) => rx.test(String(c || ''))));
    const qtyIdx = findCol([/^qty$/i, /\bquantity\b/i, /\bqt[eé]\b/i]);
    const priceIdx = findCol([/unit\s*price/i, /\bprice\b/i, /\brate\b/i, /unit\s*cost/i, /\bprix\b/i]);
    const totalIdx = findCol([/line\s*total/i, /\btotal\b/i, /\bamount\b/i, /\bamt\b/i, /\bmontant\b/i]);
    const parseNum = (v) => {
      const cleaned = String(v ?? '').replace(/[^0-9.-]/g, '');
      const n = parseFloat(cleaned);
      return Number.isFinite(n) ? n : NaN;
    };
    const canAutoCalc = totalIdx >= 0;

    const wrap = document.createElement('div');
    const scrollWrap = document.createElement('div');
    scrollWrap.className = 'table-scroll';
    const table = document.createElement('table');
    table.className = 'table-editor';
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    for (const col of cols) {
      const th = document.createElement('th');
      th.textContent = col;
      htr.appendChild(th);
    }
    const actionTh = document.createElement('th');
    actionTh.textContent = '×';
    htr.appendChild(actionTh);
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    const totalsBar = document.createElement('div');
    totalsBar.className = canAutoCalc ? 'table-totals-bar' : 'hidden';
    const totalsLbl = document.createElement('span');
    totalsLbl.textContent = (I18N[currentLang] && I18N[currentLang].subtotalLabel) || 'Subtotal';
    const totalsVal = document.createElement('strong');
    totalsBar.appendChild(totalsLbl);
    totalsBar.appendChild(totalsVal);

    const updateSubtotal = () => {
      if (!canAutoCalc) return;
      let sum = 0;
      let any = false;
      for (const r of rows) {
        const n = parseNum(r[cols[totalIdx]]);
        if (Number.isFinite(n)) {
          sum += n;
          any = true;
        }
      }
      totalsVal.textContent = any ? sum.toLocaleString(undefined, {maximumFractionDigits: 2}) : '0';
      if (any) {
        const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
        if (Object.prototype.hasOwnProperty.call(formData, 'subtotal')) {
          formData.subtotal = fmt(sum);
        }
        const discountVal = parseNum(formData.discount || formData.discount_amount || 0);
        const taxVal = parseNum(formData.tax || formData.tax_amount || formData.vat || 0);
        const grand = Math.max(0, sum - (Number.isFinite(discountVal) ? discountVal : 0) + (Number.isFinite(taxVal) ? taxVal : 0));
        for (const tKey of ['grand_total', 'total_amount', 'total_paid', 'amount_paid']) {
          if (Object.prototype.hasOwnProperty.call(formData, tKey)) {
            formData[tKey] = fmt(grand);
            const liveInput = document.querySelector(`[data-field-key="${tKey}"]`);
            if (liveInput && liveInput.tagName === 'INPUT') liveInput.value = fmt(grand);
          }
        }
        const subInput = document.querySelector('[data-field-key="subtotal"]');
        if (subInput && subInput.tagName === 'INPUT') subInput.value = fmt(sum);
      }
    };

    const renderRows = () => {
      tbody.textContent = '';
      rows.forEach((rowObj, rIdx) => {
        const tr = document.createElement('tr');
        const cellInputs = [];
        cols.forEach((col, cIdx) => {
          const td = document.createElement('td');
          const inp = document.createElement('input');
          inp.value = rowObj[col] !== undefined && rowObj[col] !== null ? String(rowObj[col]) : '';
          cellInputs.push(inp);
          inp.addEventListener('input', () => {
            rows[rIdx][col] = inp.value;
            if (qtyIdx >= 0 && priceIdx >= 0 && totalIdx >= 0 && (cIdx === qtyIdx || cIdx === priceIdx)) {
              const q = parseNum(rows[rIdx][cols[qtyIdx]]);
              const p = parseNum(rows[rIdx][cols[priceIdx]]);
              if (Number.isFinite(q) && Number.isFinite(p)) {
                const lt = q * p;
                const formatted = Number.isInteger(lt) ? String(lt) : lt.toFixed(2);
                rows[rIdx][cols[totalIdx]] = formatted;
                if (cellInputs[totalIdx]) cellInputs[totalIdx].value = formatted;
              }
            }
            updateSubtotal();
          });
          td.appendChild(inp);
          tr.appendChild(td);
        });
        const remTd = document.createElement('td');
        const remBtn = document.createElement('button');
        remBtn.type = 'button';
        remBtn.className = 'btn-sm';
        remBtn.textContent = '×';
        remBtn.title = 'Remove row';
        remBtn.addEventListener('click', () => {
          if (rows.length > 1) {
            rows.splice(rIdx, 1);
            renderRows();
          } else {
            rows[0] = {};
            renderRows();
          }
          updateSubtotal();
        });
        remTd.appendChild(remBtn);
        tr.appendChild(remTd);
        tbody.appendChild(tr);
      });
      updateSubtotal();
    };
    renderRows();
    table.appendChild(tbody);
    scrollWrap.appendChild(table);
    wrap.appendChild(scrollWrap);
    wrap.appendChild(totalsBar);

    const addRowControls = document.createElement('div');
    addRowControls.className = 'toolbar-controls mt-6';
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn-sm';
    addBtn.textContent = '+ Add Row';
    addBtn.addEventListener('click', () => {
      rows.push({});
      renderRows();
    });
    addRowControls.appendChild(addBtn);
    wrap.appendChild(addRowControls);
    return wrap;
  }

  if (type === 'signature') {
    const outer = document.createElement('div');
    outer.className = 'sig-control-wrap';

    const row = document.createElement('div');
    row.className = 'endpoint-row';
    const isSafeSigImg = (v) => typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,/i.test(v);
    const isDataImg = isSafeSigImg(val);
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.placeholder = field.placeholder || 'Type full name & credential to sign, or draw / upload below';
    inp.value = isDataImg ? '[Signature Image Attached]' : val !== undefined && val !== null ? String(val) : '';
    inp.addEventListener('input', () => {
      if (inp.value !== '[Signature Image Attached]') {
        formData[key] = inp.value;
        previewImg.classList.add('hidden');
      }
    });

    const stampBtn = document.createElement('button');
    stampBtn.type = 'button';
    stampBtn.className = 'btn-sm';
    stampBtn.textContent = 'Stamp My Name';
    stampBtn.addEventListener('click', () => {
      const staff = bootState && bootState.activeStaff;
      const who = staff
        ? staff.fullName + ' (' + getRoleLabel(staff.role) + ')'
        : (bootState && bootState.signedInEmail) || 'Authorised Staff';
      const stamped = who + ' · ' + new Date().toLocaleString();
      inp.value = stamped;
      formData[key] = stamped;
      previewImg.classList.add('hidden');
      padWrap.classList.add('hidden');
    });

    const drawToggleBtn = document.createElement('button');
    drawToggleBtn.type = 'button';
    drawToggleBtn.className = 'btn-sm';
    drawToggleBtn.textContent = (I18N[currentLang] && I18N[currentLang].drawSignatureBtn) || 'Draw Signature';

    const uploadInput = document.createElement('input');
    uploadInput.type = 'file';
    uploadInput.accept = 'image/png,image/jpeg,image/webp';
    uploadInput.className = 'hidden';
    const uploadBtn = document.createElement('button');
    uploadBtn.type = 'button';
    uploadBtn.className = 'btn-sm';
    uploadBtn.textContent = (I18N[currentLang] && I18N[currentLang].uploadSignatureBtn) || 'Upload Image';
    uploadBtn.addEventListener('click', () => uploadInput.click());
    uploadInput.addEventListener('change', () => {
      const file = uploadInput.files && uploadInput.files[0];
      if (!file) return;
      if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
        showToast('Invalid Image', 'Please choose a PNG, JPEG, or WebP signature image.', 'warn');
        uploadInput.value = '';
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        showToast('File Too Large', 'Signature image must be 2 MB or smaller.', 'warn');
        uploadInput.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (isSafeSigImg(result)) {
          formData[key] = result;
          previewImg.src = result;
          previewImg.classList.remove('hidden');
          padWrap.classList.add('hidden');
          inp.value = '[Signature Image Attached]';
        }
      };
      reader.readAsDataURL(file);
      uploadInput.value = '';
    });

    row.appendChild(inp);
    row.appendChild(stampBtn);
    row.appendChild(drawToggleBtn);
    row.appendChild(uploadBtn);
    row.appendChild(uploadInput);
    outer.appendChild(row);

    const previewImg = document.createElement('img');
    previewImg.className = 'sig-preview-img' + (isDataImg ? '' : ' hidden');
    previewImg.alt = 'Saved handwritten signature';
    if (isDataImg) previewImg.src = val;
    outer.appendChild(previewImg);

    const padWrap = document.createElement('div');
    padWrap.className = 'sig-pad-wrap hidden';
    const canvas = document.createElement('canvas');
    canvas.width = 420;
    canvas.height = 110;
    canvas.className = 'sig-pad-canvas';
    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = '#073656';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    let drawing = false;
    const getPos = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const pt = ev.touches ? ev.touches[0] : ev;
      return {
        x: ((pt.clientX - rect.left) / rect.width) * canvas.width,
        y: ((pt.clientY - rect.top) / rect.height) * canvas.height,
      };
    };
    const startDraw = (ev) => {
      drawing = true;
      const p = getPos(ev);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ev.preventDefault();
    };
    const moveDraw = (ev) => {
      if (!drawing) return;
      const p = getPos(ev);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ev.preventDefault();
    };
    const endDraw = () => {
      if (!drawing || !canvas.isConnected) {
        drawing = false;
        return;
      }
      drawing = false;
      const dataUrl = canvas.toDataURL('image/png');
      formData[key] = dataUrl;
      previewImg.src = dataUrl;
      previewImg.classList.remove('hidden');
      inp.value = '[Signature Image Attached]';
    };
    canvas.addEventListener('pointerdown', startDraw);
    canvas.addEventListener('pointermove', moveDraw);
    window.addEventListener('pointerup', endDraw);

    const padBtns = document.createElement('div');
    padBtns.className = 'toolbar-controls';
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'btn-sm';
    clearBtn.textContent = (I18N[currentLang] && I18N[currentLang].clearSignatureBtn) || 'Clear';
    clearBtn.addEventListener('click', () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      formData[key] = '';
      previewImg.classList.add('hidden');
      inp.value = '';
    });
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'btn-sm btn-sm-teal';
    doneBtn.textContent = 'Done';
    doneBtn.addEventListener('click', () => {
      padWrap.classList.add('hidden');
    });
    padBtns.appendChild(clearBtn);
    padBtns.appendChild(doneBtn);
    padWrap.appendChild(canvas);
    padWrap.appendChild(padBtns);
    outer.appendChild(padWrap);

    drawToggleBtn.addEventListener('click', () => {
      padWrap.classList.toggle('hidden');
    });
    return outer;
  }

  const inp = document.createElement('input');
  inp.type = type === 'date' || type === 'time' || type === 'number' ? type : 'text';
  inp.dataset.fieldKey = key;
  inp.placeholder = field.placeholder || '';
  inp.value = val !== undefined && val !== null ? String(val) : '';
  const applyInputAlertFlag = () => {
    if (!window.OpesPaperEngine) return;
    inp.classList.remove('flag-abnormal', 'flag-normal', 'flag-pending');
    const hint = (field.key || '') + ' ' + (field.label || '');
    const vTone = window.OpesPaperEngine.getVitalAlertTone(hint, inp.value);
    if (vTone === 'abnormal' || vTone === 'normal') {
      inp.classList.add('flag-' + vTone);
      return;
    }
    const rTone = window.OpesPaperEngine.detectResultFlagTone(inp.value, hint, false);
    if (rTone) inp.classList.add('flag-' + rTone);
  };
  applyInputAlertFlag();
  inp.addEventListener('input', () => {
    formData[key] = inp.value;
    applyInputAlertFlag();
    if (key === 'discount' || key === 'discount_amount' || key === 'tax' || key === 'tax_amount' || key === 'vat') {
      const sub = parseNum(formData.subtotal || 0);
      if (Number.isFinite(sub) && sub > 0) {
        const d = parseNum(formData.discount || formData.discount_amount || 0);
        const tx = parseNum(formData.tax || formData.tax_amount || formData.vat || 0);
        const grand = Math.max(0, sub - (Number.isFinite(d) ? d : 0) + (Number.isFinite(tx) ? tx : 0));
        const gStr = Number.isInteger(grand) ? String(grand) : grand.toFixed(2);
        for (const tKey of ['grand_total', 'total_amount', 'total_paid', 'amount_paid']) {
          if (Object.prototype.hasOwnProperty.call(formData, tKey)) {
            formData[tKey] = gStr;
            const live = document.querySelector(`[data-field-key="${tKey}"]`);
            if (live && live.tagName === 'INPUT') live.value = gStr;
          }
        }
      }
    }
  });
  if (field.unit) {
    const unitRow = document.createElement('div');
    unitRow.className = 'field-unit-row';
    const tag = document.createElement('span');
    tag.className = 'field-unit-tag';
    tag.textContent = String(field.unit);
    unitRow.appendChild(inp);
    unitRow.appendChild(tag);
    return unitRow;
  }
  return inp;
}

function buildDocumentQrPayload() {
  if (!activeEditor) return 'OPES-CDMS';
  const {template: tpl, uid, docMeta} = activeEditor;
  const host = (bootState && bootState.config && bootState.config.syncEndpoint) || 'https://opescdms.com';
  const sha = (docMeta && docMeta.docSha256 ? docMeta.docSha256 : '').slice(0, 16);
  const keyId =
    (docMeta && docMeta.signerKeyId) ||
    (bootState && bootState.trust && bootState.trust.keyId) ||
    'OPES-WS';
  if (uid) {
    return (
      host +
      '/verify?uid=' +
      encodeURIComponent(uid) +
      '&code=' +
      encodeURIComponent(tpl.code) +
      (sha ? '&sha=' + encodeURIComponent(sha) : '') +
      '&key=' +
      encodeURIComponent(keyId)
    );
  }
  return host + '/forms/' + encodeURIComponent(tpl.code) + '?v=' + encodeURIComponent(tpl.current_version || 1);
}

async function renderA4Preview() {
  if (!activeEditor) return;
  const {template: tpl, formData, uid, docMeta} = activeEditor;
  const sheet = $('a4PreviewSheet');
  sheet.textContent = '';
  const selectedSize = ($('editorPaperSizeSelect') && $('editorPaperSizeSelect').value) || 'A4';
  const copyStamp = ($('editorCopyStampSelect') && $('editorCopyStampSelect').value) || 'NONE';
  const isThermal = selectedSize === 'THERMAL_80' || selectedSize === 'THERMAL_58';
  const isCert = String(tpl.document_type || '').toUpperCase() === 'CERTIFICATE';
  sheet.classList.remove('size-a5', 'size-a6', 'size-letter', 'size-thermal-80', 'size-thermal-58', 'is-certificate');
  if (PAPER_SIZE_CLASS[selectedSize]) {
    sheet.classList.add(PAPER_SIZE_CLASS[selectedSize]);
  }
  sheet.classList.toggle('landscape', !isThermal && String(tpl.orientation || '').toUpperCase() === 'LANDSCAPE');
  if (isCert && !isThermal) sheet.classList.add('is-certificate');
  applyPrintPrefsToElement(sheet, getPrintPrefs());

  const branding = (bootState && bootState.branding) || {};
  const hospitalName =
    branding.hospitalName ||
    (bootState && bootState.onboarding && bootState.onboarding.hospitalName) ||
    'OPES CDMS Clinical Facility';

  if (window.OpesPaperEngine) {
    window.OpesPaperEngine.applyBrandingTheme(sheet, branding);
    const wm = window.OpesPaperEngine.buildWatermarkElement(branding);
    if (wm) sheet.appendChild(wm);
  }

  const qrPayload = buildDocumentQrPayload();
  let qrDataUrl = activeEditor.qrDataUrl || '';
  try {
    const qrRes = await window.opesDesktop.generateQrDataUrl({text: qrPayload, size: 156});
    if (qrRes && qrRes.dataUrl) {
      qrDataUrl = qrRes.dataUrl;
      activeEditor.qrDataUrl = qrDataUrl;
    }
  } catch {
    // Render cleanly even if QR call fails
  }

  if (window.OpesPaperEngine) {
    const lh = window.OpesPaperEngine.buildBrandedLetterhead(branding, {
      hospitalName,
      templateCode: tpl.code,
      version: tpl.current_version || 1,
      departmentCode: tpl.department_code || 'GEN',
      uid: uid || 'Draft · Unsaved',
      status: ($('edStatus') && $('edStatus').value) || 'DRAFT',
      paperSize: selectedSize,
      copyStamp,
      qrDataUrl,
    });
    sheet.appendChild(lh);
  }

  const banner = document.createElement('div');
  banner.className = 'paper-doc-banner';
  const bLeft = document.createElement('div');
  bLeft.className = 'paper-doc-banner-main';
  const bTitle = document.createElement('div');
  bTitle.className = 'paper-doc-banner-title';
  bTitle.textContent = tpl.title;
  bLeft.appendChild(bTitle);
  if (tpl.description) {
    const desc = document.createElement('div');
    desc.className = 'a4-doc-desc';
    desc.textContent = tpl.description;
    bLeft.appendChild(desc);
  }
  const bBadge = document.createElement('span');
  bBadge.className = 'paper-doc-banner-badge';
  bBadge.textContent = (tpl.code || 'FORM') + ' · ' + (tpl.document_type || 'FORM') + ' · ' + selectedSize.replace('_', ' ');
  banner.appendChild(bLeft);
  banner.appendChild(bBadge);
  sheet.appendChild(banner);

  const NON_PATIENT_DEPTS = new Set(['FIN', 'HR', 'FAC', 'IT', 'QA', 'ADMIN', 'INV']);
  const isNonPatientDoc =
    NON_PATIENT_DEPTS.has(String(tpl.department_code || '').toUpperCase()) ||
    /receipt|quotation|proforma|invoice|delivery note|memo|roster/i.test(
      String(tpl.title || '') + ' ' + String(tpl.category || ''),
    );

  // Web ClinicalFormRenderer 1:1 structured summary grid (clean hairline cells, no heavy spreadsheet borders)
  const pGrid = document.createElement('div');
  pGrid.className = isThermal ? 'a4-patient-strip is-thermal' : 'a4-patient-strip';
  const pItems = isNonPatientDoc
    ? [
        ['Client / Recipient', $('edPatientName').value.trim() || '—'],
        ['Ref / ID', $('edPatientMrn').value.trim() || '—'],
        ['Date', $('edPatientDob').value || new Date().toISOString().slice(0, 10)],
        ['Order / Ref #', $('edEncounter').value.trim() || '—'],
        ['Record UID', uid || 'Unsaved Draft'],
        ['Document Status', ($('edStatus') && $('edStatus').value) || 'DRAFT'],
      ]
    : [
        ['Patient Full Name', $('edPatientName').value.trim() || '—'],
        ['Medical Record No. (MRN)', $('edPatientMrn').value.trim() || '—'],
        ['Date of Birth', $('edPatientDob').value || '—'],
        ['Encounter / Visit No.', $('edEncounter').value.trim() || '—'],
        ['Record UID', uid || 'Unsaved Draft'],
        ['Document Status', ($('edStatus') && $('edStatus').value) || 'DRAFT'],
      ];
  for (const [k, v] of pItems) {
    const cell = document.createElement('div');
    cell.className = 'a4-strip-cell';
    const lbl = document.createElement('div');
    lbl.className = 'a4-strip-label';
    lbl.textContent = k;
    const val = document.createElement('div');
    val.className = 'a4-strip-value';
    val.textContent = v;
    cell.appendChild(lbl);
    cell.appendChild(val);
    pGrid.appendChild(cell);
  }
  sheet.appendChild(pGrid);

  const sections = getFormSections(tpl);
  sections.forEach((sec, secIdx) => {
    const secTone = window.OpesPaperEngine
      ? window.OpesPaperEngine.getSemanticSectionTone(sec.title)
      : 'neutral';
    const toneMeta = window.OpesPaperEngine && window.OpesPaperEngine.TONE_META[secTone];
    const secDiv = document.createElement('section');
    const rawTitleCheck = String(sec.title || '');
    const forceBreak =
      secIdx > 0 && (Boolean(sec.pageBreakBefore) || /^(appendix|annex|register ledger|continuation sheet)\b/i.test(rawTitleCheck.trim()));
    secDiv.className = 'a4-sec tone-' + secTone + (forceBreak ? ' print-page-break' : '');

    const secHead = document.createElement('div');
    secHead.className = 'a4-sec-title';
    const secHeadingTxt = document.createElement('span');
    const rawTitle = String(sec.title || 'Clinical Section');
    secHeadingTxt.textContent = /^\d+\./.test(rawTitle.trim()) ? rawTitle : secIdx + 1 + '. ' + rawTitle;
    secHead.appendChild(secHeadingTxt);
    if (toneMeta && toneMeta.label) {
      const secTag = document.createElement('span');
      secTag.className = 'paper-section-tag';
      secTag.textContent = toneMeta.label;
      secHead.appendChild(secTag);
    }
    secDiv.appendChild(secHead);

    const fields = sec.fields || [];
    const regularFields = [];
    const tableFields = [];
    for (const f of fields) {
      if (isTableFieldType(f.type)) tableFields.push(f);
      else regularFields.push(f);
    }

    if (regularFields.length > 0) {
      const cols = window.OpesPaperEngine
        ? window.OpesPaperEngine.resolveSectionCols(sec, selectedSize)
        : 2;
      const grid = document.createElement('div');
      grid.className = 'a4-preview-grid cols-' + cols;

      for (const f of regularFields) {
        const key = f.key || f.id || f.label || 'field';
        const rawVal = formData[key];
        const span = window.OpesPaperEngine
          ? window.OpesPaperEngine.resolveFieldSpan(f, cols)
          : f.type === 'textarea' || f.type === 'signature'
            ? cols
            : 1;
        const fieldTone = window.OpesPaperEngine
          ? window.OpesPaperEngine.getSemanticFieldTone(sec.title, f)
          : secTone;
        const isCheck = f.type === 'checkbox' || f.type === 'checklist_row';

        const cell = document.createElement('div');
        cell.className = 'a4-field-cell paper-span-' + span + ' field-tone-' + fieldTone;

        if (isCheck) {
          const checkRow = document.createElement('div');
          checkRow.className = 'a4-check-row';
          const box = document.createElement('span');
          box.className = 'a4-check-box' + (rawVal ? ' is-checked' : '');
          box.textContent = rawVal ? '✓' : '';
          const txtWrap = document.createElement('span');
          txtWrap.className = 'a4-check-label';
          txtWrap.textContent = (f.label || key) + (f.description ? ' — ' + f.description : '');
          checkRow.appendChild(box);
          checkRow.appendChild(txtWrap);
          cell.appendChild(checkRow);
        } else {
          const lbl = document.createElement('div');
          lbl.className = 'a4-field-label';
          lbl.textContent = (f.label || key) + (f.required ? ' *' : '');
          cell.appendChild(lbl);

          const val = document.createElement('div');
          val.className = 'a4-field-value' + (f.type === 'textarea' ? ' is-multiline' : '');

          if (f.type === 'signature') {
            val.classList.add('is-signature');
            if (typeof rawVal === 'string' && /^data:image\/(png|jpeg|webp);base64,/i.test(rawVal)) {
              const sigImg = document.createElement('img');
              sigImg.src = rawVal;
              sigImg.alt = 'Authorized signature';
              sigImg.className = 'sig-preview-img';
              val.appendChild(sigImg);
            } else {
              const sigLine = document.createElement('div');
              sigLine.className = 'a4-sig-placeholder';
              sigLine.textContent = 'Signed / Date:';
              val.appendChild(sigLine);
            }
          } else if (rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== '') {
            val.textContent = String(rawVal) + (f.unit ? ' ' + f.unit : '');
            if (window.OpesPaperEngine) {
              const hint = (f.key || '') + ' ' + (f.label || '');
              const vFlag = window.OpesPaperEngine.getVitalAlertTone(hint, rawVal);
              const rFlag =
                vFlag === 'abnormal' || vFlag === 'normal'
                  ? vFlag
                  : window.OpesPaperEngine.detectResultFlagTone(rawVal, hint, false);
              if (rFlag) val.classList.add('flag-' + rFlag);
            }
          } else {
            val.classList.add('is-empty');
            val.textContent = '—';
          }
          cell.appendChild(val);
        }
        grid.appendChild(cell);
      }
      secDiv.appendChild(grid);
    }

    for (const tf of tableFields) {
      const key = tf.key || tf.id || tf.label || 'table';
      const cols = getTableColumns(tf);
      const rows = Array.isArray(formData[key]) && formData[key].length ? formData[key] : [{}];

      const subLbl = document.createElement('div');
      subLbl.className = 'a4-table-title';
      subLbl.textContent = tf.label || key;
      secDiv.appendChild(subLbl);

      const tbl = document.createElement('table');
      tbl.className = 'table-editor a4-clinical-table';
      const thead = document.createElement('thead');
      const htr = document.createElement('tr');
      for (const c of cols) {
        const th = document.createElement('th');
        th.textContent = c;
        htr.appendChild(th);
      }
      thead.appendChild(htr);
      tbl.appendChild(thead);

      const tbody = document.createElement('tbody');
      const totalIdx = cols.findIndex((c) => /line\s*total|\btotal\b|\bamount\b|\bamt\b|\bmontant\b/i.test(String(c || '')));
      let tableSum = 0;
      let hasSum = false;
      for (const r of rows) {
        const tr = document.createElement('tr');
        cols.forEach((c, cIdx) => {
          const td = document.createElement('td');
          const cellText = r && r[c] !== undefined && r[c] !== null && String(r[c]) !== '' ? String(r[c]) : '—';
          td.textContent = cellText;
          if (cIdx === totalIdx && cellText !== '—') {
            const n = parseFloat(cellText.replace(/[^0-9.-]/g, ''));
            if (Number.isFinite(n)) {
              tableSum += n;
              hasSum = true;
            }
          }
          if (window.OpesPaperEngine && cellText !== '—') {
            const vAlert = window.OpesPaperEngine.getVitalAlertTone(c, cellText);
            if (vAlert === 'abnormal' || vAlert === 'normal') td.classList.add('flag-' + vAlert);
          }
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      }
      if (hasSum && cols.length >= 2) {
        const trTot = document.createElement('tr');
        trTot.className = 'a4-table-subtotal';
        const tdLbl = document.createElement('td');
        tdLbl.colSpan = Math.max(1, cols.length - 1);
        tdLbl.textContent = (I18N[currentLang] && I18N[currentLang].subtotalLabel) || 'Subtotal';
        const tdVal = document.createElement('td');
        tdVal.textContent = tableSum.toLocaleString(undefined, {maximumFractionDigits: 2});
        trTot.appendChild(tdLbl);
        trTot.appendChild(tdVal);
        tbody.appendChild(trTot);
      }
      tbl.appendChild(tbody);
      secDiv.appendChild(tbl);
    }

    sheet.appendChild(secDiv);
  });

  // Director Official Signature & Hospital Seal Stamp Block
  const dirSignoffData = formData && (formData.__directorSignoff || formData._directorSignoff);
  if (window.OpesPaperEngine && dirSignoffData) {
    const dirBlock = window.OpesPaperEngine.buildDirectorSignoffBlock(dirSignoffData, branding);
    if (dirBlock) sheet.appendChild(dirBlock);
  }

  // Ed25519 Document Trust Seal Bar
  const trustBar = document.createElement('div');
  trustBar.className = 'a4-trust-bar';
  const sealLeft = document.createElement('span');
  if (docMeta && docMeta.docSha256) {
    sealLeft.textContent =
      'Ed25519 Seal: ' +
      (docMeta.signerKeyId || 'OPES-WS') +
      ' · SHA-256: ' +
      docMeta.docSha256.slice(0, 24) +
      '…';
  } else {
    sealLeft.textContent = 'Click "Save & Sign" to apply Workstation Ed25519 Cryptographic Seal';
  }
  const sealRight = document.createElement('span');
  sealRight.textContent = docMeta && docMeta.signedAt ? 'Sealed: ' + new Date(docMeta.signedAt).toLocaleString() : 'QR Verified Layout';
  trustBar.appendChild(sealLeft);
  trustBar.appendChild(sealRight);
  sheet.appendChild(trustBar);

  const foot = document.createElement('div');
  foot.className = 'a4-footer';
  const fLeft = document.createElement('span');
  fLeft.textContent = branding.footerDisclaimer || 'Powered by OPES Health Systems · opeshealthsystems.com';
  const fRight = document.createElement('span');
  fRight.className = '';
  fRight.textContent = 'opescdms.com · ' + (uid || tpl.code);
  foot.appendChild(fLeft);
  foot.appendChild(fRight);
  sheet.appendChild(foot);
}

async function setEditorMode(mode) {
  if (!activeEditor) return;
  activeEditor.mode = mode === 'preview' ? 'preview' : 'edit';
  const isPreview = activeEditor.mode === 'preview';
  $('modeEditBtn').classList.toggle('active', !isPreview);
  $('modePreviewBtn').classList.toggle('active', isPreview);
  $('editorEditPane').classList.toggle('hidden', isPreview);
  $('editorPreviewPane').classList.toggle('hidden', !isPreview);
  if (isPreview) await renderA4Preview();
}

function waitPaintFrames() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
}

async function triggerPrintActiveView() {
  try {
    if (activeEditor && !$('panelEditor').classList.contains('hidden')) {
      await setEditorMode('preview');
      await waitPaintFrames();
      const paperSize = ($('editorPaperSizeSelect') && $('editorPaperSizeSelect').value) || 'A4';
      const isThermal = paperSize === 'THERMAL_80' || paperSize === 'THERMAL_58';
      await window.opesDesktop.printView({
        landscape: !isThermal && String(activeEditor.template.orientation || '').toUpperCase() === 'LANDSCAPE',
      });
    } else {
      await window.opesDesktop.printView({landscape: false});
    }
  } catch (err) {
    showNotice($('syncBanner'), (err && err.message) || 'Print dialog failed to open.', 'warn');
  }
}

async function openFormEditor(templateCode, existingDoc, initialMode) {
  try {
    const tpl = await window.opesDesktop.getTemplate(templateCode);
    if (!tpl) {
      showNotice($('syncBanner'), 'Document template ' + templateCode + ' was not found in local database.', 'warn');
      return;
    }
    const formData = existingDoc && existingDoc.formData ? JSON.parse(JSON.stringify(existingDoc.formData)) : {};
    const isReadOnlyShared = Boolean(
      existingDoc && Number(existingDoc.is_shared) === 1 && existingDoc.shared_permission === 'VIEW',
    );
    const hasSavedUid = Boolean(existingDoc && existingDoc.uid);
    activeEditor = {
      uid: hasSavedUid ? existingDoc.uid : null,
      template: tpl,
      formData,
      mode: initialMode === 'preview' ? 'preview' : isReadOnlyShared ? 'preview' : 'edit',
      isReadOnlyShared,
      qrDataUrl: '',
      docMeta: hasSavedUid
        ? {
            docSha256: existingDoc.doc_sha256 || '',
            docSignatureB64: existingDoc.doc_signature_b64 || '',
            signerKeyId: existingDoc.signer_key_id || '',
            signedAt: existingDoc.signed_at || '',
          }
        : null,
    };

    hideNotice($('editorAiBanner'));
    const sharedBanner = $('editorSharedBanner');
    if (existingDoc && Number(existingDoc.is_shared) === 1) {
      const perm = existingDoc.shared_permission || 'VIEW';
      const byWho = existingDoc.shared_by_name ? ' by ' + existingDoc.shared_by_name : '';
      sharedBanner.textContent = isReadOnlyShared
        ? 'Shared from Web' + byWho + ' · VIEW-only access. You can preview, verify, print, or export this record, but editing is locked.'
        : 'Shared from Web' + byWho + ' · ' + perm + ' access. Edits saved here will sync back when you click Sync & Verify Online.';
      sharedBanner.classList.remove('hidden');
    } else {
      sharedBanner.classList.add('hidden');
      sharedBanner.textContent = '';
    }
    $('editorSaveBtn').disabled = isReadOnlyShared;
    $('editorMobileQrBtn').disabled = isReadOnlyShared;
    const rawTplSize = String(tpl.page_size || 'A4').toUpperCase();
    const mappedSize = ['A4', 'A5', 'A6', 'LETTER', 'THERMAL_80', 'THERMAL_58'].includes(rawTplSize)
      ? rawTplSize
      : 'A4';
    if ($('editorPaperSizeSelect')) {
      $('editorPaperSizeSelect').value = mappedSize;
    }
    $('editorTitle').textContent = tpl.title;
    $('editorSub').textContent =
      tpl.code +
      ' · ' +
      tpl.department_code +
      ' · ' +
      (tpl.document_type || 'FORM') +
      ' · v' +
      tpl.current_version +
      (hasSavedUid ? ' · Saved Record ' + existingDoc.uid : ' · New Offline Document');

    const govSchema = (tpl.schemaJson && typeof tpl.schemaJson === 'object' ? tpl.schemaJson : {}) || {};
    $('editorGovernanceMeta').textContent =
      'Governance: ' +
      (govSchema.requiresCosign ? 'Co-Signature Required' : 'Standard Clinician Sign-Off') +
      ' · Retention: ' +
      (govSchema.retentionYears ? govSchema.retentionYears + ' years' : 'Hospital policy default') +
      ' · Page: ' +
      (tpl.page_size || 'A4') +
      ' (' +
      (tpl.orientation || 'PORTRAIT') +
      ')';

    $('edPatientName').value = existingDoc ? existingDoc.patient_name || '' : '';
    $('edPatientMrn').value = existingDoc ? existingDoc.patient_mrn || '' : '';
    $('edPatientDob').value = existingDoc ? existingDoc.patient_dob || '' : '';
    $('edEncounter').value = existingDoc ? existingDoc.encounter_number || '' : '';
    $('edStatus').value = existingDoc ? existingDoc.status || 'DRAFT' : 'DRAFT';
    setEditorAutosaveState('saved');
    $('editorSaveHint').textContent = hasSavedUid
      ? 'Editing saved record ' +
        existingDoc.uid +
        ' (v' +
        (existingDoc.version_number || 1) +
        ')' +
        (existingDoc.signer_key_id ? ' · Sealed with ' + existingDoc.signer_key_id : '')
      : 'Fill out fields and click Save & Sign to seal with Ed25519 in your local offline database.';

    // Render 1:1 Web Branded Paper Chrome inside Edit Canvas
    refreshEditorPaperChrome();
    syncPrintPrefsUiAndSheets();
    refreshEditorPresetSelect();
    refreshEditorValidationBadge();
    recordRecentForm(tpl);
    syncEditorPinButton();

    const root = $('editorFieldsRoot');
    root.textContent = '';
    const sections = getFormSections(tpl);
    const activePaperSize = ($('editorPaperSizeSelect') && $('editorPaperSizeSelect').value) || mappedSize;

    sections.forEach((sec, secIdx) => {
      const secTone = window.OpesPaperEngine
        ? window.OpesPaperEngine.getSemanticSectionTone(sec.title)
        : 'neutral';
      const toneMeta = window.OpesPaperEngine && window.OpesPaperEngine.TONE_META[secTone];

      const box = document.createElement('div');
      box.className = 'paper-section tone-' + secTone;

      const head = document.createElement('div');
      head.className = 'paper-section-head';
      const title = document.createElement('span');
      const rawTitle = String(sec.title || 'Clinical Section');
      title.textContent = /^\d+\./.test(rawTitle.trim()) ? rawTitle : secIdx + 1 + '. ' + rawTitle;
      head.appendChild(title);
      if (toneMeta && toneMeta.label) {
        const tag = document.createElement('span');
        tag.className = 'paper-section-tag';
        tag.textContent = toneMeta.label;
        head.appendChild(tag);
      }
      box.appendChild(head);

      const body = document.createElement('div');
      body.className = 'paper-section-body';

      const cols = window.OpesPaperEngine
        ? window.OpesPaperEngine.resolveSectionCols(sec, activePaperSize)
        : 2;
      const grid = document.createElement('div');
      grid.className = 'paper-grid cols-' + cols;

      for (const field of sec.fields || []) {
        const key = field.key || field.id || field.label || 'field';
        if (!existingDoc && formData[key] === undefined && field.defaultValue !== undefined) {
          formData[key] = field.defaultValue;
        }
        const grp = document.createElement('div');
        const isCheck = field.type === 'checkbox' || field.type === 'checklist_row';
        const span = window.OpesPaperEngine
          ? window.OpesPaperEngine.resolveFieldSpan(field, cols)
          : Number(field.span) >= 2 || field.type === 'textarea' || field.type === 'signature' || isTableFieldType(field.type)
            ? cols
            : 1;
        const fieldTone = window.OpesPaperEngine
          ? window.OpesPaperEngine.getSemanticFieldTone(sec.title, field)
          : secTone;
        grp.className = 'field-group paper-span-' + span + ' field-tone-' + fieldTone;
        if (!isCheck) {
          const lbl = document.createElement('label');
          lbl.textContent = (field.label || field.key || 'Field') + (field.required ? ' *' : '');
          grp.appendChild(lbl);
        }
        grp.appendChild(renderFieldControl(field, formData));
        if (field.helperText) {
          const helper = document.createElement('div');
          helper.className = 'field-helper';
          helper.textContent = String(field.helperText);
          grp.appendChild(helper);
        }
        grid.appendChild(grp);
      }
      body.appendChild(grid);
      box.appendChild(body);
      root.appendChild(box);
    });

    if (window.OpesV110 && $('editorCollabBox') && !$('editorCollabBox').classList.contains('hidden')) {
      window.OpesV110.loadEditorCollabData().catch(() => {});
    }

    // Check if an unsaved offline recovery draft exists for this template/record
    const recoveryBar = $('editorDraftRecoveryBar');
    recoveryBar.classList.add('hidden');
    try {
      const rawDraft = localStorage.getItem(getDraftStorageKey(tpl.code, existingDoc ? existingDoc.uid : null));
      if (rawDraft) {
        const parsedDraft = JSON.parse(rawDraft);
        if (parsedDraft && parsedDraft.savedAt) {
          activeEditor.pendingRecoveredDraft = parsedDraft;
          $('editorDraftRecoveryText').textContent =
            'Recovered an unsaved offline draft from ' + new Date(parsedDraft.savedAt).toLocaleString() + '.';
          recoveryBar.classList.remove('hidden');
        }
      }
    } catch {
      // ignore malformed local draft
    }

    switchPanel('editor');
    await setEditorMode(activeEditor.mode);
    const scroller = document.querySelector('.main-scroll');
    if (scroller) scroller.scrollTop = 0;
  } catch (err) {
    showNotice($('syncBanner'), err.message || 'Unable to open clinical form.', 'err');
  }
}

async function saveActiveDocument() {
  if (!activeEditor) return null;
  if (activeEditor.isReadOnlyShared) {
    showNotice($('syncBanner'), 'This web-shared document is VIEW-only and cannot be modified.', 'warn');
    return null;
  }
  try {
    const saved = await window.opesDesktop.saveLocalDocument({
      uid: activeEditor.uid || undefined,
      templateCode: activeEditor.template.code,
      title: activeEditor.template.title,
      departmentCode: activeEditor.template.department_code,
      patientName: $('edPatientName').value.trim(),
      patientMrn: $('edPatientMrn').value.trim(),
      patientDob: $('edPatientDob').value,
      encounterNumber: $('edEncounter').value.trim(),
      status: $('edStatus').value,
      formData: activeEditor.formData,
    });
    const prevUid = activeEditor.uid;
    activeEditor.uid = saved.uid;
    clearDraftAutosave(activeEditor.template.code, prevUid);
    clearDraftAutosave(activeEditor.template.code, saved.uid);
    $('editorDraftRecoveryBar').classList.add('hidden');
    activeEditor.docMeta = {
      docSha256: saved.docSha256 || '',
      docSignatureB64: saved.docSignatureB64 || '',
      signerKeyId: saved.signerKeyId || '',
      signedAt: saved.signedAt || '',
    };
    $('editorSub').textContent =
      activeEditor.template.code +
      ' · ' +
      activeEditor.template.department_code +
      ' · Saved Record ' +
      saved.uid +
      ' (v' +
      saved.versionNumber +
      ')';
    $('editorSaveHint').textContent =
      'Saved & Ed25519-sealed at ' +
      new Date(saved.updatedAt).toLocaleTimeString() +
      ' · Record ' +
      saved.uid +
      ' (v' +
      saved.versionNumber +
      ')';

    if (activeEditor.mode === 'preview') await renderA4Preview();
    refreshEditorPaperChrome();
    if (window.OpesV110 && $('editorCollabBox') && !$('editorCollabBox').classList.contains('hidden')) {
      window.OpesV110.loadEditorCollabData().catch(() => {});
    }

    const refreshed = await window.opesDesktop.getBootstrap();
    renderStatus(refreshed);
    setEditorAutosaveState('saved', new Date(saved.updatedAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}));
    refreshEditorValidationBadge();
    showNotice(
      $('syncBanner'),
      'Saved & cryptographically sealed ' + saved.uid + ' (v' + saved.versionNumber + ') in local SQLite.',
      'ok',
    );
    showToast(t('toastSavedTitle'), saved.uid + ' (v' + saved.versionNumber + ')', 'ok');
    return saved;
  } catch (err) {
    showNotice($('syncBanner'), err.message || 'Unable to save document offline.', 'warn');
    return null;
  }
}

function runOfflineCompletenessCheck(tpl, formData, headerVals) {
  const missing = [];
  if (!headerVals.patientName) missing.push('Patient Full Name');
  if (!headerVals.patientMrn) missing.push('Medical Record No. (MRN)');
  let totalFields = 0;
  let filledFields = 0;
  const sections = getFormSections(tpl);
  for (const sec of sections) {
    for (const f of sec.fields || []) {
      totalFields++;
      const key = f.key || f.id || f.label || '';
      const val = formData[key];
      const hasVal = Array.isArray(val)
        ? val.some((row) => row && Object.values(row).some((x) => String(x || '').trim() !== ''))
        : typeof val === 'boolean'
          ? val
          : val !== undefined && val !== null && String(val).trim() !== '';
      if (hasVal) filledFields++;
      else if (f.required || f.type === 'signature') {
        missing.push(f.label || key);
      }
    }
  }
  const pct = totalFields > 0 ? Math.round((filledFields / totalFields) * 100) : 100;
  return {totalFields, filledFields, pct, missing};
}

function serializeActiveFormForAi() {
  if (!activeEditor) return '';
  const lines = [
    'Template: ' + activeEditor.template.title + ' (' + activeEditor.template.code + ')',
    'Department: ' + activeEditor.template.department_code,
    'Patient: ' + ($('edPatientName').value.trim() || 'Not entered') + ' | MRN: ' + ($('edPatientMrn').value.trim() || 'Not entered'),
    'Status: ' + $('edStatus').value,
  ];
  for (const sec of getFormSections(activeEditor.template)) {
    lines.push('\n[' + (sec.title || 'Section') + ']');
    for (const f of sec.fields || []) {
      const key = f.key || f.id || f.label || '';
      const val = activeEditor.formData[key];
      if (val !== undefined && val !== null && val !== '') {
        lines.push((f.label || key) + ': ' + (typeof val === 'object' ? JSON.stringify(val) : String(val)));
      }
    }
  }
  return lines.join('\n');
}

function formatAiResponse(data) {
  if (!data) return 'No response returned.';
  if (typeof data === 'string') return data;
  const parts = [];
  if (data.verdict) parts.push('Verdict: ' + String(data.verdict));
  if (data.summary) parts.push('Summary:\n' + String(data.summary));
  if (data.handoffSummary) parts.push('Clinical Handoff Summary:\n' + String(data.handoffSummary));
  if (data.coaching) parts.push(typeof data.coaching === 'string' ? data.coaching : JSON.stringify(data.coaching, null, 2));
  if (data.explanation) parts.push('Plain-Language Explanation:\n' + String(data.explanation));
  if (data.answer) parts.push('Policy Answer:\n' + String(data.answer));
  const listFields = [
    ['issues', 'Documentation Issues'],
    ['findings', 'Privacy / Compliance Findings'],
    ['keyTakeaways', 'Key Takeaways'],
    ['redFlags', 'Red Flags / Urgent Actions'],
    ['recommendations', 'Recommendations'],
    ['citations', 'Policy Citations'],
  ];
  for (const [field, heading] of listFields) {
    if (Array.isArray(data[field]) && data[field].length) {
      parts.push(
        heading +
          ':\n- ' +
          data[field]
            .map((item) => {
              if (typeof item === 'string') return item;
              if (item && typeof item === 'object') {
                return item.message || item.detail || item.title || item.field || JSON.stringify(item);
              }
              return String(item);
            })
            .join('\n- '),
      );
    }
  }
  if (parts.length) return parts.join('\n\n');
  return JSON.stringify(data, null, 2);
}

let catalogRequestSeq = 0;

function syncFormsFilterUi(query, deptCode, typeVal) {
  const clearBtn = $('formsClearFiltersBtn');
  if (clearBtn) {
    clearBtn.classList.toggle('hidden', !(query || deptCode || typeVal));
  }
  const chipsWrap = $('formsQuickChips');
  if (chipsWrap) {
    for (const btn of chipsWrap.querySelectorAll('[data-quick-type]')) {
      const qd = btn.getAttribute('data-quick-dept') || '';
      const qt = btn.getAttribute('data-quick-type') || '';
      const isMatch = qd === (deptCode || '') && qt === (typeVal || '');
      btn.classList.toggle('active', isMatch);
    }
  }
  if (typeof renderSideCatalogDropdown === 'function') {
    renderSideCatalogDropdown();
  }
}

function sortTemplatesList(rows, sortKey) {
  const list = Array.isArray(rows) ? rows.slice() : [];
  if (sortKey === 'TITLE_ASC') {
    list.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), undefined, {sensitivity: 'base'}));
  } else if (sortKey === 'TITLE_DESC') {
    list.sort((a, b) => String(b.title || '').localeCompare(String(a.title || ''), undefined, {sensitivity: 'base'}));
  } else if (sortKey === 'CODE_ASC') {
    list.sort((a, b) => String(a.code || '').localeCompare(String(b.code || ''), undefined, {sensitivity: 'base'}));
  } else if (sortKey === 'DEPT_ASC') {
    list.sort((a, b) => {
      const d = String(a.department_code || '').localeCompare(String(b.department_code || ''), undefined, {sensitivity: 'base'});
      return d !== 0 ? d : String(a.title || '').localeCompare(String(b.title || ''), undefined, {sensitivity: 'base'});
    });
  } else if (sortKey === 'CREATED_DESC') {
    list.sort((a, b) => {
      const da = String(a.updated_at || a.created_at || '');
      const db = String(b.updated_at || b.created_at || '');
      const cmp = db.localeCompare(da);
      if (cmp !== 0) return cmp;
      const customDiff = Number(b.is_custom || 0) - Number(a.is_custom || 0);
      if (customDiff !== 0) return customDiff;
      return String(b.code || '').localeCompare(String(a.code || ''), undefined, {sensitivity: 'base'});
    });
  } else if (sortKey === 'CREATED_ASC') {
    list.sort((a, b) => {
      const da = String(a.updated_at || a.created_at || '');
      const db = String(b.updated_at || b.created_at || '');
      const cmp = da.localeCompare(db);
      if (cmp !== 0) return cmp;
      const customDiff = Number(a.is_custom || 0) - Number(b.is_custom || 0);
      if (customDiff !== 0) return customDiff;
      return String(a.code || '').localeCompare(String(b.code || ''), undefined, {sensitivity: 'base'});
    });
  }
  return list;
}

let formsChipCountsLoaded = false;
async function refreshFormsQuickChipCounts(force) {
  if (formsChipCountsLoaded && !force) return;
  const wrap = $('formsQuickChips');
  if (!wrap || !window.opesDesktop || typeof window.opesDesktop.searchTemplates !== 'function') return;
  const chips = Array.from(wrap.querySelectorAll('.chip-btn[data-quick-type]'));
  if (!chips.length) return;
  try {
    await Promise.all(
      chips.map(async (chip) => {
        const qd = chip.getAttribute('data-quick-dept') || '';
        const qt = chip.getAttribute('data-quick-type') || '';
        const res = await window.opesDesktop.searchTemplates({
          query: '',
          departmentCode: qd,
          documentType: qt,
          limit: 1,
          offset: 0,
        });
        const total = Array.isArray(res) ? res.length : Number((res && res.total) || 0);
        let badge = chip.querySelector('.chip-count-badge');
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'chip-count-badge';
          chip.appendChild(badge);
        }
        badge.textContent = String(total);
      }),
    );
    formsChipCountsLoaded = true;
  } catch {
    // Non-fatal badge fetch
  }
}

async function loadTemplates(query, deptCode, append, docType) {
  updateDepartmentCountBadges();
  if (!append) {
    catalogOffset = 0;
  }
  const reqSeq = ++catalogRequestSeq;
  const typeVal = docType !== undefined ? docType : $('docTypeFilter').value || '';
  const sortVal = ($('formsSortSelect') && $('formsSortSelect').value) || 'DEFAULT';
  syncFormsFilterUi(query || '', deptCode || '', typeVal);
  refreshFormsDraftBanner();
  renderFormsPinAndRecentStrips();
  refreshFormsQuickChipCounts(false);
  const result = await window.opesDesktop.searchTemplates({
    query: query || '',
    departmentCode: deptCode || '',
    documentType: typeVal,
    sortBy: sortVal,
    limit: CATALOG_PAGE_SIZE,
    offset: catalogOffset,
  });
  if (reqSeq !== catalogRequestSeq) return;
  const rawRows = Array.isArray(result) ? result : result.items || [];
  let rows = sortTemplatesList(rawRows, sortVal);
  if (formsPinnedOnly) {
    rows = rows.filter((tpl) => isFormPinned(tpl.code));
  }
  catalogTotal = formsPinnedOnly ? rows.length : Array.isArray(result) ? rows.length : Number(result.total || 0);
  lastRenderedTemplates = append ? lastRenderedTemplates.concat(rows) : rows.slice();
  const draftSet = getDraftBadgeSet();

  const list = $('templateList');
  if (!append) list.textContent = '';

  if (!append && !rows.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    const strong = document.createElement('strong');
    strong.textContent = formsPinnedOnly ? t('pinnedEmptyTitle') : 'No matching clinical forms found';
    const p = document.createElement('span');
    p.textContent = formsPinnedOnly
      ? t('pinnedEmptyDesc')
      : query || deptCode || typeVal
        ? 'Try clearing your search or selecting "All departments" and "All types".'
        : 'Click "Restore Bundled Forms" above to reload all 1,560 bundled forms.';
    empty.appendChild(strong);
    empty.appendChild(p);
    list.appendChild(empty);
    $('formsPaginationBar').classList.add('hidden');
    return;
  }

  for (const tpl of rows) {
    const row = document.createElement('div');
    row.className = 'row';

    const left = document.createElement('div');
    left.className = 'row-main';
    const title = document.createElement('div');
    title.className = 'row-title';
    title.textContent = tpl.title;
    if (draftSet.has(String(tpl.code || '').toUpperCase())) {
      const badge = document.createElement('span');
      badge.className = 'draft-saved-tag';
      badge.textContent = 'Draft Saved';
      title.appendChild(badge);
    }
    const sub = document.createElement('div');
    sub.className = 'row-sub';
    sub.textContent =
      tpl.code +
      ' · ' +
      tpl.department_code +
      ' · ' +
      tpl.document_type +
      ' · v' +
      tpl.current_version +
      (tpl.category ? ' · ' + tpl.category : '');
    left.appendChild(title);
    left.appendChild(sub);

    const actions = document.createElement('div');
    actions.className = 'row-actions';

    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    const pinnedNow = isFormPinned(tpl.code);
    pinBtn.className = 'btn-sm pin-star-btn' + (pinnedNow ? ' is-pinned' : '');
    pinBtn.textContent = pinnedNow ? '★' : '☆';
    pinBtn.title = pinnedNow ? t('unpinFormTitle') : t('pinFormTitle');
    pinBtn.setAttribute('aria-label', pinBtn.title);
    pinBtn.addEventListener('click', () => {
      const added = togglePinnedForm(tpl);
      pinBtn.textContent = added ? '★' : '☆';
      pinBtn.classList.toggle('is-pinned', added);
      pinBtn.title = added ? t('unpinFormTitle') : t('pinFormTitle');
      pinBtn.setAttribute('aria-label', pinBtn.title);
      showToast(added ? t('toastPinnedAdded') : t('toastPinnedRemoved'), tpl.title, 'ok');
      if (formsPinnedOnly && !added) {
        loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value).catch(() => {});
      }
    });

    const printBlankBtn = document.createElement('button');
    printBlankBtn.type = 'button';
    printBlankBtn.className = 'btn-sm';
    printBlankBtn.textContent = t('printBlankQuickBtn');
    printBlankBtn.title = 'Open and print a clean blank A4 form immediately';
    printBlankBtn.addEventListener('click', async () => {
      await openFormEditor(tpl.code, null, 'preview');
      const sheet = $('a4PreviewSheet');
      if (sheet) sheet.classList.add('is-blank-preview');
      if ($('previewBlankToggleBtn')) $('previewBlankToggleBtn').classList.add('active');
      triggerPrintActiveView();
    });

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'btn-sm';
    prevBtn.textContent = t('actPreview');
    prevBtn.addEventListener('click', () => openFormEditor(tpl.code, null, 'preview'));

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-sm btn-sm-primary';
    editBtn.textContent = draftSet.has(String(tpl.code || '').toUpperCase()) ? 'Resume Draft' : 'Edit Form';
    editBtn.addEventListener('click', () => openFormEditor(tpl.code, null, 'edit'));

    actions.appendChild(pinBtn);
    actions.appendChild(printBlankBtn);
    actions.appendChild(prevBtn);
    actions.appendChild(editBtn);

    row.appendChild(left);
    row.appendChild(actions);
    list.appendChild(row);
  }

  catalogOffset += rows.length;
  const shown = Math.min(catalogOffset, catalogTotal);
  $('formsPaginationText').textContent =
    'Showing ' + shown.toLocaleString() + ' of ' + catalogTotal.toLocaleString() + ' clinical forms';
  $('formsPaginationBar').classList.toggle('hidden', catalogTotal === 0);
  $('loadMoreFormsBtn').classList.toggle('hidden', shown >= catalogTotal);
}

const selectedDraftUids = new Set();
let lastRenderedDraftDocs = [];
let pendingBulkDelete = false;
let focusedDraftUid = null;
let quickBarDismissedUid = null;

function resolveSelectedCardUid(focusedUid, selectedSet, visibleUids) {
  const visible = Array.isArray(visibleUids) ? visibleUids : [];
  if (focusedUid && visible.includes(focusedUid)) return focusedUid;
  if (selectedSet && typeof selectedSet.size === 'number' && selectedSet.size === 1) {
    const only = Array.from(selectedSet)[0];
    if (only && visible.includes(only)) return only;
  }
  return null;
}

function buildDocFloatingQuickActionsBar(doc) {
  const bar = document.createElement('div');
  bar.className = 'doc-floating-actions';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', t('quickActionBarLabel'));
  bar.addEventListener('click', (e) => e.stopPropagation());

  const printBtn = document.createElement('button');
  printBtn.type = 'button';
  printBtn.className = 'doc-qa-btn doc-qa-btn-primary';
  printBtn.textContent = t('quickActionPrint');
  printBtn.title = t('quickActionPrint') + ' ' + doc.uid;
  printBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    showNotice($('syncBanner'), t('toastPrintReady').replace('{id}', doc.uid), 'ok');
    await runBatchPrintForUids([doc.uid]);
  });

  const qrBtn = document.createElement('button');
  qrBtn.type = 'button';
  qrBtn.className = 'doc-qa-btn doc-qa-btn-teal';
  qrBtn.textContent = t('quickActionVerifyQr');
  qrBtn.title = t('quickActionVerifyQr') + ' ' + doc.uid;
  qrBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    try {
      const code = doc.verification_code || doc.uid;
      const res = await window.opesDesktop.verifyQrString(code);
      const reason = (res && res.reason) || '';
      const valid = Boolean(res && res.valid);
      if ($('qrVerifyInput')) $('qrVerifyInput').value = code;
      if ($('qrVerifyResult')) {
        const docTitle = (res && res.document && res.document.title) || (res && res.title) || doc.title || '';
        $('qrVerifyResult').textContent = (valid ? 'VERIFIED: ' : 'WARNING: ') + reason + (docTitle ? ' · ' + docTitle : '');
        $('qrVerifyResult').className = valid ? 'row-sub mt-8 text-navy' : 'row-sub mt-8';
      }
      const msgKey = valid ? 'toastQrVerifiedOk' : 'toastQrVerifiedFail';
      showNotice($('syncBanner'), t(msgKey).replace('{id}', doc.uid).replace('{reason}', reason), valid ? 'ok' : 'warn');
    } catch (err) {
      const msg = (err && err.message) || 'QR verification failed.';
      showNotice($('syncBanner'), t('toastQrVerifiedFail').replace('{id}', doc.uid).replace('{reason}', msg), 'err');
    }
  });

  const shareBtn = document.createElement('button');
  shareBtn.type = 'button';
  shareBtn.className = 'doc-qa-btn';
  shareBtn.textContent = t('quickActionShare');
  shareBtn.title = t('quickActionShare') + ' ' + doc.uid;
  shareBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    try {
      const fullDoc = await window.opesDesktop.getLocalDocument(doc.uid);
      if (!fullDoc) return;
      await openFormEditor(fullDoc.template_code, fullDoc, 'preview');
      if (typeof refreshStaffDatalist === 'function') refreshStaffDatalist();
      if ($('sendSharedTitle')) {
        $('sendSharedTitle').textContent = 'Send "' + (fullDoc.title || fullDoc.template_code) + '" with Instructions';
      }
      if ($('sendSharedPaperSize')) {
        $('sendSharedPaperSize').value = ($('editorPaperSizeSelect') && $('editorPaperSizeSelect').value) || 'A4';
      }
      if ($('sendSharedNote')) {
        $('sendSharedNote').value = 'Shared from Saved Documents (' + (fullDoc.template_code || fullDoc.uid) + ')';
      }
      if ($('sendSharedModal')) {
        $('sendSharedModal').classList.remove('hidden');
        focusModalElement($('sendSharedModal'), shareBtn);
      }
    } catch (err) {
      showNotice($('syncBanner'), (err && err.message) || 'Unable to open share dialog.', 'warn');
    }
  });

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'doc-qa-btn';
  copyBtn.textContent = t('quickActionCopyUid');
  copyBtn.title = t('quickActionCopyUid') + ' ' + (doc.verification_code || doc.uid);
  copyBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const idText = doc.verification_code || doc.uid;
    try {
      await copyTextSafe(idText);
      showToast(t('toastUidCopied').replace('{id}', idText), doc.title || doc.uid, 'ok');
    } catch {
      showNotice($('syncBanner'), t('toastUidCopyFailed'), 'warn');
    }
  });

  const dupQaBtn = document.createElement('button');
  dupQaBtn.type = 'button';
  dupQaBtn.className = 'doc-qa-btn';
  dupQaBtn.textContent = t('quickActionDuplicate');
  dupQaBtn.title = t('quickActionDuplicate') + ' ' + doc.uid;
  dupQaBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    try {
      const fullDoc = await window.opesDesktop.getLocalDocument(doc.uid);
      if (!fullDoc) return;
      await openFormEditor(
        fullDoc.template_code,
        {...fullDoc, uid: null, status: 'DRAFT', encounter_number: ''},
        'edit',
      );
      showNotice($('syncBanner'), t('toastDocDuplicated').replace('{id}', doc.uid), 'ok');
    } catch (err) {
      showNotice($('syncBanner'), (err && err.message) || 'Duplicate failed.', 'warn');
    }
  });

  const sep = document.createElement('span');
  sep.className = 'doc-qa-sep';
  sep.setAttribute('aria-hidden', 'true');

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'doc-qa-close';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', t('quickActionClose'));
  closeBtn.title = t('quickActionClose');
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    quickBarDismissedUid = doc.uid;
    focusedDraftUid = null;
    syncDraftCardQuickActions();
  });

  const expQaBtn = document.createElement('button');
  expQaBtn.type = 'button';
  expQaBtn.className = 'doc-qa-btn';
  expQaBtn.textContent = t('quickActionExportJson');
  expQaBtn.title = t('quickActionExportJson') + ' ' + doc.uid;
  expQaBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    try {
      const res = await window.opesDesktop.exportDocumentJson(doc.uid);
      if (res && !res.canceled) {
        showNotice(
          $('syncBanner'),
          t('toastDocExportedJson').replace('{id}', doc.uid).replace('{path}', res.filePath || ''),
          'ok',
        );
      }
    } catch (err) {
      showNotice($('syncBanner'), (err && err.message) || 'Export failed.', 'warn');
    }
  });

  bar.appendChild(printBtn);
  bar.appendChild(qrBtn);
  bar.appendChild(shareBtn);
  bar.appendChild(dupQaBtn);
  bar.appendChild(copyBtn);
  bar.appendChild(expQaBtn);
  bar.appendChild(sep);
  bar.appendChild(closeBtn);
  return bar;
}

function syncDraftCardQuickActions() {
  const list = $('draftList');
  if (!list) return;
  const oldBars = list.querySelectorAll('.doc-floating-actions');
  for (const b of oldBars) b.remove();
  const rows = list.querySelectorAll('.doc-card-selectable');
  for (const r of rows) r.classList.remove('is-doc-selected');

  const visibleUids = lastRenderedDraftDocs.map((d) => d.uid).filter(Boolean);
  const resolvedUid = resolveSelectedCardUid(focusedDraftUid, selectedDraftUids, visibleUids);
  if (!resolvedUid || resolvedUid === quickBarDismissedUid) {
    if (focusedDraftUid && !visibleUids.includes(focusedDraftUid)) focusedDraftUid = null;
    return;
  }
  const doc = lastRenderedDraftDocs.find((d) => d.uid === resolvedUid);
  if (!doc) return;
  for (const r of rows) {
    if (r.getAttribute('data-draft-uid') === resolvedUid) {
      r.classList.add('is-doc-selected');
      r.appendChild(buildDocFloatingQuickActionsBar(doc));
      break;
    }
  }
}

function downloadCsvFile(filename, headers, rows) {
  const esc = (v) => {
    const s = String(v === null || v === undefined ? '' : v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [headers.map(esc).join(',')];
  for (const r of rows) lines.push(r.map(esc).join(','));
  const blob = new Blob([lines.join('\r\n')], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function updateDraftsBulkBar() {
  const bar = $('draftsBulkBar');
  const cnt = $('draftsSelectedCount');
  const allCb = $('draftsSelectAllCb');
  if (!bar || !cnt) return;
  const visibleUids = lastRenderedDraftDocs.map((d) => d.uid).filter(Boolean);
  for (const u of Array.from(selectedDraftUids)) {
    if (!visibleUids.includes(u)) selectedDraftUids.delete(u);
  }
  const n = selectedDraftUids.size;
  bar.classList.toggle('hidden', visibleUids.length === 0 || n === 0);
  cnt.textContent = n + ' ' + t('draftSelectedSuffix');
  if (allCb) {
    allCb.checked = visibleUids.length > 0 && n === visibleUids.length;
  }
  syncDraftCardQuickActions();
}

function sortDraftDocuments(docs, sortBy) {
  const copy = Array.isArray(docs) ? docs.slice() : [];
  const deptOf = (d) =>
    String((d && (d.department_code || String(d.template_code || '').split('-')[0])) || '').toUpperCase();
  const createdOf = (d) => String((d && (d.created_at || d.updated_at)) || '');
  const updatedOf = (d) => String((d && d.updated_at) || '');
  const titleOf = (d) => String((d && d.title) || '');
  copy.sort((a, b) => {
    if (sortBy === 'OLDEST') return updatedOf(a).localeCompare(updatedOf(b));
    if (sortBy === 'CREATED_NEWEST') return createdOf(b).localeCompare(createdOf(a)) || titleOf(a).localeCompare(titleOf(b));
    if (sortBy === 'CREATED_OLDEST') return createdOf(a).localeCompare(createdOf(b)) || titleOf(a).localeCompare(titleOf(b));
    if (sortBy === 'TITLE_ASC') return titleOf(a).localeCompare(titleOf(b));
    if (sortBy === 'TITLE_DESC') return titleOf(b).localeCompare(titleOf(a));
    if (sortBy === 'DEPT_ASC') return deptOf(a).localeCompare(deptOf(b)) || titleOf(a).localeCompare(titleOf(b));
    if (sortBy === 'DEPT_DESC') return deptOf(b).localeCompare(deptOf(a)) || titleOf(a).localeCompare(titleOf(b));
    if (sortBy === 'PATIENT_ASC') return String(a.patient_name || '').localeCompare(String(b.patient_name || ''));
    if (sortBy === 'STATUS') return String(a.status || '').localeCompare(String(b.status || ''));
    return updatedOf(b).localeCompare(updatedOf(a));
  });
  return copy;
}

async function loadDrafts() {
  const allDocs = await window.opesDesktop.listLocalDocuments();
  const query = ($('draftsSearchInput') ? $('draftsSearchInput').value : '').trim().toLowerCase();
  const sortBy = ($('draftsSortSelect') && $('draftsSortSelect').value) || 'NEWEST';
  const sharedCount = allDocs.filter((d) => Number(d.is_shared) === 1).length;
  const pendingCount = allDocs.filter(
    (d) => d.sync_state === 'PENDING' && !(Number(d.is_shared) === 1 && d.shared_permission === 'VIEW'),
  ).length;
  const localCount = allDocs.filter((d) => Number(d.is_shared) !== 1).length;

  const baseAll = (I18N[currentLang] && I18N[currentLang].draftFilterAll) || 'All';
  const baseLocal = (I18N[currentLang] && I18N[currentLang].draftFilterLocal) || 'My Local Docs';
  const baseShared = (I18N[currentLang] && I18N[currentLang].draftFilterShared) || 'Shared from Web';
  const basePending = (I18N[currentLang] && I18N[currentLang].draftFilterPending) || 'Pending Sync';
  $('draftFilterAllBtn').textContent = baseAll + ' (' + allDocs.length + ')';
  $('draftFilterLocalBtn').textContent = baseLocal + ' (' + localCount + ')';
  $('draftFilterSharedBtn').textContent = baseShared + ' (' + sharedCount + ')';
  $('draftFilterPendingBtn').textContent = basePending + ' (' + pendingCount + ')';

  const statusDraftCount = allDocs.filter((d) => String(d.status || 'DRAFT').toUpperCase() === 'DRAFT').length;
  const statusReviewCount = allDocs.filter((d) => String(d.status || '').toUpperCase() === 'IN_REVIEW').length;
  const statusFinalCount = allDocs.filter((d) => String(d.status || '').toUpperCase() === 'FINALIZED').length;
  if ($('draftStatusAllPill')) $('draftStatusAllPill').textContent = t('statusAll') + ' (' + allDocs.length + ')';
  if ($('draftStatusDraftPill')) $('draftStatusDraftPill').textContent = t('statusDraft') + ' (' + statusDraftCount + ')';
  if ($('draftStatusReviewPill')) $('draftStatusReviewPill').textContent = t('statusInReview') + ' (' + statusReviewCount + ')';
  if ($('draftStatusFinalPill')) $('draftStatusFinalPill').textContent = t('statusFinalized') + ' (' + statusFinalCount + ')';

  const deptFilterEl = $('draftsDeptFilter');
  const prevDeptVal = deptFilterEl ? deptFilterEl.value : '';
  const deptCounts = new Map();
  for (const d of allDocs) {
    const dc = String((d && (d.department_code || String(d.template_code || '').split('-')[0])) || 'GEN').toUpperCase();
    deptCounts.set(dc, (deptCounts.get(dc) || 0) + 1);
  }
  if (deptFilterEl) {
    deptFilterEl.textContent = '';
    const allDeptOpt = document.createElement('option');
    allDeptOpt.value = '';
    allDeptOpt.textContent = t('draftsDeptFilterAll') + ' [' + allDocs.length + ']';
    deptFilterEl.appendChild(allDeptOpt);
    const sortedDepts = Array.from(deptCounts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    for (const [dc, cnt] of sortedDepts) {
      const opt = document.createElement('option');
      opt.value = dc;
      opt.textContent = dc + ' [' + cnt + ']';
      deptFilterEl.appendChild(opt);
    }
    deptFilterEl.value = prevDeptVal && deptCounts.has(prevDeptVal) ? prevDeptVal : '';
  }
  const activeDeptVal = deptFilterEl ? deptFilterEl.value : '';

  const filteredDocs = allDocs.filter((d) => {
    if (activeDeptVal) {
      const dc = String((d && (d.department_code || String(d.template_code || '').split('-')[0])) || 'GEN').toUpperCase();
      if (dc !== activeDeptVal) return false;
    }
    if (activeDraftStatusFilter !== 'ALL' && String(d.status || 'DRAFT').toUpperCase() !== activeDraftStatusFilter) {
      return false;
    }
    if (activeDraftFilter === 'LOCAL' && Number(d.is_shared) === 1) return false;
    if (activeDraftFilter === 'SHARED' && Number(d.is_shared) !== 1) return false;
    if (
      activeDraftFilter === 'PENDING' &&
      !(d.sync_state === 'PENDING' && !(Number(d.is_shared) === 1 && d.shared_permission === 'VIEW'))
    ) {
      return false;
    }
    if (query) {
      const hay = [
        d.title,
        d.patient_name,
        d.patient_mrn,
        d.uid,
        d.template_code,
        d.shared_by_name,
        d.verification_code,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const docs = sortDraftDocuments(filteredDocs, sortBy);
  lastRenderedDraftDocs = docs;
  if ($('draftsMatchCount')) {
    $('draftsMatchCount').textContent = docs.length + ' / ' + allDocs.length;
  }
  updateDraftsBulkBar();

  const list = $('draftList');
  list.textContent = '';

  if (!docs.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    const strong = document.createElement('strong');
    strong.textContent =
      activeDraftFilter === 'SHARED'
        ? t('draftsEmptySharedTitle')
        : query
          ? t('draftsEmptySearchTitle')
          : t('draftsEmptyDefaultTitle');
    const p = document.createElement('span');
    p.textContent =
      activeDraftFilter === 'SHARED'
        ? t('draftsEmptySharedDesc')
        : t('draftsEmptyDefaultDesc');
    empty.appendChild(strong);
    empty.appendChild(p);
    list.appendChild(empty);
    return;
  }

  for (const d of docs) {
    const isShared = Number(d.is_shared) === 1;
    const isReadOnlyShared = isShared && d.shared_permission === 'VIEW';
    const row = document.createElement('div');
    row.className = 'row doc-card-selectable';
    row.setAttribute('data-draft-uid', d.uid);
    row.addEventListener('click', (e) => {
      if (e.target && e.target.closest('button, input, select, textarea, a, label, .doc-floating-actions')) return;
      quickBarDismissedUid = null;
      focusedDraftUid = focusedDraftUid === d.uid ? null : d.uid;
      syncDraftCardQuickActions();
    });

    const selCb = document.createElement('input');
    selCb.type = 'checkbox';
    selCb.className = 'doc-select-cb';
    selCb.checked = selectedDraftUids.has(d.uid);
    selCb.setAttribute('aria-label', 'Select ' + d.uid);
    selCb.addEventListener('change', () => {
      if (selCb.checked) {
        selectedDraftUids.add(d.uid);
        focusedDraftUid = d.uid;
        quickBarDismissedUid = null;
      } else {
        selectedDraftUids.delete(d.uid);
        if (focusedDraftUid === d.uid) focusedDraftUid = null;
      }
      updateDraftsBulkBar();
    });
    row.appendChild(selCb);

    const left = document.createElement('div');
    left.className = 'row-main';
    const title = document.createElement('div');
    title.className = 'row-title';
    title.textContent = d.title + (d.patient_name ? ' — ' + d.patient_name : '');
    if (isShared) {
      const tag = document.createElement('span');
      tag.className = isReadOnlyShared ? 'shared-web-tag readonly' : 'shared-web-tag';
      tag.textContent = t('draftSharedFromWebTag') + ' · ' + (d.shared_permission || 'VIEW');
      title.appendChild(tag);
    }
    const sub = document.createElement('div');
    sub.className = 'row-sub';
    const updatedLabel = d.updated_at ? new Date(d.updated_at).toLocaleString() : '';
    sub.textContent =
      d.uid +
      ' · ' +
      d.template_code +
      (d.verification_code ? ' · ' + d.verification_code : '') +
      (d.patient_mrn ? ' · MRN ' + d.patient_mrn : '') +
      (isShared && d.shared_by_name ? ' · ' + t('draftSharedByPrefix') + ' ' + d.shared_by_name : '') +
      ' · ' +
      d.status +
      ' · v' +
      (d.version_number || 1) +
      (d.doc_signature_b64 ? ' · Ed25519 Sealed' : '') +
      ' · ' +
      d.sync_state +
      (updatedLabel ? ' · ' + updatedLabel : '');
    left.appendChild(title);
    left.appendChild(sub);

    const actions = document.createElement('div');
    actions.className = 'row-actions';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = isReadOnlyShared ? 'btn-sm btn-sm-primary' : 'btn-sm';
    prevBtn.textContent = isReadOnlyShared ? t('draftCardOpenReadOnly') : t('draftCardPreview');
    prevBtn.addEventListener('click', async () => {
      const fullDoc = await window.opesDesktop.getLocalDocument(d.uid);
      if (fullDoc) await openFormEditor(fullDoc.template_code, fullDoc, 'preview');
    });

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-sm btn-sm-primary';
    editBtn.textContent = t('draftCardEdit');
    if (isReadOnlyShared) {
      editBtn.classList.add('hidden');
    }
    editBtn.addEventListener('click', async () => {
      const fullDoc = await window.opesDesktop.getLocalDocument(d.uid);
      if (fullDoc) await openFormEditor(fullDoc.template_code, fullDoc, 'edit');
    });

    const sealBtn = document.createElement('button');
    sealBtn.type = 'button';
    sealBtn.className = 'btn-sm';
    sealBtn.textContent = t('draftCardVerifySeal');
    sealBtn.addEventListener('click', async () => {
      try {
        const verdict = await window.opesDesktop.verifyLocalDocument(d.uid);
        showNotice($('syncBanner'), d.uid + ': ' + verdict.reason, verdict.valid ? 'ok' : 'err');
      } catch (err) {
        showNotice($('syncBanner'), err.message || 'Verification failed.', 'warn');
      }
    });

    const dupBtn = document.createElement('button');
    dupBtn.type = 'button';
    dupBtn.className = 'btn-sm';
    dupBtn.textContent = t('draftCardDuplicate');
    dupBtn.addEventListener('click', async () => {
      const fullDoc = await window.opesDesktop.getLocalDocument(d.uid);
      if (!fullDoc) return;
      await openFormEditor(
        fullDoc.template_code,
        {...fullDoc, uid: null, status: 'DRAFT', encounter_number: ''},
        'edit',
      );
      showNotice($('syncBanner'), t('draftsToastDuplicated').replace('{id}', d.uid), 'ok');
    });

    const expBtn = document.createElement('button');
    expBtn.type = 'button';
    expBtn.className = 'btn-sm';
    expBtn.textContent = t('draftCardExportJson');
    expBtn.addEventListener('click', async () => {
      try {
        const res = await window.opesDesktop.exportDocumentJson(d.uid);
        if (!res.canceled) showNotice($('syncBanner'), t('draftsToastExported').replace('{path}', res.filePath), 'ok');
      } catch (err) {
        showNotice($('syncBanner'), err.message || 'Export failed.', 'warn');
      }
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-sm btn-sm-danger';
    delBtn.textContent = pendingDeleteUid === d.uid ? t('draftCardConfirmDelete') : t('draftCardDelete');
    delBtn.addEventListener('click', async () => {
      if (pendingDeleteUid !== d.uid) {
        pendingDeleteUid = d.uid;
        delBtn.textContent = t('draftCardConfirmDelete');
        setTimeout(() => {
          if (pendingDeleteUid === d.uid) {
            pendingDeleteUid = null;
            delBtn.textContent = t('draftCardDelete');
          }
        }, 4000);
        return;
      }
      pendingDeleteUid = null;
      await window.opesDesktop.deleteLocalDocument(d.uid);
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      await loadDrafts();
      showNotice($('syncBanner'), t('draftsToastDeletedSingle').replace('{id}', d.uid), 'ok');
    });

    actions.appendChild(prevBtn);
    actions.appendChild(editBtn);
    actions.appendChild(dupBtn);
    actions.appendChild(sealBtn);
    actions.appendChild(expBtn);
    actions.appendChild(delBtn);

    row.appendChild(left);
    row.appendChild(actions);
    list.appendChild(row);
  }
  syncDraftCardQuickActions();
}

async function loadReports() {
  const analytics = await window.opesDesktop.getReportsAnalytics();
  if (!analytics) return;

  const fromDate = ($('reportsFromDate') && $('reportsFromDate').value) || '';
  const toDate = ($('reportsToDate') && $('reportsToDate').value) || '';
  const hasDateFilter = Boolean(fromDate || toDate);

  let finalizedCount = Number((analytics.localByStatus && analytics.localByStatus.FINALIZED) || 0);
  let draftCount =
    Number((analytics.localByStatus && analytics.localByStatus.DRAFT) || 0) +
    Number((analytics.localByStatus && analytics.localByStatus.IN_REVIEW) || 0);
  let deptMap = analytics.localByDepartment || {};

  if (hasDateFilter) {
    const allDocs = await window.opesDesktop.listLocalDocuments();
    const matched = filterDocsByDateRange(allDocs, fromDate, toDate);
    finalizedCount = matched.filter((d) => String(d.status || '').toUpperCase() === 'FINALIZED').length;
    draftCount = matched.length - finalizedCount;
    deptMap = {};
    for (const d of matched) {
      const code = String(d.department_code || 'GEN').toUpperCase();
      deptMap[code] = (deptMap[code] || 0) + 1;
    }
    if ($('reportsFilteredSummary')) {
      $('reportsFilteredSummary').textContent =
        matched.length + ' record' + (matched.length === 1 ? '' : 's') + ' (' + (fromDate || '…') + ' → ' + (toDate || '…') + ')';
    }
  } else if ($('reportsFilteredSummary')) {
    $('reportsFilteredSummary').textContent = 'All saved records (' + (finalizedCount + draftCount) + ')';
  }

  const sharedStats = analytics.sharedFolderStats || {};
  const sharedPending = Number(sharedStats.forPrinting || 0) + Number(sharedStats.forReview || 0);

  $('repTotalTemplates').textContent = Number(analytics.totalReportTemplates || 0).toLocaleString();
  $('repFinalizedDocs').textContent = finalizedCount.toLocaleString();
  $('repDraftDocs').textContent = draftCount.toLocaleString();
  $('repSharedPending').textContent = sharedPending.toLocaleString();

  const typeWrap = $('repTypeBreakdown');
  typeWrap.textContent = '';
  const typeEntries = Object.entries(analytics.docTypeCounts || {}).sort((a, b) => Number(b[1]) - Number(a[1]));
  for (const [docType, cnt] of typeEntries) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dept-dir-btn';
    const left = document.createElement('span');
    left.textContent = docType || 'FORM';
    const right = document.createElement('span');
    right.className = 'dept-dir-count';
    right.textContent = Number(cnt || 0).toLocaleString() + ' forms ›';
    btn.appendChild(left);
    btn.appendChild(right);
    btn.addEventListener('click', () => {
      $('deptFilter').value = '';
      $('docTypeFilter').value = docType || '';
      $('searchInput').value = '';
      switchPanel('forms');
      loadTemplates('', '', false, docType || '');
    });
    typeWrap.appendChild(btn);
  }

  const deptWrap = $('repLocalDeptWrap');
  deptWrap.textContent = '';
  const localDepts = Object.entries(deptMap).sort((a, b) => Number(b[1]) - Number(a[1]));
  if (!localDepts.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    const strong = document.createElement('strong');
    strong.textContent = 'No local clinical records saved yet';
    const p = document.createElement('span');
    p.textContent = 'As clinicians save forms offline, department activity totals appear here automatically.';
    empty.appendChild(strong);
    empty.appendChild(p);
    deptWrap.appendChild(empty);
  } else {
    const table = document.createElement('table');
    table.className = 'data-table';
    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    for (const h of ['Department Code', 'Saved Records']) {
      const th = document.createElement('th');
      th.textContent = h;
      hr.appendChild(th);
    }
    thead.appendChild(hr);
    table.appendChild(thead);
    const tbody = document.createElement('tbody');
    for (const [deptCode, count] of localDepts) {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      td1.className = 'text-navy';
      td1.textContent = deptCode;
      const td2 = document.createElement('td');
      td2.className = '';
      td2.textContent = String(count || 0);
      tr.appendChild(td1);
      tr.appendChild(td2);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    deptWrap.appendChild(table);
  }

  const repList = $('repTemplatesList');
  repList.textContent = '';
  for (const r of analytics.reportTemplates || []) {
    const row = document.createElement('div');
    row.className = 'row';
    const left = document.createElement('div');
    left.className = 'row-main';
    const title = document.createElement('div');
    title.className = 'row-title';
    title.textContent = r.title;
    const sub = document.createElement('div');
    sub.className = 'row-sub';
    sub.textContent = r.code + ' · ' + r.department_code + ' · ' + r.document_type + ' · v' + r.current_version;
    left.appendChild(title);
    left.appendChild(sub);

    const acts = document.createElement('div');
    acts.className = 'row-actions';
    const pBtn = document.createElement('button');
    pBtn.type = 'button';
    pBtn.className = 'btn-sm';
    pBtn.textContent = 'Preview';
    pBtn.addEventListener('click', () => openFormEditor(r.code, null, 'preview'));
    const eBtn = document.createElement('button');
    eBtn.type = 'button';
    eBtn.className = 'btn-sm btn-sm-primary';
    eBtn.textContent = 'Fill Report';
    eBtn.addEventListener('click', () => openFormEditor(r.code, null, 'edit'));
    acts.appendChild(pBtn);
    acts.appendChild(eBtn);

    row.appendChild(left);
    row.appendChild(acts);
    repList.appendChild(row);
  }
}

let lastSharedRawItems = [];
let lastSharedVisibleItems = [];

function selectCompletedSharedItems(items) {
  const doneSet = new Set(['PRINTED', 'PRINTED_DELIVERED', 'RETURNED', 'APPROVED', 'TREATED']);
  return (Array.isArray(items) ? items : []).filter((it) => doneSet.has(String(it && it.status || '').toUpperCase()));
}

function printSharedDispatchSlip() {
  const items = Array.isArray(lastSharedVisibleItems) ? lastSharedVisibleItems : [];
  if (!items.length) {
    showNotice($('syncBanner'), t('toastDispatchSlipEmpty'), 'warn');
    return;
  }
  const container = $('batchPrintContainer');
  if (!container) return;
  container.textContent = '';
  const branding = (bootState && bootState.branding) || {};
  const sheet = document.createElement('section');
  sheet.className = 'batch-print-sheet paper-sheet';
  applyPrintPrefsToElement(sheet, getPrintPrefs());
  if (window.OpesPaperEngine) {
    window.OpesPaperEngine.applyBrandingTheme(sheet, branding);
    const lh = window.OpesPaperEngine.buildBrandedLetterhead(branding, {
      templateCode: 'SHARED-SLIP',
      version: '1.0',
      departmentCode: 'ADM',
      uid: 'DISPATCH-' + Date.now().toString(36).toUpperCase(),
      status: 'DISPATCH',
      copyStamp: 'LOG',
    });
    sheet.appendChild(lh);
  }
  const heading = document.createElement('div');
  heading.className = 'batch-doc-banner';
  const hTitle = document.createElement('span');
  hTitle.textContent = 'Shared Folder Dispatch & Handover Slip';
  const hCount = document.createElement('span');
  hCount.textContent = items.length + ' file(s)';
  heading.appendChild(hTitle);
  heading.appendChild(hCount);
  sheet.appendChild(heading);

  const meta = document.createElement('div');
  meta.className = 'dispatch-slip-meta';
  const mDate = document.createElement('span');
  mDate.textContent = 'Printed: ' + new Date().toLocaleString();
  const mBy = document.createElement('span');
  const activeUser = getActiveUsername();
  mBy.textContent = 'Operator: ' + (activeUser ? '@' + activeUser : 'Local Workstation');
  const mFilter = document.createElement('span');
  mFilter.textContent = ($('sharedDirectionSummary') && $('sharedDirectionSummary').textContent) || '';
  meta.appendChild(mDate);
  meta.appendChild(mBy);
  meta.appendChild(mFilter);
  sheet.appendChild(meta);

  const table = document.createElement('table');
  table.className = 'dispatch-slip-table';
  const thead = document.createElement('thead');
  const trH = document.createElement('tr');
  for (const col of ['#', 'File Name', 'From → To', 'Task / Copies / Paper', 'Priority', 'Status', 'Received / Sign']) {
    const th = document.createElement('th');
    th.textContent = col;
    trH.appendChild(th);
  }
  thead.appendChild(trH);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  items.forEach((it, idx) => {
    const tr = document.createElement('tr');
    const recipient = it.to_username
      ? '@' + it.to_username + ' (' + (DESK_LABELS[it.target_desk] || it.target_desk || '') + ')'
      : DESK_LABELS[it.target_desk] || it.target_desk || '—';
    const copies = Number(it.copies || 1);
    const pSize = String(it.paper_size || 'A4').replace(/_/g, ' ');
    const task = getInstructionLabel(it.instruction_type || it.purpose || 'FOR_PRINTING');
    const cells = [
      String(idx + 1),
      String(it.filename || 'Untitled'),
      '@' + String(it.from_actor || 'staff') + ' → ' + recipient,
      task + (copies > 1 ? ' · ' + copies + '×' : '') + ' · ' + pSize,
      String(it.priority || 'NORMAL'),
      String(it.status || 'OPEN').replace(/_/g, ' '),
      '',
    ];
    cells.forEach((val) => {
      const td = document.createElement('td');
      td.textContent = val;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  sheet.appendChild(table);

  const signRow = document.createElement('div');
  signRow.className = 'dispatch-slip-sign';
  for (const lbl of ['Prepared By (Name & Sign)', 'Printing House / Desk', 'Received By / Date']) {
    const box = document.createElement('div');
    const line = document.createElement('div');
    line.className = 'dispatch-slip-sign-line';
    line.textContent = lbl;
    box.appendChild(line);
    signRow.appendChild(box);
  }
  sheet.appendChild(signRow);
  container.appendChild(sheet);

  document.body.classList.add('is-batch-printing');
  const cleanup = () => {
    document.body.classList.remove('is-batch-printing');
    container.textContent = '';
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    try {
      window.print();
    } catch {
      cleanup();
    }
  }, 80);
}

async function loadSharedFolder() {
  const filterDesk = $('sharedFilterDesk').value || '';
  const activeUser = getActiveUsername();
  const mineBtn = $('sharedFilterMineBtn');
  if (mineBtn) {
    mineBtn.classList.toggle('active', sharedFilterMineOnly);
    mineBtn.textContent = sharedFilterMineOnly && activeUser ? 'Assigned to @' + activeUser : t('assignedToMe');
  }
  const rawItems = await window.opesDesktop.listSharedFolder({
    targetDesk: sharedFilterMineOnly ? '' : filterDesk,
    toUsername: sharedFilterMineOnly ? activeUser : '',
  });
  const allRaw = Array.isArray(rawItems) ? rawItems : [];
  lastSharedRawItems = allRaw;
  const printCount = allRaw.filter((i) => {
    const st = String(i.status || '').toUpperCase();
    const done = st === 'PRINTED' || st === 'PRINTED_DELIVERED' || st === 'RETURNED' || st === 'APPROVED';
    return !done && (i.target_desk === 'PRINTING_HOUSE' || /PRINT/i.test(String(i.instruction_type || i.purpose || '')));
  }).length;
  const directorCount = allRaw.filter((i) => {
    const st = String(i.status || '').toUpperCase();
    const done = st === 'APPROVED' || st === 'RETURNED' || st === 'PRINTED_DELIVERED';
    return !done && i.target_desk === 'DIRECTOR';
  }).length;
  const returnedCount = allRaw.filter((i) => {
    const st = String(i.status || '').toUpperCase();
    return st === 'RETURNED' || st === 'PRINTED_DELIVERED' || st === 'PRINTED' || st === 'APPROVED';
  }).length;
  if ($('sharedStatTotal')) $('sharedStatTotal').textContent = String(allRaw.length);
  if ($('sharedStatPrint')) $('sharedStatPrint').textContent = String(printCount);
  if ($('sharedStatDirector')) $('sharedStatDirector').textContent = String(directorCount);
  if ($('sharedStatReturned')) $('sharedStatReturned').textContent = String(returnedCount);

  const activeRole = (bootState && bootState.activeStaff && bootState.activeStaff.role) || '';
  const tabItems = window.OpesV110
    ? window.OpesV110.filterSharedItemsByTab(allRaw, activeUser, activeRole)
    : allRaw;
  const qVal = $('sharedSearchInput') ? $('sharedSearchInput').value : '';
  const pVal = $('sharedPriorityFilter') ? $('sharedPriorityFilter').value : 'ALL';
  const items = filterSharedItems(tabItems, qVal, pVal);
  lastSharedVisibleItems = items;
  const list = $('sharedList');
  list.textContent = '';

  if (!items || !items.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    const strong = document.createElement('strong');
    strong.textContent = qVal || pVal !== 'ALL'
      ? t('sharedEmptySearchTitle')
      : sharedFilterMineOnly
        ? t('sharedEmptyMineTitle').replace('{user}', activeUser || 'you')
        : t('sharedEmptyDefaultTitle');
    const p = document.createElement('span');
    p.textContent = qVal || pVal !== 'ALL'
      ? t('sharedEmptySearchBody')
      : sharedFilterMineOnly
        ? t('sharedEmptyMineBody')
        : t('sharedEmptyDefaultBody');
    empty.appendChild(strong);
    empty.appendChild(p);
    list.appendChild(empty);
    return;
  }

  for (const item of items) {
    const card = document.createElement('div');
    card.className = 'shared-item-card';

    const top = document.createElement('div');
    top.className = 'flex-between';

    const info = document.createElement('div');
    info.className = 'row-main';
    const title = document.createElement('div');
    title.className = 'row-title';
    title.textContent = item.filename + ' (' + formatBytes(item.size_bytes) + ')';

    const recipientLabel = item.to_username
      ? '@' + item.to_username + ' (' + (DESK_LABELS[item.target_desk] || item.target_desk) + ')'
      : DESK_LABELS[item.target_desk] || item.target_desk;

    const meta = document.createElement('div');
    meta.className = 'row-sub';
    meta.textContent =
      'From: @' +
      item.from_actor +
      ' (' +
      getRoleLabel(item.from_role) +
      ') → To: ' +
      recipientLabel +
      (item.updated_at ? ' · ' + new Date(item.updated_at).toLocaleString() : '');

    const tagRow = document.createElement('div');
    tagRow.className = 'toolbar-controls mt-6';
    const stTag = document.createElement('span');
    stTag.className =
      item.status === 'PRINTED' ||
      item.status === 'PRINTED_DELIVERED' ||
      item.status === 'RETURNED' ||
      item.status === 'APPROVED'
        ? 'status-tag ok'
        : item.status === 'IN_REVIEW'
          ? 'status-tag info'
          : 'status-tag warn';
    stTag.textContent = String(item.status || 'OPEN').replace(/_/g, ' ');
    tagRow.appendChild(stTag);

    const instrCode = item.instruction_type || item.purpose || 'FOR_PRINTING';
    const instrTag = document.createElement('span');
    instrTag.className = 'status-tag instr';
    const copies = Number(item.copies || 1);
    const pSize = item.paper_size || 'A4';
    instrTag.textContent =
      getInstructionLabel(instrCode) +
      (copies > 1 ? ' · ' + copies + ' copies' : '') +
      (pSize ? ' · ' + pSize.replace('_', ' ') : '');
    tagRow.appendChild(instrTag);

    if (item.priority === 'URGENT' || item.priority === 'STAT') {
      const prTag = document.createElement('span');
      prTag.className = item.priority === 'STAT' ? 'status-tag stat' : 'status-tag urgent';
      prTag.textContent = item.priority;
      tagRow.appendChild(prTag);
    }

    if (item.sha256) {
      const shaTag = document.createElement('span');
      shaTag.className = 'row-sub';
      shaTag.textContent = 'SHA-256: ' + String(item.sha256).slice(0, 14) + '…';
      tagRow.appendChild(shaTag);
    }

    info.appendChild(title);
    info.appendChild(meta);
    if (item.note) {
      const noteEl = document.createElement('div');
      noteEl.className = 'row-sub text-navy mt-6';
      noteEl.textContent = 'Instructions: ' + item.note;
      info.appendChild(noteEl);
    }
    if (item.return_to_actor && item.completed_at) {
      const retEl = document.createElement('div');
      retEl.className = 'row-sub mt-6';
      retEl.textContent =
        'Completed ' + new Date(item.completed_at).toLocaleString() + ' · Returned to @' + item.return_to_actor;
      info.appendChild(retEl);
    }
    info.appendChild(tagRow);

    const acts = document.createElement('div');
    acts.className = 'row-actions';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'btn-sm';
    openBtn.textContent = 'Open';
    openBtn.addEventListener('click', async () => {
      try {
        await window.opesDesktop.openSharedFile(item.id);
      } catch (err) {
        showNotice($('syncBanner'), err.message || 'Could not open file.', 'warn');
      }
    });

    const printBtn = document.createElement('button');
    printBtn.type = 'button';
    printBtn.className = 'btn-sm btn-sm-primary';
    printBtn.textContent = 'Print Now';
    printBtn.addEventListener('click', async () => {
      try {
        await window.opesDesktop.printSharedFile(item.id);
        await loadSharedFolder();
        showNotice($('syncBanner'), 'Sent ' + item.filename + ' to printer and marked PRINTED.', 'ok');
      } catch (err) {
        showNotice($('syncBanner'), err.message || 'Could not print shared file.', 'warn');
      }
    });

    const isPrintTask =
      instrCode === 'PRINT_AND_BRING' || instrCode === 'FOR_PRINTING' || instrCode === 'PRINT_AND_ARCHIVE';
    const isCompleted = item.status === 'PRINTED_DELIVERED' || item.status === 'RETURNED';

    let returnBox = null;
    const returnToggleBtn = document.createElement('button');
    returnToggleBtn.type = 'button';
    returnToggleBtn.className = 'btn-sm btn-sm-teal';
    returnToggleBtn.textContent = isCompleted
      ? 'Returned'
      : isPrintTask
        ? 'Printed & Delivered'
        : 'Complete & Send Back';
    returnToggleBtn.disabled = isCompleted;
    returnToggleBtn.addEventListener('click', () => {
      if (returnBox) returnBox.classList.toggle('hidden');
    });

    const approveBtn = document.createElement('button');
    approveBtn.type = 'button';
    approveBtn.className = 'btn-sm';
    approveBtn.textContent = item.status === 'APPROVED' ? 'Mark Reviewed' : 'Approve';
    approveBtn.addEventListener('click', async () => {
      const nextStatus = item.status === 'APPROVED' ? 'IN_REVIEW' : 'APPROVED';
      await window.opesDesktop.updateSharedStatus({id: item.id, status: nextStatus});
      await loadSharedFolder();
      showNotice($('syncBanner'), 'Updated ' + item.filename + ' status to ' + nextStatus + '.', 'ok');
    });

    const verifyBtn = document.createElement('button');
    verifyBtn.type = 'button';
    verifyBtn.className = 'btn-sm';
    verifyBtn.textContent = 'Verify';
    verifyBtn.addEventListener('click', async () => {
      try {
        const res = await window.opesDesktop.verifySharedFile(item.id);
        showNotice($('syncBanner'), item.filename + ': ' + res.reason, res.valid ? 'ok' : 'err');
      } catch (err) {
        showNotice($('syncBanner'), err.message || 'Verification failed.', 'warn');
      }
    });

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn-sm';
    copyBtn.textContent = 'Save Copy';
    copyBtn.addEventListener('click', async () => {
      try {
        const res = await window.opesDesktop.saveSharedFileCopy(item.id);
        if (!res.canceled) showNotice($('syncBanner'), 'Saved copy to ' + res.filePath, 'ok');
      } catch (err) {
        showNotice($('syncBanner'), err.message || 'Save copy failed.', 'warn');
      }
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-sm btn-sm-danger';
    delBtn.textContent = pendingDeleteSharedId === item.id ? 'Confirm Remove' : 'Remove';
    delBtn.addEventListener('click', async () => {
      if (pendingDeleteSharedId !== item.id) {
        pendingDeleteSharedId = item.id;
        delBtn.textContent = 'Confirm Remove';
        setTimeout(() => {
          if (pendingDeleteSharedId === item.id) {
            pendingDeleteSharedId = null;
            delBtn.textContent = 'Remove';
          }
        }, 4000);
        return;
      }
      pendingDeleteSharedId = null;
      await window.opesDesktop.deleteSharedItem(item.id);
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      await loadSharedFolder();
      showNotice($('syncBanner'), 'Removed ' + item.filename + ' from Shared Folder.', 'ok');
    });

    acts.appendChild(openBtn);
    if (item.linked_doc_uid) {
      const editLinkedBtn = document.createElement('button');
      editLinkedBtn.type = 'button';
      editLinkedBtn.className = 'btn-sm btn-sm-primary';
      editLinkedBtn.textContent = 'Open Editable Form';
      editLinkedBtn.addEventListener('click', async () => {
        try {
          const linked = await window.opesDesktop.getLocalDocument(item.linked_doc_uid);
          if (!linked) {
            showNotice(
              $('syncBanner'),
              'Linked editable record (' + item.linked_doc_uid + ') is not on this computer yet — sync LAN first.',
              'warn',
            );
            return;
          }
          await openFormEditor(linked.template_code, linked, 'edit');
        } catch (err) {
          showNotice($('syncBanner'), err.message || 'Could not open linked editable form.', 'warn');
        }
      });
      acts.appendChild(editLinkedBtn);
    }
    acts.appendChild(printBtn);
    acts.appendChild(returnToggleBtn);
    acts.appendChild(approveBtn);
    acts.appendChild(verifyBtn);
    acts.appendChild(copyBtn);
    acts.appendChild(delBtn);

    top.appendChild(info);
    top.appendChild(acts);
    card.appendChild(top);

    // Inline Complete & Send Back box (no window.prompt)
    returnBox = document.createElement('form');
    returnBox.className = 'shared-return-box hidden';
    const rInput = document.createElement('input');
    rInput.placeholder = isPrintTask
      ? 'e.g. Printed ' + copies + ' copies and brought to @' + (item.return_to_actor || item.from_actor) + "'s desk"
      : 'e.g. Completed requested section & signed — ready for @' + (item.return_to_actor || item.from_actor);
    const rSubmit = document.createElement('button');
    rSubmit.type = 'submit';
    rSubmit.className = 'btn-sm btn-sm-teal';
    rSubmit.textContent = isPrintTask ? 'Confirm Printed & Delivered' : 'Confirm Send Back';
    const rCancel = document.createElement('button');
    rCancel.type = 'button';
    rCancel.className = 'btn-sm';
    rCancel.textContent = 'Cancel';
    rCancel.addEventListener('click', () => returnBox.classList.add('hidden'));
    returnBox.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await window.opesDesktop.returnSharedItem({id: item.id, returnNote: rInput.value.trim()});
        await loadSharedFolder();
        showNotice(
          $('syncBanner'),
          (isPrintTask ? 'Marked printed & delivered to @' : 'Sent back to @') +
            (item.return_to_actor || item.from_actor) +
            '.',
          'ok',
        );
      } catch (err) {
        showNotice($('syncBanner'), err.message || 'Could not complete and return item.', 'warn');
      }
    });
    returnBox.appendChild(rInput);
    returnBox.appendChild(rSubmit);
    returnBox.appendChild(rCancel);
    card.appendChild(returnBox);

    // Comments thread
    const commentsWrap = document.createElement('div');
    commentsWrap.className = 'shared-comments';
    for (const c of item.comments || []) {
      const cDiv = document.createElement('div');
      cDiv.className = 'shared-comment-item';
      cDiv.textContent =
        '@' +
        c.actor +
        ' (' +
        getRoleLabel(c.role) +
        '): ' +
        c.text +
        (c.createdAt ? ' · ' + new Date(c.createdAt).toLocaleString() : '');
      commentsWrap.appendChild(cDiv);
    }

    const cForm = document.createElement('form');
    cForm.className = 'shared-comment-form';
    const cInput = document.createElement('input');
    cInput.placeholder = 'Add review comment or printing note…';
    const cBtn = document.createElement('button');
    cBtn.type = 'submit';
    cBtn.className = 'btn-sm';
    cBtn.textContent = 'Post Note';
    cForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = cInput.value.trim();
      if (!text) return;
      await window.opesDesktop.addSharedComment({id: item.id, text});
      cInput.value = '';
      await loadSharedFolder();
    });
    cForm.appendChild(cInput);
    cForm.appendChild(cBtn);
    commentsWrap.appendChild(cForm);

    card.appendChild(commentsWrap);
    if (window.OpesV110) {
      window.OpesV110.decorateSharedCard(card, item, activeUser);
    }
    list.appendChild(card);
  }
}

async function handleDroppedFile(file) {
  if (!file) return;
  if (file.size > 25 * 1024 * 1024) {
    showNotice($('syncBanner'), 'File exceeds the 25 MB Shared Folder safety limit.', 'warn');
    return;
  }
  try {
    const arrayBuf = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuf);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    const base64 = btoa(binary);
    const instructionType = $('sharedInstructionType').value || 'PRINT_AND_BRING';
    const toUsername = $('sharedToUsername').value.trim().replace(/^@+/, '');
    const priority = $('sharedPriority').value || 'NORMAL';
    const copies = Math.max(1, Math.min(500, parseInt($('sharedCopies').value || '1', 10) || 1));
    const paperSize = $('sharedPaperSize').value || 'A4';
    const targetDesk = $('sharedTargetDesk').value;

    await window.opesDesktop.dropSharedFile({
      filename: file.name,
      base64,
      targetDesk,
      toUsername,
      purpose: mapInstructionToPurpose(instructionType),
      instructionType,
      priority,
      copies,
      paperSize,
      note: $('sharedNote').value.trim(),
    });
    $('sharedNote').value = '';
    $('sharedToUsername').value = '';
    $('sharedCopies').value = '1';
    const refreshed = await window.opesDesktop.getBootstrap();
    renderStatus(refreshed);
    await loadSharedFolder();
    showNotice(
      $('syncBanner'),
      'Sent ' +
        file.name +
        ' to ' +
        (toUsername ? '@' + toUsername + ' · ' : '') +
        (DESK_LABELS[targetDesk] || targetDesk) +
        ' (' +
        getInstructionLabel(instructionType) +
        ').',
      'ok',
    );
  } catch (err) {
    showNotice($('syncBanner'), err.message || 'Could not drop file into Shared Folder.', 'warn');
  }
}

async function loadStaffList() {
  const staff = await window.opesDesktop.listLocalStaff();
  const directory =
    typeof window.opesDesktop.listStaffDirectory === 'function'
      ? await window.opesDesktop.listStaffDirectory()
      : staff;
  populateStaffDatalist(directory);
  const wrap = $('setupStaffList');
  wrap.textContent = '';
  const staffAll = Array.isArray(staff) ? staff : [];
  lastStaffRows = staffAll;
  const roleStrip = $('staffRoleSummaryStrip');
  if (roleStrip) {
    roleStrip.textContent = '';
    const counts = {};
    for (const s of staffAll) {
      const r = String((s && s.role) || 'STAFF').toUpperCase();
      counts[r] = (counts[r] || 0) + 1;
    }
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (entries.length) {
      const activeRole = $('staffRoleFilter') ? $('staffRoleFilter').value : '';
      const allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.className = 'draft-status-pill' + (!activeRole ? ' is-active' : '');
      allBtn.textContent = 'All (' + staffAll.length + ')';
      allBtn.addEventListener('click', () => {
        if ($('staffRoleFilter')) $('staffRoleFilter').value = '';
        loadStaffList().catch(() => {});
      });
      roleStrip.appendChild(allBtn);
      for (const [roleCode, cnt] of entries.slice(0, 8)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'draft-status-pill' + (activeRole === roleCode ? ' is-active' : '');
        b.textContent = roleCode + ' (' + cnt + ')';
        b.addEventListener('click', () => {
          if ($('staffRoleFilter')) $('staffRoleFilter').value = roleCode;
          loadStaffList().catch(() => {});
        });
        roleStrip.appendChild(b);
      }
    }
  }
  const staffQuery = ($('staffSearchInput') ? $('staffSearchInput').value : '').trim().toLowerCase();
  const staffRole = $('staffRoleFilter') ? $('staffRoleFilter').value : '';
  const filteredStaff = staffAll.filter((s) => {
    if (staffRole && s.role !== staffRole) return false;
    if (!staffQuery) return true;
    const hay = [s.username, s.staff_id, s.full_name, s.role, getRoleLabel(s.role)].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(staffQuery);
  });
  if ($('staffMatchCount')) {
    $('staffMatchCount').textContent = filteredStaff.length + ' of ' + staffAll.length + ' accounts';
  }
  if (!staffAll.length) {
    const p = document.createElement('div');
    p.className = 'row-sub';
    p.textContent = 'No local Username & PIN accounts created yet. Add any hospital role above to sign in offline.';
    wrap.appendChild(p);
    return;
  }
  if (!filteredStaff.length) {
    const p = document.createElement('div');
    p.className = 'row-sub';
    p.textContent = 'No staff accounts match your search or role filter.';
    wrap.appendChild(p);
    return;
  }
  const activeUser =
    bootState && bootState.activeStaff ? String(bootState.activeStaff.username || bootState.activeStaff.staffId || '').toLowerCase() : '';
  const table = document.createElement('table');
  table.className = 'data-table';
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  for (const h of [t('colUsernameCollab'), t('colFullName'), t('colHospitalRole'), t('colLastOfflineLogin'), t('colActions')]) {
    const th = document.createElement('th');
    th.textContent = h;
    hr.appendChild(th);
  }
  thead.appendChild(hr);
  table.appendChild(thead);
  const tbody = document.createElement('tbody');
  for (const s of filteredStaff) {
    const tr = document.createElement('tr');
    const c1 = document.createElement('td');
    c1.className = 'text-navy';
    c1.textContent = '@' + (s.username || s.staff_id);
    const c2 = document.createElement('td');
    c2.textContent = s.full_name;
    const c3 = document.createElement('td');
    c3.textContent = getRoleLabel(s.role);
    const c4 = document.createElement('td');
    c4.className = '';
    c4.textContent = s.last_login_at ? new Date(s.last_login_at).toLocaleString() : t('toastNever');
    const c5 = document.createElement('td');
    const act = document.createElement('div');
    act.className = 'staff-action-row';

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className = 'btn-sm';
    loadBtn.textContent = t('actLoad');
    loadBtn.title = 'Load account into form to update role or PIN';
    loadBtn.addEventListener('click', () => {
      if ($('setupStaffId')) $('setupStaffId').value = s.username || s.staff_id || '';
      if ($('setupStaffName')) $('setupStaffName').value = s.full_name || '';
      if ($('setupStaffRole') && s.role) $('setupStaffRole').value = s.role;
      if ($('setupStaffPin')) {
        $('setupStaffPin').value = '';
        $('setupStaffPin').focus();
      }
      showNotice($('syncBanner'), 'Loaded @' + (s.username || s.staff_id) + ' into the form — enter a new PIN (4+) and click Add / Update Staff.', 'ok');
    });
    act.appendChild(loadBtn);

    const resetInp = document.createElement('input');
    resetInp.type = 'password';
    resetInp.placeholder = 'New PIN';
    resetInp.className = 'staff-reset-input';
    resetInp.minLength = 4;

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn-sm';
    resetBtn.textContent = (I18N[currentLang] && I18N[currentLang].resetPinBtn) || 'Reset PIN';
    resetBtn.addEventListener('click', async () => {
      const nextPin = resetInp.value.trim();
      if (nextPin.length < 4) {
        showNotice($('syncBanner'), 'Enter a new PIN (4+ chars) in the box first.', 'warn');
        resetInp.focus();
        return;
      }
      try {
        await window.opesDesktop.resetLocalStaffPin({staffId: s.staff_id, newPin: nextPin});
        resetInp.value = '';
        showNotice($('syncBanner'), 'Reset PIN for @' + (s.username || s.staff_id) + '.', 'ok');
      } catch (err) {
        showNotice($('syncBanner'), err.message || 'Could not reset PIN.', 'warn');
      }
    });
    act.appendChild(resetInp);
    act.appendChild(resetBtn);

    const isSelf = activeUser && (String(s.staff_id || '').toLowerCase() === activeUser || String(s.username || '').toLowerCase() === activeUser);
    if (!isSelf) {
      let armed = false;
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-sm btn-sm-danger';
      delBtn.textContent = (I18N[currentLang] && I18N[currentLang].removeStaffBtn) || 'Delete';
      delBtn.addEventListener('click', async () => {
        if (!armed) {
          armed = true;
          delBtn.textContent = 'Confirm?';
          setTimeout(() => {
            armed = false;
            delBtn.textContent = (I18N[currentLang] && I18N[currentLang].removeStaffBtn) || 'Delete';
          }, 4000);
          return;
        }
        try {
          await window.opesDesktop.deleteLocalStaff(s.staff_id);
          await loadStaffList();
          showNotice($('syncBanner'), 'Removed staff account @' + (s.username || s.staff_id) + '.', 'ok');
        } catch (err) {
          showNotice($('syncBanner'), err.message || 'Could not remove staff account.', 'warn');
        }
      });
      act.appendChild(delBtn);
    }

    c5.appendChild(act);
    tr.appendChild(c1);
    tr.appendChild(c2);
    tr.appendChild(c3);
    tr.appendChild(c4);
    tr.appendChild(c5);
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  wrap.appendChild(table);
}

async function loadAuditTrail() {
  const res = await window.opesDesktop.getAuditTrail();
  const v = res.verification || {valid: false, checked: 0};
  const banner = $('auditVerifyBanner');
  if (v.valid) {
    showNotice(
      banner,
      'SHA-256 Audit Chain Verified · ' +
        v.checked +
        ' chained event(s) intact · Head hash: ' +
        String(v.headHash || '').slice(0, 20) +
        '…',
      'ok',
    );
  } else {
    showNotice(banner, 'Audit chain discrepancy detected at event #' + (v.brokenAtId || '?'), 'err');
  }

  lastAuditVerification = v;
  lastAuditEvents = res.events || [];
  renderAuditEventsTable();
}

async function refreshPeers() {
  const lan = await window.opesDesktop.getLanStatus();
  const lanText = lan.localIp + ':' + lan.syncPort + '  ·  Pairing Code: ' + (lan.pairingCode || '—');
  $('lanHostInfo').textContent = lanText;
  $('dashLanSummary').textContent = lanText;
  $('lanAutoSyncToggle').checked = lan.autoSyncEnabled !== false;
  const peerCount = Array.isArray(lan.peers) ? lan.peers.length : 0;
  if ($('lanStepHost')) $('lanStepHost').classList.toggle('is-ready', Boolean(lan.pairingCode));
  if ($('lanStepHostDesc')) {
    $('lanStepHostDesc').textContent = lan.pairingCode
      ? 'Code ' + lan.pairingCode + ' active on ' + lan.localIp + ':' + lan.syncPort
      : 'Starting local LAN hub…';
  }
  if ($('lanStepPeers')) $('lanStepPeers').classList.toggle('is-ready', peerCount > 0);
  if ($('lanStepPeersDesc')) {
    $('lanStepPeersDesc').textContent =
      peerCount > 0
        ? peerCount + ' OPES workstation' + (peerCount === 1 ? '' : 's') + ' discovered on local Wi-Fi.'
        : 'Listening on UDP ' + lan.discoveryPort + ' — pair manually by IP if on separate VLAN.';
  }
  lastLanPeers = Array.isArray(lan.peers) ? lan.peers : [];
  if ($('lanPeerSummaryBadge')) {
    $('lanPeerSummaryBadge').textContent = lastLanPeers.length + ' online';
  }
  const peerFilterQuery = ($('lanPeerFilterInput') && $('lanPeerFilterInput').value) || '';
  const visiblePeers = filterLanPeers(lastLanPeers, peerFilterQuery);
  const list = $('peerList');
  list.textContent = '';
  if (!visiblePeers.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    const strong = document.createElement('strong');
    strong.textContent = lastLanPeers.length
      ? 'No workstations match your filter'
      : 'Listening for OPES computers on local Wi-Fi';
    const p = document.createElement('span');
    p.textContent = lastLanPeers.length
      ? 'Clear the search box above to view all detected workstations.'
      : 'Scanning UDP port ' +
        lan.discoveryPort +
        ' — no other workstations detected yet. You can also pair manually by IP address above.';
    empty.appendChild(strong);
    empty.appendChild(p);
    list.appendChild(empty);
    return;
  }

  for (const peer of visiblePeers) {
    const isPaired = Boolean(peer.paired);
    const row = document.createElement('div');
    row.className = 'row lan-peer-row';

    const head = document.createElement('div');
    head.className = 'lan-peer-head';

    const left = document.createElement('div');
    left.className = 'row-main';
    const title = document.createElement('div');
    title.className = 'row-title';
    title.textContent = peer.deviceName + ' · ' + peer.hospitalName;
    const sub = document.createElement('div');
    sub.className = 'row-sub';
    sub.textContent =
      peer.address +
      ':' +
      peer.syncPort +
      ' · ' +
      (isPaired ? t('lanPairedBadge') : t('lanPairingRequired'));
    left.appendChild(title);
    left.appendChild(sub);

    const actions = document.createElement('div');
    actions.className = 'lan-peer-actions';

    const pairBox = document.createElement('div');
    pairBox.className = 'lan-peer-pair-box hidden';

    const yourCodeSpan = document.createElement('span');
    yourCodeSpan.className = 'lan-peer-your-code';
    yourCodeSpan.textContent = t('lanShareYourCode') + ' ' + (lan.pairingCode || '—');

    const codeInput = document.createElement('input');
    codeInput.type = 'text';
    codeInput.className = 'lan-peer-code-input';
    codeInput.maxLength = 6;
    codeInput.inputMode = 'numeric';
    codeInput.autocomplete = 'off';
    codeInput.placeholder = t('lanEnterCodePh');
    codeInput.setAttribute('aria-label', t('lanEnterCodePh'));

    const pairSubmitBtn = document.createElement('button');
    pairSubmitBtn.type = 'button';
    pairSubmitBtn.className = 'btn-sm btn-sm-primary';
    pairSubmitBtn.textContent = t('lanPairConnectBtn');

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn-sm';
    cancelBtn.textContent = t('lanCancelBtn');
    cancelBtn.addEventListener('click', () => {
      pairBox.classList.add('hidden');
      codeInput.value = '';
    });

    const executeSync = async (pairingCode) => {
      try {
        const out = await window.opesDesktop.syncWithLanPeer({
          address: peer.address,
          syncPort: peer.syncPort,
          pairingCode: pairingCode || undefined,
        });
        pairBox.classList.add('hidden');
        codeInput.value = '';
        const refreshed = await window.opesDesktop.getBootstrap();
        renderStatus(refreshed);
        await refreshPeers();
        showNotice(
          $('syncBanner'),
          'Connected & synced over LAN with ' +
            out.peer +
            ' — docs pushed ' +
            out.pushed +
            ', pulled ' +
            out.pulled +
            ', shared files synced ' +
            ((out.sharedPushed || 0) + (out.sharedPulled || 0)) +
            '.',
          'ok',
        );
      } catch (err) {
        showNotice($('syncBanner'), (err && err.message) || 'LAN pairing/sync failed.', 'warn');
      }
    };

    pairSubmitBtn.addEventListener('click', async () => {
      const cleanCode = codeInput.value.replace(/\D/g, '').slice(0, 6);
      if (cleanCode.length !== 6) {
        showNotice($('syncBanner'), t('lanEnterValidCodeErr'), 'warn');
        codeInput.focus();
        return;
      }
      pairSubmitBtn.disabled = true;
      try {
        await executeSync(cleanCode);
      } finally {
        pairSubmitBtn.disabled = false;
      }
    });

    codeInput.addEventListener('keydown', (evt) => {
      if (evt.key === 'Enter') {
        evt.preventDefault();
        pairSubmitBtn.click();
      } else if (evt.key === 'Escape') {
        evt.preventDefault();
        cancelBtn.click();
      }
    });

    pairBox.appendChild(yourCodeSpan);
    pairBox.appendChild(codeInput);
    pairBox.appendChild(pairSubmitBtn);
    pairBox.appendChild(cancelBtn);

    if (isPaired) {
      const syncBtn = document.createElement('button');
      syncBtn.type = 'button';
      syncBtn.className = 'btn-sm btn-sm-primary';
      syncBtn.textContent = t('lanSyncNowBtn');
      syncBtn.addEventListener('click', async () => {
        syncBtn.disabled = true;
        try {
          await executeSync('');
        } finally {
          syncBtn.disabled = false;
        }
      });
      const rePairBtn = document.createElement('button');
      rePairBtn.type = 'button';
      rePairBtn.className = 'btn-sm';
      rePairBtn.textContent = t('lanRePairBtn');
      rePairBtn.addEventListener('click', () => {
        pairBox.classList.toggle('hidden');
        if (!pairBox.classList.contains('hidden')) codeInput.focus();
      });
      actions.appendChild(syncBtn);
      actions.appendChild(rePairBtn);
    } else {
      const connectBtn = document.createElement('button');
      connectBtn.type = 'button';
      connectBtn.className = 'btn-sm btn-sm-primary';
      connectBtn.textContent = t('lanConnectBtn');
      connectBtn.addEventListener('click', () => {
        pairBox.classList.toggle('hidden');
        if (!pairBox.classList.contains('hidden')) codeInput.focus();
      });
      actions.appendChild(connectBtn);
    }

    head.appendChild(left);
    head.appendChild(actions);
    row.appendChild(head);
    row.appendChild(pairBox);
    list.appendChild(row);
  }
}

async function handleSetLanguage(lang) {
  applyLanguage(lang);
  try {
    await window.opesDesktop.setLanguage(lang);
  } catch {
    // keep client preference
  }
}

function wireEventListeners() {
  // Login Gate mode switcher
  $('gateModePinBtn').addEventListener('click', () => {
    $('gateModePinBtn').classList.add('active');
    $('gateModePinBtn').setAttribute('aria-selected', 'true');
    $('gateModeOnlineBtn').classList.remove('active');
    $('gateModeOnlineBtn').setAttribute('aria-selected', 'false');
    if ($('gateModeSignUpBtn')) $('gateModeSignUpBtn').setAttribute('aria-selected', 'false');
    $('gatePinForm').classList.remove('hidden');
    $('gateCreatePinForm').classList.add('hidden');
    $('gateOnlineForm').classList.add('hidden');
    $('gateMfaForm').classList.add('hidden');
    if ($('gateHeading')) $('gateHeading').textContent = t('signIn');
    if ($('gateSubtitle')) $('gateSubtitle').textContent = t('signInSub');
    hideNotice($('gateNotice'));
  });
  $('gateModeOnlineBtn').addEventListener('click', () => {
    $('gateModeOnlineBtn').classList.add('active');
    $('gateModeOnlineBtn').setAttribute('aria-selected', 'true');
    $('gateModePinBtn').classList.remove('active');
    $('gateModePinBtn').setAttribute('aria-selected', 'false');
    if ($('gateModeSignUpBtn')) $('gateModeSignUpBtn').setAttribute('aria-selected', 'false');
    $('gateOnlineForm').classList.remove('hidden');
    $('gatePinForm').classList.add('hidden');
    $('gateCreatePinForm').classList.add('hidden');
    $('gateMfaForm').classList.add('hidden');
    if ($('gateHeading')) $('gateHeading').textContent = t('signInOnlineHeading');
    if ($('gateSubtitle')) $('gateSubtitle').textContent = t('signInOnlineSub');
    hideNotice($('gateNotice'));
  });

  $('gateTogglePinBtn').addEventListener('click', () => {
    const inp = $('gatePinInput');
    const showing = inp.type === 'text';
    inp.type = showing ? 'password' : 'text';
    $('gateTogglePinBtn').textContent = showing ? t('showInput') : t('hideInput');
  });

  if ($('gateToggleOnlinePwdBtn')) {
    $('gateToggleOnlinePwdBtn').addEventListener('click', () => {
      const inp = $('gateOnlinePwd');
      const showing = inp.type === 'text';
      inp.type = showing ? 'password' : 'text';
      $('gateToggleOnlinePwdBtn').textContent = showing ? t('showInput') : t('hideInput');
    });
  }

  $('gateShowCreatePinBtn').addEventListener('click', () => {
    $('gatePinForm').classList.add('hidden');
    $('gateCreatePinForm').classList.remove('hidden');
    hideNotice($('gateNotice'));
  });

  $('gateBackToPinBtn').addEventListener('click', () => {
    $('gateCreatePinForm').classList.add('hidden');
    $('gatePinForm').classList.remove('hidden');
    hideNotice($('gateNotice'));
  });

  $('gatePinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const ident = $('gateStaffId').value;
    const secret = $('gatePinInput').value;
    try {
      try {
        await window.opesDesktop.signInStaffPassword({username: ident, password: secret});
      } catch {
        await window.opesDesktop.signInOfflinePin({staffId: ident, pin: secret});
      }
      $('gatePinInput').value = '';
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      enterWorkspace('dashboard');
    } catch (err) {
      showNotice(
        $('gateNotice'),
        (err && err.message ? err.message : 'Invalid Username, Password, or PIN.') +
          ' Click "Sign Up" above to create your hospital staff account.',
        'warn',
      );
    }
  });

  $('gateCreatePinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await window.opesDesktop.createLocalStaffPin({
        staffId: $('newStaffId').value,
        username: $('newStaffId').value,
        fullName: $('newStaffName').value,
        role: $('newStaffRole').value,
        pin: $('newStaffPin').value,
      });
      $('newStaffPin').value = '';
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      enterWorkspace('dashboard');
      showNotice($('syncBanner'), 'Local Username & PIN created and saved securely in your offline database.', 'ok');
    } catch (err) {
      showNotice($('gateNotice'), err.message || 'Unable to create local account.', 'warn');
    }
  });

  $('gateOnlineForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await window.opesDesktop.signInOnline({
        identifier: $('gateOnlineIdent').value,
        password: $('gateOnlinePwd').value,
      });
      if (res.requiresMfa) {
        $('gateOnlineForm').classList.add('hidden');
        $('gateMfaForm').classList.remove('hidden');
        showNotice($('gateNotice'), 'Enter the 6-digit MFA code from your authenticator app.', 'ok');
        return;
      }
      $('gateOnlinePwd').value = '';
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      enterWorkspace('dashboard');
      showNotice($('syncBanner'), 'Signed in to ' + refreshed.config.syncEndpoint + '.', 'ok');
    } catch (err) {
      showNotice($('gateNotice'), err.message || 'Unable to connect online. Use Offline Username & PIN.', 'warn');
    }
  });

  $('gateMfaForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await window.opesDesktop.verifyMfaOnline({code: $('gateMfaCode').value});
      $('gateMfaCode').value = '';
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      enterWorkspace('dashboard');
      showNotice($('syncBanner'), 'MFA verified and signed in.', 'ok');
    } catch (err) {
      showNotice($('gateNotice'), err.message || 'MFA verification failed.', 'warn');
    }
  });

  $('gateOpenOfflineBtn').addEventListener('click', () => {
    enterWorkspace('dashboard');
  });

  $('gateImportLicBtn').addEventListener('click', async () => {
    try {
      const res = await window.opesDesktop.importLicenseFile();
      if (res.canceled) return;
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      showNotice($('gateNotice'), res.verdict.message, res.verdict.valid ? 'ok' : 'warn');
    } catch (err) {
      showNotice($('gateNotice'), err.message || 'Unable to import license.', 'warn');
    }
  });

  $('gateLangEnBtn').addEventListener('click', () => handleSetLanguage('en'));
  $('gateLangFrBtn').addEventListener('click', () => handleSetLanguage('fr'));
  $('sideLangEnBtn').addEventListener('click', () => handleSetLanguage('en'));
  $('sideLangFrBtn').addEventListener('click', () => handleSetLanguage('fr'));

  // Sidebar navigation (Pure CDMS panels only — EMR moved to desktop-emr-app/)
  $('tabDashboardBtn').addEventListener('click', () => switchPanel('dashboard'));
  $('tabFormsBtn').addEventListener('click', () => {
    const onFormsNow = $('panelForms') && !$('panelForms').classList.contains('hidden');
    if (!onFormsNow) {
      switchPanel('forms');
      setSideCatalogOpen(true);
    } else {
      setSideCatalogOpen(!sideCatOpen);
    }
  });
  if ($('sideCatTabTypes')) {
    $('sideCatTabTypes').addEventListener('click', () => {
      sideCatTab = 'types';
      renderSideCatalogDropdown();
    });
  }
  if ($('sideCatTabDepts')) {
    $('sideCatTabDepts').addEventListener('click', () => {
      sideCatTab = 'departments';
      renderSideCatalogDropdown();
      if ($('sideCatDeptSearch')) $('sideCatDeptSearch').focus();
    });
  }
  if ($('sideCatDeptSearch')) {
    $('sideCatDeptSearch').addEventListener('input', () => {
      renderSideCatalogDropdown();
    });
  }
  if ($('sideCatSortSelect')) {
    $('sideCatSortSelect').addEventListener('change', () => {
      const nextSort = $('sideCatSortSelect').value || 'DEFAULT';
      if ($('formsSortSelect')) $('formsSortSelect').value = nextSort;
      switchPanel('forms');
      loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value).catch(() => {});
      renderSideCatalogDropdown();
    });
  }
  if ($('sideCatResetBtn')) {
    $('sideCatResetBtn').addEventListener('click', () => {
      formsPinnedOnly = false;
      if ($('formsPinnedOnlyBtn')) {
        $('formsPinnedOnlyBtn').classList.remove('active');
        $('formsPinnedOnlyBtn').setAttribute('aria-pressed', 'false');
      }
      if ($('deptFilter')) $('deptFilter').value = '';
      if ($('docTypeFilter')) $('docTypeFilter').value = '';
      if ($('formsSortSelect')) $('formsSortSelect').value = 'DEFAULT';
      if ($('sideCatSortSelect')) $('sideCatSortSelect').value = 'DEFAULT';
      if ($('searchInput')) $('searchInput').value = '';
      if ($('sideCatDeptSearch')) $('sideCatDeptSearch').value = '';
      switchPanel('forms');
      loadTemplates('', '', false, '').catch(() => {});
      renderSideCatalogDropdown();
    });
  }
  $('tabReceiptsBtn').addEventListener('click', () => switchPanel('receipts'));
  $('tabDraftsBtn').addEventListener('click', () => switchPanel('drafts'));
  $('tabReportsBtn').addEventListener('click', () => switchPanel('reports'));
  $('tabStudioBtn').addEventListener('click', () => switchPanel('studio'));
  $('tabAiBtn').addEventListener('click', () => switchPanel('ai'));
  $('tabSharedBtn').addEventListener('click', () => switchPanel('shared'));
  $('tabLanBtn').addEventListener('click', () => switchPanel('lan'));
  $('tabSetupBtn').addEventListener('click', () => switchPanel('setup'));
  $('tabBrandingBtn').addEventListener('click', () => switchPanel('branding'));
  $('tabSyncBtn').addEventListener('click', () => switchPanel('sync'));
  $('tabAuditBtn').addEventListener('click', () => switchPanel('audit'));
  $('tabAboutBtn').addEventListener('click', () => switchPanel('about'));

  $('lockWorkstationBtn').addEventListener('click', async () => {
    await window.opesDesktop.lockWorkstation();
    const refreshed = await window.opesDesktop.getBootstrap();
    renderStatus(refreshed);
    showLoginGate();
  });

  // Configurable idle auto-lock for shared ward & reception stations (v1.3.0, default 10 min)
  const IDLE_LOCK_MS = 10 * 60 * 1000;
  let idleLockTimer = null;
  const getConfiguredIdleMs = () => {
    try {
      const saved = localStorage.getItem('opes_cdms_idle_lock_minutes');
      if (saved !== null) {
        const mins = Number(saved);
        if (Number.isFinite(mins) && mins === 0) return 0;
        if (Number.isFinite(mins) && mins >= 1 && mins <= 120) return mins * 60 * 1000;
      }
    } catch {
      // ignore storage errors
    }
    return IDLE_LOCK_MS;
  };
  const resetIdleAutoLock = () => {
    if (idleLockTimer) clearTimeout(idleLockTimer);
    idleLockTimer = null;
    const ms = getConfiguredIdleMs();
    if (!ms) return;
    idleLockTimer = setTimeout(async () => {
      try {
        const gate = $('loginGateView');
        if (gate && !gate.classList.contains('hidden')) return;
        await window.opesDesktop.lockWorkstation();
        const refreshed = await window.opesDesktop.getBootstrap();
        renderStatus(refreshed);
        showLoginGate();
        showNotice($('gateNotice'), t('toastIdleLocked'), 'warn');
      } catch {
        // non-fatal
      }
    }, ms);
  };
  const idleSel = $('setupIdleTimeoutSelect');
  if (idleSel) {
    try {
      const saved = localStorage.getItem('opes_cdms_idle_lock_minutes');
      if (saved !== null && Array.from(idleSel.options).some((o) => o.value === saved)) {
        idleSel.value = saved;
      }
    } catch {
      // ignore
    }
    idleSel.addEventListener('change', () => {
      try {
        localStorage.setItem('opes_cdms_idle_lock_minutes', idleSel.value);
      } catch {
        // ignore
      }
      resetIdleAutoLock();
      showToast(t('setupIdleLockLabel'), t('toastIdleTimeoutSaved'), 'ok');
    });
  }
  for (const evt of ['pointerdown', 'keydown', 'touchstart', 'scroll']) {
    window.addEventListener(evt, resetIdleAutoLock, {passive: true});
  }
  resetIdleAutoLock();

  if ($('dashBackupMirrorBadge')) {
    $('dashBackupMirrorBadge').addEventListener('click', () => switchPanel('audit'));
  }

  // First-Run Hospital Setup Checklist & Printer/QR/VLAN Test Prints (v1.3.0)
  if ($('tabSetupBtn')) {
    $('tabSetupBtn').addEventListener('click', () => renderSetupReadinessChecklist());
  }
  if ($('setupPrintTestA4Btn')) {
    $('setupPrintTestA4Btn').addEventListener('click', () => printHospitalTestPage('A4'));
  }
  if ($('setupPrintTest80Btn')) {
    $('setupPrintTest80Btn').addEventListener('click', () => printHospitalTestPage('THERMAL_80'));
  }
  if ($('setupPrintVlanChecklistBtn')) {
    $('setupPrintVlanChecklistBtn').addEventListener('click', () => printHospitalTestPage('VLAN'));
  }

  // Dashboard quick actions
  $('dashNewDocBtn').addEventListener('click', () => switchPanel('forms'));
  $('dashSharedBtn').addEventListener('click', () => switchPanel('shared'));
  $('dashOpenMyDeskBtn').addEventListener('click', () => {
    const activeRole = (bootState && bootState.activeStaff && bootState.activeStaff.role) || '';
    const filterEl = $('sharedFilterDesk');
    if (activeRole && Array.from(filterEl.options).some((o) => o.value === activeRole)) {
      filterEl.value = activeRole;
    } else {
      filterEl.value = '';
    }
    switchPanel('shared');
  });
  $('dashViewAllFormsBtn').addEventListener('click', () => switchPanel('forms'));
  $('dashViewAllDraftsBtn').addEventListener('click', () => switchPanel('drafts'));
  $('dashOpenLanBtn').addEventListener('click', () => switchPanel('lan'));
  $('dashOpenAuditBtn').addEventListener('click', () => switchPanel('audit'));

  if ($('dashQuickTilesRow')) {
    $('dashQuickTilesRow').querySelectorAll('[data-quick-panel]').forEach((tile) => {
      tile.addEventListener('click', () => {
        const target = tile.getAttribute('data-quick-panel');
        if (target) switchPanel(target);
      });
    });
  }
  if ($('dashOnboardingDismissBtn')) {
    $('dashOnboardingDismissBtn').addEventListener('click', () => {
      try {
        localStorage.setItem('opes_ob_dismissed', '1');
      } catch {
        // ignore
      }
      if ($('dashOnboardingBanner')) $('dashOnboardingBanner').classList.add('hidden');
    });
  }
  if ($('obStepFacilityBtn')) $('obStepFacilityBtn').addEventListener('click', () => switchPanel('setup'));
  if ($('obStepStaffBtn')) {
    $('obStepStaffBtn').addEventListener('click', () => {
      switchPanel('setup');
      if ($('setupStaffId')) $('setupStaffId').focus();
    });
  }
  if ($('obStepBrandingBtn')) $('obStepBrandingBtn').addEventListener('click', () => switchPanel('branding'));

  if ($('editorPinBtn')) {
    $('editorPinBtn').addEventListener('click', () => {
      if (!activeEditor || !activeEditor.template) return;
      const added = togglePinnedForm(activeEditor.template);
      showToast(added ? t('toastPinnedAdded') : t('toastPinnedRemoved'), activeEditor.template.title, 'ok');
    });
  }
  const handleSaveAndPrint = async () => {
    const saved = await saveActiveDocument();
    if (saved) {
      await setEditorMode('preview');
      triggerPrintActiveView();
    }
  };
  if ($('editorSaveAndPrintBtn')) {
    $('editorSaveAndPrintBtn').addEventListener('click', handleSaveAndPrint);
  }
  if ($('editorTopSavePrintBtn')) {
    $('editorTopSavePrintBtn').addEventListener('click', handleSaveAndPrint);
  }
  if ($('editorQuickStampBtn')) {
    $('editorQuickStampBtn').addEventListener('click', () => {
      quickStampActiveForm();
    });
  }
  if ($('editorMoreToolsBtn') && $('editorMoreToolsDrawer')) {
    $('editorMoreToolsBtn').addEventListener('click', () => {
      const drawer = $('editorMoreToolsDrawer');
      const isHidden = drawer.classList.toggle('hidden');
      $('editorMoreToolsBtn').setAttribute('aria-expanded', isHidden ? 'false' : 'true');
      $('editorMoreToolsBtn').textContent = isHidden ? t('moreToolsBtn') : t('moreToolsHideBtn');
    });
  }
  if ($('editorValidationBadge')) {
    $('editorValidationBadge').addEventListener('click', () => {
      if (!activeEditor) return;
      refreshEditorValidationBadge(true);
      const summary = computeEditorValidationSummary(
        {sections: getFormSections(activeEditor.template)},
        activeEditor.formData,
        {patientName: $('edPatientName').value, patientMrn: $('edPatientMrn').value},
      );
      if (!summary.ready) {
        showToast(t('toastMissingTitle'), summary.missing.slice(0, 4).join(', '), 'warn');
      } else {
        showToast(t('validationReady'), activeEditor.template.title, 'ok');
      }
    });
  }

  $('dashSearchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      $('searchInput').value = $('dashSearchInput').value;
      $('deptFilter').value = '';
      $('docTypeFilter').value = '';
      switchPanel('forms');
      loadTemplates($('searchInput').value, '', false, '');
    }
  });

  // Drafts, Reports, Shared Folder & Peers
  $('draftsNewBtn').addEventListener('click', () => switchPanel('forms'));
  $('refreshDraftsBtn').addEventListener('click', () => loadDrafts());
  const draftFilterBtns = [
    ['draftFilterAllBtn', 'ALL'],
    ['draftFilterLocalBtn', 'LOCAL'],
    ['draftFilterSharedBtn', 'SHARED'],
    ['draftFilterPendingBtn', 'PENDING'],
  ];
  for (const [btnId, filterKey] of draftFilterBtns) {
    $(btnId).addEventListener('click', () => {
      activeDraftFilter = filterKey;
      for (const [id, key] of draftFilterBtns) {
        $(id).classList.toggle('btn-sm-primary', key === filterKey);
      }
      loadDrafts();
    });
  }
  if ($('draftsStatusSummary')) {
    $('draftsStatusSummary').querySelectorAll('[data-draft-status]').forEach((pill) => {
      pill.addEventListener('click', () => {
        activeDraftStatusFilter = pill.getAttribute('data-draft-status') || 'ALL';
        $('draftsStatusSummary').querySelectorAll('[data-draft-status]').forEach((p) => {
          p.classList.toggle('is-active', p === pill);
        });
        loadDrafts();
      });
    });
  }
  $('draftsSearchInput').addEventListener('input', () => loadDrafts());
  if ($('draftsDeptFilter')) {
    $('draftsDeptFilter').addEventListener('change', () => loadDrafts());
  }
  if ($('draftsResetFiltersBtn')) {
    $('draftsResetFiltersBtn').addEventListener('click', () => {
      activeDraftFilter = 'ALL';
      activeDraftStatusFilter = 'ALL';
      for (const [id, key] of draftFilterBtns) {
        if ($(id)) $(id).classList.toggle('btn-sm-primary', key === 'ALL');
      }
      if ($('draftsStatusSummary')) {
        $('draftsStatusSummary').querySelectorAll('[data-draft-status]').forEach((p) => {
          p.classList.toggle('is-active', p.getAttribute('data-draft-status') === 'ALL');
        });
      }
      if ($('draftsDeptFilter')) $('draftsDeptFilter').value = '';
      if ($('draftsSearchInput')) $('draftsSearchInput').value = '';
      if ($('draftsSortSelect')) $('draftsSortSelect').value = 'NEWEST';
      loadDrafts();
    });
  }
  $('refreshReportsBtn').addEventListener('click', () => loadReports());
  if ($('reportsApplyDateBtn')) {
    $('reportsApplyDateBtn').addEventListener('click', () => loadReports());
  }
  if ($('reportsClearDateBtn')) {
    $('reportsClearDateBtn').addEventListener('click', () => {
      if ($('reportsFromDate')) $('reportsFromDate').value = '';
      if ($('reportsToDate')) $('reportsToDate').value = '';
      loadReports();
    });
  }
  $('printReportsBtn').addEventListener('click', () => window.opesDesktop.printView({landscape: false}));
  if ($('exportReportsCsvBtn')) {
    $('exportReportsCsvBtn').addEventListener('click', async () => {
      try {
        const analytics = await window.opesDesktop.getReportsAnalytics();
        if (!analytics) return;
        const rows = [];
        for (const [k, v] of Object.entries(analytics.docTypeCounts || {})) {
          rows.push(['Catalog Document Type', k || 'FORM', Number(v || 0)]);
        }
        for (const [k, v] of Object.entries(analytics.localByDepartment || {})) {
          rows.push(['Local Saved Records by Dept', k || 'GEN', Number(v || 0)]);
        }
        for (const [k, v] of Object.entries(analytics.localByStatus || {})) {
          rows.push(['Local Saved Records by Status', k || 'DRAFT', Number(v || 0)]);
        }
        downloadCsvFile('opes-cdms-reports-' + new Date().toISOString().slice(0, 10) + '.csv', ['Section', 'Category', 'Count'], rows);
        showNotice($('syncBanner'), 'Exported Reports & Analytics CSV summary.', 'ok');
      } catch (err) {
        showNotice($('syncBanner'), (err && err.message) || 'Could not export reports CSV.', 'warn');
      }
    });
  }
  if ($('exportLocalDeptCsvBtn')) {
    $('exportLocalDeptCsvBtn').addEventListener('click', async () => {
      try {
        const allDocs = await window.opesDesktop.listLocalDocuments();
        const fromDate = ($('reportsFromDate') && $('reportsFromDate').value) || '';
        const toDate = ($('reportsToDate') && $('reportsToDate').value) || '';
        const matched = fromDate || toDate ? filterDocsByDateRange(allDocs, fromDate, toDate) : allDocs;
        const rows = buildLocalDeptBreakdownCsvRows(matched);
        if (!rows.length) {
          showNotice($('syncBanner'), t('toastDeptCsvEmpty'), 'warn');
          return;
        }
        downloadCsvFile(
          'opes-cdms-local-dept-breakdown-' + new Date().toISOString().slice(0, 10) + '.csv',
          ['Department Code', 'Total Records', 'Draft', 'In Review', 'Finalized'],
          rows,
        );
        showNotice($('syncBanner'), t('toastDeptCsvExported'), 'ok');
        announceSr(t('toastDeptCsvExported'));
      } catch (err) {
        showNotice($('syncBanner'), (err && err.message) || 'Could not export department CSV.', 'warn');
      }
    });
  }
  if ($('exportDraftsCsvBtn')) {
    $('exportDraftsCsvBtn').addEventListener('click', () => {
      const rows = buildDraftsLedgerCsvRows(lastRenderedDraftDocs);
      if (!rows.length) {
        showNotice($('syncBanner'), t('toastDraftsCsvEmpty'), 'warn');
        return;
      }
      downloadCsvFile(
        'opes-cdms-saved-documents-' + new Date().toISOString().slice(0, 10) + '.csv',
        ['UID', 'Template Code', 'Title', 'Patient / Client', 'MRN', 'Department', 'Status', 'Updated At'],
        rows,
      );
      showNotice($('syncBanner'), t('toastDraftsCsvExported'), 'ok');
      announceSr(t('toastDraftsCsvExported'));
    });
  }
  if ($('draftsSortSelect')) {
    $('draftsSortSelect').addEventListener('change', () => loadDrafts().catch(() => {}));
  }
  if ($('draftsSelectAllCb')) {
    $('draftsSelectAllCb').addEventListener('change', (e) => {
      if (e.target.checked) {
        for (const d of lastRenderedDraftDocs) if (d.uid) selectedDraftUids.add(d.uid);
      } else {
        selectedDraftUids.clear();
      }
      loadDrafts().catch(() => {});
    });
  }
  if ($('draftsBulkClearBtn')) {
    $('draftsBulkClearBtn').addEventListener('click', () => {
      selectedDraftUids.clear();
      focusedDraftUid = null;
      quickBarDismissedUid = null;
      loadDrafts().catch(() => {});
    });
  }
  if ($('draftsBulkPrintBtn')) {
    $('draftsBulkPrintBtn').addEventListener('click', () => {
      runBatchPrintSelectedDocs().catch(() => {});
    });
  }
  if ($('draftsBulkExportBtn')) {
    $('draftsBulkExportBtn').addEventListener('click', async () => {
      const uids = Array.from(selectedDraftUids);
      if (!uids.length) return;
      const items = [];
      for (const u of uids) {
        try {
          const doc = await window.opesDesktop.getLocalDocument(u);
          if (doc) items.push(doc);
        } catch {
          // skip unreadable doc
        }
      }
      const blob = new Blob([JSON.stringify({exportedAt: new Date().toISOString(), count: items.length, documents: items}, null, 2)], {type: 'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'opes-cdms-selected-docs-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showNotice($('syncBanner'), 'Exported ' + items.length + ' selected document(s) as JSON.', 'ok');
    });
  }
  if ($('draftsBulkFinalizeBtn')) {
    $('draftsBulkFinalizeBtn').addEventListener('click', async () => {
      const uids = Array.from(selectedDraftUids);
      if (!uids.length) return;
      let done = 0;
      for (const u of uids) {
        try {
          const d = await window.opesDesktop.getLocalDocument(u);
          if (!d || (Number(d.is_shared) === 1 && d.shared_permission === 'VIEW')) continue;
          await window.opesDesktop.saveLocalDocument({
            uid: d.uid,
            templateCode: d.template_code,
            title: d.title,
            departmentCode: d.department_code,
            patientName: d.patient_name || '',
            patientMrn: d.patient_mrn || '',
            patientDob: d.patient_dob || '',
            encounterNumber: d.encounter_number || '',
            status: 'FINALIZED',
            formData: d.formData || {},
          });
          done += 1;
        } catch {
          // continue batch
        }
      }
      selectedDraftUids.clear();
      await loadDrafts();
      showNotice($('syncBanner'), 'Marked ' + done + ' document(s) as Finalized & Ed25519-sealed.', 'ok');
    });
  }
  if ($('draftsBulkDeleteBtn')) {
    $('draftsBulkDeleteBtn').addEventListener('click', () => {
      const uids = Array.from(selectedDraftUids);
      if (!uids.length) return;
      if ($('draftsDeleteConfirmText')) {
        $('draftsDeleteConfirmText').textContent = t('draftsDeleteConfirmMsg').replace('{count}', String(uids.length));
      }
      if ($('draftsDeleteConfirmBar')) $('draftsDeleteConfirmBar').classList.remove('hidden');
    });
  }
  if ($('draftsCancelDeleteBtn')) {
    $('draftsCancelDeleteBtn').addEventListener('click', () => {
      if ($('draftsDeleteConfirmBar')) $('draftsDeleteConfirmBar').classList.add('hidden');
    });
  }
  if ($('draftsConfirmDeleteBtn')) {
    $('draftsConfirmDeleteBtn').addEventListener('click', async () => {
      const uids = Array.from(selectedDraftUids);
      if ($('draftsDeleteConfirmBar')) $('draftsDeleteConfirmBar').classList.add('hidden');
      if (!uids.length) return;
      let removed = 0;
      for (const u of uids) {
        try {
          await window.opesDesktop.deleteLocalDocument(u);
          removed += 1;
        } catch {
          // continue batch
        }
      }
      selectedDraftUids.clear();
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      await loadDrafts();
      showNotice($('syncBanner'), t('toastDraftsDeleted') + ' (' + removed + ')', 'ok');
      announceSr(t('toastDraftsDeleted'));
    });
  }
  $('refreshPeersBtn').addEventListener('click', () => refreshPeers());
  $('refreshSharedBtn').addEventListener('click', () => loadSharedFolder());
  $('sharedFilterDesk').addEventListener('change', () => {
    sharedFilterMineOnly = false;
    loadSharedFolder();
  });
  $('sharedFilterMineBtn').addEventListener('click', () => {
    sharedFilterMineOnly = !sharedFilterMineOnly;
    loadSharedFolder();
  });
  if ($('sharedSearchInput')) {
    $('sharedSearchInput').addEventListener('input', () => loadSharedFolder());
  }
  if ($('sharedPriorityFilter')) {
    $('sharedPriorityFilter').addEventListener('change', () => loadSharedFolder());
  }
  if ($('sharedResetFiltersBtn')) {
    $('sharedResetFiltersBtn').addEventListener('click', () => {
      sharedFilterMineOnly = false;
      if ($('sharedFilterDesk')) $('sharedFilterDesk').value = '';
      if ($('sharedSearchInput')) $('sharedSearchInput').value = '';
      if ($('sharedPriorityFilter')) $('sharedPriorityFilter').value = 'ALL';
      const allTab = $('sharedTabAllBtn');
      if (allTab && !allTab.classList.contains('active')) {
        allTab.click();
      } else {
        loadSharedFolder();
      }
    });
  }
  if ($('sharedPrintSlipBtn')) {
    $('sharedPrintSlipBtn').addEventListener('click', () => printSharedDispatchSlip());
  }
  if ($('sharedClearCompletedBtn')) {
    $('sharedClearCompletedBtn').addEventListener('click', () => {
      const done = selectCompletedSharedItems(lastSharedRawItems);
      if (!done.length) {
        if ($('sharedClearConfirmBar')) $('sharedClearConfirmBar').classList.add('hidden');
        showNotice($('syncBanner'), t('toastSharedClearNone'), 'warn');
        return;
      }
      if ($('sharedClearConfirmText')) {
        $('sharedClearConfirmText').textContent = t('sharedClearConfirmMsg').replace('{count}', String(done.length));
      }
      if ($('sharedClearConfirmBar')) $('sharedClearConfirmBar').classList.remove('hidden');
    });
  }
  if ($('sharedCancelClearBtn')) {
    $('sharedCancelClearBtn').addEventListener('click', () => {
      if ($('sharedClearConfirmBar')) $('sharedClearConfirmBar').classList.add('hidden');
    });
  }
  if ($('sharedConfirmClearBtn')) {
    $('sharedConfirmClearBtn').addEventListener('click', async () => {
      const done = selectCompletedSharedItems(lastSharedRawItems);
      if ($('sharedClearConfirmBar')) $('sharedClearConfirmBar').classList.add('hidden');
      if (!done.length) return;
      let removed = 0;
      for (const it of done) {
        try {
          await window.opesDesktop.deleteSharedItem(it.id);
          removed += 1;
        } catch {
          // continue clearing remaining items
        }
      }
      await loadSharedFolder();
      showToast(t('toastSharedCleared'), removed + ' file(s)', 'ok');
    });
  }

  // Shared Folder File Picker + Drag & Drop
  $('pickSharedFileBtn').addEventListener('click', async () => {
    try {
      const instructionType = $('sharedInstructionType').value || 'PRINT_AND_BRING';
      const toUsername = $('sharedToUsername').value.trim().replace(/^@+/, '');
      const priority = $('sharedPriority').value || 'NORMAL';
      const copies = Math.max(1, Math.min(500, parseInt($('sharedCopies').value || '1', 10) || 1));
      const paperSize = $('sharedPaperSize').value || 'A4';
      const res = await window.opesDesktop.pickAndShareFile({
        targetDesk: $('sharedTargetDesk').value,
        toUsername,
        purpose: mapInstructionToPurpose(instructionType),
        instructionType,
        priority,
        copies,
        paperSize,
        note: $('sharedNote').value.trim(),
      });
      if (res.canceled) return;
      $('sharedNote').value = '';
      $('sharedToUsername').value = '';
      $('sharedCopies').value = '1';
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      await loadSharedFolder();
      showNotice(
        $('syncBanner'),
        'Added ' +
          res.item.filename +
          ' for ' +
          (toUsername ? '@' + toUsername + ' · ' : '') +
          (DESK_LABELS[res.item.target_desk || res.item.targetDesk] || res.item.target_desk || res.item.targetDesk) +
          ' (' +
          getInstructionLabel(instructionType) +
          ').',
        'ok',
      );
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Could not add file to Shared Folder.', 'warn');
    }
  });

  const dropZone = $('sharedDropZone');
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });
  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('drag-over');
  });
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length > 0) {
      handleDroppedFile(files[0]);
    }
  });

  // AI Clinical Assistant Panel
  $('aiLoadDocSelect').addEventListener('change', async (e) => {
    const uid = e.target.value;
    if (!uid) return;
    try {
      const doc = await window.opesDesktop.getLocalDocument(uid);
      if (!doc) return;
      $('aiDocTitleInput').value = doc.title || doc.template_code || 'Clinical Document';
      const lines = [
        'Record UID: ' + doc.uid,
        'Template: ' + doc.title + ' (' + doc.template_code + ')',
        'Department: ' + doc.department_code + ' | Status: ' + (doc.status || 'DRAFT'),
        'Patient: ' + (doc.patient_name || '—') + ' | MRN: ' + (doc.patient_mrn || '—'),
      ];
      for (const [k, v] of Object.entries(doc.formData || {})) {
        if (v !== undefined && v !== null && String(v).trim() !== '') {
          lines.push(k + ': ' + (typeof v === 'object' ? JSON.stringify(v) : String(v)));
        }
      }
      $('aiPromptInput').value = lines.join('\n');
    } catch (err) {
      showNotice($('syncBanner'), (err && err.message) || 'Could not load saved document into AI Assist.', 'warn');
    }
  });

  $('aiAssistForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const promptText = $('aiPromptInput').value.trim();
    if (!promptText) {
      $('aiOutputBox').textContent = 'Enter clinical draft notes, consent text, or a policy question first.';
      return;
    }
    $('aiOutputBox').textContent = 'Contacting OPES Clinical AI Governance service…';
    try {
      const out = await window.opesDesktop.runAiAssist({
        mode: $('aiModeSelect').value,
        language: $('aiLangSelect').value,
        title: $('aiDocTitleInput').value.trim() || 'Clinical Document',
        text: promptText,
        question: promptText,
      });
      $('aiOutputBox').textContent = formatAiResponse(out);
    } catch (err) {
      $('aiOutputBox').textContent =
        'Cloud AI unavailable: ' +
        ((err && err.message) || 'Not signed in online.') +
        '\n\nTip: Click "Run Offline Local Rule Check" to run local offline privacy & completeness checks without internet.';
    }
  });

  $('aiLocalAuditBtn').addEventListener('click', () => {
    const text = $('aiPromptInput').value.trim();
    if (!text) {
      $('aiOutputBox').textContent = 'Paste clinical text above to run the Offline Local Rule Check.';
      return;
    }
    const findings = [];
    const wordCount = text.split(/\s+/).filter(Boolean).length;
    if (wordCount < 12) findings.push('Short clinical entry (' + wordCount + ' words) — consider documenting clinical rationale & plan.');
    if (/\b\d{3}[-.\s]?\d{2}[-.\s]?\d{4}\b|\b\+?237\s?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}[\s.-]?\d{2}\b/.test(text)) {
      findings.push('Potential phone number or national ID pattern detected — verify PII redaction before external sharing.');
    }
    if (/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/.test(text)) {
      findings.push('Email address detected in clinical text — review privacy rules if anonymizing.');
    }
    if (!/sign|dr\.|nurse|date|plan/i.test(text)) {
      findings.push('No clinician sign-off, date, or management plan keywords found.');
    }
    $('aiOutputBox').textContent =
      'Offline Local Rule Check (No Internet Required)\n' +
      '--------------------------------------------------\n' +
      'Word count: ' +
      wordCount +
      '\n\n' +
      (findings.length ? 'Findings:\n- ' + findings.join('\n- ') : 'No local completeness or PII warnings flagged.');
  });

  if ($('aiClearBtn')) {
    $('aiClearBtn').addEventListener('click', () => {
      $('aiDocTitleInput').value = '';
      $('aiPromptInput').value = '';
      if ($('aiLoadDocSelect')) $('aiLoadDocSelect').value = '';
      $('aiOutputBox').textContent =
        'Select a mode and submit clinical notes or open any form and click "AI Check" in the Editor toolbar.';
    });
  }

  if ($('aiCopyOutputBtn')) {
    $('aiCopyOutputBtn').addEventListener('click', async () => {
      const outText = ($('aiOutputBox').textContent || '').trim();
      if (!outText) return;
      try {
        await copyTextSafe(outText);
        showNotice($('syncBanner'), 'Copied Assistant output to clipboard.', 'ok');
      } catch (_err) {
        showNotice($('syncBanner'), 'Could not copy output automatically.', 'warn');
      }
    });
  }
  if ($('aiDownloadTxtBtn')) {
    $('aiDownloadTxtBtn').addEventListener('click', () => {
      const outText = ($('aiOutputBox') && $('aiOutputBox').textContent.trim()) || '';
      if (!outText) {
        showNotice($('syncBanner'), t('toastAiEmptyDownload'), 'warn');
        return;
      }
      const blob = new Blob([outText], {type: 'text/plain;charset=utf-8;'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'opes-ai-assist-' + new Date().toISOString().slice(0, 10) + '.txt';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      updateAiOutputStats();
    });
  }
  if ($('aiOutputBox') && typeof MutationObserver !== 'undefined') {
    const aiObs = new MutationObserver(() => updateAiOutputStats());
    aiObs.observe($('aiOutputBox'), {childList: true, characterData: true, subtree: true});
    updateAiOutputStats();
  }

  if ($('aiPresetsRow')) {
    const presetConfig = {
      completeness: {
        mode: 'presign-coach',
        title: 'Pre-Sign Completeness Audit',
        sample: 'Patient discharged in stable condition. Management plan and clinician signature attached. Date: 2026-12-31.',
      },
      pii: {
        mode: 'pii-scan',
        title: 'PII Redaction Check',
        sample: 'Contact note: patient@example.com or +237 670 41 62 38 should be redacted before external publication.',
      },
      consent: {
        mode: 'plain-language',
        title: 'Informed Consent Readability Check',
        sample: 'This consent explains procedure risks, benefits, alternatives, and follow-up plan in plain language. Signed and dated.',
      },
      required: {
        mode: 'presign-coach',
        title: 'Empty Required Fields Check',
        sample: 'Chief complaint: [blank]\nDiagnosis: [blank]\nPlan: pending clinician review.',
      },
    };
    $('aiPresetsRow').querySelectorAll('[data-ai-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-ai-preset');
        const cfg = presetConfig[key];
        if (!cfg) return;
        $('aiModeSelect').value = cfg.mode;
        if (!$('aiDocTitleInput').value.trim()) $('aiDocTitleInput').value = cfg.title;
        if (!$('aiPromptInput').value.trim()) $('aiPromptInput').value = cfg.sample;
        $('aiLocalAuditBtn').click();
        if (key === 'required') {
          const blanks = ($('aiPromptInput').value.match(/\[blank\]|\bTBD\b|\bN\/A\b|\b_{3,}/gi) || []).length;
          if (blanks > 0) {
            $('aiOutputBox').textContent += '\n- Empty/placeholder marker(s) detected: ' + blanks + ' — complete all required fields before signing.';
          }
        }
      });
    });
  }

  // Audit, External Trust Verifier & Backup
  $('refreshAuditBtn').addEventListener('click', () => loadAuditTrail());
  if ($('auditSearchInput')) {
    $('auditSearchInput').addEventListener('input', () => renderAuditEventsTable());
  }
  if ($('auditTypePills')) {
    $('auditTypePills').addEventListener('click', (e) => {
      const pill = e.target.closest('[data-audit-type]');
      if (!pill) return;
      activeAuditTypeFilter = pill.getAttribute('data-audit-type') || 'ALL';
      $('auditTypePills').querySelectorAll('[data-audit-type]').forEach((b) => {
        b.classList.toggle('is-active', b === pill);
      });
      renderAuditEventsTable();
    });
  }
  if ($('auditResetFiltersBtn')) {
    $('auditResetFiltersBtn').addEventListener('click', () => {
      activeAuditTypeFilter = 'ALL';
      if ($('auditSearchInput')) $('auditSearchInput').value = '';
      if ($('auditTypePills')) {
        $('auditTypePills').querySelectorAll('[data-audit-type]').forEach((b) => {
          b.classList.toggle('is-active', b.getAttribute('data-audit-type') === 'ALL');
        });
      }
      renderAuditEventsTable();
    });
  }
  if ($('exportAuditCsvBtn')) {
    $('exportAuditCsvBtn').addEventListener('click', async () => {
      try {
        const res = await window.opesDesktop.getAuditTrail();
        const events = (res && res.events) || [];
        const rows = events.map((ev) => [
          ev.id,
          ev.created_at || '',
          ev.action || '',
          ev.actor_email || '',
          ev.entry_hash || '',
        ]);
        downloadCsvFile('opes-cdms-audit-' + new Date().toISOString().slice(0, 10) + '.csv', ['ID', 'Timestamp', 'Action', 'Actor', 'EntryHash'], rows);
        showNotice($('syncBanner'), 'Exported ' + rows.length + ' audit chain event(s) to CSV.', 'ok');
      } catch (err) {
        showNotice($('syncBanner'), (err && err.message) || 'Could not export audit CSV.', 'warn');
      }
    });
  }
  if ($('auditPrintReportBtn')) {
    $('auditPrintReportBtn').addEventListener('click', () => {
      printAuditVerificationReport().catch(() => {});
    });
  }
  if ($('lanExportCsvBtn')) {
    $('lanExportCsvBtn').addEventListener('click', () => {
      const q = ($('lanPeerFilterInput') && $('lanPeerFilterInput').value) || '';
      const peers = filterLanPeers(lastLanPeers, q);
      if (!peers.length) {
        showNotice($('syncBanner'), t('toastLanCsvEmpty'), 'warn');
        return;
      }
      const rows = buildSafeLanPeersCsvRows(peers);
      downloadCsvFile('opes-cdms-lan-peers-' + new Date().toISOString().slice(0, 10) + '.csv', ['Workstation', 'Hospital', 'IP', 'Port', 'Status', 'LastSeen'], rows);
      showToast(t('toastLanCsvExported').replace('{count}', String(rows.length)), 'CSV', 'ok');
    });
  }
  $('verifyExternalDocBtn').addEventListener('click', async () => {
    try {
      const res = await window.opesDesktop.verifyExternalSignedFile();
      if (res.canceled) return;
      const v = res.verdict || res;
      const keyLabel = v.keyId || v.signerKeyId || '';
      showNotice(
        $('auditVerifyBanner'),
        (v.valid ? 'TRUSTED SIGNED RECORD: ' : 'UNTRUSTED / TAMPERED RECORD: ') +
          (v.reason || 'Verification completed.') +
          (v.uid ? ' · UID: ' + v.uid : '') +
          (keyLabel ? ' · Signer Key: ' + keyLabel : '') +
          (v.actualSha256 ? ' · SHA-256: ' + v.actualSha256.slice(0, 18) + '…' : ''),
        v.valid ? 'ok' : 'err',
      );
    } catch (err) {
      showNotice($('auditVerifyBanner'), (err && err.message) || 'Unable to verify external signed file.', 'err');
    }
  });
  $('qrVerifyForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = $('qrVerifyInput').value.trim();
    if (!raw) {
      $('qrVerifyResult').textContent = 'Paste a scanned QR link or Record UID (e.g. DOC-…) first.';
      return;
    }
    try {
      const res = await window.opesDesktop.verifyQrString(raw);
      const docTitle = (res.document && res.document.title) || res.title || '';
      const docDept = (res.document && res.document.departmentCode) || res.departmentCode || '';
      $('qrVerifyResult').textContent =
        (res.valid ? 'VERIFIED: ' : 'WARNING: ') +
        res.reason +
        (docTitle ? ' · ' + docTitle + (docDept ? ' (' + docDept + ')' : '') : '');
      $('qrVerifyResult').className = res.valid ? 'row-sub mt-8 text-navy' : 'row-sub mt-8';
      showNotice($('auditVerifyBanner'), res.reason, res.valid ? 'ok' : 'warn');
    } catch (err) {
      $('qrVerifyResult').textContent = (err && err.message) || 'QR verification failed.';
    }
  });
  $('exportBackupBtn').addEventListener('click', async () => {
    try {
      const res = await window.opesDesktop.exportOfflineBackup();
      if (!res.canceled) {
        recordLastBackupTimestamp();
        refreshDashboardBackupBanner();
        await refreshSyncStorageSummary();
        await loadAuditTrail();
        showNotice($('syncBanner'), 'Exported ' + res.documentCount + ' offline document(s) to ' + res.filePath, 'ok');
      }
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Backup export failed.', 'warn');
    }
  });
  if ($('dashBannerBackupBtn')) {
    $('dashBannerBackupBtn').addEventListener('click', async () => {
      try {
        const res = await window.opesDesktop.exportOfflineBackup();
        if (!res.canceled) {
          recordLastBackupTimestamp();
          refreshDashboardBackupBanner();
          await refreshSyncStorageSummary();
          showNotice($('syncBanner'), 'Exported ' + res.documentCount + ' offline document(s) to ' + res.filePath, 'ok');
        }
      } catch (err) {
        showNotice($('syncBanner'), (err && err.message) || 'Backup export failed.', 'warn');
      }
    });
  }
  if ($('dashBannerDismissBtn')) {
    $('dashBannerDismissBtn').addEventListener('click', () => {
      dashBackupDismissed = true;
      refreshDashboardBackupBanner();
    });
  }
  if ($('dashQuickBackupBtn')) {
    $('dashQuickBackupBtn').addEventListener('click', async () => {
      try {
        const res = await window.opesDesktop.exportOfflineBackup();
        if (!res.canceled) {
          recordLastBackupTimestamp();
          refreshDashboardBackupBanner();
          await refreshSyncStorageSummary();
          showNotice($('syncBanner'), 'Exported ' + res.documentCount + ' offline document(s) to ' + res.filePath, 'ok');
        }
      } catch (err) {
        showNotice($('syncBanner'), (err && err.message) || 'Backup export failed.', 'warn');
      }
    });
  }
  $('importBackupBtn').addEventListener('click', async () => {
    try {
      const res = await window.opesDesktop.importOfflineBackup();
      if (!res.canceled) {
        recordLastBackupTimestamp();
        const refreshed = await window.opesDesktop.getBootstrap();
        renderStatus(refreshed);
        await refreshSyncStorageSummary();
        await loadAuditTrail();
        showNotice(
          $('syncBanner'),
          'Restored ' + res.acceptedCount + ' document(s) from offline backup (' + res.conflictCount + ' newer local skipped).',
          'ok',
        );
      }
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Backup restore failed.', 'warn');
    }
  });

  // Restore bundled forms & Load More pagination
  $('reseedBtn').addEventListener('click', async () => {
    try {
      const res = await window.opesDesktop.reseedCatalog();
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      await loadDepartments();
      await loadTemplates('', '', false, '');
      showNotice(
        $('syncBanner'),
        'Restored ' + (res.templates || 0).toLocaleString() + ' clinical forms across ' + (res.departments || 0) + ' departments.',
        'ok',
      );
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Unable to restore bundled forms.', 'err');
    }
  });

  $('loadMoreFormsBtn').addEventListener('click', () => {
    loadTemplates($('searchInput').value, $('deptFilter').value, true, $('docTypeFilter').value).catch(() => {});
  });

  // Editor & Preview controls
  $('editorBackBtn').addEventListener('click', () => switchPanel('forms'));
  if ($('editorDirtySaveLeaveBtn')) {
    $('editorDirtySaveLeaveBtn').addEventListener('click', async () => {
      const saved = await saveActiveDocument();
      if (saved) {
        const dest = pendingLeavePanel || 'forms';
        pendingLeavePanel = null;
        if ($('editorDirtyGuardBar')) $('editorDirtyGuardBar').classList.add('hidden');
        switchPanel(dest, true);
      }
    });
  }
  if ($('editorDirtyDiscardLeaveBtn')) {
    $('editorDirtyDiscardLeaveBtn').addEventListener('click', () => {
      const dest = pendingLeavePanel || 'forms';
      pendingLeavePanel = null;
      isEditorDirty = false;
      if ($('editorDirtyGuardBar')) $('editorDirtyGuardBar').classList.add('hidden');
      switchPanel(dest, true);
    });
  }
  if ($('editorDirtyStayBtn')) {
    $('editorDirtyStayBtn').addEventListener('click', () => {
      pendingLeavePanel = null;
      if ($('editorDirtyGuardBar')) $('editorDirtyGuardBar').classList.add('hidden');
    });
  }
  window.addEventListener('beforeunload', (e) => {
    if (activeEditor && isEditorDirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  $('modeEditBtn').addEventListener('click', () => setEditorMode('edit'));
  $('modePreviewBtn').addEventListener('click', () => setEditorMode('preview'));
  $('editorPreviewBottomBtn').addEventListener('click', async () => {
    await setEditorMode('preview');
    const scroller = document.querySelector('.main-scroll');
    if (scroller) scroller.scrollTop = 0;
  });
  $('editorSaveBtn').addEventListener('click', saveActiveDocument);
  $('editorSaveBottomBtn').addEventListener('click', saveActiveDocument);

  // Continue on Mobile (Same-Network QR Handoff with full hydrated form & live edits)
  $('editorMobileQrBtn').addEventListener('click', async () => {
    if (!activeEditor) return;
    try {
      if (!activeEditor.uid) {
        const saved = await saveActiveDocument();
        if (!saved) return;
      }
      const handoff = await window.opesDesktop.createMobileHandoff({
        uid: activeEditor.uid,
        templateCode: activeEditor.template.code,
        title: activeEditor.template.title,
        departmentCode: activeEditor.template.department_code,
        patientName: $('edPatientName').value.trim(),
        patientMrn: $('edPatientMrn').value.trim(),
        patientDob: $('edPatientDob').value,
        encounterNumber: $('edEncounter').value.trim(),
        status: $('edStatus').value,
        formData: activeEditor.formData,
        sections: getFormSections(activeEditor.template),
      });
      $('mobileQrTitle').textContent = 'Continue "' + activeEditor.template.title + '" on Mobile';
      $('mobileQrImg').src = handoff.qrDataUrl;
      $('mobileQrUrl').textContent = handoff.url;
      $('mobileQrExpires').textContent =
        'Expires at ' + new Date(handoff.expiresAt).toLocaleTimeString() + ' · Same Hospital Wi-Fi Only (No Internet Needed)';
      $('mobileQrModal').classList.remove('hidden');
      focusModalElement($('mobileQrModal'), $('editorMobileQrBtn'));
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Unable to start Mobile QR Handoff.', 'warn');
    }
  });

  $('closeMobileQrBtn').addEventListener('click', () => {
    closeModalElement($('mobileQrModal'));
  });

  // Send Active Clinical Document PDF to any Shared Folder Destination Desk
  $('editorSendSharedBtn').addEventListener('click', () => {
    if (!activeEditor) return;
    refreshStaffDatalist();
    $('sendSharedTitle').textContent = 'Send "' + activeEditor.template.title + '" with Instructions';
    $('sendSharedPaperSize').value = ($('editorPaperSizeSelect') && $('editorPaperSizeSelect').value) || 'A4';
    $('sendSharedNote').value = 'Sent from Clinical Editor (' + activeEditor.template.code + ')';
    $('sendSharedModal').classList.remove('hidden');
    focusModalElement($('sendSharedModal'), $('editorSendSharedBtn'));
  });

  $('closeSendSharedBtn').addEventListener('click', () => {
    closeModalElement($('sendSharedModal'));
  });

  $('sendSharedForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeEditor) return;
    try {
      const targetDesk = $('sendSharedDesk').value || 'PRINTING_HOUSE';
      const toUsername = $('sendSharedToUsername').value.trim().replace(/^@+/, '');
      const instructionType = $('sendSharedInstructionType').value || 'PRINT_AND_BRING';
      const priority = $('sendSharedPriority').value || 'NORMAL';
      const copies = Math.max(1, Math.min(500, parseInt($('sendSharedCopies').value || '1', 10) || 1));
      const paperSize = $('sendSharedPaperSize').value || 'A4';
      const purpose = mapInstructionToPurpose(instructionType);
      const note = $('sendSharedNote').value.trim() || 'Sent from Clinical Editor (' + activeEditor.template.code + ')';
      closeModalElement($('sendSharedModal'));

      if (!activeEditor.uid) {
        const saved = await saveActiveDocument();
        if (!saved) return;
      }
      if ($('editorPaperSizeSelect')) {
        $('editorPaperSizeSelect').value = paperSize;
      }
      await setEditorMode('preview');
      await waitPaintFrames();
      const isThermalShare = paperSize === 'THERMAL_80' || paperSize === 'THERMAL_58';
      const contentHeightMm = isThermalShare ? Math.ceil(($('a4PreviewSheet').scrollHeight || 420) * 0.2646) : 0;
      const item = await window.opesDesktop.shareClinicalDocument({
        uid: activeEditor.uid,
        targetDesk,
        toUsername,
        purpose,
        instructionType,
        priority,
        copies,
        paperSize,
        contentHeightMm,
        note,
        landscape:
          !isThermalShare &&
          String(activeEditor.template.orientation || '').toUpperCase() === 'LANDSCAPE',
      });
      $('sendSharedToUsername').value = '';
      $('sendSharedCopies').value = '1';
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      showNotice(
        $('syncBanner'),
        'Sent ' +
          paperSize.replace('_', ' ') +
          ' PDF "' +
          item.filename +
          '" to ' +
          (toUsername ? '@' + toUsername + ' · ' : '') +
          (DESK_LABELS[targetDesk] || targetDesk) +
          ' (' +
          getInstructionLabel(instructionType) +
          ').',
        'ok',
      );
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Unable to send document to Shared Folder.', 'warn');
    }
  });

  // In-Editor AI Quality & Completeness Check (Cloud AI if signed in, Offline Local Rule Check otherwise)
  $('editorAiCheckBtn').addEventListener('click', async () => {
    if (!activeEditor) return;
    const localAudit = runOfflineCompletenessCheck(activeEditor.template, activeEditor.formData, {
      patientName: $('edPatientName').value.trim(),
      patientMrn: $('edPatientMrn').value.trim(),
    });
    if (bootState && bootState.signedInEmail) {
      showNotice($('editorAiBanner'), 'Running Cloud AI Pre-Sign Clinical Quality Coach…', 'info');
      try {
        const res = await window.opesDesktop.runAiAssist({
          mode: 'presign-coach',
          title: activeEditor.template.title,
          documentType: activeEditor.template.document_type || 'FORM',
          departmentCode: activeEditor.template.department_code || 'GEN',
          text: serializeActiveFormForAi(),
        });
        showNotice(
          $('editorAiBanner'),
          'Cloud AI Coach (' + localAudit.pct + '% fields filled): ' + formatAiResponse(res).slice(0, 600),
          'ok',
        );
        return;
      } catch {
        // Fall through to clearly labeled offline local rule check
      }
    }
    const missingText = localAudit.missing.length
      ? ' Missing recommended/required items: ' + localAudit.missing.slice(0, 5).join(', ') + '.'
      : ' All required header & signature fields look complete.';
    showNotice(
      $('editorAiBanner'),
      'Offline Local Rule Check: ' +
        localAudit.filledFields +
        '/' +
        localAudit.totalFields +
        ' form fields filled (' +
        localAudit.pct +
        '%).' +
        missingText,
      localAudit.missing.length ? 'warn' : 'ok',
    );
  });

  // Verify Workstation Ed25519 Document Seal
  $('editorVerifySealBtn').addEventListener('click', async () => {
    if (!activeEditor) return;
    if (!activeEditor.uid) {
      showNotice($('editorAiBanner'), 'Save the document first to generate and verify its Ed25519 seal.', 'warn');
      return;
    }
    try {
      const verdict = await window.opesDesktop.verifyLocalDocument(activeEditor.uid);
      showNotice(
        $('editorAiBanner'),
        verdict.reason + (verdict.actualSha256 ? ' · SHA-256: ' + verdict.actualSha256.slice(0, 20) + '…' : ''),
        verdict.valid ? 'ok' : 'err',
      );
    } catch (err) {
      showNotice($('editorAiBanner'), err.message || 'Could not verify document seal.', 'err');
    }
  });

  $('editorPaperSizeSelect').addEventListener('change', () => {
    refreshEditorPaperChrome();
    if (activeEditor && activeEditor.mode === 'preview') {
      renderA4Preview().catch(() => {});
    }
  });

  $('editorPrintBtn').addEventListener('click', triggerPrintActiveView);

  $('editorPdfBtn').addEventListener('click', async () => {
    if (!activeEditor) return;
    try {
      const paperSize = ($('editorPaperSizeSelect') && $('editorPaperSizeSelect').value) || 'A4';
      const isThermal = paperSize === 'THERMAL_80' || paperSize === 'THERMAL_58';
      await setEditorMode('preview');
      await waitPaintFrames();
      const contentHeightMm = isThermal ? Math.ceil(($('a4PreviewSheet').scrollHeight || 420) * 0.2646) : 0;
      const res = await window.opesDesktop.exportDocumentPdf({
        uid: activeEditor.uid || '',
        filename: (activeEditor.template.code || 'OPES-Document') + '-' + paperSize + '.pdf',
        paperSize,
        contentHeightMm,
        landscape: !isThermal && String(activeEditor.template.orientation || '').toUpperCase() === 'LANDSCAPE',
      });
      if (!res.canceled) {
        showNotice($('syncBanner'), 'Exported ' + paperSize.replace('_', ' ') + ' PDF (with QR seal) to ' + res.filePath, 'ok');
      }
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'PDF export failed.', 'warn');
    }
  });

  $('editorXlsxBtn').addEventListener('click', async () => {
    if (!activeEditor) return;
    try {
      const paperSize = ($('editorPaperSizeSelect') && $('editorPaperSizeSelect').value) || 'A4';
      const res = await window.opesDesktop.exportDocumentXlsx({
        uid: activeEditor.uid || '',
        title: activeEditor.template.title,
        templateCode: activeEditor.template.code,
        departmentCode: activeEditor.template.department_code,
        paperSize,
        patientName: $('edPatientName').value.trim(),
        patientMrn: $('edPatientMrn').value.trim(),
        encounterNumber: $('edEncounter') ? $('edEncounter').value.trim() : '',
        status: activeEditor.uid ? 'SAVED' : 'DRAFT',
        formData: activeEditor.formData || {},
      });
      if (!res.canceled) {
        showNotice($('syncBanner'), 'Exported multi-sheet Excel (.xlsx) workbook to ' + res.filePath, 'ok');
      }
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Excel (.xlsx) export failed.', 'warn');
    }
  });

  $('editorCsvBtn').addEventListener('click', async () => {
    if (!activeEditor) return;
    try {
      const res = await window.opesDesktop.exportDocumentCsv({
        uid: activeEditor.uid || '',
        title: activeEditor.template.title,
        templateCode: activeEditor.template.code,
        departmentCode: activeEditor.template.department_code,
        patientName: $('edPatientName').value.trim(),
        patientMrn: $('edPatientMrn').value.trim(),
        encounterNumber: $('edEncounter') ? $('edEncounter').value.trim() : '',
        status: activeEditor.uid ? 'SAVED' : 'DRAFT',
        formData: activeEditor.formData || {},
      });
      if (!res.canceled) {
        showNotice($('syncBanner'), 'Exported Excel-compatible CSV to ' + res.filePath, 'ok');
      }
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Excel CSV export failed.', 'warn');
    }
  });

  // Offline Document & Receipt Studio listeners
  $('studioPresetA4Btn').addEventListener('click', () => loadStudioPreset('A4'));
  $('studioPreset80Btn').addEventListener('click', () => loadStudioPreset('THERMAL_80'));
  $('studioPreset58Btn').addEventListener('click', () => loadStudioPreset('THERMAL_58'));
  $('studioPresetA6Btn').addEventListener('click', () => loadStudioPreset('A6'));
  $('studioPresetQuoteBtn').addEventListener('click', () => loadStudioPreset('QUOTE'));
  $('studioPresetProformaBtn').addEventListener('click', () => loadStudioPreset('PROFORMA'));
  if ($('studioUndoBtn')) $('studioUndoBtn').addEventListener('click', undoStudioChange);
  if ($('studioRedoBtn')) $('studioRedoBtn').addEventListener('click', redoStudioChange);
  $('studioAddSectionBtn').addEventListener('click', () => {
    if (!studioDraft) ensureStudioReady();
    studioDraft.sections.push({
      id: 'sec-' + Date.now(),
      title: 'New Section',
      columns: 2,
      fields: [{key: 'field_' + Math.floor(Math.random() * 900 + 100), label: 'Field Label', type: 'text', required: false, span: 1}],
    });
    commitStudioHistory();
    renderStudioSections();
  });
  $('studioPreviewBtn').addEventListener('click', () => openStudioPreview());
  $('studioPreviewCloseBtn').addEventListener('click', () => closeModalElement($('studioPreviewModal')));
  $('studioCode').addEventListener('input', () => {
    checkStudioOverwriteWarning().catch(() => {});
  });
  $('studioLoadCloneBtn').addEventListener('click', () => loadTemplateIntoStudio(true));
  $('studioLoadEditBtn').addEventListener('click', () => loadTemplateIntoStudio(false));
  $('studioSaveBtn').addEventListener('click', () => saveStudioTemplate(false));
  $('studioSaveOpenBtn').addEventListener('click', () => saveStudioTemplate(true));
  if ($('studioExportJsonBtn')) {
    $('studioExportJsonBtn').addEventListener('click', () => {
      const payload = {
        code: $('studioCode').value.trim().toUpperCase() || 'CUSTOM-FORM',
        title: $('studioTitle').value.trim() || 'Untitled Clinical Form',
        departmentCode: $('studioDept').value || 'GEN',
        documentType: $('studioDocType').value || 'FORM',
        pageSize: $('studioPageSize').value || 'A4',
        orientation: $('studioOrientation').value || 'PORTRAIT',
        category: $('studioCategory').value.trim(),
        banner: $('studioBanner').value.trim(),
        footer: $('studioFooter').value.trim(),
        description: $('studioDesc').value.trim(),
        sections: (studioDraft && studioDraft.sections) || [],
        exportedAt: new Date().toISOString(),
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json;charset=utf-8;'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = payload.code.toLowerCase().replace(/[^a-z0-9_-]+/g, '-') + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(t('toastStudioExported'), payload.code, 'ok');
    });
  }
  if ($('studioImportJsonBtn') && $('studioImportFileInput')) {
    $('studioImportJsonBtn').addEventListener('click', () => $('studioImportFileInput').click());
    $('studioImportFileInput').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const check = validateStudioTemplateJson(parsed);
        if (!check.valid) {
          showNotice($('studioNotice'), check.error || t('toastStudioInvalidJson'), 'warn');
          return;
        }
        const tpl = check.template;
        studioDraft = {sections: tpl.sections, isExisting: false};
        $('studioCode').value = tpl.code;
        $('studioTitle').value = tpl.title;
        if ($('studioDept') && [...$('studioDept').options].some((o) => o.value === tpl.departmentCode)) {
          $('studioDept').value = tpl.departmentCode;
        }
        $('studioDocType').value = tpl.documentType;
        $('studioPageSize').value = tpl.pageSize;
        $('studioOrientation').value = tpl.orientation;
        $('studioCategory').value = tpl.category;
        $('studioBanner').value = tpl.banner;
        $('studioFooter').value = tpl.footer;
        $('studioDesc').value = tpl.description;
        $('studioDeleteBtn').classList.add('hidden');
        resetStudioHistory();
        renderStudioSections();
        showNotice($('studioNotice'), t('toastStudioImported') + ': ' + tpl.title, 'ok');
      } catch (_err) {
        showNotice($('studioNotice'), t('toastStudioInvalidJson'), 'warn');
      }
    });
  }
  $('studioDeleteBtn').addEventListener('click', async () => {
    const code = $('studioCode').value.trim().toUpperCase();
    if (!code) return;
    if (pendingDeleteStudioCode !== code) {
      pendingDeleteStudioCode = code;
      $('studioDeleteBtn').textContent = 'Confirm Delete';
      setTimeout(() => {
        if (pendingDeleteStudioCode === code) {
          pendingDeleteStudioCode = null;
          $('studioDeleteBtn').textContent = 'Delete Template';
        }
      }, 4000);
      return;
    }
    pendingDeleteStudioCode = null;
    $('studioDeleteBtn').textContent = 'Delete Template';
    try {
      await window.opesDesktop.deleteLocalTemplate(code);
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      showNotice($('studioNotice'), 'Deleted template ' + code + ' from local library.', 'ok');
      loadStudioPreset('A4');
    } catch (err) {
      showNotice($('studioNotice'), err.message || 'Could not delete template.', 'warn');
    }
  });

  $('editorJsonBtn').addEventListener('click', async () => {
    if (!activeEditor) return;
    if (!activeEditor.uid) {
      const saved = await saveActiveDocument();
      if (!saved) return;
    }
    try {
      const res = await window.opesDesktop.exportDocumentJson(activeEditor.uid);
      if (!res.canceled) showNotice($('syncBanner'), 'Exported signed JSON record to ' + res.filePath, 'ok');
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'JSON export failed.', 'warn');
    }
  });

  // Facility setup & Staff Username/Role/PIN management
  $('onboardingForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await window.opesDesktop.completeOnboarding({
        hospitalName: $('obHospital').value,
        campusName: $('obCampus').value,
        adminName: $('obAdminName').value,
        adminEmail: $('obAdminEmail').value,
        lanEnabled: $('obLan').checked,
      });
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      showNotice($('syncBanner'), 'Facility profile saved locally and applied to A4 headers & QR stamps.', 'ok');
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Unable to save facility profile.', 'warn');
    }
  });

  $('setupStaffPinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const created = await window.opesDesktop.createLocalStaffPin({
        staffId: $('setupStaffId').value,
        username: $('setupStaffId').value,
        fullName: $('setupStaffName').value,
        role: $('setupStaffRole').value,
        pin: $('setupStaffPin').value,
      });
      $('setupStaffId').value = '';
      $('setupStaffName').value = '';
      $('setupStaffPin').value = '';
      await loadStaffList();
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      showNotice(
        $('syncBanner'),
        'Saved offline account for ' + created.fullName + ' (@' + created.username + ' · ' + getRoleLabel(created.role) + ').',
        'ok',
      );
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Unable to save local staff account.', 'warn');
    }
  });

  if ($('staffSearchInput')) {
    $('staffSearchInput').addEventListener('input', () => loadStaffList());
  }
  if ($('staffRoleFilter')) {
    $('staffRoleFilter').addEventListener('change', () => loadStaffList());
  }
  if ($('staffResetFiltersBtn')) {
    $('staffResetFiltersBtn').addEventListener('click', () => {
      if ($('staffSearchInput')) $('staffSearchInput').value = '';
      if ($('staffRoleFilter')) $('staffRoleFilter').value = '';
      loadStaffList();
    });
  }
  if ($('syncBackupInspectClearBtn')) {
    $('syncBackupInspectClearBtn').addEventListener('click', () => {
      const out = $('syncBackupInspectOut');
      if (out) {
        out.textContent = '';
        out.classList.add('hidden');
      }
      $('syncBackupInspectClearBtn').classList.add('hidden');
    });
  }
  if ($('syncInspectBackupBtn') && $('syncInspectBackupInput')) {
    $('syncInspectBackupBtn').addEventListener('click', () => $('syncInspectBackupInput').click());
    $('syncInspectBackupInput').addEventListener('change', async (e) => {
      const file = e.target && e.target.files && e.target.files[0];
      const out = $('syncBackupInspectOut');
      if (!file || !out) return;
      try {
        const parsed = JSON.parse(await file.text());
        const res = inspectBackupJsonSummary(parsed);
        out.classList.remove('hidden');
        if ($('syncBackupInspectClearBtn')) $('syncBackupInspectClearBtn').classList.remove('hidden');
        if (!res.valid) {
          out.textContent = 'Invalid backup file: ' + (res.error || 'Unknown error');
          showNotice($('syncBanner'), t('toastBackupInvalid'), 'warn');
        } else {
          out.textContent = 'File: ' + file.name + ' (' + formatBytes(file.size) + ')\n' + res.lines.join('\n');
          showNotice($('syncBanner'), t('toastBackupInspected'), 'ok');
          announceSr(t('toastBackupInspected'));
        }
      } catch {
        out.classList.remove('hidden');
        if ($('syncBackupInspectClearBtn')) $('syncBackupInspectClearBtn').classList.remove('hidden');
        out.textContent = t('toastBackupInvalid');
        showNotice($('syncBanner'), t('toastBackupInvalid'), 'warn');
      } finally {
        e.target.value = '';
      }
    });
  }
  if ($('copyDiagnosticsBtn')) {
    $('copyDiagnosticsBtn').addEventListener('click', async () => {
      const text = ($('syncDiagnosticsBox') && $('syncDiagnosticsBox').textContent) || '';
      if (!text || text === '—') return;
      try {
        await copyTextSafe(text);
        showNotice($('syncBanner'), 'Copied non-secret workstation diagnostics summary to clipboard.', 'ok');
      } catch (_err) {
        showNotice($('syncBanner'), 'Could not copy diagnostics automatically.', 'warn');
      }
    });
  }

  $('changeMyPinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await window.opesDesktop.changeOwnStaffPin({
        oldPin: $('myOldPin').value,
        newPin: $('myNewPin').value,
      });
      $('myOldPin').value = '';
      $('myNewPin').value = '';
      showNotice($('syncBanner'), 'Your personal PIN has been updated securely.', 'ok');
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Unable to update your PIN.', 'warn');
    }
  });

  // Online account login inside Setup panel
  $('onlineLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await window.opesDesktop.signInOnline({
        identifier: $('ident').value,
        password: $('pwd').value,
      });
      if (res.requiresMfa) {
        $('mfaForm').classList.remove('hidden');
        showNotice($('loginNotice'), 'Enter the 6-digit MFA code from your authenticator app.', 'ok');
        return;
      }
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      hideNotice($('loginNotice'));
      showNotice($('syncBanner'), 'Signed in to ' + bootState.config.syncEndpoint + '.', 'ok');
    } catch (err) {
      showNotice($('loginNotice'), err.message || 'Unable to sign in online. Offline mode remains active.', 'warn');
    }
  });

  $('mfaForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await window.opesDesktop.verifyMfaOnline({code: $('mfaCode').value});
      $('mfaForm').classList.add('hidden');
      $('mfaCode').value = '';
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      hideNotice($('loginNotice'));
      showNotice($('syncBanner'), 'MFA verified and signed in to ' + bootState.config.syncEndpoint + '.', 'ok');
    } catch (err) {
      showNotice($('loginNotice'), err.message || 'MFA verification failed.', 'warn');
    }
  });

  $('signOutBtn').addEventListener('click', async () => {
    await window.opesDesktop.signOutOnline();
    const refreshed = await window.opesDesktop.getBootstrap();
    renderStatus(refreshed);
    showNotice($('syncBanner'), 'Signed out of online session. Local offline workspace remains ready.', 'ok');
  });

  // LAN automatic background sync toggle & manual pairing
  $('lanAutoSyncToggle').addEventListener('change', async (e) => {
    try {
      const status = await window.opesDesktop.setLanAutoSync(e.target.checked);
      $('lanAutoSyncToggle').checked = status.autoSyncEnabled !== false;
      showNotice(
        $('syncBanner'),
        status.autoSyncEnabled
          ? 'Automatic 45s LAN collaboration sync enabled for same-hospital workstations.'
          : 'Automatic LAN sync paused — manual peer sync remains available.',
        'ok',
      );
    } catch (err) {
      showNotice($('syncBanner'), (err && err.message) || 'Could not update LAN auto-sync setting.', 'warn');
    }
  });

  $('manualLanForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const out = await window.opesDesktop.syncWithLanPeer({
        address: $('lanManualIp').value.trim(),
        syncPort: Number($('lanManualPort').value) || 47821,
        pairingCode: $('lanManualCode').value.trim(),
      });
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      showNotice(
        $('syncBanner'),
        'Paired & synced over LAN with ' +
          out.peer +
          ' — docs pushed ' +
          out.pushed +
          ', pulled ' +
          out.pulled +
          ', shared files synced ' +
          ((out.sharedPushed || 0) + (out.sharedPulled || 0)) +
          '.',
        'ok',
      );
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Manual LAN sync failed.', 'warn');
    }
  });

  // Sync endpoint & License
  $('endpointForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const saved = await window.opesDesktop.setSyncEndpoint($('syncEndpointInput').value);
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      showNotice($('syncBanner'), 'Sync server updated to ' + saved.syncEndpoint, 'ok');
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Invalid sync endpoint.', 'warn');
    }
  });

  $('wsImportLicBtn').addEventListener('click', async () => {
    try {
      const res = await window.opesDesktop.importLicenseFile();
      if (res.canceled) return;
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      showNotice($('syncBanner'), res.verdict.message, res.verdict.valid ? 'ok' : 'warn');
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Unable to import license file.', 'warn');
    }
  });

  $('syncBtn').addEventListener('click', async () => {
    try {
      const out = await window.opesDesktop.syncNow({});
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      const sharedSuffix = out.sharedPulledCount ? ' (' + out.sharedPulledCount + ' shared from web)' : '';
      const tplSuffix = out.pulledTemplateCount ? ', ' + out.pulledTemplateCount + ' form(s) updated' : '';
      const conflictSuffix = out.conflictCount ? ' · ' + out.conflictCount + ' conflict(s) flagged' : '';
      showNotice(
        $('syncBanner'),
        'Verified & synced with ' +
          out.syncEndpoint +
          ' — pushed ' +
          out.pushedCount +
          ', pulled ' +
          out.pulledDocumentCount +
          sharedSuffix +
          tplSuffix +
          conflictSuffix +
          '.',
        out.conflictCount ? 'warn' : 'ok',
      );
    } catch (err) {
      const msg = err && err.message ? err.message : 'Sync failed.';
      if (msg.toLowerCase().includes('sign in')) switchPanel('setup');
      showNotice($('syncBanner'), msg, 'warn');
    }
  });

  // Updates (GitHub Releases primary + signed catalog deltas)
  $('checkUpdatesBtn').addEventListener('click', async () => {
    const repoLabel =
      (bootState && bootState.updates && bootState.updates.githubRepo) || 'exerateanalytical/Opes-CDMS';
    $('updFeedback').textContent = 'Checking GitHub Releases (' + repoLabel + ') for updates…';
    try {
      const res = await window.opesDesktop.checkForUpdates({});
      if (res.state) renderUpdateState(res.state);
      if (res.updateAvailable) {
        $('updFeedback').textContent =
          'Update v' + res.latestVersion + ' available on GitHub Releases (' + (res.githubRepo || repoLabel) + ').';
        showNotice($('syncBanner'), 'Update v' + res.latestVersion + ' is available from GitHub Releases. Open Sync & License to install.', 'ok');
      } else if (res.catalogUpdateRecommended) {
        $('updFeedback').textContent =
          'App is up to date (v' +
          res.currentVersion +
          '). Newer clinical forms are available (' +
          res.serverTemplateCount +
          ' vs ' +
          res.localTemplateCount +
          ' local).';
      } else {
        $('updFeedback').textContent =
          'Up to date (v' + res.currentVersion + ') · Checked GitHub Releases (' + (res.githubRepo || repoLabel) + ').';
      }
    } catch (err) {
      $('updFeedback').textContent = err.message || 'Unable to reach GitHub Releases right now.';
    }
  });

  $('updateCatalogBtn').addEventListener('click', async () => {
    $('updFeedback').textContent = 'Downloading & verifying form catalog update…';
    try {
      const res = await window.opesDesktop.applyCatalogUpdate({});
      if (res.state) renderUpdateState(res.state);
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      await loadDepartments();
      await loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value);
      $('updFeedback').textContent =
        'SHA-256 verified · updated ' + res.templatesUpdated + ' template(s) across ' + res.departmentsUpdated + ' department(s).';
      showNotice($('syncBanner'), 'Clinical form catalog updated (' + res.templatesUpdated + ' forms verified).', 'ok');
    } catch (err) {
      $('updFeedback').textContent = err.message || 'Catalog update failed.';
    }
  });

  $('installUpdateBtn').addEventListener('click', async () => {
    try {
      await window.opesDesktop.installUpdate();
    } catch (err) {
      $('updFeedback').textContent = err.message || 'Unable to install update automatically.';
    }
  });

  $('updateBannerActionBtn').addEventListener('click', async () => {
    if (bootState && bootState.updates && bootState.updates.packagedBinaryUpdater) {
      try {
        await window.opesDesktop.installUpdate();
      } catch (err) {
        switchPanel('sync');
        $('updFeedback').textContent = (err && err.message) || 'Open Sync & License to update.';
      }
    } else {
      switchPanel('sync');
    }
  });

  $('updateBannerDismissBtn').addEventListener('click', () => {
    updateBannerDismissed = true;
    $('updateNoticeBar').classList.add('hidden');
  });

  $('autoUpdateToggle').addEventListener('change', async (e) => {
    const next = await window.opesDesktop.setAutoUpdate(e.target.checked);
    renderUpdateState(next);
  });

  // Compact responsive sidebar toggle
  $('sidebarToggleBtn').addEventListener('click', () => {
    const ws = $('workspaceView');
    const collapsed = ws.classList.toggle('sidebar-collapsed');
    $('sidebarToggleBtn').textContent = collapsed ? '›' : '‹';
    try {
      localStorage.setItem('opes_sidebar_collapsed', collapsed ? '1' : '0');
    } catch {
      // ignore
    }
  });

  // Delegated debounced autosave inside the clinical form editor + recovery actions
  $('editorEditPane').addEventListener('input', scheduleDraftAutosave);
  $('editorEditPane').addEventListener('change', scheduleDraftAutosave);

  $('editorRestoreDraftBtn').addEventListener('click', () => {
    if (!activeEditor || !activeEditor.pendingRecoveredDraft) return;
    const d = activeEditor.pendingRecoveredDraft;
    activeEditor.pendingRecoveredDraft = null;
    $('editorDraftRecoveryBar').classList.add('hidden');
    openFormEditor(
      activeEditor.template.code,
      {
        uid: activeEditor.uid,
        template_code: activeEditor.template.code,
        patient_name: d.patientName || '',
        patient_mrn: d.patientMrn || '',
        patient_dob: d.patientDob || '',
        encounter_number: d.encounterNumber || '',
        status: d.status || 'DRAFT',
        formData: d.formData || {},
      },
      'edit',
    ).then(() => {
      $('editorDraftRecoveryBar').classList.add('hidden');
      showNotice($('editorAiBanner'), 'Restored your unsaved offline draft. Click Save & Sign to seal it.', 'ok');
    });
  });

  $('editorDiscardDraftBtn').addEventListener('click', () => {
    if (activeEditor) {
      clearDraftAutosave(activeEditor.template.code, activeEditor.uid);
      activeEditor.pendingRecoveredDraft = null;
    }
    $('editorDraftRecoveryBar').classList.add('hidden');
  });

  // Ctrl+K Quick Search Palette (Panels, Bundled Forms & Saved Documents)
  let paletteCategory = 'ALL';
  let paletteIndex = 0;
  let paletteCurrentItems = [];
  let paletteAllCache = [];
  let paletteSearchTimer;


  for (const mId of ['mobileQrModal', 'sendSharedModal', 'studioPreviewModal', 'directorSignModal']) {
    const mEl = $(mId);
    if (mEl) {
      mEl.addEventListener('click', (e) => {
        if (e.target === mEl) closeModalElement(mEl);
      });
    }
  }

  function closeQuickPalette() {
    closeModalElement($('quickPaletteModal'));
  }

  function buildStaticPalettePanels() {
    return [
      {kind: 'PANEL', panel: 'dashboard', title: t('dashboard'), sub: 'KPIs, quick launch & recent documents', code: 'PANEL'},
      {kind: 'PANEL', panel: 'forms', title: t('offlineFormLibrary'), sub: '1,560+ clinical forms & reports', code: 'PANEL'},
      {kind: 'PANEL', panel: 'receipts', title: t('receiptsHeading'), sub: 'Thermal 80mm / 58mm, A6 & A4 proforma', code: 'PANEL'},
      {kind: 'PANEL', panel: 'drafts', title: t('savedOfflineDocs') || 'Saved Documents', sub: 'Local Ed25519-sealed records', code: 'PANEL'},
      {kind: 'PANEL', panel: 'studio', title: t('studioHeading'), sub: 'Build custom hospital forms', code: 'PANEL'},
      {kind: 'PANEL', panel: 'branding', title: t('brandingHeading'), sub: 'Logo, round seal & colors', code: 'PANEL'},
      {kind: 'PANEL', panel: 'shared', title: t('sharedFolder'), sub: 'Print house & director review queue', code: 'PANEL'},
      {kind: 'PANEL', panel: 'lan', title: 'LAN & Collaboration Hub', sub: 'Pair local hospital workstations', code: 'PANEL'},
      {kind: 'PANEL', panel: 'ai', title: t('aiAssistant'), sub: 'Offline rule checks & governance assist', code: 'PANEL'},
      {kind: 'PANEL', panel: 'reports', title: 'Reports & Analytics', sub: 'Catalog breakdown & CSV export', code: 'PANEL'},
      {kind: 'PANEL', panel: 'setup', title: t('hospitalSetupHeading'), sub: 'Facility profile & staff PIN accounts', code: 'PANEL'},
      {kind: 'PANEL', panel: 'sync', title: t('syncLicenseHeading'), sub: 'License status & diagnostics', code: 'PANEL'},
      {kind: 'PANEL', panel: 'audit', title: t('trustAuditHeading'), sub: 'SHA-256 chain & encrypted backups', code: 'PANEL'},
      {kind: 'PANEL', panel: 'about', title: t('aboutContact'), sub: 'Shortcuts cheat sheet & support', code: 'PANEL'},
    ];
  }

  async function activatePaletteItem(item) {
    if (!item) return;
    closeQuickPalette();
    if (item.kind === 'PANEL' && item.panel) {
      switchPanel(item.panel);
    } else if (item.kind === 'FORM' && item.code) {
      await openFormEditor(item.code, null, 'edit');
    } else if (item.kind === 'DOC' && item.uid) {
      const full = await window.opesDesktop.getLocalDocument(item.uid);
      if (full) await openFormEditor(full.template_code, full, 'edit');
    }
  }

  function renderQuickPaletteList() {
    const listEl = $('quickPaletteList');
    if (!listEl) return;
    listEl.textContent = '';
    const q = $('quickPaletteInput') ? $('quickPaletteInput').value : '';
    paletteCurrentItems = filterQuickPaletteItems(paletteAllCache, q, paletteCategory).slice(0, 24);
    if (paletteIndex >= paletteCurrentItems.length) paletteIndex = 0;
    if (!paletteCurrentItems.length) {
      const empty = document.createElement('div');
      empty.className = 'row-sub';
      empty.textContent = t('paletteEmpty');
      listEl.appendChild(empty);
      return;
    }
    paletteCurrentItems.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-item' + (idx === paletteIndex ? ' is-active' : '');
      btn.setAttribute('role', 'option');
      const main = document.createElement('div');
      main.className = 'palette-item-main';
      const title = document.createElement('span');
      title.className = 'palette-item-title';
      title.textContent = item.title;
      const sub = document.createElement('span');
      sub.className = 'palette-item-sub';
      sub.textContent = item.sub || '';
      main.appendChild(title);
      main.appendChild(sub);
      const tag = document.createElement('span');
      tag.className = 'palette-kind-tag';
      tag.textContent = item.kind;
      btn.appendChild(main);
      btn.appendChild(tag);
      btn.addEventListener('click', () => activatePaletteItem(item));
      listEl.appendChild(btn);
    });
  }

  async function refreshQuickPaletteData(query) {
    const q = String(query || '').trim();
    const basePanels = buildStaticPalettePanels();
    let formItems = [];
    let docItems = [];
    try {
      const tplRes = await window.opesDesktop.searchTemplates({query: q, departmentCode: '', documentType: '', limit: 15, offset: 0});
      const rows = Array.isArray(tplRes) ? tplRes : (tplRes && tplRes.items) || [];
      formItems = rows.map((f) => ({
        kind: 'FORM',
        code: f.code,
        title: f.title,
        sub: (f.code || '') + ' · ' + (f.department_code || '') + ' · ' + (f.document_type || 'FORM'),
      }));
    } catch {
      formItems = [];
    }
    try {
      const docs = await window.opesDesktop.listLocalDocuments();
      if (Array.isArray(docs)) {
        docItems = docs.slice(0, 30).map((d) => ({
          kind: 'DOC',
          uid: d.uid,
          code: d.template_code,
          title: d.title || d.uid,
          sub: (d.patient_name || '—') + ' · ' + (d.status || 'DRAFT') + ' · ' + d.uid,
        }));
      }
    } catch {
      docItems = [];
    }
    paletteAllCache = [...basePanels, ...formItems, ...docItems];
    renderQuickPaletteList();
  }

  async function openQuickPalette() {
    const modal = $('quickPaletteModal');
    if (!modal || $('workspaceView').classList.contains('hidden')) return;
    lastModalTriggerEl = document.activeElement || null;
    modal.classList.remove('hidden');
    paletteIndex = 0;
    const inp = $('quickPaletteInput');
    if (inp) {
      inp.value = '';
      inp.focus();
    }
    await refreshQuickPaletteData('');
  }

  if ($('dashQuickPaletteBtn')) $('dashQuickPaletteBtn').addEventListener('click', () => openQuickPalette());
  if ($('quickPaletteCloseBtn')) $('quickPaletteCloseBtn').addEventListener('click', () => closeQuickPalette());
  if ($('quickPaletteModal')) {
    $('quickPaletteModal').addEventListener('click', (e) => {
      if (e.target === $('quickPaletteModal')) closeQuickPalette();
    });
  }
  if ($('quickPaletteTabs')) {
    $('quickPaletteTabs').querySelectorAll('[data-palette-cat]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        paletteCategory = tabBtn.getAttribute('data-palette-cat') || 'ALL';
        paletteIndex = 0;
        $('quickPaletteTabs').querySelectorAll('[data-palette-cat]').forEach((b) => {
          b.classList.toggle('active', b === tabBtn);
        });
        renderQuickPaletteList();
      });
    });
  }
  if ($('quickPaletteInput')) {
    $('quickPaletteInput').addEventListener('input', () => {
      paletteIndex = 0;
      clearTimeout(paletteSearchTimer);
      paletteSearchTimer = setTimeout(() => {
        refreshQuickPaletteData($('quickPaletteInput').value);
      }, 120);
    });
    $('quickPaletteInput').addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (paletteCurrentItems.length) {
          paletteIndex = (paletteIndex + 1) % paletteCurrentItems.length;
          renderQuickPaletteList();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (paletteCurrentItems.length) {
          paletteIndex = (paletteIndex - 1 + paletteCurrentItems.length) % paletteCurrentItems.length;
          renderQuickPaletteList();
        }
      } else if (e.key === 'Enter' && paletteCurrentItems[paletteIndex]) {
        e.preventDefault();
        activatePaletteItem(paletteCurrentItems[paletteIndex]);
      }
    });
  }

  // Keyboard shortcuts: Ctrl/Cmd+K palette, Ctrl/Cmd+S save, Ctrl/Cmd+P print, Escape closes all overlays
  document.addEventListener('keydown', (e) => {
    const key = String(e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && key === 'k') {
      e.preventDefault();
      if ($('quickPaletteModal') && !$('quickPaletteModal').classList.contains('hidden')) {
        closeQuickPalette();
      } else {
        openQuickPalette();
      }
    } else if ((e.ctrlKey || e.metaKey) && key === 's') {
      if (activeEditor && !$('panelEditor').classList.contains('hidden')) {
        e.preventDefault();
        saveActiveDocument();
      }
    } else if ((e.ctrlKey || e.metaKey) && key === 'p') {
      if (activeEditor && !$('panelEditor').classList.contains('hidden')) {
        e.preventDefault();
        triggerPrintActiveView();
      }
    } else if (e.key === 'Tab') {
      const topModal = getTopOpenModal();
      if (topModal) {
        const focusables = getFocusableInModal(topModal);
        if (focusables.length) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && (document.activeElement === first || !topModal.contains(document.activeElement))) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && (document.activeElement === last || !topModal.contains(document.activeElement))) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    } else if (e.key === 'Escape') {
      const topModal = getTopOpenModal();
      if (topModal) {
        e.preventDefault();
        closeModalElement(topModal);
      } else {
        if ($('peerDrawerBackdrop')) $('peerDrawerBackdrop').classList.add('hidden');
        if ($('formsAjaxDropdown')) $('formsAjaxDropdown').classList.add('hidden');
        if ($('sharedClearConfirmBar')) $('sharedClearConfirmBar').classList.add('hidden');
        if ($('draftsDeleteConfirmBar')) $('draftsDeleteConfirmBar').classList.add('hidden');
        if (focusedDraftUid || document.querySelector('.doc-floating-actions')) {
          quickBarDismissedUid = focusedDraftUid || (selectedDraftUids.size === 1 ? Array.from(selectedDraftUids)[0] : null);
          focusedDraftUid = null;
          syncDraftCardQuickActions();
        }
      }
    } else if ((e.ctrlKey || e.metaKey) && key === 'z' && !e.shiftKey) {
      const tag = String((e.target && e.target.tagName) || '').toUpperCase();
      if ($('panelStudio') && !$('panelStudio').classList.contains('hidden') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
        e.preventDefault();
        undoStudioChange();
      }
    } else if ((e.ctrlKey || e.metaKey) && (key === 'y' || (key === 'z' && e.shiftKey))) {
      const tag = String((e.target && e.target.tagName) || '').toUpperCase();
      if ($('panelStudio') && !$('panelStudio').classList.contains('hidden') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
        e.preventDefault();
        redoStudioChange();
      }
    } else if (e.altKey && key === 'd' && !e.ctrlKey && !e.metaKey) {
      if (activeEditor && $('panelEditor') && !$('panelEditor').classList.contains('hidden')) {
        e.preventDefault();
        quickStampActiveForm();
      }
    } else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tag = String((e.target && e.target.tagName) || '').toUpperCase();
      if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) && !(e.target && e.target.isContentEditable)) {
        const activeSearch =
          ($('panelForms') && !$('panelForms').classList.contains('hidden') && $('searchInput')) ||
          ($('panelDashboard') && !$('panelDashboard').classList.contains('hidden') && $('dashSearchInput')) ||
          ($('panelDrafts') && !$('panelDrafts').classList.contains('hidden') && $('draftsSearchInput')) ||
          ($('panelReceipts') && !$('panelReceipts').classList.contains('hidden') && $('receiptsSearchInput'));
        if (activeSearch) {
          e.preventDefault();
          activeSearch.focus();
          if (typeof activeSearch.select === 'function') activeSearch.select();
        }
      }
    } else if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tag = String((e.target && e.target.tagName) || '').toUpperCase();
      if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) && !(e.target && e.target.isContentEditable)) {
        const scModal = $('shortcutsModal');
        if (scModal) {
          e.preventDefault();
          if (scModal.classList.contains('hidden')) {
            scModal.classList.remove('hidden');
            focusModalElement(scModal, $('aboutShortcutsBtn'));
          } else {
            closeModalElement(scModal);
          }
        }
      }
    } else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tag = String((e.target && e.target.tagName) || '').toUpperCase();
      if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) && !(e.target && e.target.isContentEditable)) {
        const searchMap = [
          ['panelForms', 'searchInput'],
          ['panelDrafts', 'draftsSearchInput'],
          ['panelReceipts', 'receiptsSearchInput'],
          ['panelShared', 'sharedSearchInput'],
          ['panelSetup', 'staffSearchInput'],
          ['panelLan', 'lanPeerFilterInput'],
          ['panelAudit', 'auditSearchInput'],
          ['panelDashboard', 'dashSearchInput'],
        ];
        for (const [panelId, inputId] of searchMap) {
          const panelEl = $(panelId);
          const inputEl = $(inputId);
          if (panelEl && !panelEl.classList.contains('hidden') && inputEl) {
            e.preventDefault();
            inputEl.focus();
            if (typeof inputEl.select === 'function') inputEl.select();
            break;
          }
        }
      }
    }
  });

  if ($('compactModeToggleBtn')) {
    $('compactModeToggleBtn').addEventListener('click', () => {
      applyCompactMode(!document.body.classList.contains('compact-ui'));
    });
  }
  if ($('editorPrintDensitySelect')) {
    $('editorPrintDensitySelect').addEventListener('change', () => savePrintPrefs({density: $('editorPrintDensitySelect').value}));
  }
  if ($('editorPrintMarginsSelect')) {
    $('editorPrintMarginsSelect').addEventListener('change', () => savePrintPrefs({margins: $('editorPrintMarginsSelect').value}));
  }
  if ($('editorShowHeaderCb')) {
    $('editorShowHeaderCb').addEventListener('change', () => savePrintPrefs({showHeader: Boolean($('editorShowHeaderCb').checked)}));
  }
  if ($('editorShowWatermarkCb')) {
    $('editorShowWatermarkCb').addEventListener('change', () => savePrintPrefs({showWatermark: Boolean($('editorShowWatermarkCb').checked)}));
  }
  if ($('editorShowFooterCb')) {
    $('editorShowFooterCb').addEventListener('change', () => savePrintPrefs({showFooter: Boolean($('editorShowFooterCb').checked)}));
  }
  window.addEventListener('opes-print-prefs-changed', (ev) => {
    syncPrintPrefsUiAndSheets(ev && ev.detail);
  });

  if ($('editorSavePresetBtn')) {
    $('editorSavePresetBtn').addEventListener('click', () => {
      if (!activeEditor) return;
      const nameIn = $('editorPresetNameInput');
      const preset = buildFormFillPreset(nameIn && nameIn.value, activeEditor.formData);
      if (!preset) return;
      const list = getFormFillPresets();
      list.unshift(preset);
      saveFormFillPresets(list);
      if (nameIn) nameIn.value = '';
      refreshEditorPresetSelect(preset.id);
      showToast(t('toastPresetSaved'), preset.name, 'ok');
    });
  }
  if ($('editorApplyPresetBtn')) {
    $('editorApplyPresetBtn').addEventListener('click', () => {
      if (!activeEditor) return;
      const selId = $('editorPresetSelect') && $('editorPresetSelect').value;
      const preset = getFormFillPresets().find((p) => p.id === selId);
      if (!preset) return;
      const tplKeys = new Set();
      for (const sec of getFormSections(activeEditor.template)) {
        for (const f of (sec && sec.fields) || []) {
          if (f && f.key) tplKeys.add(f.key);
        }
      }
      let applied = 0;
      for (const [k, v] of Object.entries(preset.fields || {})) {
        if (!tplKeys.has(k)) continue;
        activeEditor.formData[k] = JSON.parse(JSON.stringify(v));
        const inputEl = document.querySelector('#editorFieldsRoot [data-field-key="' + k + '"]');
        if (inputEl && 'value' in inputEl) {
          inputEl.value = typeof v === 'string' ? v : String(v);
        }
        applied += 1;
      }
      setEditorAutosaveState('dirty');
      refreshEditorValidationBadge();
      showToast(t('toastPresetApplied'), preset.name + ' (' + applied + ')', 'ok');
    });
  }
  if ($('editorDeletePresetBtn')) {
    $('editorDeletePresetBtn').addEventListener('click', () => {
      const selId = $('editorPresetSelect') && $('editorPresetSelect').value;
      if (!selId) return;
      const next = getFormFillPresets().filter((p) => p.id !== selId);
      saveFormFillPresets(next);
      refreshEditorPresetSelect('');
      showToast(t('toastPresetDeleted'), '', 'ok');
    });
  }

  // Search, Department & Document Type filters
  let searchTimer;
  $('searchInput').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value).catch(() => {});
    }, 140);
  });
  $('deptFilter').addEventListener('change', () => {
    updateDepartmentCountBadges();
    loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value).catch(() => {});
  });
  if ($('studioDept')) {
    $('studioDept').addEventListener('change', () => updateDepartmentCountBadges());
  }
  $('docTypeFilter').addEventListener('change', () => {
    loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value).catch(() => {});
  });
  if ($('formsSortSelect')) {
    $('formsSortSelect').addEventListener('change', () => {
      if ($('sideCatSortSelect')) {
        const val = $('formsSortSelect').value || 'DEFAULT';
        const allowed = ['DEFAULT', 'TITLE_ASC', 'TITLE_DESC', 'CREATED_DESC', 'CREATED_ASC', 'DEPT_ASC'];
        $('sideCatSortSelect').value = allowed.includes(val) ? val : 'DEFAULT';
      }
      loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value).catch(() => {});
      renderSideCatalogDropdown();
    });
  }

  // Form Library quick chips, Clear Filters & Draft Recovery banner
  if ($('formsClearFiltersBtn')) {
    $('formsClearFiltersBtn').addEventListener('click', () => {
      $('searchInput').value = '';
      $('deptFilter').value = '';
      $('docTypeFilter').value = '';
      formsPinnedOnly = false;
      if ($('formsPinnedOnlyBtn')) {
        $('formsPinnedOnlyBtn').classList.remove('active');
        $('formsPinnedOnlyBtn').setAttribute('aria-pressed', 'false');
      }
      loadTemplates('', '', false, '').catch(() => {});
    });
  }
  if ($('formsExportCsvBtn')) {
    $('formsExportCsvBtn').addEventListener('click', () => {
      if (!lastRenderedTemplates.length) {
        showNotice($('syncBanner'), t('toastFormsCsvEmpty'), 'warn');
        return;
      }
      const rows = buildFormsCatalogCsvRows(lastRenderedTemplates);
      downloadCsvFile('opes-cdms-forms-catalog-' + new Date().toISOString().slice(0, 10) + '.csv', ['Code', 'Title', 'Department', 'Type', 'Category', 'Version'], rows);
      showToast(t('toastFormsCsvExported').replace('{count}', String(rows.length)), 'CSV', 'ok');
    });
  }
  if ($('formsRecentClearBtn')) {
    $('formsRecentClearBtn').addEventListener('click', () => {
      try {
        localStorage.removeItem('opes_recent_forms_v1');
      } catch {
        // ignore storage errors
      }
      renderFormsPinAndRecentStrips();
      showToast(t('toastRecentCleared'), '', 'ok');
    });
  }
  if ($('formsPinnedOnlyBtn')) {
    $('formsPinnedOnlyBtn').addEventListener('click', () => {
      formsPinnedOnly = !formsPinnedOnly;
      $('formsPinnedOnlyBtn').classList.toggle('active', formsPinnedOnly);
      $('formsPinnedOnlyBtn').setAttribute('aria-pressed', formsPinnedOnly ? 'true' : 'false');
      loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value).catch(() => {});
    });
  }
  if ($('formsQuickChips')) {
    $('formsQuickChips').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-quick-type]');
      if (!chip) return;
      formsPinnedOnly = false;
      if ($('formsPinnedOnlyBtn')) {
        $('formsPinnedOnlyBtn').classList.remove('active');
        $('formsPinnedOnlyBtn').setAttribute('aria-pressed', 'false');
      }
      const qd = chip.getAttribute('data-quick-dept') || '';
      const qt = chip.getAttribute('data-quick-type') || '';
      $('deptFilter').value = qd;
      $('docTypeFilter').value = qt;
      loadTemplates($('searchInput').value, qd, false, qt).catch(() => {});
    });
  }
  if ($('formsResumeDraftBtn')) {
    $('formsResumeDraftBtn').addEventListener('click', async () => {
      const entries = listLocalDraftEntries();
      if (!entries.length) return;
      const latest = entries[0];
      let existing = null;
      if (latest.uid) {
        try {
          existing = await window.opesDesktop.getLocalDocument(latest.uid);
        } catch {
          existing = null;
        }
      }
      await openFormEditor(latest.templateCode, existing, 'edit');
    });
  }
  if ($('formsDiscardAllDraftsBtn')) {
    $('formsDiscardAllDraftsBtn').addEventListener('click', () => {
      for (const entry of listLocalDraftEntries()) {
        try {
          localStorage.removeItem(entry.key);
        } catch {
          // ignore
        }
      }
      refreshFormsDraftBanner();
      loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value).catch(() => {});
      showNotice($('syncBanner'), 'Cleared all unsaved offline recovery drafts.', 'ok');
    });
  }

  // Print Preview A4 Toolbar (Zoom classes, Page Guides, Blank Form toggle, Quick Print)
  const PREVIEW_ZOOMS = [75, 85, 100, 115];
  let previewZoomIdx = 2;
  function applyPreviewZoom() {
    const frame = $('previewZoomFrame');
    const valEl = $('previewZoomValue');
    if (!frame) return;
    frame.classList.remove('zoom-75', 'zoom-85', 'zoom-100', 'zoom-115');
    const z = PREVIEW_ZOOMS[previewZoomIdx] || 100;
    frame.classList.add('zoom-' + z);
    if (valEl) valEl.textContent = z + '%';
  }
  if ($('previewZoomOutBtn')) {
    $('previewZoomOutBtn').addEventListener('click', () => {
      if (previewZoomIdx > 0) previewZoomIdx -= 1;
      applyPreviewZoom();
    });
  }
  if ($('previewZoomInBtn')) {
    $('previewZoomInBtn').addEventListener('click', () => {
      if (previewZoomIdx < PREVIEW_ZOOMS.length - 1) previewZoomIdx += 1;
      applyPreviewZoom();
    });
  }
  if ($('previewZoomFitBtn')) {
    $('previewZoomFitBtn').addEventListener('click', () => {
      previewZoomIdx = 1;
      applyPreviewZoom();
    });
  }
  if ($('previewGuidesToggleBtn')) {
    $('previewGuidesToggleBtn').addEventListener('click', () => {
      const frame = $('previewZoomFrame');
      if (!frame) return;
      const on = frame.classList.toggle('show-page-guides');
      $('previewGuidesToggleBtn').classList.toggle('active', on);
    });
  }
  if ($('previewBlankToggleBtn')) {
    $('previewBlankToggleBtn').addEventListener('click', () => {
      const sheet = $('a4PreviewSheet');
      if (!sheet) return;
      const blank = sheet.classList.toggle('is-blank-preview');
      $('previewBlankToggleBtn').classList.toggle('active', blank);
    });
  }
  if ($('previewQuickPrintBtn')) {
    $('previewQuickPrintBtn').addEventListener('click', () => {
      triggerPrintActiveView();
    });
  }

  // LAN & Collaboration Hub quick actions
  if ($('copyLanIpBtn')) {
    $('copyLanIpBtn').addEventListener('click', async () => {
      try {
        const lan = await window.opesDesktop.getLanStatus();
        const text = lan && lan.localIp ? lan.localIp + ':' + lan.syncPort : '';
        if (!text) return;
        await navigator.clipboard.writeText(text);
        showToast(t('toastCopied'), text, 'ok');
      } catch {
        showNotice($('syncBanner'), 'Unable to copy LAN IP address.', 'warn');
      }
    });
  }
  if ($('editorCopyUidBtn')) {
    $('editorCopyUidBtn').addEventListener('click', async () => {
      const uid = activeEditor && activeEditor.uid;
      if (!uid) {
        showNotice($('syncBanner'), 'Save this document first to generate a permanent UID.', 'warn');
        return;
      }
      try {
        await navigator.clipboard.writeText(uid);
        showToast(t('toastCopied'), uid, 'ok');
      } catch {
        showNotice($('syncBanner'), 'Unable to copy document UID.', 'warn');
      }
    });
  }
  if ($('mobileQrCopyUrlBtn')) {
    $('mobileQrCopyUrlBtn').addEventListener('click', async () => {
      const urlText = ($('mobileQrUrl') && $('mobileQrUrl').textContent.trim()) || '';
      if (!urlText || urlText === '—') return;
      try {
        await navigator.clipboard.writeText(urlText);
        showToast(t('toastCopied'), urlText, 'ok');
      } catch {
        showNotice($('syncBanner'), 'Unable to copy Mobile QR link.', 'warn');
      }
    });
  }
  if ($('lanPeerFilterInput')) {
    $('lanPeerFilterInput').addEventListener('input', () => {
      const list = $('peerList');
      if (!list) return;
      const visible = filterLanPeers(lastLanPeers, $('lanPeerFilterInput').value);
      list.textContent = '';
      if (!visible.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-box';
        const strong = document.createElement('strong');
        strong.textContent = 'No workstations match your filter';
        empty.appendChild(strong);
        list.appendChild(empty);
        return;
      }
      for (const peer of visible) {
        const row = document.createElement('div');
        row.className = 'row';
        const left = document.createElement('div');
        left.className = 'row-main';
        const title = document.createElement('div');
        title.className = 'row-title';
        title.textContent = peer.deviceName + ' · ' + peer.hospitalName;
        const sub = document.createElement('div');
        sub.className = 'row-sub';
        sub.textContent =
          peer.address + ':' + peer.syncPort + (peer.sameHospitalHint ? ' · Same hospital' : ' · Pairing required');
        left.appendChild(title);
        left.appendChild(sub);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-sm btn-sm-primary';
        btn.textContent = 'Sync Docs & Shared Folder';
        btn.addEventListener('click', async () => {
          try {
            const out = await window.opesDesktop.syncWithLanPeer({
              address: peer.address,
              syncPort: peer.syncPort,
            });
            const refreshed = await window.opesDesktop.getBootstrap();
            renderStatus(refreshed);
            showNotice($('syncBanner'), 'Synced ' + ((out && out.syncedDocs) || 0) + ' document(s) with ' + peer.deviceName + '.', 'ok');
          } catch (err) {
            showNotice($('syncBanner'), (err && err.message) || 'LAN sync failed.', 'warn');
          }
        });
        row.appendChild(left);
        row.appendChild(btn);
        list.appendChild(row);
      }
    });
  }
  if ($('copyLanCodeBtn')) {
    $('copyLanCodeBtn').addEventListener('click', async () => {
      try {
        const lan = await window.opesDesktop.getLanStatus();
        const code = (lan && lan.pairingCode) || '';
        const text = code ? lan.localIp + ':' + lan.syncPort + ' · Code: ' + code : '';
        if (!text) return;
        await navigator.clipboard.writeText(text);
        showNotice($('syncBanner'), 'Copied LAN pairing info: ' + text, 'ok');
      } catch {
        showNotice($('syncBanner'), 'Unable to copy LAN pairing code.', 'warn');
      }
    });
  }
  if ($('lanQuickQrBtn')) {
    $('lanQuickQrBtn').addEventListener('click', () => {
      switchPanel('forms');
      showNotice($('syncBanner'), 'Open any clinical form and click "Continue on Mobile (QR)" to hand it off over Wi-Fi.', 'info');
    });
  }

  if ($('staffPrintRosterBtn')) {
    $('staffPrintRosterBtn').addEventListener('click', () => {
      printStaffDirectoryRoster().catch(() => {});
    });
  }
  if ($('exportStaffCsvBtn')) {
    $('exportStaffCsvBtn').addEventListener('click', () => {
      const headers = ['Username', 'Full Name', 'Role', 'Department', 'Last Offline Login'];
      const rows = buildSafeStaffCsvRows(lastStaffRows);
      downloadCsvFile('opes-cdms-staff-directory-' + new Date().toISOString().slice(0, 10) + '.csv', headers, rows);
      showToast(t('toastStaffExported'), rows.length + ' accounts', 'ok');
    });
  }
  if ($('aboutShortcutsBtn')) {
    $('aboutShortcutsBtn').addEventListener('click', () => {
      const scModal = $('shortcutsModal');
      if (scModal) {
        scModal.classList.remove('hidden');
        focusModalElement(scModal, $('aboutShortcutsBtn'));
      }
    });
  }
  if ($('shortcutsModalCloseBtn')) {
    $('shortcutsModalCloseBtn').addEventListener('click', () => {
      closeModalElement($('shortcutsModal'));
    });
  }
  if ($('aboutPrintDeskCardBtn')) {
    $('aboutPrintDeskCardBtn').addEventListener('click', () => printAboutDeskCard());
  }
  if ($('aboutCopyDiagBtn')) {
    $('aboutCopyDiagBtn').addEventListener('click', async () => {
      try {
        const state = bootState || (await window.opesDesktop.getBootstrap());
        const text = JSON.stringify(buildDiagnosticsSnapshot(state), null, 2);
        await navigator.clipboard.writeText(text);
        showToast(t('toastCopied'), 'Support diagnostics JSON', 'ok');
      } catch {
        showNotice($('syncBanner'), 'Unable to copy support diagnostics.', 'warn');
      }
    });
  }

  // About & Contact panel: open external links (Website, Email, WhatsApp) and one-click Copy
  $('panelAbout').addEventListener('click', async (e) => {
    const openBtn = e.target.closest('[data-open-url]');
    if (openBtn) {
      const targetUrl = openBtn.getAttribute('data-open-url');
      if (targetUrl && window.opesDesktop && typeof window.opesDesktop.openExternal === 'function') {
        try {
          const out = await window.opesDesktop.openExternal(targetUrl);
          if (out && out.ok === false) {
            showNotice($('syncBanner'), out.error || 'Unable to open external link.', 'warn');
          }
        } catch (err) {
          showNotice($('syncBanner'), err.message || 'Unable to open external link.', 'warn');
        }
      }
      return;
    }
    const copyBtn = e.target.closest('[data-copy-text]');
    if (copyBtn) {
      const text = copyBtn.getAttribute('data-copy-text') || '';
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        showNotice($('syncBanner'), 'Copied to clipboard: ' + text, 'ok');
      } catch {
        showNotice($('syncBanner'), 'Contact value: ' + text, 'ok');
      }
    }
  });
}

async function boot() {
  wireEventListeners();
  updateGateClock();
  setInterval(updateGateClock, 30_000);

  try {
    if (localStorage.getItem('opes_sidebar_collapsed') === '1') {
      $('workspaceView').classList.add('sidebar-collapsed');
      $('sidebarToggleBtn').textContent = '›';
    }
  } catch {
    // ignore
  }

  if (!window.opesDesktop || typeof window.opesDesktop.getBootstrap !== 'function') {
    showNotice(
      $('gateNotice'),
      'Desktop bridge failed to initialize (window.opesDesktop missing). Please reinstall OPES CDMS Desktop v1.1.0.',
      'warn',
    );
    return;
  }

  try {
    if (typeof window.opesDesktop.onUpdateStatus === 'function') {
      window.opesDesktop.onUpdateStatus((state) => renderUpdateState(state));
    }
    if (typeof window.opesDesktop.onTriggerPrint === 'function') {
      window.opesDesktop.onTriggerPrint(() => {
        triggerPrintActiveView();
      });
    }
    if (typeof window.opesDesktop.onTriggerSave === 'function') {
      window.opesDesktop.onTriggerSave(() => {
        if (activeEditor && !$('panelEditor').classList.contains('hidden')) {
          saveActiveDocument();
        }
      });
    }
    if (typeof window.opesDesktop.onMobileDocUpdated === 'function') {
      window.opesDesktop.onMobileDocUpdated(async (info) => {
        const refreshed = await window.opesDesktop.getBootstrap();
        renderStatus(refreshed);
        if (info && info.uid && activeEditor && activeEditor.uid === info.uid) {
          const updated = await window.opesDesktop.getLocalDocument(info.uid);
          if (updated) {
            await openFormEditor(updated.template_code, updated, activeEditor.mode);
          }
        }
        $('mobileQrModal').classList.add('hidden');
        showNotice(
          $('syncBanner'),
          'Updated from Mobile over hospital Wi-Fi: ' + ((info && info.uid) || 'document') + ' saved & Ed25519-sealed.',
          'ok',
        );
      });
    }
    if (typeof window.opesDesktop.onLanAutoSynced === 'function') {
      window.opesDesktop.onLanAutoSynced(async (info) => {
        const refreshed = await window.opesDesktop.getBootstrap();
        renderStatus(refreshed);
        if (!$('panelShared').classList.contains('hidden')) {
          loadSharedFolder().catch(() => {});
        }
        if (!$('panelDrafts').classList.contains('hidden')) {
          loadDrafts().catch(() => {});
        }
        const totalChanges =
          Number((info && info.pushed) || 0) +
          Number((info && info.pulled) || 0) +
          Number((info && info.sharedPushed) || 0) +
          Number((info && info.sharedPulled) || 0);
        if (totalChanges > 0) {
          showNotice(
            $('syncBanner'),
            'LAN auto-synced with ' +
              ((info && info.peer) || 'hospital peer') +
              ' (' +
              totalChanges +
              ' update(s) synced).',
            'ok',
          );
        }
        const newItems = Array.isArray(info && info.newSharedItems) ? info.newSharedItems : [];
        const myUser =
          bootState && bootState.activeStaff
            ? String(bootState.activeStaff.username || bootState.activeStaff.staffId || '').toLowerCase()
            : '';
        if (myUser && newItems.length > 0) {
          const mine = newItems.filter(
            (it) =>
              String(it.toUsername || '').toLowerCase() === myUser ||
              (['RETURNED', 'PRINTED_DELIVERED'].includes(it.status) &&
                String(it.returnToActor || '').toLowerCase() === myUser),
          );
          for (const it of mine.slice(0, 3)) {
            showToast(
              (I18N[currentLang] && I18N[currentLang].newTaskArrivedTitle) || 'New Assigned Task',
              it.filename + ' · ' + (INSTRUCTION_LABELS[it.instructionType] || it.instructionType) + (it.fromActor ? ' from @' + it.fromActor : ''),
              it.priority === 'STAT' || it.priority === 'URGENT' ? 'warn' : 'ok',
            );
          }
        }
      });
    }

    const state = await window.opesDesktop.getBootstrap();
    renderStatus(state);
    await loadDepartments();
    if (window.OpesV110) {
      window.OpesV110.init({
        t: (k) => t(k),
        downloadCsv: (filename, headers, rows) => downloadCsvFile(filename, headers, rows),
        focusModal: (el) => focusModalElement(el),
        getBootState: () => bootState,
        getActiveEditor: () => activeEditor,
        switchPanel: (name) => switchPanel(name),
        openEditor: (code, doc, mode) => openFormEditor(code, doc, mode),
        saveActiveDocument: () => saveActiveDocument(),
        reloadSharedFolder: () => loadSharedFolder().catch(() => {}),
        refreshSharedIfVisible: () => {
          if (!$('panelShared').classList.contains('hidden')) loadSharedFolder().catch(() => {});
        },
        refreshActivePaperCanvas: () => {
          refreshEditorPaperChrome();
          if (activeEditor && activeEditor.mode === 'preview') renderA4Preview().catch(() => {});
        },
        onBrandingApplied: (b) => {
          if (bootState) bootState.branding = b;
          if (window.OpesPaperEngine) window.OpesPaperEngine.applyBrandingTheme(document.documentElement, b);
          if (b && b.hospitalName && $('sideHospitalName')) $('sideHospitalName').textContent = b.hospitalName;
          refreshEditorPaperChrome();
          if (activeEditor && activeEditor.mode === 'preview') renderA4Preview().catch(() => {});
        },
        openLanAndSelectPeer: (peer) => {
          switchPanel('lan');
          if (peer && peer.address && $('lanManualIp')) $('lanManualIp').value = peer.address;
          if (peer && peer.syncPort && $('lanManualPort')) $('lanManualPort').value = String(peer.syncPort);
        },
        afterStaffAuth: async (msg) => {
          const refreshed = await window.opesDesktop.getBootstrap();
          renderStatus(refreshed);
          enterWorkspace('dashboard');
          if (msg) showNotice($('syncBanner'), msg, 'ok');
        },
        notify: (msg, kind) => showNotice($('syncBanner'), msg, kind || 'ok'),
        showPanelNotice: (elId, msg, kind) => showNotice($(elId), msg, kind || 'ok'),
        gateNotice: (msg, kind) => showNotice($('gateNotice'), msg, kind || 'warn'),
        toast: (title, body, kind) => showToast(title, body, kind || 'ok'),
      });
    }
    if (window.OpesV120) {
      window.OpesV120.init({
        getBootState: () => bootState,
        switchPanel: (name) => switchPanel(name),
        openEditor: (code, doc, mode) => openFormEditor(code, doc, mode),
        notify: (msg, kind) => showNotice($('syncBanner'), msg, kind || 'ok'),
        toast: (title, body, kind) => showToast(title, body, kind || 'ok'),
      });
    }
    showLoginGate();
  } catch (err) {
    showNotice($('gateNotice'), 'Startup notice: ' + (err && err.message ? err.message : String(err)), 'warn');
  }
}

function refreshEditorPaperChrome() {
  if (!activeEditor || !window.OpesPaperEngine) return;
  const sheet = $('editorPaperSheet');
  if (!sheet) return;
  const tpl = activeEditor.template || {};
  const branding = (bootState && bootState.branding) || {};
  const selectedSize = ($('editorPaperSizeSelect') && $('editorPaperSizeSelect').value) || 'A4';
  const copyStamp = ($('editorCopyStampSelect') && $('editorCopyStampSelect').value) || 'NONE';
  const isThermal = selectedSize === 'THERMAL_80' || selectedSize === 'THERMAL_58';
  const isCert = String(tpl.document_type || '').toUpperCase() === 'CERTIFICATE';

  sheet.classList.remove('size-a5', 'size-a6', 'size-letter', 'size-thermal-80', 'size-thermal-58', 'is-certificate');
  if (PAPER_SIZE_CLASS[selectedSize]) sheet.classList.add(PAPER_SIZE_CLASS[selectedSize]);
  if (isCert && !isThermal) sheet.classList.add('is-certificate');
  window.OpesPaperEngine.applyBrandingTheme(sheet, branding);

  const legend = $('editorColorLegend');
  if (legend) {
    legend.textContent = '';
    legend.appendChild(window.OpesPaperEngine.buildColorLegendBar());
  }

  const wmMount = $('editorWatermarkMount');
  if (wmMount) {
    wmMount.textContent = '';
    const wm = window.OpesPaperEngine.buildWatermarkElement(branding);
    if (wm) wmMount.appendChild(wm);
  }

  const lhMount = $('editorLiveLetterhead');
  if (lhMount) {
    lhMount.textContent = '';
    lhMount.appendChild(
      window.OpesPaperEngine.buildBrandedLetterhead(branding, {
        hospitalName: branding.hospitalName || (bootState && bootState.onboarding && bootState.onboarding.hospitalName) || 'OPES Medical Center',
        templateCode: tpl.code,
        version: tpl.current_version || 1,
        departmentCode: tpl.department_code || 'GEN',
        uid: activeEditor.uid || 'New Offline Draft',
        status: ($('edStatus') && $('edStatus').value) || 'DRAFT',
        paperSize: selectedSize,
        copyStamp,
      }),
    );
  }

  if ($('editorBannerTitle')) $('editorBannerTitle').textContent = tpl.title || 'Clinical Document';
  if ($('editorBannerCode')) {
    $('editorBannerCode').textContent = (tpl.code || '') + ' · ' + (tpl.document_type || 'FORM') + ' · ' + selectedSize.replace('_', ' ');
  }

  const dirMount = $('editorDirectorSignoffPreview');
  if (dirMount) {
    dirMount.textContent = '';
    const dirSign = activeEditor.formData && (activeEditor.formData.__directorSignoff || activeEditor.formData._directorSignoff);
    if (dirSign) {
      const blk = window.OpesPaperEngine.buildDirectorSignoffBlock(dirSign, branding);
      if (blk) dirMount.appendChild(blk);
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// Offline Document & Receipt Studio
// ═══════════════════════════════════════════════════════════════════════════
const STUDIO_FIELD_TYPES = [
  {v: 'text', l: 'Text Input'},
  {v: 'textarea', l: 'Long Text'},
  {v: 'number', l: 'Number / Amount'},
  {v: 'date', l: 'Date'},
  {v: 'time', l: 'Time'},
  {v: 'select', l: 'Dropdown'},
  {v: 'radio', l: 'Radio Choices'},
  {v: 'checkbox', l: 'Checkbox'},
  {v: 'items_table', l: 'Line-Items Table'},
  {v: 'lab_grid', l: 'Lab Grid Table'},
  {v: 'signature', l: 'Signature'},
];

function showToast(title, message, variant = 'ok') {
  const container = $('opesToastContainer');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'opes-toast' + (variant === 'warn' ? ' warn' : '');
  const st = document.createElement('strong');
  st.textContent = String(title || 'Notice');
  const sp = document.createElement('span');
  sp.textContent = String(message || '');
  el.appendChild(st);
  el.appendChild(sp);
  container.appendChild(el);
  setTimeout(() => {
    if (el.parentNode) el.parentNode.removeChild(el);
  }, 6500);
}

async function checkStudioOverwriteWarning() {
  const warnEl = $('studioOverwriteWarn');
  if (!warnEl) return;
  const code = $('studioCode').value.trim().toUpperCase();
  if (!code || code.length < 3 || typeof window.opesDesktop.checkTemplateBundled !== 'function') {
    warnEl.classList.add('hidden');
    return;
  }
  try {
    const res = await window.opesDesktop.checkTemplateBundled(code);
    if (res && res.bundled) {
      warnEl.textContent =
        (I18N[currentLang] && I18N[currentLang].bundledOverwriteWarning) ||
        'This code matches a bundled master template. Saving will override it (or click Clone Copy to use a new code).';
      warnEl.classList.remove('hidden');
    } else {
      warnEl.classList.add('hidden');
    }
  } catch {
    warnEl.classList.add('hidden');
  }
}

async function loadStudioCustomTemplates() {
  const wrap = $('studioCustomList');
  if (!wrap || typeof window.opesDesktop.listCustomTemplates !== 'function') return;
  wrap.textContent = '';
  try {
    const list = await window.opesDesktop.listCustomTemplates();
    if (!list || !list.length) return;
    const lbl = document.createElement('div');
    lbl.className = 'kv-label';
    lbl.textContent = (I18N[currentLang] && I18N[currentLang].customTemplatesHeading) || 'My Custom Studio Templates';
    wrap.appendChild(lbl);
    const grid = document.createElement('div');
    grid.className = 'studio-custom-grid';
    for (const tpl of list) {
      const chip = document.createElement('div');
      chip.className = 'studio-custom-chip';
      const meta = document.createElement('span');
      meta.textContent = tpl.code + ' · ' + tpl.title + ' (' + (tpl.page_size || 'A4') + ')';
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => {
        $('studioCloneCodeInput').value = tpl.code;
        loadTemplateIntoStudio(false);
      });
      chip.appendChild(meta);
      chip.appendChild(editBtn);
      grid.appendChild(chip);
    }
    wrap.appendChild(grid);
  } catch {
    // Ignore custom list read error
  }
}

function printAboutDeskCard() {
  const container = $('batchPrintContainer');
  if (!container) return;
  container.textContent = '';
  const branding = (bootState && bootState.branding) || {};
  const sheet = document.createElement('section');
  sheet.className = 'batch-print-sheet paper-sheet';
  if (window.OpesPaperEngine) {
    window.OpesPaperEngine.applyBrandingTheme(sheet, branding);
    const lh = window.OpesPaperEngine.buildBrandedLetterhead(branding, {
      templateCode: 'DESK-REF',
      version: '1.3.0',
      departmentCode: 'IT',
      uid: 'QUICK-CARD-V130',
      status: 'REFERENCE',
      copyStamp: 'DESK',
    });
    sheet.appendChild(lh);
  }
  const banner = document.createElement('div');
  banner.className = 'batch-doc-banner';
  const bTitle = document.createElement('span');
  bTitle.textContent = 'OPES CDMS Desktop — Desk Quick Reference Card';
  const bVer = document.createElement('span');
  bVer.textContent = 'v1.3.0 · Offline-First';
  banner.appendChild(bTitle);
  banner.appendChild(bVer);
  sheet.appendChild(banner);

  const meta = document.createElement('div');
  meta.className = 'dispatch-slip-meta';
  for (const txt of [
    'LAN Discovery: UDP 41234',
    'Encrypted LAN Sync: TCP 47821',
    'Support: www.opeshealthsystems.com',
    'WhatsApp: +237 670 416 238',
  ]) {
    const sp = document.createElement('span');
    sp.textContent = txt;
    meta.appendChild(sp);
  }
  sheet.appendChild(meta);

  const table = document.createElement('table');
  table.className = 'dispatch-slip-table';
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  for (const h of ['Shortcut', 'Action', 'Where It Works']) {
    const th = document.createElement('th');
    th.textContent = h;
    hr.appendChild(th);
  }
  thead.appendChild(hr);
  table.appendChild(thead);
  const tbody = document.createElement('tbody');
  const shortcuts = [
    ['Ctrl + K', 'Open Quick Search Palette', 'Any workspace panel'],
    ['/', 'Focus search input', 'Dashboard, Forms, Drafts, Receipts, Shared, Setup, LAN, Audit'],
    ['Ctrl + S', 'Save & Ed25519-seal active document', 'Clinical Document Editor'],
    ['Ctrl + P', 'Open print preview / print active view', 'Clinical Document Editor'],
    ['Ctrl + Z / Y', 'Undo / Redo layout changes', 'Document Studio'],
    ['Esc', 'Close active modal, drawer, or inline confirm bar', 'Anywhere'],
  ];
  for (const rowVals of shortcuts) {
    const tr = document.createElement('tr');
    for (const v of rowVals) {
      const td = document.createElement('td');
      td.textContent = v;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  sheet.appendChild(table);

  const tips = document.createElement('div');
  tips.className = 'dispatch-slip-meta';
  const t1 = document.createElement('span');
  t1.textContent = 'Daily Tip: Export an offline JSON backup weekly from Audit Chain & Offline Backup, and verify files read-only in Sync.';
  tips.appendChild(t1);
  sheet.appendChild(tips);

  container.appendChild(sheet);
  document.body.classList.add('is-batch-printing');
  const cleanup = () => {
    document.body.classList.remove('is-batch-printing');
    container.textContent = '';
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    try {
      window.print();
    } catch {
      cleanup();
    }
  }, 80);
}

const MODAL_IDS_STACK = ['quickPaletteModal', 'directorSignModal', 'studioPreviewModal', 'sendSharedModal', 'mobileQrModal'];
let lastModalTriggerEl = null;

function getFocusableInModal(modalEl) {
  if (!modalEl || typeof modalEl.querySelectorAll !== 'function') return [];
  return Array.from(
    modalEl.querySelectorAll('button:not(:disabled), [href], input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'),
  ).filter((el) => !el.classList.contains('hidden') && el.offsetParent !== null);
}

function focusModalElement(modalEl, triggerEl) {
  if (!modalEl) return;
  lastModalTriggerEl = triggerEl || document.activeElement || null;
  const focusables = getFocusableInModal(modalEl);
  if (focusables.length && typeof focusables[0].focus === 'function') {
    setTimeout(() => {
      try {
        focusables[0].focus();
      } catch {
        // ignore
      }
    }, 0);
  }
}

function closeModalElement(modalEl) {
  if (!modalEl || modalEl.classList.contains('hidden')) return;
  modalEl.classList.add('hidden');
  const prev = lastModalTriggerEl;
  lastModalTriggerEl = null;
  if (prev && prev.isConnected && typeof prev.focus === 'function') {
    try {
      prev.focus();
    } catch {
      // ignore
    }
  }
}

function getTopOpenModal() {
  for (const id of MODAL_IDS_STACK) {
    const el = $(id);
    if (el && !el.classList.contains('hidden')) return el;
  }
  return null;
}

function openStudioPreview() {
  if (!studioDraft) ensureStudioReady();
  const sheet = $('studioPreviewSheet');
  if (!sheet) return;
  sheet.textContent = '';
  const size = $('studioPageSize').value || 'A4';
  const isThermal = size === 'THERMAL_80' || size === 'THERMAL_58';
  const dept = String($('studioDept').value || 'GEN').toUpperCase();
  const isBilling = ['FIN', 'INV', 'FAC', 'ADMIN', 'HR'].includes(dept) || /receipt|quote|quotation|proforma|invoice|voucher/i.test($('studioTitle').value || '');
  sheet.className = 'a4-sheet' + (PAPER_SIZE_CLASS[size] ? ' ' + PAPER_SIZE_CLASS[size] : '');
  if (!isThermal && $('studioOrientation').value === 'LANDSCAPE') sheet.classList.add('landscape');

  const hospitalName = (bootState && bootState.onboarding && bootState.onboarding.hospitalName) || 'OPES CDMS Clinical Facility';
  const mast = document.createElement('div');
  mast.className = 'a4-masthead';
  const brand = document.createElement('div');
  brand.className = 'a4-brand';
  const logo = document.createElement('img');
  logo.src = '../assets/opes-seal.png';
  logo.alt = 'Facility seal';
  brand.appendChild(logo);
  const bText = document.createElement('div');
  const h = document.createElement('div');
  h.className = 'a4-hospital';
  h.textContent = hospitalName;
  const sub = document.createElement('div');
  sub.className = 'a4-campus';
  sub.textContent = $('studioBanner').value.trim() || $('studioTitle').value.trim() || 'Document Preview';
  bText.appendChild(h);
  bText.appendChild(sub);
  brand.appendChild(bText);

  const metaWrap = document.createElement('div');
  metaWrap.className = 'a4-meta-wrap';
  const meta = document.createElement('div');
  meta.className = 'a4-meta-right';
  meta.textContent = ($('studioCode').value.trim() || 'CUSTOM') + ' · ' + size;
  const qrBox = document.createElement('div');
  qrBox.className = 'a4-qr-box';
  qrBox.style.display = 'flex';
  qrBox.style.alignItems = 'center';
  qrBox.style.justifyContent = 'center';
  qrBox.style.fontSize = '9px';
  qrBox.textContent = 'QR SEAL';
  metaWrap.appendChild(meta);
  if (!isThermal) metaWrap.appendChild(qrBox);
  mast.appendChild(brand);
  mast.appendChild(metaWrap);
  sheet.appendChild(mast);

  const title = document.createElement('div');
  title.className = 'a4-doc-title';
  title.textContent = $('studioTitle').value.trim() || 'Untitled Template';
  sheet.appendChild(title);
  if ($('studioDesc').value.trim()) {
    const desc = document.createElement('div');
    desc.className = 'a4-doc-desc';
    desc.textContent = $('studioDesc').value.trim();
    sheet.appendChild(desc);
  }

  // Faithful header grid (adapts for non-patient/billing docs and thermal rolls)
  const pGrid = document.createElement('table');
  pGrid.className = 'a4-patient-grid' + (isThermal ? ' thermal-meta' : '');
  const labels = isBilling
    ? ['Client / Recipient', 'Ref / ID', 'Date', 'Order / Ref #']
    : ['Patient Name', 'MRN', 'Date of Birth', 'Encounter #'];
  if (isThermal) {
    for (const lbl of labels) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.textContent = lbl;
      const td = document.createElement('td');
      td.className = 'a4-blank';
      td.textContent = '—';
      tr.appendChild(th);
      tr.appendChild(td);
      pGrid.appendChild(tr);
    }
  } else {
    const addPair = (l1, l2) => {
      const tr = document.createElement('tr');
      for (const lbl of [l1, l2]) {
        const th = document.createElement('th');
        th.textContent = lbl;
        const td = document.createElement('td');
        td.className = 'a4-blank';
        td.textContent = '—';
        tr.appendChild(th);
        tr.appendChild(td);
      }
      pGrid.appendChild(tr);
    };
    addPair(labels[0], labels[1]);
    addPair(labels[2], labels[3]);
  }
  sheet.appendChild(pGrid);

  (studioDraft.sections || []).forEach((sec, sIdx) => {
    const secDiv = document.createElement('div');
    secDiv.className = 'a4-sec' + (sIdx > 0 && sec.pageBreakBefore ? ' print-page-break studio-a4-break' : '');
    const st = document.createElement('div');
    st.className = 'a4-sec-title';
    st.textContent = sec.title || 'Section';
    if (sIdx > 0 && sec.pageBreakBefore) {
      const pb = document.createElement('span');
      pb.className = 'studio-pagebreak-badge';
      pb.textContent = 'New Page';
      st.appendChild(pb);
    }
    secDiv.appendChild(st);

    const regularFields = (sec.fields || []).filter((f) => !isTableFieldType(f.type));
    const tableFields = (sec.fields || []).filter((f) => isTableFieldType(f.type));

    if (regularFields.length) {
      const kv = document.createElement('table');
      kv.className = 'a4-kv-table';
      for (const f of regularFields) {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.textContent = (f.label || f.key || 'Field') + (f.required ? ' *' : '');
        const td = document.createElement('td');
        td.className = 'a4-blank';
        td.textContent =
          f.type === 'signature'
            ? '________________________ (Signature / Stamp / Draw)'
            : f.placeholder || '[' + (f.type || 'text') + ']';
        tr.appendChild(th);
        tr.appendChild(td);
        kv.appendChild(tr);
      }
      secDiv.appendChild(kv);
    }

    for (const tf of tableFields) {
      const cols = Array.isArray(tf.tableHeaders) && tf.tableHeaders.length
        ? tf.tableHeaders
        : ['Item', 'Qty', 'Unit Price', 'Line Total'];
      const tbl = document.createElement('table');
      tbl.className = 'a4-kv-table mt-6';
      const hr = document.createElement('tr');
      for (const c of cols) {
        const th = document.createElement('th');
        th.textContent = c;
        hr.appendChild(th);
      }
      tbl.appendChild(hr);
      const sampleRow = document.createElement('tr');
      cols.forEach(() => {
        const td = document.createElement('td');
        td.className = 'a4-blank';
        td.textContent = '—';
        sampleRow.appendChild(td);
      });
      tbl.appendChild(sampleRow);
      if (cols.some((c) => /total|amount/i.test(String(c)))) {
        const sumRow = document.createElement('tr');
        const lblTd = document.createElement('th');
        lblTd.colSpan = Math.max(1, cols.length - 1);
        lblTd.textContent = t('subtotalLabel');
        const valTd = document.createElement('td');
        valTd.className = '';
        valTd.textContent = '0.00';
        sumRow.appendChild(lblTd);
        sumRow.appendChild(valTd);
        tbl.appendChild(sumRow);
      }
      secDiv.appendChild(tbl);
    }
    sheet.appendChild(secDiv);
  });

  const trust = document.createElement('div');
  trust.className = 'a4-trust-bar';
  trust.textContent = 'PREVIEW · Ed25519 Digital Seal & SHA-256 Audit applied on Save';
  sheet.appendChild(trust);

  if ($('studioFooter').value.trim()) {
    const foot = document.createElement('div');
    foot.className = 'a4-footer';
    foot.textContent = $('studioFooter').value.trim();
    sheet.appendChild(foot);
  }
  $('studioPreviewModal').classList.remove('hidden');
  focusModalElement($('studioPreviewModal'), $('studioPreviewBtn'));
}

function ensureStudioReady() {
  if (!studioDraft) {
    loadStudioPreset('A4');
  } else {
    renderStudioSections();
  }
  loadStudioCustomTemplates().catch(() => {});
  checkStudioOverwriteWarning().catch(() => {});
}

function loadStudioPreset(presetKey) {
  const rand = Math.floor(Math.random() * 900 + 100);
  const presets = {
    A4: {
      code: 'CUST-FORM-' + rand,
      title: 'Custom Clinical / Admin Form',
      departmentCode: 'GEN',
      documentType: 'FORM',
      category: 'Custom Studio',
      pageSize: 'A4',
      orientation: 'PORTRAIT',
      banner: 'Custom Hospital Form (A4)',
      footer: 'Official hospital record.',
      description: 'Created in OPES CDMS Desktop Document Studio.',
      sections: [
        {
          id: 'sec-1',
          title: 'Details & Notes',
          columns: 2,
          fields: [
            {key: 'subject', label: 'Subject / Reference', type: 'text', required: true, span: 2},
            {key: 'entry_date', label: 'Date', type: 'date', required: true, span: 1},
            {key: 'notes', label: 'Notes / Details', type: 'textarea', required: false, span: 2},
            {key: 'prepared_sig', label: 'Authorized Signature', type: 'signature', required: true, span: 2},
          ],
        },
      ],
    },
    THERMAL_80: {
      code: 'CUST-RCP80-' + rand,
      title: 'Custom Payment Receipt (80mm Thermal)',
      departmentCode: 'FIN',
      documentType: 'FORM',
      category: 'Receipts & Cash Desk',
      pageSize: 'THERMAL_80',
      orientation: 'PORTRAIT',
      banner: 'Cash Receipt · 80mm POS',
      footer: 'THANK YOU — RETAIN RECEIPT',
      description: 'Custom 80mm thermal roll payment receipt.',
      sections: [
        {
          id: 'sec-rcp80',
          title: 'Receipt Details',
          columns: 2,
          fields: [
            {key: 'receipt_no', label: 'Receipt #', type: 'text', required: true, span: 1},
            {key: 'receipt_date', label: 'Date', type: 'date', required: true, span: 1},
            {key: 'payer_name', label: 'Patient / Client', type: 'text', required: true, span: 2},
            {key: 'items', label: 'Items', type: 'items_table', tableHeaders: ['Code', 'Item / Service', 'Qty', 'Unit Price', 'Line Total'], span: 2},
            {key: 'total_paid', label: 'TOTAL PAID', type: 'number', required: true, span: 1},
            {key: 'payment_method', label: 'Paid Via', type: 'select', options: ['Cash', 'MTN MoMo', 'Orange Money', 'Card'], required: true, span: 1},
          ],
        },
      ],
    },
    THERMAL_58: {
      code: 'CUST-RCP58-' + rand,
      title: 'Custom Compact Receipt (58mm Thermal)',
      departmentCode: 'FIN',
      documentType: 'FORM',
      category: 'Receipts & Cash Desk',
      pageSize: 'THERMAL_58',
      orientation: 'PORTRAIT',
      banner: 'POS Receipt · 58mm',
      footer: 'THANK YOU',
      description: 'Custom 58mm compact thermal roll receipt.',
      sections: [
        {
          id: 'sec-rcp58',
          title: 'Ticket',
          columns: 1,
          fields: [
            {key: 'receipt_no', label: 'Rcpt #', type: 'text', required: true, span: 1},
            {key: 'payer_name', label: 'Payer', type: 'text', required: true, span: 1},
            {key: 'items', label: 'Items', type: 'items_table', tableHeaders: ['Code', 'Item / Service', 'Qty', 'Unit Price', 'Line Total'], span: 1},
            {key: 'total_paid', label: 'TOTAL', type: 'number', required: true, span: 1},
          ],
        },
      ],
    },
    A6: {
      code: 'CUST-RCP-A6-' + rand,
      title: 'Custom Cashier Voucher Slip (A6)',
      departmentCode: 'FIN',
      documentType: 'FORM',
      category: 'Receipts & Cash Desk',
      pageSize: 'A6',
      orientation: 'PORTRAIT',
      banner: 'Payment Slip (A6)',
      footer: 'Present slip at service counter.',
      description: 'Compact A6 payment voucher / slip.',
      sections: [
        {
          id: 'sec-a6',
          title: 'Slip Summary',
          columns: 2,
          fields: [
            {key: 'slip_no', label: 'Slip #', type: 'text', required: true, span: 1},
            {key: 'slip_date', label: 'Date', type: 'date', required: true, span: 1},
            {key: 'payer_name', label: 'Received From', type: 'text', required: true, span: 2},
            {key: 'service', label: 'Service Paid', type: 'textarea', required: true, span: 2},
            {key: 'amount_paid', label: 'Amount Paid', type: 'number', required: true, span: 1},
            {key: 'cashier_sig', label: 'Cashier Sign', type: 'signature', required: false, span: 2},
          ],
        },
      ],
    },
    QUOTE: {
      code: 'CUST-QUO-' + rand,
      title: 'Custom Quotation / Estimate (A4)',
      departmentCode: 'FIN',
      documentType: 'FORM',
      category: 'Quotations & Proformas',
      pageSize: 'A4',
      orientation: 'PORTRAIT',
      banner: 'Official Quotation / Estimate',
      footer: 'Estimate valid until expiry date listed above.',
      description: 'Custom itemized quotation / service estimate.',
      sections: [
        {
          id: 'sec-quo',
          title: 'Quotation & Line Items',
          columns: 2,
          fields: [
            {key: 'quote_no', label: 'Quotation #', type: 'text', required: true, span: 1},
            {key: 'valid_until', label: 'Valid Until', type: 'date', required: true, span: 1},
            {key: 'client_name', label: 'Client / Organization', type: 'text', required: true, span: 2},
            {key: 'line_items', label: 'Quoted Items', type: 'items_table', tableHeaders: ['Description', 'Qty', 'Unit Price', 'Line Total'], span: 2},
            {key: 'grand_total', label: 'Estimated Total', type: 'number', required: true, span: 1},
            {key: 'auth_sig', label: 'Authorized Signature', type: 'signature', required: true, span: 2},
          ],
        },
      ],
    },
    PROFORMA: {
      code: 'CUST-PRO-' + rand,
      title: 'Custom Proforma Invoice (A4)',
      departmentCode: 'FIN',
      documentType: 'FORM',
      category: 'Quotations & Proformas',
      pageSize: 'A4',
      orientation: 'PORTRAIT',
      banner: 'PROFORMA INVOICE',
      footer: 'Issued for pre-authorization and advance payment approval.',
      description: 'Custom proforma invoice for insurers, companies, or advance deposits.',
      sections: [
        {
          id: 'sec-pro',
          title: 'Proforma Invoice Details',
          columns: 2,
          fields: [
            {key: 'proforma_no', label: 'Proforma #', type: 'text', required: true, span: 1},
            {key: 'issue_date', label: 'Issue Date', type: 'date', required: true, span: 1},
            {key: 'bill_to', label: 'Bill To', type: 'text', required: true, span: 2},
            {key: 'line_items', label: 'Line Items', type: 'items_table', tableHeaders: ['Item / Service', 'Qty', 'Unit Price', 'Line Total'], span: 2},
            {key: 'grand_total', label: 'Proforma Total', type: 'number', required: true, span: 1},
            {key: 'bank_details', label: 'Payment / Bank / MoMo Details', type: 'textarea', span: 2},
            {key: 'finance_sig', label: 'Finance Officer Signature', type: 'signature', required: true, span: 2},
          ],
        },
      ],
    },
  };
  const p = presets[presetKey] || presets.A4;
  studioDraft = {sections: JSON.parse(JSON.stringify(p.sections)), isExisting: false};
  $('studioCode').value = p.code;
  $('studioTitle').value = p.title;
  if ($('studioDept') && [...$('studioDept').options].some((o) => o.value === p.departmentCode)) {
    $('studioDept').value = p.departmentCode;
  }
  $('studioDocType').value = p.documentType;
  $('studioPageSize').value = p.pageSize;
  $('studioOrientation').value = p.orientation;
  $('studioCategory').value = p.category;
  $('studioBanner').value = p.banner;
  $('studioFooter').value = p.footer;
  $('studioDesc').value = p.description;
  $('studioDeleteBtn').classList.add('hidden');
  hideNotice($('studioNotice'));
  resetStudioHistory();
  renderStudioSections();
}

async function loadTemplateIntoStudio(asClone) {
  const code = $('studioCloneCodeInput').value.trim().toUpperCase();
  if (!code) {
    showNotice($('studioNotice'), 'Enter a template code first (e.g. FIN-RCP-80MM-004).', 'warn');
    return;
  }
  try {
    const tpl = await window.opesDesktop.getTemplate(code);
    if (!tpl) {
      showNotice($('studioNotice'), 'Template "' + code + '" was not found in the local library.', 'warn');
      return;
    }
    const schema = (tpl.schemaJson && typeof tpl.schemaJson === 'object' ? tpl.schemaJson : {}) || {};
    const sections = Array.isArray(schema.sections) && schema.sections.length
      ? JSON.parse(JSON.stringify(schema.sections))
      : [{id: 'sec-1', title: 'Main Section', columns: 2, fields: []}];
    studioDraft = {sections, isExisting: !asClone};
    $('studioCode').value = asClone ? tpl.code + '-COPY' : tpl.code;
    $('studioTitle').value = asClone ? tpl.title + ' (Custom)' : tpl.title;
    if ($('studioDept') && [...$('studioDept').options].some((o) => o.value === tpl.department_code)) {
      $('studioDept').value = tpl.department_code;
    }
    $('studioDocType').value = tpl.document_type || 'FORM';
    const rawSize = String(tpl.page_size || 'A4').toUpperCase();
    $('studioPageSize').value = ['A4', 'A5', 'A6', 'LETTER', 'THERMAL_80', 'THERMAL_58'].includes(rawSize)
      ? rawSize
      : 'A4';
    $('studioOrientation').value = String(tpl.orientation || 'PORTRAIT').toUpperCase() === 'LANDSCAPE' ? 'LANDSCAPE' : 'PORTRAIT';
    $('studioCategory').value = tpl.category || 'Custom Studio';
    $('studioBanner').value = schema.hospitalBanner || tpl.title;
    $('studioFooter').value = schema.footerNote || '';
    $('studioDesc').value = tpl.description || '';
    $('studioDeleteBtn').classList.toggle('hidden', asClone);
    resetStudioHistory();
    renderStudioSections();
    showNotice($('studioNotice'), (asClone ? 'Cloned ' : 'Loaded ') + tpl.code + ' into Document Studio.', 'ok');
  } catch (err) {
    showNotice($('studioNotice'), err.message || 'Could not load template.', 'warn');
  }
}

function renderStudioSections() {
  const wrap = $('studioSectionsContainer');
  if (!wrap || !studioDraft) return;
  wrap.textContent = '';

  studioDraft.sections.forEach((sec, sIdx) => {
    const card = document.createElement('div');
    card.className = 'studio-section-card';

    const head = document.createElement('div');
    head.className = 'studio-section-head';
    const secTitleInput = document.createElement('input');
    secTitleInput.value = sec.title || '';
    secTitleInput.placeholder = 'Section Title';
    secTitleInput.addEventListener('input', () => {
      sec.title = secTitleInput.value;
    });
    const addFieldBtn = document.createElement('button');
    addFieldBtn.type = 'button';
    addFieldBtn.className = 'btn-sm btn-sm-teal';
    addFieldBtn.textContent = '+ Field';
    addFieldBtn.addEventListener('click', () => {
      if (!Array.isArray(sec.fields)) sec.fields = [];
      sec.fields.push({
        key: 'field_' + (sec.fields.length + 1) + '_' + Math.floor(Math.random() * 90 + 10),
        label: 'New Field',
        type: 'text',
        required: false,
        span: 1,
      });
      commitStudioHistory();
      renderStudioSections();
    });
    const secBadge = document.createElement('span');
    secBadge.className = 'studio-sec-badge';
    const fCount = Array.isArray(sec.fields) ? sec.fields.length : 0;
    secBadge.textContent = fCount + (fCount === 1 ? ' field' : ' fields');
    const orderWrap = document.createElement('span');
    orderWrap.className = 'studio-order-btns';
    const upSecBtn = document.createElement('button');
    upSecBtn.type = 'button';
    upSecBtn.className = 'btn-sm';
    upSecBtn.textContent = '↑';
    upSecBtn.title = 'Move section up';
    upSecBtn.disabled = sIdx === 0;
    upSecBtn.addEventListener('click', () => {
      const tmp = studioDraft.sections[sIdx - 1];
      studioDraft.sections[sIdx - 1] = studioDraft.sections[sIdx];
      studioDraft.sections[sIdx] = tmp;
      commitStudioHistory();
      renderStudioSections();
    });
    const dnSecBtn = document.createElement('button');
    dnSecBtn.type = 'button';
    dnSecBtn.className = 'btn-sm';
    dnSecBtn.textContent = '↓';
    dnSecBtn.title = 'Move section down';
    dnSecBtn.disabled = sIdx === studioDraft.sections.length - 1;
    dnSecBtn.addEventListener('click', () => {
      const tmp = studioDraft.sections[sIdx + 1];
      studioDraft.sections[sIdx + 1] = studioDraft.sections[sIdx];
      studioDraft.sections[sIdx] = tmp;
      commitStudioHistory();
      renderStudioSections();
    });
    orderWrap.appendChild(upSecBtn);
    orderWrap.appendChild(dnSecBtn);

    const pbLbl = document.createElement('label');
    pbLbl.className = 'studio-pagebreak-label';
    pbLbl.title = 'Start this section on a new A4 printed page';
    const pbCb = document.createElement('input');
    pbCb.type = 'checkbox';
    pbCb.checked = Boolean(sec.pageBreakBefore);
    pbCb.addEventListener('change', () => {
      sec.pageBreakBefore = pbCb.checked;
      commitStudioHistory();
    });
    pbLbl.appendChild(pbCb);
    pbLbl.appendChild(document.createTextNode('Page break'));

    const dupSecBtn = document.createElement('button');
    dupSecBtn.type = 'button';
    dupSecBtn.className = 'btn-sm';
    dupSecBtn.textContent = 'Duplicate';
    dupSecBtn.title = 'Duplicate section';
    dupSecBtn.addEventListener('click', () => {
      const clone = JSON.parse(JSON.stringify(sec));
      clone.id = 'sec-' + Date.now() + '-' + Math.floor(Math.random() * 90 + 10);
      clone.title = (clone.title || 'Section') + ' (Copy)';
      studioDraft.sections.splice(sIdx + 1, 0, clone);
      commitStudioHistory();
      renderStudioSections();
    });

    const delSecBtn = document.createElement('button');
    delSecBtn.type = 'button';
    delSecBtn.className = 'btn-sm btn-sm-danger';
    delSecBtn.textContent = 'Remove Section';
    delSecBtn.addEventListener('click', () => {
      studioDraft.sections.splice(sIdx, 1);
      commitStudioHistory();
      renderStudioSections();
    });
    head.appendChild(secTitleInput);
    head.appendChild(secBadge);
    head.appendChild(pbLbl);
    head.appendChild(orderWrap);
    head.appendChild(addFieldBtn);
    head.appendChild(dupSecBtn);
    head.appendChild(delSecBtn);
    card.appendChild(head);

    const fields = Array.isArray(sec.fields) ? sec.fields : [];
    fields.forEach((f, fIdx) => {
      const row = document.createElement('div');
      row.className = 'studio-field-row';
      row.draggable = true;
      row.addEventListener('dragstart', () => {
        draggedStudioField = {sIdx, fIdx};
        row.classList.add('is-dragging');
      });
      row.addEventListener('dragend', () => {
        draggedStudioField = null;
        row.classList.remove('is-dragging');
        card.querySelectorAll('.is-drag-over').forEach((n) => n.classList.remove('is-drag-over'));
      });
      row.addEventListener('dragover', (ev) => {
        if (!draggedStudioField || draggedStudioField.sIdx !== sIdx || draggedStudioField.fIdx === fIdx) return;
        ev.preventDefault();
        row.classList.add('is-drag-over');
      });
      row.addEventListener('dragleave', () => {
        row.classList.remove('is-drag-over');
      });
      row.addEventListener('drop', (ev) => {
        ev.preventDefault();
        row.classList.remove('is-drag-over');
        if (!draggedStudioField || draggedStudioField.sIdx !== sIdx || draggedStudioField.fIdx === fIdx) return;
        const moved = sec.fields.splice(draggedStudioField.fIdx, 1)[0];
        sec.fields.splice(fIdx, 0, moved);
        draggedStudioField = null;
        commitStudioHistory();
        renderStudioSections();
      });

      const handle = document.createElement('span');
      handle.className = 'studio-drag-handle';
      handle.title = 'Drag to reorder field';
      handle.textContent = '⋮⋮';
      row.appendChild(handle);

      const lblIn = document.createElement('input');
      lblIn.placeholder = 'Field Label';
      lblIn.value = f.label || '';
      lblIn.addEventListener('input', () => {
        f.label = lblIn.value;
      });

      const keyIn = document.createElement('input');
      keyIn.placeholder = 'field_key';
      keyIn.value = f.key || '';
      keyIn.addEventListener('input', () => {
        f.key = keyIn.value.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
      });

      const typeSel = document.createElement('select');
      for (const ft of STUDIO_FIELD_TYPES) {
        const opt = document.createElement('option');
        opt.value = ft.v;
        opt.textContent = ft.l;
        typeSel.appendChild(opt);
      }
      typeSel.value = f.type || 'text';
      typeSel.addEventListener('change', () => {
        f.type = typeSel.value;
        renderStudioSections();
      });

      const extraIn = document.createElement('input');
      if (f.type === 'select' || f.type === 'radio') {
        extraIn.placeholder = 'Options: A, B, C';
        extraIn.value = Array.isArray(f.options) ? f.options.join(', ') : '';
        extraIn.addEventListener('input', () => {
          f.options = extraIn.value.split(',').map((s) => s.trim()).filter(Boolean);
        });
      } else if (f.type === 'items_table' || f.type === 'lab_grid') {
        extraIn.placeholder = 'Columns: Item, Qty, Price';
        extraIn.value = Array.isArray(f.tableHeaders) ? f.tableHeaders.join(', ') : '';
        extraIn.addEventListener('input', () => {
          f.tableHeaders = extraIn.value.split(',').map((s) => s.trim()).filter(Boolean);
        });
      } else {
        extraIn.placeholder = 'Placeholder (optional)';
        extraIn.value = f.placeholder || '';
        extraIn.addEventListener('input', () => {
          f.placeholder = extraIn.value;
        });
      }

      const spanSel = document.createElement('select');
      for (const sp of [1, 2, 3, 4]) {
        const opt = document.createElement('option');
        opt.value = String(sp);
        opt.textContent = 'Span ' + sp;
        spanSel.appendChild(opt);
      }
      spanSel.value = String(f.span || 1);
      spanSel.addEventListener('change', () => {
        f.span = Number(spanSel.value) || 1;
      });

      const reqLbl = document.createElement('label');
      reqLbl.className = 'studio-req-label';
      const reqCb = document.createElement('input');
      reqCb.type = 'checkbox';
      reqCb.checked = Boolean(f.required);
      reqCb.addEventListener('change', () => {
        f.required = reqCb.checked;
      });
      reqLbl.appendChild(reqCb);
      reqLbl.appendChild(document.createTextNode('Req'));

      const fOrder = document.createElement('span');
      fOrder.className = 'studio-order-btns';
      const upF = document.createElement('button');
      upF.type = 'button';
      upF.className = 'btn-sm';
      upF.textContent = '↑';
      upF.title = 'Move field up';
      upF.disabled = fIdx === 0;
      upF.addEventListener('click', () => {
        const tmp = sec.fields[fIdx - 1];
        sec.fields[fIdx - 1] = sec.fields[fIdx];
        sec.fields[fIdx] = tmp;
        commitStudioHistory();
        renderStudioSections();
      });
      const dnF = document.createElement('button');
      dnF.type = 'button';
      dnF.className = 'btn-sm';
      dnF.textContent = '↓';
      dnF.title = 'Move field down';
      dnF.disabled = fIdx === fields.length - 1;
      dnF.addEventListener('click', () => {
        const tmp = sec.fields[fIdx + 1];
        sec.fields[fIdx + 1] = sec.fields[fIdx];
        sec.fields[fIdx] = tmp;
        commitStudioHistory();
        renderStudioSections();
      });
      fOrder.appendChild(upF);
      fOrder.appendChild(dnF);

      const dupF = document.createElement('button');
      dupF.type = 'button';
      dupF.className = 'btn-sm';
      dupF.textContent = '⧉';
      dupF.title = 'Duplicate field';
      dupF.addEventListener('click', () => {
        const cloneF = JSON.parse(JSON.stringify(f));
        cloneF.key = (cloneF.key || 'field') + '_copy';
        cloneF.label = (cloneF.label || 'Field') + ' (Copy)';
        sec.fields.splice(fIdx + 1, 0, cloneF);
        commitStudioHistory();
        renderStudioSections();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-sm btn-sm-danger';
      delBtn.textContent = '×';
      delBtn.title = 'Remove field';
      delBtn.addEventListener('click', () => {
        sec.fields.splice(fIdx, 1);
        commitStudioHistory();
        renderStudioSections();
      });

      row.appendChild(lblIn);
      row.appendChild(keyIn);
      row.appendChild(typeSel);
      row.appendChild(extraIn);
      row.appendChild(spanSel);
      row.appendChild(reqLbl);
      row.appendChild(fOrder);
      row.appendChild(dupF);
      row.appendChild(delBtn);
      card.appendChild(row);
    });

    wrap.appendChild(card);
  });
}

async function saveStudioTemplate(openAfter) {
  if (!studioDraft) ensureStudioReady();
  const code = $('studioCode').value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-');
  const title = $('studioTitle').value.trim();
  if (!code || code.length < 3 || !title) {
    showNotice($('studioNotice'), 'Template Code (3+ chars) and Title are required.', 'warn');
    return;
  }
  const payload = {
    code,
    title,
    departmentCode: $('studioDept').value || 'FIN',
    documentType: $('studioDocType').value || 'FORM',
    category: $('studioCategory').value.trim() || 'Custom Studio',
    pageSize: $('studioPageSize').value || 'A4',
    orientation: $('studioOrientation').value || 'PORTRAIT',
    description: $('studioDesc').value.trim(),
    currentVersion: '1.0',
    status: 'ACTIVE',
    schemaJson: {
      hospitalBanner: $('studioBanner').value.trim() || title,
      footerNote: $('studioFooter').value.trim(),
      sections: studioDraft.sections,
    },
  };
  try {
    const saved = await window.opesDesktop.saveLocalTemplate(payload);
    studioDraft.isExisting = true;
    $('studioCode').value = saved.code;
    $('studioDeleteBtn').classList.remove('hidden');
    const refreshed = await window.opesDesktop.getBootstrap();
    renderStatus(refreshed);
    await loadDepartments();
    await loadStudioCustomTemplates();
    await checkStudioOverwriteWarning();
    showNotice($('studioNotice'), 'Saved "' + saved.title + '" (' + saved.code + ' · ' + saved.page_size + ') to local Form Library.', 'ok');
    if (openAfter) {
      await openFormEditor(saved.code, null, 'edit');
    }
  } catch (err) {
    showNotice($('studioNotice'), err.message || 'Could not save template.', 'warn');
  }
}

function renderSetupReadinessChecklist() {
  const grid = $('setupChecklistGrid');
  const prog = $('setupChecklistProgress');
  if (!grid) return;
  const s = bootState || {};
  const stats = s.stats || {};
  const ob = s.onboarding || {};
  const br = s.branding || {};
  const lan = s.lan || {};
  let printerTested = false;
  try {
    printerTested = localStorage.getItem('opes_cdms_printer_tested') === '1';
  } catch {
    printerTested = false;
  }
  const steps = [
    {
      label: t('setupStepFacility'),
      done: Boolean(ob.hospitalName && ob.adminEmail),
      action: () => $('obHospital') && $('obHospital').focus(),
    },
    {
      label: t('setupStepBranding'),
      done: Boolean(br.hospitalName || br.logoDataUrl || br.sealDataUrl),
      action: () => switchPanel('branding'),
    },
    {
      label: t('setupStepStaff'),
      done: Number(stats.staffAccounts || stats.localStaff || 0) >= 1,
      action: () => $('setupStaffId') && $('setupStaffId').focus(),
    },
    {
      label: t('setupStepPrinter'),
      done: printerTested,
      action: () => printHospitalTestPage('A4'),
    },
    {
      label: t('setupStepLan'),
      done: Boolean(ob.lanEnabled || lan.running),
      action: () => switchPanel('lan'),
    },
    {
      label: t('setupStepBackup'),
      done: Boolean(s.lastBackupAt || (s.backup && s.backup.lastBackupAt)),
      action: () => switchPanel('audit'),
    },
  ];
  const doneCount = steps.filter((x) => x.done).length;
  if (prog) prog.textContent = doneCount + ' / ' + steps.length;
  grid.textContent = '';
  for (const st of steps) {
    const item = document.createElement('div');
    item.className = 'setup-check-item' + (st.done ? ' is-done' : '');
    const title = document.createElement('span');
    title.textContent = (st.done ? '✓ ' : '○ ') + st.label;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = st.done ? 'btn-sm' : 'btn-sm btn-sm-primary';
    btn.textContent = st.done ? t('setupStepDone') : t('setupStepPending');
    btn.addEventListener('click', st.action);
    item.appendChild(title);
    item.appendChild(btn);
    grid.appendChild(item);
  }
}

async function printHospitalTestPage(mode) {
  const container = $('batchPrintContainer');
  if (!container) return;
  if (mode !== 'VLAN') {
    try {
      localStorage.setItem('opes_cdms_printer_tested', '1');
    } catch {
      // ignore storage errors
    }
    renderSetupReadinessChecklist();
  }
  const branding = (bootState && bootState.branding) || {};
  const lan = (bootState && bootState.lan) || {};
  const nowIso = new Date().toISOString();
  container.textContent = '';
  const sheet = document.createElement('section');
  sheet.className = 'batch-print-sheet paper-sheet' + (mode === 'THERMAL_80' ? ' size-thermal-80' : '');
  if (window.OpesPaperEngine) {
    window.OpesPaperEngine.applyBrandingTheme(sheet, branding);
    sheet.appendChild(
      window.OpesPaperEngine.buildBrandedLetterhead(branding, {
        templateCode: mode === 'VLAN' ? 'IT-VLAN-CHK' : 'IT-PRN-' + mode,
        version: '1.3.0',
        departmentCode: 'IT',
        uid: 'TEST-' + nowIso.slice(0, 10),
        status: mode === 'VLAN' ? 'IT CHECKLIST' : 'PRINTER TEST',
        copyStamp: 'TEST',
      }),
    );
  }
  const body = document.createElement('div');
  body.className = 'dispatch-slip-meta';
  const lines =
    mode === 'VLAN'
      ? [
          'OPES CDMS Desktop v1.3.0 — Hospital IT Port & VLAN Checklist',
          'UDP 41234 — LAN Auto-Discovery (Private / LocalSubnet only)',
          'TCP 47821 — AES-256-GCM Peer Sync, Shared Folder & Mobile QR Handoff',
          'Multi-VLAN: Use LAN Hub -> Manual Pair & Sync by IP + 6-Digit Code',
          'Windows Firewall helper: deploy-helpers\\open-firewall-windows.ps1',
          'Linux UFW helper: sudo ./deploy-helpers/open-firewall-linux.sh',
          'Host LAN IP: ' + (lan.ip || 'Check LAN Hub') + ' · Pairing Code: ' + (lan.pairingCode || '—'),
        ]
      : [
          'OPES CDMS Desktop v1.3.0 — ' + (mode === 'THERMAL_80' ? '80mm Thermal Roll Test' : 'A4 Office Printer & QR Test'),
          'Printed at: ' + nowIso,
          'Workstation IP: ' + (lan.ip || 'Offline') + ' · Port 47821',
          'Verify margins (100% scale / Actual size) and scan the QR code below offline.',
        ];
  for (const txt of lines) {
    const p = document.createElement('div');
    p.textContent = txt;
    body.appendChild(p);
  }
  sheet.appendChild(body);
  if (mode !== 'VLAN' && window.opesDesktop && window.opesDesktop.generateQrDataUrl) {
    try {
      const qrRes = await window.opesDesktop.generateQrDataUrl({
        text: 'OPES-CDMS-TEST|v1.3.0|' + mode + '|' + nowIso,
        size: 160,
      });
      if (qrRes && qrRes.dataUrl) {
        const img = document.createElement('img');
        img.src = qrRes.dataUrl;
        img.alt = 'Offline QR verification test code';
        img.className = 'qr-img mt-8';
        sheet.appendChild(img);
      }
    } catch {
      // non-fatal
    }
  }
  container.appendChild(sheet);
  document.body.classList.add('is-batch-printing');
  showToast(t('toastTestPageReady'), mode, 'ok');
  const cleanup = () => {
    document.body.classList.remove('is-batch-printing');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    try {
      window.print();
    } catch {
      cleanup();
    }
  }, 80);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    boot();
  });
} else {
  boot();
}
