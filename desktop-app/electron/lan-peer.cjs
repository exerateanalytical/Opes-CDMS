/**
 * Offline LAN Peer Discovery, Shared Folder Sync & Mobile QR Handoff Server
 * for OPES CDMS Desktop (v1.0.5).
 *
 * 1. Discovery: UDP broadcast beacon on port 41234 (metadata ONLY — never PHI).
 * 2. Authentication: HMAC-SHA256 signature (`X-OPES-LAN-Sig`), timestamp, and nonce
 *    with a ±5-minute replay window + 6-digit hospital pairing code handshake.
 * 3. Document & Shared Folder Sync: `/lan/sync/push`, `/lan/sync/pull`,
 *    `/lan/shared/push`, `/lan/shared/pull` (inter-department HR -> Printing House,
 *    Stock -> Director/Secretary over hospital Wi-Fi with zero internet).
 * 4. Same-Network Mobile QR Handoff: `/lan/mobile/:token` lets any phone/tablet
 *    on the same hospital Wi-Fi scan a document's QR code to continue editing
 *    and save directly back to the Desktop workstation in real time.
 */
'use strict';

const crypto = require('node:crypto');
const dgram = require('node:dgram');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {sanitizeStoredFilename} = require('./db.cjs');

const DISCOVERY_PORT = 41234;
const SYNC_PORT = 47821;
const PEER_TTL_MS = 20_000;
const REPLAY_WINDOW_MS = 5 * 60_000;
const MOBILE_HANDOFF_TTL_MS = 20 * 60_000;
const MAX_SHARED_SYNC_BYTES = 8 * 1024 * 1024;

function getLocalLanIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

