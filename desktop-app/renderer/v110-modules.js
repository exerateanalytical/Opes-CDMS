/**
 * OPES CDMS Desktop v1.1.0 — Modular UI Controllers
 *
 * Implements:
 * 1. Hospital Branding & Letterhead Studio (Logo, Official Seal, Watermark, Colors, 3 Layouts, Director Signature + Cloud Sync)
 * 2. Dedicated Receipts, Proforma Invoices & Quotations Hub (6 one-click launchers + searchable Financial Ledger)
 * 3. In-App Staff Sign-Up (Role, Department, Username, Password, Optional PIN & Signature) + My Personal/Director Signature Editor
 * 4. Global Presence Strip, Connected Computers Slide-Over Drawer & Offline Clinical Sound Notifications
 * 5. Editor Director Sign-Off Modal & Collapsible Collaboration Drawer (Threaded Comments, Version History & Audit Logs)
 * 6. Shared Folder Files Received / Files Sent / Pending Director Tabs + "Received From" Provenance Banner & 5-Step Lifecycle Actions
 * 7. Full-Screen Web Admin Fleet Lock Gate (PENDING_APPROVAL / LOCKED / SUSPENDED / REVOKED)
 */
'use strict';

(function () {
  const $ = (id) => document.getElementById(id);

  let hostApi = null;
  let brandingDraft = null;
  let signUpUploadedSig = '';
  let myUploadedSig = '';
  let dirModalOverrideSig = '';
  let activeSharedDirectionTab = 'ALL';
  let activeCollabTab = 'comments';
  let lastConnectedPeers = [];

  // ─── Safe Image File Reader (PNG / JPEG / WEBP, max 1.5MB) ─────────────────
  function readImageFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (!file) return resolve('');
      if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
        return reject(new Error('Please select a PNG, JPG, or WEBP image file.'));
      }
      if (file.size > 1_500_000) {
        return reject(new Error('Image must be 1.5 MB or smaller.'));
      }
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read selected image.'));
      reader.readAsDataURL(file);
    });
  }

  // ─── Reusable Drawable Signature Canvas Binder ─────────────────────────────
  function bindSignatureCanvas(canvasId) {
    const canvas = $(canvasId);
    if (!canvas) return {clear: () => {}, hasInk: () => false, toDataUrl: () => ''};
    const ctx = canvas.getContext('2d');
    let drawing = false;
    let dirty = false;

    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / Math.max(1, rect.width);
      const scaleY = canvas.height / Math.max(1, rect.height);
      const clientX = e.touches && e.touches[0] ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches && e.touches[0] ? e.touches[0].clientY : e.clientY;
      return {x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY};
    };

    const start = (e) => {
      e.preventDefault();
      drawing = true;
      dirty = true;
      const p = getPos(e);
      ctx.strokeStyle = '#073656';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
    };

    const move = (e) => {
      if (!drawing) return;
      e.preventDefault();
      const p = getPos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    };

    const end = () => {
      drawing = false;
    };

    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);

    return {
      clear() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        dirty = false;
      },
      hasInk() {
        return dirty;
      },
      toDataUrl() {
        return dirty ? canvas.toDataURL('image/png') : '';
      },
    };
  }

  // ─── 1. Global Presence Strip, Sound Controls & Connected Computers Drawer ─
  function updateSoundButtons() {
    const muted = window.OpesSoundEngine ? window.OpesSoundEngine.isMuted() : false;
    const isFr = document.documentElement && document.documentElement.lang === 'fr';
    const btn = $('soundToggleBtn');
    if (btn) {
      btn.textContent = muted
        ? isFr
          ? 'Son : Coupé'
          : 'Sound: Muted'
        : isFr
          ? 'Son : Activé'
          : 'Sound: On';
    }
  }

  function renderConnectedPeersUI(peers, lanInfo) {
    const list = Array.isArray(peers) ? peers : [];
    lastConnectedPeers = list;
    const btn = $('connectedPeersBtn');
    const lbl = $('connectedPeersLabel');
    if (lbl) {
      lbl.textContent =
        list.length === 1 ? '1 Connected Computer' : `${list.length} Connected Computers`;
    }
    if (btn) {
      btn.classList.toggle('online', list.length > 0);
    }
    const hostEl = $('presenceHostName');
    if (hostEl && lanInfo && lanInfo.deviceName) {
      hostEl.textContent = `${lanInfo.deviceName}${lanInfo.ips && lanInfo.ips[0] ? ' · ' + lanInfo.ips[0] : ''}`;
    }

    const drawerList = $('peerDrawerList');
    if (!drawerList) return;
    drawerList.textContent = '';

    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      const strong = document.createElement('strong');
      strong.textContent = 'No other hospital computers detected on this LAN yet';
      const sub = document.createElement('span');
      sub.textContent =
        'Open OPES CDMS Desktop on another workstation connected to the same hospital Wi-Fi or Ethernet network and it will appear here automatically with a connection chime.';
      empty.appendChild(strong);
      empty.appendChild(sub);
      drawerList.appendChild(empty);
      return;
    }

    for (const p of list) {
      const card = document.createElement('div');
      card.className = 'peer-card';

      const head = document.createElement('div');
      head.className = 'flex-between';
      const name = document.createElement('strong');
      name.textContent = p.deviceName || 'Hospital Workstation';
      const badge = document.createElement('span');
      badge.className = 'status-tag ok';
      badge.textContent = 'CONNECTED';
      head.appendChild(name);
      head.appendChild(badge);
      card.appendChild(head);

      const meta = document.createElement('div');
      meta.className = 'row-sub mt-6';
      meta.textContent = `${p.address}:${p.syncPort} · ${p.hospitalName || 'Hospital LAN'}`;
      card.appendChild(meta);

      const userLine = document.createElement('div');
      userLine.className = 'row-sub mt-6';
      userLine.textContent = p.activeUser
        ? `Active Staff: ${p.activeUser}${p.activeRole ? ' (' + p.activeRole + ')' : ''}`
        : 'Active Staff: Ready on workstation';
      card.appendChild(userLine);

      const acts = document.createElement('div');
      acts.className = 'toolbar-controls mt-8';
      const syncBtn = document.createElement('button');
      syncBtn.type = 'button';
      syncBtn.className = 'btn-sm btn-sm-primary';
      syncBtn.textContent = 'Sync Documents Now';
      syncBtn.addEventListener('click', async () => {
        try {
          if (hostApi && hostApi.openLanAndSelectPeer) {
            $('peerDrawerBackdrop').classList.add('hidden');
            hostApi.openLanAndSelectPeer(p);
          }
        } catch (err) {
          if (hostApi) hostApi.notify(err.message || 'Peer sync failed.', 'warn');
        }
      });
      acts.appendChild(syncBtn);
      card.appendChild(acts);

      drawerList.appendChild(card);
    }
  }

  async function refreshConnectedPeers() {
    try {
      const lan = await window.opesDesktop.getLanStatus();
      renderConnectedPeersUI((lan && lan.peers) || [], lan);
    } catch {
      // ignore if LAN unavailable
    }
  }

  function handlePeerEvent(evt) {
    if (!evt || !evt.type) return;
    if (evt.type === 'peer_connected') {
      if (window.OpesSoundEngine) window.OpesSoundEngine.play('peer_connected');
      if (hostApi) {
        hostApi.toast(
          'Computer Connected on Hospital LAN',
          `${evt.deviceName || 'Workstation'} (${evt.address || 'LAN'})${evt.activeUser ? ' · ' + evt.activeUser : ''} joined the network.`,
          'ok',
        );
      }
      refreshConnectedPeers();
    } else if (evt.type === 'peer_disconnected') {
      if (window.OpesSoundEngine) window.OpesSoundEngine.play('peer_disconnected');
      if (hostApi) {
        hostApi.toast(
          'Computer Disconnected',
          `${evt.deviceName || 'Workstation'} went offline from the hospital LAN.`,
          'warn',
        );
      }
      refreshConnectedPeers();
    } else if (evt.type === 'document_received') {
      if (window.OpesSoundEngine) window.OpesSoundEngine.play('doc_received');
      if (hostApi) {
        hostApi.toast(
          'New Document Received',
          `Received "${evt.filename || 'document'}" from @${evt.fromActor || 'colleague'}${evt.fromComputer ? ' (' + evt.fromComputer + ')' : ''}.`,
          'ok',
        );
        hostApi.refreshSharedIfVisible();
      }
    } else if (evt.type === 'document_status_updated') {
      if (window.OpesSoundEngine) window.OpesSoundEngine.play('status_update');
      if (hostApi) {
        hostApi.toast(
          'Document Workflow Updated',
          `${evt.filename || 'Document'} → ${String(evt.status || '').replace(/_/g, ' ')}`,
          'ok',
        );
        hostApi.refreshSharedIfVisible();
      }
    }
  }

  // ─── 2. Fleet Governance Lock Gate & Status Badge ──────────────────────────
  function applyFleetState(fleet) {
    if (!fleet) return;
    const badge = $('presenceFleetBadge');
    const status = String(fleet.approvalStatus || fleet.accessStatus || 'APPROVED').toUpperCase();
    if (badge) {
      badge.textContent = `Fleet: ${status.replace(/_/g, ' ')}`;
    }
    const gate = $('fleetLockGate');
    if (!gate) return;

    const blocked = ['PENDING_APPROVAL', 'LOCKED', 'SUSPENDED', 'REVOKED'].includes(status);
    gate.classList.toggle('hidden', !blocked);
    if (!blocked) {
      const policy = fleet.policy || {};
      const printBtn = $('editorPrintBtn');
      const pdfBtn = $('editorPdfBtn');
      const studioTab = $('tabStudioBtn');
      if (printBtn) printBtn.disabled = policy.allowPrint === false;
      if (pdfBtn) pdfBtn.disabled = policy.allowPdfExport === false;
      if (studioTab) studioTab.classList.toggle('hidden', policy.allowTemplateStudio === false);
      return;
    }

    const lockBadge = $('fleetLockBadge');
    const lockTitle = $('fleetLockTitle');
    const lockReason = $('fleetLockReason');
    const lockWsId = $('fleetLockWsId');

    if (lockBadge) lockBadge.textContent = status.replace(/_/g, ' ');
    if (lockTitle) {
      lockTitle.textContent =
        status === 'PENDING_APPROVAL'
          ? 'Web Admin Approval Required'
          : status === 'REVOKED'
            ? 'Workstation Access Revoked'
            : status === 'SUSPENDED'
              ? 'Workstation Suspended by Web Admin'
              : 'Workstation Locked by Web Admin';
    }
    if (lockReason) {
      lockReason.textContent =
        fleet.statusReason ||
        fleet.lockReason ||
        'Your Hospital Web Administrator controls access to this desktop installation. Please ask an administrator to approve or unlock this workstation in the OPES CDMS Web Fleet Console.';
    }
    if (lockWsId) {
      lockWsId.textContent = `Workstation ID: ${fleet.workstationId || '—'}${fleet.lastHeartbeatAt ? ' · Last Check: ' + new Date(fleet.lastHeartbeatAt).toLocaleString() : ''}`;
    }
  }

  // ─── 3. Hospital Branding & Letterhead Studio ──────────────────────────────
  function readBrandingFromForm() {
    const base = brandingDraft || {};
    return {
      ...base,
      hospitalName: ($('brHospitalName') && $('brHospitalName').value.trim()) || 'OPES Medical Center',
      hospitalTagline: ($('brTagline') && $('brTagline').value.trim()) || '',
      addressLine1: ($('brAddress1') && $('brAddress1').value.trim()) || '',
      addressLine2: ($('brAddress2') && $('brAddress2').value.trim()) || '',
      cityCountry: ($('brCityCountry') && $('brCityCountry').value.trim()) || '',
      phonePrimary: ($('brPhonePrimary') && $('brPhonePrimary').value.trim()) || '',
      phoneEmergency: ($('brPhoneEmergency') && $('brPhoneEmergency').value.trim()) || '',
      email: ($('brEmail') && $('brEmail').value.trim()) || '',
      website: ($('brWebsite') && $('brWebsite').value.trim()) || '',
      mohLicenseNumber: ($('brMohLicense') && $('brMohLicense').value.trim()) || '',
      authorizationNumber: ($('brAuthNumber') && $('brAuthNumber').value.trim()) || '',
      regionalDelegation: ($('brRegionalDel') && $('brRegionalDel').value.trim()) || '',
      healthDistrict: ($('brHealthDistrict') && $('brHealthDistrict').value.trim()) || '',
      headerLayout: ($('brHeaderLayout') && $('brHeaderLayout').value) || 'CLASSIC',
      primaryColor: ($('brPrimaryHex') && $('brPrimaryHex').value.trim()) || '#073656',
      accentColor: ($('brAccentHex') && $('brAccentHex').value.trim()) || '#0f8b9d',
      showWatermark: Boolean($('brShowWatermark') && $('brShowWatermark').checked),
      watermarkOpacity: Number(($('brWatermarkOpacity') && $('brWatermarkOpacity').value) || 0.08),
      footerDisclaimer: ($('brFooterDisclaimer') && $('brFooterDisclaimer').value.trim()) || '',
      directorName: ($('brDirectorName') && $('brDirectorName').value.trim()) || '',
      directorTitle: ($('brDirectorTitle') && $('brDirectorTitle').value.trim()) || 'Hospital / Medical Director',
    };
  }

  function sanitizeBrandingImportJson(rawObj) {
    if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
      return {valid: false, error: 'Branding JSON must be an object.'};
    }
    const textKeys = [
      'hospitalName', 'hospitalTagline', 'addressLine1', 'addressLine2', 'cityCountry',
      'phonePrimary', 'phoneEmergency', 'email', 'website', 'mohLicenseNumber',
      'authorizationNumber', 'regionalDelegation', 'healthDistrict', 'footerDisclaimer',
      'directorName', 'directorTitle', 'defaultDirectorName', 'defaultDirectorTitle',
    ];
    const clean = {};
    let hasKnownField = false;
    for (const k of textKeys) {
      if (Object.prototype.hasOwnProperty.call(rawObj, k) && typeof rawObj[k] === 'string') {
        clean[k] = rawObj[k].slice(0, 300);
        hasKnownField = true;
      }
    }
    if (typeof rawObj.headerLayout === 'string') {
      const lay = rawObj.headerLayout.toUpperCase();
      clean.headerLayout = ['CLASSIC', 'CENTERED', 'MINIMAL'].includes(lay) ? lay : 'CLASSIC';
      hasKnownField = true;
    }
    if (typeof rawObj.primaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawObj.primaryColor.trim())) {
      clean.primaryColor = rawObj.primaryColor.trim();
      hasKnownField = true;
    }
    if (typeof rawObj.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawObj.accentColor.trim())) {
      clean.accentColor = rawObj.accentColor.trim();
      hasKnownField = true;
    }
    if (typeof rawObj.showWatermark === 'boolean') {
      clean.showWatermark = rawObj.showWatermark;
      hasKnownField = true;
    }
    if (rawObj.watermarkOpacity !== undefined && rawObj.watermarkOpacity !== null) {
      const num = Number(rawObj.watermarkOpacity);
      if (Number.isFinite(num)) {
        clean.watermarkOpacity = Math.max(0.02, Math.min(0.25, num));
        hasKnownField = true;
      }
    }
    for (const imgKey of ['logoDataUrl', 'officialSealDataUrl', 'watermarkDataUrl', 'directorSignatureDataUrl']) {
      if (Object.prototype.hasOwnProperty.call(rawObj, imgKey) && typeof rawObj[imgKey] === 'string') {
        const val = rawObj[imgKey].trim();
        if (!val || /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(val)) {
          clean[imgKey] = val;
          hasKnownField = true;
        }
      }
    }
    if (!hasKnownField) {
      return {valid: false, error: 'JSON file contains no valid hospital branding fields.'};
    }
    return {valid: true, branding: clean};
  }

  function populateBrandingForm(b) {
    brandingDraft = Object.assign({}, b || {});
    const setVal = (id, v) => {
      const el = $(id);
      if (el) el.value = v || '';
    };
    setVal('brHospitalName', brandingDraft.hospitalName);
    setVal('brTagline', brandingDraft.hospitalTagline);
    setVal('brAddress1', brandingDraft.addressLine1);
    setVal('brAddress2', brandingDraft.addressLine2);
    setVal('brCityCountry', brandingDraft.cityCountry);
    setVal('brPhonePrimary', brandingDraft.phonePrimary);
    setVal('brPhoneEmergency', brandingDraft.phoneEmergency);
    setVal('brEmail', brandingDraft.email);
    setVal('brWebsite', brandingDraft.website);
    setVal('brMohLicense', brandingDraft.mohLicenseNumber);
    setVal('brAuthNumber', brandingDraft.authorizationNumber);
    setVal('brRegionalDel', brandingDraft.regionalDelegation);
    setVal('brHealthDistrict', brandingDraft.healthDistrict);
    setVal('brHeaderLayout', brandingDraft.headerLayout || 'CLASSIC');
    const pri = /^#[0-9a-fA-F]{6}$/.test(brandingDraft.primaryColor || '') ? brandingDraft.primaryColor : '#073656';
    const acc = /^#[0-9a-fA-F]{6}$/.test(brandingDraft.accentColor || '') ? brandingDraft.accentColor : '#0f8b9d';
    setVal('brPrimaryColor', pri);
    setVal('brPrimaryHex', pri);
    setVal('brAccentColor', acc);
    setVal('brAccentHex', acc);
    if ($('brShowWatermark')) $('brShowWatermark').checked = brandingDraft.showWatermark !== false;
    const op = Number(brandingDraft.watermarkOpacity) || 0.08;
    if ($('brWatermarkOpacity')) $('brWatermarkOpacity').value = String(op);
    if ($('brWatermarkOpacityVal')) $('brWatermarkOpacityVal').textContent = Math.round(op * 100) + '%';
    setVal('brFooterDisclaimer', brandingDraft.footerDisclaimer);
    setVal('brDirectorName', brandingDraft.directorName || brandingDraft.defaultDirectorName);
    setVal('brDirectorTitle', brandingDraft.directorTitle || brandingDraft.defaultDirectorTitle);

    const setImg = (id, src, fallback) => {
      const img = $(id);
      if (!img) return;
      if (src) {
        img.src = src;
        img.classList.remove('hidden');
      } else if (fallback) {
        img.src = fallback;
        img.classList.remove('hidden');
      } else {
        img.src = '';
        img.classList.add('hidden');
      }
    };
    setImg('brLogoPreview', brandingDraft.logoDataUrl, '../assets/opes-seal.png');
    setImg('brSealPreview', brandingDraft.officialSealDataUrl, '');
    setImg('brWatermarkPreview', brandingDraft.watermarkDataUrl, '');
    setImg('brDirSigPreview', brandingDraft.directorSignatureDataUrl, '');

    renderBrandingLivePreview();
  }

  function readSharedPrintPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem('opes_print_prefs_v1') || '{}');
      return {
        density: ['compact', 'comfortable', 'spacious'].includes(raw.density) ? raw.density : 'comfortable',
        margins: ['narrow', 'normal', 'wide'].includes(raw.margins) ? raw.margins : 'normal',
        showHeader: raw.showHeader !== false,
        showWatermark: raw.showWatermark !== false,
        showFooter: raw.showFooter !== false,
      };
    } catch {
      return {density: 'comfortable', margins: 'normal', showHeader: true, showWatermark: true, showFooter: true};
    }
  }

  function writeSharedPrintPrefs(partial) {
    const next = Object.assign({}, readSharedPrintPrefs(), partial || {});
    try {
      localStorage.setItem('opes_print_prefs_v1', JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('opes-print-prefs-changed', {detail: next}));
    } catch {
      // ignore storage errors
    }
    return next;
  }

  function renderBrandingLivePreview() {
    const mount = $('brandingLivePreview');
    if (!mount || !window.OpesPaperEngine) return;
    const b = readBrandingFromForm();
    const prefs = readSharedPrintPrefs();

    if ($('brandingPreviewDensity')) $('brandingPreviewDensity').value = prefs.density;
    if ($('brandingPreviewHeaderCb')) $('brandingPreviewHeaderCb').checked = prefs.showHeader;
    if ($('brandingPreviewWatermarkCb')) $('brandingPreviewWatermarkCb').checked = prefs.showWatermark;
    if ($('brandingPreviewFooterCb')) $('brandingPreviewFooterCb').checked = prefs.showFooter;

    mount.classList.remove(
      'sheet-density-compact',
      'sheet-density-comfortable',
      'sheet-density-spacious',
      'sheet-margin-narrow',
      'sheet-margin-normal',
      'sheet-margin-wide',
    );
    mount.classList.add('sheet-density-' + prefs.density, 'sheet-margin-' + prefs.margins);

    if ($('brandingPreviewStatus')) {
      const opPct = Math.round((Number(b.watermarkOpacity) || 0.08) * 100);
      $('brandingPreviewStatus').textContent = `${b.headerLayout || 'CLASSIC'} · ${b.primaryColor || '#073656'} · ${opPct}%`;
    }

    mount.textContent = '';
    window.OpesPaperEngine.applyBrandingTheme(mount, b);

    if (prefs.showWatermark && b.showWatermark !== false) {
      const wm = window.OpesPaperEngine.buildWatermarkElement(b);
      if (wm) mount.appendChild(wm);
    }

    if (prefs.showHeader) {
      const lh = window.OpesPaperEngine.buildBrandedLetterhead(b, {
        templateCode: 'CLIN-ADM-001',
        version: '2.0',
        departmentCode: 'MED',
        uid: 'DOC-2026-PREVIEW',
        status: 'FINALIZED',
        copyStamp: 'ORIGINAL',
      });
      mount.appendChild(lh);
    }

    const banner = document.createElement('div');
    banner.className = 'paper-doc-banner';
    const bTitle = document.createElement('span');
    bTitle.className = 'paper-doc-banner-title';
    bTitle.textContent = 'Sample Clinical Admission & Consent Form';
    const bCode = document.createElement('span');
    bCode.className = 'paper-doc-banner-badge';
    bCode.textContent = 'A4 · OFFICIAL';
    banner.appendChild(bTitle);
    banner.appendChild(bCode);
    mount.appendChild(banner);

    const demoSections = [
      {title: 'Allergies & Critical Red Flags', tone: 'critical', sample: 'Penicillin anaphylaxis — CRITICAL'},
      {title: 'Triage Vital Signs', tone: 'vitals', sample: 'BP: 128/82 mmHg · HR: 78 bpm · SpO2: 99%'},
      {title: 'Prescriptions & Treatment Plan', tone: 'medication', sample: 'Paracetamol 1g PO Q8H × 5 days'},
    ];
    for (const s of demoSections) {
      const sec = document.createElement('div');
      sec.className = `paper-section tone-${s.tone}`;
      const hd = document.createElement('div');
      hd.className = 'paper-section-head';
      const st = document.createElement('span');
      st.textContent = s.title;
      const tg = document.createElement('span');
      tg.className = 'paper-section-tag';
      tg.textContent = window.OpesPaperEngine.TONE_META[s.tone].label;
      hd.appendChild(st);
      hd.appendChild(tg);
      const bd = document.createElement('div');
      bd.className = 'paper-section-body row-sub';
      bd.textContent = s.sample;
      sec.appendChild(hd);
      sec.appendChild(bd);
      mount.appendChild(sec);
    }

    if (b.directorSignatureDataUrl || b.officialSealDataUrl || b.directorName) {
      const dirBlock = window.OpesPaperEngine.buildDirectorSignoffBlock(
        {
          signedBy: b.directorName || 'Hospital Medical Director',
          title: b.directorTitle || 'Hospital / Medical Director',
          signedAt: new Date().toISOString(),
          signatureDataUrl: b.directorSignatureDataUrl || '',
          officialSealDataUrl: b.officialSealDataUrl || '',
          note: 'Approved & sealed with hospital crest',
        },
        b,
      );
      if (dirBlock) mount.appendChild(dirBlock);
    }

    if (prefs.showFooter && b.footerDisclaimer) {
      const ft = document.createElement('div');
      ft.className = 'a4-footer';
      const sp = document.createElement('span');
      sp.textContent = b.footerDisclaimer;
      ft.appendChild(sp);
      mount.appendChild(ft);
    }
  }

  async function loadBrandingPanel() {
    const b = await window.opesDesktop.getHospitalBranding();
    populateBrandingForm(b);
  }

  // ─── 4. Receipts, Proforma & Quotations Hub (Pure CDMS Document Templates) ─
  let activeReceiptFilter = 'ALL';
  let activeReceiptStatusFilter = 'ALL';

  function extractDocAmount(doc) {
    if (!doc) return null;
    const fd = doc.formData || doc.form_data || {};
    let parsed = fd;
    if (typeof fd === 'string') {
      try {
        parsed = JSON.parse(fd);
      } catch {
        parsed = {};
      }
    }
    if (!parsed || typeof parsed !== 'object') return null;
    for (const key of Object.keys(parsed)) {
      if (/grand_?total|total_?amount|net_?total|amount_?due|amount_?paid|total$/i.test(key)) {
        const n = parseFloat(String(parsed[key] || '').replace(/[^0-9.-]/g, ''));
        if (Number.isFinite(n) && n > 0) return n;
      }
    }
    let sum = 0;
    let found = false;
    for (const val of Object.values(parsed)) {
      if (!Array.isArray(val)) continue;
      for (const row of val) {
        if (!row || typeof row !== 'object') continue;
        for (const [rk, rv] of Object.entries(row)) {
          if (/total|amount|montant/i.test(rk)) {
            const n = parseFloat(String(rv || '').replace(/[^0-9.-]/g, ''));
            if (Number.isFinite(n) && n > 0) {
              sum += n;
              found = true;
            }
          }
        }
      }
    }
    return found ? sum : null;
  }

  function classifyFinancialDoc(d) {
    const hay = `${d.template_code || ''} ${d.title || ''}`.toUpperCase();
    if (hay.includes('PROFORMA') || hay.includes('FIN-PRO')) return 'PROFORMA';
    if (hay.includes('QUOT') || hay.includes('FIN-QUO')) return 'QUOTATION';
    if (hay.includes('INVOICE') || hay.includes('STATEMENT') || hay.includes('FIN-INV')) return 'INVOICE';
    return 'RECEIPT';
  }

  function getReceiptPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem('opes_receipt_prefs_v1') || '{}');
      const currency = ['XAF', 'USD', 'EUR', 'GBP', 'NGN', 'GHS'].includes(raw.currency) ? raw.currency : 'XAF';
      const taxRate = Math.max(0, Math.min(50, Number(raw.taxRate || 0) || 0));
      return {currency, taxRate};
    } catch {
      return {currency: 'XAF', taxRate: 0};
    }
  }

  function computeReceiptTaxSummary(totalAmount, taxRate, currency) {
    const total = Number(totalAmount || 0) || 0;
    const rate = Math.max(0, Math.min(50, Number(taxRate || 0) || 0));
    const cur = String(currency || 'XAF').toUpperCase();
    const taxAmount = Math.round(total * (rate / 100) * 100) / 100;
    return {
      currency: cur,
      taxRate: rate,
      total,
      taxAmount,
      formattedTotal: total.toLocaleString(undefined, {maximumFractionDigits: 2}) + ' ' + cur,
      formattedTax: taxAmount.toLocaleString(undefined, {maximumFractionDigits: 2}) + ' ' + cur,
    };
  }

  let receiptSettingsWired = false;
  let lastFilteredFinancialDocs = [];

  function buildReceiptsLedgerCsvRows(docs, currency, amountFn) {
    const cur = String(currency || 'XAF').toUpperCase();
    return (Array.isArray(docs) ? docs : []).map((d) => {
      const amt = typeof amountFn === 'function' ? amountFn(d) : null;
      return [
        String((d && d.uid) || ''),
        String((d && d.template_code) || ''),
        String((d && d.title) || ''),
        String((d && d.patient_name) || ''),
        String((d && d.patient_mrn) || ''),
        String((d && d.status) || 'DRAFT'),
        cur,
        amt !== null && Number.isFinite(amt) ? String(amt) : '',
        String((d && d.updated_at) || ''),
      ];
    });
  }

  function printDailyReceiptsSummary() {
    const docs = Array.isArray(lastFilteredFinancialDocs) ? lastFilteredFinancialDocs : [];
    const tr = hostApi && typeof hostApi.t === 'function' ? hostApi.t : (k) => k;
    if (!docs.length) {
      if (hostApi && hostApi.showPanelNotice) {
        hostApi.showPanelNotice('syncBanner', tr('toastReceiptsSummaryEmpty'), 'warn');
      }
      return;
    }
    const container = $('batchPrintContainer');
    if (!container) return;
    container.textContent = '';
    const prefs = getReceiptPrefs();
    let subtotal = 0;
    for (const d of docs) {
      const amt = extractDocAmount(d);
      if (amt !== null) subtotal += amt;
    }
    const taxSummary = computeReceiptTaxSummary(subtotal, prefs.taxRate, prefs.currency);
    const boot = (hostApi && typeof hostApi.getBootState === 'function' && hostApi.getBootState()) || {};
    const branding = boot.branding || {};

    const sheet = document.createElement('section');
    sheet.className = 'batch-print-sheet paper-sheet';
    if (window.OpesPaperEngine) {
      window.OpesPaperEngine.applyBrandingTheme(sheet, branding);
      const lh = window.OpesPaperEngine.buildBrandedLetterhead(branding, {
        templateCode: 'FIN-DAILY',
        version: '1.0',
        departmentCode: 'FIN',
        uid: 'SUMMARY-' + new Date().toISOString().slice(0, 10),
        status: 'SUMMARY',
        copyStamp: 'LOG',
      });
      sheet.appendChild(lh);
    }

    const banner = document.createElement('div');
    banner.className = 'batch-doc-banner';
    const bTitle = document.createElement('span');
    bTitle.textContent = 'Daily Financial & Cash Desk Summary';
    const bCount = document.createElement('span');
    bCount.textContent = docs.length + ' document(s)';
    banner.appendChild(bTitle);
    banner.appendChild(bCount);
    sheet.appendChild(banner);

    const meta = document.createElement('div');
    meta.className = 'dispatch-slip-meta';
    for (const txt of [
      'Printed: ' + new Date().toLocaleString(),
      'Currency: ' + prefs.currency,
      'Subtotal: ' + taxSummary.formattedTotal,
      'Est. Tax (' + prefs.taxRate + '%): ' + taxSummary.formattedTax,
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
    for (const h of ['#', 'UID', 'Title', 'Patient / Client', 'Status', 'Amount (' + prefs.currency + ')']) {
      const th = document.createElement('th');
      th.textContent = h;
      hr.appendChild(th);
    }
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    docs.forEach((d, idx) => {
      const trEl = document.createElement('tr');
      const amt = extractDocAmount(d);
      const vals = [
        String(idx + 1),
        String(d.uid || '—'),
        String(d.title || d.template_code || '—'),
        String(d.patient_name || '—'),
        String(d.status || 'DRAFT'),
        amt !== null ? amt.toLocaleString() : '—',
      ];
      vals.forEach((v) => {
        const td = document.createElement('td');
        td.textContent = v;
        trEl.appendChild(td);
      });
      tbody.appendChild(trEl);
    });
    table.appendChild(tbody);
    sheet.appendChild(table);

    const signRow = document.createElement('div');
    signRow.className = 'dispatch-slip-sign';
    for (const lbl of ['Cashier / Billing Clerk', 'Accountant Review', 'Hospital Director']) {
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

  async function loadReceiptsHub() {
    const wrap = $('receiptsLedgerWrap');
    if (!wrap) return;
    const prefs = getReceiptPrefs();
    if ($('rcpCurrencySelect')) $('rcpCurrencySelect').value = prefs.currency;
    if ($('rcpTaxRateInput')) $('rcpTaxRateInput').value = String(prefs.taxRate);
    if (!receiptSettingsWired && $('rcpSaveSettingsBtn')) {
      receiptSettingsWired = true;
      $('rcpSaveSettingsBtn').addEventListener('click', () => {
        const nextCur = ($('rcpCurrencySelect') && $('rcpCurrencySelect').value) || 'XAF';
        const nextTax = Math.max(0, Math.min(50, Number(($('rcpTaxRateInput') && $('rcpTaxRateInput').value) || 0) || 0));
        try {
          localStorage.setItem('opes_receipt_prefs_v1', JSON.stringify({currency: nextCur, taxRate: nextTax}));
        } catch {
          // ignore storage quota errors
        }
        if (hostApi && hostApi.toast) {
          hostApi.toast('Receipt Settings Saved', nextCur + ' · Tax ' + nextTax + '%', 'ok');
        }
        loadReceiptsHub();
      });
    }

    const docs = await window.opesDesktop.listLocalDocuments();
    const q = ($('receiptsSearchInput') && $('receiptsSearchInput').value.trim().toLowerCase()) || '';

    const allFinDocs = (docs || []).filter((d) => {
      return (
        String(d.department_code || '').toUpperCase() === 'FIN' ||
        /^FIN-/i.test(String(d.template_code || '')) ||
        /receipt|proforma|quotation|invoice|billing|voucher|cash/i.test(String(d.title || '') + ' ' + String(d.template_code || ''))
      );
    });

    const finalizedCount = allFinDocs.filter((d) => String(d.status || '').toUpperCase() === 'FINALIZED').length;
    const reviewCount = allFinDocs.filter((d) => String(d.status || '').toUpperCase() === 'IN_REVIEW').length;
    const draftCount = allFinDocs.filter((d) => String(d.status || 'DRAFT').toUpperCase() === 'DRAFT').length;
    const rcpLbl = (k, fb) => {
      const v = hostApi && typeof hostApi.t === 'function' ? hostApi.t(k) : '';
      return v && v !== k ? v : fb;
    };
    if ($('rcpStatusAllPill')) $('rcpStatusAllPill').textContent = rcpLbl('rcpStatusAllLabel', 'All') + ' (' + allFinDocs.length + ')';
    if ($('rcpStatusDraftPill')) $('rcpStatusDraftPill').textContent = rcpLbl('rcpStatusDraftLabel', 'Draft') + ' (' + draftCount + ')';
    if ($('rcpStatusReviewPill')) $('rcpStatusReviewPill').textContent = rcpLbl('rcpStatusReviewLabel', 'In Review') + ' (' + reviewCount + ')';
    if ($('rcpStatusFinalPill')) $('rcpStatusFinalPill').textContent = rcpLbl('rcpStatusFinalLabel', 'Finalized') + ' (' + finalizedCount + ')';

    let totalValue = 0;
    let hasAnyValue = false;
    for (const d of allFinDocs) {
      const amt = extractDocAmount(d);
      if (amt !== null) {
        totalValue += amt;
        hasAnyValue = true;
      }
    }
    const taxSummary = computeReceiptTaxSummary(totalValue, prefs.taxRate, prefs.currency);
    if ($('rcpStatTotal')) $('rcpStatTotal').textContent = String(allFinDocs.length);
    if ($('rcpStatFinalized')) $('rcpStatFinalized').textContent = String(finalizedCount);
    if ($('rcpStatDrafts')) $('rcpStatDrafts').textContent = String(draftCount);
    if ($('rcpStatValue')) {
      $('rcpStatValue').textContent = hasAnyValue ? taxSummary.formattedTotal : '—';
    }
    if ($('rcpStatTax')) {
      $('rcpStatTax').textContent = hasAnyValue ? taxSummary.formattedTax + ' (' + prefs.taxRate + '%)' : prefs.taxRate + '%';
    }

    const financialDocs = allFinDocs.filter((d) => {
      if (activeReceiptFilter !== 'ALL' && classifyFinancialDoc(d) !== activeReceiptFilter) return false;
      const st = String(d.status || 'DRAFT').toUpperCase();
      if (activeReceiptStatusFilter !== 'ALL' && st !== activeReceiptStatusFilter) return false;
      if (!q) return true;
      return `${d.title || ''} ${d.patient_name || ''} ${d.patient_mrn || ''} ${d.uid || ''} ${d.template_code || ''}`
        .toLowerCase()
        .includes(q);
    });
    lastFilteredFinancialDocs = financialDocs;

    wrap.textContent = '';
    if (!financialDocs.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      const strong = document.createElement('strong');
      strong.textContent = allFinDocs.length
        ? 'No matching financial documents for this filter'
        : 'No receipts, proforma invoices, or quotations issued yet';
      const sub = document.createElement('span');
      sub.textContent = allFinDocs.length
        ? 'Try switching the filter pill back to "All" or clearing the search box.'
        : 'Click "Issue" or "Preview" on any template card above (80mm Thermal, 58mm Mini, A6 Slip, Proforma Invoice, Quotation, or Billing Statement).';
      empty.appendChild(strong);
      empty.appendChild(sub);
      wrap.appendChild(empty);
      return;
    }

    const tbl = document.createElement('table');
    tbl.className = 'table-editor';
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    for (const h of ['Date', 'Type / Code', 'Client / Patient', 'Amount (' + prefs.currency + ')', 'Ref / UID', 'Status', 'Actions']) {
      const th = document.createElement('th');
      th.textContent = h;
      htr.appendChild(th);
    }
    thead.appendChild(htr);
    tbl.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const d of financialDocs.slice(0, 60)) {
      const tr = document.createElement('tr');
      const amt = extractDocAmount(d);
      const cells = [
        d.updated_at ? new Date(d.updated_at).toLocaleDateString() : '—',
        `${d.title || d.template_code} (${d.template_code})`,
        d.patient_name || 'Walk-in Client',
        amt !== null ? amt.toLocaleString(undefined, {maximumFractionDigits: 2}) + ' ' + prefs.currency : '—',
        d.uid || '—',
      ];
      for (const c of cells) {
        const td = document.createElement('td');
        td.textContent = c;
        tr.appendChild(td);
      }
      const statusTd = document.createElement('td');
      const statusVal = String(d.status || 'DRAFT').toUpperCase();
      const badge = document.createElement('span');
      badge.className =
        'rcp-status-badge ' +
        (statusVal === 'FINALIZED' ? 'is-final' : statusVal === 'IN_REVIEW' ? 'is-review' : 'is-draft');
      badge.textContent = statusVal === 'IN_REVIEW' ? 'IN REVIEW' : statusVal;
      statusTd.appendChild(badge);
      tr.appendChild(statusTd);
      const actTd = document.createElement('td');
      const actRow = document.createElement('div');
      actRow.className = 'toolbar-controls';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn-sm btn-sm-primary';
      openBtn.textContent = 'Open / Edit';
      openBtn.addEventListener('click', async () => {
        const full = await window.opesDesktop.getLocalDocument(d.uid);
        if (full && hostApi) hostApi.openEditor(full.template_code, full, 'edit');
      });

      const printBtn = document.createElement('button');
      printBtn.type = 'button';
      printBtn.className = 'btn-sm';
      printBtn.textContent = 'Print Preview';
      printBtn.addEventListener('click', async () => {
        const full = await window.opesDesktop.getLocalDocument(d.uid);
        if (full && hostApi) hostApi.openEditor(full.template_code, full, 'preview');
      });

      const dupBtn = document.createElement('button');
      dupBtn.type = 'button';
      dupBtn.className = 'btn-sm';
      dupBtn.textContent = 'Duplicate';
      dupBtn.addEventListener('click', async () => {
        const full = await window.opesDesktop.getLocalDocument(d.uid);
        if (!full || !hostApi) return;
        const copyDoc = {
          ...full,
          uid: null,
          status: 'DRAFT',
          encounter_number: '',
        };
        hostApi.openEditor(full.template_code, copyDoc, 'edit');
      });

      actRow.appendChild(openBtn);
      actRow.appendChild(printBtn);
      actRow.appendChild(dupBtn);
      actTd.appendChild(actRow);
      tr.appendChild(actTd);
      tbody.appendChild(tr);
    }
    tbl.appendChild(tbody);
    wrap.appendChild(tbl);
  }

  // ─── 5. Editor Collaboration Drawer (Comments, Versions, Logs) & Director Sign ─
  async function loadEditorCollabData() {
    const active = hostApi ? hostApi.getActiveEditor() : null;
    const commentsList = $('editorCommentsList');
    const versionsList = $('editorVersionsList');
    const logsList = $('editorLogsList');
    if (!commentsList || !versionsList || !logsList) return;

    if (!active || !active.uid) {
      for (const el of [commentsList, versionsList, logsList]) {
        el.textContent = '';
        const box = document.createElement('div');
        box.className = 'row-sub';
        box.textContent = 'Save this document first to enable threaded comments, version history snapshots, and document audit logs.';
        el.appendChild(box);
      }
      return;
    }

    const [comments, versions, audit] = await Promise.all([
      window.opesDesktop.listDocumentComments(active.uid).catch(() => []),
      window.opesDesktop.listDocumentVersions(active.uid).catch(() => []),
      window.opesDesktop.getAuditTrail().catch(() => ({events: []})),
    ]);

    commentsList.textContent = '';
    if (!comments.length) {
      const p = document.createElement('div');
      p.className = 'row-sub';
      p.textContent = 'No comments yet. Post a review note or clinical handoff comment above.';
      commentsList.appendChild(p);
    } else {
      for (const c of comments) {
        const row = document.createElement('div');
        row.className = 'doc-row';
        const main = document.createElement('div');
        main.className = 'row-main';
        const title = document.createElement('div');
        title.className = 'row-title';
        title.textContent = `${c.actorName || c.authorName || c.actor || 'Staff'} (${c.role || c.authorRole || 'STAFF'}) · ${c.createdAt ? new Date(c.createdAt).toLocaleString() : ''}`;
        const body = document.createElement('div');
        body.className = 'row-sub mt-6';
        body.textContent = c.text;
        main.appendChild(title);
        main.appendChild(body);
        row.appendChild(main);
        commentsList.appendChild(row);
      }
    }

    versionsList.textContent = '';
    if (!versions.length) {
      const p = document.createElement('div');
      p.className = 'row-sub';
      p.textContent = 'Version snapshots are recorded automatically every time you save or Director-sign this document.';
      versionsList.appendChild(p);
    } else {
      for (const v of versions) {
        const row = document.createElement('div');
        row.className = 'doc-row';
        const main = document.createElement('div');
        main.className = 'row-main';
        const title = document.createElement('div');
        title.className = 'row-title';
        title.textContent = `v${v.versionNumber} · ${v.status || 'DRAFT'} · ${v.note || 'Saved'}`;
        const sub = document.createElement('div');
        sub.className = 'row-sub';
        sub.textContent = `By ${v.actor || 'Staff'} (${v.role || ''}) · ${v.savedAt ? new Date(v.savedAt).toLocaleString() : ''}${v.sha256 ? ' · SHA: ' + String(v.sha256).slice(0, 12) + '…' : ''}`;
        main.appendChild(title);
        main.appendChild(sub);
        row.appendChild(main);
        versionsList.appendChild(row);
      }
    }

    logsList.textContent = '';
    const events = Array.isArray(audit && audit.events) ? audit.events : [];
    const docEvents = events.filter(
      (ev) => String(ev.target_id || '') === active.uid || String(ev.detail || '').includes(active.uid),
    );
    if (!docEvents.length) {
      const p = document.createElement('div');
      p.className = 'row-sub';
      p.textContent = 'No specific SHA-256 audit events recorded for this UID yet.';
      logsList.appendChild(p);
    } else {
      for (const ev of docEvents.slice(0, 40)) {
        const row = document.createElement('div');
        row.className = 'doc-row';
        const main = document.createElement('div');
        main.className = 'row-main';
        const title = document.createElement('div');
        title.className = 'row-title';
        title.textContent = `${ev.event_type} · ${ev.actor || 'System'}`;
        const sub = document.createElement('div');
        sub.className = 'row-sub';
        sub.textContent = `${ev.created_at ? new Date(ev.created_at).toLocaleString() : ''} · ${ev.detail || ''}`;
        main.appendChild(title);
        main.appendChild(sub);
        row.appendChild(main);
        logsList.appendChild(row);
      }
    }
  }

  function setCollabTab(tab) {
    activeCollabTab = tab;
    const map = [
      ['comments', 'collabTabCommentsBtn', 'collabCommentsPane'],
      ['versions', 'collabTabVersionsBtn', 'collabVersionsPane'],
      ['logs', 'collabTabLogsBtn', 'collabLogsPane'],
    ];
    for (const [k, btnId, paneId] of map) {
      const btn = $(btnId);
      const pane = $(paneId);
      if (btn) btn.classList.toggle('active', k === tab);
      if (pane) pane.classList.toggle('hidden', k !== tab);
    }
  }

  async function openDirectorSignModal() {
    const active = hostApi ? hostApi.getActiveEditor() : null;
    if (!active) return;
    if (!active.uid) {
      const saved = await hostApi.saveActiveDocument();
      if (!saved || !saved.uid) return;
    }

    dirModalOverrideSig = '';
    const state = hostApi.getBootState();
    const staff = (state && state.activeStaff) || {};
    const branding = (state && state.branding) || (await window.opesDesktop.getHospitalBranding());
    let profile = null;
    if (staff.username || staff.staffId) {
      profile = await window.opesDesktop.getStaffProfile(staff.username || staff.staffId).catch(() => null);
    }

    if ($('dirSignName')) {
      $('dirSignName').value = staff.fullName || branding.directorName || '';
    }
    if ($('dirSignRoleTitle')) {
      $('dirSignRoleTitle').value =
        (profile && profile.title) || branding.directorTitle || 'Hospital / Medical Director';
    }
    if ($('dirSignNote')) $('dirSignNote').value = '';
    if ($('dirSignUploadFile')) $('dirSignUploadFile').value = '';

    const sig = (profile && profile.signatureDataUrl) || (branding && branding.directorSignatureDataUrl) || '';
    const img = $('dirSignPreviewImg');
    const warn = $('dirSignMissingWarn');
    if (img && warn) {
      if (sig) {
        img.src = sig;
        img.classList.remove('hidden');
        warn.classList.add('hidden');
      } else {
        img.src = '';
        img.classList.add('hidden');
        warn.classList.remove('hidden');
      }
    }
    const modal = $('directorSignModal');
    modal.classList.remove('hidden');
    if (hostApi && typeof hostApi.focusModal === 'function') {
      hostApi.focusModal(modal);
    }
  }

  // ─── 6. Shared Folder Received / Sent / Pending Director + Lifecycle UI ────
  function setSharedDirectionTab(tab) {
    activeSharedDirectionTab = tab;
    const map = [
      ['RECEIVED', 'sharedTabReceivedBtn'],
      ['SENT', 'sharedTabSentBtn'],
      ['PENDING_DIRECTOR', 'sharedTabDirectorBtn'],
      ['ALL', 'sharedTabAllBtn'],
    ];
    for (const [k, id] of map) {
      const btn = $(id);
      if (btn) btn.classList.toggle('active', k === tab);
    }
    if (hostApi) hostApi.reloadSharedFolder();
  }

  function filterSharedItemsByTab(items, activeUsername, activeRole) {
    const u = String(activeUsername || '').toLowerCase();
    const list = Array.isArray(items) ? items : [];
    const summaryEl = $('sharedDirectionSummary');

    let filtered = list;
    if (activeSharedDirectionTab === 'RECEIVED') {
      filtered = list.filter((it) => {
        const fromMe = u && String(it.from_actor || '').toLowerCase() === u;
        const toMe = u && String(it.to_username || '').toLowerCase() === u;
        const toMyRole =
          activeRole &&
          (String(it.target_desk || '').toUpperCase() === String(activeRole).toUpperCase() ||
            String(it.target_desk || '').toUpperCase() === 'ALL_DEPARTMENTS');
        return toMe || (!fromMe && (toMyRole || !u));
      });
    } else if (activeSharedDirectionTab === 'SENT') {
      filtered = list.filter((it) => !u || String(it.from_actor || '').toLowerCase() === u);
    } else if (activeSharedDirectionTab === 'PENDING_DIRECTOR') {
      filtered = list.filter(
        (it) =>
          (String(it.target_desk || '').toUpperCase() === 'DIRECTOR' ||
            String(it.instruction_type || '').toUpperCase() === 'SIGN_AND_RETURN') &&
          !['TREATED', 'RETURNED', 'APPROVED', 'PRINTED_DELIVERED'].includes(String(it.status || '').toUpperCase()),
      );
    }

    if (summaryEl) {
      const tr = hostApi && typeof hostApi.t === 'function' ? hostApi.t : (k) => k;
      const viewLabels = {
        RECEIVED: tr('sharedTabReceived'),
        SENT: tr('sharedTabSent'),
        PENDING_DIRECTOR: tr('sharedTabDirector'),
        ALL: tr('sharedTabAll'),
      };
      const viewText = viewLabels[activeSharedDirectionTab] || activeSharedDirectionTab.replace(/_/g, ' ');
      const tpl = tr('sharedSummaryTpl');
      if (tpl && tpl !== 'sharedSummaryTpl') {
        summaryEl.textContent = tpl
          .replace('{shown}', String(filtered.length))
          .replace('{total}', String(list.length))
          .replace('{view}', viewText);
      } else {
        summaryEl.textContent = `Showing ${filtered.length} of ${list.length} shared file(s) · View: ${viewText}`;
      }
    }
    return filtered;
  }

  function decorateSharedCard(card, item, activeUsername) {
    const lc = item.lifecycle || {};
    const stage = String(lc.lifecycleStage || lc.stage || 'RECEIVED').toUpperCase();
    const isMineSent = activeUsername && String(item.from_actor || '').toLowerCase() === String(activeUsername).toLowerCase();

    // 1. Prominent "Received From" / "Sent To" Provenance Banner
    const prov = document.createElement('div');
    prov.className = 'received-from-banner';
    const leftTxt = document.createElement('span');
    leftTxt.textContent = isMineSent
      ? `Sent by You (@${item.from_actor}) → ${item.to_username ? '@' + item.to_username : item.target_desk}`
      : `Received from: @${item.from_actor || 'colleague'} (${item.from_role || 'STAFF'})${lc.fromComputer ? ' · Computer: ' + lc.fromComputer : ''}`;
    const rightTxt = document.createElement('span');
    rightTxt.className = '';
    rightTxt.textContent = lc.treatedAt
      ? `Treated ${new Date(lc.treatedAt).toLocaleString()}`
      : lc.acknowledgedAt
        ? `Acknowledged by ${lc.acknowledgedBy || 'staff'}`
        : 'Awaiting Receipt Acknowledgement';
    prov.appendChild(leftTxt);
    prov.appendChild(rightTxt);
    card.insertBefore(prov, card.firstChild);

    // 2. Visual 5-Step Lifecycle Stepper
    const steps = [
      {key: 'RECEIVED', label: '1. Received'},
      {key: 'ACKNOWLEDGED', label: '2. Acknowledged'},
      {key: 'IN_TREATMENT', label: '3. In Treatment'},
      {key: 'DIRECTOR_SIGNED', label: '4. Director Signed'},
      {key: 'TREATED', label: '5. Treated'},
    ];
    const order = steps.map((s) => s.key);
    const curIdx = Math.max(0, order.indexOf(stage));

    const stepper = document.createElement('div');
    stepper.className = 'lifecycle-stepper';
    steps.forEach((st, idx) => {
      const sp = document.createElement('span');
      sp.className =
        idx < curIdx ? 'lifecycle-step done' : idx === curIdx ? 'lifecycle-step active' : 'lifecycle-step';
      sp.textContent = st.label;
      stepper.appendChild(sp);
    });
    card.appendChild(stepper);

    // 3. One-Click Document Receiving & Treatment Lifecycle Buttons
    const bar = document.createElement('div');
    bar.className = 'toolbar-controls mt-8';

    const makeActionBtn = (label, nextStage, cls) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls || 'btn-sm';
      b.textContent = label;
      b.addEventListener('click', async () => {
        try {
          await window.opesDesktop.updateSharedLifecycle({
            id: item.id,
            stage: nextStage,
            directorSigned: nextStage === 'DIRECTOR_SIGNED',
          });
          if (window.OpesSoundEngine) {
            window.OpesSoundEngine.play(nextStage === 'DIRECTOR_SIGNED' ? 'director_signed' : 'status_update');
          }
          if (hostApi) {
            hostApi.notify(`Updated "${item.filename}" → ${label}.`, 'ok');
            hostApi.reloadSharedFolder();
          }
        } catch (err) {
          if (hostApi) hostApi.notify(err.message || 'Lifecycle update failed.', 'warn');
        }
      });
      return b;
    };

    if (curIdx < 1) bar.appendChild(makeActionBtn('Acknowledge Receipt', 'ACKNOWLEDGED', 'btn-sm btn-sm-primary'));
    if (curIdx < 2) bar.appendChild(makeActionBtn('Start Treating', 'IN_TREATMENT', 'btn-sm'));
    if (curIdx < 3) bar.appendChild(makeActionBtn('Sign as Director', 'DIRECTOR_SIGNED', 'btn-sm btn-sm-primary'));
    if (curIdx < 4) bar.appendChild(makeActionBtn('Mark Treated & Return', 'TREATED', 'btn-sm btn-sm-teal'));
    if (stage !== 'REVISION_REQUESTED' && curIdx < 4) {
      bar.appendChild(makeActionBtn('Request Revision', 'REVISION_REQUESTED', 'btn-sm'));
    }

    if (bar.childNodes.length) card.appendChild(bar);
  }

  // ─── 7. Staff Sign-Up + My Signature Profile Loader ────────────────────────
  async function loadMySignatureForm() {
    const state = hostApi ? hostApi.getBootState() : null;
    const staff = (state && state.activeStaff) || {};
    const uname = staff.username || staff.staffId;
    if (!uname) return;
    const prof = await window.opesDesktop.getStaffProfile(uname).catch(() => null);
    if (!prof) return;
    if ($('mySigTitle')) $('mySigTitle').value = prof.title || '';
    if ($('mySigDept')) $('mySigDept').value = prof.departmentCode || prof.department || '';
    myUploadedSig = prof.signatureDataUrl || '';
    const img = $('mySigPreview');
    if (img) {
      if (myUploadedSig) {
        img.src = myUploadedSig;
        img.classList.remove('hidden');
      } else {
        img.classList.add('hidden');
      }
    }
  }

  // ─── Master Init ───────────────────────────────────────────────────────────
  function init(api) {
    hostApi = api;
    updateSoundButtons();

    // Populate Sign-Up Role & Dept dropdowns (with fallback list so selector is never empty)
    const signUpRole = $('signUpRole');
    const newStaffRole = $('newStaffRole');
    if (signUpRole && signUpRole.options.length === 0) {
      const sourceOpts = newStaffRole && newStaffRole.options.length ? Array.from(newStaffRole.options) : [];
      if (sourceOpts.length > 0) {
        for (const opt of sourceOpts) {
          const clone = document.createElement('option');
          clone.value = opt.value;
          clone.textContent = opt.textContent;
          signUpRole.appendChild(clone);
        }
      } else {
        const stateRoles = (hostApi && hostApi.getBootState && (hostApi.getBootState() || {}).roles) || [];
        for (const r of stateRoles) {
          const opt = document.createElement('option');
          opt.value = r.code;
          opt.textContent = r.labelEn || r.code;
          signUpRole.appendChild(opt);
        }
      }
    }
    const signUpDept = $('signUpDept');
    if (signUpDept && signUpDept.options.length === 0) {
      const depts = [
        'Administration / Directorate',
        'Internal Medicine',
        'Emergency & Triage',
        'Nursing & Wards',
        'Laboratory & Pathology',
        'Pharmacy & Stores',
        'Radiology & Imaging',
        'Surgery & Theatre',
        'Maternity & Pediatrics',
        'Finance & Cash Desk',
        'Health Records & Statistics',
        'Human Resources',
        'Printing House',
      ];
      for (const d of depts) {
        const o = document.createElement('option');
        o.value = d;
        o.textContent = d;
        signUpDept.appendChild(o);
      }
    }

    // Bind Signature Canvases
    const signUpPad = bindSignatureCanvas('signUpSigCanvas');
    const mySigPad = bindSignatureCanvas('mySigCanvas');
    const brandingDirPad = bindSignatureCanvas('brandingDirSigCanvas');

    const scrollLoginPanelTop = () => {
      const panel = document.querySelector('.login-panel');
      if (panel) panel.scrollTop = 0;
    };

    // Login Gate 3-Way Mode Switch (Sign In / Sign Up / Online)
    const gateSignUpBtn = $('gateModeSignUpBtn');
    if (gateSignUpBtn) {
      gateSignUpBtn.addEventListener('click', () => {
        gateSignUpBtn.classList.add('active');
        if ($('gateModePinBtn')) $('gateModePinBtn').classList.remove('active');
        if ($('gateModeOnlineBtn')) $('gateModeOnlineBtn').classList.remove('active');
        if ($('gateSignUpForm')) $('gateSignUpForm').classList.remove('hidden');
        if ($('gatePinForm')) $('gatePinForm').classList.add('hidden');
        if ($('gateCreatePinForm')) $('gateCreatePinForm').classList.add('hidden');
        if ($('gateOnlineForm')) $('gateOnlineForm').classList.add('hidden');
        if ($('gateMfaForm')) $('gateMfaForm').classList.add('hidden');
        if ($('gateNotice')) $('gateNotice').classList.add('hidden');
        if ($('gateHeading')) $('gateHeading').textContent = 'Create staff account';
        if ($('gateSubtitle')) {
          $('gateSubtitle').textContent =
            'Select your hospital role and department to register on this workstation with a salted password, optional shift PIN, and signature.';
        }
        // Refresh role options if still empty
        if (signUpRole && signUpRole.options.length === 0 && newStaffRole && newStaffRole.options.length > 0) {
          for (const opt of Array.from(newStaffRole.options)) {
            const clone = document.createElement('option');
            clone.value = opt.value;
            clone.textContent = opt.textContent;
            signUpRole.appendChild(clone);
          }
        }
        scrollLoginPanelTop();
      });
    }
    if ($('gateModePinBtn')) {
      $('gateModePinBtn').addEventListener('click', () => {
        if (gateSignUpBtn) gateSignUpBtn.classList.remove('active');
        if ($('gateSignUpForm')) $('gateSignUpForm').classList.add('hidden');
        scrollLoginPanelTop();
      });
    }
    if ($('gateModeOnlineBtn')) {
      $('gateModeOnlineBtn').addEventListener('click', () => {
        if (gateSignUpBtn) gateSignUpBtn.classList.remove('active');
        if ($('gateSignUpForm')) $('gateSignUpForm').classList.add('hidden');
        scrollLoginPanelTop();
      });
    }

    if ($('signUpSigFile')) {
      $('signUpSigFile').addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        try {
          signUpUploadedSig = await readImageFileAsDataUrl(f);
          if ($('signUpSigStatus')) $('signUpSigStatus').textContent = 'Signature image ready ✓';
        } catch (err) {
          hostApi.gateNotice(err.message, 'warn');
        }
      });
    }
    if ($('signUpSigClearBtn')) {
      $('signUpSigClearBtn').addEventListener('click', () => {
        signUpPad.clear();
        signUpUploadedSig = '';
        if ($('signUpSigFile')) $('signUpSigFile').value = '';
        if ($('signUpSigStatus')) $('signUpSigStatus').textContent = 'Signature cleared';
      });
    }
    if ($('gateSignUpForm')) {
      $('gateSignUpForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const pwd = $('signUpPassword').value;
        const conf = $('signUpPasswordConfirm').value;
        if (pwd !== conf) {
          hostApi.gateNotice('Passwords do not match. Please re-enter.', 'warn');
          return;
        }
        try {
          const sigDataUrl = signUpUploadedSig || signUpPad.toDataUrl() || '';
          await window.opesDesktop.signUpLocalStaff({
            fullName: $('signUpFullName').value.trim(),
            role: $('signUpRole').value,
            department: $('signUpDept').value,
            username: $('signUpUsername').value.trim(),
            password: pwd,
            pin: $('signUpPin').value.trim(),
            signatureDataUrl: sigDataUrl,
          });
          $('signUpPassword').value = '';
          $('signUpPasswordConfirm').value = '';
          $('signUpPin').value = '';
          signUpPad.clear();
          signUpUploadedSig = '';
          if (window.OpesSoundEngine) window.OpesSoundEngine.play('status_update');
          await hostApi.afterStaffAuth('Account created and signed in securely.');
        } catch (err) {
          hostApi.gateNotice((err && err.message) || 'Could not complete sign-up.', 'warn');
        }
      });
    }

    // My Personal / Director Signature Form in Hospital Setup
    if ($('mySigFile')) {
      $('mySigFile').addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        try {
          myUploadedSig = await readImageFileAsDataUrl(f);
          const img = $('mySigPreview');
          if (img) {
            img.src = myUploadedSig;
            img.classList.remove('hidden');
          }
        } catch (err) {
          hostApi.notify(err.message, 'warn');
        }
      });
    }
    if ($('mySigClearBtn')) {
      $('mySigClearBtn').addEventListener('click', () => mySigPad.clear());
    }
    if ($('mySignatureForm')) {
      $('mySignatureForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const sig = mySigPad.hasInk() ? mySigPad.toDataUrl() : myUploadedSig;
          if (!sig) {
            hostApi.notify('Please upload a signature image or draw on the signature pad first.', 'warn');
            return;
          }
          await window.opesDesktop.saveStaffSignature({
            signatureDataUrl: sig,
            title: $('mySigTitle').value.trim(),
            departmentCode: $('mySigDept').value.trim(),
          });
          myUploadedSig = sig;
          const img = $('mySigPreview');
          if (img) {
            img.src = sig;
            img.classList.remove('hidden');
          }
          mySigPad.clear();
          if (window.OpesSoundEngine) window.OpesSoundEngine.play('director_signed');
          hostApi.notify('Personal / Director digital signature saved to your local profile.', 'ok');
        } catch (err) {
          hostApi.notify(err.message || 'Could not save signature.', 'warn');
        }
      });
    }

    // Top Presence Strip & Connected Computers Drawer
    if ($('soundToggleBtn')) {
      $('soundToggleBtn').addEventListener('click', () => {
        if (window.OpesSoundEngine) {
          const muted = window.OpesSoundEngine.toggleMute();
          updateSoundButtons();
          if (!muted) window.OpesSoundEngine.play('status_update', true);
        }
      });
    }
    if ($('soundTestBtn')) {
      $('soundTestBtn').addEventListener('click', () => {
        if (window.OpesSoundEngine) window.OpesSoundEngine.play('doc_received', true);
      });
    }
    if ($('connectedPeersBtn')) {
      $('connectedPeersBtn').addEventListener('click', async () => {
        $('peerDrawerBackdrop').classList.remove('hidden');
        await refreshConnectedPeers();
      });
    }
    if ($('closePeerDrawerBtn')) {
      $('closePeerDrawerBtn').addEventListener('click', () => $('peerDrawerBackdrop').classList.add('hidden'));
    }
    if ($('peerDrawerScanBtn')) {
      $('peerDrawerScanBtn').addEventListener('click', () => refreshConnectedPeers());
    }
    if ($('peerDrawerOpenLanBtn')) {
      $('peerDrawerOpenLanBtn').addEventListener('click', () => {
        $('peerDrawerBackdrop').classList.add('hidden');
        hostApi.switchPanel('lan');
      });
    }

    // Receipts & Proforma Hub Launchers (Issue & Preview Blank) + Filter Pills
    const receiptGrid = $('receiptLaunchGrid');
    if (receiptGrid) {
      receiptGrid.addEventListener('click', async (e) => {
        const prevBtn = e.target.closest('[data-preview-receipt]');
        const launchBtn = e.target.closest('[data-launch-receipt]');
        const btn = prevBtn || launchBtn;
        if (!btn) return;
        const code = prevBtn ? prevBtn.getAttribute('data-preview-receipt') : launchBtn.getAttribute('data-launch-receipt');
        const size = btn.getAttribute('data-receipt-size') || 'A4';
        await hostApi.openEditor(code, null, prevBtn ? 'preview' : 'edit');
        if ($('editorPaperSizeSelect')) {
          $('editorPaperSizeSelect').value = size;
          $('editorPaperSizeSelect').dispatchEvent(new Event('change'));
        }
      });
    }
    const rcpFilterBar = $('receiptsFilterBar');
    if (rcpFilterBar) {
      rcpFilterBar.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-rcp-filter]');
        if (!chip) return;
        activeReceiptFilter = chip.getAttribute('data-rcp-filter') || 'ALL';
        for (const b of rcpFilterBar.querySelectorAll('[data-rcp-filter]')) {
          b.classList.toggle('active', b === chip);
        }
        loadReceiptsHub();
      });
    }
    const rcpStatusBar = $('receiptsStatusPills');
    if (rcpStatusBar) {
      rcpStatusBar.addEventListener('click', (e) => {
        const pill = e.target.closest('[data-rcp-status]');
        if (!pill) return;
        activeReceiptStatusFilter = pill.getAttribute('data-rcp-status') || 'ALL';
        for (const b of rcpStatusBar.querySelectorAll('[data-rcp-status]')) {
          b.classList.toggle('is-active', b === pill);
        }
        loadReceiptsHub();
      });
    }
    if ($('receiptsExportCsvBtn')) {
      $('receiptsExportCsvBtn').addEventListener('click', () => {
        const prefs = getReceiptPrefs();
        const rows = buildReceiptsLedgerCsvRows(lastFilteredFinancialDocs, prefs.currency, extractDocAmount);
        if (!rows.length) {
          if (hostApi && hostApi.showPanelNotice) {
            hostApi.showPanelNotice('syncBanner', hostApi.t ? hostApi.t('toastReceiptsCsvEmpty') : 'No financial documents to export.', 'warn');
          }
          return;
        }
        if (hostApi && typeof hostApi.downloadCsv === 'function') {
          hostApi.downloadCsv(
            'opes-cdms-receipts-ledger-' + new Date().toISOString().slice(0, 10) + '.csv',
            ['UID', 'Template Code', 'Title', 'Patient / Client', 'MRN', 'Status', 'Currency', 'Amount', 'Updated At'],
            rows,
          );
        }
        if (hostApi && hostApi.toast) {
          hostApi.toast(hostApi.t ? hostApi.t('toastReceiptsCsvExported') : 'Receipts ledger CSV exported', rows.length + ' row(s)', 'ok');
        }
      });
    }
    if ($('receiptsPrintSummaryBtn')) {
      $('receiptsPrintSummaryBtn').addEventListener('click', () => printDailyReceiptsSummary());
    }
    if ($('receiptsResetFiltersBtn')) {
      $('receiptsResetFiltersBtn').addEventListener('click', () => {
        if ($('receiptsSearchInput')) $('receiptsSearchInput').value = '';
        activeReceiptFilter = 'ALL';
        activeReceiptStatusFilter = 'ALL';
        if (rcpFilterBar) {
          for (const b of rcpFilterBar.querySelectorAll('[data-rcp-filter]')) {
            b.classList.toggle('active', b.getAttribute('data-rcp-filter') === 'ALL');
          }
        }
        if (rcpStatusBar) {
          for (const b of rcpStatusBar.querySelectorAll('[data-rcp-status]')) {
            b.classList.toggle('is-active', b.getAttribute('data-rcp-status') === 'ALL');
          }
        }
        loadReceiptsHub();
      });
    }
    if ($('receiptsRefreshBtn')) {
      $('receiptsRefreshBtn').addEventListener('click', () => loadReceiptsHub());
    }
    if ($('receiptsSearchInput')) {
      $('receiptsSearchInput').addEventListener('input', () => loadReceiptsHub());
    }
    if ($('receiptsOpenStudioBtn')) {
      $('receiptsOpenStudioBtn').addEventListener('click', () => hostApi.switchPanel('studio'));
    }

    // One-click Hospital Branding Color Presets
    const presetsRow = $('brandingPresetsRow');
    if (presetsRow) {
      presetsRow.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-preset-primary]');
        if (!chip) return;
        const prim = chip.getAttribute('data-preset-primary') || '#073656';
        const acc = chip.getAttribute('data-preset-accent') || '#0f8b9d';
        if ($('brPrimaryColor')) $('brPrimaryColor').value = prim;
        if ($('brPrimaryHex')) $('brPrimaryHex').value = prim;
        if ($('brAccentColor')) $('brAccentColor').value = acc;
        if ($('brAccentHex')) $('brAccentHex').value = acc;
        renderBrandingPreview();
        if (hostApi) hostApi.notify('Applied color preset (' + prim + ' / ' + acc + '). Click Save & Apply Branding to persist.', 'ok');
      });
    }

    // Hospital Branding Studio Inputs + File Uploads + Cloud Sync
    const liveIds = [
      'brHospitalName',
      'brTagline',
      'brAddress1',
      'brAddress2',
      'brCityCountry',
      'brPhonePrimary',
      'brPhoneEmergency',
      'brEmail',
      'brWebsite',
      'brMohLicense',
      'brAuthNumber',
      'brRegionalDel',
      'brHealthDistrict',
      'brHeaderLayout',
      'brShowWatermark',
      'brFooterDisclaimer',
      'brDirectorName',
      'brDirectorTitle',
    ];
    for (const id of liveIds) {
      const el = $(id);
      if (el) {
        el.addEventListener('input', renderBrandingLivePreview);
        el.addEventListener('change', renderBrandingLivePreview);
      }
    }
    const syncColorPair = (pickerId, hexId) => {
      const p = $(pickerId);
      const h = $(hexId);
      if (!p || !h) return;
      p.addEventListener('input', () => {
        h.value = p.value;
        renderBrandingLivePreview();
      });
      h.addEventListener('input', () => {
        if (/^#[0-9a-fA-F]{6}$/.test(h.value.trim())) {
          p.value = h.value.trim();
          renderBrandingLivePreview();
        }
      });
    };
    syncColorPair('brPrimaryColor', 'brPrimaryHex');
    syncColorPair('brAccentColor', 'brAccentHex');

    if ($('brWatermarkOpacity')) {
      $('brWatermarkOpacity').addEventListener('input', () => {
        if ($('brWatermarkOpacityVal')) {
          $('brWatermarkOpacityVal').textContent = Math.round(Number($('brWatermarkOpacity').value) * 100) + '%';
        }
        renderBrandingLivePreview();
      });
    }

    if ($('brandingPreviewDensity')) {
      $('brandingPreviewDensity').addEventListener('change', () => {
        writeSharedPrintPrefs({density: $('brandingPreviewDensity').value});
        renderBrandingLivePreview();
      });
    }
    if ($('brandingPreviewHeaderCb')) {
      $('brandingPreviewHeaderCb').addEventListener('change', () => {
        writeSharedPrintPrefs({showHeader: Boolean($('brandingPreviewHeaderCb').checked)});
        renderBrandingLivePreview();
      });
    }
    if ($('brandingPreviewWatermarkCb')) {
      $('brandingPreviewWatermarkCb').addEventListener('change', () => {
        writeSharedPrintPrefs({showWatermark: Boolean($('brandingPreviewWatermarkCb').checked)});
        renderBrandingLivePreview();
      });
    }
    if ($('brandingPreviewFooterCb')) {
      $('brandingPreviewFooterCb').addEventListener('change', () => {
        writeSharedPrintPrefs({showFooter: Boolean($('brandingPreviewFooterCb').checked)});
        renderBrandingLivePreview();
      });
    }
    window.addEventListener('opes-print-prefs-changed', () => {
      if ($('panelBranding') && !$('panelBranding').classList.contains('hidden')) {
        renderBrandingLivePreview();
      }
    });

    const bindAssetUpload = (inputId, fieldKey, previewId, clearBtnId, fallbackSrc) => {
      const inp = $(inputId);
      const prev = $(previewId);
      if (inp) {
        inp.addEventListener('change', async (e) => {
          const f = e.target.files && e.target.files[0];
          if (!f) return;
          try {
            const url = await readImageFileAsDataUrl(f);
            brandingDraft = brandingDraft || {};
            brandingDraft[fieldKey] = url;
            if (prev) {
              prev.src = url;
              prev.classList.remove('hidden');
            }
            renderBrandingLivePreview();
          } catch (err) {
            hostApi.showPanelNotice('brandingNotice', err.message, 'warn');
          }
        });
      }
      const clr = $(clearBtnId);
      if (clr) {
        clr.addEventListener('click', () => {
          brandingDraft = brandingDraft || {};
          brandingDraft[fieldKey] = '';
          if (inp) inp.value = '';
          if (prev) {
            if (fallbackSrc) {
              prev.src = fallbackSrc;
              prev.classList.remove('hidden');
            } else {
              prev.src = '';
              prev.classList.add('hidden');
            }
          }
          renderBrandingLivePreview();
        });
      }
    };
    bindAssetUpload('brLogoFile', 'logoDataUrl', 'brLogoPreview', 'brLogoClearBtn', '../assets/opes-seal.png');
    bindAssetUpload('brSealFile', 'officialSealDataUrl', 'brSealPreview', 'brSealClearBtn', '');
    bindAssetUpload('brWatermarkFile', 'watermarkDataUrl', 'brWatermarkPreview', 'brWatermarkClearBtn', '');
    bindAssetUpload('brDirSigFile', 'directorSignatureDataUrl', 'brDirSigPreview', 'brDirSigClearBtn', '');

    if ($('brandingDirSigUseBtn')) {
      $('brandingDirSigUseBtn').addEventListener('click', () => {
        const url = brandingDirPad.toDataUrl();
        if (!url) return;
        brandingDraft = brandingDraft || {};
        brandingDraft.directorSignatureDataUrl = url;
        const prev = $('brDirSigPreview');
        if (prev) {
          prev.src = url;
          prev.classList.remove('hidden');
        }
        renderBrandingLivePreview();
      });
    }
    if ($('brandingDirSigClearPadBtn')) {
      $('brandingDirSigClearPadBtn').addEventListener('click', () => brandingDirPad.clear());
    }

    if ($('brandingExportJsonBtn')) {
      $('brandingExportJsonBtn').addEventListener('click', () => {
        try {
          const payload = readBrandingFromForm();
          const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'opes-cdms-branding-' + new Date().toISOString().slice(0, 10) + '.json';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          hostApi.showPanelNotice('brandingNotice', hostApi.t ? hostApi.t('toastBrandingExported') : 'Exported hospital branding JSON profile.', 'ok');
        } catch (err) {
          hostApi.showPanelNotice('brandingNotice', (err && err.message) || 'Could not export branding JSON.', 'warn');
        }
      });
    }
    if ($('brandingImportJsonBtn') && $('brandingImportFileInput')) {
      $('brandingImportJsonBtn').addEventListener('click', () => $('brandingImportFileInput').click());
      $('brandingImportFileInput').addEventListener('change', async (e) => {
        const file = e.target && e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          const checked = sanitizeBrandingImportJson(parsed);
          if (!checked.valid) {
            hostApi.showPanelNotice('brandingNotice', checked.error || 'Invalid branding JSON file.', 'warn');
          } else {
            populateBrandingForm(Object.assign({}, brandingDraft || {}, checked.branding));
            hostApi.showPanelNotice('brandingNotice', hostApi.t ? hostApi.t('toastBrandingImported') : 'Imported branding profile into preview. Click Save & Apply Branding to persist.', 'ok');
          }
        } catch {
          hostApi.showPanelNotice('brandingNotice', hostApi.t ? hostApi.t('toastBrandingInvalidJson') : 'Could not parse branding JSON file.', 'warn');
        } finally {
          e.target.value = '';
        }
      });
    }
    if ($('brandingResetBtn')) {
      $('brandingResetBtn').addEventListener('click', () => {
        populateBrandingForm({
          hospitalName: '',
          hospitalTagline: '',
          addressLine1: '',
          addressLine2: '',
          cityCountry: '',
          phonePrimary: '',
          phoneEmergency: '',
          email: '',
          website: '',
          mohLicenseNumber: '',
          authorizationNumber: '',
          regionalDelegation: '',
          healthDistrict: '',
          headerLayout: 'CLASSIC',
          primaryColor: '#073656',
          accentColor: '#0f8b9d',
          showWatermark: true,
          watermarkOpacity: 0.08,
          footerDisclaimer: '',
          directorName: '',
          directorTitle: '',
          logoDataUrl: '',
          officialSealDataUrl: '',
          watermarkDataUrl: '',
          directorSignatureDataUrl: '',
        });
        hostApi.showPanelNotice('brandingNotice', hostApi.t ? hostApi.t('toastBrandingReset') : 'Reset form to default OPES navy/teal branding. Click Save & Apply Branding to persist.', 'ok');
      });
    }
    if ($('brandingSaveBtn')) {
      $('brandingSaveBtn').addEventListener('click', async () => {
        try {
          const payload = readBrandingFromForm();
          const saved = await window.opesDesktop.saveHospitalBranding(payload);
          brandingDraft = saved;
          hostApi.onBrandingApplied(saved);
          hostApi.showPanelNotice('brandingNotice', 'Hospital branding, colors, letterhead & official seal saved and applied across all forms.', 'ok');
        } catch (err) {
          hostApi.showPanelNotice('brandingNotice', err.message || 'Could not save branding.', 'warn');
        }
      });
    }
    if ($('brandingPushCloudBtn')) {
      $('brandingPushCloudBtn').addEventListener('click', async () => {
        try {
          const payload = readBrandingFromForm();
          const saved = await window.opesDesktop.saveHospitalBranding(payload);
          const synced = await window.opesDesktop.syncHospitalBranding({pushLocal: true});
          if (synced && synced.hospitalName) {
            brandingDraft = synced;
            hostApi.onBrandingApplied(synced);
          } else {
            hostApi.onBrandingApplied(saved);
          }
          hostApi.showPanelNotice('brandingNotice', 'Branding pushed to OPES CDMS Web Cloud successfully.', 'ok');
        } catch (err) {
          hostApi.showPanelNotice('brandingNotice', err.message || 'Could not push branding to cloud (ensure you are signed in online).', 'warn');
        }
      });
    }
    if ($('brandingPullCloudBtn')) {
      $('brandingPullCloudBtn').addEventListener('click', async () => {
        try {
          const synced = await window.opesDesktop.syncHospitalBranding({pushLocal: false});
          if (synced && synced.hospitalName) {
            populateBrandingForm(synced);
            hostApi.onBrandingApplied(synced);
            hostApi.showPanelNotice('brandingNotice', 'Pulled latest hospital branding, colors & seal from Web Cloud.', 'ok');
          }
        } catch (err) {
          hostApi.showPanelNotice('brandingNotice', err.message || 'Could not pull branding from cloud.', 'warn');
        }
      });
    }

    // Editor Director Sign-Off & Collaboration Drawer Controls
    if ($('editorDirectorSignBtn')) {
      $('editorDirectorSignBtn').addEventListener('click', () => openDirectorSignModal());
    }
    if ($('closeDirectorSignBtn')) {
      $('closeDirectorSignBtn').addEventListener('click', () => $('directorSignModal').classList.add('hidden'));
    }
    if ($('dirSignUploadFile')) {
      $('dirSignUploadFile').addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        try {
          dirModalOverrideSig = await readImageFileAsDataUrl(f);
          const img = $('dirSignPreviewImg');
          if (img) {
            img.src = dirModalOverrideSig;
            img.classList.remove('hidden');
          }
          if ($('dirSignMissingWarn')) $('dirSignMissingWarn').classList.add('hidden');
        } catch (err) {
          hostApi.notify(err.message, 'warn');
        }
      });
    }
    if ($('directorSignForm')) {
      $('directorSignForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const active = hostApi.getActiveEditor();
        if (!active || !active.uid) return;
        try {
          const res = await window.opesDesktop.applyDirectorSignature({
            uid: active.uid,
            actorName: $('dirSignName').value.trim(),
            title: $('dirSignRoleTitle').value.trim(),
            note: $('dirSignNote').value.trim(),
            signatureDataUrl: dirModalOverrideSig || undefined,
            includeSeal: Boolean($('dirSignIncludeSeal') && $('dirSignIncludeSeal').checked),
            finalize: true,
          });
          $('directorSignModal').classList.add('hidden');
          if (window.OpesSoundEngine) window.OpesSoundEngine.play('director_signed');
          if (res && res.document) {
            await hostApi.openEditor(res.document.template_code, res.document, active.mode);
          }
          hostApi.notify('Official Director Signature & Hospital Seal applied and Ed25519-sealed.', 'ok');
        } catch (err) {
          hostApi.notify((err && err.message) || 'Could not apply Director signature.', 'warn');
        }
      });
    }

    if ($('editorCollabToggleBtn')) {
      $('editorCollabToggleBtn').addEventListener('click', async () => {
        const box = $('editorCollabBox');
        if (!box) return;
        box.classList.toggle('hidden');
        if (!box.classList.contains('hidden')) {
          await loadEditorCollabData();
        }
      });
    }
    if ($('editorCollabCloseBtn')) {
      $('editorCollabCloseBtn').addEventListener('click', () => $('editorCollabBox').classList.add('hidden'));
    }
    if ($('collabTabCommentsBtn')) $('collabTabCommentsBtn').addEventListener('click', () => setCollabTab('comments'));
    if ($('collabTabVersionsBtn')) $('collabTabVersionsBtn').addEventListener('click', () => setCollabTab('versions'));
    if ($('collabTabLogsBtn')) $('collabTabLogsBtn').addEventListener('click', () => setCollabTab('logs'));

    if ($('editorCommentForm')) {
      $('editorCommentForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const active = hostApi.getActiveEditor();
        const text = $('editorCommentInput').value.trim();
        if (!active || !active.uid || !text) {
          hostApi.notify('Save the document first and enter a comment.', 'warn');
          return;
        }
        try {
          await window.opesDesktop.addDocumentComment({uid: active.uid, text});
          $('editorCommentInput').value = '';
          await loadEditorCollabData();
        } catch (err) {
          hostApi.notify(err.message || 'Could not post comment.', 'warn');
        }
      });
    }

    if ($('editorCopyStampSelect')) {
      $('editorCopyStampSelect').addEventListener('change', () => {
        hostApi.refreshActivePaperCanvas();
      });
    }

    // Shared Folder Received / Sent / Pending Director / All Tabs
    if ($('sharedTabReceivedBtn')) $('sharedTabReceivedBtn').addEventListener('click', () => setSharedDirectionTab('RECEIVED'));
    if ($('sharedTabSentBtn')) $('sharedTabSentBtn').addEventListener('click', () => setSharedDirectionTab('SENT'));
    if ($('sharedTabDirectorBtn')) $('sharedTabDirectorBtn').addEventListener('click', () => setSharedDirectionTab('PENDING_DIRECTOR'));
    if ($('sharedTabAllBtn')) $('sharedTabAllBtn').addEventListener('click', () => setSharedDirectionTab('ALL'));

    // Fleet Lock Gate Refresh Button
    if ($('fleetLockRefreshBtn')) {
      $('fleetLockRefreshBtn').addEventListener('click', async () => {
        try {
          const fleet = await window.opesDesktop.refreshFleetHeartbeat({});
          applyFleetState(fleet);
        } catch (err) {
          if ($('fleetLockReason')) {
            $('fleetLockReason').textContent = (err && err.message) || 'Could not reach Web Fleet server.';
          }
        }
      });
    }

    // Subscribe to real-time Main-Process Push Events
    if (typeof window.opesDesktop.onPeerEvent === 'function') {
      window.opesDesktop.onPeerEvent((evt) => handlePeerEvent(evt));
    }
    if (typeof window.opesDesktop.onFleetState === 'function') {
      window.opesDesktop.onFleetState((fleet) => applyFleetState(fleet));
    }
    if (typeof window.opesDesktop.onBrandingUpdated === 'function') {
      window.opesDesktop.onBrandingUpdated((b) => {
        populateBrandingForm(b);
        hostApi.onBrandingApplied(b);
      });
    }

    // Periodic LAN peer presence refresh (every 15s)
    refreshConnectedPeers();
    setInterval(refreshConnectedPeers, 15_000);
  }

  window.OpesV110 = {
    init,
    loadBrandingPanel,
    loadReceiptsHub,
    loadMySignatureForm,
    loadEditorCollabData,
    applyFleetState,
    refreshConnectedPeers,
    filterSharedItemsByTab,
    decorateSharedCard,
  };
})();
