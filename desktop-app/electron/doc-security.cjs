/**
 * Pure-JS Offline QR Code Generator + Cryptographic Document Trust Engine
 * for OPES CDMS Desktop (v1.0.4).
 *
 * - Uses `qrcode` package when installed in Electron builds, with a built-in
 *   zero-dependency QR SVG encoder fallback so offline previews, A4 printouts,
 *   and mobile LAN handoffs ALWAYS render a real scannable QR code.
 * - Generates a per-workstation Ed25519 signing keypair (encrypted via OS
 *   safeStorage DPAPI/Keychain when available) to cryptographically sign and
 *   verify every clinical document, Shared Folder file, and A4 QR stamp.
 */
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

let QrCodePkg = null;
try {
  QrCodePkg = require('qrcode');
} catch {
  QrCodePkg = null;
}

// ============================================================================
// 1. PURE-JS FALLBACK QR ENCODER (ISO/IEC 18004 Byte Mode, Version 1-10, ECC-L)
//    Used only when `qrcode` npm package is absent (e.g., light CI verification).
// ============================================================================
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(function initGalois() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (const b of data) {
    const factor = b ^ res[0];
    res.copyWithin(0, 1);
    res[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let i = 0; i < ecCount; i++) {
        res[i] ^= gfMul(gen[i + 1], factor);
      }
    }
  }
  return res;
}

// [version]: [size, totalDataCodewords, ecPerBlock, numBlocks, alignmentCoords]
const QR_VERSIONS_L = {
  2: [25, 34, 10, 1, [6, 18]],
  4: [33, 80, 20, 1, [6, 26]],
  6: [41, 136, 18, 2, [6, 34]],
  8: [49, 194, 24, 2, [6, 24, 42]],
  10: [57, 274, 18, 4, [6, 28, 50]],
};

function encodeQrMatrixFallback(text) {
  const bytes = Buffer.from(String(text || 'OPES-CDMS').slice(0, 260), 'utf8');
  let ver = 10;
  for (const v of [2, 4, 6, 8, 10]) {
    const cap = QR_VERSIONS_L[v][1] - (v >= 10 ? 3 : 2);
    if (bytes.length <= cap) {
      ver = v;
      break;
    }
  }
  const [size, totalData, ecPerBlock, numBlocks, align] = QR_VERSIONS_L[ver];

  // Build bit buffer (Mode 0100 byte + char count + payload + terminator + pad)
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, ver >= 10 ? 16 : 8);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = totalData * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const pads = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxBits) {
    pushBits(pads[padIdx % 2], 8);
    padIdx++;
  }

  const dataBytes = new Uint8Array(totalData);
  for (let i = 0; i < totalData; i++) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i * 8 + j];
    dataBytes[i] = val;
  }

  // Split into blocks & interleave
  const shortBlockLen = Math.floor(totalData / numBlocks);
  const numLongBlocks = totalData % numBlocks;
  const blocks = [];
  const eccBlocks = [];
  let offset = 0;
  for (let b = 0; b < numBlocks; b++) {
    const len = shortBlockLen + (b >= numBlocks - numLongBlocks ? 1 : 0);
    const slice = dataBytes.slice(offset, offset + len);
    offset += len;
    blocks.push(slice);
    eccBlocks.push(rsComputeEcc(slice, ecPerBlock));
  }

  const finalBytes = [];
  for (let i = 0; i < shortBlockLen + 1; i++) {
    for (const blk of blocks) if (i < blk.length) finalBytes.push(blk[i]);
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const eb of eccBlocks) finalBytes.push(eb[i]);
  }

  const mod = Array.from({length: size}, () => new Int8Array(size)); // 0 empty, 1 dark, -1 light
  const isFunc = Array.from({length: size}, () => new Uint8Array(size));

  const setFunc = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    mod[r][c] = dark ? 1 : -1;
    isFunc[r][c] = 1;
  };

  // Finder patterns + separators
  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const dark =
          (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) ||
          (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6)) ||
          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  for (const ar of align) {
    for (const ac of align) {
      if (isFunc[ar][ac]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFunc(ar + dr, ac + dc, dark);
        }
      }
    }
  }

  // Reserve format info & dark module
  for (let i = 0; i < 9; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    setFunc(size - 1 - i, 8, false);
  }
  setFunc(size - 8, 8, true);

  // Version info for v >= 7
  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    const vBits = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // Place data bits (mask 0: (r + c) % 2 === 0)
  let bitIdx = 0;
  let up = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const r = up ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunc[r][c]) continue;
        const byteIdx = bitIdx >> 3;
        const bit = byteIdx < finalBytes.length ? (finalBytes[byteIdx] >> (7 - (bitIdx & 7))) & 1 : 0;
        bitIdx++;
        const masked = (r + c) % 2 === 0 ? bit ^ 1 : bit;
        mod[r][c] = masked ? 1 : -1;
      }
    }
    up = !up;
  }

  // Format bits for ECC-L (01) + Mask 0 (000) -> 01000 -> BCH -> XOR 101010000010010 = 0x77c4
  const fmt = 0x77c4;
  const fCoords1 = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const fCoords2 = [
    [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
    [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
  ];
  for (let i = 0; i < 15; i++) {
    const dark = ((fmt >> (14 - i)) & 1) === 1;
    setFunc(fCoords1[i][0], fCoords1[i][1], dark);
    setFunc(fCoords2[i][0], fCoords2[i][1], dark);
  }

  return mod;
}

function matrixToSvg(matrix, darkColor = '#073656') {
  const n = matrix.length;
  const quiet = 2;
  const total = n + quiet * 2;
  const rects = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c] === 1) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`);
      }
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="#ffffff"/>` +
    `<g fill="${darkColor}">${rects.join('')}</g></svg>`
  );
}

