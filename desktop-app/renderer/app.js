'use strict';

let bootState = null;
let activeEditor = null; // { uid, template, formData, mode: 'edit' | 'preview' }
let pendingDeleteUid = null;
let currentLang = 'en';
let catalogOffset = 0;
let catalogTotal = 0;
const CATALOG_PAGE_SIZE = 80;

const $ = (id) => document.getElementById(id);

const I18N = {
  en: {
    tagline: 'Clinical Document Management System',
    signIn: 'Sign in',
    signInSub: 'Sign in with your local Staff ID & PIN offline, or connect your opescdms.com account.',
    offlinePin: 'Offline PIN',
    onlineAccount: 'Online Account',
    staffIdLabel: 'Staff ID or Email',
    pinLabel: 'Local Staff PIN',
    showInput: 'Show what I typed',
    hideInput: 'Hide what I typed',
    createPinPrompt: 'First time on this workstation? Create a local Staff PIN',
    openOfflineWorkspace: 'Open Offline Workspace',
    importLicense: 'Import 1-Year License (.opeslic)',
    authorisedOnly: 'Authorised clinical staff only. Every access is recorded in the local SHA-256 audit chain.',
    navWorkspace: 'Clinical Workspace',
    dashboard: 'Dashboard',
    formLibrary: 'Form Library',
    savedDocuments: 'Saved Documents',
    navHospital: 'Hospital & Network',
    hospitalSetup: 'Hospital Setup',
    localNetwork: 'Local Network (LAN)',
    syncLicense: 'Sync & License',
    auditBackup: 'Audit & Backup',
    navInfo: 'Information',
    aboutContact: 'About & Contact',
    activeSession: 'Workstation & DB',
    sevenDayCheckin: '7-Day Check-In',
    syncOnline: 'Sync & Verify Online',
    lockWorkstation: 'Lock / Switch Staff',
    clinicalDashboard: 'Clinical Dashboard',
    newDocument: '+ New Clinical Document',
    pendingSyncSub: 'Pending Sync · LAN & Cloud',
    quickLaunchTitle: 'Quick-Launch Clinical Forms',
    quickLaunchSub: 'Most-used hospital forms ready to preview or fill offline immediately',
    viewAllForms: 'View All Forms',
    recentOfflineDocs: 'Recent Offline Documents',
    deptDirectory: 'Departments Directory',
    lanReadiness: 'Offline LAN Hub & Readiness',
    offlineFormLibrary: 'Offline Clinical Form Library',
    savedOfflineDocs: 'Saved Offline Documents',
  },
  fr: {
    tagline: 'Système de Gestion des Documents Cliniques',
    signIn: 'Connexion',
    signInSub: 'Connectez-vous hors ligne avec votre ID personnel et code PIN, ou via votre compte opescdms.com.',
    offlinePin: 'PIN Hors Ligne',
    onlineAccount: 'Compte En Ligne',
    staffIdLabel: 'ID Personnel ou Email',
    pinLabel: 'Code PIN Local',
    showInput: 'Afficher la saisie',
    hideInput: 'Masquer la saisie',
    createPinPrompt: 'Première utilisation ? Créer un code PIN local',
    openOfflineWorkspace: 'Ouvrir l’espace hors ligne',
    importLicense: 'Importer la licence 1 an (.opeslic)',
    authorisedOnly: 'Personnel clinique autorisé uniquement. Chaque accès est enregistré dans la chaîne d’audit SHA-256.',
    navWorkspace: 'Espace Clinique',
    dashboard: 'Tableau de bord',
    formLibrary: 'Bibliothèque de formulaires',
    savedDocuments: 'Documents enregistrés',
    navHospital: 'Hôpital & Réseau',
    hospitalSetup: 'Configuration Hôpital',
    localNetwork: 'Réseau Local (LAN)',
    syncLicense: 'Synchro & Licence',
    auditBackup: 'Audit & Sauvegarde',
    navInfo: 'Informations',
    aboutContact: 'À propos & Contact',
    activeSession: 'Poste & Base Locale',
    sevenDayCheckin: 'Vérification 7 Jours',
    syncOnline: 'Synchroniser en ligne',
    lockWorkstation: 'Verrouiller / Changer',
    clinicalDashboard: 'Tableau de bord clinique',
    newDocument: '+ Nouveau document',
    pendingSyncSub: 'En attente · LAN & Cloud',
    quickLaunchTitle: 'Formulaires cliniques rapides',
    quickLaunchSub: 'Formulaires hospitaliers les plus utilisés, prêts à prévisualiser ou remplir hors ligne',
    viewAllForms: 'Tous les formulaires',
    recentOfflineDocs: 'Documents hors ligne récents',
    deptDirectory: 'Répertoire des services',
    lanReadiness: 'Hub LAN Hors Ligne',
    offlineFormLibrary: 'Bibliothèque de formulaires hors ligne',
    savedOfflineDocs: 'Documents enregistrés hors ligne',
  },
};

