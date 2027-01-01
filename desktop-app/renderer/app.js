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
    version: upd.currentVersion || '1.2.0',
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
  $('gateLangEnBtn').classList.toggle('active', currentLang === 'en');
  $('gateLangFrBtn').classList.toggle('active', currentLang === 'fr');
  $('sideLangEnBtn').classList.toggle('active', currentLang === 'en');
  $('sideLangFrBtn').classList.toggle('active', currentLang === 'fr');
  if (bootState && bootState.roles) {
    populateRoleSelects(bootState.roles);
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

function switchPanel(name) {
  for (const p of PANELS) {
    const cap = p.charAt(0).toUpperCase() + p.slice(1);
    const panel = $('panel' + cap);
    const btn = $('tab' + cap + 'Btn');
    if (panel) panel.classList.toggle('hidden', p !== name);
    if (btn) btn.classList.toggle('active', p === name);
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
  blank.textContent = '— Paste text manually or pick a saved record (' + (docs ? docs.length : 0) + ') —';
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

function scheduleDraftAutosave() {
  if (!activeEditor || !activeEditor.template) return;
  clearTimeout(draftAutosaveTimer);
  draftAutosaveTimer = setTimeout(() => {
    try {
      if (!activeEditor) return;
      const key = getDraftStorageKey(activeEditor.template.code, activeEditor.uid);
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
      $('editorSaveHint').textContent =
        'Autosaved local recovery draft at ' +
        new Date().toLocaleTimeString() +
        ' · Press Ctrl+S or click Save & Sign to seal in SQLite.';
    } catch {
      // Ignore storage quota errors
    }
  }, 1500);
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
  const nativeMsg = upd.native && upd.native.message ? ' · ' + upd.native.message : '';
  $('updDesc').textContent = checkedLabel + ' · Signed with Ed25519' + nativeMsg;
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
          'Downloading signed OPES CDMS Desktop update (' + (upd.native.progressPercent || 0) + '%)…';
        barAction.classList.add('hidden');
      } else if (upd.native.downloaded) {
        barText.textContent = 'Signed update ' + ver + ' downloaded and ready to install on restart.';
        barAction.classList.remove('hidden');
        barAction.textContent = 'Restart & Install Now';
      } else {
        barText.textContent = 'Signed OPES CDMS Desktop update ' + ver + ' is available (Ed25519 verified).';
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
  $('dashKpiFormsSub').textContent = 'Bundled Forms · ' + deptCount + ' Departments';
  $('dashKpiDocs').textContent = docCount.toLocaleString();
  $('dashKpiDocsSub').textContent = 'Saved Offline · Ed25519 Signed';
  $('dashKpiShared').textContent = String(sharedCount);
  $('dashKpiSharedSub').textContent = 'Shared Folder · Print & Review';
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

async function loadDashboard() {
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
    meta.className = 'qf-meta mono';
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
    strong.textContent = 'No offline clinical documents saved yet';
    const p = document.createElement('span');
    p.textContent = 'Click "Edit" on any Quick-Launch form above to create, sign, and save your first local record.';
    empty.appendChild(strong);
    empty.appendChild(p);
    recentWrap.appendChild(empty);
  } else {
    const table = document.createElement('table');
    table.className = 'data-table';
    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    for (const h of ['Document', 'Patient / MRN', 'Dept', 'Seal / Status', 'Updated', 'Actions']) {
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
      tdDept.className = 'mono';
      tdDept.textContent = d.department_code;

      const tdStatus = document.createElement('td');
      const tag = document.createElement('span');
      tag.className = d.doc_signature_b64 ? 'status-tag ok' : 'status-tag';
      tag.textContent = d.status + (d.doc_signature_b64 ? ' · Ed25519' : '');
      tdStatus.appendChild(tag);

      const tdDate = document.createElement('td');
      tdDate.className = 'mono';
      tdDate.textContent = d.updated_at ? new Date(d.updated_at).toLocaleDateString() : '—';

      const tdAct = document.createElement('td');
      const actRow = document.createElement('div');
      actRow.className = 'row-actions';
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = 'btn-sm';
      pBtn.textContent = 'Preview';
      pBtn.addEventListener('click', async () => {
        const full = await window.opesDesktop.getLocalDocument(d.uid);
        if (full) openFormEditor(full.template_code, full, 'preview');
      });
      const eBtn = document.createElement('button');
      eBtn.type = 'button';
      eBtn.className = 'btn-sm btn-sm-primary';
      eBtn.textContent = 'Edit';
      eBtn.addEventListener('click', async () => {
        const full = await window.opesDesktop.getLocalDocument(d.uid);
        if (full) openFormEditor(full.template_code, full, 'edit');
      });
      actRow.appendChild(pBtn);
      actRow.appendChild(eBtn);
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
    countSpan.className = 'dept-dir-count mono';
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

async function loadDepartments() {
  const depts = await window.opesDesktop.listDepartments();
  const sel = $('deptFilter');
  const prev = sel.value;
  sel.textContent = '';
  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = 'All ' + depts.length + ' departments';
  sel.appendChild(allOpt);
  for (const d of depts) {
    const opt = document.createElement('option');
    opt.value = d.code;
    opt.textContent = d.name + ' (' + d.code + ') — ' + (d.template_count || 0);
    sel.appendChild(opt);
  }
  if (prev) sel.value = prev;
  const studioDept = $('studioDept');
  if (studioDept) {
    const sPrev = studioDept.value;
    studioDept.textContent = '';
    for (const d of depts) {
      const opt = document.createElement('option');
      opt.value = d.code;
      opt.textContent = d.name + ' (' + d.code + ')';
      studioDept.appendChild(opt);
    }
    if (sPrev && depts.some((d) => d.code === sPrev)) {
      studioDept.value = sPrev;
    } else if (depts.some((d) => d.code === 'FIN')) {
      studioDept.value = 'FIN';
    }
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
    tag.className = 'field-unit-tag mono';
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
  bBadge.className = 'paper-doc-banner-badge mono';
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
  trustBar.className = 'a4-trust-bar mono';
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
  fRight.className = 'mono';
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
    showNotice(
      $('syncBanner'),
      'Saved & cryptographically sealed ' + saved.uid + ' (v' + saved.versionNumber + ') in local SQLite.',
      'ok',
    );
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
}

async function loadTemplates(query, deptCode, append, docType) {
  if (!append) {
    catalogOffset = 0;
  }
  const reqSeq = ++catalogRequestSeq;
  const typeVal = docType !== undefined ? docType : $('docTypeFilter').value || '';
  syncFormsFilterUi(query || '', deptCode || '', typeVal);
  refreshFormsDraftBanner();
  const result = await window.opesDesktop.searchTemplates({
    query: query || '',
    departmentCode: deptCode || '',
    documentType: typeVal,
    limit: CATALOG_PAGE_SIZE,
    offset: catalogOffset,
  });
  if (reqSeq !== catalogRequestSeq) return;
  const rows = Array.isArray(result) ? result : result.items || [];
  catalogTotal = Array.isArray(result) ? rows.length : Number(result.total || 0);
  const draftSet = getDraftBadgeSet();

  const list = $('templateList');
  if (!append) list.textContent = '';

  if (!append && !rows.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    const strong = document.createElement('strong');
    strong.textContent = 'No matching clinical forms found';
    const p = document.createElement('span');
    p.textContent =
      query || deptCode || typeVal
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

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'btn-sm';
    prevBtn.textContent = 'Preview';
    prevBtn.addEventListener('click', () => openFormEditor(tpl.code, null, 'preview'));

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-sm btn-sm-primary';
    editBtn.textContent = draftSet.has(String(tpl.code || '').toUpperCase()) ? 'Resume Draft' : 'Edit Form';
    editBtn.addEventListener('click', () => openFormEditor(tpl.code, null, 'edit'));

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
  cnt.textContent = n + ' selected';
  if (allCb) {
    allCb.checked = visibleUids.length > 0 && n === visibleUids.length;
  }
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

  const docs = allDocs.filter((d) => {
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

  docs.sort((a, b) => {
    if (sortBy === 'OLDEST') return String(a.updated_at || '').localeCompare(String(b.updated_at || ''));
    if (sortBy === 'TITLE_ASC') return String(a.title || '').localeCompare(String(b.title || ''));
    if (sortBy === 'PATIENT_ASC') return String(a.patient_name || '').localeCompare(String(b.patient_name || ''));
    if (sortBy === 'STATUS') return String(a.status || '').localeCompare(String(b.status || ''));
    return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
  });
  lastRenderedDraftDocs = docs;
  updateDraftsBulkBar();

  const list = $('draftList');
  list.textContent = '';

  if (!docs.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    const strong = document.createElement('strong');
    strong.textContent =
      activeDraftFilter === 'SHARED'
        ? 'No web-shared documents synced yet'
        : query
          ? 'No saved documents match your search'
          : 'No saved offline documents yet';
    const p = document.createElement('span');
    p.textContent =
      activeDraftFilter === 'SHARED'
        ? 'When someone shares a form with you or your role on opescdms.com, click "Sync & Verify Online" to bring it onto this workstation.'
        : 'Open any form from the Dashboard or Form Library, fill in clinical details, and click "Save & Sign".';
    empty.appendChild(strong);
    empty.appendChild(p);
    list.appendChild(empty);
    return;
  }

  for (const d of docs) {
    const isShared = Number(d.is_shared) === 1;
    const isReadOnlyShared = isShared && d.shared_permission === 'VIEW';
    const row = document.createElement('div');
    row.className = 'row';

    const selCb = document.createElement('input');
    selCb.type = 'checkbox';
    selCb.className = 'doc-select-cb';
    selCb.checked = selectedDraftUids.has(d.uid);
    selCb.setAttribute('aria-label', 'Select ' + d.uid);
    selCb.addEventListener('change', () => {
      if (selCb.checked) selectedDraftUids.add(d.uid);
      else selectedDraftUids.delete(d.uid);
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
      tag.textContent = 'Shared from Web · ' + (d.shared_permission || 'VIEW');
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
      (isShared && d.shared_by_name ? ' · Shared by ' + d.shared_by_name : '') +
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
    prevBtn.textContent = isReadOnlyShared ? 'Open Read-Only' : 'Preview';
    prevBtn.addEventListener('click', async () => {
      const fullDoc = await window.opesDesktop.getLocalDocument(d.uid);
      if (fullDoc) await openFormEditor(fullDoc.template_code, fullDoc, 'preview');
    });

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-sm btn-sm-primary';
    editBtn.textContent = 'Edit';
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
    sealBtn.textContent = 'Verify Seal';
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
    dupBtn.textContent = 'Duplicate';
    dupBtn.addEventListener('click', async () => {
      const fullDoc = await window.opesDesktop.getLocalDocument(d.uid);
      if (!fullDoc) return;
      await openFormEditor(
        fullDoc.template_code,
        {...fullDoc, uid: null, status: 'DRAFT', encounter_number: ''},
        'edit',
      );
      showNotice($('syncBanner'), 'Duplicated ' + d.uid + ' into a new unsaved draft.', 'ok');
    });

    const expBtn = document.createElement('button');
    expBtn.type = 'button';
    expBtn.className = 'btn-sm';
    expBtn.textContent = 'Export JSON';
    expBtn.addEventListener('click', async () => {
      try {
        const res = await window.opesDesktop.exportDocumentJson(d.uid);
        if (!res.canceled) showNotice($('syncBanner'), 'Exported signed clinical record to ' + res.filePath, 'ok');
      } catch (err) {
        showNotice($('syncBanner'), err.message || 'Export failed.', 'warn');
      }
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-sm btn-sm-danger';
    delBtn.textContent = pendingDeleteUid === d.uid ? 'Confirm Delete' : 'Delete';
    delBtn.addEventListener('click', async () => {
      if (pendingDeleteUid !== d.uid) {
        pendingDeleteUid = d.uid;
        delBtn.textContent = 'Confirm Delete';
        setTimeout(() => {
          if (pendingDeleteUid === d.uid) {
            pendingDeleteUid = null;
            delBtn.textContent = 'Delete';
          }
        }, 4000);
        return;
      }
      pendingDeleteUid = null;
      await window.opesDesktop.deleteLocalDocument(d.uid);
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      await loadDrafts();
      showNotice($('syncBanner'), 'Deleted local document ' + d.uid + '.', 'ok');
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
}

async function loadReports() {
  const analytics = await window.opesDesktop.getReportsAnalytics();
  if (!analytics) return;

  const statusObj = analytics.localByStatus || {};
  const finalizedCount = Number(statusObj.FINALIZED || 0);
  const draftCount = Number(statusObj.DRAFT || 0) + Number(statusObj.IN_REVIEW || 0);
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
    right.className = 'dept-dir-count mono';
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
  const localDepts = Object.entries(analytics.localByDepartment || {}).sort((a, b) => Number(b[1]) - Number(a[1]));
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
      td1.className = 'mono text-navy';
      td1.textContent = deptCode;
      const td2 = document.createElement('td');
      td2.className = 'mono';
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
  const list = $('sharedList');
  list.textContent = '';

  if (!items || !items.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    const strong = document.createElement('strong');
    strong.textContent = qVal || pVal !== 'ALL'
      ? 'No shared files match your search or priority filter'
      : sharedFilterMineOnly
        ? 'No documents currently assigned to @' + (activeUser || 'you')
        : 'No documents in this Shared Folder view';
    const p = document.createElement('span');
    p.textContent = qVal || pVal !== 'ALL'
      ? 'Try clearing the search box or switching Priority back to All Priorities.'
      : sharedFilterMineOnly
        ? 'Documents sent directly to your @username (or returned back to you) will appear here.'
        : 'Drag & drop any PDF, Office file, spreadsheet, or image above — or click "Send to Shared Folder" inside any clinical document.';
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
      shaTag.className = 'row-sub mono';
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
  for (const h of ['@Username (Login & Collaboration)', 'Full Name', 'Hospital Role', 'Last Offline Sign-In', 'Actions']) {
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
    c1.className = 'mono text-navy';
    c1.textContent = '@' + (s.username || s.staff_id);
    const c2 = document.createElement('td');
    c2.textContent = s.full_name;
    const c3 = document.createElement('td');
    c3.textContent = getRoleLabel(s.role);
    const c4 = document.createElement('td');
    c4.className = 'mono';
    c4.textContent = s.last_login_at ? new Date(s.last_login_at).toLocaleString() : 'Never';
    const c5 = document.createElement('td');
    const act = document.createElement('div');
    act.className = 'staff-action-row';

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className = 'btn-sm';
    loadBtn.textContent = 'Load';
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

  const wrap = $('auditTableWrap');
  wrap.textContent = '';
  const events = res.events || [];
  if (!events.length) {
    const p = document.createElement('div');
    p.className = 'row-sub';
    p.textContent = 'No audit events recorded yet.';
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
  for (const ev of events) {
    const tr = document.createElement('tr');
    const c1 = document.createElement('td');
    c1.className = 'mono';
    c1.textContent = String(ev.id);
    const c2 = document.createElement('td');
    c2.className = 'mono';
    c2.textContent = ev.created_at ? new Date(ev.created_at).toLocaleString() : '—';
    const c3 = document.createElement('td');
    c3.className = 'text-navy';
    c3.textContent = ev.action;
    const c4 = document.createElement('td');
    c4.textContent = ev.actor_email;
    const c5 = document.createElement('td');
    c5.className = 'mono';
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
  const list = $('peerList');
  list.textContent = '';
  if (!lan.peers || !lan.peers.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    const strong = document.createElement('strong');
    strong.textContent = 'Listening for OPES computers on local Wi-Fi';
    const p = document.createElement('span');
    p.textContent =
      'Scanning UDP port ' +
      lan.discoveryPort +
      ' — no other workstations detected yet. You can also pair manually by IP address above.';
    empty.appendChild(strong);
    empty.appendChild(p);
    list.appendChild(empty);
    return;
  }

  for (const peer of lan.peers) {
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
        showNotice(
          $('syncBanner'),
          'Synced over LAN with ' +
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
        showNotice($('syncBanner'), err.message || 'LAN sync failed.', 'warn');
      }
    });
    row.appendChild(left);
    row.appendChild(btn);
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
    $('gateModeOnlineBtn').classList.remove('active');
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
    $('gateModePinBtn').classList.remove('active');
    $('gateOnlineForm').classList.remove('hidden');
    $('gatePinForm').classList.add('hidden');
    $('gateCreatePinForm').classList.add('hidden');
    $('gateMfaForm').classList.add('hidden');
    if ($('gateHeading')) $('gateHeading').textContent = 'Sign in online';
    if ($('gateSubtitle')) $('gateSubtitle').textContent = 'Connect to your hospital account on opescdms.com to sync forms, staff roles, and signed records.';
    hideNotice($('gateNotice'));
  });

  $('gateTogglePinBtn').addEventListener('click', () => {
    const inp = $('gatePinInput');
    const showing = inp.type === 'text';
    inp.type = showing ? 'password' : 'text';
    $('gateTogglePinBtn').textContent = showing ? t('showInput') : t('hideInput');
  });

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
  $('tabFormsBtn').addEventListener('click', () => switchPanel('forms'));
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
  $('draftsSearchInput').addEventListener('input', () => loadDrafts());
  $('refreshReportsBtn').addEventListener('click', () => loadReports());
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
      loadDrafts().catch(() => {});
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
    $('draftsBulkDeleteBtn').addEventListener('click', async () => {
      const uids = Array.from(selectedDraftUids);
      if (!uids.length) return;
      if (!pendingBulkDelete) {
        pendingBulkDelete = true;
        $('draftsBulkDeleteBtn').textContent = 'Confirm Delete (' + uids.length + ')';
        setTimeout(() => {
          pendingBulkDelete = false;
          if ($('draftsBulkDeleteBtn')) {
            $('draftsBulkDeleteBtn').textContent = (I18N[currentLang] && I18N[currentLang].deleteSelectedBtn) || 'Delete Selected';
          }
        }, 5000);
        return;
      }
      pendingBulkDelete = false;
      for (const u of uids) {
        try {
          await window.opesDesktop.deleteLocalDocument(u);
        } catch {
          // continue batch
        }
      }
      selectedDraftUids.clear();
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      await loadDrafts();
      showNotice($('syncBanner'), 'Deleted ' + uids.length + ' selected local document(s).', 'ok');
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
        await loadAuditTrail();
        showNotice($('syncBanner'), 'Exported ' + res.documentCount + ' offline document(s) to ' + res.filePath, 'ok');
      }
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Backup export failed.', 'warn');
    }
  });
  $('importBackupBtn').addEventListener('click', async () => {
    try {
      const res = await window.opesDesktop.importOfflineBackup();
      if (!res.canceled) {
        const refreshed = await window.opesDesktop.getBootstrap();
        renderStatus(refreshed);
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
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Unable to start Mobile QR Handoff.', 'warn');
    }
  });

  $('closeMobileQrBtn').addEventListener('click', () => {
    $('mobileQrModal').classList.add('hidden');
  });

  // Send Active Clinical Document PDF to any Shared Folder Destination Desk
  $('editorSendSharedBtn').addEventListener('click', () => {
    if (!activeEditor) return;
    refreshStaffDatalist();
    $('sendSharedTitle').textContent = 'Send "' + activeEditor.template.title + '" with Instructions';
    $('sendSharedPaperSize').value = ($('editorPaperSizeSelect') && $('editorPaperSizeSelect').value) || 'A4';
    $('sendSharedNote').value = 'Sent from Clinical Editor (' + activeEditor.template.code + ')';
    $('sendSharedModal').classList.remove('hidden');
  });

  $('closeSendSharedBtn').addEventListener('click', () => {
    $('sendSharedModal').classList.add('hidden');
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
      $('sendSharedModal').classList.add('hidden');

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
  $('studioAddSectionBtn').addEventListener('click', () => {
    if (!studioDraft) ensureStudioReady();
    studioDraft.sections.push({
      id: 'sec-' + Date.now(),
      title: 'New Section',
      columns: 2,
      fields: [{key: 'field_' + Math.floor(Math.random() * 900 + 100), label: 'Field Label', type: 'text', required: false, span: 1}],
    });
    renderStudioSections();
  });
  $('studioPreviewBtn').addEventListener('click', () => openStudioPreview());
  $('studioPreviewCloseBtn').addEventListener('click', () => $('studioPreviewModal').classList.add('hidden'));
  $('studioCode').addEventListener('input', () => {
    checkStudioOverwriteWarning().catch(() => {});
  });
  $('studioLoadCloneBtn').addEventListener('click', () => loadTemplateIntoStudio(true));
  $('studioLoadEditBtn').addEventListener('click', () => loadTemplateIntoStudio(false));
  $('studioSaveBtn').addEventListener('click', () => saveStudioTemplate(false));
  $('studioSaveOpenBtn').addEventListener('click', () => saveStudioTemplate(true));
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

  // Updates
  $('checkUpdatesBtn').addEventListener('click', async () => {
    $('updFeedback').textContent = 'Checking ' + bootState.config.syncEndpoint + ' for signed updates…';
    try {
      const res = await window.opesDesktop.checkForUpdates({});
      if (res.state) renderUpdateState(res.state);
      if (res.updateAvailable) {
        $('updFeedback').textContent = 'Update v' + res.latestVersion + ' available (Ed25519 verified).';
        showNotice($('syncBanner'), 'Update v' + res.latestVersion + ' is available. Open Sync & License to install.', 'ok');
      } else if (res.catalogUpdateRecommended) {
        $('updFeedback').textContent =
          'App is up to date (v' +
          res.currentVersion +
          '). Newer forms are available (' +
          res.serverTemplateCount +
          ' vs ' +
          res.localTemplateCount +
          ' local).';
      } else {
        $('updFeedback').textContent = 'Up to date (v' + res.currentVersion + ') · Ed25519 signature verified.';
      }
    } catch (err) {
      $('updFeedback').textContent = err.message || 'Unable to reach update server right now.';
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

  // Keyboard shortcuts: Ctrl/Cmd+S to Save & Sign active clinical doc, Escape to close modals
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 's') {
      if (activeEditor && !$('panelEditor').classList.contains('hidden')) {
        e.preventDefault();
        saveActiveDocument();
      }
    } else if (e.key === 'Escape') {
      $('mobileQrModal').classList.add('hidden');
      $('sendSharedModal').classList.add('hidden');
    }
  });

  // Search, Department & Document Type filters
  let searchTimer;
  $('searchInput').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value).catch(() => {});
    }, 140);
  });
  $('deptFilter').addEventListener('change', () => {
    loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value).catch(() => {});
  });
  $('docTypeFilter').addEventListener('change', () => {
    loadTemplates($('searchInput').value, $('deptFilter').value, false, $('docTypeFilter').value).catch(() => {});
  });

  // Form Library quick chips, Clear Filters & Draft Recovery banner
  if ($('formsClearFiltersBtn')) {
    $('formsClearFiltersBtn').addEventListener('click', () => {
      $('searchInput').value = '';
      $('deptFilter').value = '';
      $('docTypeFilter').value = '';
      loadTemplates('', '', false, '').catch(() => {});
    });
  }
  if ($('formsQuickChips')) {
    $('formsQuickChips').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-quick-type]');
      if (!chip) return;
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
  meta.className = 'a4-meta-right mono';
  meta.textContent = ($('studioCode').value.trim() || 'CUSTOM') + ' · ' + size;
  const qrBox = document.createElement('div');
  qrBox.className = 'a4-qr-box mono';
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
        valTd.className = 'mono';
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
  trust.className = 'a4-trust-bar mono';
  trust.textContent = 'PREVIEW · Ed25519 Digital Seal & SHA-256 Audit applied on Save';
  sheet.appendChild(trust);

  if ($('studioFooter').value.trim()) {
    const foot = document.createElement('div');
    foot.className = 'a4-footer';
    foot.textContent = $('studioFooter').value.trim();
    sheet.appendChild(foot);
  }
  $('studioPreviewModal').classList.remove('hidden');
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
      renderStudioSections();
    });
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
      renderStudioSections();
    });

    const delSecBtn = document.createElement('button');
    delSecBtn.type = 'button';
    delSecBtn.className = 'btn-sm btn-sm-danger';
    delSecBtn.textContent = 'Remove Section';
    delSecBtn.addEventListener('click', () => {
      studioDraft.sections.splice(sIdx, 1);
      renderStudioSections();
    });
    head.appendChild(secTitleInput);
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
        renderStudioSections();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-sm btn-sm-danger';
      delBtn.textContent = '×';
      delBtn.title = 'Remove field';
      delBtn.addEventListener('click', () => {
        sec.fields.splice(fIdx, 1);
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

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    boot();
  });
} else {
  boot();
}
