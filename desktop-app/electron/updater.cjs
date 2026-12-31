/**
 * Signed Auto-Updater & Over-the-Air Form Catalog Updater for OPES CDMS Desktop.
 *
 * Security guarantees:
 * 1. Update endpoints must use HTTPS (or http://localhost / 127.0.0.1 for local testing).
 * 2. Release manifests from `/api/v1/desktop/updates/latest` MUST pass Ed25519 signature
 *    verification against the bundled `keys/license-public-key.pem` (fails closed).
 * 3. Clinical form catalog deltas from `/api/v1/desktop/updates/catalog` MUST match the
 *    server-reported SHA-256 `payloadSha256` digest before writing to SQLite.
 * 4. When running as a packaged installer (`app.isPackaged`), delegates binary updates to
 *    `electron-updater` using the generic feed configured in `package.json`.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function resolvePublicKeyPath(appRoot) {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'keys', 'license-public-key.pem') : '',
    appRoot ? path.join(appRoot, 'keys', 'license-public-key.pem') : '',
    path.join(__dirname, '..', 'keys', 'license-public-key.pem'),
    process.execPath ? path.join(path.dirname(process.execPath), 'resources', 'keys', 'license-public-key.pem') : '',
  ];
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

function isAllowedUpdateUrl(urlStr) {
  try {
    const parsed = new URL(String(urlStr || '').trim());
    if (parsed.protocol === 'https:') return true;
    if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

function verifyManifestSignature(signedEnvelope, appRoot) {
  if (!signedEnvelope || typeof signedEnvelope !== 'object') {
    return {ok: false, reason: 'Invalid update manifest response.'};
  }
  const {canonicalPayload, signatureB64} = signedEnvelope;
  if (typeof canonicalPayload !== 'string' || typeof signatureB64 !== 'string' || !signatureB64) {
    return {ok: false, reason: 'Update manifest is missing Ed25519 signature fields.'};
  }
  const keyPath = resolvePublicKeyPath(appRoot);
  if (!keyPath) {
    return {ok: false, reason: 'Bundled public key (keys/license-public-key.pem) not found.'};
  }
  try {
    const publicKey = crypto.createPublicKey(fs.readFileSync(keyPath, 'utf8'));
    const valid = crypto.verify(
      null,
      Buffer.from(canonicalPayload, 'utf8'),
      publicKey,
      Buffer.from(signatureB64, 'base64'),
    );
    if (!valid) {
      return {ok: false, reason: 'Update manifest Ed25519 signature failed verification.'};
    }
    const manifest = JSON.parse(canonicalPayload);
    if (manifest.standard !== 'OPES-DESKTOP-UPDATE-MANIFEST' || !manifest.version) {
      return {ok: false, reason: 'Update manifest schema is unrecognized.'};
    }
    return {ok: true, manifest};
  } catch {
    return {ok: false, reason: 'Unable to cryptographically verify update manifest.'};
  }
}

class DesktopUpdateService {
  constructor({app, appRoot, localDb, getConfig, onStatus}) {
    this.app = app;
    this.appRoot = appRoot;
    this.localDb = localDb;
    this.getConfig = getConfig;
    this.onStatus = typeof onStatus === 'function' ? onStatus : () => {};
    this.nativeUpdater = null;
    this.autoCheckStartupTimer = null;
    this.autoCheckInterval = null;
    this.nativeStatus = {
      state: 'idle',
      progressPercent: 0,
      message: '',
      availableVersion: null,
      downloaded: false,
    };
    this.initNativeUpdater();
  }

  getCurrentVersion() {
    const cfg = this.getConfig() || {};
    return String(cfg.version || this.app.getVersion() || '1.1.0');
  }

  isAutoCheckEnabled() {
    const saved = this.localDb.getMeta('auto_update_enabled');
    return saved === null ? true : saved === 'true';
  }

  setAutoCheckEnabled(enabled) {
    const next = Boolean(enabled);
    this.localDb.setMeta('auto_update_enabled', next ? 'true' : 'false');
    if (this.nativeUpdater) {
      this.nativeUpdater.autoDownload = next;
      this.nativeUpdater.autoInstallOnAppQuit = next;
    }
    return this.getState();
  }

  startAutoCheckLoop(getEndpoint, intervalMs = 4 * 60 * 60 * 1000) {
    this.stopAutoCheckLoop();
    const runCycle = async () => {
      if (!this.isAutoCheckEnabled()) return;
      try {
        const endpoint = typeof getEndpoint === 'function' ? getEndpoint() : '';
        const res = await this.checkForUpdates(endpoint);
        if (res && res.catalogUpdateRecommended) {
          await this.applyCatalogUpdate(endpoint).catch(() => {});
        }
      } catch {
        // Offline or unreachable — retry silently on next cycle
      }
    };
    this.autoCheckStartupTimer = setTimeout(runCycle, 15_000);
    if (typeof this.autoCheckStartupTimer.unref === 'function') this.autoCheckStartupTimer.unref();
    this.autoCheckInterval = setInterval(runCycle, intervalMs);
    if (typeof this.autoCheckInterval.unref === 'function') this.autoCheckInterval.unref();
  }

  stopAutoCheckLoop() {
    if (this.autoCheckStartupTimer) {
      clearTimeout(this.autoCheckStartupTimer);
      this.autoCheckStartupTimer = null;
    }
    if (this.autoCheckInterval) {
      clearInterval(this.autoCheckInterval);
      this.autoCheckInterval = null;
    }
  }

  initNativeUpdater() {
    if (!this.app.isPackaged) return;
    try {
      const {autoUpdater} = require('electron-updater');
      const autoEnabled = this.isAutoCheckEnabled();
      this.nativeUpdater = autoUpdater;
      this.nativeUpdater.autoDownload = autoEnabled;
      this.nativeUpdater.autoInstallOnAppQuit = autoEnabled;

      this.nativeUpdater.on('checking-for-update', () => {
        this.emitNative({state: 'checking', message: 'Checking for desktop binary updates…'});
      });
      this.nativeUpdater.on('update-available', (info) => {
        this.emitNative({
          state: 'available',
          availableVersion: info && info.version ? String(info.version) : null,
          message: autoEnabled
            ? `Desktop update v${info && info.version ? info.version : ''} found — downloading automatically…`
            : `Desktop update v${info && info.version ? info.version : ''} is available.`,
        });
      });
      this.nativeUpdater.on('update-not-available', () => {
        this.emitNative({state: 'up-to-date', message: 'Desktop binary is up to date.'});
      });
      this.nativeUpdater.on('download-progress', (p) => {
        const pct = Math.round((p && p.percent) || 0);
        this.emitNative({
          state: 'downloading',
          progressPercent: pct,
          message: `Downloading update… ${pct}%`,
        });
      });
      this.nativeUpdater.on('update-downloaded', (info) => {
        this.emitNative({
          state: 'downloaded',
          progressPercent: 100,
          downloaded: true,
          availableVersion: info && info.version ? String(info.version) : null,
          message: 'Update downloaded. Restart to install.',
        });
      });
      this.nativeUpdater.on('error', (err) => {
        this.emitNative({
          state: 'error',
          message: err && err.message ? err.message : 'Binary update check failed.',
        });
      });
    } catch {
      this.nativeUpdater = null;
    }
  }

  emitNative(patch) {
    this.nativeStatus = {...this.nativeStatus, ...patch};
    this.onStatus(this.getState());
  }

  getState() {
    return {
      currentVersion: this.getCurrentVersion(),
      autoCheckEnabled: this.isAutoCheckEnabled(),
      packagedBinaryUpdater: Boolean(this.nativeUpdater),
      lastCheckedAt: this.localDb.getMeta('last_update_check_at'),
      lastCatalogUpdateAt: this.localDb.getMeta('last_catalog_update_at'),
      latestKnownVersion: this.localDb.getMeta('latest_known_version') || this.getCurrentVersion(),
      native: this.nativeStatus,
    };
  }

  async checkForUpdates(overrideEndpoint) {
    const cfg = this.getConfig() || {};
    const baseUrl = String(overrideEndpoint || cfg.syncEndpoint || 'https://opescdms.com').replace(/\/+$/, '');
    if (!isAllowedUpdateUrl(baseUrl)) {
      throw new Error('Update server must use HTTPS (or http://localhost for local testing).');
    }

    const manifestUrl = `${baseUrl}/api/v1/desktop/updates/latest`;
    const res = await fetch(manifestUrl, {
      method: 'GET',
      headers: {Accept: 'application/json'},
    });
    const envelope = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error((envelope && envelope.error) || `Update server returned HTTP ${res.status}.`);
    }

    const verification = verifyManifestSignature(envelope, this.appRoot);
    if (!verification.ok) {
      throw new Error(verification.reason);
    }

    const manifest = verification.manifest;
    const currentVersion = this.getCurrentVersion();
    const cmp = compareSemver(manifest.version, currentVersion);
    const updateAvailable = cmp > 0;
    const localStats = this.localDb.getStats();
    const catalogAhead = (manifest.templateCount || 0) > localStats.templates;
    const nowIso = new Date().toISOString();

    this.localDb.setMeta('last_update_check_at', nowIso);
    this.localDb.setMeta('latest_known_version', manifest.version);
    this.localDb.appendAudit('DESKTOP_UPDATE_CHECKED', 'system@local', {
      currentVersion,
      latestVersion: manifest.version,
      updateAvailable,
      signatureVerified: true,
      serverTemplateCount: manifest.templateCount,
    });

    if (updateAvailable && (!this.nativeUpdater || this.nativeStatus.state === 'idle' || this.nativeStatus.state === 'up-to-date')) {
      this.emitNative({
        state: 'available',
        availableVersion: manifest.version,
        message: `Signed update v${manifest.version} is available (Ed25519 verified).`,
      });
    } else if (!updateAvailable && !this.nativeUpdater) {
      this.emitNative({
        state: 'up-to-date',
        availableVersion: manifest.version,
        message: `Up to date (v${currentVersion}) · Ed25519 verified.`,
      });
    }

    if (this.nativeUpdater && updateAvailable) {
      try {
        this.nativeUpdater.autoDownload = this.isAutoCheckEnabled();
        this.nativeUpdater.autoInstallOnAppQuit = this.isAutoCheckEnabled();
        if (isAllowedUpdateUrl(manifest.releasesFeedUrl)) {
          this.nativeUpdater.setFeedURL({provider: 'generic', url: manifest.releasesFeedUrl});
        }
        await this.nativeUpdater.checkForUpdates();
      } catch {
        // Keep manifest verification result even if feed host isn't live yet
      }
    }

    return {
      ok: true,
      verified: true,
      currentVersion,
      latestVersion: manifest.version,
      updateAvailable,
      catalogUpdateRecommended: catalogAhead,
      serverTemplateCount: manifest.templateCount,
      localTemplateCount: localStats.templates,
      releaseNotes: Array.isArray(manifest.releaseNotes) ? manifest.releaseNotes : [],
      downloadUrl: isAllowedUpdateUrl(manifest.downloadUrl) ? manifest.downloadUrl : `${baseUrl}/api/v1/desktop/download`,
      catalogUpdateUrl: isAllowedUpdateUrl(manifest.catalogUpdateUrl)
        ? manifest.catalogUpdateUrl
        : `${baseUrl}/api/v1/desktop/updates/catalog`,
      checkedAt: nowIso,
      state: this.getState(),
    };
  }

  async downloadAndInstallNativeUpdate() {
    if (!this.nativeUpdater) {
      throw new Error('Binary auto-install runs on installed .exe/.dmg/.AppImage builds. Use the catalog updater or download the latest release bundle.');
    }
    if (this.nativeStatus.downloaded) {
      this.nativeUpdater.quitAndInstall();
      return {installing: true};
    }
    await this.nativeUpdater.downloadUpdate();
    return {downloading: true, state: this.getState()};
  }

  async applyCatalogUpdate(overrideEndpoint) {
    const cfg = this.getConfig() || {};
    const baseUrl = String(overrideEndpoint || cfg.syncEndpoint || 'https://opescdms.com').replace(/\/+$/, '');
    if (!isAllowedUpdateUrl(baseUrl)) {
      throw new Error('Catalog update server must use HTTPS (or http://localhost for local testing).');
    }

    const since = this.localDb.getMeta('last_catalog_update_at') || '';
    const qs = since ? `?since=${encodeURIComponent(since)}` : '';
    const res = await fetch(`${baseUrl}/api/v1/desktop/updates/catalog${qs}`, {
      method: 'GET',
      headers: {Accept: 'application/json'},
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      throw new Error((data && data.error) || `Catalog update failed (HTTP ${res.status}).`);
    }

    const expectedSha = String(data.payloadSha256 || '').toLowerCase();
    const rawPayload = JSON.stringify({
      departments: Array.isArray(data.departments) ? data.departments : [],
      templates: Array.isArray(data.templates) ? data.templates : [],
    });
    const actualSha = crypto.createHash('sha256').update(rawPayload, 'utf8').digest('hex').toLowerCase();
    if (!expectedSha || expectedSha !== actualSha) {
      throw new Error('Catalog update integrity check (SHA-256) failed. No local forms were modified.');
    }

    const result = this.localDb.upsertCatalogDelta(data.departments || [], data.templates || []);
    const nowIso = data.exportedAt || new Date().toISOString();
    this.localDb.setMeta('last_catalog_update_at', nowIso);
    this.localDb.appendAudit('DESKTOP_CATALOG_UPDATED', 'system@local', {
      departmentsUpdated: result.departments,
      templatesUpdated: result.templates,
      payloadSha256: actualSha,
    });

    return {
      ok: true,
      sha256Verified: true,
      departmentsUpdated: result.departments,
      templatesUpdated: result.templates,
      updatedAt: nowIso,
      stats: this.localDb.getStats(),
      state: this.getState(),
    };
  }
}

module.exports = {DesktopUpdateService, compareSemver, isAllowedUpdateUrl};