function hmacSign(secret, payload) {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function safeEqualHex(a, b) {
  const ba = Buffer.from(String(a || ''), 'hex');
  const bb = Buffer.from(String(b || ''), 'hex');
  if (ba.length === 0 || ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function safeEqualText(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length === 0 || ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function deriveLanKey(secret) {
  return crypto.createHash('sha256').update(`opes-cdms-lan-v1:${String(secret || '')}`).digest();
}

function encryptLanPayload(secret, obj) {
  const key = deriveLanKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const pt = Buffer.from(JSON.stringify(obj), 'utf8');
  const ct = Buffer.concat([cipher.update(pt), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ct: ct.toString('base64'),
  };
}

function decryptLanPayload(secret, envelope) {
  if (!envelope || envelope.alg !== 'aes-256-gcm' || !envelope.iv || !envelope.tag || typeof envelope.ct !== 'string') {
    throw new Error('Invalid encrypted LAN payload envelope.');
  }
  const key = deriveLanKey(secret);
  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  const ct = Buffer.from(envelope.ct, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const pt = Buffer.concat([decipher.update(ct), decipher.final()]);
  return JSON.parse(pt.toString('utf8'));
}

function isPrivateLanAddress(host) {
  let h = String(host || '').trim().toLowerCase();
  if (!h) return false;
  if (h.startsWith('::ffff:')) h = h.slice(7);
  if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local')) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const octets = m.slice(1).map(Number);
  if (octets.some((n) => n > 255)) return false;
  const [a, b] = octets;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveConfinedPath(baseDir, storedName) {
  const safeName = sanitizeStoredFilename(storedName);
  const absBase = path.resolve(baseDir);
  const resolved = path.resolve(absBase, safeName);
  if (!resolved.startsWith(absBase + path.sep)) {
    throw new Error('Invalid file path outside shared folder.');
  }
  return {safeName, resolved};
}

const TABLE_FIELD_TYPES = new Set([
  'vitals_grid',
  'lab_grid',
  'items_table',
  'medication_table',
  'consultation_register_table',
  'admission_register_table',
]);

function getMobileTableColumns(f) {
  if (Array.isArray(f.tableHeaders) && f.tableHeaders.length) return f.tableHeaders.map((c) => String(c));
  if (Array.isArray(f.columns) && f.columns.length) {
    return f.columns.map((c) => (typeof c === 'string' ? c : c.label || c.key || 'Column'));
  }
  if (f.type === 'vitals_grid') return ['Time', 'BP (mmHg)', 'HR (bpm)', 'Temp (°C)', 'SpO2 (%)', 'RR'];
  if (f.type === 'lab_grid') return ['Test / Analyte', 'Result', 'Units', 'Reference Range', 'Flag'];
  if (f.type === 'medication_table') return ['Medication', 'Dose', 'Route', 'Frequency', 'Notes'];
  if (f.type === 'consultation_register_table') {
    return ['Date', 'Patient Name', 'MRN', 'Age / Sex', 'Chief Complaint / Dx', 'Plan'];
  }
  if (f.type === 'admission_register_table') {
    return ['Date', 'Patient Name', 'MRN', 'Ward / Bed', 'Admission Diagnosis', 'Attending'];
  }
  return ['Item', 'Details', 'Quantity / Value', 'Remarks'];
}

function renderMobileHandoffPage(session, hospitalName, savedBanner = '') {
  const fieldsHtml = (session.sections || [])
    .map((sec) => {
      const items = (sec.fields || [])
        .map((f) => {
          const key = f.key || f.id || f.label || 'field';
          const rawVal = session.formData && session.formData[key] !== undefined ? session.formData[key] : f.defaultValue ?? '';
          const fieldName = 'f_' + encodeURIComponent(key);
          const unitBadge = f.unit ? ` <span class="unit">(${escapeHtml(f.unit)})</span>` : '';
          const helpLine = f.helperText ? `<div class="help">${escapeHtml(f.helperText)}</div>` : '';
          const lbl = escapeHtml(f.label || key) + (f.required ? ' *' : '') + unitBadge;

          if (TABLE_FIELD_TYPES.has(f.type)) {
            const cols = getMobileTableColumns(f);
            const rows = Array.isArray(rawVal) && rawVal.length ? rawVal : [{}];
            const rowCards = rows
              .map((rowObj, rIdx) => {
                const cells = cols
                  .map((col, cIdx) => {
                    const cellName = `t_${encodeURIComponent(key)}__${rIdx}__${cIdx}`;
                    const cv = rowObj && rowObj[col] !== undefined ? rowObj[col] : '';
                    return `<label class="cell-lbl">${escapeHtml(col)}<input type="text" name="${cellName}" value="${escapeHtml(cv)}"/></label>`;
                  })
                  .join('');
                return `<div class="tbl-row"><div class="tbl-row-head">Entry #${rIdx + 1}</div><div class="tbl-grid">${cells}</div></div>`;
              })
              .join('');
            return `<div class="tbl-block"><div class="lbl">${lbl}</div>${helpLine}${rowCards}</div>`;
          }

          if (f.type === 'textarea') {
            const r = Number(f.rows) > 0 ? Math.min(Number(f.rows), 8) : 3;
            return `<label class="lbl">${lbl}<textarea name="${fieldName}" rows="${r}" placeholder="${escapeHtml(f.placeholder || '')}">${escapeHtml(rawVal)}</textarea>${helpLine}</label>`;
          }
          if (f.type === 'select' && Array.isArray(f.options)) {
            const opts = ['<option value="">Select...</option>']
              .concat(
                f.options.map((o) => {
                  const ov = typeof o === 'string' ? o : o.value || o.label || '';
                  const ol = typeof o === 'string' ? o : o.label || ov;
                  const sel = String(rawVal) === String(ov) ? ' selected' : '';
                  return `<option value="${escapeHtml(ov)}"${sel}>${escapeHtml(ol)}</option>`;
                }),
              )
              .join('');
            return `<label class="lbl">${lbl}<select name="${fieldName}">${opts}</select>${helpLine}</label>`;
          }
          if (f.type === 'radio') {
            const opts = (Array.isArray(f.options) && f.options.length ? f.options : ['Yes', 'No', 'N/A'])
              .map((o) => {
                const ov = typeof o === 'string' ? o : o.value || o.label || '';
                const ol = typeof o === 'string' ? o : o.label || ov;
                const chk = String(rawVal) === String(ov) ? ' checked' : '';
                return `<label class="rad-opt"><input type="radio" name="${fieldName}" value="${escapeHtml(ov)}"${chk}/> <span>${escapeHtml(ol)}</span></label>`;
              })
              .join('');
            return `<div class="lbl">${lbl}<div class="rad-row">${opts}</div>${helpLine}</div>`;
          }
          if (f.type === 'checkbox' || f.type === 'checklist_row') {
            const chk = rawVal ? ' checked' : '';
            return `<label class="chk"><input type="checkbox" name="${fieldName}" value="true"${chk}/> <span>${lbl}</span></label>${helpLine}`;
          }
          const inputType = f.type === 'date' || f.type === 'time' || f.type === 'number' ? f.type : 'text';
          const ph = f.type === 'signature' ? f.placeholder || 'Type clinician full name & credential' : f.placeholder || '';
          return `<label class="lbl">${lbl}<input type="${inputType}" name="${fieldName}" placeholder="${escapeHtml(ph)}" value="${escapeHtml(rawVal)}"/>${helpLine}</label>`;
        })
        .join('');
      if (!items) return '';
      return `<section class="card"><h3>${escapeHtml(sec.title || 'Clinical Section')}</h3>${items}</section>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>OPES CDMS Mobile Continuation — ${escapeHtml(session.title)}</title>
<style>
  body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;background:#f5f7f9;color:#172b4d;}
  header{background:#073656;color:#fff;padding:16px 18px;border-bottom:3px solid #b8923b;}
  header h1{margin:0;font-size:17px;}
  header p{margin:4px 0 0;font-size:12px;color:#c3d2e0;}
  main{max-width:680px;margin:0 auto;padding:14px;}
  .banner{background:#e8f5ec;border:1px solid #72a483;color:#166534;padding:10px 12px;border-radius:6px;margin-bottom:12px;font-size:13px;font-weight:600;}
  .card{background:#fff;border:1px solid #d9e0e7;border-radius:8px;padding:14px;margin-bottom:12px;}
  .card h3{margin:0 0 10px;font-size:14px;color:#073656;border-bottom:1px solid #e9eef3;padding-bottom:6px;}
  .lbl{display:block;font-size:12.5px;font-weight:600;color:#17212b;margin-bottom:10px;}
  .unit{color:#0f8b9d;font-weight:700;font-size:11.5px;}
  .help{font-size:11.5px;font-weight:400;color:#526174;margin-top:3px;}
  input[type=text],input[type=date],input[type=time],input[type=number],select,textarea{
    display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:10px;border:1px solid #cbd2d5;border-radius:6px;font-size:15px;font-family:inherit;background:#fff;color:#172b4d;
  }
  .chk,.rad-opt{display:flex;align-items:center;gap:8px;font-size:13.5px;margin-bottom:8px;font-weight:500;}
  .rad-row{display:flex;flex-wrap:wrap;gap:12px;margin-top:6px;}
  .tbl-block{margin-bottom:12px;}
  .tbl-row{background:#f8fafc;border:1px solid #d9e0e7;border-radius:6px;padding:10px;margin-top:8px;}
  .tbl-row-head{font-size:11.5px;font-weight:700;color:#073656;margin-bottom:6px;}
  .tbl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;}
  .cell-lbl{font-size:11.5px;font-weight:600;color:#334155;}
  .btn{width:100%;padding:13px;border:0;border-radius:7px;background:#0f8b9d;color:#fff;font-size:15px;font-weight:700;cursor:pointer;}
  footer{text-align:center;padding:14px;font-size:11.5px;color:#526174;}
</style></head><body>
<header>
  <h1>${escapeHtml(session.title)}</h1>
  <p>${escapeHtml(hospitalName)} · ${escapeHtml(session.templateCode)} · Same-Network LAN Continuation</p>
</header>
<main>
  ${savedBanner ? `<div class="banner">${escapeHtml(savedBanner)}</div>` : ''}
  <form method="POST" action="/lan/mobile/${encodeURIComponent(session.token)}/save">
    <section class="card">
      <h3>Patient &amp; Document Header</h3>
      <label class="lbl">Patient Full Name<input type="text" name="patientName" value="${escapeHtml(session.patientName)}"/></label>
      <label class="lbl">Medical Record No. (MRN)<input type="text" name="patientMrn" value="${escapeHtml(session.patientMrn)}"/></label>
      <label class="lbl">Date of Birth<input type="date" name="patientDob" value="${escapeHtml(session.patientDob)}"/></label>
      <label class="lbl">Encounter / Visit No.<input type="text" name="encounterNumber" value="${escapeHtml(session.encounterNumber)}"/></label>
      <label class="lbl">Status
        <select name="status">
          <option value="DRAFT"${session.status === 'DRAFT' ? ' selected' : ''}>Draft</option>
          <option value="IN_REVIEW"${session.status === 'IN_REVIEW' ? ' selected' : ''}>In Review</option>
          <option value="FINALIZED"${session.status === 'FINALIZED' ? ' selected' : ''}>Finalized</option>
        </select>
      </label>
    </section>
    ${fieldsHtml}
    <button type="submit" class="btn">Save &amp; Sync Back to Desktop Workstation</button>
  </form>
</main>
<footer>Powered by OPES Health Systems · Local Hospital Wi-Fi Session (No Internet Needed)</footer>
</body></html>`;
}

class LanPeerService {
  constructor({localDb, nodeId, getProfile, getActiveStaff, sharedFolderDir, onMobileDocumentSaved, onAutoSynced, onPeerEvent}) {
    this.localDb = localDb;
    this.nodeId = nodeId || `NODE-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    this.getProfile = getProfile;
    this.getActiveStaff = typeof getActiveStaff === 'function' ? getActiveStaff : () => null;
    this.sharedFolderDir = sharedFolderDir || '';
    this.onMobileDocumentSaved = typeof onMobileDocumentSaved === 'function' ? onMobileDocumentSaved : null;
    this.onAutoSynced = typeof onAutoSynced === 'function' ? onAutoSynced : null;
    this.onPeerEvent = typeof onPeerEvent === 'function' ? onPeerEvent : null;
    this.peers = new Map();
    this.seenNonces = new Map();
    this.pairFailures = new Map();
    this.mobileSessions = new Map();
    this.udpSocket = null;
    this.httpServer = null;
    this.beaconTimer = null;
    this.autoSyncTimer = null;
    this.autoSyncEnabled = localDb.getMeta('lan_auto_sync') !== 'false';
    this.lastAutoSyncAt = null;
    this.running = false;
    this.lastError = null;
  }

  emitPeerEvent(evt) {
    if (this.onPeerEvent) {
      try {
        this.onPeerEvent(evt);
      } catch {
        // Non-fatal UI notification error
      }
    }
  }

  getClusterSecret() {
    const onboarding = this.localDb.getOnboardingState();
    return onboarding.lanClusterKey || onboarding.lanPairingCode || '';
  }

  getCampusHash() {
    const onboarding = this.localDb.getOnboardingState();
    const raw = (onboarding.hospitalName || 'opes-local').trim().toLowerCase();
    return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12);
  }

  createMobileHandoff(docPayload, actor = 'offline@local') {
    this.prunePeers();
    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = Date.now() + MOBILE_HANDOFF_TTL_MS;
    const session = {
      token,
      uid: docPayload.uid || '',
      templateCode: String(docPayload.templateCode || ''),
      title: String(docPayload.title || 'Clinical Document'),
      departmentCode: String(docPayload.departmentCode || 'GEN'),
      patientName: String(docPayload.patientName || ''),
      patientMrn: String(docPayload.patientMrn || ''),
      patientDob: String(docPayload.patientDob || ''),
      encounterNumber: String(docPayload.encounterNumber || ''),
      status: String(docPayload.status || 'DRAFT'),
      formData: JSON.parse(JSON.stringify(docPayload.formData || {})),
      sections: Array.isArray(docPayload.sections) ? docPayload.sections : [],
      actor: String(actor || 'offline@local'),
      expiresAt,
    };
    this.mobileSessions.set(token, session);
    const localIp = getLocalLanIp();
    const url = `http://${localIp}:${SYNC_PORT}/lan/mobile/${token}`;
    this.localDb.appendAudit('MOBILE_QR_HANDOFF_CREATED', actor, {
      templateCode: session.templateCode,
      uid: session.uid || 'new-draft',
    });
    return {token, url, localIp, syncPort: SYNC_PORT, expiresAt: new Date(expiresAt).toISOString()};
  }

  start() {
    if (this.running) return this.getStatus();
    this.running = true;
    this.lastError = null;

    try {
      this.httpServer = http.createServer((req, res) => {
        this.handleHttpRequest(req, res);
      });
      this.httpServer.on('error', (err) => {
        this.lastError = err.message || 'LAN sync server error';
      });
      this.httpServer.listen(SYNC_PORT, '0.0.0.0');
    } catch (err) {
      this.lastError = err.message || 'Unable to start LAN HTTP server';
    }

    try {
      this.udpSocket = dgram.createSocket({type: 'udp4', reuseAddr: true});
      this.udpSocket.on('error', (err) => {
        this.lastError = err.message || 'LAN discovery error';
      });
      this.udpSocket.on('message', (msg, rinfo) => {
        this.handleBeacon(msg, rinfo);
      });
      this.udpSocket.bind(DISCOVERY_PORT, () => {
        try {
          this.udpSocket.setBroadcast(true);
        } catch {
          // Ignore broadcast flag failures on restricted NICs
        }
        this.broadcastBeacon();
        this.beaconTimer = setInterval(() => {
          this.prunePeers();
          this.broadcastBeacon();
        }, 5000);
        if (this.beaconTimer.unref) this.beaconTimer.unref();
      });
    } catch (err) {
      this.lastError = err.message || 'Unable to bind UDP discovery socket';
    }

    this.startAutoSyncLoop();
    return this.getStatus();
  }

  setAutoSync(enabled) {
    this.autoSyncEnabled = Boolean(enabled);
    this.localDb.setMeta('lan_auto_sync', this.autoSyncEnabled ? 'true' : 'false');
    if (this.autoSyncEnabled && this.running) {
      this.startAutoSyncLoop();
    } else if (this.autoSyncTimer) {
      clearInterval(this.autoSyncTimer);
      this.autoSyncTimer = null;
    }
    return this.getStatus();
  }

  startAutoSyncLoop() {
    if (this.autoSyncTimer) clearInterval(this.autoSyncTimer);
    if (!this.autoSyncEnabled) return;
    this.autoSyncTimer = setInterval(async () => {
      if (!this.running || !this.autoSyncEnabled) return;
      this.prunePeers();
      for (const peer of this.peers.values()) {
        if (!peer.sameHospitalHint) continue;
        try {
          const out = await this.syncWithPeer({address: peer.address, syncPort: peer.syncPort});
          this.lastAutoSyncAt = new Date().toISOString();
          if (
            this.onAutoSynced &&
            (out.pulled > 0 || out.sharedPulled > 0 || out.customTemplatesPulled > 0 || (out.newSharedItems && out.newSharedItems.length > 0))
          ) {
            this.onAutoSynced(out);
          }
        } catch {
          // Silent retry on next interval if peer requires manual pairing code
        }
      }
    }, 45_000);
    if (this.autoSyncTimer.unref) this.autoSyncTimer.unref();
  }

  stop() {
    this.running = false;
    if (this.beaconTimer) {
      clearInterval(this.beaconTimer);
      this.beaconTimer = null;
    }
    if (this.autoSyncTimer) {
      clearInterval(this.autoSyncTimer);
      this.autoSyncTimer = null;
    }
    if (this.udpSocket) {
      try {
        this.udpSocket.close();
      } catch {
        // Ignore
      }
      this.udpSocket = null;
    }
    if (this.httpServer) {
      try {
        this.httpServer.close();
      } catch {
        // Ignore
      }
      this.httpServer = null;
    }
  }

  broadcastBeacon() {
    if (!this.udpSocket) return;
    const profile = this.getProfile();
    const staff = this.getActiveStaff ? this.getActiveStaff() : null;
    const packet = JSON.stringify({
      t: 'OPES-LAN-BEACON-V1',
      nodeId: this.nodeId,
      deviceName: os.hostname(),
      hospitalName: profile.hospitalName || 'OPES Local Workstation',
      campusHash: this.getCampusHash(),
      role: 'desktop-hub',
      activeUser: (staff && (staff.fullName || staff.username)) || '',
      activeRole: (staff && staff.role) || '',
      syncPort: SYNC_PORT,
      ts: Date.now(),
    });
    const buf = Buffer.from(packet, 'utf8');
    try {
      this.udpSocket.send(buf, 0, buf.length, DISCOVERY_PORT, '255.255.255.255');
    } catch {
      // Ignore unreachable network errors when Wi-Fi is off
    }
  }

  handleBeacon(msg, rinfo) {
    try {
      const data = JSON.parse(msg.toString('utf8'));
      if (data.t !== 'OPES-LAN-BEACON-V1' || !data.nodeId || data.nodeId === this.nodeId) return;
      const existing = this.peers.get(data.nodeId);
      const now = Date.now();
      const peerRecord = {
        nodeId: data.nodeId,
        deviceName: String(data.deviceName || 'Peer Computer').slice(0, 80),
        hospitalName: String(data.hospitalName || 'Hospital Workstation').slice(0, 120),
        campusHash: String(data.campusHash || ''),
        sameHospitalHint: data.campusHash === this.getCampusHash(),
        role: String(data.role || 'desktop-hub'),
        activeUser: String(data.activeUser || '').slice(0, 80),
        activeRole: String(data.activeRole || '').slice(0, 40),
        address: rinfo.address,
        syncPort: Number(data.syncPort) || SYNC_PORT,
        connectedAt: existing ? existing.connectedAt : new Date(now).toISOString(),
        lastSeenAt: now,
      };
      this.peers.set(data.nodeId, peerRecord);
      if (!existing) {
        this.emitPeerEvent({type: 'peer_connected', peer: peerRecord, totalPeers: this.peers.size});
      }
    } catch {
      // Ignore malformed UDP packets
    }
  }

  prunePeers() {
    const now = Date.now();
    const cutoff = now - PEER_TTL_MS;
    for (const [id, peer] of this.peers.entries()) {
      if (peer.lastSeenAt < cutoff) {
        this.peers.delete(id);
        this.emitPeerEvent({type: 'peer_disconnected', peer, totalPeers: this.peers.size});
      }
    }
    const nonceCutoff = now - REPLAY_WINDOW_MS;
    for (const [nonce, ts] of this.seenNonces.entries()) {
      if (ts < nonceCutoff) this.seenNonces.delete(nonce);
    }
    for (const [tok, sess] of this.mobileSessions.entries()) {
      if (sess.expiresAt < now) this.mobileSessions.delete(tok);
    }
  }

  verifySignedRequest(req, rawBody) {
    const secret = this.getClusterSecret();
    if (!secret) return {ok: false, reason: 'LAN pairing code not configured on this workstation.'};
    const ts = String(req.headers['x-opes-lan-ts'] || '');
    const nonce = String(req.headers['x-opes-lan-nonce'] || '');
    const sig = String(req.headers['x-opes-lan-sig'] || '');
    const tsNum = Number(ts);
    if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > REPLAY_WINDOW_MS) {
      return {ok: false, reason: 'LAN request timestamp expired.'};
    }
    if (!nonce || nonce.length < 8 || this.seenNonces.has(nonce)) {
      return {ok: false, reason: 'Duplicate or invalid LAN request nonce.'};
    }
    const expected = hmacSign(secret, `${ts}.${nonce}.${req.method}.${req.url}.${rawBody}`);
    if (!safeEqualHex(expected, sig)) {
      return {ok: false, reason: 'Invalid hospital LAN pairing signature.'};
    }
    this.seenNonces.set(nonce, Date.now());
    return {ok: true};
  }

  readBody(req, maxBytes = 12 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      let total = 0;
      const chunks = [];
      req.on('data', (chunk) => {
        total += chunk.length;
        if (total > maxBytes) {
          reject(new Error('Payload too large'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  sendJson(res, status, obj) {
    const payload = JSON.stringify(obj);
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(payload);
  }

  sendHtml(res, status, html) {
    res.writeHead(status, {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self';",
    });
    res.end(html);
  }

  findMobileSession(token) {
    this.prunePeers();
    for (const [k, v] of this.mobileSessions.entries()) {
      if (safeEqualText(k, token)) return v;
    }
    return null;
  }

  async handleHttpRequest(req, res) {
    try {
      const urlPath = String(req.url || '/').split('?')[0];
      const profile = this.getProfile();
      const remoteIp = String(req.socket.remoteAddress || '');

      // 1. Mobile Same-Network QR Handoff (Private LAN only + 256-bit one-time token)
      const mobMatch = urlPath.match(/^\/lan\/mobile\/([a-f0-9]{48})(\/save)?$/);
      if (mobMatch) {
        if (!isPrivateLanAddress(remoteIp)) {
          this.sendHtml(res, 403, '<h3>Same-network LAN access required.</h3>');
          return;
        }
        const token = mobMatch[1];
        const isSave = Boolean(mobMatch[2]);
        const sess = this.findMobileSession(token);
        if (!sess) {
          this.sendHtml(
            res,
            404,
            '<h3>This mobile handoff QR link has expired. Generate a fresh QR code from the Desktop editor.</h3>',
          );
          return;
        }
        if (req.method === 'GET' && !isSave) {
          this.sendHtml(res, 200, renderMobileHandoffPage(sess, profile.hospitalName || 'OPES CDMS Desktop'));
          return;
        }
        if (req.method === 'POST' && isSave) {
          const rawForm = await this.readBody(req, 2 * 1024 * 1024);
          const params = new URLSearchParams(rawForm);
          sess.patientName = String(params.get('patientName') || '').trim();
          sess.patientMrn = String(params.get('patientMrn') || '').trim();
          sess.patientDob = String(params.get('patientDob') || '').trim();
          sess.encounterNumber = String(params.get('encounterNumber') || '').trim();
          sess.status = ['DRAFT', 'IN_REVIEW', 'FINALIZED'].includes(params.get('status'))
            ? params.get('status')
            : 'DRAFT';

          // Reset checkbox keys & build lookup for table fields
          const tableFieldsByKey = new Map();
          for (const sec of sess.sections || []) {
            for (const f of sec.fields || []) {
              const key = f.key || f.id || f.label;
              if (!key) continue;
              if (f.type === 'checkbox' || f.type === 'checklist_row') {
                sess.formData[key] = false;
              } else if (TABLE_FIELD_TYPES.has(f.type)) {
                tableFieldsByKey.set(key, getMobileTableColumns(f));
              }
            }
          }
          const tableAccumulator = new Map();
          for (const [k, v] of params.entries()) {
            if (k.startsWith('f_')) {
              const fieldKey = decodeURIComponent(k.slice(2));
              sess.formData[fieldKey] = v === 'true' ? true : v;
            } else if (k.startsWith('t_')) {
              const parts = k.slice(2).split('__');
              if (parts.length === 3) {
                const fieldKey = decodeURIComponent(parts[0]);
                const rowIdx = Number(parts[1]);
                const colIdx = Number(parts[2]);
                const cols = tableFieldsByKey.get(fieldKey);
                if (cols && Number.isInteger(rowIdx) && cols[colIdx]) {
                  if (!tableAccumulator.has(fieldKey)) tableAccumulator.set(fieldKey, []);
                  const arr = tableAccumulator.get(fieldKey);
                  while (arr.length <= rowIdx) arr.push({});
                  arr[rowIdx][cols[colIdx]] = v;
                }
              }
            }
          }
          for (const [fieldKey, rows] of tableAccumulator.entries()) {
            sess.formData[fieldKey] = rows;
          }

          const saved = this.onMobileDocumentSaved
            ? this.onMobileDocumentSaved({
                uid: sess.uid || undefined,
                templateCode: sess.templateCode,
                title: sess.title,
                departmentCode: sess.departmentCode,
                patientName: sess.patientName,
                patientMrn: sess.patientMrn,
                patientDob: sess.patientDob,
                encounterNumber: sess.encounterNumber,
                status: sess.status,
                formData: sess.formData,
                createdByEmail: sess.actor + ' (Mobile LAN)',
              })
            : this.localDb.saveLocalDocument({
                uid: sess.uid || undefined,
                templateCode: sess.templateCode,
                title: sess.title,
                departmentCode: sess.departmentCode,
                patientName: sess.patientName,
                patientMrn: sess.patientMrn,
                patientDob: sess.patientDob,
                encounterNumber: sess.encounterNumber,
                status: sess.status,
                formData: sess.formData,
                createdByEmail: sess.actor + ' (Mobile LAN)',
              });
          sess.uid = saved.uid;
          this.sendHtml(
            res,
            200,
            renderMobileHandoffPage(
              sess,
              profile.hospitalName || 'OPES CDMS Desktop',
              `Saved back to Desktop Workstation! Record ${saved.uid} (v${saved.versionNumber}) is now updated live.`,
            ),
          );
          return;
        }
      }

      // 2. Safe non-PHI discovery ping
      if (req.method === 'GET' && urlPath === '/lan/ping') {
        this.sendJson(res, 200, {
          ok: true,
          nodeId: this.nodeId,
          deviceName: os.hostname(),
          hospitalName: profile.hospitalName || 'OPES Workstation',
          campusHash: this.getCampusHash(),
          pairingRequired: true,
          syncPort: SYNC_PORT,
        });
        return;
      }

      const rawBody = req.method === 'POST' ? await this.readBody(req) : '';

      // Enforce private hospital LAN access on pairing, document sync, and shared folder routes
      if (!isPrivateLanAddress(remoteIp)) {
        this.sendJson(res, 403, {error: 'Same-network private LAN access required.'});
        return;
      }

      // 3. Pairing handshake
      if (req.method === 'POST' && urlPath === '/lan/pair') {
        const failRec = this.pairFailures.get(remoteIp);
        if (failRec && failRec.count >= 5 && Date.now() - failRec.lastAt < 60_000) {
          this.sendJson(res, 429, {error: 'Too many invalid pairing attempts. Try again in 1 minute.'});
          return;
        }
        const body = JSON.parse(rawBody || '{}');
        const onboarding = this.localDb.getOnboardingState();
        const expectedCode = String(onboarding.lanPairingCode || '');
        if (!expectedCode || !safeEqualText(String(body.pairingCode || '').trim(), expectedCode)) {
          const prev = failRec && Date.now() - failRec.lastAt < 60_000 ? failRec.count : 0;
          this.pairFailures.set(remoteIp, {count: prev + 1, lastAt: Date.now()});
          this.sendJson(res, 403, {error: 'Invalid hospital LAN pairing code.'});
          return;
        }
        this.pairFailures.delete(remoteIp);
        this.localDb.appendAudit('LAN_PEER_PAIRED', 'lan-peer', {
          peerDevice: String(body.deviceName || 'unknown').slice(0, 80),
          peerType: String(body.deviceType || 'desktop').slice(0, 24),
        });
        this.sendJson(res, 200, {
          paired: true,
          nodeId: this.nodeId,
          hospitalName: onboarding.hospitalName,
          clusterKey: this.getClusterSecret(),
          syncEndpoint: 'https://opescdms.com',
        });
        return;
      }

      // 4. All PHI & Shared Folder LAN routes require valid HMAC-SHA256 signature + nonce
      const auth = this.verifySignedRequest(req, rawBody);
      if (!auth.ok) {
        this.sendJson(res, 401, {error: auth.reason});
        return;
      }

      const lanSecret = this.getClusterSecret();
      const wantsEncResp = String(req.headers['x-opes-lan-accept-enc'] || '').toLowerCase() === 'aes-256-gcm';
      const sendAuthJson = (status, obj) => {
        if (wantsEncResp && lanSecret) {
          const envelope = encryptLanPayload(lanSecret, obj);
          const payload = JSON.stringify(envelope);
          res.writeHead(status, {
            'Content-Type': 'application/json',
            'X-Content-Type-Options': 'nosniff',
            'X-OPES-LAN-Enc': 'aes-256-gcm',
          });
          res.end(payload);
          return;
        }
        this.sendJson(res, status, obj);
      };

      const parseAuthBody = () => {
        if (!rawBody) return {};
        const parsed = JSON.parse(rawBody);
        if (String(req.headers['x-opes-lan-enc'] || '').toLowerCase() === 'aes-256-gcm') {
          return decryptLanPayload(lanSecret, parsed);
        }
        return parsed;
      };

      if (req.method === 'POST' && urlPath === '/lan/sync/push') {
        const body = parseAuthBody();
        const docs = Array.isArray(body.documents) ? body.documents.slice(0, 50) : [];
        const result = this.localDb.applyRemotePeerDocuments(docs);
        this.localDb.appendAudit('LAN_PEER_SYNC_RECEIVED', 'lan-peer', {
          fromNode: String(body.nodeId || 'peer').slice(0, 64),
          accepted: result.accepted.length,
          conflicts: result.conflicts.length,
        });
        sendAuthJson(200, result);
        return;
      }

      if (req.method === 'GET' && urlPath === '/lan/sync/pull') {
        const q = new URL(req.url || '/', 'http://127.0.0.1');
        const since = q.searchParams.get('since') || '';
        const docs = this.localDb.listDocumentsUpdatedSince(since, 100);
        sendAuthJson(200, {
          serverTime: new Date().toISOString(),
          nodeId: this.nodeId,
          documents: docs,
        });
        return;
      }

      // Shared Folder SHA-256 manifest (lets peers skip re-uploading binaries already stored locally)
      if (req.method === 'GET' && urlPath === '/lan/shared/manifest') {
        const hashes = [];
        for (const row of this.localDb.listSharedFolderItems()) {
          if (row.sha256 && row.stored_name && this.sharedFolderDir) {
            try {
              const {resolved} = resolveConfinedPath(this.sharedFolderDir, row.stored_name);
              if (fs.existsSync(resolved)) hashes.push(row.sha256);
            } catch {
              // Ignore missing or invalid local file
            }
          }
        }
        sendAuthJson(200, {hashes});
        return;
      }

      // Shared Folder LAN Push (inter-department file transfer over local Wi-Fi)
      if (req.method === 'POST' && urlPath === '/lan/shared/push') {
        const body = parseAuthBody();
        const items = Array.isArray(body.items) ? body.items.slice(0, 25) : [];
        let accepted = 0;
        for (const it of items) {
          if (!it || !it.id || !it.filename) continue;
          let verifiedStoredName = '';
          if (it.fileBase64 && this.sharedFolderDir) {
            const buf = Buffer.from(String(it.fileBase64), 'base64');
            if (buf.length <= MAX_SHARED_SYNC_BYTES) {
              const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
              if (it.sha256 && actualSha === it.sha256) {
                fs.mkdirSync(this.sharedFolderDir, {recursive: true});
                const target = resolveConfinedPath(this.sharedFolderDir, `${it.id}-${it.filename}`);
                fs.writeFileSync(target.resolved, buf);
                verifiedStoredName = target.safeName;
              }
            }
          }
          const payload = {
            id: it.id,
            filename: it.filename,
            verifiedStoredName,
            mimeType: it.mimeType,
            sizeBytes: it.sizeBytes,
            sha256: verifiedStoredName ? it.sha256 : '',
            fromActor: it.fromActor,
            fromRole: it.fromRole,
            targetDesk: it.targetDesk,
            toUsername: it.toUsername,
            purpose: it.purpose,
            instructionType: it.instructionType,
            priority: it.priority,
            copies: it.copies,
            paperSize: it.paperSize,
            returnToActor: it.returnToActor,
            status: it.status,
            note: it.note,
            linkedDocUid: it.linkedDocUid,
            comments: it.comments,
            completedAt: it.completedAt,
            createdAt: it.createdAt,
          };
          const existingBefore = this.localDb.getSharedFolderItem(it.id);
          if (typeof this.localDb.mergeRemoteSharedFolderItem === 'function') {
            this.localDb.mergeRemoteSharedFolderItem(payload);
          } else {
            this.localDb.addSharedFolderItem({...payload, storedName: verifiedStoredName});
          }
          if (it.fromComputer && typeof this.localDb.setSharedOriginComputer === 'function') {
            this.localDb.setSharedOriginComputer(it.id, it.fromComputer);
          }
          if (!existingBefore) {
            this.emitPeerEvent({
              type: 'document_received',
              item: {
                id: it.id,
                filename: it.filename,
                fromActor: it.fromActor || 'Staff',
                fromRole: it.fromRole || 'STAFF',
                fromComputer: it.fromComputer || body.deviceName || remoteIp,
                toUsername: it.toUsername || '',
                targetDesk: it.targetDesk || '',
                priority: it.priority || 'NORMAL',
              },
            });
          } else if (existingBefore.status !== it.status) {
            this.emitPeerEvent({
              type: 'document_status_updated',
              item: {id: it.id, filename: it.filename, status: it.status, fromActor: it.fromActor || ''},
            });
          }
          accepted++;
        }
        sendAuthJson(200, {accepted});
        return;
      }

      if (req.method === 'GET' && urlPath === '/lan/shared/pull') {
        const q = new URL(req.url || '/', 'http://127.0.0.1');
        const skipRaw = q.searchParams.get('skipSha') || '';
        const skipShas = new Set(skipRaw.split(',').map((s) => s.trim()).filter(Boolean));
        const items = this.localDb.listSharedFolderItems().slice(0, 20).map((row) => {
          let fileBase64 = '';
          const alreadyHave = Boolean(row.sha256 && skipShas.has(row.sha256));
          if (!alreadyHave && row.stored_name && this.sharedFolderDir) {
            try {
              const {resolved} = resolveConfinedPath(this.sharedFolderDir, row.stored_name);
              if (fs.existsSync(resolved)) {
                const stat = fs.statSync(resolved);
                if (stat.size <= MAX_SHARED_SYNC_BYTES) {
                  fileBase64 = fs.readFileSync(resolved).toString('base64');
                }
              }
            } catch {
              fileBase64 = '';
            }
          }
          return {
            id: row.id,
            filename: row.filename,
            storedName: row.stored_name,
            mimeType: row.mime_type,
            sizeBytes: row.size_bytes,
            sha256: row.sha256,
            fromActor: row.from_actor,
            fromRole: row.from_role,
            fromComputer: (row.lifecycle && row.lifecycle.fromComputer) || os.hostname(),
            targetDesk: row.target_desk,
            toUsername: row.to_username || '',
            purpose: row.purpose,
            instructionType: row.instruction_type || row.purpose,
            priority: row.priority || 'NORMAL',
            copies: row.copies || 1,
            paperSize: row.paper_size || 'A4',
            returnToActor: row.return_to_actor || row.from_actor || '',
            status: row.status,
            note: row.note,
            linkedDocUid: row.linked_doc_uid,
            comments: row.comments || [],
            completedAt: row.completed_at || '',
            createdAt: row.created_at,
            fileBase64,
          };
        });
        sendAuthJson(200, {items});
        return;
      }

      // Custom Studio Templates LAN sync
      if (req.method === 'GET' && urlPath === '/lan/templates/custom') {
        const templates =
          typeof this.localDb.listCustomTemplates === 'function' ? this.localDb.listCustomTemplates() : [];
        sendAuthJson(200, {templates});
        return;
      }
      if (req.method === 'POST' && urlPath === '/lan/templates/custom') {
        const body = parseAuthBody();
        const list = Array.isArray(body.templates) ? body.templates.slice(0, 50) : [];
        const resMerge =
          typeof this.localDb.mergeRemoteCustomTemplates === 'function'
            ? this.localDb.mergeRemoteCustomTemplates(list)
            : {accepted: 0};
        sendAuthJson(200, resMerge);
        return;
      }

      // Safe Staff @username Directory LAN sync (metadata only — NEVER PIN hashes or salts)
      if (req.method === 'GET' && urlPath === '/lan/staff-directory') {
        const list =
          typeof this.localDb.listCombinedStaffDirectory === 'function'
            ? this.localDb.listCombinedStaffDirectory()
            : [];
        sendAuthJson(200, {
          staff: list.map((s) => ({username: s.username, full_name: s.full_name, role: s.role})),
        });
        return;
      }
      if (req.method === 'POST' && urlPath === '/lan/staff-directory') {
        const body = parseAuthBody();
        const list = Array.isArray(body.staff) ? body.staff.slice(0, 200) : [];
        const resDir =
          typeof this.localDb.mergeRemoteStaffDirectory === 'function'
            ? this.localDb.mergeRemoteStaffDirectory(list)
            : {added: 0};
        sendAuthJson(200, resDir);
        return;
      }

      // Real-Time LAN Ward Instant Messaging & Urgent Ward Alerts
      if (req.method === 'POST' && urlPath === '/lan/chat') {
        const body = parseAuthBody();
        const incoming = body && body.message ? body.message : body;
        if (!incoming || !incoming.text) {
          sendAuthJson(400, {error: 'Message text is required.'});
          return;
        }
        const saved =
          typeof this.localDb.saveLanMessage === 'function'
            ? this.localDb.saveLanMessage({
                ...incoming,
                senderComputer: incoming.senderComputer || body.deviceName || remoteIp,
              })
            : incoming;
        const isUrgent = saved.priority === 'URGENT' || saved.priority === 'STAT';
        this.emitPeerEvent({
          type: isUrgent ? 'urgent_ward_alert' : 'lan_message',
          message: saved,
        });
        sendAuthJson(200, {accepted: true, id: saved.id});
        return;
      }

      this.sendJson(res, 404, {error: 'Unknown LAN endpoint'});
    } catch {
      this.sendJson(res, 500, {error: 'LAN peer request failed.'});
    }
  }

  async syncWithPeer({address, syncPort, pairingCode, clusterKey}) {
    if (!isPrivateLanAddress(address)) {
      throw new Error('Peer address must be on the local private network (RFC-1918 or .local).');
    }
    const cleanPort = Number(syncPort) || SYNC_PORT;
    const base = `http://${address}:${cleanPort}`;
    const peerCacheId = `${address}:${cleanPort}`;
    const trustedPeers = typeof this.localDb.getTrustedPeerKeys === 'function' ? this.localDb.getTrustedPeerKeys() : {};
    let activeSecret = clusterKey || trustedPeers[peerCacheId] || '';

    if (pairingCode && String(pairingCode).trim()) {
      const pairRes = await fetch(`${base}/lan/pair`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          pairingCode: String(pairingCode).trim(),
          deviceName: os.hostname(),
          deviceType: 'desktop',
        }),
      });
      const pairData = await pairRes.json().catch(() => ({}));
      if (!pairRes.ok) throw new Error(pairData.error || 'LAN pairing failed.');
      activeSecret = pairData.clusterKey;
      if (activeSecret && typeof this.localDb.setTrustedPeerKey === 'function') {
        this.localDb.setTrustedPeerKey(peerCacheId, activeSecret);
      }
    } else if (!activeSecret) {
      activeSecret = this.getClusterSecret();
    }

    if (!activeSecret) {
      throw new Error('Enter the 6-digit hospital pairing code before collaborating.');
    }

    const signedFetch = async (method, urlPath, bodyObj) => {
      const rawBody = bodyObj ? JSON.stringify(encryptLanPayload(activeSecret, bodyObj)) : '';
      const ts = String(Date.now());
      const nonce = crypto.randomBytes(12).toString('hex');
      const sig = hmacSign(activeSecret, `${ts}.${nonce}.${method}.${urlPath}.${rawBody}`);
      const headers = {
        'Content-Type': 'application/json',
        'X-OPES-LAN-TS': ts,
        'X-OPES-LAN-NONCE': nonce,
        'X-OPES-LAN-SIG': sig,
        'X-OPES-LAN-Accept-Enc': 'aes-256-gcm',
      };
      if (method === 'POST') headers['X-OPES-LAN-Enc'] = 'aes-256-gcm';
      const res = await fetch(`${base}${urlPath}`, {
        method,
        headers,
        body: method === 'POST' ? rawBody : undefined,
      });
      const rawResp = await res.json().catch(() => ({}));
      const respEnc = String(res.headers.get('x-opes-lan-enc') || '').toLowerCase() === 'aes-256-gcm';
      const data = respEnc ? decryptLanPayload(activeSecret, rawResp) : rawResp;
      if (!res.ok) throw new Error(data.error || `LAN peer HTTP ${res.status}`);
      return data;
    };

    const outgoing = this.localDb.listDocumentsUpdatedSince('', 50);
    const pushRes = await signedFetch('POST', '/lan/sync/push', {
      nodeId: this.nodeId,
      documents: outgoing,
    });
    const pullRes = await signedFetch('GET', '/lan/sync/pull', null);
    const applied = this.localDb.applyRemotePeerDocuments(pullRes.documents || []);

    // Also exchange Shared Folder items using SHA-256 delta manifest (skip files peer already holds)
    let sharedPushed = 0;
    let sharedPulled = 0;
    let customTemplatesPulled = 0;
    const newSharedItems = [];
    try {
      let peerHaveShas = new Set();
      try {
        const mf = await signedFetch('GET', '/lan/shared/manifest', null);
        if (mf && Array.isArray(mf.hashes)) peerHaveShas = new Set(mf.hashes);
      } catch {
        // Older peer without manifest endpoint — fall back gracefully
      }
      const allLocalShared = this.localDb.listSharedFolderItems();
      const localHaveShas = [];
      for (const r of allLocalShared) {
        if (r.sha256 && r.stored_name && this.sharedFolderDir) {
          try {
            const {resolved} = resolveConfinedPath(this.sharedFolderDir, r.stored_name);
            if (fs.existsSync(resolved)) localHaveShas.push(r.sha256);
          } catch {
            // Skip invalid local path
          }
        }
      }
      const existingSharedIds = new Set(allLocalShared.map((r) => r.id));

      const localShared = allLocalShared.slice(0, 15).map((row) => {
        let fileBase64 = '';
        const peerAlreadyHas = Boolean(row.sha256 && peerHaveShas.has(row.sha256));
        if (!peerAlreadyHas && row.stored_name && this.sharedFolderDir) {
          try {
            const {resolved} = resolveConfinedPath(this.sharedFolderDir, row.stored_name);
            if (fs.existsSync(resolved) && fs.statSync(resolved).size <= MAX_SHARED_SYNC_BYTES) {
              fileBase64 = fs.readFileSync(resolved).toString('base64');
            }
          } catch {
            fileBase64 = '';
          }
        }
        return {
          id: row.id,
          filename: row.filename,
          storedName: row.stored_name,
          mimeType: row.mime_type,
          sizeBytes: row.size_bytes,
          sha256: row.sha256,
          fromActor: row.from_actor,
          fromRole: row.from_role,
          fromComputer: (row.lifecycle && row.lifecycle.fromComputer) || os.hostname(),
          targetDesk: row.target_desk,
          toUsername: row.to_username || '',
          purpose: row.purpose,
          instructionType: row.instruction_type || row.purpose,
          priority: row.priority || 'NORMAL',
          copies: row.copies || 1,
          paperSize: row.paper_size || 'A4',
          returnToActor: row.return_to_actor || row.from_actor || '',
          status: row.status,
          note: row.note,
          linkedDocUid: row.linked_doc_uid,
          comments: row.comments || [],
          completedAt: row.completed_at || '',
          createdAt: row.created_at,
          fileBase64,
        };
      });
      if (localShared.length) {
        const sp = await signedFetch('POST', '/lan/shared/push', {deviceName: os.hostname(), items: localShared});
        sharedPushed = Number(sp.accepted || 0);
      }
      const skipQuery = localHaveShas.length
        ? `?skipSha=${encodeURIComponent(localHaveShas.slice(0, 40).join(','))}`
        : '';
      const pullShared = await signedFetch('GET', `/lan/shared/pull${skipQuery}`, null);
      for (const it of pullShared.items || []) {
        let verifiedStoredName = '';
        if (it.fileBase64 && this.sharedFolderDir) {
          const buf = Buffer.from(String(it.fileBase64), 'base64');
          if (buf.length <= MAX_SHARED_SYNC_BYTES) {
            const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
            if (it.sha256 && actualSha === it.sha256) {
              fs.mkdirSync(this.sharedFolderDir, {recursive: true});
              const target = resolveConfinedPath(this.sharedFolderDir, `${it.id}-${it.filename}`);
              fs.writeFileSync(target.resolved, buf);
              verifiedStoredName = target.safeName;
            }
          }
        }
        const wasNew = !existingSharedIds.has(it.id);
        if (typeof this.localDb.mergeRemoteSharedFolderItem === 'function') {
          this.localDb.mergeRemoteSharedFolderItem({
            ...it,
            verifiedStoredName,
            sha256: verifiedStoredName ? it.sha256 : '',
          });
        } else {
          this.localDb.addSharedFolderItem({...it, storedName: verifiedStoredName});
        }
        if (it.fromComputer && typeof this.localDb.setSharedOriginComputer === 'function') {
          this.localDb.setSharedOriginComputer(it.id, it.fromComputer);
        }
        if (wasNew) {
          const receivedSummary = {
            id: it.id,
            filename: it.filename,
            toUsername: String(it.toUsername || '').toLowerCase(),
            returnToActor: String(it.returnToActor || '').toLowerCase(),
            fromActor: String(it.fromActor || ''),
            fromRole: String(it.fromRole || 'STAFF'),
            fromComputer: String(it.fromComputer || address),
            instructionType: it.instructionType || it.purpose || 'FOR_PRINTING',
            priority: it.priority || 'NORMAL',
            status: it.status || 'OPEN',
          };
          newSharedItems.push(receivedSummary);
          this.emitPeerEvent({type: 'document_received', item: receivedSummary});
        }
        sharedPulled += 1;
      }
    } catch {
      // Peer may be running an older version without Shared Folder endpoints
    }

    // Best-effort LAN sync of Custom Studio Templates & safe Staff @username directory
    try {
      if (typeof this.localDb.listCustomTemplates === 'function') {
        const localCustom = this.localDb.listCustomTemplates();
        if (localCustom.length) {
          await signedFetch('POST', '/lan/templates/custom', {templates: localCustom.slice(0, 50)});
        }
        const remoteCustom = await signedFetch('GET', '/lan/templates/custom', null);
        if (remoteCustom && Array.isArray(remoteCustom.templates) && typeof this.localDb.mergeRemoteCustomTemplates === 'function') {
          const mergedTpl = this.localDb.mergeRemoteCustomTemplates(remoteCustom.templates);
          customTemplatesPulled = Number(mergedTpl.accepted || 0);
        }
      }
      if (typeof this.localDb.listCombinedStaffDirectory === 'function') {
        const localDir = this.localDb.listCombinedStaffDirectory().map((s) => ({
          username: s.username,
          full_name: s.full_name,
          role: s.role,
        }));
        if (localDir.length) {
          await signedFetch('POST', '/lan/staff-directory', {staff: localDir});
        }
        const remoteDir = await signedFetch('GET', '/lan/staff-directory', null);
        if (remoteDir && Array.isArray(remoteDir.staff) && typeof this.localDb.mergeRemoteStaffDirectory === 'function') {
          this.localDb.mergeRemoteStaffDirectory(remoteDir.staff);
        }
      }
    } catch {
      // Older peers may not expose template/directory endpoints
    }

    return {
      peer: `${address}:${Number(syncPort) || SYNC_PORT}`,
      pushed: (pushRes.accepted || []).length,
      pulled: applied.accepted.length,
      sharedPushed,
      sharedPulled,
      sharedSynced: sharedPushed + sharedPulled,
      customTemplatesPulled,
      newSharedItems,
      conflicts: (pushRes.conflicts || []).length + applied.conflicts.length,
    };
  }

  async broadcastLanMessage(message) {
    this.prunePeers();
    const trustedPeers = typeof this.localDb.getTrustedPeerKeys === 'function' ? this.localDb.getTrustedPeerKeys() : {};
    const clusterSecret = this.getClusterSecret();
    let delivered = 0;
    const peers = Array.from(this.peers.values());
    for (const peer of peers) {
      if (!isPrivateLanAddress(peer.address)) continue;
      const port = Number(peer.syncPort) || SYNC_PORT;
      const peerCacheId = `${peer.address}:${port}`;
      const secret = trustedPeers[peerCacheId] || clusterSecret;
      if (!secret) continue;
      try {
        const rawBody = JSON.stringify(
          encryptLanPayload(secret, {deviceName: os.hostname(), message}),
        );
        const ts = String(Date.now());
        const nonce = crypto.randomBytes(12).toString('hex');
        const sig = hmacSign(secret, `${ts}.${nonce}.POST./lan/chat.${rawBody}`);
        const res = await fetch(`http://${peer.address}:${port}/lan/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-OPES-LAN-TS': ts,
            'X-OPES-LAN-NONCE': nonce,
            'X-OPES-LAN-SIG': sig,
            'X-OPES-LAN-Enc': 'aes-256-gcm',
            'X-OPES-LAN-Accept-Enc': 'aes-256-gcm',
          },
          body: rawBody,
        });
        if (res.ok) delivered += 1;
      } catch {
        // Best-effort LAN peer fan-out
      }
    }
    return {delivered, totalPeers: peers.length};
  }

  getStatus() {
    this.prunePeers();
    const onboarding = this.localDb.getOnboardingState();
    return {
      running: this.running,
      nodeId: this.nodeId,
      localIp: getLocalLanIp(),
      deviceName: os.hostname(),
      discoveryPort: DISCOVERY_PORT,
      syncPort: SYNC_PORT,
      pairingCode: onboarding.lanPairingCode || '',
      autoSyncEnabled: this.autoSyncEnabled,
      lastAutoSyncAt: this.lastAutoSyncAt,
      peers: Array.from(this.peers.values()),
      activeMobileHandoffs: this.mobileSessions.size,
      encryption: 'AES-256-GCM + HMAC-SHA256',
      lastError: this.lastError,
    };
  }
}

module.exports = {
  LanPeerService,
  DISCOVERY_PORT,
  SYNC_PORT,
  resolveConfinedPath,
  renderMobileHandoffPage,
  encryptLanPayload,
  decryptLanPayload,
};
