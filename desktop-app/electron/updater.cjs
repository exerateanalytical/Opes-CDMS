/**
 * GitHub Releases Auto-Updater & Signed Over-the-Air Form Catalog Updater
 * for OPES CDMS Desktop.
 *
 * Architecture & security guarantees:
 * 1. Binary desktop updates are checked and downloaded automatically from GitHub Releases
 *    (`exerateanalytical/Opes-CDMS`, tag prefix `desktop-v*`) via `electron-updater`
 *    when running as a packaged installer (`app.isPackaged`), with GitHub Releases API
 *    metadata fallback for dev/portable visibility.
 * 2. Update endpoints must use HTTPS (or http://localhost / 127.0.0.1 for local testing).
 * 3. Optional OPES Cloud release manifests from `/api/v1/desktop/updates/latest` MUST pass
 *    Ed25519 signature verification against `keys/license-public-key.pem` (fails closed).
 * 4. Clinical form catalog deltas from `/api/v1/desktop/updates/catalog` MUST match the
 *    server-reported SHA-256 `payloadSha256` digest before writing to SQLite.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_GITHUB_UPDATES = Object.freeze({
  provider: 'github',
  owner: 'exerateanalytical',
  repo: 'Opes-CDMS',
  releaseType: 'release',
  tagPrefix: 'desktop-v',
});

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

function parseReleaseVersion(rawTagOrVersion) {
  const text = String(rawTagOrVersion || '').trim();
  const match = text.match(/(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/);
  return match ? match[1] : '0.0.0';
}

function compareSemver(a, b) {
  const pa = parseReleaseVersion(a)
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = parseReleaseVersion(b)
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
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
      source: 'github-releases',
    };
    this.initNativeUpdater();
  }

  getGitHubFeedConfig() {
    const cfg = (typeof this.getConfig === 'function' ? this.getConfig() : {}) || {};
    const gh = cfg.githubUpdates && typeof cfg.githubUpdates === 'object' ? cfg.githubUpdates : {};
    const owner = String(gh.owner || DEFAULT_GITHUB_UPDATES.owner).trim();
    const repo = String(gh.repo || DEFAULT_GITHUB_UPDATES.repo).trim();
    const releaseType = String(gh.releaseType || DEFAULT_GITHUB_UPDATES.releaseType).trim() || 'release';
    const tagPrefix = String(gh.tagPrefix || DEFAULT_GITHUB_UPDATES.tagPrefix).trim();
    return {
      provider: 'github',
      owner,
      repo,
      releaseType,
      tagPrefix,
      repoSlug: `${owner}/${repo}`,
      releasesUrl: `https://github.com/${owner}/${repo}/releases`,
    };
  }

  getCurrentVersion() {
    const cfg = (typeof this.getConfig === 'function' ? this.getConfig() : {}) || {};
    return String(cfg.version || this.app.getVersion() || '1.3.0');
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

  startAutoCheckLoop(getEndpoint, intervalMs) {
    this.stopAutoCheckLoop();
    const cfg = (typeof this.getConfig === 'function' ? this.getConfig() : {}) || {};
    if (cfg.updatesEnabled === false) return;
    const configuredMs =
      Number(cfg.updateCheckIntervalMinutes) > 0
        ? Number(cfg.updateCheckIntervalMinutes) * 60 * 1000
        : 4 * 60 * 60 * 1000;
    const cycleMs = Number(intervalMs) > 0 ? Number(intervalMs) : configuredMs;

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
    this.autoCheckInterval = setInterval(runCycle, cycleMs);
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
      const gh = this.getGitHubFeedConfig();
      const autoEnabled = this.isAutoCheckEnabled();
      this.nativeUpdater = autoUpdater;
      this.nativeUpdater.autoDownload = autoEnabled;
      this.nativeUpdater.autoInstallOnAppQuit = autoEnabled;
      this.nativeUpdater.allowPrerelease = false;
      this.nativeUpdater.allowDowngrade = false;
      this.nativeUpdater.fullChangelog = false;
      this.nativeUpdater.setFeedURL({
        provider: 'github',
        owner: gh.owner,
        repo: gh.repo,
        releaseType: gh.releaseType,
      });

      this.nativeUpdater.on('checking-for-update', () => {
        this.emitNative({
          state: 'checking',
          source: 'github-releases',
          message: `Checking GitHub Releases (${gh.repoSlug}) for updates…`,
        });
      });
      this.nativeUpdater.on('update-available', (info) => {
        const ver = info && info.version ? parseReleaseVersion(info.version) : null;
        const nowIso = new Date().toISOString();
        this.localDb.setMeta('last_update_check_at', nowIso);
        if (ver) this.localDb.setMeta('latest_known_version', ver);
        this.emitNative({
          state: 'available',
          source: 'github-releases',
          availableVersion: ver,
          message: this.isAutoCheckEnabled()
            ? `GitHub Release v${ver || ''} found — downloading automatically…`
            : `GitHub Release v${ver || ''} is available.`,
        });
      });
      this.nativeUpdater.on('update-not-available', (info) => {
        const ver = info && info.version ? parseReleaseVersion(info.version) : this.getCurrentVersion();
        this.localDb.setMeta('last_update_check_at', new Date().toISOString());
        this.localDb.setMeta('latest_known_version', ver);
        this.emitNative({
          state: 'up-to-date',
          source: 'github-releases',
          availableVersion: ver,
          message: `Up to date (v${this.getCurrentVersion()}) via GitHub Releases.`,
        });
      });
      this.nativeUpdater.on('download-progress', (p) => {
        const pct = Math.round((p && p.percent) || 0);
        this.emitNative({
          state: 'downloading',
          source: 'github-releases',
          progressPercent: pct,
          message: `Downloading release from GitHub… ${pct}%`,
        });
      });
      this.nativeUpdater.on('update-downloaded', (info) => {
        const ver = info && info.version ? parseReleaseVersion(info.version) : null;
        this.emitNative({
          state: 'downloaded',
          source: 'github-releases',
          progressPercent: 100,
          downloaded: true,
          availableVersion: ver,
          message: `Update v${ver || ''} downloaded from GitHub Releases. Restart to install.`,
        });
      });
      this.nativeUpdater.on('error', (err) => {
        this.emitNative({
          state: 'error',
          source: 'github-releases',
          message: err && err.message ? err.message : 'GitHub Releases update check failed.',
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
    const gh = this.getGitHubFeedConfig();
    return {
      currentVersion: this.getCurrentVersion(),
      provider: 'github',
      githubRepo: gh.repoSlug,
      releasesUrl: gh.releasesUrl,
      autoCheckEnabled: this.isAutoCheckEnabled(),
      packagedBinaryUpdater: Boolean(this.nativeUpdater),
      lastCheckedAt: this.localDb.getMeta('last_update_check_at'),
      lastCatalogUpdateAt: this.localDb.getMeta('last_catalog_update_at'),
      latestKnownVersion: this.localDb.getMeta('latest_known_version') || this.getCurrentVersion(),
      native: this.nativeStatus,
    };
  }

  async checkGitHubReleaseMetadata() {
    const gh = this.getGitHubFeedConfig();
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/releases?per_page=10`;
    const res = await fetch(apiUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `OPES-CDMS-Desktop/${this.getCurrentVersion()}`,
      },
    });
    if (!res.ok) {
      throw new Error(`GitHub Releases returned HTTP ${res.status}.`);
    }
    const releases = await res.json().catch(() => []);
    if (!Array.isArray(releases) || !releases.length) {
      return null;
    }
    const published = releases.filter((r) => r && !r.draft && !r.prerelease);
    const desktopRelease =
      published.find((r) => gh.tagPrefix && String(r.tag_name || '').startsWith(gh.tagPrefix)) ||
      published.find(
        (r) =>
          Array.isArray(r.assets) &&
          r.assets.some((a) => /\.(exe|dmg|AppImage|deb)$/i.test(String((a && a.name) || '')) || String((a && a.name) || '') === 'latest.yml'),
      ) ||
      published[0];
    if (!desktopRelease) return null;
    const version = parseReleaseVersion(desktopRelease.tag_name || desktopRelease.name);
    const notesLines = String(desktopRelease.body || '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    return {
      version,
      tagName: String(desktopRelease.tag_name || ''),
      releaseUrl: isAllowedUpdateUrl(desktopRelease.html_url) ? desktopRelease.html_url : gh.releasesUrl,
      releaseNotes: notesLines,
      publishedAt: desktopRelease.published_at || null,
    };
  }

  async checkSignedCloudManifest(baseUrl) {
    if (!isAllowedUpdateUrl(baseUrl)) return null;
    const manifestUrl = `${baseUrl}/api/v1/desktop/updates/latest`;
    const res = await fetch(manifestUrl, {
      method: 'GET',
      headers: {Accept: 'application/json'},
    });
    const envelope = await res.json().catch(() => null);
    if (!res.ok) return null;
    const verification = verifyManifestSignature(envelope, this.appRoot);
    if (!verification.ok) return null;
    return verification.manifest;
  }

  async checkForUpdates(overrideEndpoint) {
    const cfg = (typeof this.getConfig === 'function' ? this.getConfig() : {}) || {};
    const gh = this.getGitHubFeedConfig();
    const baseUrl = String(overrideEndpoint || cfg.syncEndpoint || 'https://opescdms.com').replace(/\/+$/, '');
    const currentVersion = this.getCurrentVersion();
    const localStats = this.localDb.getStats();
    const nowIso = new Date().toISOString();

    let latestVersion = currentVersion;
    let releaseNotes = [];
    let downloadUrl = gh.releasesUrl;
    let githubChecked = false;
    let githubError = null;
    let source = 'github-releases';

    // 1. Primary: Check GitHub Releases automatically via electron-updater when packaged
    if (this.nativeUpdater) {
      try {
        this.nativeUpdater.autoDownload = this.isAutoCheckEnabled();
        this.nativeUpdater.autoInstallOnAppQuit = this.isAutoCheckEnabled();
        this.nativeUpdater.setFeedURL({
          provider: 'github',
          owner: gh.owner,
          repo: gh.repo,
          releaseType: gh.releaseType,
        });
        const checkResult = await this.nativeUpdater.checkForUpdates();
        githubChecked = true;
        const info = checkResult && checkResult.updateInfo;
        if (info && info.version) {
          latestVersion = parseReleaseVersion(info.version);
          if (typeof info.releaseNotes === 'string' && info.releaseNotes.trim()) {
            releaseNotes = info.releaseNotes
              .split(/\r?\n/)
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 6);
          }
        }
      } catch (err) {
        githubError = err;
      }
    }

    // 2. GitHub Releases API check (unpackaged dev mode or fallback if native check had no info)
    if (!githubChecked || compareSemver(latestVersion, currentVersion) <= 0) {
      try {
        const ghMeta = await this.checkGitHubReleaseMetadata();
        if (ghMeta && ghMeta.version) {
          githubChecked = true;
          if (compareSemver(ghMeta.version, latestVersion) > 0) {
            latestVersion = ghMeta.version;
          }
          if (ghMeta.releaseUrl) downloadUrl = ghMeta.releaseUrl;
          if (!releaseNotes.length && ghMeta.releaseNotes.length) {
            releaseNotes = ghMeta.releaseNotes;
          }
        }
      } catch (err) {
        if (!githubError) githubError = err;
      }
    }

    // 3. Best-effort signed OPES Cloud manifest check for clinical form catalog updates
    let signedManifest = null;
    try {
      signedManifest = await this.checkSignedCloudManifest(baseUrl);
    } catch {
      signedManifest = null;
    }

    if (!githubChecked && !signedManifest) {
      throw new Error(
        (githubError && githubError.message) ||
          `Unable to reach GitHub Releases (${gh.repoSlug}). Check your internet connection and try again.`,
      );
    }

    if (signedManifest && compareSemver(signedManifest.version, latestVersion) > 0 && !githubChecked) {
      latestVersion = parseReleaseVersion(signedManifest.version);
      source = 'opes-signed-manifest';
      if (isAllowedUpdateUrl(signedManifest.downloadUrl)) {
        downloadUrl = signedManifest.downloadUrl;
      }
      if (Array.isArray(signedManifest.releaseNotes) && signedManifest.releaseNotes.length) {
        releaseNotes = signedManifest.releaseNotes;
      }
    }

    const updateAvailable = compareSemver(latestVersion, currentVersion) > 0;
    const serverTemplateCount = signedManifest ? Number(signedManifest.templateCount || 0) : localStats.templates;
    const catalogAhead = signedManifest ? serverTemplateCount > localStats.templates : false;

    this.localDb.setMeta('last_update_check_at', nowIso);
    this.localDb.setMeta('latest_known_version', latestVersion);
    this.localDb.appendAudit('DESKTOP_UPDATE_CHECKED', 'system@local', {
      source,
      githubRepo: gh.repoSlug,
      currentVersion,
      latestVersion,
      updateAvailable,
      signatureVerified: Boolean(signedManifest),
      serverTemplateCount,
    });

    if (
      updateAvailable &&
      (!this.nativeUpdater || this.nativeStatus.state === 'idle' || this.nativeStatus.state === 'up-to-date')
    ) {
      this.emitNative({
        state: 'available',
        source,
        availableVersion: latestVersion,
        message: `GitHub Release v${latestVersion} is available (${gh.repoSlug}).`,
      });
    } else if (!updateAvailable && !this.nativeUpdater) {
      this.emitNative({
        state: 'up-to-date',
        source,
        availableVersion: latestVersion,
        message: `Up to date (v${currentVersion}) · GitHub Releases (${gh.repoSlug}).`,
      });
    }

    return {
      ok: true,
      source,
      githubRepo: gh.repoSlug,
      verified: Boolean(signedManifest),
      currentVersion,
      latestVersion,
      updateAvailable,
      catalogUpdateRecommended: catalogAhead,
      serverTemplateCount,
      localTemplateCount: localStats.templates,
      releaseNotes,
      downloadUrl,
      catalogUpdateUrl:
        signedManifest && isAllowedUpdateUrl(signedManifest.catalogUpdateUrl)
          ? signedManifest.catalogUpdateUrl
          : `${baseUrl}/api/v1/desktop/updates/catalog`,
      checkedAt: nowIso,
      state: this.getState(),
    };
  }

  async downloadAndInstallNativeUpdate() {
    if (!this.nativeUpdater) {
      throw new Error(
        'Binary auto-install runs on installed .exe/.dmg/.AppImage builds. Download the latest release from GitHub Releases or use the catalog updater.',
      );
    }
    if (this.nativeStatus.downloaded) {
      this.nativeUpdater.quitAndInstall();
      return {installing: true};
    }
    await this.nativeUpdater.downloadUpdate();
    return {downloading: true, state: this.getState()};
  }

  async applyCatalogUpdate(overrideEndpoint) {
    const cfg = (typeof this.getConfig === 'function' ? this.getConfig() : {}) || {};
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

module.exports = {
  DesktopUpdateService,
  compareSemver,
  parseReleaseVersion,
  isAllowedUpdateUrl,
  DEFAULT_GITHUB_UPDATES,
};
