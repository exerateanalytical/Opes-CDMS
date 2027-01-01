/**
 * OPES CDMS Desktop v1.2.0 — Offline Clinical Operations, Role Focus,
 * Live Form Search, Dashboard Categorized Templates, Cashier Shift Closeout,
 * Pharmacy Dispensing & Stock Deduction, Lab Reference-Range Flags, and LAN Ward Alerts.
 *
 * Strict CSP safe: zero inline styles, zero innerHTML with untrusted text.
 */
'use strict';

(function () {
  const $ = (id) => document.getElementById(id);

  let hostApi = null;
  let roleFocusEnabled = false;
  let activePatientMrn = '';
  let activeShiftId = '';
  let activeLanChannel = 'ALL';
  let activeUrgentAlertId = '';
  let activeLabPresetAnalytes = [];
  let formsAjaxTimer = null;
  let formsAjaxHits = [];
  let formsAjaxActiveIdx = -1;
  let dashCatMode = 'category';
  let dashSelectedCat = '';
  let patDupTimer = null;

  const ROLE_NAV_MAP = {
    FINANCE: ['tabDashboardBtn', 'tabReceiptsBtn', 'tabPatientsBtn', 'tabFormsBtn', 'tabLanchatBtn', 'tabSharedBtn', 'tabLanBtn'],
    CASHIER: ['tabDashboardBtn', 'tabReceiptsBtn', 'tabPatientsBtn', 'tabFormsBtn', 'tabLanchatBtn', 'tabSharedBtn', 'tabLanBtn'],
    PHARMACY: ['tabDashboardBtn', 'tabPharmacyBtn', 'tabPatientsBtn', 'tabFormsBtn', 'tabLanchatBtn', 'tabSharedBtn', 'tabLanBtn'],
    PHARMACIST: ['tabDashboardBtn', 'tabPharmacyBtn', 'tabPatientsBtn', 'tabFormsBtn', 'tabLanchatBtn', 'tabSharedBtn', 'tabLanBtn'],
    LABORATORY: ['tabDashboardBtn', 'tabLabBtn', 'tabPatientsBtn', 'tabFormsBtn', 'tabLanchatBtn', 'tabSharedBtn', 'tabLanBtn'],
    LAB_TECH: ['tabDashboardBtn', 'tabLabBtn', 'tabPatientsBtn', 'tabFormsBtn', 'tabLanchatBtn', 'tabSharedBtn', 'tabLanBtn'],
    NURSE: ['tabDashboardBtn', 'tabPatientsBtn', 'tabFormsBtn', 'tabDraftsBtn', 'tabPharmacyBtn', 'tabLabBtn', 'tabLanchatBtn', 'tabSharedBtn', 'tabLanBtn'],
    PHYSICIAN: ['tabDashboardBtn', 'tabPatientsBtn', 'tabFormsBtn', 'tabDraftsBtn', 'tabPharmacyBtn', 'tabLabBtn', 'tabLanchatBtn', 'tabSharedBtn', 'tabLanBtn'],
    DIRECTOR: ['tabDashboardBtn', 'tabPatientsBtn', 'tabReceiptsBtn', 'tabPharmacyBtn', 'tabLabBtn', 'tabLanchatBtn', 'tabFormsBtn', 'tabSharedBtn', 'tabLanBtn', 'tabBrandingBtn', 'tabReportsBtn'],
    IT_ADMIN: ['tabDashboardBtn', 'tabPatientsBtn', 'tabReceiptsBtn', 'tabPharmacyBtn', 'tabLabBtn', 'tabLanchatBtn', 'tabFormsBtn', 'tabSharedBtn', 'tabBrandingBtn', 'tabLanBtn', 'tabSetupBtn', 'tabSyncBtn', 'tabAuditBtn'],
  };

  const ALL_NAV_IDS = [
    'tabDashboardBtn',
    'tabPatientsBtn',
    'tabFormsBtn',
    'tabDraftsBtn',
    'tabReceiptsBtn',
    'tabPharmacyBtn',
    'tabLabBtn',
    'tabLanchatBtn',
    'tabReportsBtn',
    'tabStudioBtn',
    'tabAiBtn',
    'tabSharedBtn',
    'tabLanBtn',
    'tabBrandingBtn',
    'tabSetupBtn',
    'tabSyncBtn',
    'tabAuditBtn',
    'tabAboutBtn',
  ];

  const LAB_PANEL_PRESETS = {
    CBC: [
      {name: 'Hemoglobin (Hb)', value: '', unit: 'g/dL', refLow: '12.0', refHigh: '16.5', critLow: '7.0', critHigh: '20.0'},
      {name: 'White Blood Cells (WBC)', value: '', unit: '10^9/L', refLow: '4.0', refHigh: '11.0', critLow: '2.0', critHigh: '30.0'},
      {name: 'Platelets', value: '', unit: '10^9/L', refLow: '150', refHigh: '450', critLow: '50', critHigh: '1000'},
      {name: 'Hematocrit (HCT)', value: '', unit: '%', refLow: '36', refHigh: '50', critLow: '20', critHigh: '60'},
    ],
    MALARIA: [
      {name: 'Malaria RDT (P. falciparum)', value: '', unit: 'Qual', refLow: '', refHigh: '', critLow: '', critHigh: ''},
      {name: 'Thick Blood Film Parasitemia', value: '', unit: 'p/µL', refLow: '0', refHigh: '0', critLow: '', critHigh: '100000'},
      {name: 'Random Blood Glucose', value: '', unit: 'mg/dL', refLow: '70', refHigh: '140', critLow: '50', critHigh: '400'},
    ],
    METABOLIC: [
      {name: 'Fasting Blood Glucose', value: '', unit: 'mg/dL', refLow: '70', refHigh: '100', critLow: '50', critHigh: '400'},
      {name: 'Serum Creatinine', value: '', unit: 'mg/dL', refLow: '0.6', refHigh: '1.3', critLow: '', critHigh: '5.0'},
      {name: 'Serum Potassium (K+)', value: '', unit: 'mmol/L', refLow: '3.5', refHigh: '5.1', critLow: '2.8', critHigh: '6.2'},
      {name: 'Serum Sodium (Na+)', value: '', unit: 'mmol/L', refLow: '136', refHigh: '145', critLow: '120', critHigh: '160'},
    ],
    LIVER: [
      {name: 'ALT (SGPT)', value: '', unit: 'U/L', refLow: '7', refHigh: '56', critLow: '', critHigh: '500'},
      {name: 'AST (SGOT)', value: '', unit: 'U/L', refLow: '10', refHigh: '40', critLow: '', critHigh: '500'},
      {name: 'Total Bilirubin', value: '', unit: 'mg/dL', refLow: '0.2', refHigh: '1.2', critLow: '', critHigh: '15.0'},
    ],
  };

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function fmtNum(n) {
    return Number(n || 0).toLocaleString();
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString([], {month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit'});
    } catch {
      return String(iso).slice(0, 16);
    }
  }

  function resolveRoleKey() {
    const state = hostApi && hostApi.getBootState ? hostApi.getBootState() : null;
    const raw = String((state && state.activeStaff && state.activeStaff.role) || '').toUpperCase();
    if (raw.includes('CASH') || raw.includes('FIN') || raw.includes('BILL')) return 'CASHIER';
    if (raw.includes('PHARM')) return 'PHARMACIST';
    if (raw.includes('LAB') || raw.includes('PATH')) return 'LABORATORY';
    if (raw.includes('NURS') || raw.includes('MIDWIF')) return 'NURSE';
    if (raw.includes('PHYS') || raw.includes('DOC') || raw.includes('SURG')) return 'PHYSICIAN';
    if (raw.includes('DIR') || raw.includes('CHIEF') || raw.includes('CEO')) return 'DIRECTOR';
    if (raw.includes('ADMIN') || raw.includes('IT')) return 'IT_ADMIN';
    return 'PHYSICIAN';
  }

  // ─── 1. Role-Focused Desktop Sidebar Filter ────────────────────────────────
  function applyRoleSidebarFocus() {
    const roleKey = resolveRoleKey();
    const allowed = new Set(ROLE_NAV_MAP[roleKey] || ROLE_NAV_MAP.PHYSICIAN);
    for (const id of ALL_NAV_IDS) {
      const btn = $(id);
      if (!btn) continue;
      if (!roleFocusEnabled) {
        btn.classList.remove('nav-role-hidden');
      } else {
        btn.classList.toggle('nav-role-hidden', !allowed.has(id));
      }
    }
    const toggleBtn = $('sideRoleFocusBtn');
    if (toggleBtn) {
      toggleBtn.textContent = roleFocusEnabled
        ? `Role Focus (${roleKey}) · Show All`
        : 'Showing All Modules · Focus Role';
    }
  }

  // ─── 2. Live Debounced Forms Library Instant Search Dropdown ───────────────
  function closeFormsAjaxDropdown() {
    const dd = $('formsAjaxDropdown');
    if (dd) dd.classList.add('hidden');
    formsAjaxActiveIdx = -1;
  }

  function renderFormsAjaxDropdown(query) {
    const dd = $('formsAjaxDropdown');
    if (!dd) return;
    dd.textContent = '';
    if (!query || !query.trim()) {
      dd.classList.add('hidden');
      return;
    }
    const head = el('div', 'ajax-dd-head');
    head.appendChild(el('span', '', `${formsAjaxHits.length} instant matches for "${query.trim()}"`));
    head.appendChild(el('span', 'mono', '↑↓ Enter · Esc'));
    dd.appendChild(head);

    if (formsAjaxHits.length === 0) {
      dd.appendChild(el('div', 'ajax-dd-empty', 'No matching clinical forms found.'));
      dd.classList.remove('hidden');
      return;
    }

    const list = el('div', 'ajax-dd-list');
    formsAjaxHits.forEach((tpl, idx) => {
      const row = el('div', `ajax-dd-row${idx === formsAjaxActiveIdx ? ' active' : ''}`);
      const left = el('div', 'ajax-dd-info');
      left.appendChild(el('div', 'ajax-dd-title', tpl.title || tpl.code));
      left.appendChild(
        el(
          'div',
          'ajax-dd-meta mono',
          `${tpl.code} · ${tpl.department_code || 'GEN'} · ${tpl.category || tpl.document_type || 'FORM'}`,
        ),
      );
      left.addEventListener('click', () => {
        closeFormsAjaxDropdown();
        if (hostApi) hostApi.openEditor(tpl.code, null, 'edit');
      });

      const actions = el('div', 'ajax-dd-actions');
      const fillBtn = el('button', 'btn-sm btn-sm-primary', 'Fill');
      fillBtn.type = 'button';
      fillBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeFormsAjaxDropdown();
        if (hostApi) hostApi.openEditor(tpl.code, null, 'edit');
      });
      const prevBtn = el('button', 'btn-sm', 'Preview');
      prevBtn.type = 'button';
      prevBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeFormsAjaxDropdown();
        if (hostApi) hostApi.openEditor(tpl.code, null, 'preview');
      });
      actions.appendChild(fillBtn);
      actions.appendChild(prevBtn);

      row.appendChild(left);
      row.appendChild(actions);
      list.appendChild(row);
    });
    dd.appendChild(list);
    dd.classList.remove('hidden');
  }

  function bindFormsAjaxSearch() {
    const input = $('searchInput');
    const dd = $('formsAjaxDropdown');
    if (!input || !dd) return;

    input.addEventListener('input', () => {
      const q = input.value.trim();
      if (formsAjaxTimer) clearTimeout(formsAjaxTimer);
      if (!q) {
        formsAjaxHits = [];
        closeFormsAjaxDropdown();
        return;
      }
      formsAjaxTimer = setTimeout(async () => {
        try {
          const dept = ($('deptFilter') && $('deptFilter').value) || '';
          const docType = ($('docTypeFilter') && $('docTypeFilter').value) || '';
          const res = await window.opesDesktop.searchTemplates({
            query: q,
            departmentCode: dept,
            documentType: docType,
            limit: 10,
          });
          formsAjaxHits = Array.isArray(res) ? res : (res && res.items) || [];
          formsAjaxActiveIdx = formsAjaxHits.length ? 0 : -1;
          renderFormsAjaxDropdown(q);
        } catch {
          closeFormsAjaxDropdown();
        }
      }, 150);
    });

    input.addEventListener('keydown', (e) => {
      if (dd.classList.contains('hidden')) return;
      if (e.key === 'Escape') {
        closeFormsAjaxDropdown();
      } else if (e.key === 'ArrowDown' && formsAjaxHits.length) {
        e.preventDefault();
        formsAjaxActiveIdx = (formsAjaxActiveIdx + 1) % formsAjaxHits.length;
        renderFormsAjaxDropdown(input.value);
      } else if (e.key === 'ArrowUp' && formsAjaxHits.length) {
        e.preventDefault();
        formsAjaxActiveIdx = formsAjaxActiveIdx <= 0 ? formsAjaxHits.length - 1 : formsAjaxActiveIdx - 1;
        renderFormsAjaxDropdown(input.value);
      } else if (e.key === 'Enter' && formsAjaxActiveIdx >= 0 && formsAjaxHits[formsAjaxActiveIdx]) {
        e.preventDefault();
        const picked = formsAjaxHits[formsAjaxActiveIdx];
        closeFormsAjaxDropdown();
        if (hostApi) hostApi.openEditor(picked.code, null, 'edit');
      }
    });

    document.addEventListener('mousedown', (ev) => {
      if (!dd.contains(ev.target) && ev.target !== input) {
        closeFormsAjaxDropdown();
      }
    });
  }

  // ─── 3. Dashboard Categorized Template Explorer ────────────────────────────
  async function loadDashboardCategoryExplorer() {
    const grid = $('dashCategoryGrid');
    const resultsWrap = $('dashCategoryResults');
    if (!grid) return;
    grid.textContent = '';
    if (resultsWrap) resultsWrap.textContent = '';

    const res = await window.opesDesktop.searchTemplates({query: '', limit: 600});
    const allTemplates = Array.isArray(res) ? res : (res && res.items) || [];
    const depts = await window.opesDesktop.listDepartments();

    let groups = [];
    if (dashCatMode === 'department') {
      const counts = new Map();
      for (const t of allTemplates) {
        const k = t.department_code || 'GEN';
        counts.set(k, (counts.get(k) || 0) + 1);
      }
      groups = (depts || [])
        .map((d) => ({key: d.code, label: d.name || d.code, count: d.template_count || counts.get(d.code) || 0}))
        .sort((a, b) => b.count - a.count);
    } else if (dashCatMode === 'type') {
      const counts = new Map();
      for (const t of allTemplates) {
        const k = t.document_type || 'FORM';
        counts.set(k, (counts.get(k) || 0) + 1);
      }
      groups = Array.from(counts.entries())
        .map(([k, count]) => ({key: k, label: k, count}))
        .sort((a, b) => b.count - a.count);
    } else {
      const counts = new Map();
      for (const t of allTemplates) {
        const k = (t.category || t.document_type || 'Clinical Forms').trim();
        counts.set(k, (counts.get(k) || 0) + 1);
      }
      groups = Array.from(counts.entries())
        .map(([k, count]) => ({key: k, label: k, count}))
        .sort((a, b) => b.count - a.count);
    }

    groups.slice(0, 20).forEach((g) => {
      const btn = el('button', `dash-cat-card${dashSelectedCat === g.key ? ' active' : ''}`);
      btn.type = 'button';
      btn.appendChild(el('span', 'dash-cat-label', g.label));
      btn.appendChild(el('span', 'dash-cat-count mono', String(g.count)));
      btn.addEventListener('click', () => {
        dashSelectedCat = g.key;
        renderDashboardCategoryForms(allTemplates, g.key);
        Array.from(grid.children).forEach((c) => c.classList.remove('active'));
        btn.classList.add('active');
      });
      grid.appendChild(btn);
    });
  }

  function renderDashboardCategoryForms(allTemplates, key) {
    const wrap = $('dashCategoryResults');
    if (!wrap) return;
    wrap.textContent = '';
    const matched = allTemplates
      .filter((t) => {
        if (dashCatMode === 'department') return t.department_code === key;
        if (dashCatMode === 'type') return (t.document_type || 'FORM') === key;
        return (t.category || t.document_type || 'Clinical Forms').trim() === key;
      })
      .slice(0, 15);

    const header = el('div', 'flex-between mb-8');
    header.appendChild(el('strong', '', `Forms in "${key}" (${matched.length} shown)`));
    const openLibBtn = el('button', 'btn-sm', 'Open in Form Library →');
    openLibBtn.type = 'button';
    openLibBtn.addEventListener('click', () => {
      if (dashCatMode === 'department' && $('deptFilter')) {
        $('deptFilter').value = key;
        $('deptFilter').dispatchEvent(new Event('change'));
      } else if (dashCatMode === 'type' && $('docTypeFilter')) {
        $('docTypeFilter').value = key;
        $('docTypeFilter').dispatchEvent(new Event('change'));
      } else if ($('searchInput')) {
        $('searchInput').value = key;
        $('searchInput').dispatchEvent(new Event('input'));
      }
      if (hostApi) hostApi.switchPanel('forms');
    });
    header.appendChild(openLibBtn);
    wrap.appendChild(header);

    const list = el('div', 'dash-cat-forms-grid');
    matched.forEach((tpl) => {
      const card = el('div', 'dash-cat-form-item');
      const info = el('div', 'min-w-0');
      info.appendChild(el('div', 'dash-cat-form-title', tpl.title || tpl.code));
      info.appendChild(el('div', 'row-sub mono', `${tpl.code} · ${tpl.department_code || 'GEN'}`));
      const btns = el('div', 'toolbar-controls');
      const fill = el('button', 'btn-sm btn-sm-primary', 'Fill');
      fill.type = 'button';
      fill.addEventListener('click', () => hostApi && hostApi.openEditor(tpl.code, null, 'edit'));
      const prev = el('button', 'btn-sm', 'Preview');
      prev.type = 'button';
      prev.addEventListener('click', () => hostApi && hostApi.openEditor(tpl.code, null, 'preview'));
      btns.appendChild(fill);
      btns.appendChild(prev);
      card.appendChild(info);
      card.appendChild(btns);
      list.appendChild(card);
    });
    wrap.appendChild(list);
  }

  // ─── 4. Offline Patient Directory, Duplicate Check & Bidirectional Sync ────
  function renderOpsConflicts(conflicts) {
    const box = $('opsConflictsBox');
    const list = $('opsConflictsList');
    if (!box || !list) return;
    list.textContent = '';
    const rows = Array.isArray(conflicts) ? conflicts : [];
    box.classList.toggle('hidden', rows.length === 0);
    rows.forEach((c) => {
      const row = el('div', 'ops-conflict-row');
      const info = el('div', 'min-w-0');
      info.appendChild(el('strong', '', `${c.entityType}: ${c.label || c.key}`));
      info.appendChild(el('div', 'row-sub mt-6', `Local: ${c.localSummary || '—'}`));
      info.appendChild(el('div', 'row-sub', `Web Server: ${c.serverSummary || '—'}`));
      const btns = el('div', 'toolbar-controls');
      const keepBtn = el('button', 'btn-sm btn-sm-primary', 'Keep Local');
      keepBtn.type = 'button';
      keepBtn.addEventListener('click', () => {
        runClinicalOpsSync([{entityType: c.entityType, key: c.key, choice: 'KEEP_LOCAL'}]).catch(() => {});
      });
      const srvBtn = el('button', 'btn-sm', 'Accept Server');
      srvBtn.type = 'button';
      srvBtn.addEventListener('click', () => {
        runClinicalOpsSync([{entityType: c.entityType, key: c.key, choice: 'ACCEPT_SERVER'}]).catch(() => {});
      });
      btns.appendChild(keepBtn);
      btns.appendChild(srvBtn);
      row.appendChild(info);
      row.appendChild(btns);
      list.appendChild(row);
    });
  }

  async function runClinicalOpsSync(resolutions = []) {
    const btnA = $('opsSyncNowBtn');
    const btnB = $('syncOpsCloudBtn');
    if (btnA) btnA.disabled = true;
    if (btnB) btnB.disabled = true;
    try {
      const res = await window.opesDesktop.syncClinicalOps({resolutions});
      renderOpsConflicts(res.conflicts || []);
      const p = res.pushed || {};
      const a = res.applied || {};
      if (hostApi) {
        const msg =
          `Bidirectional Sync complete · Pushed (${p.patients || 0} patients, ${p.shifts || 0} shifts, ${p.pharmacy || 0} meds, ${p.labs || 0} labs) · ` +
          `Pulled (${a.patients || 0} patients, ${a.shifts || 0} shifts, ${a.pharmacy || 0} meds, ${a.labs || 0} labs)` +
          (res.conflictCount ? ` · ${res.conflictCount} conflict(s) need resolution` : '');
        hostApi.notify(msg, res.conflictCount ? 'warn' : 'ok');
      }
      await Promise.all([
        loadPatientsPanel().catch(() => {}),
        loadCashierShiftsPanel().catch(() => {}),
        loadPharmacyPanel().catch(() => {}),
        loadLabPanel().catch(() => {}),
      ]);
    } catch (err) {
      if (hostApi) hostApi.notify((err && err.message) || 'Unable to sync clinical operations with Web.', 'err');
    } finally {
      if (btnA) btnA.disabled = false;
      if (btnB) btnB.disabled = false;
    }
  }

  function renderLocalDuplicateMatches(matches) {
    const box = $('patDuplicateAlert');
    if (!box) return;
    box.textContent = '';
    if (!matches || matches.length === 0) {
      box.classList.add('hidden');
      return;
    }
    box.appendChild(el('strong', '', `Possible Duplicate Patient Detected (${matches.length})`));
    matches.forEach((m) => {
      const row = el('div', 'ops-dup-row');
      const left = el('div', 'min-w-0');
      left.appendChild(el('div', '', `${m.fullName} (${m.mrn}) · ${m.score}% match`));
      left.appendChild(el('div', 'row-sub', (m.reasons || []).join(' · ')));
      const openBtn = el('button', 'btn-sm', 'Open Chart');
      openBtn.type = 'button';
      openBtn.addEventListener('click', () => {
        activePatientMrn = m.mrn;
        box.classList.add('hidden');
        loadPatientTimeline(m.mrn).catch(() => {});
        loadPatientsPanel().catch(() => {});
      });
      row.appendChild(left);
      row.appendChild(openBtn);
      box.appendChild(row);
    });
    box.classList.remove('hidden');
  }

  function scheduleLocalDuplicateCheck() {
    if (patDupTimer) clearTimeout(patDupTimer);
    patDupTimer = setTimeout(async () => {
      try {
        const mrn = ($('patMrnInput') && $('patMrnInput').value) || '';
        const fullName = ($('patFullNameInput') && $('patFullNameInput').value) || '';
        const dateOfBirth = ($('patDobInput') && $('patDobInput').value) || '';
        const phone = ($('patPhoneInput') && $('patPhoneInput').value) || '';
        if (!mrn.trim() && fullName.trim().length < 3 && phone.replace(/\D+/g, '').length < 7) {
          renderLocalDuplicateMatches([]);
          return;
        }
        const matches = await window.opesDesktop.checkDuplicatePatients({mrn, fullName, dateOfBirth, phone});
        renderLocalDuplicateMatches(matches);
      } catch {
        renderLocalDuplicateMatches([]);
      }
    }, 220);
  }

  async function loadPatientsPanel() {
    const q = ($('patientSearchInput') && $('patientSearchInput').value) || '';
    const listEl = $('patientsListWrap');
    if (!listEl) return;
    const [rows, conflicts] = await Promise.all([
      window.opesDesktop.listOfflinePatients(q),
      window.opesDesktop.listOpsSyncConflicts().catch(() => []),
    ]);
    renderOpsConflicts(conflicts);
    if ($('badgePatientsCount')) $('badgePatientsCount').textContent = String((rows || []).length);
    listEl.textContent = '';

    if (!rows || rows.length === 0) {
      listEl.appendChild(el('div', 'empty-state', 'No offline patients registered yet. Add a patient on the left to build their longitudinal chart.'));
      return;
    }

    rows.forEach((p) => {
      const card = el('div', `ops-list-card${activePatientMrn === p.mrn ? ' active' : ''}`);
      const head = el('div', 'flex-between');
      head.appendChild(el('strong', '', p.fullName));
      head.appendChild(el('span', 'status-tag mono', p.mrn));
      card.appendChild(head);
      card.appendChild(
        el(
          'div',
          'row-sub mt-6',
          `${p.sex || '—'} · DOB: ${p.dateOfBirth || '—'} · Blood: ${p.bloodGroup || '—'}${p.wardUnit ? ` · ${p.wardUnit}` : ''}`,
        ),
      );
      if (p.allergies) {
        card.appendChild(el('div', 'ops-allergy-note mt-6', `Allergies: ${p.allergies}`));
      }
      card.addEventListener('click', () => {
        activePatientMrn = p.mrn;
        loadPatientTimeline(p.mrn).catch(() => {});
        loadPatientsPanel().catch(() => {});
      });
      listEl.appendChild(card);
    });
  }

  async function loadPatientTimeline(mrn) {
    const wrap = $('patientTimelineWrap');
    const titleEl = $('patientTimelineTitle');
    const subEl = $('patientTimelineSub');
    const newFormBtn = $('patientNewFormBtn');
    if (!wrap) return;
    const data = await window.opesDesktop.getPatientTimeline(mrn);
    const p = data && data.patient;
    const events = (data && data.events) || [];

    if (titleEl) titleEl.textContent = p ? `${p.fullName} (${p.mrn})` : 'Select a patient';
    if (subEl) {
      subEl.textContent = p
        ? `DOB: ${p.dateOfBirth || '—'} · Sex: ${p.sex || '—'} · Blood: ${p.bloodGroup || '—'} · Allergies: ${p.allergies || 'None recorded'}`
        : 'Click any registered patient to inspect all saved forms, labs, prescriptions, and billing entries.';
    }
    if (newFormBtn) {
      newFormBtn.classList.toggle('hidden', !p);
      newFormBtn.onclick = () => {
        if (!p || !hostApi) return;
        window._opesPrefillPatient = {mrn: p.mrn, fullName: p.fullName, dateOfBirth: p.dateOfBirth || ''};
        hostApi.notify(`Patient ${p.fullName} (${p.mrn}) selected. Pick any clinical form to pre-fill.`, 'ok');
        hostApi.switchPanel('forms');
      };
    }

    wrap.textContent = '';
    if (!p) return;
    if (events.length === 0) {
      wrap.appendChild(el('div', 'empty-state', 'No clinical forms, lab results, dispensations, or receipts linked to this MRN yet.'));
      return;
    }
    events.forEach((ev) => {
      const row = el('div', 'ops-timeline-row');
      const top = el('div', 'flex-between');
      top.appendChild(el('span', 'status-tag mono', ev.type));
      top.appendChild(el('span', 'row-sub mono', fmtDate(ev.at)));
      row.appendChild(top);
      row.appendChild(el('div', 'ops-timeline-title mt-6', ev.title));
      row.appendChild(el('div', 'row-sub', ev.subtitle));
      if (ev.type === 'DOCUMENT' && ev.uid) {
        const openBtn = el('button', 'btn-sm mt-6', 'Open Saved Document');
        openBtn.type = 'button';
        openBtn.addEventListener('click', async () => {
          const doc = await window.opesDesktop.getLocalDocument(ev.uid);
          if (doc && hostApi) hostApi.openEditor(doc.template_code, doc, 'edit');
        });
        row.appendChild(openBtn);
      }
      wrap.appendChild(row);
    });
  }

  // ─── 5. Offline Cashier Shift Closeout, Mobile Money & Z-Report ────────────
  async function loadCashierShiftsPanel() {
    const data = await window.opesDesktop.listCashierShifts();
    const shifts = (data && data.shifts) || [];
    const daily = (data && data.dailySummary) || {};
    const cur = daily.currency || 'XAF';

    if ($('shiftSumCash')) $('shiftSumCash').textContent = `${fmtNum(daily.totalCash)} ${cur}`;
    if ($('shiftSumMtn')) $('shiftSumMtn').textContent = `${fmtNum(daily.totalMtnMomo)} ${cur} (${daily.mtnMomoCount || 0})`;
    if ($('shiftSumOrange')) $('shiftSumOrange').textContent = `${fmtNum(daily.totalOrangeMoney)} ${cur} (${daily.orangeMoneyCount || 0})`;
    if ($('shiftSumNet')) $('shiftSumNet').textContent = `${fmtNum(daily.netCollected)} ${cur}`;
    if ($('shiftSumVar')) {
      const v = Number(daily.totalVariance || 0);
      $('shiftSumVar').textContent = `${v >= 0 ? '+' : ''}${fmtNum(v)} ${cur}`;
    }

    const openShift = shifts.find((s) => s.status === 'OPEN') || null;
    activeShiftId = openShift ? openShift.id : '';
    if ($('shiftOpenFormWrap')) $('shiftOpenFormWrap').classList.toggle('hidden', Boolean(openShift));
    if ($('shiftActiveWrap')) $('shiftActiveWrap').classList.toggle('hidden', !openShift);

    if (openShift) {
      if ($('shiftActiveMeta')) {
        $('shiftActiveMeta').textContent = `${openShift.shiftCode} · ${openShift.registerName} (${openShift.shiftPeriod}) · Float: ${fmtNum(openShift.openingFloat)} ${openShift.currency} · Expected Drawer Cash: ${fmtNum(openShift.expectedCash)} ${openShift.currency}`;
      }
      const txList = $('shiftTxListWrap');
      if (txList) {
        txList.textContent = '';
        const txs = [...(openShift.transactions || [])].reverse();
        if (!txs.length) {
          txList.appendChild(el('div', 'row-sub', 'No transactions posted to this shift yet.'));
        } else {
          txs.forEach((tx) => {
            const row = el('div', 'ops-tx-row');
            row.appendChild(el('span', 'status-tag mono', tx.channel));
            row.appendChild(el('span', '', `${tx.patientName || 'Walk-in'}${tx.reference ? ` · Ref ${tx.reference}` : ''}`));
            row.appendChild(el('strong', 'mono', `${tx.channel === 'REFUND' ? '-' : ''}${fmtNum(tx.amount)} ${openShift.currency}`));
            txList.appendChild(row);
          });
        }
      }
    }

    const histWrap = $('shiftHistoryWrap');
    if (histWrap) {
      histWrap.textContent = '';
      if (!shifts.length) {
        histWrap.appendChild(el('div', 'empty-state', 'No cashier shifts recorded yet. Open a shift above to track Cash, MTN MoMo, and Orange Money.'));
      } else {
        const tbl = el('table', 'ops-table');
        const thead = el('thead');
        const hr = el('tr');
        ['Z-Report #', 'Register', 'Cash', 'MTN MoMo', 'Orange Money', 'Variance', 'Status', 'Print'].forEach((h) =>
          hr.appendChild(el('th', '', h)),
        );
        thead.appendChild(hr);
        tbl.appendChild(thead);
        const tbody = el('tbody');
        shifts.slice(0, 20).forEach((s) => {
          const tr = el('tr');
          tr.appendChild(el('td', 'mono', s.shiftCode));
          tr.appendChild(el('td', '', `${s.registerName} (${s.shiftPeriod})`));
          tr.appendChild(el('td', 'mono', fmtNum(s.cashTotal)));
          tr.appendChild(el('td', 'mono', `${fmtNum(s.mtnMomoTotal)} (${s.mtnMomoCount})`));
          tr.appendChild(el('td', 'mono', `${fmtNum(s.orangeMoneyTotal)} (${s.orangeMoneyCount})`));
          tr.appendChild(el('td', 'mono', s.status === 'CLOSED' ? `${s.variance >= 0 ? '+' : ''}${fmtNum(s.variance)}` : '—'));
          tr.appendChild(el('td', 'mono', s.status));
          const tdAct = el('td');
          const prBtn = el('button', 'btn-sm', 'Z-Report');
          prBtn.type = 'button';
          prBtn.addEventListener('click', () => renderPrintableZReport(s));
          tdAct.appendChild(prBtn);
          tr.appendChild(tdAct);
          tbody.appendChild(tr);
        });
        tbl.appendChild(tbody);
        histWrap.appendChild(tbl);
      }
    }
  }

  function renderPrintableZReport(shift) {
    const box = $('shiftZReportPreview');
    if (!box) return;
    box.textContent = '';
    box.classList.remove('hidden');
    const head = el('div', 'flex-between mb-8');
    head.appendChild(el('strong', 'mono', `OFFICIAL Z-REPORT · ${shift.shiftCode} (${shift.status})`));
    const acts = el('div', 'toolbar-controls no-print');
    const pr = el('button', 'btn-sm btn-sm-primary', 'Print Z-Report');
    pr.type = 'button';
    pr.addEventListener('click', () => window.opesDesktop.printView({landscape: false}));
    const cl = el('button', 'btn-sm', 'Hide');
    cl.type = 'button';
    cl.addEventListener('click', () => box.classList.add('hidden'));
    acts.appendChild(pr);
    acts.appendChild(cl);
    head.appendChild(acts);
    box.appendChild(head);
    box.appendChild(
      el(
        'div',
        'row-sub mb-8',
        `Register: ${shift.registerName} · Period: ${shift.shiftPeriod} · Cashier: ${shift.cashierName} · Closed: ${fmtDate(shift.closedAt || shift.openedAt)}`,
      ),
    );
    const grid = el('div', 'ops-kv-grid');
    [
      ['Opening Float', `${fmtNum(shift.openingFloat)} ${shift.currency}`],
      ['Cash Collected', `${fmtNum(shift.cashTotal)} ${shift.currency}`],
      ['MTN Mobile Money', `${fmtNum(shift.mtnMomoTotal)} ${shift.currency} (${shift.mtnMomoCount} tx)`],
      ['Orange Money', `${fmtNum(shift.orangeMoneyTotal)} ${shift.currency} (${shift.orangeMoneyCount} tx)`],
      ['Card & Insurance', `${fmtNum((shift.cardBankTotal || 0) + (shift.insuranceTotal || 0))} ${shift.currency}`],
      ['Cash Refunds', `-${fmtNum(shift.refundsTotal)} ${shift.currency}`],
      ['Expected Drawer Cash', `${fmtNum(shift.expectedCash)} ${shift.currency}`],
      ['Counted Cash / Variance', `${fmtNum(shift.countedCash ?? shift.expectedCash)} (${shift.variance >= 0 ? '+' : ''}${fmtNum(shift.variance)})`],
    ].forEach(([k, v]) => {
      const cell = el('div', 'ops-kv-cell');
      cell.appendChild(el('div', 'kv-label', k));
      cell.appendChild(el('div', 'kv-value mono', v));
      grid.appendChild(cell);
    });
    box.appendChild(grid);
  }

  // ─── 6. Offline Pharmacy Dispensing & Stock Deduction ──────────────────────
  async function loadPharmacyPanel() {
    const q = ($('pharmSearchInput') && $('pharmSearchInput').value) || '';
    const [inv, disps] = await Promise.all([
      window.opesDesktop.listPharmacyInventory(q),
      window.opesDesktop.listPharmacyDispensations(40),
    ]);

    const lowCount = (inv || []).filter((i) => i.lowStock).length;
    if ($('badgePharmacyCount')) $('badgePharmacyCount').textContent = lowCount > 0 ? `${lowCount}!` : String((inv || []).length);

    // Populate dispense drug selector
    const sel = $('pharmDispenseSku');
    if (sel) {
      const prevVal = sel.value;
      sel.textContent = '';
      (inv || []).forEach((it) => {
        const opt = document.createElement('option');
        opt.value = it.sku;
        opt.textContent = `${it.name} [${it.sku}] — Stock: ${it.qtyOnHand} ${it.unit}`;
        sel.appendChild(opt);
      });
      if (prevVal) sel.value = prevVal;
    }

    // Render Inventory Table
    const invWrap = $('pharmInventoryWrap');
    if (invWrap) {
      invWrap.textContent = '';
      const tbl = el('table', 'ops-table');
      const thead = el('thead');
      const hr = el('tr');
      ['SKU', 'Medication', 'Form', 'On Hand', 'Reorder', 'Status', 'Restock'].forEach((h) => hr.appendChild(el('th', '', h)));
      thead.appendChild(hr);
      tbl.appendChild(thead);
      const tbody = el('tbody');
      (inv || []).forEach((it) => {
        const tr = el('tr');
        tr.appendChild(el('td', 'mono', it.sku));
        tr.appendChild(el('td', '', it.name));
        tr.appendChild(el('td', '', it.form));
        tr.appendChild(el('td', 'mono', `${it.qtyOnHand} ${it.unit}`));
        tr.appendChild(el('td', 'mono', String(it.reorderLevel)));
        tr.appendChild(el('td', it.lowStock ? 'ops-flag-crit mono' : 'ops-flag-ok mono', it.lowStock ? 'LOW STOCK' : 'IN STOCK'));
        const tdBtn = el('td');
        const addBtn = el('button', 'btn-sm', '+50');
        addBtn.type = 'button';
        addBtn.addEventListener('click', async () => {
          await window.opesDesktop.upsertPharmacyItem({sku: it.sku, name: it.name, form: it.form, unit: it.unit, reorderLevel: it.reorderLevel, unitPrice: it.unitPrice, addStock: 50});
          if (hostApi) hostApi.notify(`Restocked +50 ${it.unit} of ${it.name}.`, 'ok');
          loadPharmacyPanel().catch(() => {});
        });
        tdBtn.appendChild(addBtn);
        tr.appendChild(tdBtn);
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      invWrap.appendChild(tbl);
    }

    // Render Dispensations Log
    const logWrap = $('pharmDispenseLogWrap');
    if (logWrap) {
      logWrap.textContent = '';
      if (!disps || !disps.length) {
        logWrap.appendChild(el('div', 'empty-state', 'No prescriptions dispensed offline yet.'));
      } else {
        disps.slice(0, 20).forEach((d) => {
          const row = el('div', 'ops-tx-row');
          row.appendChild(el('span', 'status-tag mono', d.dispenseCode));
          row.appendChild(el('span', '', `${d.patientName}${d.patientMrn ? ` (${d.patientMrn})` : ''} · ${d.drugName} × ${d.quantity} ${d.unit} · ${d.dosage}`));
          row.appendChild(el('span', 'row-sub mono', `Rem: ${d.remainingStock} · ${fmtDate(d.dispensedAt)}`));
          logWrap.appendChild(row);
        });
      }
    }
  }

  // ─── 7. Offline Lab Result Entry with Reference-Range Flags ────────────────
  function renderLabAnalyteInputs() {
    const wrap = $('labAnalytesEditorWrap');
    if (!wrap) return;
    wrap.textContent = '';
    activeLabPresetAnalytes.forEach((a, idx) => {
      const row = el('div', 'ops-lab-analyte-row');
      const nameIn = el('input');
      nameIn.placeholder = 'Analyte name';
      nameIn.value = a.name || '';
      nameIn.addEventListener('input', () => {
        activeLabPresetAnalytes[idx].name = nameIn.value;
      });
      const valIn = el('input');
      valIn.placeholder = 'Result';
      valIn.value = a.value || '';
      valIn.addEventListener('input', () => {
        activeLabPresetAnalytes[idx].value = valIn.value;
      });
      const unitIn = el('input');
      unitIn.placeholder = 'Unit';
      unitIn.value = a.unit || '';
      unitIn.addEventListener('input', () => {
        activeLabPresetAnalytes[idx].unit = unitIn.value;
      });
      const refLowIn = el('input');
      refLowIn.placeholder = 'Ref Low';
      refLowIn.value = a.refLow || '';
      refLowIn.addEventListener('input', () => {
        activeLabPresetAnalytes[idx].refLow = refLowIn.value;
      });
      const refHighIn = el('input');
      refHighIn.placeholder = 'Ref High';
      refHighIn.value = a.refHigh || '';
      refHighIn.addEventListener('input', () => {
        activeLabPresetAnalytes[idx].refHigh = refHighIn.value;
      });
      const rmBtn = el('button', 'btn-sm', '×');
      rmBtn.type = 'button';
      rmBtn.addEventListener('click', () => {
        activeLabPresetAnalytes.splice(idx, 1);
        renderLabAnalyteInputs();
      });
      row.appendChild(nameIn);
      row.appendChild(valIn);
      row.appendChild(unitIn);
      row.appendChild(refLowIn);
      row.appendChild(refHighIn);
      row.appendChild(rmBtn);
      wrap.appendChild(row);
    });
  }

  async function loadLabPanel() {
    const q = ($('labSearchInput') && $('labSearchInput').value) || '';
    const rows = await window.opesDesktop.listLabResults(q);
    const wrap = $('labResultsListWrap');
    if (!wrap) return;
    wrap.textContent = '';

    if (!rows || !rows.length) {
      wrap.appendChild(el('div', 'empty-state', 'No offline laboratory results recorded yet. Choose a panel preset above and enter values.'));
      return;
    }

    rows.forEach((r) => {
      const card = el('div', 'ops-list-card');
      const top = el('div', 'flex-between');
      top.appendChild(el('strong', '', `${r.panelName} — ${r.patientName}${r.patientMrn ? ` (${r.patientMrn})` : ''}`));
      const badge = el(
        'span',
        `status-tag mono${r.hasCritical ? ' ops-flag-crit' : r.hasAbnormal ? ' ops-flag-warn' : ''}`,
        r.hasCritical ? 'CRITICAL' : r.hasAbnormal ? 'ABNORMAL' : 'NORMAL',
      );
      top.appendChild(badge);
      card.appendChild(top);
      card.appendChild(el('div', 'row-sub mono mt-6', `${r.orderCode} · ${r.specimenType} · Verified by ${r.verifiedBy} · ${fmtDate(r.updatedAt)}`));

      const tbl = el('table', 'ops-table mt-8');
      const thead = el('thead');
      const hr = el('tr');
      ['Analyte', 'Result', 'Unit', 'Ref Range', 'Flag'].forEach((h) => hr.appendChild(el('th', '', h)));
      thead.appendChild(hr);
      tbl.appendChild(thead);
      const tbody = el('tbody');
      (r.analytes || []).forEach((a) => {
        const tr = el('tr');
        tr.appendChild(el('td', '', a.name));
        tr.appendChild(el('td', 'mono', a.value || '—'));
        tr.appendChild(el('td', '', a.unit || '—'));
        tr.appendChild(el('td', 'mono', a.refLow || a.refHigh ? `${a.refLow} – ${a.refHigh}` : 'Qual'));
        const fCls =
          a.flag === 'CRITICAL_LOW' || a.flag === 'CRITICAL_HIGH'
            ? 'ops-flag-crit mono'
            : a.flag === 'LOW' || a.flag === 'HIGH' || a.flag === 'ABNORMAL'
              ? 'ops-flag-warn mono'
              : 'ops-flag-ok mono';
        tr.appendChild(el('td', fCls, a.flag));
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      card.appendChild(tbl);

      const actRow = el('div', 'toolbar-controls mt-8 no-print');
      const printBtn = el('button', 'btn-sm btn-sm-primary', 'Print A4 Lab Report');
      printBtn.type = 'button';
      printBtn.addEventListener('click', () => window.opesDesktop.printView({landscape: false}));
      actRow.appendChild(printBtn);
      card.appendChild(actRow);
      wrap.appendChild(card);
    });
  }

  // ─── 8. LAN Real-Time Instant Messaging & Urgent Ward Alerts ───────────────
  function showUrgentWardBanner(msg) {
    const bar = $('urgentWardAlertBar');
    const txt = $('urgentWardAlertText');
    if (!bar || !txt || !msg) return;
    activeUrgentAlertId = msg.id;
    txt.textContent = `[${msg.priority} · ${msg.channel}] ${msg.senderName}${msg.senderComputer ? ` (${msg.senderComputer})` : ''}: ${msg.text}${msg.patientMrn ? ` [MRN: ${msg.patientMrn}]` : ''}`;
    bar.classList.remove('hidden');
  }

  async function loadLanChatPanel() {
    const rows = await window.opesDesktop.listLanMessages(activeLanChannel);
    const wrap = $('lanChatFeedWrap');
    const unackUrgent = (rows || []).filter(
      (m) => (m.priority === 'URGENT' || m.priority === 'STAT') && !m.acknowledgedBy,
    );
    if ($('badgeLanchatCount')) {
      $('badgeLanchatCount').textContent = unackUrgent.length > 0 ? `${unackUrgent.length}!` : String((rows || []).length);
    }
    if (unackUrgent.length > 0 && !activeUrgentAlertId) {
      showUrgentWardBanner(unackUrgent[0]);
    }
    if (!wrap) return;
    wrap.textContent = '';

    if (!rows || !rows.length) {
      wrap.appendChild(el('div', 'empty-state', 'No LAN ward messages in this channel yet. Messages deliver over hospital Wi-Fi with zero internet.'));
      return;
    }

    rows.forEach((m) => {
      const isUrg = m.priority === 'URGENT' || m.priority === 'STAT';
      const card = el('div', `ops-chat-card${isUrg ? ' is-urgent' : ''}`);
      const top = el('div', 'flex-between');
      const left = el('div', 'toolbar-controls');
      left.appendChild(el('span', `status-tag mono${isUrg ? ' ops-flag-crit' : ''}`, `${m.priority} · ${m.channel}`));
      left.appendChild(el('strong', '', `${m.senderName} (${m.senderRole})`));
      if (m.senderComputer) left.appendChild(el('span', 'row-sub mono', m.senderComputer));
      top.appendChild(left);
      top.appendChild(el('span', 'row-sub mono', fmtDate(m.createdAt)));
      card.appendChild(top);
      card.appendChild(el('div', 'ops-chat-body mt-6', m.text));
      if (m.patientMrn) {
        card.appendChild(el('div', 'row-sub mono mt-6', `Patient MRN: ${m.patientMrn}`));
      }
      if (isUrg) {
        const foot = el('div', 'flex-between mt-8');
        if (m.acknowledgedBy) {
          foot.appendChild(el('span', 'row-sub', `Acknowledged by ${m.acknowledgedBy} · ${fmtDate(m.acknowledgedAt)}`));
        } else {
          foot.appendChild(el('span', 'ops-flag-crit', 'Awaiting ward acknowledgement'));
          const ackBtn = el('button', 'btn-sm btn-sm-primary', 'Acknowledge Alert');
          ackBtn.type = 'button';
          ackBtn.addEventListener('click', async () => {
            await window.opesDesktop.acknowledgeLanMessage(m.id);
            if (activeUrgentAlertId === m.id && $('urgentWardAlertBar')) {
              $('urgentWardAlertBar').classList.add('hidden');
              activeUrgentAlertId = '';
            }
            loadLanChatPanel().catch(() => {});
          });
          foot.appendChild(ackBtn);
        }
        card.appendChild(foot);
      }
      wrap.appendChild(card);
    });
  }

  // ─── Initialize All v1.2.0 Controllers ─────────────────────────────────────
  function init(api) {
    hostApi = api;

    // 1. Role Focus Toggle
    if ($('sideRoleFocusBtn')) {
      $('sideRoleFocusBtn').addEventListener('click', () => {
        roleFocusEnabled = !roleFocusEnabled;
        applyRoleSidebarFocus();
      });
    }
    applyRoleSidebarFocus();

    // 2. Forms Library Instant Search
    bindFormsAjaxSearch();

    // 3. Dashboard Categorized Template Explorer
    if ($('dashKpiFormsCard')) {
      $('dashKpiFormsCard').addEventListener('click', () => {
        const exp = $('dashCategoryExplorer');
        if (!exp) return;
        const willOpen = exp.classList.contains('hidden');
        exp.classList.toggle('hidden', !willOpen);
        if (willOpen) loadDashboardCategoryExplorer().catch(() => {});
      });
    }
    if ($('dashCatCloseBtn')) {
      $('dashCatCloseBtn').addEventListener('click', () => {
        if ($('dashCategoryExplorer')) $('dashCategoryExplorer').classList.add('hidden');
      });
    }
    [
      ['dashCatModeCategory', 'category'],
      ['dashCatModeDept', 'department'],
      ['dashCatModeType', 'type'],
    ].forEach(([btnId, mode]) => {
      const btn = $(btnId);
      if (!btn) return;
      btn.addEventListener('click', () => {
        dashCatMode = mode;
        dashSelectedCat = '';
        ['dashCatModeCategory', 'dashCatModeDept', 'dashCatModeType'].forEach((id) => {
          if ($(id)) $(id).classList.toggle('btn-sm-primary', id === btnId);
        });
        loadDashboardCategoryExplorer().catch(() => {});
      });
    });

    // 4. Offline Patient Directory, Duplicate MRN Check & Bidirectional Sync
    if ($('patientSearchInput')) {
      $('patientSearchInput').addEventListener('input', () => loadPatientsPanel().catch(() => {}));
    }
    ['patMrnInput', 'patFullNameInput', 'patDobInput', 'patPhoneInput'].forEach((id) => {
      if ($(id)) $(id).addEventListener('input', scheduleLocalDuplicateCheck);
    });
    if ($('opsSyncNowBtn')) {
      $('opsSyncNowBtn').addEventListener('click', () => runClinicalOpsSync([]).catch(() => {}));
    }
    if ($('syncOpsCloudBtn')) {
      $('syncOpsCloudBtn').addEventListener('click', () => runClinicalOpsSync([]).catch(() => {}));
    }
    if ($('patientUpsertForm')) {
      $('patientUpsertForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const rec = await window.opesDesktop.upsertOfflinePatient({
            mrn: $('patMrnInput').value,
            fullName: $('patFullNameInput').value,
            dateOfBirth: $('patDobInput').value,
            sex: $('patSexInput').value,
            phone: $('patPhoneInput').value,
            bloodGroup: $('patBloodInput').value,
            wardUnit: $('patWardInput').value,
            allergies: $('patAllergiesInput').value,
          });
          $('patientUpsertForm').reset();
          renderLocalDuplicateMatches([]);
          activePatientMrn = rec.mrn;
          if (hostApi) hostApi.notify(`Patient ${rec.fullName} (${rec.mrn}) saved offline.`, 'ok');
          await loadPatientsPanel();
          await loadPatientTimeline(rec.mrn);
        } catch (err) {
          if (hostApi) hostApi.notify(err.message || 'Unable to save patient.', 'err');
        }
      });
    }

    // 5. Offline Cashier Shift Closeout & Mobile Money
    if ($('shiftOpenForm')) {
      $('shiftOpenForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const sh = await window.opesDesktop.openCashierShift({
            shiftPeriod: $('shiftPeriodSelect').value,
            registerName: $('shiftRegisterInput').value,
            openingFloat: Number($('shiftFloatInput').value || 0),
          });
          if (hostApi) hostApi.notify(`Opened cashier shift ${sh.shiftCode}.`, 'ok');
          await loadCashierShiftsPanel();
        } catch (err) {
          if (hostApi) hostApi.notify(err.message || 'Unable to open shift.', 'err');
        }
      });
    }
    if ($('shiftTxForm')) {
      $('shiftTxForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!activeShiftId) return;
        try {
          const channel = $('shiftTxChannel').value;
          const ref = $('shiftTxRef').value.trim();
          if ((channel === 'MTN_MOMO' || channel === 'ORANGE_MONEY') && !ref) {
            if (hostApi) hostApi.notify('Enter the MTN MoMo / Orange Money transaction reference ID.', 'warn');
            return;
          }
          await window.opesDesktop.recordCashierTransaction({
            shiftId: activeShiftId,
            channel,
            amount: Number($('shiftTxAmount').value || 0),
            reference: ref,
            patientName: $('shiftTxPatient').value,
            patientMrn: $('shiftTxMrn').value,
            receiptNumber: $('shiftTxReceipt').value,
          });
          $('shiftTxAmount').value = '';
          $('shiftTxRef').value = '';
          $('shiftTxPatient').value = '';
          $('shiftTxMrn').value = '';
          $('shiftTxReceipt').value = '';
          if (hostApi) hostApi.notify(`Recorded ${channel} payment to active shift.`, 'ok');
          await loadCashierShiftsPanel();
        } catch (err) {
          if (hostApi) hostApi.notify(err.message || 'Unable to record transaction.', 'err');
        }
      });
    }
    if ($('shiftCloseForm')) {
      $('shiftCloseForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!activeShiftId) return;
        try {
          const rawCounted = $('shiftCountedCashInput').value.trim();
          const closed = await window.opesDesktop.closeCashierShift({
            shiftId: activeShiftId,
            countedCash: rawCounted === '' ? undefined : Number(rawCounted),
            notes: $('shiftCloseNotesInput').value,
          });
          $('shiftCountedCashInput').value = '';
          $('shiftCloseNotesInput').value = '';
          if (hostApi) hostApi.notify(`Closed shift ${closed.shiftCode} — Z-Report ready.`, 'ok');
          renderPrintableZReport(closed);
          await loadCashierShiftsPanel();
        } catch (err) {
          if (hostApi) hostApi.notify(err.message || 'Unable to close shift.', 'err');
        }
      });
    }

    // 6. Offline Pharmacy Dispensing & Stock
    if ($('pharmSearchInput')) {
      $('pharmSearchInput').addEventListener('input', () => loadPharmacyPanel().catch(() => {}));
    }
    if ($('pharmDispenseForm')) {
      $('pharmDispenseForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const res = await window.opesDesktop.dispensePharmacyPrescription({
            sku: $('pharmDispenseSku').value,
            quantity: Number($('pharmDispenseQty').value || 1),
            patientName: $('pharmDispensePatient').value,
            patientMrn: $('pharmDispenseMrn').value,
            dosage: $('pharmDispenseDosage').value,
            prescriber: $('pharmDispensePrescriber').value,
          });
          $('pharmDispenseForm').reset();
          const d = res.dispensation;
          if (hostApi) {
            hostApi.notify(
              `Dispensed ${d.quantity} ${d.unit} of ${d.drugName} (${d.dispenseCode}). Remaining stock: ${d.remainingStock}${d.lowStockTriggered ? ' — LOW STOCK ALERT!' : ''}`,
              d.lowStockTriggered ? 'warn' : 'ok',
            );
          }
          await loadPharmacyPanel();
        } catch (err) {
          if (hostApi) hostApi.notify(err.message || 'Unable to dispense prescription.', 'err');
        }
      });
    }
    if ($('pharmAddStockForm')) {
      $('pharmAddStockForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const it = await window.opesDesktop.upsertPharmacyItem({
            sku: $('pharmNewSku').value,
            name: $('pharmNewName').value,
            form: $('pharmNewForm').value,
            unit: $('pharmNewUnit').value,
            qtyOnHand: Number($('pharmNewQty').value || 0),
            reorderLevel: Number($('pharmNewReorder').value || 10),
            unitPrice: Number($('pharmNewPrice').value || 0),
          });
          $('pharmAddStockForm').reset();
          if (hostApi) hostApi.notify(`Saved formulary item ${it.name} (${it.sku}).`, 'ok');
          await loadPharmacyPanel();
        } catch (err) {
          if (hostApi) hostApi.notify(err.message || 'Unable to save formulary item.', 'err');
        }
      });
    }

    // 7. Offline Lab Result Entry
    activeLabPresetAnalytes = LAB_PANEL_PRESETS.CBC.map((x) => ({...x}));
    renderLabAnalyteInputs();
    if ($('labPresetSelect')) {
      $('labPresetSelect').addEventListener('change', () => {
        const key = $('labPresetSelect').value;
        const preset = LAB_PANEL_PRESETS[key];
        if (preset) {
          activeLabPresetAnalytes = preset.map((x) => ({...x}));
          if ($('labPanelNameInput')) {
            $('labPanelNameInput').value = $('labPresetSelect').options[$('labPresetSelect').selectedIndex].text;
          }
          renderLabAnalyteInputs();
        }
      });
    }
    if ($('labAddAnalyteBtn')) {
      $('labAddAnalyteBtn').addEventListener('click', () => {
        activeLabPresetAnalytes.push({name: '', value: '', unit: '', refLow: '', refHigh: '', critLow: '', critHigh: ''});
        renderLabAnalyteInputs();
      });
    }
    if ($('labSearchInput')) {
      $('labSearchInput').addEventListener('input', () => loadLabPanel().catch(() => {}));
    }
    if ($('labSaveForm')) {
      $('labSaveForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const saved = await window.opesDesktop.saveLabResult({
            patientName: $('labPatientNameInput').value,
            patientMrn: $('labPatientMrnInput').value,
            panelName: $('labPanelNameInput').value || 'Complete Blood Count (CBC)',
            specimenType: $('labSpecimenSelect').value,
            orderedBy: $('labOrderedByInput').value,
            notes: $('labNotesInput').value,
            analytes: activeLabPresetAnalytes,
          });
          if (saved.hasCritical && window.OpesSoundEngine) {
            window.OpesSoundEngine.play('urgent_alert');
          }
          if (hostApi) {
            hostApi.notify(
              `Lab report ${saved.orderCode} saved (${saved.hasCritical ? 'CRITICAL FLAG DETECTED' : saved.hasAbnormal ? 'Abnormal values flagged' : 'All values normal'}).`,
              saved.hasCritical ? 'err' : saved.hasAbnormal ? 'warn' : 'ok',
            );
          }
          await loadLabPanel();
        } catch (err) {
          if (hostApi) hostApi.notify(err.message || 'Unable to save lab result.', 'err');
        }
      });
    }

    // 8. LAN Ward Messaging & Urgent Alerts
    if ($('lanChatChannelFilter')) {
      $('lanChatChannelFilter').addEventListener('change', () => {
        activeLanChannel = $('lanChatChannelFilter').value;
        loadLanChatPanel().catch(() => {});
      });
    }
    if ($('lanChatSendForm')) {
      $('lanChatSendForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const priority = $('lanChatPriority').value;
          const res = await window.opesDesktop.sendLanMessage({
            channel: $('lanChatChannel').value,
            priority,
            text: $('lanChatTextInput').value,
            patientMrn: $('lanChatMrnInput').value,
          });
          $('lanChatTextInput').value = '';
          $('lanChatMrnInput').value = '';
          if (priority === 'URGENT' || priority === 'STAT') {
            if (window.OpesSoundEngine) window.OpesSoundEngine.play('urgent_alert');
            showUrgentWardBanner(res.message);
          }
          if (hostApi) {
            const b = res.broadcast || {};
            hostApi.notify(
              `Sent ${priority} ward message (${b.delivered || 0}/${b.totalPeers || 0} LAN peers notified).`,
              priority === 'NORMAL' ? 'ok' : 'warn',
            );
          }
          await loadLanChatPanel();
        } catch (err) {
          if (hostApi) hostApi.notify(err.message || 'Unable to send LAN message.', 'err');
        }
      });
    }
    if ($('urgentWardAckBtn')) {
      $('urgentWardAckBtn').addEventListener('click', async () => {
        if (activeUrgentAlertId) {
          await window.opesDesktop.acknowledgeLanMessage(activeUrgentAlertId).catch(() => {});
        }
        activeUrgentAlertId = '';
        if ($('urgentWardAlertBar')) $('urgentWardAlertBar').classList.add('hidden');
        loadLanChatPanel().catch(() => {});
      });
    }

    // Listen for live incoming LAN ward messages & urgent alerts from peer computers
    if (window.opesDesktop && typeof window.opesDesktop.onPeerEvent === 'function') {
      window.opesDesktop.onPeerEvent((evt) => {
        if (!evt) return;
        if (evt.type === 'urgent_ward_alert' && evt.message) {
          if (window.OpesSoundEngine) window.OpesSoundEngine.play('urgent_alert');
          showUrgentWardBanner(evt.message);
          if (hostApi) {
            hostApi.toast(
              `${evt.message.priority} WARD ALERT · ${evt.message.channel}`,
              `${evt.message.senderName}: ${evt.message.text}`,
              'err',
            );
          }
          loadLanChatPanel().catch(() => {});
        } else if (evt.type === 'lan_message' && evt.message) {
          if (window.OpesSoundEngine) window.OpesSoundEngine.play('chat_message');
          if (hostApi) {
            hostApi.toast(
              `LAN Message · ${evt.message.channel}`,
              `${evt.message.senderName}: ${evt.message.text}`,
              'ok',
            );
          }
          loadLanChatPanel().catch(() => {});
        }
      });
    }
    // 9. v1.4.0 Scheduled Encrypted Backups & One-Click Restore
    async function loadEncryptedBackupsPanel() {
      const wrap = $('encBackupListWrap');
      const statusEl = $('encBackupStatusLine');
      const sel = $('encBackupIntervalSelect');
      if (!wrap || !window.opesDesktop || typeof window.opesDesktop.listEncryptedBackups !== 'function') return;
      const data = await window.opesDesktop.listEncryptedBackups();
      const cfg = (data && data.config) || {};
      const list = (data && data.snapshots) || [];
      if (sel && cfg.intervalHours !== undefined) sel.value = String(cfg.intervalHours);
      if (statusEl) {
        statusEl.textContent = cfg.lastBackupAt
          ? `Last encrypted snapshot: ${fmtDate(cfg.lastBackupAt)} · Retention: ${cfg.maxRetained || 14} snapshots · AES-256-GCM sealed`
          : 'Automatic encrypted snapshots protect patients, shifts, pharmacy stock, lab results & documents against power outages.';
      }
      wrap.textContent = '';
      if (!list.length) {
        wrap.appendChild(el('div', 'empty-state', 'No encrypted snapshots yet. Click Backup Now to create your first sealed recovery point.'));
        return;
      }
      const tbl = el('table', 'ops-table');
      const thead = el('thead');
      const hr = el('tr');
      ['Snapshot File', 'Created', 'Reason', 'Records', 'Size', 'Restore'].forEach((h) => hr.appendChild(el('th', '', h)));
      thead.appendChild(hr);
      tbl.appendChild(thead);
      const tbody = el('tbody');
      list.forEach((s) => {
        const tr = el('tr');
        tr.appendChild(el('td', 'mono', s.fileName));
        tr.appendChild(el('td', 'mono', fmtDate(s.createdAt)));
        tr.appendChild(el('td', 'mono', s.reason || 'SCHEDULED'));
        const c = s.counts || {};
        tr.appendChild(el('td', 'row-sub', `${c.documents || 0} docs · ${c.patients || 0} pts · ${c.shifts || 0} shifts · ${c.labs || 0} labs`));
        tr.appendChild(el('td', 'mono', `${Math.max(1, Math.round((s.sizeBytes || 0) / 1024))} KB`));
        const tdAct = el('td');
        const btn = el('button', 'btn-sm btn-sm-primary', 'One-Click Restore');
        btn.type = 'button';
        btn.addEventListener('click', async () => {
          try {
            const res = await window.opesDesktop.restoreEncryptedBackup(s.fileName);
            const rc = (res && res.restoredCounts) || {};
            if (hostApi) {
              hostApi.notify(`Restored ${s.fileName} (${rc.documents || 0} docs, ${rc.patients || 0} patients, ${rc.shifts || 0} shifts, ${rc.labs || 0} labs).`, 'ok');
            }
            loadPatientsPanel().catch(() => {});
            loadCashierShiftsPanel().catch(() => {});
            loadPharmacyPanel().catch(() => {});
            loadLabPanel().catch(() => {});
          } catch (err) {
            if (hostApi) hostApi.notify((err && err.message) || 'Restore failed.', 'err');
          }
        });
        tdAct.appendChild(btn);
        tr.appendChild(tdAct);
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      wrap.appendChild(tbl);
    }

    if ($('encBackupSaveCfgBtn')) {
      $('encBackupSaveCfgBtn').addEventListener('click', async () => {
        const hours = Number(($('encBackupIntervalSelect') && $('encBackupIntervalSelect').value) || 24);
        await window.opesDesktop.saveEncryptedBackupConfig({enabled: hours > 0, intervalHours: hours});
        if (hostApi) hostApi.notify(hours > 0 ? `Scheduled encrypted backups every ${hours} hour(s).` : 'Encrypted backups set to manual only.', 'ok');
        loadEncryptedBackupsPanel().catch(() => {});
      });
    }
    if ($('encBackupNowBtn')) {
      $('encBackupNowBtn').addEventListener('click', async () => {
        try {
          const snap = await window.opesDesktop.createEncryptedBackupNow();
          if (hostApi) hostApi.notify(`Encrypted backup saved: ${snap.fileName}`, 'ok');
          loadEncryptedBackupsPanel().catch(() => {});
        } catch (err) {
          if (hostApi) hostApi.notify((err && err.message) || 'Unable to create encrypted backup.', 'err');
        }
      });
    }
    if ($('refreshAuditBtn')) {
      $('refreshAuditBtn').addEventListener('click', () => loadEncryptedBackupsPanel().catch(() => {}));
    }
    loadEncryptedBackupsPanel().catch(() => {});
    window.OpesV120.loadEncryptedBackupsPanel = loadEncryptedBackupsPanel;
  }

  window.OpesV120 = {
    init,
    applyRoleSidebarFocus,
    loadPatientsPanel,
    loadCashierShiftsPanel,
    loadPharmacyPanel,
    loadLabPanel,
    loadLanChatPanel,
  };
})();