async function generateQrDataUrl(text, size = 240) {
  const payload = String(text || 'OPES-CDMS');
  if (QrCodePkg && typeof QrCodePkg.toDataURL === 'function') {
    try {
      return await QrCodePkg.toDataURL(payload, {
        margin: 2,
        width: Math.max(Number(size) || 240, 160),
        errorCorrectionLevel: 'M',
        color: {dark: '#073656', light: '#ffffff'},
      });
    } catch {
      // Fall through to pure-JS SVG data URL
    }
  }
  const svg = matrixToSvg(encodeQrMatrixFallback(payload), '#073656');
  return 'data:image/svg+xml;base64,' + Buffer.from(svg, 'utf8').toString('base64');
}

// ============================================================================
// 2. WORKSTATION ED25519 CRYPTOGRAPHIC DOCUMENT TRUST AUTHORITY
// ============================================================================
function canonicalizeDocument(doc) {
  const stable = {
    uid: String(doc.uid || ''),
    templateCode: String(doc.templateCode || doc.template_code || ''),
    title: String(doc.title || ''),
    departmentCode: String(doc.departmentCode || doc.department_code || ''),
    patientName: String(doc.patientName || doc.patient_name || ''),
    patientMrn: String(doc.patientMrn || doc.patient_mrn || ''),
    patientDob: String(doc.patientDob || doc.patient_dob || ''),
    encounterNumber: String(doc.encounterNumber || doc.encounter_number || ''),
    status: String(doc.status || 'DRAFT'),
    versionNumber: Number(doc.versionNumber || doc.version_number || 1),
    formData: doc.formData || (typeof doc.form_data_json === 'string' ? JSON.parse(doc.form_data_json || '{}') : {}),
  };
  return JSON.stringify(stable);
}

class WorkstationTrustAuthority {
  constructor(userDataDir, safeStorage = null) {
    this.userDataDir = userDataDir;
    this.safeStorage = safeStorage;
    this.keyDir = path.join(userDataDir, 'trust-keys');
    fs.mkdirSync(this.keyDir, {recursive: true});
    this.keyId = '';
    this.privateKey = null;
    this.publicKey = null;
    this.publicKeyPem = '';
    this.protectionMode = 'FILE_0600';
    this.loadOrCreateKeypair();
  }

  loadOrCreateKeypair() {
    const pubPath = path.join(this.keyDir, 'workstation-ed25519.pub.pem');
    const encPath = path.join(this.keyDir, 'workstation-ed25519.key.enc');
    const pemPath = path.join(this.keyDir, 'workstation-ed25519.key.pem');
    const canEncrypt = Boolean(
      this.safeStorage &&
        typeof this.safeStorage.isEncryptionAvailable === 'function' &&
        this.safeStorage.isEncryptionAvailable(),
    );

    let privPem = null;
    let pubPem = null;

    if (fs.existsSync(pubPath)) {
      try {
        pubPem = fs.readFileSync(pubPath, 'utf8');
        if (canEncrypt && fs.existsSync(encPath)) {
          privPem = this.safeStorage.decryptString(fs.readFileSync(encPath));
          this.protectionMode = 'OS_SAFE_STORAGE';
        } else if (fs.existsSync(pemPath)) {
          privPem = fs.readFileSync(pemPath, 'utf8');
          this.protectionMode = 'FILE_0600';
        }
      } catch {
        privPem = null;
      }
    }

    if (!privPem || !pubPem) {
      const pair = crypto.generateKeyPairSync('ed25519');
      privPem = pair.privateKey.export({type: 'pkcs8', format: 'pem'}).toString();
      pubPem = pair.publicKey.export({type: 'spki', format: 'pem'}).toString();
      fs.writeFileSync(pubPath, pubPem, {encoding: 'utf8', mode: 0o644});
      if (canEncrypt) {
        fs.writeFileSync(encPath, this.safeStorage.encryptString(privPem), {mode: 0o600});
        this.protectionMode = 'OS_SAFE_STORAGE';
      } else {
        fs.writeFileSync(pemPath, privPem, {encoding: 'utf8', mode: 0o600});
        this.protectionMode = 'FILE_0600';
      }
    }

    this.privateKey = crypto.createPrivateKey(privPem);
    this.publicKey = crypto.createPublicKey(pubPem);
    this.publicKeyPem = pubPem;
    this.keyId =
      'OPES-WS-' +
      crypto.createHash('sha256').update(pubPem, 'utf8').digest('hex').slice(0, 12).toUpperCase();
  }

