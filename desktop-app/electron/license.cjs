/**
 * Offline Ed25519 1-year license verifier for OPES CDMS Desktop.
 * Uses only the embedded public key — zero network call required.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function getDeviceFingerprint() {
  const raw = [os.hostname(), os.platform(), os.arch(), os.cpus()?.[0]?.model || 'cpu'].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24).toUpperCase();
}

function loadPublicKeyPem(appRoot) {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'keys', 'license-public-key.pem') : '',
    appRoot ? path.join(appRoot, 'keys', 'license-public-key.pem') : '',
    path.join(__dirname, '..', 'keys', 'license-public-key.pem'),
    process.execPath ? path.join(path.dirname(process.execPath), 'resources', 'keys', 'license-public-key.pem') : '',
  ];
  const found = candidates.find((p) => p && fs.existsSync(p));
  return found ? fs.readFileSync(found, 'utf8') : null;
}

function verifyOfflineLicense(certificate, appRoot, lastSeenUtc) {
  const pubPem = loadPublicKeyPem(appRoot);
  if (!pubPem) {
    return {
      valid: false,
      readOnlyAllowed: true,
      status: 'NO_PUBLIC_KEY',
      daysRemaining: null,
      message: 'Public verification key missing from desktop bundle.',
      deviceFingerprint: getDeviceFingerprint(),
    };
  }
  if (!certificate || !certificate.signatureB64 || !certificate.canonicalPayload) {
    return {
      valid: false,
      readOnlyAllowed: true,
      status: 'UNLICENSED',
      daysRemaining: null,
      message: 'No 1-year license certificate installed yet. Import your .opeslic file or sign in online.',
      deviceFingerprint: getDeviceFingerprint(),
    };
  }

  let parsed = null;
  try {
    parsed = JSON.parse(certificate.canonicalPayload);
  } catch {
    return {
      valid: false,
      readOnlyAllowed: true,
      status: 'INVALID_FORMAT',
      daysRemaining: null,
      message: 'Stored license file could not be parsed.',
      deviceFingerprint: getDeviceFingerprint(),
    };
  }

  let signatureValid = false;
  try {
    const publicKey = crypto.createPublicKey(pubPem);
    signatureValid = crypto.verify(
      null,
      Buffer.from(certificate.canonicalPayload, 'utf8'),
      publicKey,
      Buffer.from(certificate.signatureB64, 'base64'),
    );
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    return {
      valid: false,
      readOnlyAllowed: true,
      status: 'INVALID_SIGNATURE',
      daysRemaining: null,
      message: 'License signature verification failed.',
      deviceFingerprint: getDeviceFingerprint(),
      license: parsed,
    };
  }

  const fp = getDeviceFingerprint();
  if (parsed.deviceFingerprint && parsed.deviceFingerprint !== fp) {
    return {
      valid: false,
      readOnlyAllowed: true,
      status: 'DEVICE_MISMATCH',
      daysRemaining: null,
      message: 'License is bound to a different workstation.',
      deviceFingerprint: fp,
      license: parsed,
    };
  }

  const nowMs = Date.now();
  if (lastSeenUtc) {
    const lastMs = Date.parse(lastSeenUtc);
    if (Number.isFinite(lastMs) && nowMs + 15 * 60_000 < lastMs) {
      return {
        valid: false,
        readOnlyAllowed: true,
        status: 'CLOCK_ROLLBACK',
        daysRemaining: 0,
        message: 'System clock moved backward. Connect to opescdms.com to re-verify.',
        deviceFingerprint: fp,
        license: parsed,
      };
    }
  }

  const expiresMs = Date.parse(parsed.expiresAt);
  const daysRemaining = Math.ceil((expiresMs - nowMs) / 86_400_000);
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
    return {
      valid: false,
      readOnlyAllowed: true,
      status: 'EXPIRED',
      daysRemaining: 0,
      message: '1-year license expired. Existing records remain available in read-only export mode.',
      deviceFingerprint: fp,
      license: parsed,
    };
  }

  return {
    valid: true,
    readOnlyAllowed: true,
    status: daysRemaining <= 30 ? 'EXPIRING_SOON' : 'VALID',
    daysRemaining,
    message:
      daysRemaining <= 30
        ? `Valid — renews in ${daysRemaining} days.`
        : `Active 1-year license (${daysRemaining} days remaining).`,
    deviceFingerprint: fp,
    license: parsed,
  };
}

module.exports = {getDeviceFingerprint, verifyOfflineLicense};