function t(key) {
  return (I18N[currentLang] && I18N[currentLang][key]) || I18N.en[key] || key;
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

const PANELS = ['dashboard', 'forms', 'editor', 'drafts', 'setup', 'lan', 'sync', 'audit', 'about'];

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
  loadTemplates($('searchInput').value, $('deptFilter').value, false).catch(() => {});
  switchPanel(initialPanel || 'dashboard');
}

function showLoginGate() {
  $('workspaceView').classList.add('hidden');
  $('loginGateView').classList.remove('hidden');
  updateGateClock();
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
  if (upd.native && (upd.native.state === 'available' || upd.native.state === 'downloaded')) {
    installBtn.classList.remove('hidden');
    installBtn.textContent = upd.native.downloaded ? 'Restart to Install' : 'Download & Install';
  } else {
    installBtn.classList.add('hidden');
  }
}

function renderStatus(state) {
  bootState = state;
  const tplCount = Number(state.stats.templates || 0);
  const deptCount = Number(state.stats.departments || 0);
  const docCount = Number(state.stats.documents || 0);
  const pendingCount = Number(state.stats.pendingSync || 0);
  const engine = state.stats.storageEngine || 'SQLite (WAL)';

  if (state.language) {
    applyLanguage(state.language);
  }

  $('gateDbStatus').textContent = engine + ': Ready · ' + tplCount.toLocaleString() + ' Forms';
  $('gateCatalogMeta').textContent =
    tplCount.toLocaleString() + ' Clinical Forms · ' + deptCount + ' Departments · ' + engine + ' · LAN Ready';

  $('statTemplates').textContent = tplCount.toLocaleString();
  $('statDepts').textContent = String(deptCount);
  $('statDocs').textContent = docCount.toLocaleString();
  $('statEngine').textContent = engine;
  $('badgeFormsCount').textContent = tplCount.toLocaleString();
  $('badgeDraftsCount').textContent = String(docCount);

  $('dashKpiForms').textContent = tplCount.toLocaleString();
  $('dashKpiFormsSub').textContent = 'Bundled Forms · ' + deptCount + ' Departments';
  $('dashKpiDocs').textContent = docCount.toLocaleString();
  $('dashKpiDocsSub').textContent = 'Saved Offline · ' + engine;
  $('dashKpiPending').textContent = String(pendingCount);
  $('dashKpiGrace').textContent = state.syncGrace.accountVerified
    ? 'Verified'
    : state.syncGrace.daysRemaining + 'd';
  $('dashKpiGraceSub').textContent = state.syncGrace.accountVerified
    ? 'Account Verified · ' + state.license.status.replace(/_/g, ' ')
    : '7-Day Verification · ' + state.syncGrace.daysRemaining + 'd left';

  $('formsSubtitle').textContent =
    tplCount.toLocaleString() +
    ' bundled clinical forms across ' +
    deptCount +
    ' hospital departments · Works 100% offline (' +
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
      ? state.activeStaff.fullName + ' (' + state.activeStaff.staffId + ')'
      : 'Offline Workstation';

  $('wsGrace').textContent = state.syncGrace.message;
  $('wsDbInfo').textContent = actorText + ' · ' + tplCount.toLocaleString() + ' forms · ' + docCount + ' saved';
  $('dashActorSummary').textContent = 'Signed in: ' + actorText + ' · ' + engine;

  $('syncLicTitle').textContent = state.license.status.replace(/_/g, ' ');
  $('syncLicDesc').textContent = state.license.message;
  $('syncGraceTitle').textContent = state.syncGrace.accountVerified
    ? 'Verified Account'
    : state.syncGrace.daysRemaining + ' day(s) remaining';
  $('syncGraceDesc').textContent = state.syncGrace.message;
  $('syncDeviceInfo').textContent =
    'Device ID: ' + state.deviceFingerprint + ' · Engine: ' + engine + ' · File: ' + state.stats.dbPath;

  const lanText =
    state.lan.localIp + ':' + state.lan.syncPort + '  ·  Pairing Code: ' + (state.lan.pairingCode || '—');
  $('lanHostInfo').textContent = lanText;
  $('dashLanSummary').textContent = lanText;

  $('footerSyncState').textContent =
    engine + ' · ' + tplCount.toLocaleString() + ' forms · ' + docCount + ' saved document(s)';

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

  // Quick-Launch 6 Core Forms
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

  // Recent Offline Documents Table
  const recentWrap = $('dashRecentDocsWrap');
  recentWrap.textContent = '';
  const docs = summary.recentDocuments || [];
  if (!docs.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    const strong = document.createElement('strong');
    strong.textContent = 'No offline clinical documents saved yet';
    const p = document.createElement('span');
    p.textContent = 'Click "Edit" on any Quick-Launch form above to create and save your first local record.';
    empty.appendChild(strong);
    empty.appendChild(p);
    recentWrap.appendChild(empty);
  } else {
    const table = document.createElement('table');
    table.className = 'data-table';
    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    for (const h of ['Document', 'Patient / MRN', 'Dept', 'Status', 'Updated', 'Actions']) {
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
      tdStatus.textContent = d.status + ' · ' + d.sync_state;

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

  // Top Departments Directory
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
      $('searchInput').value = '';
      switchPanel('forms');
      loadTemplates('', dept.code, false);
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
  if (type === 'vitals_grid') return ['Time', 'BP (mmHg)', 'HR (bpm)', 'Temp (°C)', 'SpO2 (%)', 'RR'];
  if (type === 'lab_grid') return ['Test / Analyte', 'Result', 'Units', 'Reference Range', 'Flag'];
  if (type === 'medication_table') return ['Medication', 'Dose', 'Route', 'Frequency', 'Notes'];
  if (Array.isArray(field.columns) && field.columns.length) {
    return field.columns.map((c) => (typeof c === 'string' ? c : c.label || c.key || 'Column'));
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
    const table = document.createElement('table');
    table.className = 'table-editor';
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    for (const col of cols) {
      const th = document.createElement('th');
      th.textContent = col;
      htr.appendChild(th);
    }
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
        tbody.appendChild(tr);
      });
    };
    renderRows();
    table.appendChild(tbody);
    wrap.appendChild(table);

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

  const inp = document.createElement('input');
  inp.type = type === 'date' || type === 'time' || type === 'number' ? type : 'text';
  inp.placeholder =
    type === 'signature'
      ? field.placeholder || 'Type full clinician name & credential to sign'
      : field.placeholder || '';
  inp.value = val !== undefined && val !== null ? String(val) : '';
  inp.addEventListener('input', () => {
    formData[key] = inp.value;
  });
  return inp;
}

