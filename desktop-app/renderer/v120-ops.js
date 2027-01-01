/**
 * OPES CDMS Desktop — Pure CDMS Helper Module (ADR-007)
 *
 * Strictly Clinical Document Management System ONLY:
 * - Role Focus Sidebar Filter (defaults OFF so all CDMS modules & LAN Hub show immediately)
 * - Live Debounced Forms Library Instant Search Dropdown
 * - Dashboard Categorized Template Explorer
 * - Scheduled AES-256-GCM Encrypted Document Backups & One-Click Restore
 *
 * ALL EMR features (Patients & Chart Timeline, Cashier Shifts POS, Pharmacy Dispensing/Stock,
 * Lab Results/LIS, LAN Ward Alerts, Specialty Clinical Records) were stripped and moved to
 * the separate standalone `desktop-emr-app/` (OPES EMR Desktop).
 *
 * Strict CSP safe: zero inline styles, zero innerHTML with untrusted text.
 */
'use strict';

(function () {
  const $ = (id) => document.getElementById(id);

  let hostApi = null;
  let roleFocusEnabled = false;
  let formsAjaxTimer = null;
  let formsAjaxHits = [];
  let formsAjaxActiveIdx = -1;
  let dashCatMode = 'category';
  let dashSelectedCat = '';

  const ROLE_NAV_MAP = {
    FINANCE: ['tabDashboardBtn', 'tabReceiptsBtn', 'tabFormsBtn', 'tabDraftsBtn', 'tabSharedBtn', 'tabLanBtn'],
    CASHIER: ['tabDashboardBtn', 'tabReceiptsBtn', 'tabFormsBtn', 'tabDraftsBtn', 'tabSharedBtn', 'tabLanBtn'],
    CLINICIAN: ['tabDashboardBtn', 'tabFormsBtn', 'tabDraftsBtn', 'tabSharedBtn', 'tabLanBtn'],
    DIRECTOR: ['tabDashboardBtn', 'tabFormsBtn', 'tabDraftsBtn', 'tabReceiptsBtn', 'tabReportsBtn', 'tabSharedBtn', 'tabLanBtn', 'tabBrandingBtn'],
    IT_ADMIN: ['tabDashboardBtn', 'tabFormsBtn', 'tabDraftsBtn', 'tabReceiptsBtn', 'tabReportsBtn', 'tabStudioBtn', 'tabSharedBtn', 'tabLanBtn', 'tabBrandingBtn', 'tabSetupBtn', 'tabSyncBtn', 'tabAuditBtn'],
  };

  const ALL_NAV_IDS = [
    'tabDashboardBtn',
    'tabFormsBtn',
    'tabDraftsBtn',
    'tabReceiptsBtn',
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

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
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
    if (raw.includes('DIR') || raw.includes('CHIEF') || raw.includes('CEO')) return 'DIRECTOR';
    if (raw.includes('ADMIN') || raw.includes('IT')) return 'IT_ADMIN';
    return 'CLINICIAN';
  }

  // ─── 1. Role-Focused Desktop Sidebar Filter (Default OFF: All CDMS Visible) ──
  function applyRoleSidebarFocus() {
    const roleKey = resolveRoleKey();
    const allowed = new Set(ROLE_NAV_MAP[roleKey] || ROLE_NAV_MAP.CLINICIAN);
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
    head.appendChild(el('span', '', '↑↓ Enter · Esc'));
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
          'div', 'ajax-dd-meta',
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
      const tile = el('button', `dash-cat-tile${dashSelectedCat === g.key ? ' active' : ''}`);
      tile.type = 'button';
      tile.appendChild(el('span', 'dash-cat-name', g.label));
      tile.appendChild(el('span', 'dash-cat-count', String(g.count)));
      tile.addEventListener('click', () => {
        dashSelectedCat = g.key;
        renderDashboardCategoryForms(allTemplates, g);
        Array.from(grid.querySelectorAll('.dash-cat-tile')).forEach((b) => b.classList.remove('active'));
        tile.classList.add('active');
      });
      grid.appendChild(tile);
    });
  }

  function renderDashboardCategoryForms(allTemplates, group) {
    const resultsWrap = $('dashCategoryResults');
    if (!resultsWrap) return;
    resultsWrap.textContent = '';

    const matching = allTemplates
      .filter((t) => {
        if (dashCatMode === 'department') return (t.department_code || 'GEN') === group.key;
        if (dashCatMode === 'type') return (t.document_type || 'FORM') === group.key;
        return (t.category || t.document_type || 'Clinical Forms').trim() === group.key;
      })
      .slice(0, 12);

    if (matching.length === 0) return;

    const head = el('div', 'flex-between mb-8');
    head.appendChild(el('strong', 'section-heading', `${group.label} (${matching.length} shown)`));
    const viewAll = el('button', 'btn-sm', 'Browse Full Library');
    viewAll.type = 'button';
    viewAll.addEventListener('click', () => {
      if (hostApi) hostApi.switchPanel('forms');
    });
    head.appendChild(viewAll);
    resultsWrap.appendChild(head);

    const list = el('div', 'dash-cat-forms-grid');
    matching.forEach((tpl) => {
      const card = el('div', 'dash-cat-form-card');
      card.appendChild(el('div', 'dash-cat-form-title', tpl.title || tpl.code));
      card.appendChild(el('div', 'row-sub', `${tpl.code} · ${tpl.department_code || 'GEN'}`));
      const btns = el('div', 'toolbar-controls mt-6');
      const fill = el('button', 'btn-sm btn-sm-primary', 'Fill');
      fill.type = 'button';
      fill.addEventListener('click', () => hostApi && hostApi.openEditor(tpl.code, null, 'edit'));
      const prev = el('button', 'btn-sm', 'Preview');
      prev.type = 'button';
      prev.addEventListener('click', () => hostApi && hostApi.openEditor(tpl.code, null, 'preview'));
      btns.appendChild(fill);
      btns.appendChild(prev);
      card.appendChild(btns);
      list.appendChild(card);
    });
    resultsWrap.appendChild(list);
  }

  // ─── 4. Scheduled Encrypted Document Backups & One-Click Restore ───────────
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
        : 'Automatic encrypted snapshots protect clinical documents, templates, audit logs & seals against power outages.';
    }
    wrap.textContent = '';
    if (!list.length) {
      wrap.appendChild(el('div', 'empty-state', 'No encrypted snapshots yet. Click Backup Now to create your first sealed recovery point.'));
      return;
    }
    const tbl = el('table', 'ops-table');
    const thead = el('thead');
    const hr = el('tr');
    ['Snapshot File', 'Created', 'Reason', 'Documents', 'Size', 'Restore'].forEach((h) => hr.appendChild(el('th', '', h)));
    thead.appendChild(hr);
    tbl.appendChild(thead);
    const tbody = el('tbody');
    let pendingRestoreFile = null;
    list.forEach((s) => {
      const tr = el('tr');
      tr.appendChild(el('td', '', s.fileName));
      tr.appendChild(el('td', '', fmtDate(s.createdAt)));
      const tdReason = el('td');
      tdReason.appendChild(el('span', 'backup-trigger-tag', s.reason || 'SCHEDULED'));
      tr.appendChild(tdReason);
      const c = s.counts || {};
      tr.appendChild(el('td', 'row-sub', `${c.documents || 0} docs`));
      const kb = Math.max(1, Math.round((s.sizeBytes || 0) / 1024));
      tr.appendChild(el('td', '', kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb} KB`));
      const tdAct = el('td');
      const btn = el('button', 'btn-sm btn-sm-primary', 'Restore');
      btn.type = 'button';
      btn.addEventListener('click', async () => {
        if (pendingRestoreFile !== s.fileName) {
          pendingRestoreFile = s.fileName;
          btn.textContent = 'Confirm Restore?';
          btn.classList.remove('btn-sm-primary');
          btn.classList.add('btn-sm-danger');
          setTimeout(() => {
            if (pendingRestoreFile === s.fileName) {
              pendingRestoreFile = null;
              btn.textContent = 'Restore';
              btn.classList.remove('btn-sm-danger');
              btn.classList.add('btn-sm-primary');
            }
          }, 5000);
          return;
        }
        pendingRestoreFile = null;
        try {
          const res = await window.opesDesktop.restoreEncryptedBackup(s.fileName);
          const rc = (res && res.restoredCounts) || {};
          if (hostApi) {
            hostApi.notify(`Restored ${s.fileName} (${rc.documents || 0} documents).`, 'ok');
          }
          await loadEncryptedBackupsPanel();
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

  function init(api) {
    hostApi = api;

    if ($('sideRoleFocusBtn')) {
      $('sideRoleFocusBtn').addEventListener('click', () => {
        roleFocusEnabled = !roleFocusEnabled;
        applyRoleSidebarFocus();
      });
    }

    bindFormsAjaxSearch();

    if ($('dashCatModeCategory')) {
      $('dashCatModeCategory').addEventListener('click', () => {
        dashCatMode = 'category';
        dashSelectedCat = '';
        $('dashCatModeCategory').classList.add('active');
        if ($('dashCatModeDept')) $('dashCatModeDept').classList.remove('active');
        if ($('dashCatModeType')) $('dashCatModeType').classList.remove('active');
        loadDashboardCategoryExplorer().catch(() => {});
      });
    }
    if ($('dashCatModeDept')) {
      $('dashCatModeDept').addEventListener('click', () => {
        dashCatMode = 'department';
        dashSelectedCat = '';
        $('dashCatModeDept').classList.add('active');
        if ($('dashCatModeCategory')) $('dashCatModeCategory').classList.remove('active');
        if ($('dashCatModeType')) $('dashCatModeType').classList.remove('active');
        loadDashboardCategoryExplorer().catch(() => {});
      });
    }
    if ($('dashCatModeType')) {
      $('dashCatModeType').addEventListener('click', () => {
        dashCatMode = 'type';
        dashSelectedCat = '';
        $('dashCatModeType').classList.add('active');
        if ($('dashCatModeCategory')) $('dashCatModeCategory').classList.remove('active');
        if ($('dashCatModeDept')) $('dashCatModeDept').classList.remove('active');
        loadDashboardCategoryExplorer().catch(() => {});
      });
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
          const mirrorNote =
            snap && snap.mirror && snap.mirror.mirrored
              ? ' + mirrored to NAS/USB'
              : snap && snap.mirror && snap.mirror.error
                ? ` (mirror warning: ${snap.mirror.error})`
                : '';
          if (hostApi) hostApi.notify(`Encrypted backup saved: ${snap.fileName}${mirrorNote}`, 'ok');
          loadEncryptedBackupsPanel().catch(() => {});
          loadBackupMirrorStatus().catch(() => {});
        } catch (err) {
          if (hostApi) hostApi.notify((err && err.message) || 'Unable to create encrypted backup.', 'err');
        }
      });
    }
    const loadBackupMirrorStatus = async () => {
      const line = $('backupMirrorStatusLine');
      const clearBtn = $('backupMirrorClearBtn');
      const dashBadge = $('dashBackupMirrorBadge');
      if (!window.opesDesktop.getBackupMirrorConfig) return;
      try {
        const cfg = await window.opesDesktop.getBackupMirrorConfig();
        const tr = hostApi && typeof hostApi.t === 'function' ? hostApi.t : null;
        if (cfg && cfg.mirrorDir) {
          if (line) line.textContent = cfg.mirrorDir + (cfg.lastMirrorStatus ? ' · ' + cfg.lastMirrorStatus : '');
          if (clearBtn) clearBtn.classList.remove('hidden');
          if (dashBadge) {
            dashBadge.textContent = tr ? tr('dashMirrorActive') : 'Backup Mirror: Active';
            dashBadge.title = cfg.mirrorDir;
            dashBadge.classList.add('btn-sm-teal');
          }
        } else {
          if (line) line.textContent = tr ? tr('backupMirrorNone') : 'No external mirror folder configured — snapshots saved locally only.';
          if (clearBtn) clearBtn.classList.add('hidden');
          if (dashBadge) {
            dashBadge.textContent = tr ? tr('dashMirrorUnset') : 'Backup Mirror: Local Only';
            dashBadge.title = '';
            dashBadge.classList.remove('btn-sm-teal');
          }
        }
      } catch {
        // non-fatal
      }
    };
    if ($('backupMirrorChooseBtn')) {
      $('backupMirrorChooseBtn').addEventListener('click', async () => {
        try {
          const res = await window.opesDesktop.chooseBackupMirrorDir();
          if (res && !res.canceled && hostApi) {
            hostApi.notify('Backup mirror folder updated: ' + res.config.mirrorDir, 'ok');
          }
          loadBackupMirrorStatus().catch(() => {});
        } catch (err) {
          if (hostApi) hostApi.notify((err && err.message) || 'Unable to configure mirror folder.', 'warn');
        }
      });
    }
    if ($('backupMirrorClearBtn')) {
      $('backupMirrorClearBtn').addEventListener('click', async () => {
        try {
          await window.opesDesktop.clearBackupMirrorDir();
          if (hostApi) hostApi.notify('External backup mirror folder cleared.', 'ok');
          loadBackupMirrorStatus().catch(() => {});
        } catch (err) {
          if (hostApi) hostApi.notify((err && err.message) || 'Unable to clear mirror folder.', 'warn');
        }
      });
    }
    if ($('refreshAuditBtn')) {
      $('refreshAuditBtn').addEventListener('click', () => {
        loadEncryptedBackupsPanel().catch(() => {});
        loadBackupMirrorStatus().catch(() => {});
      });
    }

    applyRoleSidebarFocus();
    loadDashboardCategoryExplorer().catch(() => {});
    loadEncryptedBackupsPanel().catch(() => {});
    loadBackupMirrorStatus().catch(() => {});
  }

  window.OpesV120 = {
    init,
    applyRoleSidebarFocus,
    loadDashboardCategoryExplorer,
    loadEncryptedBackupsPanel,
  };
})();
