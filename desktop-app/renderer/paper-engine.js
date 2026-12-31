/**
 * OPES CDMS Desktop v1.1.0 — 1:1 Web Clinical Paper Canvas Engine & Offline Clinical Sound Engine
 *
 * Ports Web's `clinical-form-colors.ts` (7 semantic clinical tones + live vital alert thresholds +
 * live lab/diagnostic flag detection) and `ClinicalFormRenderer.tsx` (true white paper sheet,
 * dynamic hospital primary/accent colors, 3 letterhead layouts, watermark seal, certificate border,
 * 4-column responsive spans, specialized vitals/lab/medication/signature/thermal blocks) to Desktop.
 */
'use strict';

(function () {
  // ─── 1. Exact 1:1 Port of Web `clinical-form-colors.ts` ────────────────────
  const TONE_META = {
    critical: {label: 'Critical / Alert', accentHex: '#B91C1C', className: 'tone-critical'},
    warning: {label: 'Precaution', accentHex: '#B45309', className: 'tone-warning'},
    vitals: {label: 'Vitals', accentHex: '#0369A1', className: 'tone-vitals'},
    lab: {label: 'Diagnostic', accentHex: '#0E7490', className: 'tone-lab'},
    medication: {label: 'Rx / Plan', accentHex: '#047857', className: 'tone-medication'},
    consent: {label: 'Sign-Off', accentHex: '#6D28D9', className: 'tone-consent'},
    neutral: {label: '', accentHex: '#073656', className: 'tone-neutral'},
  };

  const CRITICAL_RE =
    /\b(allerg\w*|anaphylax\w*|red[\s_-]?flag\w*|critical|panic|code[\s_-]?status|dnr|resuscitat\w*|hemorrhag\w*|bleed\w*|blood[\s_-]?(type|group)|rh[\s_-]?factor|adverse[\s_-]?(event|reaction|drug)|emergency|stat\b|suicid\w*|self[\s_-]?harm|sepsis|mortality|death|autopsy|callback|transfusion[\s_-]?reaction|priority|vhf\b|red[\s_-]?alert|danger[\s_-]?sign\w*|outbreak[\s_-]?alert|category[\s_-]?iii|plan[\s_-]?c|petechi\w*|dehydrat\w*|meningit\w*|rabies[\s_-]?category|severe[\s_-]?malaria|decompensation)/i;

  const WARNING_RE =
    /\b(precaution|isolation|warning|contraindicat|npo\b|fall[\s_-]?risk|infection[\s_-]?control|ipc\b|cold[\s_-]?chain|temperature[\s_-]?log|radiation[\s_-]?dose|contrast[\s_-]?safety|safety[\s_-]?check|timeout|fasting|high[\s_-]?risk|hazard|biohazard|quarantine|steril|allergen|ppe\b|donning|doffing|exposure|contact[\s_-]?trac|decontaminat|triple[\s_-]?packag|biosafety|mtct)\b/i;

  const VITALS_RE =
    /\b(vital|triage|anthropometr|apgar|gcs\b|glasgow|pain[\s_-]?score|oxygen|spo2|pulse|blood[\s_-]?pressure|heart[\s_-]?rate|respiratory[\s_-]?rate|bmi\b|fluid[\s_-]?balance|intake|output|monitoring)\b/i;

  const LAB_RE =
    /\b(lab|laboratory|analyte|pathology|hematology|cbc\b|fbc\b|chemistry|metabolic|renal|liver|lipid|hba1c|glucose|microbiology|culture|antibiogram|sensitivity|serology|hiv\b|hepatitis|vdrl|syphilis|malaria|smear|rdt\b|urinalysis|urine|stool|parasit|sputum|afb\b|genexpert|semen|cytology|biopsy|radiology|imaging|ultrasound|doppler|echo|x[\s_-]?ray|ct\b|mri\b|dexa|mammograph|opg\b|cbct|findings|impression|specimen|microscopy|dipstick|diagnostic|screening|result|flag|reference[\s_-]?range|pcr\b|elisa|igm\b|igg\b|hbsag|hbeag|viral[\s_-]?load|fibrosis|apri|fib[\s_-]?4|csf\b|gram[\s_-]?stain|swab|parasitemia|lesion)\b/i;

  const MED_RE =
    /\b(medication|prescription|drug|pharmacy|dispens|antibiotic|vaccine|immuniz|dosage|dose|infusion|analges|anesthe|treatment[\s_-]?plan|therapy|rx\b|order|prophyla|regimen|discharge[\s_-]?med|iv[\s_-]?fluid|artesunate|antiviral|tenofovir|rehydration|ors\b|ringer|ceftriaxone|dexamethasone|rig\b|pep\b|icvp)\b/i;

  const CONSENT_RE =
    /\b(consent|authoriz|signature|sign[\s_-]?off|witness|attestation|legal|confidential|disclosure|release|verif|approval|certif|declaration|acknowledg|seal)\b/i;

  const RESULT_FIELD_HINT_RE =
    /\b(result|flag|status|impression|conclusion|interpretation|outcome|finding|serology|rdt|smear|afb|vdrl|hiv|hbv|hcv|hbsag|hbeag|antigen|antibody|culture|sensitivity|fit|fitness|dipstick|microscopy|grade|severity|priority|reaction|pcr|igm|elisa|csf|classification|dehydration|category|clearance|breach|bleeding|exemption|contraindication)\b/i;

  const EXACT_ABNORMAL_TOKENS = new Set([
    'H', 'L', 'HH', 'LL', 'CRIT', 'CRITICAL', 'PANIC', 'POS', 'POSITIVE', 'ABN', 'ABNORMAL',
    'R', 'RESISTANT', 'REACTIVE', '+', '++', '+++', '++++', 'HIGH', 'LOW',
  ]);

  const EXACT_NORMAL_TOKENS = new Set([
    'N', 'WNL', 'NEG', 'NEGATIVE', 'NORMAL', 'NR', 'NON-REACTIVE', 'NONREACTIVE', 'S', 'SENSITIVE',
    'CLEAR', 'NIL', 'ABSENT',
  ]);

  function getSemanticSectionTone(sectionTitle) {
    const s = String(sectionTitle || '');
    if (CRITICAL_RE.test(s)) return 'critical';
    if (WARNING_RE.test(s)) return 'warning';
    if (VITALS_RE.test(s)) return 'vitals';
    if (LAB_RE.test(s)) return 'lab';
    if (MED_RE.test(s)) return 'medication';
    if (CONSENT_RE.test(s)) return 'consent';
    return 'neutral';
  }

  function getSemanticFieldTone(sectionTitle, field) {
    if (!field) return getSemanticSectionTone(sectionTitle);
    if (field.type === 'vitals_grid') return 'vitals';
    if (field.type === 'lab_grid') return 'lab';
    if (field.type === 'medication_table') return 'medication';
    if (field.type === 'signature') return 'consent';
    const probe = `${field.key || ''} ${field.label || ''}`;
    if (CRITICAL_RE.test(probe)) return 'critical';
    if (WARNING_RE.test(probe)) return 'warning';
    if (VITALS_RE.test(probe)) return 'vitals';
    if (CONSENT_RE.test(probe)) return 'consent';
    if (LAB_RE.test(probe)) return 'lab';
    if (MED_RE.test(probe)) return 'medication';
    return getSemanticSectionTone(sectionTitle);
  }

  function detectResultFlagTone(value, fieldHint, forceCheck) {
    const str = String(value ?? '').trim();
    if (!str) return null;
    if (!forceCheck && !RESULT_FIELD_HINT_RE.test(String(fieldHint || ''))) return null;
    const upper = str.toUpperCase();
    if (EXACT_ABNORMAL_TOKENS.has(upper)) return 'abnormal';
    if (EXACT_NORMAL_TOKENS.has(upper)) return 'normal';
    if (
      /\b(positive|reactive|detected|critical|panic|abnormal|elevated|malignant|suspicious|unfit|resistant|hemorrhage|anaphylaxis|stat\s*\(critical\)|confirmed\s*case|suspected\s*case|plan\s*c\b|category\s*iii|breach\s*occurred|grave)\b/i.test(str) &&
      !/\b(non[\s-]?reactive|not\s+detected|negative|no\s+malignant|no\s+abnormal)\b/i.test(str)
    ) {
      return 'abnormal';
    }
    if (/\b(high|low)\b/i.test(upper) && upper.length <= 28) return 'abnormal';
    if (
      /\b(pending|equivocal|indeterminate|borderline|in\s+progress|restricted|conditionally\s+fit|repeat|probable\s*case|plan\s*b\b|category\s*ii|medical\s+exemption)\b/i.test(str)
    ) {
      return 'pending';
    }
    if (
      /\b(negative|non[\s-]?reactive|not\s+detected|within\s+(normal\s+)?range|normal|wnl|clear|cleared|absent|benign|unremarkable|fit\s+for\s+(duty|work|travel)|sensitive|susceptible|ruled\s+out|plan\s*a\b|category\s*i\b|clean\s+doffing|compensated)\b/i.test(str)
    ) {
      return 'normal';
    }
    return null;
  }

  function getVitalAlertTone(colLabelOrKey, rawValue) {
    const s = String(rawValue || '').trim();
    if (!s) return 'neutral';
    const k = String(colLabelOrKey || '').toLowerCase();
    if (k.includes('bp') || k.includes('blood pressure')) {
      const m = /(\d{2,3})\s*\/\s*(\d{2,3})/.exec(s);
      if (!m) return 'neutral';
      const sys = Number(m[1]);
      const dia = Number(m[2]);
      return sys >= 160 || sys < 90 || dia >= 100 || dia < 60 ? 'abnormal' : 'normal';
    }
    const num = Number(s.replace(/[^0-9.-]/g, ''));
    if (!Number.isFinite(num)) return 'neutral';
    if (k.includes('hr') || k.includes('pulse') || k.includes('heart')) {
      return num >= 110 || num < 50 ? 'abnormal' : 'normal';
    }
    if (k.includes('rr') || k.includes('resp')) {
      return num >= 24 || num < 10 ? 'abnormal' : 'normal';
    }
    if (k.includes('temp')) {
      return num >= 38.0 || num < 35.5 ? 'abnormal' : 'normal';
    }
    if (k.includes('spo2') || k.includes('o2') || k.includes('sat')) {
      return num < 92 ? 'abnormal' : 'normal';
    }
    if (k.includes('pain')) {
      return num >= 7 ? 'abnormal' : 'normal';
    }
    return 'neutral';
  }

  // ─── 2. Dynamic Hospital Branding Application ──────────────────────────────
  function applyBrandingTheme(containerEl, branding) {
    if (!containerEl) return;
    const b = branding || {};
    const primary = /^#[0-9a-fA-F]{6}$/.test(String(b.primaryColor || '')) ? b.primaryColor : '#073656';
    const accent = /^#[0-9a-fA-F]{6}$/.test(String(b.accentColor || '')) ? b.accentColor : '#0F8B9D';
    containerEl.style.setProperty('--doc-primary', primary);
    containerEl.style.setProperty('--doc-accent', accent);
    const opacity = Math.min(0.25, Math.max(0.02, Number(b.watermarkOpacity) || 0.08));
    containerEl.style.setProperty('--doc-watermark-opacity', String(opacity));
  }

  function buildBrandedLetterhead(branding, meta) {
    const b = branding || {};
    const m = meta || {};
    const layout = String(b.headerLayout || 'CLASSIC').toUpperCase();
    const isThermal = m.paperSize === 'THERMAL_80' || m.paperSize === 'THERMAL_58';
    const wrapper = document.createElement('header');
    wrapper.className = `paper-letterhead layout-${layout.toLowerCase()}${isThermal ? ' is-thermal' : ''}`;

    const logoSrc = b.logoDataUrl || '../assets/opes-seal.png';

    if (layout === 'CENTERED' && !isThermal) {
      const topLine = document.createElement('div');
      topLine.className = 'lh-centered-top';
      if (b.regionalDelegation || b.healthDistrict) {
        const minLine = document.createElement('div');
        minLine.className = 'lh-ministry-line';
        minLine.textContent = [b.regionalDelegation, b.healthDistrict].filter(Boolean).join(' · ');
        topLine.appendChild(minLine);
      }
      const logoImg = document.createElement('img');
      logoImg.className = 'lh-logo-centered';
      logoImg.src = logoSrc;
      logoImg.alt = b.hospitalName || 'Hospital Logo';
      topLine.appendChild(logoImg);

      const hName = document.createElement('div');
      hName.className = 'lh-hosp-name';
      hName.textContent = b.hospitalName || m.hospitalName || 'OPES Medical Center';
      topLine.appendChild(hName);

      if (b.hospitalTagline) {
        const tag = document.createElement('div');
        tag.className = 'lh-tagline';
        tag.textContent = b.hospitalTagline;
        topLine.appendChild(tag);
      }

      const contactBits = [b.addressLine1, b.addressLine2, b.cityCountry, b.phonePrimary ? `Tel: ${b.phonePrimary}` : '', b.email, b.website].filter(Boolean);
      if (contactBits.length) {
        const cEl = document.createElement('div');
        cEl.className = 'lh-contact-line';
        cEl.textContent = contactBits.join('  ·  ');
        topLine.appendChild(cEl);
      }
      const licBits = [
        b.mohLicenseNumber ? `MOH License: ${b.mohLicenseNumber}` : '',
        b.authorizationNumber ? `Auth #: ${b.authorizationNumber}` : '',
      ].filter(Boolean);
      if (licBits.length) {
        const lEl = document.createElement('div');
        lEl.className = 'lh-license-line mono';
        lEl.textContent = licBits.join('  |  ');
        topLine.appendChild(lEl);
      }
      wrapper.appendChild(topLine);

      const metaStrip = document.createElement('div');
      metaStrip.className = 'lh-centered-meta-strip';
      const metaLeft = document.createElement('div');
      metaLeft.className = 'mono';
      metaLeft.textContent = `${m.templateCode || ''} · v${m.version || '1.0'} · ${m.departmentCode || 'GEN'}`;
      metaStrip.appendChild(metaLeft);
      if (m.copyStamp && m.copyStamp !== 'NONE') {
        const stamp = document.createElement('span');
        stamp.className = 'paper-copy-stamp mono';
        stamp.textContent = m.copyStamp;
        metaStrip.appendChild(stamp);
      }
      if (m.qrDataUrl) {
        const qrBox = document.createElement('div');
        qrBox.className = 'a4-qr-box a4-qr-compact';
        const qImg = document.createElement('img');
        qImg.src = m.qrDataUrl;
        qImg.alt = 'Verification QR';
        qrBox.appendChild(qImg);
        metaStrip.appendChild(qrBox);
      }
      wrapper.appendChild(metaStrip);
      return wrapper;
    }

    // CLASSIC or MINIMAL (or Thermal centered automatically via CSS)
    const left = document.createElement('div');
    left.className = 'lh-brand-left';
    const img = document.createElement('img');
    img.className = 'lh-logo';
    img.src = logoSrc;
    img.alt = b.hospitalName || 'Hospital Logo';
    left.appendChild(img);

    const txt = document.createElement('div');
    txt.className = 'lh-brand-text';
    if (b.regionalDelegation && !isThermal) {
      const del = document.createElement('div');
      del.className = 'lh-ministry-line';
      del.textContent = [b.regionalDelegation, b.healthDistrict].filter(Boolean).join(' · ');
      txt.appendChild(del);
    }
    const nameEl = document.createElement('div');
    nameEl.className = 'lh-hosp-name';
    nameEl.textContent = b.hospitalName || m.hospitalName || 'OPES Medical Center';
    txt.appendChild(nameEl);

    if (b.hospitalTagline && layout !== 'MINIMAL') {
      const tag = document.createElement('div');
      tag.className = 'lh-tagline';
      tag.textContent = b.hospitalTagline;
      txt.appendChild(tag);
    }

    const addrParts = [b.addressLine1, b.cityCountry].filter(Boolean);
    const phoneParts = [
      b.phonePrimary ? `Tel: ${b.phonePrimary}` : '',
      b.phoneEmergency && !isThermal ? `Emerg: ${b.phoneEmergency}` : '',
      b.email && !isThermal ? b.email : '',
    ].filter(Boolean);
    if (addrParts.length || phoneParts.length) {
      const sub = document.createElement('div');
      sub.className = 'lh-contact-line';
      sub.textContent = [...addrParts, ...phoneParts].join(' · ');
      txt.appendChild(sub);
    }
    if ((b.mohLicenseNumber || b.authorizationNumber) && !isThermal) {
      const lic = document.createElement('div');
      lic.className = 'lh-license-line mono';
      lic.textContent = [
        b.mohLicenseNumber ? `MOH Lic: ${b.mohLicenseNumber}` : '',
        b.authorizationNumber ? `Auth: ${b.authorizationNumber}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      txt.appendChild(lic);
    }
    left.appendChild(txt);
    wrapper.appendChild(left);

    const right = document.createElement('div');
    right.className = 'lh-meta-right';
    const metaLines = document.createElement('div');
    metaLines.className = 'lh-meta-lines mono';
    const rows = [
      m.templateCode ? `Form: ${m.templateCode} (v${m.version || '1.0'})` : '',
      m.uid ? `UID: ${m.uid}` : '',
      m.status ? `Status: ${m.status}` : '',
      m.dateStr || new Date().toLocaleDateString(),
    ].filter(Boolean);
    for (const r of rows) {
      const d = document.createElement('div');
      d.textContent = r;
      metaLines.appendChild(d);
    }
    if (m.copyStamp && m.copyStamp !== 'NONE') {
      const st = document.createElement('div');
      st.className = 'paper-copy-stamp mono';
      st.textContent = m.copyStamp;
      metaLines.appendChild(st);
    }
    right.appendChild(metaLines);

    if (m.qrDataUrl && !isThermal) {
      const qrBox = document.createElement('div');
      qrBox.className = 'a4-qr-box';
      const qImg = document.createElement('img');
      qImg.src = m.qrDataUrl;
      qImg.alt = 'QR Verification';
      qrBox.appendChild(qImg);
      right.appendChild(qrBox);
    }
    wrapper.appendChild(right);
    return wrapper;
  }

  function buildWatermarkElement(branding) {
    const b = branding || {};
    if (b.showWatermark === false) return null;
    const src = b.watermarkDataUrl || b.officialSealDataUrl || b.logoDataUrl || '';
    if (!src) return null;
    const wm = document.createElement('div');
    wm.className = 'paper-watermark';
    wm.setAttribute('aria-hidden', 'true');
    const img = document.createElement('img');
    img.src = src;
    img.alt = '';
    wm.appendChild(img);
    return wm;
  }

  function buildDirectorSignoffBlock(signoff, branding) {
    if (!signoff) return null;
    const b = branding || {};
    const box = document.createElement('div');
    box.className = 'director-signoff-box';

    const left = document.createElement('div');
    left.className = 'director-signoff-left';
    const heading = document.createElement('div');
    heading.className = 'director-signoff-heading';
    heading.textContent = 'OFFICIAL DIRECTOR APPROVAL & SIGNATURE';
    left.appendChild(heading);

    if (signoff.signatureDataUrl) {
      const sigImg = document.createElement('img');
      sigImg.className = 'director-signoff-img';
      sigImg.src = signoff.signatureDataUrl;
      sigImg.alt = 'Director Signature';
      left.appendChild(sigImg);
    }
    const nameEl = document.createElement('div');
    nameEl.className = 'director-signoff-name';
    nameEl.textContent = signoff.signedBy || 'Hospital Director';
    left.appendChild(nameEl);

    const titleEl = document.createElement('div');
    titleEl.className = 'director-signoff-meta';
    titleEl.textContent = `${signoff.title || 'Hospital / Medical Director'} · ${signoff.signedAt ? new Date(signoff.signedAt).toLocaleString() : ''}`;
    left.appendChild(titleEl);

    if (signoff.note) {
      const noteEl = document.createElement('div');
      noteEl.className = 'director-signoff-note';
      noteEl.textContent = signoff.note;
      left.appendChild(noteEl);
    }
    box.appendChild(left);

    const sealSrc = signoff.officialSealDataUrl || b.officialSealDataUrl || '';
    if (sealSrc) {
      const sealWrap = document.createElement('div');
      sealWrap.className = 'director-seal-stamp';
      const sealImg = document.createElement('img');
      sealImg.src = sealSrc;
      sealImg.alt = 'Official Hospital Seal';
      sealWrap.appendChild(sealImg);
      const cap = document.createElement('span');
      cap.className = 'mono';
      cap.textContent = 'OFFICIAL SEAL';
      sealWrap.appendChild(cap);
      box.appendChild(sealWrap);
    }
    return box;
  }

  function buildColorLegendBar() {
    const items = [
      {tone: 'critical', label: 'Critical / Allergies'},
      {tone: 'warning', label: 'Precautions'},
      {tone: 'vitals', label: 'Vitals'},
      {tone: 'lab', label: 'Lab & Imaging'},
      {tone: 'medication', label: 'Rx / Plan'},
      {tone: 'consent', label: 'Consent & Sign-Off'},
    ];
    const bar = document.createElement('div');
    bar.className = 'paper-color-legend no-print';
    const title = document.createElement('span');
    title.className = 'legend-lead';
    title.textContent = 'Clinical Color Coding:';
    bar.appendChild(title);
    for (const it of items) {
      const chip = document.createElement('span');
      chip.className = `legend-item legend-${it.tone}`;
      const dot = document.createElement('span');
      dot.className = 'legend-dot';
      chip.appendChild(dot);
      const txt = document.createElement('span');
      txt.textContent = it.label;
      chip.appendChild(txt);
      bar.appendChild(chip);
    }
    return bar;
  }

  function resolveFieldSpan(field, cols) {
    const maxCols = Math.max(1, Math.min(4, Number(cols) || 2));
    if (
      field.type === 'textarea' ||
      field.type === 'vitals_grid' ||
      field.type === 'lab_grid' ||
      field.type === 'medication_table' ||
      field.type === 'items_table' ||
      field.type === 'consultation_register_table' ||
      field.type === 'admission_register_table' ||
      field.type === 'signature'
    ) {
      return maxCols;
    }
    if (field.span && Number(field.span) > 0) {
      return Math.min(maxCols, Math.max(1, Number(field.span)));
    }
    if (field.fullWidth) return maxCols;
    return 1;
  }

  function resolveSectionCols(sec, paperSize) {
    if (paperSize === 'THERMAL_80' || paperSize === 'THERMAL_58') return 1;
    if (paperSize === 'A6') return 2;
    if (sec && sec.columns && Number(sec.columns) >= 1 && Number(sec.columns) <= 4) {
      return Number(sec.columns);
    }
    const fields = Array.isArray(sec && sec.fields) ? sec.fields : [];
    const hasSmallFields = fields.some((f) => f.span === 1 && fields.length >= 6);
    if (hasSmallFields && paperSize === 'A4') return 4;
    if (fields.length >= 4 && fields.every((f) => ['text', 'number', 'date', 'time', 'select'].includes(f.type))) {
      return 3;
    }
    return 2;
  }

  // ─── 3. Offline Web Audio API Hospital Sound Engine ────────────────────────
  const SOUND_STORAGE_KEY = 'opes_cdms_sound_muted_v1';
  let audioCtx = null;

  function getAudioCtx() {
    if (!audioCtx && typeof window !== 'undefined') {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playToneSequence(notes) {
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      let t = ctx.currentTime + 0.01;
      for (const n of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = n.type || 'sine';
        osc.frequency.setValueAtTime(n.freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(n.vol || 0.12, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + n.dur + 0.02);
        t += n.step || n.dur * 0.85;
      }
    } catch {
      // Audio playback blocked before user gesture
    }
  }

  const OpesSoundEngine = {
    isMuted() {
      try {
        return localStorage.getItem(SOUND_STORAGE_KEY) === 'true';
      } catch {
        return false;
      }
    },
    setMuted(muted) {
      try {
        localStorage.setItem(SOUND_STORAGE_KEY, muted ? 'true' : 'false');
      } catch {
        // ignore
      }
      return Boolean(muted);
    },
    toggleMute() {
      return this.setMuted(!this.isMuted());
    },
    play(eventName, force = false) {
      if (!force && this.isMuted()) return;
      if (eventName === 'peer_connected') {
        playToneSequence([
          {freq: 523.25, dur: 0.14, step: 0.12, vol: 0.11}, // C5
          {freq: 659.25, dur: 0.22, step: 0.18, vol: 0.13}, // E5
        ]);
      } else if (eventName === 'peer_disconnected') {
        playToneSequence([
          {freq: 587.33, dur: 0.14, step: 0.12, vol: 0.09}, // D5
          {freq: 440.0, dur: 0.2, step: 0.18, vol: 0.09}, // A4
        ]);
      } else if (eventName === 'doc_received') {
        playToneSequence([
          {freq: 783.99, dur: 0.12, step: 0.1, vol: 0.13}, // G5
          {freq: 987.77, dur: 0.12, step: 0.1, vol: 0.13}, // B5
          {freq: 1174.66, dur: 0.26, step: 0.22, vol: 0.14}, // D6
        ]);
      } else if (eventName === 'director_signed') {
        playToneSequence([
          {freq: 523.25, dur: 0.16, step: 0.11, vol: 0.12}, // C5
          {freq: 783.99, dur: 0.18, step: 0.12, vol: 0.13}, // G5
          {freq: 1046.5, dur: 0.3, step: 0.24, vol: 0.14}, // C6
        ]);
      } else if (eventName === 'urgent_alert') {
        playToneSequence([
          {freq: 880.0, dur: 0.16, step: 0.14, vol: 0.18, type: 'triangle'},
          {freq: 1174.66, dur: 0.16, step: 0.14, vol: 0.18, type: 'triangle'},
          {freq: 880.0, dur: 0.16, step: 0.14, vol: 0.18, type: 'triangle'},
          {freq: 1174.66, dur: 0.24, step: 0.22, vol: 0.2, type: 'triangle'},
        ]);
      } else if (eventName === 'chat_message') {
        playToneSequence([
          {freq: 698.46, dur: 0.1, step: 0.09, vol: 0.1}, // F5
          {freq: 880.0, dur: 0.16, step: 0.14, vol: 0.11}, // A5
        ]);
      } else {
        playToneSequence([
          {freq: 659.25, dur: 0.12, step: 0.1, vol: 0.1},
          {freq: 880.0, dur: 0.18, step: 0.16, vol: 0.11},
        ]);
      }
    },
  };

  window.OpesPaperEngine = {
    TONE_META,
    getSemanticSectionTone,
    getSemanticFieldTone,
    detectResultFlagTone,
    getVitalAlertTone,
    applyBrandingTheme,
    buildBrandedLetterhead,
    buildWatermarkElement,
    buildDirectorSignoffBlock,
    buildColorLegendBar,
    resolveFieldSpan,
    resolveSectionCols,
  };
  window.OpesSoundEngine = OpesSoundEngine;
})();