  signDocument(doc) {
    const canonical = canonicalizeDocument(doc);
    const sha256 = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
    const signatureB64 = crypto.sign(null, Buffer.from(sha256, 'utf8'), this.privateKey).toString('base64');
    return {
      algorithm: 'Ed25519-SHA256',
      keyId: this.keyId,
      sha256,
      signatureB64,
      signedAt: new Date().toISOString(),
      protectionMode: this.protectionMode,
      publicKeyPem: this.publicKeyPem,
    };
  }

  verifyDocument(doc, signatureB64, expectedSha256, customPublicKeyPem = null) {
    try {
      const canonical = canonicalizeDocument(doc);
      const actualSha256 = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
      if (expectedSha256 && actualSha256 !== expectedSha256) {
        return {valid: false, reason: 'Document content hash mismatch (record modified).', actualSha256};
      }
      if (!signatureB64) {
        return {valid: false, reason: 'Document has not been cryptographically signed yet.', actualSha256};
      }
      const keyObj = customPublicKeyPem ? crypto.createPublicKey(customPublicKeyPem) : this.publicKey;
      const ok = crypto.verify(
        null,
        Buffer.from(actualSha256, 'utf8'),
        keyObj,
        Buffer.from(String(signatureB64), 'base64'),
      );
      return {
        valid: ok,
        reason: ok ? 'Verified Ed25519 cryptographic document seal.' : 'Invalid Ed25519 document signature.',
        actualSha256,
        keyId: this.keyId,
      };
    } catch (err) {
      return {valid: false, reason: err && err.message ? err.message : 'Verification error.'};
    }
  }

  verifyExternalSignedRecord(envelope) {
    try {
      if (!envelope || typeof envelope !== 'object') {
        return {valid: false, reason: 'File is not a valid OPES CDMS signed record JSON.'};
      }
      const doc = envelope.record || envelope.document;
      const trust = envelope.trustSeal || envelope.trust || {};
      if (!doc || typeof doc !== 'object') {
        return {valid: false, reason: 'Missing document payload in signed record.'};
      }
      const pubPem = trust.publicKeyPem || null;
      const sigB64 = trust.signatureB64 || doc.doc_signature_b64 || '';
      const expectedSha = trust.sha256 || doc.doc_sha256 || '';
      if (!sigB64) {
        return {valid: false, reason: 'Exported record does not contain an Ed25519 signature.'};
      }
      const verdict = this.verifyDocument(doc, sigB64, expectedSha, pubPem);
      const sameWorkstation = Boolean(pubPem && pubPem.trim() === this.publicKeyPem.trim());
      return {
        ...verdict,
        uid: doc.uid || '',
        title: doc.title || doc.template_code || 'Clinical Document',
        keyId: trust.keyId || doc.signer_key_id || verdict.keyId || 'Unknown',
        signerKeyId: trust.keyId || doc.signer_key_id || 'Unknown',
        signedAt: trust.signedAt || doc.signed_at || '',
        sameWorkstation,
        reason: verdict.valid
          ? sameWorkstation
            ? 'Authentic Ed25519 seal verified (signed by THIS workstation).'
            : 'Authentic Ed25519 seal verified (signed by external workstation ' + (trust.keyId || 'OPES') + ').'
          : verdict.reason,
      };
    } catch (err) {
      return {valid: false, reason: err && err.message ? err.message : 'Unable to parse signed record.'};
    }
  }

  getInfo() {
    return {
      keyId: this.keyId,
      algorithm: 'Ed25519-SHA256',
      protectionMode: this.protectionMode,
      keyProtection:
        this.protectionMode === 'OS_SAFE_STORAGE' ? 'OS Keychain / Windows DPAPI' : 'Local File Mode 0600',
      publicKeyPem: this.publicKeyPem,
    };
  }
}

module.exports = {
  generateQrDataUrl,
  WorkstationTrustAuthority,
  canonicalizeDocument,
};
