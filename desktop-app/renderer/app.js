'use strict';

let bootState = null;
let activeEditor = null; // { uid, template, formData, mode, docMeta, qrDataUrl }
let pendingDeleteUid = null;
let pendingDeleteSharedId = null;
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
    offlinePin: 'Offline Username & PIN',
    onlineAccount: 'Online Account',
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
    navHospital: 'Collaboration & Operations',
    sharedFolder: 'Shared Folder',
    localNetwork: 'Local Network (LAN)',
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
    exportPdf: 'Export PDF',
    exportJson: 'Export JSON',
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
  },
  fr: {
    tagline: 'Système de Gestion des Documents Cliniques',
    signIn: 'Connexion',
    signInSub:
      'Tous les rôles hospitaliers pris en charge — Médecin, Infirmier, Laboratoire, Statisticien, Stock, RH, Imprimerie, Directeur & Secrétaire.',
    offlinePin: 'Identifiant & PIN Hors Ligne',
    onlineAccount: 'Compte En Ligne',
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
    navHospital: 'Collaboration & Opérations',
    sharedFolder: 'Dossier Partagé',
    localNetwork: 'Réseau Local (LAN)',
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
    exportPdf: 'Exporter PDF',
    exportJson: 'Exporter JSON',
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
  for (const id of ['newStaffRole', 'setupStaffRole']) {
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
  'editor',
  'drafts',
  'reports',
  'ai',
  'shared',
  'setup',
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
    loadSharedFolder().catch((err) =>
      showNotice($('syncBanner'), err.message || 'Could not load Shared Folder.', 'warn'),
    );
  }
  if (name === 'lan') {
    refreshPeers().catch((err) => showNotice($('syncBanner'), err.message || 'Could not inspect local network.', 'warn'));
  }
  if (name === 'setup') {
    loadStaffList().catch(() => {});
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
  $('sideHospitalName').textContent = ob.hospitalName || 'Offline Workstation';
  if (!$('obHospital').value && ob.hospitalName) $('obHospital').value = ob.hospitalName;
  if (!$('obCampus').value && ob.campusName) $('obCampus').value = ob.campusName;
  if (!$('obAdminName').value && ob.adminName) $('obAdminName').value = ob.adminName;
  if (!$('obAdminEmail').value && ob.adminEmail) $('obAdminEmail').value = ob.adminEmail;
  $('obLan').checked = ob.lanEnabled !== false;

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
    sel.addEventListener('change', () => {
      formData[key] = sel.value;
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
    sp.textContent = field.description || 'Confirmed / Verified';
    chkLabel.appendChild(inp);
    chkLabel.appendChild(sp);
    return chkLabel;
  }

  if (isTableFieldType(type)) {
    const cols = getTableColumns(field);
    const rows = Array.isArray(val) && val.length ? val : [{}];
    formData[key] = rows;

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
    const renderRows = () => {
      tbody.textContent = '';
      rows.forEach((rowObj, rIdx) => {
        const tr = document.createElement('tr');
        for (const col of cols) {
          const td = document.createElement('td');
          const inp = document.createElement('input');
          inp.value = rowObj[col] || '';
          inp.addEventListener('input', () => {
            rows[rIdx][col] = inp.value;
          });
          td.appendChild(inp);
          tr.appendChild(td);
        }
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
        });
        remTd.appendChild(remBtn);
        tr.appendChild(remTd);
        tbody.appendChild(tr);
      });
    };
    renderRows();
    table.appendChild(tbody);
    scrollWrap.appendChild(table);
    wrap.appendChild(scrollWrap);

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn-sm';
    addBtn.textContent = '+ Add Row';
    addBtn.addEventListener('click', () => {
      rows.push({});
      renderRows();
    });
    wrap.appendChild(addBtn);
    return wrap;
  }

  if (type === 'signature') {
    const wrap = document.createElement('div');
    wrap.className = 'endpoint-row';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.placeholder = field.placeholder || 'Type full clinician name & credential to sign';
    inp.value = val !== undefined && val !== null ? String(val) : '';
    inp.addEventListener('input', () => {
      formData[key] = inp.value;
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
    });
    wrap.appendChild(inp);
    wrap.appendChild(stampBtn);
    return wrap;
  }

  const inp = document.createElement('input');
  inp.type = type === 'date' || type === 'time' || type === 'number' ? type : 'text';
  inp.placeholder = field.placeholder || '';
  inp.value = val !== undefined && val !== null ? String(val) : '';
  inp.addEventListener('input', () => {
    formData[key] = inp.value;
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
  sheet.classList.toggle('landscape', String(tpl.orientation || '').toUpperCase() === 'LANDSCAPE');

  const hospitalName =
    (bootState && bootState.onboarding && bootState.onboarding.hospitalName) || 'OPES CDMS Clinical Facility';
  const campusName =
    (bootState && bootState.onboarding && bootState.onboarding.campusName) || 'Offline Clinical Workstation';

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

  const mast = document.createElement('div');
  mast.className = 'a4-masthead';

  const brand = document.createElement('div');
  brand.className = 'a4-brand';
  const logo = document.createElement('img');
  logo.src = '../assets/opes-logo-mark.png';
  logo.alt = 'OPES CDMS';
  const bText = document.createElement('div');
  const hName = document.createElement('div');
  hName.className = 'a4-hospital';
  hName.textContent = hospitalName;
  const cName = document.createElement('div');
  cName.className = 'a4-campus';
  cName.textContent = campusName;
  bText.appendChild(hName);
  bText.appendChild(cName);
  brand.appendChild(logo);
  brand.appendChild(bText);

  const metaWrap = document.createElement('div');
  metaWrap.className = 'a4-meta-wrap';

  const meta = document.createElement('div');
  meta.className = 'a4-meta-right mono';
  const gov = (tpl.schemaJson && typeof tpl.schemaJson === 'object' ? tpl.schemaJson : {}) || {};
  const metaLines = [
    tpl.code + ' · v' + tpl.current_version,
    'Dept: ' + tpl.department_code + ' · ' + (tpl.page_size || 'A4'),
    'Status: ' + ($('edStatus').value || 'DRAFT') + ' · ' + new Date().toLocaleDateString(),
    uid ? 'UID: ' + uid : 'Draft · Unsaved',
  ];
  if (gov.requiresCosign || gov.retentionYears) {
    metaLines.push(
      (gov.requiresCosign ? 'Co-Sign Required' : 'Single Sign') +
        (gov.retentionYears ? ' · Retain ' + gov.retentionYears + ' yrs' : ''),
    );
  }
  for (const line of metaLines) {
    const div = document.createElement('div');
    div.textContent = line;
    meta.appendChild(div);
  }
  metaWrap.appendChild(meta);

  if (qrDataUrl) {
    const qrBox = document.createElement('div');
    qrBox.className = 'a4-qr-box';
    const qrImg = document.createElement('img');
    qrImg.src = qrDataUrl;
    qrImg.alt = 'Document Verification QR Code';
    qrBox.appendChild(qrImg);
    metaWrap.appendChild(qrBox);
  }

  mast.appendChild(brand);
  mast.appendChild(metaWrap);
  sheet.appendChild(mast);

  const docTitle = document.createElement('div');
  docTitle.className = 'a4-doc-title';
  docTitle.textContent = tpl.title;
  sheet.appendChild(docTitle);

  if (tpl.description) {
    const desc = document.createElement('div');
    desc.className = 'a4-doc-desc';
    desc.textContent = tpl.description;
    sheet.appendChild(desc);
  }

  const pTable = document.createElement('table');
  pTable.className = 'a4-patient-grid';
  const pRows = [
    ['Patient Name', $('edPatientName').value.trim() || '—', 'MRN', $('edPatientMrn').value.trim() || '—'],
    ['Date of Birth', $('edPatientDob').value || '—', 'Encounter No.', $('edEncounter').value.trim() || '—'],
    ['Record UID', uid || 'Unsaved Draft', 'Document Type', tpl.document_type || 'FORM'],
  ];
  for (const [k1, v1, k2, v2] of pRows) {
    const tr = document.createElement('tr');
    const th1 = document.createElement('th');
    th1.textContent = k1;
    const td1 = document.createElement('td');
    td1.textContent = v1;
    const th2 = document.createElement('th');
    th2.textContent = k2;
    const td2 = document.createElement('td');
    td2.textContent = v2;
    tr.appendChild(th1);
    tr.appendChild(td1);
    tr.appendChild(th2);
    tr.appendChild(td2);
    pTable.appendChild(tr);
  }
  sheet.appendChild(pTable);

  const sections = getFormSections(tpl);
  for (const sec of sections) {
    const secDiv = document.createElement('div');
    secDiv.className = 'a4-sec';

    const secTitle = document.createElement('div');
    secTitle.className = 'a4-sec-title';
    secTitle.textContent = sec.title || 'Clinical Section';
    secDiv.appendChild(secTitle);

    const fields = sec.fields || [];
    const regularFields = [];
    const tableFields = [];
    for (const f of fields) {
      if (isTableFieldType(f.type)) tableFields.push(f);
      else regularFields.push(f);
    }

    if (regularFields.length > 0) {
      const kv = document.createElement('table');
      kv.className = 'a4-kv-table';
      for (const f of regularFields) {
        const key = f.key || f.id || f.label || 'field';
        const rawVal = formData[key];
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.textContent = f.label || key;
        const td = document.createElement('td');
        if (f.type === 'checkbox' || f.type === 'checklist_row') {
          td.textContent = rawVal ? '☑ Yes — ' + (f.description || 'Confirmed') : '☐ No / Not checked';
        } else if (rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== '') {
          td.textContent = String(rawVal) + (f.unit ? ' ' + f.unit : '');
        } else {
          const blank = document.createElement('span');
          blank.className = 'a4-blank';
          blank.textContent = 'Not recorded';
          td.appendChild(blank);
        }
        tr.appendChild(th);
        tr.appendChild(td);
        kv.appendChild(tr);
      }
      secDiv.appendChild(kv);
    }

    for (const tf of tableFields) {
      const key = tf.key || tf.id || tf.label || 'table';
      const cols = getTableColumns(tf);
      const rows = Array.isArray(formData[key]) && formData[key].length ? formData[key] : [{}];

      const subLbl = document.createElement('div');
      subLbl.className = 'kv-label mt-8';
      subLbl.textContent = tf.label || key;
      secDiv.appendChild(subLbl);

      const tbl = document.createElement('table');
      tbl.className = 'table-editor';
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
      for (const r of rows) {
        const tr = document.createElement('tr');
        for (const c of cols) {
          const td = document.createElement('td');
          td.textContent = r && r[c] ? String(r[c]) : '—';
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      secDiv.appendChild(tbl);
    }

    sheet.appendChild(secDiv);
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
  fLeft.textContent = 'Powered by OPES Health Systems · opeshealthsystems.com';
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
      await window.opesDesktop.printView({
        landscape: String(activeEditor.template.orientation || '').toUpperCase() === 'LANDSCAPE',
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
    activeEditor = {
      uid: existingDoc ? existingDoc.uid : null,
      template: tpl,
      formData,
      mode: initialMode === 'preview' ? 'preview' : isReadOnlyShared ? 'preview' : 'edit',
      isReadOnlyShared,
      qrDataUrl: '',
      docMeta: existingDoc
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
    $('editorTitle').textContent = tpl.title;
    $('editorSub').textContent =
      tpl.code +
      ' · ' +
      tpl.department_code +
      ' · ' +
      (tpl.document_type || 'FORM') +
      ' · v' +
      tpl.current_version +
      (existingDoc ? ' · Saved Record ' + existingDoc.uid : ' · New Offline Document');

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
    $('editorSaveHint').textContent = existingDoc
      ? 'Editing saved record ' +
        existingDoc.uid +
        ' (v' +
        (existingDoc.version_number || 1) +
        ')' +
        (existingDoc.signer_key_id ? ' · Sealed with ' + existingDoc.signer_key_id : '')
      : 'Fill out fields and click Save & Sign to seal with Ed25519 in your local offline database.';

    const root = $('editorFieldsRoot');
    root.textContent = '';
    const sections = getFormSections(tpl);

    for (const sec of sections) {
      const box = document.createElement('div');
      box.className = 'editor-section';
      const title = document.createElement('div');
      title.className = 'editor-section-title';
      title.textContent = sec.title || 'Clinical Section';
      box.appendChild(title);

      const grid = document.createElement('div');
      grid.className = 'field-grid';
      for (const field of sec.fields || []) {
        const key = field.key || field.id || field.label || 'field';
        if (!existingDoc && formData[key] === undefined && field.defaultValue !== undefined) {
          formData[key] = field.defaultValue;
        }
        const grp = document.createElement('div');
        const isWide =
          field.span === 2 ||
          field.type === 'textarea' ||
          field.type === 'signature' ||
          isTableFieldType(field.type);
        grp.className = isWide ? 'field-group full' : 'field-group';
        const lbl = document.createElement('label');
        lbl.textContent = (field.label || field.key || 'Field') + (field.required ? ' *' : '');
        grp.appendChild(lbl);
        grp.appendChild(renderFieldControl(field, formData));
        if (field.helperText) {
          const helper = document.createElement('div');
          helper.className = 'field-helper';
          helper.textContent = String(field.helperText);
          grp.appendChild(helper);
        }
        grid.appendChild(grp);
      }
      box.appendChild(grid);
      root.appendChild(box);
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

async function loadTemplates(query, deptCode, append, docType) {
  if (!append) {
    catalogOffset = 0;
  }
  const typeVal = docType !== undefined ? docType : $('docTypeFilter').value || '';
  const result = await window.opesDesktop.searchTemplates({
    query: query || '',
    departmentCode: deptCode || '',
    documentType: typeVal,
    limit: CATALOG_PAGE_SIZE,
    offset: catalogOffset,
  });
  const rows = Array.isArray(result) ? result : result.items || [];
  catalogTotal = Array.isArray(result) ? rows.length : Number(result.total || 0);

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
        : 'Click "Restore Bundled Forms" above to reload all 1,446 bundled forms.';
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
    editBtn.textContent = 'Edit Form';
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

async function loadDrafts() {
  const allDocs = await window.opesDesktop.listLocalDocuments();
  const query = ($('draftsSearchInput') ? $('draftsSearchInput').value : '').trim().toLowerCase();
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
  const items = await window.opesDesktop.listSharedFolder({targetDesk: filterDesk});
  const list = $('sharedList');
  list.textContent = '';

  if (!items || !items.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    const strong = document.createElement('strong');
    strong.textContent = 'Shared Folder is currently empty';
    const p = document.createElement('span');
    p.textContent =
      'Drag & drop any PDF, Office file, spreadsheet, or image above — or click "Send to Shared Folder" inside any clinical document.';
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

    const meta = document.createElement('div');
    meta.className = 'row-sub';
    meta.textContent =
      'From: ' +
      item.from_actor +
      ' (' +
      getRoleLabel(item.from_role) +
      ') → To: ' +
      (DESK_LABELS[item.target_desk] || item.target_desk) +
      ' · ' +
      (PURPOSE_LABELS[item.purpose] || item.purpose) +
      (item.updated_at ? ' · ' + new Date(item.updated_at).toLocaleString() : '');

    const tagRow = document.createElement('div');
    tagRow.className = 'toolbar-controls mt-6';
    const stTag = document.createElement('span');
    stTag.className =
      item.status === 'PRINTED' || item.status === 'APPROVED'
        ? 'status-tag ok'
        : item.status === 'IN_REVIEW'
          ? 'status-tag info'
          : 'status-tag warn';
    stTag.textContent = item.status;
    tagRow.appendChild(stTag);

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
      noteEl.textContent = 'Note: ' + item.note;
      info.appendChild(noteEl);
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

    const approveBtn = document.createElement('button');
    approveBtn.type = 'button';
    approveBtn.className = 'btn-sm btn-sm-teal';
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
    acts.appendChild(printBtn);
    acts.appendChild(approveBtn);
    acts.appendChild(verifyBtn);
    acts.appendChild(copyBtn);
    acts.appendChild(delBtn);

    top.appendChild(info);
    top.appendChild(acts);
    card.appendChild(top);

    // Comments thread
    const commentsWrap = document.createElement('div');
    commentsWrap.className = 'shared-comments';
    for (const c of item.comments || []) {
      const cDiv = document.createElement('div');
      cDiv.className = 'shared-comment-item';
      cDiv.textContent =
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
    await window.opesDesktop.dropSharedFile({
      filename: file.name,
      base64,
      targetDesk: $('sharedTargetDesk').value,
      purpose: $('sharedPurpose').value,
      note: $('sharedNote').value.trim(),
    });
    $('sharedNote').value = '';
    const refreshed = await window.opesDesktop.getBootstrap();
    renderStatus(refreshed);
    await loadSharedFolder();
    showNotice(
      $('syncBanner'),
      'Dropped ' + file.name + ' into Shared Folder for ' + (DESK_LABELS[$('sharedTargetDesk').value] || 'selected desk') + '.',
      'ok',
    );
  } catch (err) {
    showNotice($('syncBanner'), err.message || 'Could not drop file into Shared Folder.', 'warn');
  }
}

async function loadStaffList() {
  const staff = await window.opesDesktop.listLocalStaff();
  const wrap = $('setupStaffList');
  wrap.textContent = '';
  if (!staff || !staff.length) {
    const p = document.createElement('div');
    p.className = 'row-sub';
    p.textContent = 'No local Username & PIN accounts created yet. Add any hospital role above to sign in offline.';
    wrap.appendChild(p);
    return;
  }
  const table = document.createElement('table');
  table.className = 'data-table';
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  for (const h of ['Username / Staff ID', 'Full Name', 'Hospital Role', 'Last Offline Sign-In']) {
    const th = document.createElement('th');
    th.textContent = h;
    hr.appendChild(th);
  }
  thead.appendChild(hr);
  table.appendChild(thead);
  const tbody = document.createElement('tbody');
  for (const s of staff) {
    const tr = document.createElement('tr');
    const c1 = document.createElement('td');
    c1.className = 'mono text-navy';
    c1.textContent = s.username || s.staff_id;
    const c2 = document.createElement('td');
    c2.textContent = s.full_name;
    const c3 = document.createElement('td');
    c3.textContent = getRoleLabel(s.role);
    const c4 = document.createElement('td');
    c4.className = 'mono';
    c4.textContent = s.last_login_at ? new Date(s.last_login_at).toLocaleString() : 'Never';
    tr.appendChild(c1);
    tr.appendChild(c2);
    tr.appendChild(c3);
    tr.appendChild(c4);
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
    hideNotice($('gateNotice'));
  });
  $('gateModeOnlineBtn').addEventListener('click', () => {
    $('gateModeOnlineBtn').classList.add('active');
    $('gateModePinBtn').classList.remove('active');
    $('gateOnlineForm').classList.remove('hidden');
    $('gatePinForm').classList.add('hidden');
    $('gateCreatePinForm').classList.add('hidden');
    $('gateMfaForm').classList.add('hidden');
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
    try {
      await window.opesDesktop.signInOfflinePin({
        staffId: $('gateStaffId').value,
        pin: $('gatePinInput').value,
      });
      $('gatePinInput').value = '';
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      enterWorkspace('dashboard');
    } catch (err) {
      showNotice(
        $('gateNotice'),
        (err && err.message ? err.message : 'Invalid Username, Staff ID, or PIN.') +
          ' Click "Create a local Username & PIN" if this is your first time.',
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

  // Sidebar navigation (all 11 panels)
  $('tabDashboardBtn').addEventListener('click', () => switchPanel('dashboard'));
  $('tabFormsBtn').addEventListener('click', () => switchPanel('forms'));
  $('tabDraftsBtn').addEventListener('click', () => switchPanel('drafts'));
  $('tabReportsBtn').addEventListener('click', () => switchPanel('reports'));
  $('tabAiBtn').addEventListener('click', () => switchPanel('ai'));
  $('tabSharedBtn').addEventListener('click', () => switchPanel('shared'));
  $('tabLanBtn').addEventListener('click', () => switchPanel('lan'));
  $('tabSetupBtn').addEventListener('click', () => switchPanel('setup'));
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
  $('refreshPeersBtn').addEventListener('click', () => refreshPeers());
  $('refreshSharedBtn').addEventListener('click', () => loadSharedFolder());
  $('sharedFilterDesk').addEventListener('change', () => loadSharedFolder());

  // Shared Folder File Picker + Drag & Drop
  $('pickSharedFileBtn').addEventListener('click', async () => {
    try {
      const res = await window.opesDesktop.pickAndShareFile({
        targetDesk: $('sharedTargetDesk').value,
        purpose: $('sharedPurpose').value,
        note: $('sharedNote').value.trim(),
      });
      if (res.canceled) return;
      $('sharedNote').value = '';
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      await loadSharedFolder();
      showNotice(
        $('syncBanner'),
        'Added ' + res.item.filename + ' to Shared Folder for ' + (DESK_LABELS[res.item.targetDesk] || res.item.targetDesk) + '.',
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

  // Audit, External Trust Verifier & Backup
  $('refreshAuditBtn').addEventListener('click', () => loadAuditTrail());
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
    $('sendSharedTitle').textContent = 'Send "' + activeEditor.template.title + '" to Shared Folder';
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
      const purpose = $('sendSharedPurpose').value || 'FOR_PRINTING';
      const note = $('sendSharedNote').value.trim() || 'Sent from Clinical Editor (' + activeEditor.template.code + ')';
      $('sendSharedModal').classList.add('hidden');

      if (!activeEditor.uid) {
        const saved = await saveActiveDocument();
        if (!saved) return;
      }
      await setEditorMode('preview');
      await waitPaintFrames();
      const item = await window.opesDesktop.shareClinicalDocument({
        uid: activeEditor.uid,
        targetDesk,
        purpose,
        note,
        landscape: String(activeEditor.template.orientation || '').toUpperCase() === 'LANDSCAPE',
      });
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      showNotice(
        $('syncBanner'),
        'Sent A4 PDF "' +
          item.filename +
          '" to Shared Folder (' +
          (DESK_LABELS[targetDesk] || targetDesk) +
          ' · ' +
          (PURPOSE_LABELS[purpose] || purpose) +
          ') with SHA-256 verification.',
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

  $('editorPrintBtn').addEventListener('click', triggerPrintActiveView);

  $('editorPdfBtn').addEventListener('click', async () => {
    if (!activeEditor) return;
    try {
      await setEditorMode('preview');
      await waitPaintFrames();
      const res = await window.opesDesktop.exportDocumentPdf({
        uid: activeEditor.uid || '',
        filename: (activeEditor.template.code || 'OPES-Document') + '.pdf',
        landscape: String(activeEditor.template.orientation || '').toUpperCase() === 'LANDSCAPE',
      });
      if (!res.canceled) showNotice($('syncBanner'), 'Exported A4 PDF (with QR seal) to ' + res.filePath, 'ok');
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'PDF export failed.', 'warn');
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
      'Desktop bridge failed to initialize (window.opesDesktop missing). Please reinstall OPES CDMS Desktop v1.0.5.',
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
      });
    }

    const state = await window.opesDesktop.getBootstrap();
    renderStatus(state);
    await loadDepartments();
    showLoginGate();
  } catch (err) {
    showNotice($('gateNotice'), 'Startup notice: ' + (err && err.message ? err.message : String(err)), 'warn');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    boot();
  });
} else {
  boot();
}
