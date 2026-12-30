/**
 * Offline LAN Peer Discovery & Collaboration Server for OPES CDMS Desktop.
 *
 * Allows multiple OPES CDMS Desktop computers AND Expo mobile apps on the same
 * local hospital Wi-Fi / Ethernet network to discover each other and collaborate
 * on clinical forms with ZERO internet access:
 *
 * 1. Discovery: UDP broadcast beacon on port 41234 (metadata ONLY — never PHI).
 * 2. Authentication: Requires shared Hospital LAN Pairing Code / cluster key.
 *    Requests carry HMAC-SHA256 signature (`X-OPES-LAN-Sig`), timestamp, and nonce
 *    with a ±5-minute replay window.
 * 3. Transport: Local HTTP JSON sync server on port 47821 (`/lan/ping`, `/lan/pair`,
 *    `/lan/sync/push`, `/lan/sync/pull`) backed directly by local SQLite.
 */
const crypto = require('node:crypto');
const dgram = require('node:dgram');
const http = require('node:http');
const os = require('node:os');

const DISCOVERY_PORT = 41234;
const SYNC_PORT = 47821;
const PEER_TTL_MS = 20_000;
const REPLAY_WINDOW_MS = 5 * 60_000;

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

function isPrivateLanAddress(host) {
  const h = String(host || '').trim().toLowerCase();
  if (!h) return false;
  if (h === 'localhost' || h === '127.0.0.1' || h.endsWith('.local')) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const octets = m.slice(1).map(Number);
  if (octets.some((n) => n > 255)) return false;
  const [a, b] = octets;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

class LanPeerService {
  constructor({localDb, nodeId, getProfile}) {
    this.localDb = localDb;
    this.nodeId = nodeId || `NODE-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    this.getProfile = getProfile;
    this.peers = new Map();
    this.seenNonces = new Map();
    this.pairFailures = new Map();
    this.udpSocket = null;
    this.httpServer = null;
    this.beaconTimer = null;
    this.running = false;
    this.lastError = null;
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

  start() {
    if (this.running) return this.getStatus();
    this.running = true;
    this.lastError = null;

    // 1. Start local authenticated HTTP sync server for Desktop & Mobile peers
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

    // 2. Start UDP broadcast discovery socket (non-PHI beacons only)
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

    return this.getStatus();
  }

  stop() {
    this.running = false;
    if (this.beaconTimer) {
      clearInterval(this.beaconTimer);
      this.beaconTimer = null;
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
    const packet = JSON.stringify({
      t: 'OPES-LAN-BEACON-V1',
      nodeId: this.nodeId,
      deviceName: os.hostname(),
      hospitalName: profile.hospitalName || 'OPES Local Workstation',
      campusHash: this.getCampusHash(),
      role: 'desktop-hub',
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
      this.peers.set(data.nodeId, {
        nodeId: data.nodeId,
        deviceName: String(data.deviceName || 'Peer Computer').slice(0, 80),
        hospitalName: String(data.hospitalName || 'Hospital Workstation').slice(0, 120),
        campusHash: String(data.campusHash || ''),
        sameHospitalHint: data.campusHash === this.getCampusHash(),
        role: String(data.role || 'desktop-hub'),
        address: rinfo.address,
        syncPort: Number(data.syncPort) || SYNC_PORT,
        lastSeenAt: Date.now(),
      });
    } catch {
      // Ignore malformed UDP packets
    }
  }

  prunePeers() {
    const cutoff = Date.now() - PEER_TTL_MS;
    for (const [id, peer] of this.peers.entries()) {
      if (peer.lastSeenAt < cutoff) this.peers.delete(id);
    }
    const nonceCutoff = Date.now() - REPLAY_WINDOW_MS;
    for (const [nonce, ts] of this.seenNonces.entries()) {
      if (ts < nonceCutoff) this.seenNonces.delete(nonce);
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

  readBody(req) {
    return new Promise((resolve, reject) => {
      let total = 0;
      const chunks = [];
      req.on('data', (chunk) => {
        total += chunk.length;
        if (total > 2 * 1024 * 1024) {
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

  async handleHttpRequest(req, res) {
    try {
      const urlPath = String(req.url || '/').split('?')[0];
      const profile = this.getProfile();

      // Safe non-PHI discovery ping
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

      // Pairing handshake (validates 6-digit hospital pairing code -> returns cluster key hint)
      if (req.method === 'POST' && urlPath === '/lan/pair') {
        const remoteIp = String(req.socket.remoteAddress || 'unknown');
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

      // All PHI-bearing LAN routes require valid HMAC-SHA256 signature + nonce
      const auth = this.verifySignedRequest(req, rawBody);
      if (!auth.ok) {
        this.sendJson(res, 401, {error: auth.reason});
        return;
      }

      if (req.method === 'POST' && urlPath === '/lan/sync/push') {
        const body = JSON.parse(rawBody || '{}');
        const docs = Array.isArray(body.documents) ? body.documents.slice(0, 50) : [];
        const result = this.localDb.applyRemotePeerDocuments(docs);
        this.localDb.appendAudit('LAN_PEER_SYNC_RECEIVED', 'lan-peer', {
          fromNode: String(body.nodeId || 'peer').slice(0, 64),
          accepted: result.accepted.length,
          conflicts: result.conflicts.length,
        });
        this.sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && urlPath === '/lan/sync/pull') {
        const q = new URL(req.url || '/', 'http://127.0.0.1');
        const since = q.searchParams.get('since') || '';
        const docs = this.localDb.listDocumentsUpdatedSince(since, 100);
        this.sendJson(res, 200, {
          serverTime: new Date().toISOString(),
          nodeId: this.nodeId,
          documents: docs,
        });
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

    // Always pair when an explicit 6-digit pairing code is supplied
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
      const rawBody = bodyObj ? JSON.stringify(bodyObj) : '';
      const ts = String(Date.now());
      const nonce = crypto.randomBytes(12).toString('hex');
      const sig = hmacSign(activeSecret, `${ts}.${nonce}.${method}.${urlPath}.${rawBody}`);
      const res = await fetch(`${base}${urlPath}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-OPES-LAN-TS': ts,
          'X-OPES-LAN-NONCE': nonce,
          'X-OPES-LAN-SIG': sig,
        },
        body: method === 'POST' ? rawBody : undefined,
      });
      const data = await res.json().catch(() => ({}));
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

    return {
      peer: `${address}:${Number(syncPort) || SYNC_PORT}`,
      pushed: (pushRes.accepted || []).length,
      pulled: applied.accepted.length,
      conflicts: (pushRes.conflicts || []).length + applied.conflicts.length,
    };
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
      peers: Array.from(this.peers.values()),
      lastError: this.lastError,
    };
  }
}

module.exports = {LanPeerService, DISCOVERY_PORT, SYNC_PORT};