function renderA4Preview() {
  if (!activeEditor) return;
  const {template: tpl, formData, uid} = activeEditor;
  const sheet = $('a4PreviewSheet');
  sheet.textContent = '';

  const hospitalName =
    (bootState && bootState.onboarding && bootState.onboarding.hospitalName) ||
    'OPES CDMS Clinical Facility';
  const campusName =
    (bootState && bootState.onboarding && bootState.onboarding.campusName) ||
    'Offline Clinical Workstation';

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

  const meta = document.createElement('div');
  meta.className = 'a4-meta-right mono';
  for (const line of [
    tpl.code + ' · v' + tpl.current_version,
    'Dept: ' + tpl.department_code + ' · ' + (tpl.page_size || 'A4'),
    'Status: ' + ($('edStatus').value || 'DRAFT') + ' · ' + new Date().toLocaleDateString(),
  ]) {
    const div = document.createElement('div');
    div.textContent = line;
    meta.appendChild(div);
  }
  mast.appendChild(brand);
  mast.appendChild(meta);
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
          td.textContent = String(rawVal);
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

function setEditorMode(mode) {
  if (!activeEditor) return;
  activeEditor.mode = mode === 'preview' ? 'preview' : 'edit';
  const isPreview = activeEditor.mode === 'preview';
  $('modeEditBtn').classList.toggle('active', !isPreview);
  $('modePreviewBtn').classList.toggle('active', isPreview);
  $('editorEditPane').classList.toggle('hidden', isPreview);
  $('editorPreviewPane').classList.toggle('hidden', !isPreview);
  if (isPreview) renderA4Preview();
}

async function openFormEditor(templateCode, existingDoc, initialMode) {
  try {
    const tpl = await window.opesDesktop.getTemplate(templateCode);
    if (!tpl) {
      showNotice($('syncBanner'), 'Document template ' + templateCode + ' was not found in local database.', 'warn');
      return;
    }
    const formData = existingDoc && existingDoc.formData ? JSON.parse(JSON.stringify(existingDoc.formData)) : {};
    activeEditor = {
      uid: existingDoc ? existingDoc.uid : null,
      template: tpl,
      formData,
      mode: initialMode === 'preview' ? 'preview' : 'edit',
    };

    $('editorTitle').textContent = tpl.title;
    $('editorSub').textContent =
      tpl.code +
      ' · ' +
      tpl.department_code +
      ' · v' +
      tpl.current_version +
      (existingDoc ? ' · Saved Record ' + existingDoc.uid : ' · New Offline Document');

    $('edPatientName').value = existingDoc ? existingDoc.patient_name || '' : '';
    $('edPatientMrn').value = existingDoc ? existingDoc.patient_mrn || '' : '';
    $('edPatientDob').value = existingDoc ? existingDoc.patient_dob || '' : '';
    $('edEncounter').value = existingDoc ? existingDoc.encounter_number || '' : '';
    $('edStatus').value = existingDoc ? existingDoc.status || 'DRAFT' : 'DRAFT';
    $('editorSaveHint').textContent = existingDoc
      ? 'Editing saved record ' + existingDoc.uid + ' (v' + (existingDoc.version_number || 1) + ').'
      : 'Fill out fields and click Save Offline to persist in your local database.';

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
        const grp = document.createElement('div');
        const isWide = field.span === 2 || field.type === 'textarea' || isTableFieldType(field.type);
        grp.className = isWide ? 'field-group full' : 'field-group';
        const lbl = document.createElement('label');
        lbl.textContent = (field.label || field.key || 'Field') + (field.required ? ' *' : '');
        grp.appendChild(lbl);
        grp.appendChild(renderFieldControl(field, formData));
        grid.appendChild(grp);
      }
      box.appendChild(grid);
      root.appendChild(box);
    }

    switchPanel('editor');
    setEditorMode(activeEditor.mode);
    const scroller = document.querySelector('.main-scroll');
    if (scroller) scroller.scrollTop = 0;
  } catch (err) {
    showNotice($('syncBanner'), err.message || 'Unable to open clinical form.', 'err');
  }
}

async function saveActiveDocument() {
  if (!activeEditor) return;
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
    activeEditor.uid = saved.uid;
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
      'Saved locally at ' + new Date(saved.updatedAt).toLocaleTimeString() + ' · Record ' + saved.uid + ' (v' + saved.versionNumber + ')';

    if (activeEditor.mode === 'preview') renderA4Preview();

    const refreshed = await window.opesDesktop.getBootstrap();
    renderStatus(refreshed);
    showNotice(
      $('syncBanner'),
      'Saved offline document ' + saved.uid + ' (v' + saved.versionNumber + ') to local database.',
      'ok',
    );
  } catch (err) {
    showNotice($('syncBanner'), err.message || 'Unable to save document offline.', 'warn');
  }
}

async function loadTemplates(query, deptCode, append) {
  if (!append) {
    catalogOffset = 0;
  }
  const result = await window.opesDesktop.searchTemplates({
    query: query || '',
    departmentCode: deptCode || '',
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
      query || deptCode
        ? 'Try clearing your search or selecting "All departments".'
        : 'Click "Restore Bundled Forms" above to reload all 1,446 bundled forms.';
    empty.appendChild(strong);
    empty.appendChild(p);
    list.appendChild(empty);
    $('formsPaginationBar').classList.add('hidden');
    return;
  }

  for (const t of rows) {
    const row = document.createElement('div');
    row.className = 'row';

    const left = document.createElement('div');
    left.className = 'row-main';
    const title = document.createElement('div');
    title.className = 'row-title';
    title.textContent = t.title;
    const sub = document.createElement('div');
    sub.className = 'row-sub';
    sub.textContent =
      t.code +
      ' · ' +
      t.department_code +
      ' · ' +
      t.document_type +
      ' · v' +
      t.current_version +
      (t.category ? ' · ' + t.category : '');
    left.appendChild(title);
    left.appendChild(sub);

    const actions = document.createElement('div');
    actions.className = 'row-actions';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'btn-sm';
    prevBtn.textContent = 'Preview';
    prevBtn.addEventListener('click', () => openFormEditor(t.code, null, 'preview'));

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-sm btn-sm-primary';
    editBtn.textContent = 'Edit Form';
    editBtn.addEventListener('click', () => openFormEditor(t.code, null, 'edit'));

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
  const docs = await window.opesDesktop.listLocalDocuments();
  const list = $('draftList');
  list.textContent = '';

  if (!docs.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    const strong = document.createElement('strong');
    strong.textContent = 'No saved offline documents yet';
    const p = document.createElement('span');
    p.textContent =
      'Open any form from the Dashboard or Form Library, fill in clinical details, and click "Save Offline".';
    empty.appendChild(strong);
    empty.appendChild(p);
    list.appendChild(empty);
    return;
  }

  for (const d of docs) {
    const row = document.createElement('div');
    row.className = 'row';

    const left = document.createElement('div');
    left.className = 'row-main';
    const title = document.createElement('div');
    title.className = 'row-title';
    title.textContent = d.title + (d.patient_name ? ' — ' + d.patient_name : '');
    const sub = document.createElement('div');
    sub.className = 'row-sub';
    const updatedLabel = d.updated_at ? new Date(d.updated_at).toLocaleString() : '';
    sub.textContent =
      d.uid +
      ' · ' +
      d.template_code +
      (d.patient_mrn ? ' · MRN ' + d.patient_mrn : '') +
      ' · ' +
      d.status +
      ' · v' +
      (d.version_number || 1) +
      ' · ' +
      d.sync_state +
      (updatedLabel ? ' · ' + updatedLabel : '');
    left.appendChild(title);
    left.appendChild(sub);

    const actions = document.createElement('div');
    actions.className = 'row-actions';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'btn-sm';
    prevBtn.textContent = 'Preview';
    prevBtn.addEventListener('click', async () => {
      const fullDoc = await window.opesDesktop.getLocalDocument(d.uid);
      if (fullDoc) await openFormEditor(fullDoc.template_code, fullDoc, 'preview');
    });

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-sm btn-sm-primary';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', async () => {
      const fullDoc = await window.opesDesktop.getLocalDocument(d.uid);
      if (fullDoc) await openFormEditor(fullDoc.template_code, fullDoc, 'edit');
    });

    const expBtn = document.createElement('button');
    expBtn.type = 'button';
    expBtn.className = 'btn-sm';
    expBtn.textContent = 'Export JSON';
    expBtn.addEventListener('click', async () => {
      try {
        const res = await window.opesDesktop.exportDocumentJson(d.uid);
        if (!res.canceled) showNotice($('syncBanner'), 'Exported clinical document to ' + res.filePath, 'ok');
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
    actions.appendChild(expBtn);
    actions.appendChild(delBtn);

    row.appendChild(left);
    row.appendChild(actions);
    list.appendChild(row);
  }
}

async function loadStaffList() {
  const staff = await window.opesDesktop.listLocalStaff();
  const wrap = $('setupStaffList');
  wrap.textContent = '';
  if (!staff || !staff.length) {
    const p = document.createElement('div');
    p.className = 'row-sub';
    p.textContent = 'No local Staff PIN accounts created yet. Add one above to sign in offline with Staff ID & PIN.';
    wrap.appendChild(p);
    return;
  }
  const table = document.createElement('table');
  table.className = 'data-table';
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  for (const h of ['Staff ID', 'Full Name', 'Role', 'Last Offline Sign-In']) {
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
    c1.textContent = s.staff_id;
    const c2 = document.createElement('td');
    c2.textContent = s.full_name;
    const c3 = document.createElement('td');
    c3.textContent = s.role;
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
    btn.textContent = 'Sync Offline';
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
          'Synced over LAN with ' + out.peer + ' — pushed ' + out.pushed + ', pulled ' + out.pulled + '.',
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
        (err && err.message ? err.message : 'Invalid Staff ID or PIN.') +
          ' Click "Create a local Staff PIN" if this is your first time.',
        'warn',
      );
    }
  });

  $('gateCreatePinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await window.opesDesktop.createLocalStaffPin({
        staffId: $('newStaffId').value,
        fullName: $('newStaffName').value,
        role: $('newStaffRole').value,
        pin: $('newStaffPin').value,
      });
      $('newStaffPin').value = '';
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      enterWorkspace('dashboard');
      showNotice($('syncBanner'), 'Local Staff PIN created and saved securely in your offline database.', 'ok');
    } catch (err) {
      showNotice($('gateNotice'), err.message || 'Unable to create local PIN.', 'warn');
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
      showNotice($('gateNotice'), err.message || 'Unable to connect online. Use Offline PIN or Open Offline Workspace.', 'warn');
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

  // Sidebar navigation
  $('tabDashboardBtn').addEventListener('click', () => switchPanel('dashboard'));
  $('tabFormsBtn').addEventListener('click', () => switchPanel('forms'));
  $('tabDraftsBtn').addEventListener('click', () => switchPanel('drafts'));
  $('tabSetupBtn').addEventListener('click', () => switchPanel('setup'));
  $('tabLanBtn').addEventListener('click', () => switchPanel('lan'));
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
  $('dashViewAllFormsBtn').addEventListener('click', () => switchPanel('forms'));
  $('dashViewAllDraftsBtn').addEventListener('click', () => switchPanel('drafts'));
  $('dashOpenLanBtn').addEventListener('click', () => switchPanel('lan'));
  $('dashOpenAuditBtn').addEventListener('click', () => switchPanel('audit'));

  $('dashSearchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      $('searchInput').value = $('dashSearchInput').value;
      $('deptFilter').value = '';
      switchPanel('forms');
      loadTemplates($('searchInput').value, '', false);
    }
  });

  // Drafts & Peers
  $('draftsNewBtn').addEventListener('click', () => switchPanel('forms'));
  $('refreshDraftsBtn').addEventListener('click', () => loadDrafts());
  $('refreshPeersBtn').addEventListener('click', () => refreshPeers());

  // Audit & Backup
  $('refreshAuditBtn').addEventListener('click', () => loadAuditTrail());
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
      await loadTemplates('', '', false);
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
    loadTemplates($('searchInput').value, $('deptFilter').value, true).catch(() => {});
  });

  // Editor & Preview controls
  $('editorBackBtn').addEventListener('click', () => switchPanel('forms'));
  $('modeEditBtn').addEventListener('click', () => setEditorMode('edit'));
  $('modePreviewBtn').addEventListener('click', () => setEditorMode('preview'));
  $('editorPreviewBottomBtn').addEventListener('click', () => {
    setEditorMode('preview');
    const scroller = document.querySelector('.main-scroll');
    if (scroller) scroller.scrollTop = 0;
  });
  $('editorSaveBtn').addEventListener('click', saveActiveDocument);
  $('editorSaveBottomBtn').addEventListener('click', saveActiveDocument);

  $('editorPrintBtn').addEventListener('click', async () => {
    if (activeEditor) {
      renderA4Preview();
      setEditorMode('preview');
    }
    await window.opesDesktop.printView();
  });

  $('editorPdfBtn').addEventListener('click', async () => {
    if (!activeEditor) return;
    try {
      renderA4Preview();
      setEditorMode('preview');
      const res = await window.opesDesktop.exportDocumentPdf({
        uid: activeEditor.uid || '',
        filename: (activeEditor.template.code || 'OPES-Document') + '.pdf',
      });
      if (!res.canceled) showNotice($('syncBanner'), 'Exported A4 PDF to ' + res.filePath, 'ok');
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'PDF export failed.', 'warn');
    }
  });

  $('editorJsonBtn').addEventListener('click', async () => {
    if (!activeEditor) return;
    if (!activeEditor.uid) {
      await saveActiveDocument();
      if (!activeEditor.uid) return;
    }
    try {
      const res = await window.opesDesktop.exportDocumentJson(activeEditor.uid);
      if (!res.canceled) showNotice($('syncBanner'), 'Exported JSON record to ' + res.filePath, 'ok');
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'JSON export failed.', 'warn');
    }
  });

  // Facility setup & Staff PIN management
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
      showNotice($('syncBanner'), 'Facility profile saved locally and applied to A4 clinical headers.', 'ok');
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Unable to save facility profile.', 'warn');
    }
  });

  $('setupStaffPinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const created = await window.opesDesktop.createLocalStaffPin({
        staffId: $('setupStaffId').value,
        fullName: $('setupStaffName').value,
        role: 'Clinician',
        pin: $('setupStaffPin').value,
      });
      $('setupStaffId').value = '';
      $('setupStaffName').value = '';
      $('setupStaffPin').value = '';
      await loadStaffList();
      const refreshed = await window.opesDesktop.getBootstrap();
      renderStatus(refreshed);
      showNotice($('syncBanner'), 'Saved offline Staff PIN for ' + created.fullName + ' (' + created.staffId + ').', 'ok');
    } catch (err) {
      showNotice($('syncBanner'), err.message || 'Unable to save local Staff PIN.', 'warn');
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

  // LAN manual pairing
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
        'Paired & synced over LAN with ' + out.peer + ' — pushed ' + out.pushed + ', pulled ' + out.pulled + '.',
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
      showNotice(
        $('syncBanner'),
        'Verified & synced with ' +
          out.syncEndpoint +
          ' — pushed ' +
          out.pushedCount +
          ', pulled ' +
          out.pulledDocumentCount +
          '.',
        'ok',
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
          'App is up to date (v' + res.currentVersion + '). Newer forms are available (' + res.serverTemplateCount + ' vs ' + res.localTemplateCount + ' local).';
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
      await loadTemplates($('searchInput').value, $('deptFilter').value, false);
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

  $('autoUpdateToggle').addEventListener('change', async (e) => {
    const next = await window.opesDesktop.setAutoUpdate(e.target.checked);
    renderUpdateState(next);
  });

  // Search & Department filter
  let searchTimer;
  $('searchInput').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      loadTemplates($('searchInput').value, $('deptFilter').value, false).catch(() => {});
    }, 140);
  });
  $('deptFilter').addEventListener('change', () => {
    loadTemplates($('searchInput').value, $('deptFilter').value, false).catch(() => {});
  });
}

async function boot() {
  wireEventListeners();
  updateGateClock();
  setInterval(updateGateClock, 30_000);

  if (!window.opesDesktop || typeof window.opesDesktop.getBootstrap !== 'function') {
    showNotice(
      $('gateNotice'),
      'Desktop bridge failed to initialize (window.opesDesktop missing). Please reinstall OPES CDMS Desktop v1.0.3.',
      'warn',
    );
    return;
  }

  try {
    if (typeof window.opesDesktop.onUpdateStatus === 'function') {
      window.opesDesktop.onUpdateStatus((state) => renderUpdateState(state));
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
