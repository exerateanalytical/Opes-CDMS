/**
 * @module server/routes/desktop-routes
 *
 * Offline Desktop App (Electron + SQLite), 1-Year Ed25519 License Authority,
 * and idempotent delta sync API targeting `https://opescdms.com`.
 *
 * All endpoints use standard REST + JSON contracts so the exact same desktop
 * installer works seamlessly against Node.js today and Java Spring Boot later.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import JSZip from 'jszip';
import {and, desc, eq, gt, inArray, isNull, or} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../../db/index.ts';
import {
  DEFAULT_DESKTOP_WORKSTATION_POLICY,
  departments,
  desktopWorkstations,
  documentAcls,
  documentInstances,
  documentTemplates,
  documentVersions,
  opsSettings,
  type DesktopWorkstationPolicy,
} from '../../db/schema.ts';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {appendChainedAuditEvent} from '../audit-chain.ts';
import {checkResourceAclAccess} from '../enterprise-dms-repository.ts';
import {getOpsSettings} from '../ops-repository.ts';
import {getHospitalBranding, updateHospitalBranding, upsertUser} from '../repository.ts';
import {getCurrentTenantId, getCurrentTenantScope} from '../tenant-context.ts';
import {canAccessSensitiveDept} from '../../shared/permissions.ts';
import {
  DEFAULT_DESKTOP_SYNC_ENDPOINT,
  DESKTOP_APP_VERSION,
  DESKTOP_MIN_SUPPORTED_VERSION,
  getLicensePublicKeyInfo,
  issueDesktopLicense,
  listDesktopLicenses,
  revokeDesktopLicense,
  signDesktopUpdateManifest,
  verifyDesktopLicenseCertificate,
} from '../services/opes-license-service.ts';
import {createRateLimiter} from './route-context.ts';

const desktopSyncLimiter = createRateLimiter(60, 60_000);
const desktopDownloadLimiter = createRateLimiter(12, 60_000);
const licenseVerifyLimiter = createRateLimiter(40, 60_000);
const onboardLimiter = createRateLimiter(10, 60_000);

const hospitalOnboardSchema = z.object({
  hospitalName: z.string().trim().min(2).max(160),
  facilityCategory: z.string().trim().max(80).optional().default('General Hospital'),
  adminName: z.string().trim().min(2).max(120),
  adminEmail: z.string().trim().email().max(160),
  country: z.string().trim().max(80).optional().default(''),
  estimatedWorkstations: z.number().int().min(1).max(2000).optional().default(5),
  enableLanCollaboration: z.boolean().optional().default(true),
  deviceFingerprint: z.string().trim().max(128).optional().default(''),
});

const verifySyncSchema = z.object({
  licenseId: z.string().trim().min(4).max(80).optional().default(''),
  deviceId: z.string().trim().min(2).max(120).optional().default('desktop-client'),
  offlineDaysUsed: z.number().int().min(0).max(3650).optional().default(0),
  pendingDocumentCount: z.number().int().min(0).max(100000).optional().default(0),
});

const issueLicenseSchema = z.object({
  organizationName: z.string().trim().min(2).max(160),
  licensedToEmail: z.string().trim().email().max(160).optional().or(z.literal('')),
  maxSeats: z.number().int().min(1).max(5000).optional().default(5),
  deviceFingerprint: z.string().trim().max(128).optional().default(''),
  validityDays: z.number().int().min(1).max(1095).optional().default(365),
  syncEndpoint: z
    .string()
    .trim()
    .max(240)
    .optional()
    .refine(
      (val) => !val || /^https:\/\/[a-zA-Z0-9.-]+(?::\d+)?(?:\/[^\s]*)?$/.test(val) || /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(val),
      'Sync endpoint must be an HTTPS URL (or http://localhost for local testing).',
    ),
});

const revokeLicenseSchema = z.object({
  reason: z.string().trim().max(240).optional().default('Revoked by administrator'),
});

const verifyLicenseSchema = z.object({
  certificate: z.unknown(),
  deviceFingerprint: z.string().trim().max(128).optional(),
  lastSeenUtc: z.string().trim().max(64).optional(),
});

const syncPushDocSchema = z.object({
  uid: z.string().trim().min(4).max(120),
  templateCode: z.string().trim().min(2).max(64),
  title: z.string().trim().max(240).optional(),
  patientName: z.string().max(160).optional().default(''),
  patientMrn: z.string().max(64).optional().default(''),
  patientDob: z.string().max(32).optional().default(''),
  encounterNumber: z.string().max(64).optional().default(''),
  status: z.enum(['DRAFT', 'IN_REVIEW', 'FINALIZED']).optional().default('DRAFT'),
  formData: z.record(z.string(), z.unknown()).default({}),
  clientUpdatedAt: z.string().max(64),
  baseVersionNumber: z.number().int().min(0).optional(),
});

const syncPushSchema = z.object({
  deviceId: z.string().trim().min(2).max(120).optional().default('desktop-client'),
  documents: z.array(syncPushDocSchema).max(50).default([]),
});

function isAdminUser(req: AuthRequest): boolean {
  const role = String((req.user as {role?: string} | undefined)?.role || '').toUpperCase();
  return role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'PLATFORM_ADMIN';
}

function actorFromReq(req: AuthRequest) {
  const u = req.user as {name?: string; email?: string; uid?: string} | undefined;
  return {
    name: u?.name || u?.email || 'Administrator',
    email: u?.email || 'admin@opescdms.com',
  };
}

const desktopUpdatesLimiter = createRateLimiter(60, 60_000);

const DESKTOP_BUNDLE_FILES = [
  'package.json',
  'config.json',
  'README.md',
  'HOSPITAL_DEPLOYMENT_GUIDE.md',
  'Install-OPES-CDMS-Windows.bat',
  'Install-OPES-CDMS-Mac.command',
  'install-opes-cdms-linux.sh',
  'deploy-helpers/open-firewall-windows.ps1',
  'deploy-helpers/open-firewall-linux.sh',
  'deploy-helpers/install-silent-windows.ps1',
  'deploy-helpers/preflight-check.cjs',
  'deploy-helpers/sign-windows.ps1',
  'electron/main.cjs',
  'electron/preload.js',
  'electron/db.cjs',
  'electron/doc-security.cjs',
  'electron/fleet.cjs',
  'electron/license.cjs',
  'electron/sync.cjs',
  'electron/lan-peer.cjs',
  'electron/updater.cjs',
  'electron/xlsx-export.cjs',
  'electron/splash.html',
  'scripts/verify-desktop.cjs',
  'renderer/index.html',
  'renderer/styles.css',
  'renderer/paper-engine.js',
  'renderer/v110-modules.js',
  'renderer/v120-ops.js',
  'renderer/app.js',
  'assets/icon.ico',
  'assets/icon.png',
  'assets/icon.svg',
  'assets/opes-logo-mark.png',
  'assets/opes-seal.png',
  'assets/opes-seal-white.png',
] as const;

const ALLOWED_RELEASE_FILENAME =
  /^(?:latest(?:-mac|-linux)?\.yml|SHA256SUMS\.txt|OPES-CDMS-(?:Setup-|Portable-)?[0-9]+\.[0-9]+\.[0-9]+-[a-zA-Z0-9._-]+\.(?:exe|dmg|zip|AppImage|deb|blockmap))$/;

export function createDesktopRouter(withSeed: express.RequestHandler) {
  const router = express.Router();

  // Public key & desktop metadata (safe to expose publicly — public key only)
  router.get('/api/v1/desktop/public-key', (_req, res) => {
    res.json(getLicensePublicKeyInfo());
  });

  // Ed25519-signed Desktop Release & Form Catalog Update Manifest
  router.get('/api/v1/desktop/updates/latest', desktopUpdatesLimiter, withSeed, async (req, res) => {
    try {
      const [deptRows, templateRows] = await Promise.all([
        db.select({code: departments.code}).from(departments),
        db
          .select({code: documentTemplates.code, updatedAt: documentTemplates.updatedAt})
          .from(documentTemplates)
          .where(eq(documentTemplates.status, 'ACTIVE'))
          .orderBy(desc(documentTemplates.updatedAt)),
      ]);
      const host = req.get('host') || '';
      const proto = req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']).split(',')[0] : req.protocol;
      const origin = host ? `${proto}://${host}` : DEFAULT_DESKTOP_SYNC_ENDPOINT;
      const latestCatalogTs = templateRows[0]?.updatedAt?.toISOString() || new Date().toISOString();

      const signed = signDesktopUpdateManifest({
        version: DESKTOP_APP_VERSION,
        minSupportedVersion: DESKTOP_MIN_SUPPORTED_VERSION,
        channel: 'stable',
        publishedAt: latestCatalogTs,
        syncEndpoint: DEFAULT_DESKTOP_SYNC_ENDPOINT,
        downloadUrl: `${origin}/api/v1/desktop/download`,
        catalogUpdateUrl: `${origin}/api/v1/desktop/updates/catalog`,
        releasesFeedUrl: `${DEFAULT_DESKTOP_SYNC_ENDPOINT}/api/v1/desktop/updates/releases`,
        templateCount: templateRows.length,
        departmentCount: deptRows.length,
        releaseNotes: [
          'Includes all 1,560+ clinical forms across 31 departments for offline SQLite use.',
          'Ed25519-signed auto-update checks and SHA-256-verified clinical form catalog updates.',
          'Offline LAN collaboration with Desktop & Mobile peers using HMAC-SHA256 pairing.',
          '7-day online verification check-in with read-only export preserved on expiry.',
        ],
      });

      res.json(signed);
    } catch {
      res.status(500).json({error: 'Unable to sign update manifest.'});
    }
  });

  type ReleaseArtifactItem = {
    filename: string;
    label: string;
    platform: 'windows' | 'macos' | 'linux';
    arch: string;
    kind: string;
    sizeBytes: number;
    order: number;
    downloadUrl: string;
    sha256: string | null;
  };

  function classifyReleaseArtifact(name: string): {
    platform: 'windows' | 'macos' | 'linux';
    label: string;
    arch: string;
    kind: string;
    order: number;
  } {
    let platform: 'windows' | 'macos' | 'linux' = 'windows';
    let label = name;
    let arch = 'x64';
    let kind = 'Installer';
    let order = 50;
    if (name.includes('-Setup-') && name.endsWith('.exe')) {
      platform = 'windows';
      label = 'Windows Setup (.exe · All-Users)';
      kind = 'NSIS Installer';
      order = 10;
    } else if (name.includes('-Portable-') && name.endsWith('.exe')) {
      platform = 'windows';
      label = 'Windows Portable (.exe · Low-Spec / USB)';
      kind = 'Portable';
      order = 20;
    } else if (name.endsWith('.dmg') || name.endsWith('.zip')) {
      platform = 'macos';
      arch = name.includes('arm64') ? 'arm64' : 'x64';
      label =
        arch === 'arm64'
          ? `macOS Apple Silicon (${name.endsWith('.dmg') ? '.dmg' : '.zip'})`
          : `macOS Intel (${name.endsWith('.dmg') ? '.dmg' : '.zip'})`;
      kind = name.endsWith('.dmg') ? 'DMG' : 'App Bundle';
      order = arch === 'arm64' ? 30 : 35;
    } else if (name.endsWith('.AppImage') || name.endsWith('.deb')) {
      platform = 'linux';
      label = name.endsWith('.AppImage') ? 'Linux AppImage (x64)' : 'Linux Debian/Ubuntu (.deb)';
      kind = name.endsWith('.AppImage') ? 'AppImage' : 'DEB';
      order = name.endsWith('.AppImage') ? 40 : 45;
    }
    return {platform, label, arch, kind, order};
  }

  const GITHUB_RELEASE_REPO = 'exerateanalytical/Opes-CDMS';
  let githubReleaseCache: {
    fetchedAt: number;
    version: string | null;
    checksumsUrl: string | null;
    artifacts: ReleaseArtifactItem[];
  } | null = null;

  async function fetchLatestGitHubReleaseAssets(): Promise<{
    version: string | null;
    checksumsUrl: string | null;
    artifacts: ReleaseArtifactItem[];
  }> {
    const now = Date.now();
    if (githubReleaseCache && now - githubReleaseCache.fetchedAt < 5 * 60 * 1000) {
      return {
        version: githubReleaseCache.version,
        checksumsUrl: githubReleaseCache.checksumsUrl,
        artifacts: githubReleaseCache.artifacts,
      };
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`https://api.github.com/repos/${GITHUB_RELEASE_REPO}/releases/latest`, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `OPES-CDMS-Web/${DESKTOP_APP_VERSION}`,
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        return {version: null, checksumsUrl: null, artifacts: []};
      }
      const data = (await res.json()) as {
        tag_name?: string;
        assets?: Array<{name?: string; size?: number; browser_download_url?: string}>;
      };
      const tagMatch = String(data.tag_name || '').match(/(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/);
      const version = tagMatch ? tagMatch[1] : null;
      let checksumsUrl: string | null = null;
      const artifacts: ReleaseArtifactItem[] = [];
      for (const asset of data.assets || []) {
        const name = String(asset.name || '').trim();
        const url = String(asset.browser_download_url || '').trim();
        if (!name || !url || !ALLOWED_RELEASE_FILENAME.test(name)) continue;
        if (name === 'SHA256SUMS.txt') {
          checksumsUrl = url;
          continue;
        }
        if (name.endsWith('.yml') || name.endsWith('.blockmap')) continue;
        const meta = classifyReleaseArtifact(name);
        artifacts.push({
          filename: name,
          ...meta,
          sizeBytes: Number(asset.size || 0),
          downloadUrl: url,
          sha256: null,
        });
      }
      artifacts.sort((a, b) => a.order - b.order || a.filename.localeCompare(b.filename));
      githubReleaseCache = {fetchedAt: now, version, checksumsUrl, artifacts};
      return {version, checksumsUrl, artifacts};
    } catch {
      return {version: null, checksumsUrl: null, artifacts: []};
    }
  }

  // List compiled desktop installers (local build cache + live GitHub Releases fallback so production websites always work)
  router.get('/api/v1/desktop/releases', desktopUpdatesLimiter, async (_req, res) => {
    const candidateDirs = [
      path.resolve(process.cwd(), 'desktop-app', 'release'),
      path.resolve(String(process.env['OPES_DESKTOP_LOCAL_RELEASE_DIR'] || '/tmp/opes-desktop-release')),
    ];
    const shaMap = new Map<string, string>();
    let hasChecksums = false;
    const seen = new Map<string, ReleaseArtifactItem>();

    for (const dir of candidateDirs) {
      if (!fs.existsSync(dir)) continue;
      const sumsFile = path.resolve(dir, 'SHA256SUMS.txt');
      if (fs.existsSync(sumsFile)) {
        hasChecksums = true;
        try {
          const lines = fs.readFileSync(sumsFile, 'utf8').split(/\r?\n/);
          for (const line of lines) {
            const m = line.trim().match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
            if (m && !shaMap.has(m[2])) shaMap.set(m[2], m[1].toLowerCase());
          }
        } catch {
          // ignore unreadable checksum file
        }
      }
      let entries: string[] = [];
      try {
        entries = fs.readdirSync(dir);
      } catch {
        continue;
      }
      for (const name of entries) {
        if (seen.has(name)) continue;
        if (!ALLOWED_RELEASE_FILENAME.test(name)) continue;
        if (name.endsWith('.yml') || name.endsWith('.blockmap') || name === 'SHA256SUMS.txt') continue;
        const full = path.resolve(dir, name);
        let st: fs.Stats;
        try {
          st = fs.statSync(full);
          if (!st.isFile() || st.size < 1024) continue;
        } catch {
          continue;
        }
        const meta = classifyReleaseArtifact(name);
        seen.set(name, {
          filename: name,
          ...meta,
          sizeBytes: st.size,
          downloadUrl: `/api/v1/desktop/updates/releases/${encodeURIComponent(name)}`,
          sha256: null,
        });
      }
    }

    let resolvedVersion = DESKTOP_APP_VERSION;
    let checksumsUrl: string | null = hasChecksums ? '/api/v1/desktop/updates/releases/SHA256SUMS.txt' : null;

    // On deployed websites (no local /tmp build cache) or when local cache only has Windows,
    // supplement/serve directly from GitHub Releases so every OS installer is always 1-click downloadable.
    if (seen.size === 0) {
      const gh = await fetchLatestGitHubReleaseAssets();
      if (gh.artifacts.length > 0) {
        for (const item of gh.artifacts) {
          seen.set(item.filename, item);
        }
        if (gh.version) resolvedVersion = gh.version;
        if (gh.checksumsUrl) checksumsUrl = gh.checksumsUrl;
      }
    }

    const artifacts = Array.from(seen.values())
      .map((item) => ({...item, sha256: item.sha256 || shaMap.get(item.filename) || null}))
      .sort((a, b) => a.order - b.order || a.filename.localeCompare(b.filename));

    res.json({
      version: resolvedVersion,
      count: artifacts.length,
      checksumsUrl,
      artifacts,
    });
  });

  // electron-updater generic binary release feed (latest.yml, blockmaps, installers, SHA256SUMS.txt)
  router.get('/api/v1/desktop/updates/releases/:filename', desktopUpdatesLimiter, (req, res) => {
    const filename = path.basename(String(req.params['filename'] || '').trim());
    if (!ALLOWED_RELEASE_FILENAME.test(filename)) {
      res.status(400).json({error: 'Invalid desktop release artifact filename.'});
      return;
    }

    const candidateDirs = [
      path.resolve(process.cwd(), 'desktop-app', 'release'),
      path.resolve(String(process.env['OPES_DESKTOP_LOCAL_RELEASE_DIR'] || '/tmp/opes-desktop-release')),
    ];
    for (const dir of candidateDirs) {
      const localCandidate = path.resolve(dir, filename);
      if (localCandidate.startsWith(dir + path.sep) && fs.existsSync(localCandidate)) {
        if (filename.endsWith('.yml')) res.setHeader('Content-Type', 'text/yaml; charset=utf-8');
        else if (filename.endsWith('.txt')) res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        else res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.sendFile(localCandidate);
        return;
      }
    }

    const externalBase = String(process.env['OPES_DESKTOP_RELEASES_URL'] || '')
      .trim()
      .replace(/\/+$/, '');
    if (externalBase && /^https:\/\/[a-zA-Z0-9.-]+(?:\/[^\s]*)?$/.test(externalBase)) {
      res.redirect(302, `${externalBase}/${encodeURIComponent(filename)}`);
      return;
    }

    // Fallback directly to GitHub Releases latest download so production websites always serve installers
    res.redirect(302, `https://github.com/${GITHUB_RELEASE_REPO}/releases/latest/download/${encodeURIComponent(filename)}`);
  });

  // SHA-256-verified clinical form catalog delta update (non-PHI template definitions only)
  router.get('/api/v1/desktop/updates/catalog', desktopUpdatesLimiter, withSeed, async (req, res) => {
    try {
      const sinceRaw = String(req.query['since'] || '').trim();
      const parsedSince = sinceRaw ? new Date(sinceRaw) : null;
      const validSince = parsedSince && Number.isFinite(parsedSince.getTime()) ? parsedSince : null;

      const templateCondition = validSince
        ? and(eq(documentTemplates.status, 'ACTIVE'), gt(documentTemplates.updatedAt, validSince))
        : eq(documentTemplates.status, 'ACTIVE');

      const [deptRows, templateRows] = await Promise.all([
        db
          .select({
            code: departments.code,
            name: departments.name,
            description: departments.description,
            floorWing: departments.floorWing,
            sortOrder: departments.sortOrder,
          })
          .from(departments)
          .orderBy(departments.sortOrder, departments.code),
        db
          .select({
            code: documentTemplates.code,
            title: documentTemplates.title,
            departmentCode: documentTemplates.departmentCode,
            documentType: documentTemplates.documentType,
            category: documentTemplates.category,
            currentVersion: documentTemplates.currentVersion,
            status: documentTemplates.status,
            pageSize: documentTemplates.pageSize,
            orientation: documentTemplates.orientation,
            description: documentTemplates.description,
            retentionYears: documentTemplates.retentionYears,
            requiresCosign: documentTemplates.requiresCosign,
            schemaJson: documentTemplates.schemaJson,
            updatedAt: documentTemplates.updatedAt,
          })
          .from(documentTemplates)
          .where(templateCondition)
          .orderBy(documentTemplates.departmentCode, documentTemplates.code),
      ]);

      const payloadJson = JSON.stringify({departments: deptRows, templates: templateRows});
      const payloadSha256 = crypto.createHash('sha256').update(payloadJson, 'utf8').digest('hex');

      res.json({
        version: DESKTOP_APP_VERSION,
        exportedAt: new Date().toISOString(),
        since: validSince ? validSince.toISOString() : null,
        counts: {
          departments: deptRows.length,
          templates: templateRows.length,
        },
        payloadSha256,
        departments: deptRows,
        templates: templateRows,
      });
    } catch {
      res.status(500).json({error: 'Unable to fetch catalog updates.'});
    }
  });

  // Download OPES CDMS Desktop v1.0.5 Starter Kit (.zip) with pre-seeded templates catalog
  router.get('/api/v1/desktop/download', desktopDownloadLimiter, withSeed, async (_req, res) => {
    try {
      const baseDir = path.resolve(process.cwd(), 'desktop-app');
      const zip = new JSZip();
      const rootFolder = zip.folder(`opes-cdms-desktop-v${DESKTOP_APP_VERSION}`)!;

      for (const relPath of DESKTOP_BUNDLE_FILES) {
        const resolved = path.resolve(baseDir, relPath);
        if (!resolved.startsWith(baseDir + path.sep)) continue;
        if (fs.existsSync(resolved)) {
          const isExec = relPath.endsWith('.command') || relPath.endsWith('.sh');
          rootFolder.file(
            relPath,
            fs.readFileSync(resolved),
            isExec ? {unixPermissions: '755'} : undefined,
          );
        }
      }

      // Include bundled brand mark & login backdrop if available
      const brandCandidates: Array<{src: string; dest: string}> = [
        {src: 'src/assets/images/opes_cdms_logo_mark.png', dest: 'assets/opes-logo-mark.png'},
        {src: 'src/assets/images/opes_cdms_seal_official.png', dest: 'assets/opes-seal.png'},
        {src: 'src/assets/images/opes_cdms_seal_white.png', dest: 'assets/opes-seal-white.png'},
        {src: 'public/icon.svg', dest: 'assets/icon.svg'},
        {src: 'public/pwa-512x512.png', dest: 'assets/icon.png'},
        {src: '.github/workflows/desktop-release.yml', dest: '.github/workflows/desktop-release.yml'},
      ];
      for (const asset of brandCandidates) {
        const resolved = path.resolve(process.cwd(), asset.src);
        if (resolved.startsWith(process.cwd() + path.sep) && fs.existsSync(resolved)) {
          rootFolder.file(asset.dest, fs.readFileSync(resolved));
        }
      }

      // Pre-seed all departments + clinical form templates for 100% offline desktop DB bootstrap
      const [deptRows, templateRows] = await Promise.all([
        db
          .select({
            code: departments.code,
            name: departments.name,
            description: departments.description,
            floorWing: departments.floorWing,
            sortOrder: departments.sortOrder,
          })
          .from(departments)
          .orderBy(departments.sortOrder, departments.code),
        db
          .select({
            code: documentTemplates.code,
            title: documentTemplates.title,
            departmentCode: documentTemplates.departmentCode,
            documentType: documentTemplates.documentType,
            category: documentTemplates.category,
            currentVersion: documentTemplates.currentVersion,
            status: documentTemplates.status,
            pageSize: documentTemplates.pageSize,
            orientation: documentTemplates.orientation,
            description: documentTemplates.description,
            retentionYears: documentTemplates.retentionYears,
            requiresCosign: documentTemplates.requiresCosign,
            schemaJson: documentTemplates.schemaJson,
          })
          .from(documentTemplates)
          .where(eq(documentTemplates.status, 'ACTIVE'))
          .orderBy(documentTemplates.departmentCode, documentTemplates.code),
      ]);

      const keyInfo = getLicensePublicKeyInfo();
      rootFolder.file('keys/license-public-key.pem', keyInfo.publicKeyPem);
      rootFolder.file(
        'seed/templates-catalog.json',
        JSON.stringify({
          exportedAt: new Date().toISOString(),
          version: DESKTOP_APP_VERSION,
          syncEndpoint: DEFAULT_DESKTOP_SYNC_ENDPOINT,
          keyId: keyInfo.keyId,
          counts: {
            departments: deptRows.length,
            templates: templateRows.length,
          },
          departments: deptRows,
          templates: templateRows,
        }),
      );

      // Update config.json inside the zip with the authoritative live syncEndpoint & keyId
      rootFolder.file(
        'config.json',
        JSON.stringify(
          {
            productName: 'OPES CDMS Desktop',
            version: DESKTOP_APP_VERSION,
            syncEndpoint: DEFAULT_DESKTOP_SYNC_ENDPOINT,
            apiBase: `${DEFAULT_DESKTOP_SYNC_ENDPOINT}/api/v1`,
            updatesEnabled: true,
            updateManifestUrl: `${DEFAULT_DESKTOP_SYNC_ENDPOINT}/api/v1/desktop/updates/latest`,
            updateReleasesUrl: `${DEFAULT_DESKTOP_SYNC_ENDPOINT}/api/v1/desktop/updates/releases`,
            catalogUpdateUrl: `${DEFAULT_DESKTOP_SYNC_ENDPOINT}/api/v1/desktop/updates/catalog`,
            licenseKeyId: keyInfo.keyId,
            licenseValidityDays: 365,
            graceMode: 'read-only-export',
            offlineDatabaseFile: 'opes-cdms-local.db',
            bundledTemplateCount: templateRows.length,
            bundledDepartmentCount: deptRows.length,
          },
          null,
          2,
        ),
      );

      const zipBuffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: {level: 6},
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="opes-cdms-desktop-v${DESKTOP_APP_VERSION}.zip"`,
      );
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.setHeader('X-OPES-Template-Count', String(templateRows.length));
      res.send(zipBuffer);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to build desktop bundle.',
      });
    }
  });

  // Public offline-style license verification check (returns verification status only)
  router.post('/api/v1/desktop/licenses/verify', licenseVerifyLimiter, async (req, res) => {
    const parsed = verifyLicenseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid verification payload.'});
      return;
    }
    try {
      const verdict = await verifyDesktopLicenseCertificate({
        certificate: parsed.data.certificate,
        deviceFingerprint: parsed.data.deviceFingerprint,
        lastSeenUtc: parsed.data.lastSeenUtc,
        checkRevocation: true,
      });
      res.json(verdict);
    } catch {
      res.status(500).json({error: 'Unable to verify license certificate.'});
    }
  });

  // Admin: list issued 1-year desktop licenses
  router.get('/api/v1/desktop/licenses', requireAuth, async (req: AuthRequest, res) => {
    if (!isAdminUser(req)) {
      res.status(403).json({error: 'Administrator access required to view desktop licenses.'});
      return;
    }
    try {
      const tenantId = getCurrentTenantId();
      const rows = await listDesktopLicenses(tenantId);
      const keyInfo = getLicensePublicKeyInfo();
      res.json({
        keyInfo,
        licenses: rows.map((row) => ({
          id: row.id,
          licenseId: row.licenseId,
          keyId: row.keyId,
          organizationName: row.organizationName,
          licensedToEmail: row.licensedToEmail,
          maxSeats: row.maxSeats,
          deviceFingerprint: row.deviceFingerprint,
          syncEndpoint: row.syncEndpoint,
          features: row.featuresJson,
          status: row.status,
          revokedReason: row.revokedReason,
          issuedByEmail: row.issuedByEmail,
          issuedAt: row.issuedAt,
          expiresAt: row.expiresAt,
          certificate: {
            payload: JSON.parse(row.canonicalPayload),
            canonicalPayload: row.canonicalPayload,
            signatureB64: row.signatureB64,
            publicKeyPem: keyInfo.publicKeyPem,
          },
        })),
      });
    } catch {
      res.status(500).json({error: 'Failed to load desktop licenses.'});
    }
  });

  // Admin: issue a new 1-year Ed25519 desktop license certificate (.opeslic)
  router.post('/api/v1/desktop/licenses', requireAuth, async (req: AuthRequest, res) => {
    if (!isAdminUser(req)) {
      res.status(403).json({error: 'Administrator access required to issue desktop licenses.'});
      return;
    }
    const parsed = issueLicenseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid license request.'});
      return;
    }
    try {
      const actor = actorFromReq(req);
      const tenantId = getCurrentTenantId();
      const issued = await issueDesktopLicense({
        organizationName: parsed.data.organizationName,
        licensedToEmail: parsed.data.licensedToEmail || '',
        tenantId,
        maxSeats: parsed.data.maxSeats,
        deviceFingerprint: parsed.data.deviceFingerprint,
        validityDays: parsed.data.validityDays,
        syncEndpoint: parsed.data.syncEndpoint || DEFAULT_DESKTOP_SYNC_ENDPOINT,
        issuedByEmail: actor.email,
      });

      await appendChainedAuditEvent({
        action: 'DESKTOP_LICENSE_ISSUED',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {
          licenseId: issued.record.licenseId,
          organizationName: issued.record.organizationName,
          maxSeats: issued.record.maxSeats,
          syncEndpoint: issued.record.syncEndpoint,
          expiresAt: issued.record.expiresAt.toISOString(),
          deviceBound: Boolean(issued.record.deviceFingerprint),
        },
      }).catch(() => {});

      res.status(201).json({
        license: {
          id: issued.record.id,
          licenseId: issued.record.licenseId,
          keyId: issued.record.keyId,
          organizationName: issued.record.organizationName,
          licensedToEmail: issued.record.licensedToEmail,
          maxSeats: issued.record.maxSeats,
          deviceFingerprint: issued.record.deviceFingerprint,
          syncEndpoint: issued.record.syncEndpoint,
          features: issued.record.featuresJson,
          status: issued.record.status,
          issuedAt: issued.record.issuedAt,
          expiresAt: issued.record.expiresAt,
        },
        certificate: issued.certificate,
      });
    } catch {
      res.status(500).json({error: 'Unable to issue desktop license.'});
    }
  });

  // Admin: revoke an issued desktop license
  router.post(
    '/api/v1/desktop/licenses/:licenseId/revoke',
    requireAuth,
    async (req: AuthRequest, res) => {
      if (!isAdminUser(req)) {
        res.status(403).json({error: 'Administrator access required to revoke desktop licenses.'});
        return;
      }
      const parsed = revokeLicenseSchema.safeParse(req.body || {});
      const reason = parsed.success ? parsed.data.reason : 'Revoked by administrator';
      try {
        const tenantId = getCurrentTenantId();
        const result = await revokeDesktopLicense({
          licenseId: String(req.params['licenseId'] || ''),
          reason,
          tenantId,
        });
        if (result === 'FORBIDDEN') {
          res.status(403).json({error: 'Cannot revoke a license belonging to another tenant.'});
          return;
        }
        if (!result) {
          res.status(404).json({error: 'Desktop license not found.'});
          return;
        }
        const actor = actorFromReq(req);
        await appendChainedAuditEvent({
          action: 'DESKTOP_LICENSE_REVOKED',
          actorName: actor.name,
          actorEmail: actor.email,
          details: {licenseId: result.licenseId, reason},
        }).catch(() => {});

        res.json({
          licenseId: result.licenseId,
          status: result.status,
          revokedReason: result.revokedReason,
          revokedAt: result.revokedAt,
        });
      } catch {
        res.status(500).json({error: 'Unable to revoke desktop license.'});
      }
    },
  );

  // Authenticated delta sync PUSH (Desktop -> opescdms.com) with conflict detection
  router.post('/api/v1/desktop/sync/push', requireAuth, desktopSyncLimiter, withSeed, async (req: AuthRequest, res) => {
    const parsed = syncPushSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid sync batch payload.'});
      return;
    }

    const actor = actorFromReq(req);
    const viewer = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
    const tenantId = getCurrentTenantId();
    const accepted: Array<{
      uid: string;
      versionNumber: number;
      action: 'CREATED' | 'UPDATED';
      verificationCode?: string;
      contentHash?: string;
    }> = [];
    const conflicts: Array<{uid: string; reason: string; serverVersionNumber: number; serverUpdatedAt: string}> = [];

    for (const docItem of parsed.data.documents) {
      try {
        const [template] = await db
          .select({
            id: documentTemplates.id,
            code: documentTemplates.code,
            title: documentTemplates.title,
            departmentCode: documentTemplates.departmentCode,
            documentType: documentTemplates.documentType,
            currentVersion: documentTemplates.currentVersion,
          })
          .from(documentTemplates)
          .where(eq(documentTemplates.code, docItem.templateCode))
          .limit(1);

        if (!template) {
          conflicts.push({
            uid: docItem.uid,
            reason: `Template ${docItem.templateCode} not found on server.`,
            serverVersionNumber: 0,
            serverUpdatedAt: new Date().toISOString(),
          });
          continue;
        }

        const [existing] = await db
          .select()
          .from(documentInstances)
          .where(eq(documentInstances.uid, docItem.uid))
          .limit(1);

        if (existing) {
          if (tenantId !== null && existing.tenantId !== null && existing.tenantId !== tenantId) {
            conflicts.push({
              uid: docItem.uid,
              reason: 'Tenant ownership mismatch.',
              serverVersionNumber: existing.versionNumber,
              serverUpdatedAt: existing.updatedAt.toISOString(),
            });
            continue;
          }
          const isOwner =
            existing.authorEmail &&
            viewer.email &&
            existing.authorEmail.trim().toLowerCase() === viewer.email.trim().toLowerCase();
          if (!isOwner) {
            const acl = await checkResourceAclAccess({
              resourceType: 'DOCUMENT',
              resourceId: existing.id,
              viewer,
              requiredPermission: 'EDIT',
            });
            if (!acl.allowed) {
              conflicts.push({
                uid: docItem.uid,
                reason: 'You do not have edit permission for this shared web document.',
                serverVersionNumber: existing.versionNumber,
                serverUpdatedAt: existing.updatedAt.toISOString(),
              });
              continue;
            }
          }
          if (existing.status === 'FINALIZED' || Boolean(existing.lockedAt)) {
            conflicts.push({
              uid: docItem.uid,
              reason: 'Document is finalized/locked on opescdms.com and cannot be overwritten.',
              serverVersionNumber: existing.versionNumber,
              serverUpdatedAt: existing.updatedAt.toISOString(),
            });
            continue;
          }
          if (
            typeof docItem.baseVersionNumber === 'number' &&
            existing.versionNumber > docItem.baseVersionNumber
          ) {
            conflicts.push({
              uid: docItem.uid,
              reason: 'Newer version exists on opescdms.com. Review before overwriting.',
              serverVersionNumber: existing.versionNumber,
              serverUpdatedAt: existing.updatedAt.toISOString(),
            });
            continue;
          }
          const nextVersion = existing.versionNumber + 1;
          const contentHash = crypto
            .createHash('sha256')
            .update(JSON.stringify(docItem.formData))
            .digest('hex');
          const finalizedLockAt = docItem.status === 'FINALIZED' ? new Date() : null;

          const syncUpdateResult = await db.transaction(async (tx) => {
            const [updated] = await tx
              .update(documentInstances)
              .set({
                patientName: docItem.patientName || existing.patientName,
                patientMrn: docItem.patientMrn || existing.patientMrn,
                patientDob: docItem.patientDob || existing.patientDob,
                encounterNumber: docItem.encounterNumber || existing.encounterNumber,
                status: docItem.status,
                workflowStage: docItem.status,
                formData: docItem.formData,
                contentHash,
                versionNumber: nextVersion,
                ...(finalizedLockAt ? {lockedAt: finalizedLockAt} : {}),
                updatedAt: new Date(),
              })
              .where(
                and(
                  eq(documentInstances.id, existing.id),
                  eq(documentInstances.versionNumber, existing.versionNumber),
                  isNull(documentInstances.lockedAt),
                ),
              )
              .returning();

            if (!updated) {
              const [fresh] = await tx
                .select({
                  versionNumber: documentInstances.versionNumber,
                  updatedAt: documentInstances.updatedAt,
                  lockedAt: documentInstances.lockedAt,
                })
                .from(documentInstances)
                .where(eq(documentInstances.id, existing.id))
                .limit(1);
              return {conflict: true as const, fresh};
            }

            await tx.insert(documentVersions).values({
              documentId: updated.id,
              versionNumber: nextVersion,
              summary: 'Synced from OPES CDMS Desktop',
              status: docItem.status,
              formData: docItem.formData,
              contentHash,
              editedByName: actor.name,
            });

            return {conflict: false as const, updated};
          });

          if (syncUpdateResult.conflict) {
            const locked = Boolean(syncUpdateResult.fresh?.lockedAt);
            conflicts.push({
              uid: docItem.uid,
              reason: locked
                ? 'Document was finalized/locked on opescdms.com during sync.'
                : 'Concurrent update detected on opescdms.com. Review before overwriting.',
              serverVersionNumber: syncUpdateResult.fresh?.versionNumber ?? existing.versionNumber,
              serverUpdatedAt: (syncUpdateResult.fresh?.updatedAt ?? existing.updatedAt).toISOString(),
            });
            continue;
          }

          accepted.push({
            uid: docItem.uid,
            versionNumber: nextVersion,
            action: 'UPDATED',
            verificationCode: existing.verificationCode || undefined,
            contentHash,
          });
        } else {
          const verificationCode = `OPES-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
          const contentHash = crypto
            .createHash('sha256')
            .update(JSON.stringify(docItem.formData))
            .digest('hex');

          await db.transaction(async (tx) => {
            const [created] = await tx
              .insert(documentInstances)
              .values({
                uid: docItem.uid,
                templateId: template.id,
                templateCode: template.code,
                templateVersion: template.currentVersion,
                title: docItem.title || template.title,
                departmentCode: template.departmentCode,
                documentType: template.documentType,
                patientName: docItem.patientName,
                patientMrn: docItem.patientMrn,
                patientDob: docItem.patientDob,
                encounterNumber: docItem.encounterNumber,
                status: docItem.status,
                workflowStage: docItem.status,
                versionNumber: 1,
                formData: docItem.formData,
                verificationCode,
                contentHash,
                authorName: actor.name,
                authorEmail: actor.email,
                lockedAt: docItem.status === 'FINALIZED' ? new Date() : null,
                tenantId,
              })
              .returning();

            await tx.insert(documentVersions).values({
              documentId: created.id,
              versionNumber: 1,
              summary: 'Initial record synced from OPES CDMS Desktop',
              status: docItem.status,
              formData: docItem.formData,
              contentHash,
              editedByName: actor.name,
            });
          });

          accepted.push({uid: docItem.uid, versionNumber: 1, action: 'CREATED', verificationCode, contentHash});
        }
      } catch {
        conflicts.push({
          uid: docItem.uid,
          reason: 'Unable to save document during sync.',
          serverVersionNumber: 0,
          serverUpdatedAt: new Date().toISOString(),
        });
      }
    }

    if (accepted.length > 0) {
      await appendChainedAuditEvent({
        action: 'DESKTOP_SYNC_PUSH',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {
          deviceId: parsed.data.deviceId,
          acceptedCount: accepted.length,
          conflictCount: conflicts.length,
        },
      }).catch(() => {});
    }

    res.json({
      serverTime: new Date().toISOString(),
      syncEndpoint: DEFAULT_DESKTOP_SYNC_ENDPOINT,
      accepted,
      conflicts,
    });
  });

  // Authenticated delta sync PULL (opescdms.com -> Desktop), including forms explicitly shared on Web
  router.get('/api/v1/desktop/sync/pull', requireAuth, desktopSyncLimiter, withSeed, async (req: AuthRequest, res) => {
    const sinceRaw = String(req.query['since'] || '').trim();
    const parsedSince = sinceRaw ? new Date(sinceRaw) : null;
    const validSince = parsedSince && Number.isFinite(parsedSince.getTime()) ? parsedSince : null;
    const tenantId = getCurrentTenantId();

    try {
      const viewer = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const emailLower = viewer.email.trim().toLowerCase();
      const roleUpper = viewer.role.trim().toUpperCase();

      const aclRows = await db
        .select()
        .from(documentAcls)
        .where(
          and(
            eq(documentAcls.resourceType, 'DOCUMENT'),
            or(
              and(eq(documentAcls.granteeType, 'USER_EMAIL'), eq(documentAcls.granteeValue, emailLower)),
              and(eq(documentAcls.granteeType, 'ROLE'), eq(documentAcls.granteeValue, roleUpper)),
            ),
          ),
        )
        .orderBy(desc(documentAcls.createdAt))
        .limit(200);

      const now = Date.now();
      const grantByDocId = new Map<
        number,
        {permission: string; grantedByName: string; reason: string; expiresAt: string | null}
      >();
      const deniedIds = new Set<number>();
      for (const r of aclRows) {
        if (r.expiresAt && r.expiresAt.getTime() <= now) continue;
        if (r.permission === 'DENY') {
          deniedIds.add(r.resourceId);
          continue;
        }
        if (!grantByDocId.has(r.resourceId)) {
          grantByDocId.set(r.resourceId, {
            permission: r.permission,
            grantedByName: r.grantedByName,
            reason: r.reason,
            expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
          });
        }
      }
      const sharedDocIds = Array.from(grantByDocId.keys()).filter((id) => !deniedIds.has(id));

      const docCondition =
        tenantId !== null
          ? validSince
            ? and(eq(documentInstances.tenantId, tenantId), gt(documentInstances.updatedAt, validSince))
            : eq(documentInstances.tenantId, tenantId)
          : validSince
            ? gt(documentInstances.updatedAt, validSince)
            : undefined;

      const templateCondition = validSince
        ? and(eq(documentTemplates.status, 'ACTIVE'), gt(documentTemplates.updatedAt, validSince))
        : eq(documentTemplates.status, 'ACTIVE');

      const docSelect = {
        id: documentInstances.id,
        uid: documentInstances.uid,
        templateCode: documentInstances.templateCode,
        title: documentInstances.title,
        departmentCode: documentInstances.departmentCode,
        patientName: documentInstances.patientName,
        patientMrn: documentInstances.patientMrn,
        patientDob: documentInstances.patientDob,
        encounterNumber: documentInstances.encounterNumber,
        status: documentInstances.status,
        versionNumber: documentInstances.versionNumber,
        formData: documentInstances.formData,
        authorName: documentInstances.authorName,
        authorEmail: documentInstances.authorEmail,
        verificationCode: documentInstances.verificationCode,
        contentHash: documentInstances.contentHash,
        lockedAt: documentInstances.lockedAt,
        updatedAt: documentInstances.updatedAt,
      };

      const [opsSettings, tenantDocs, sharedDocs, updatedTemplates] = await Promise.all([
        getOpsSettings(),
        db
          .select(docSelect)
          .from(documentInstances)
          .where(docCondition)
          .orderBy(desc(documentInstances.updatedAt))
          .limit(100),
        sharedDocIds.length > 0
          ? db
              .select(docSelect)
              .from(documentInstances)
              .where(inArray(documentInstances.id, sharedDocIds))
              .orderBy(desc(documentInstances.updatedAt))
              .limit(100)
          : Promise.resolve([]),
        db
          .select({
            code: documentTemplates.code,
            title: documentTemplates.title,
            departmentCode: documentTemplates.departmentCode,
            documentType: documentTemplates.documentType,
            category: documentTemplates.category,
            currentVersion: documentTemplates.currentVersion,
            status: documentTemplates.status,
            description: documentTemplates.description,
            pageSize: documentTemplates.pageSize,
            orientation: documentTemplates.orientation,
            retentionYears: documentTemplates.retentionYears,
            requiresCosign: documentTemplates.requiresCosign,
            schemaJson: documentTemplates.schemaJson,
            updatedAt: documentTemplates.updatedAt,
          })
          .from(documentTemplates)
          .where(templateCondition)
          .orderBy(desc(documentTemplates.updatedAt))
          .limit(validSince ? 200 : 100),
      ]);

      const mergedMap = new Map<number, (typeof tenantDocs)[number]>();
      for (const d of tenantDocs) {
        if (deniedIds.has(d.id)) continue;
        if (opsSettings.restrictHrFinance) {
          const isAuthor = Boolean(d.authorEmail && d.authorEmail.trim().toLowerCase() === emailLower);
          if (!canAccessSensitiveDept(viewer.role, d.departmentCode, isAuthor) && !grantByDocId.has(d.id)) {
            continue;
          }
        }
        mergedMap.set(d.id, d);
      }
      for (const d of sharedDocs) {
        if (opsSettings.restrictHrFinance) {
          const isAuthor = Boolean(d.authorEmail && d.authorEmail.trim().toLowerCase() === emailLower);
          if (!canAccessSensitiveDept(viewer.role, d.departmentCode, isAuthor) && !grantByDocId.has(d.id)) {
            continue;
          }
        }
        mergedMap.set(d.id, d);
      }

      const enrichedDocs = Array.from(mergedMap.values())
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .map((d) => {
          const grant = grantByDocId.get(d.id);
          return {
            uid: d.uid,
            templateCode: d.templateCode,
            title: d.title,
            departmentCode: d.departmentCode,
            patientName: d.patientName,
            patientMrn: d.patientMrn,
            patientDob: d.patientDob,
            encounterNumber: d.encounterNumber,
            status: d.status,
            versionNumber: d.versionNumber,
            formData: d.formData,
            authorName: d.authorName,
            authorEmail: d.authorEmail,
            verificationCode: d.verificationCode,
            contentHash: d.contentHash,
            lockedAt: d.lockedAt ? d.lockedAt.toISOString() : null,
            isSharedWithMe: Boolean(grant),
            sharedByName: grant ? grant.grantedByName : '',
            sharedPermission: grant ? grant.permission : '',
            sharedReason: grant ? grant.reason : '',
            sharedExpiresAt: grant ? grant.expiresAt : null,
            updatedAt: d.updatedAt,
          };
        });

      res.json({
        serverTime: new Date().toISOString(),
        syncEndpoint: DEFAULT_DESKTOP_SYNC_ENDPOINT,
        since: validSince ? validSince.toISOString() : null,
        documents: enrichedDocs,
        sharedDocumentCount: enrichedDocs.filter((d) => d.isSharedWithMe).length,
        templates: updatedTemplates,
      });
    } catch {
      res.status(500).json({error: 'Unable to pull sync updates.'});
    }
  });

  // Hospital Online Onboarding (instant start online + optional 1-year or 7-day verification cert + LAN pairing key)
  router.post('/api/v1/desktop/onboard-hospital', onboardLimiter, async (req: AuthRequest, res) => {
    const parsed = hospitalOnboardSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid onboarding details.'});
      return;
    }
    try {
      const authenticatedAdmin = Boolean(req.user) && isAdminUser(req);
      const actor = req.user
        ? actorFromReq(req)
        : {name: parsed.data.adminName, email: parsed.data.adminEmail};
      const validityDays = authenticatedAdmin ? 365 : 7;
      const tenantId = req.user ? getCurrentTenantId() : null;

      // Generate a cryptographically random hospital LAN pairing secret (for offline same-network collaboration)
      const pairingCode = String(crypto.randomInt(100000, 999999));
      const lanClusterKey = crypto.randomBytes(16).toString('hex').toUpperCase();

      const issued = await issueDesktopLicense({
        organizationName: parsed.data.hospitalName,
        licensedToEmail: parsed.data.adminEmail,
        tenantId,
        maxSeats: parsed.data.estimatedWorkstations,
        deviceFingerprint: parsed.data.deviceFingerprint,
        validityDays,
        syncEndpoint: DEFAULT_DESKTOP_SYNC_ENDPOINT,
        features: parsed.data.enableLanCollaboration
          ? [
              'offline-templates',
              'offline-documents',
              'local-audit-chain',
              'pdf-print-export',
              'qr-verification',
              'online-sync',
              'lan-peer-collab',
            ]
          : [
              'offline-templates',
              'offline-documents',
              'local-audit-chain',
              'pdf-print-export',
              'qr-verification',
              'online-sync',
            ],
        issuedByEmail: actor.email,
      });

      await appendChainedAuditEvent({
        action: 'HOSPITAL_ONBOARDED',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {
          licenseId: issued.record.licenseId,
          hospitalName: parsed.data.hospitalName,
          facilityCategory: parsed.data.facilityCategory,
          country: parsed.data.country,
          estimatedWorkstations: parsed.data.estimatedWorkstations,
          verificationMode: authenticatedAdmin ? 'VERIFIED_ANNUAL' : 'TRIAL_7_DAY_SYNC_REQUIRED',
          lanEnabled: parsed.data.enableLanCollaboration,
        },
      }).catch(() => {});

      res.status(201).json({
        verificationMode: authenticatedAdmin ? 'VERIFIED_ANNUAL' : 'TRIAL_7_DAY_SYNC_REQUIRED',
        syncRequiredWithinDays: authenticatedAdmin ? 365 : 7,
        syncEndpoint: DEFAULT_DESKTOP_SYNC_ENDPOINT,
        hospital: {
          name: parsed.data.hospitalName,
          facilityCategory: parsed.data.facilityCategory,
          adminName: parsed.data.adminName,
          adminEmail: parsed.data.adminEmail,
          country: parsed.data.country,
          workstations: parsed.data.estimatedWorkstations,
        },
        lanCollaboration: {
          enabled: parsed.data.enableLanCollaboration,
          discoveryPort: 41234,
          syncPort: 47821,
          pairingCode,
          clusterKey: lanClusterKey,
          qrPayload: JSON.stringify({
            type: 'OPES-LAN-PAIR',
            hospital: parsed.data.hospitalName,
            port: 47821,
            pairingCode,
            syncEndpoint: DEFAULT_DESKTOP_SYNC_ENDPOINT,
          }),
        },
        license: {
          licenseId: issued.record.licenseId,
          validityDays,
          maxSeats: issued.record.maxSeats,
          expiresAt: issued.record.expiresAt,
        },
        certificate: issued.certificate,
      });
    } catch {
      res.status(500).json({error: 'Unable to complete hospital onboarding.'});
    }
  });

  // Authenticated 7-day offline check-in & account verification acknowledgment
  router.post('/api/v1/desktop/verify-sync', requireAuth, desktopSyncLimiter, async (req: AuthRequest, res) => {
    const parsed = verifySyncSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid verification sync payload.'});
      return;
    }
    const actor = actorFromReq(req);
    const verifiedAt = new Date().toISOString();
    const nextCheckInAt = new Date(Date.now() + 7 * 86_400_000).toISOString();

    await appendChainedAuditEvent({
      action: 'DESKTOP_ACCOUNT_VERIFIED_SYNC',
      actorName: actor.name,
      actorEmail: actor.email,
      details: {
        licenseId: parsed.data.licenseId || 'UNLINKED',
        deviceId: parsed.data.deviceId,
        offlineDaysUsed: parsed.data.offlineDaysUsed,
        pendingDocumentCount: parsed.data.pendingDocumentCount,
      },
    }).catch(() => {});

    res.json({
      verified: true,
      accountEmail: actor.email,
      accountName: actor.name,
      syncEndpoint: DEFAULT_DESKTOP_SYNC_ENDPOINT,
      verifiedAt,
      nextCheckInDueAt: nextCheckInAt,
      message: 'Account verified and offline sync window reset for 7 days.',
    });
  });

  // ===========================================================================
  // DESKTOP FLEET GOVERNANCE & REMOTE WORKSTATION ACCESS CONTROL
  // ===========================================================================
  const fleetHeartbeatSchema = z.object({
    workstationId: z.string().trim().min(4).max(128),
    hostname: z.string().trim().min(1).max(160).optional().default('Desktop Workstation'),
    osPlatform: z.string().trim().max(40).optional().default('win32'),
    osRelease: z.string().trim().max(80).optional().default(''),
    appVersion: z.string().trim().max(32).optional().default(DESKTOP_APP_VERSION),
    lastUserName: z.string().trim().max(120).optional().default(''),
    lastUserRole: z.string().trim().max(64).optional().default(''),
    lanHubActive: z.boolean().optional().default(false),
    connectedPeersCount: z.number().int().min(0).max(500).optional().default(0),
    brandingVersionApplied: z.string().trim().max(80).optional().default(''),
    ackCommandNonce: z.string().trim().max(80).optional().default(''),
  });

  const fleetActionSchema = z.object({
    action: z.enum([
      'APPROVE',
      'LOCK',
      'SUSPEND',
      'REVOKE',
      'FORCE_LOGOUT',
      'WIPE_LOCAL_DATA',
      'PUSH_BRANDING',
      'DELETE',
    ]),
    reason: z.string().trim().max(300).optional().default(''),
  });

  const fleetPolicySchema = z.object({
    allowedDepartments: z.array(z.string().trim().min(1).max(24)).max(64).optional().default([]),
    canPrint: z.boolean().optional().default(true),
    canExportPdf: z.boolean().optional().default(true),
    canUseStudio: z.boolean().optional().default(true),
    canUseLan: z.boolean().optional().default(true),
    canSignUpStaff: z.boolean().optional().default(true),
    offlineMaxDays: z.number().int().min(1).max(365).optional().default(7),
  });

  const safeImageOrAssetUrl = z
    .string()
    .max(2_800_000)
    .refine(
      (v) =>
        v === '' ||
        v.startsWith('/assets/') ||
        /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(v),
      'Image must be a valid PNG, JPEG, WebP, or SVG data URL.',
    );

  const desktopBrandingPatchSchema = z.object({
    hospitalName: z.string().trim().min(2).max(160).optional(),
    tagline: z.string().trim().max(200).optional(),
    address: z.string().trim().max(300).optional(),
    phone: z.string().trim().max(80).optional(),
    emergencyPhone: z.string().trim().max(80).optional(),
    email: z.string().trim().max(160).optional(),
    website: z.string().trim().max(160).optional(),
    licenseNumber: z.string().trim().max(120).optional(),
    authorizationNumber: z.string().trim().max(120).optional(),
    regionalDelegation: z.string().trim().max(160).optional(),
    healthDistrict: z.string().trim().max(160).optional(),
    healthArea: z.string().trim().max(160).optional(),
    facilityCategory: z.string().trim().max(120).optional(),
    facilityStatus: z.string().trim().max(120).optional(),
    primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    logoDataUrl: safeImageOrAssetUrl.optional(),
    watermarkDataUrl: safeImageOrAssetUrl.optional(),
    watermarkEnabled: z.boolean().optional(),
    watermarkOpacity: z.number().int().min(1).max(25).optional(),
    signatureDataUrl: safeImageOrAssetUrl.optional(),
    signatureName: z.string().trim().max(140).optional(),
    signatureTitle: z.string().trim().max(140).optional(),
    stampDataUrl: safeImageOrAssetUrl.optional(),
    certificateLogoDataUrl: safeImageOrAssetUrl.optional(),
    headerLayout: z.enum(['CLASSIC', 'CENTERED', 'MINIMAL']).optional(),
    defaultPaperSize: z.enum(['A4', 'A5', 'A6', 'THERMAL_80', 'THERMAL_58', 'LONG_3X', 'LONG_4X']).optional(),
    footerDisclaimer: z.string().trim().max(400).optional(),
  });

  function canAdminAccessWorkstation(
    rowTenantId: number | null,
    callerTenantId: number | null,
    isPrimaryTenant: boolean,
  ): boolean {
    if (callerTenantId === null) return true;
    if (rowTenantId === null) return isPrimaryTenant;
    return rowTenantId === callerTenantId;
  }

  // Workstation heartbeat: registers installed machine, acknowledges completed commands, returns live policy + hospital branding
  router.post('/api/v1/desktop/fleet/heartbeat', requireAuth, desktopSyncLimiter, async (req: AuthRequest, res) => {
    const parsed = fleetHeartbeatSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid workstation heartbeat.'});
      return;
    }

    try {
      const actor = actorFromReq(req);
      const tenantId = getCurrentTenantId();
      const scope = getCurrentTenantScope();
      const now = new Date();
      const clientIp =
        String(req.headers['x-forwarded-for'] || '')
          .split(',')[0]
          ?.trim() ||
        req.socket.remoteAddress ||
        '';

      const [existing] = await db
        .select()
        .from(desktopWorkstations)
        .where(eq(desktopWorkstations.workstationId, parsed.data.workstationId))
        .limit(1);

      let workstation = existing;
      if (!workstation) {
        const [opsRow] = await db.select().from(opsSettings).where(eq(opsSettings.slug, 'default')).limit(1);
        const requireApproval = Boolean(opsRow?.requireDesktopApproval);
        const initialStatus = requireApproval ? 'PENDING_APPROVAL' : 'APPROVED';
        const [inserted] = await db
          .insert(desktopWorkstations)
          .values({
            workstationId: parsed.data.workstationId,
            tenantId,
            hospitalSlug: tenantId ? `tenant-${tenantId}` : 'default',
            hostname: parsed.data.hostname,
            osPlatform: parsed.data.osPlatform,
            osRelease: parsed.data.osRelease,
            appVersion: parsed.data.appVersion,
            lastUserEmail: actor.email,
            lastUserName: parsed.data.lastUserName || actor.name,
            lastUserRole: parsed.data.lastUserRole || String(req.user?.['role'] || ''),
            lastIp: clientIp.slice(0, 64),
            lanHubActive: parsed.data.lanHubActive,
            connectedPeersCount: parsed.data.connectedPeersCount,
            approvalStatus: initialStatus,
            statusReason: requireApproval
              ? 'New workstation awaiting hospital administrator approval on the Web console.'
              : '',
            policyJson: DEFAULT_DESKTOP_WORKSTATION_POLICY,
            brandingVersionApplied: parsed.data.brandingVersionApplied,
            lastHeartbeatAt: now,
            approvedBy: requireApproval ? '' : 'auto-policy',
            approvedAt: requireApproval ? null : now,
            updatedAt: now,
          })
          .returning();
        workstation = inserted;

        await appendChainedAuditEvent({
          action: 'DESKTOP_WORKSTATION_REGISTERED',
          actorName: actor.name,
          actorEmail: actor.email,
          details: {
            workstationId: workstation.workstationId,
            hostname: workstation.hostname,
            osPlatform: workstation.osPlatform,
            appVersion: workstation.appVersion,
            initialStatus,
          },
        }).catch(() => {});
      } else {
        if (!canAdminAccessWorkstation(workstation.tenantId, tenantId, Boolean(scope?.isPrimaryTenant ?? true))) {
          res.status(403).json({error: 'Workstation belongs to another hospital tenant.'});
          return;
        }
        const ackMatched =
          Boolean(parsed.data.ackCommandNonce) &&
          parsed.data.ackCommandNonce === workstation.commandNonce &&
          workstation.pendingCommand !== 'NONE';

        const [updated] = await db
          .update(desktopWorkstations)
          .set({
            hostname: parsed.data.hostname,
            osPlatform: parsed.data.osPlatform,
            osRelease: parsed.data.osRelease,
            appVersion: parsed.data.appVersion,
            lastUserEmail: actor.email,
            lastUserName: parsed.data.lastUserName || actor.name,
            lastUserRole: parsed.data.lastUserRole || String(req.user?.['role'] || ''),
            lastIp: clientIp.slice(0, 64),
            lanHubActive: parsed.data.lanHubActive,
            connectedPeersCount: parsed.data.connectedPeersCount,
            brandingVersionApplied: parsed.data.brandingVersionApplied || workstation.brandingVersionApplied,
            pendingCommand: ackMatched ? 'NONE' : workstation.pendingCommand,
            lastCommandAckNonce: ackMatched ? parsed.data.ackCommandNonce : workstation.lastCommandAckNonce,
            lastHeartbeatAt: now,
            updatedAt: now,
          })
          .where(eq(desktopWorkstations.id, workstation.id))
          .returning();
        workstation = updated;

        if (ackMatched) {
          await appendChainedAuditEvent({
            action: 'DESKTOP_WORKSTATION_COMMAND_ACK',
            actorName: actor.name,
            actorEmail: actor.email,
            details: {
              workstationId: workstation.workstationId,
              hostname: workstation.hostname,
              acknowledgedCommand: existing.pendingCommand,
              nonce: parsed.data.ackCommandNonce,
            },
          }).catch(() => {});
        }
      }

      const branding = await getHospitalBranding(tenantId);
      res.json({
        serverTime: now.toISOString(),
        workstationId: workstation.workstationId,
        approvalStatus: workstation.approvalStatus,
        statusReason: workstation.statusReason,
        policy: workstation.policyJson || DEFAULT_DESKTOP_WORKSTATION_POLICY,
        pendingCommand: workstation.pendingCommand,
        commandNonce: workstation.commandNonce,
        branding,
      });
    } catch {
      res.status(500).json({error: 'Unable to process desktop workstation heartbeat.'});
    }
  });

  // Web Admin Fleet Console: list all installed desktop workstations for this hospital
  router.get('/api/v1/desktop/fleet/workstations', requireAuth, async (req: AuthRequest, res) => {
    if (!isAdminUser(req)) {
      res.status(403).json({error: 'Administrator privileges required to view installed workstations.'});
      return;
    }
    try {
      const tenantId = getCurrentTenantId();
      const scope = getCurrentTenantScope();
      const isPrimary = Boolean(scope?.isPrimaryTenant ?? true);
      const allRows = await db
        .select()
        .from(desktopWorkstations)
        .orderBy(desc(desktopWorkstations.lastHeartbeatAt))
        .limit(500);

      const scopedRows = allRows.filter((row) => canAdminAccessWorkstation(row.tenantId, tenantId, isPrimary));
      const [opsRow] = await db.select().from(opsSettings).where(eq(opsSettings.slug, 'default')).limit(1);
      const nowMs = Date.now();

      const workstations = scopedRows.map((w) => {
        const lastMs = w.lastHeartbeatAt ? new Date(w.lastHeartbeatAt).getTime() : 0;
        const isOnline = nowMs - lastMs <= 10 * 60_000;
        return {
          id: w.id,
          workstationId: w.workstationId,
          hostname: w.hostname,
          osPlatform: w.osPlatform,
          osRelease: w.osRelease,
          appVersion: w.appVersion,
          lastUserEmail: w.lastUserEmail,
          lastUserName: w.lastUserName,
          lastUserRole: w.lastUserRole,
          lastIp: w.lastIp,
          lanHubActive: w.lanHubActive,
          connectedPeersCount: w.connectedPeersCount,
          approvalStatus: w.approvalStatus,
          statusReason: w.statusReason,
          policy: w.policyJson || DEFAULT_DESKTOP_WORKSTATION_POLICY,
          pendingCommand: w.pendingCommand,
          brandingVersionApplied: w.brandingVersionApplied,
          isOnline,
          lastHeartbeatAt: w.lastHeartbeatAt,
          approvedBy: w.approvedBy,
          approvedAt: w.approvedAt,
          createdAt: w.createdAt,
        };
      });

      res.json({
        requireDesktopApproval: Boolean(opsRow?.requireDesktopApproval),
        summary: {
          total: workstations.length,
          online: workstations.filter((w) => w.isOnline).length,
          approved: workstations.filter((w) => w.approvalStatus === 'APPROVED').length,
          pendingApproval: workstations.filter((w) => w.approvalStatus === 'PENDING_APPROVAL').length,
          restricted: workstations.filter((w) =>
            ['LOCKED', 'SUSPENDED', 'REVOKED'].includes(w.approvalStatus),
          ).length,
        },
        workstations,
      });
    } catch {
      res.status(500).json({error: 'Unable to load installed desktop workstations.'});
    }
  });

  // Web Admin Fleet Console: toggle global requirement for new-install approval
  router.patch('/api/v1/desktop/fleet/settings', requireAuth, async (req: AuthRequest, res) => {
    if (!isAdminUser(req)) {
      res.status(403).json({error: 'Administrator privileges required.'});
      return;
    }
    const parsed = z.object({requireDesktopApproval: z.boolean()}).safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({error: 'Invalid fleet settings payload.'});
      return;
    }
    try {
      const actor = actorFromReq(req);
      const [row] = await db
        .insert(opsSettings)
        .values({
          slug: 'default',
          requireDesktopApproval: parsed.data.requireDesktopApproval,
          updatedByEmail: actor.email,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: opsSettings.slug,
          set: {
            requireDesktopApproval: parsed.data.requireDesktopApproval,
            updatedByEmail: actor.email,
            updatedAt: new Date(),
          },
        })
        .returning();

      await appendChainedAuditEvent({
        action: 'DESKTOP_FLEET_SETTINGS_UPDATED',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {requireDesktopApproval: row.requireDesktopApproval},
      }).catch(() => {});

      res.json({requireDesktopApproval: row.requireDesktopApproval});
    } catch {
      res.status(500).json({error: 'Unable to update desktop fleet approval settings.'});
    }
  });

  // Web Admin Fleet Console: approve / lock / suspend / revoke / force-logout / remote-wipe / push-branding / delete
  router.post(
    '/api/v1/desktop/fleet/workstations/:workstationId/action',
    requireAuth,
    async (req: AuthRequest, res) => {
      if (!isAdminUser(req)) {
        res.status(403).json({error: 'Administrator privileges required.'});
        return;
      }
      const parsed = fleetActionSchema.safeParse(req.body || {});
      if (!parsed.success) {
        res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid workstation action.'});
        return;
      }
      const workstationId = String(req.params['workstationId'] || '').trim();
      if (!workstationId) {
        res.status(400).json({error: 'Workstation ID is required.'});
        return;
      }

      try {
        const actor = actorFromReq(req);
        const tenantId = getCurrentTenantId();
        const scope = getCurrentTenantScope();
        const [existing] = await db
          .select()
          .from(desktopWorkstations)
          .where(eq(desktopWorkstations.workstationId, workstationId))
          .limit(1);

        if (!existing) {
          res.status(404).json({error: 'Desktop workstation not found.'});
          return;
        }
        if (!canAdminAccessWorkstation(existing.tenantId, tenantId, Boolean(scope?.isPrimaryTenant ?? true))) {
          res.status(403).json({error: 'Cannot manage a workstation belonging to another hospital tenant.'});
          return;
        }

        const now = new Date();
        const nonce = crypto.randomBytes(12).toString('hex');
        const {action, reason} = parsed.data;

        if (action === 'DELETE') {
          await db.delete(desktopWorkstations).where(eq(desktopWorkstations.id, existing.id));
          await appendChainedAuditEvent({
            action: 'DESKTOP_WORKSTATION_DELETED',
            actorName: actor.name,
            actorEmail: actor.email,
            details: {workstationId: existing.workstationId, hostname: existing.hostname, reason},
          }).catch(() => {});
          res.json({deleted: true, workstationId: existing.workstationId});
          return;
        }

        const patch: Partial<typeof desktopWorkstations.$inferInsert> = {
          updatedAt: now,
        };

        if (action === 'APPROVE') {
          patch.approvalStatus = 'APPROVED';
          patch.statusReason = '';
          patch.approvedBy = actor.email;
          patch.approvedAt = now;
          patch.pendingCommand = 'FORCE_SYNC_BRANDING';
          patch.commandNonce = nonce;
        } else if (action === 'LOCK') {
          patch.approvalStatus = 'LOCKED';
          patch.statusReason = reason || `Locked remotely by ${actor.name} (${actor.email}).`;
          patch.pendingCommand = 'LOCK_NOW';
          patch.commandNonce = nonce;
        } else if (action === 'SUSPEND') {
          patch.approvalStatus = 'SUSPENDED';
          patch.statusReason = reason || `Suspended by ${actor.name} (${actor.email}).`;
          patch.pendingCommand = 'LOCK_NOW';
          patch.commandNonce = nonce;
        } else if (action === 'REVOKE') {
          patch.approvalStatus = 'REVOKED';
          patch.statusReason = reason || `Access permanently revoked by ${actor.name} (${actor.email}).`;
          patch.pendingCommand = 'FORCE_LOGOUT';
          patch.commandNonce = nonce;
        } else if (action === 'FORCE_LOGOUT') {
          patch.pendingCommand = 'FORCE_LOGOUT';
          patch.commandNonce = nonce;
        } else if (action === 'WIPE_LOCAL_DATA') {
          patch.approvalStatus = 'REVOKED';
          patch.statusReason = reason || `Remote offline data wipe triggered by ${actor.name} (${actor.email}).`;
          patch.pendingCommand = 'WIPE_LOCAL_DATA';
          patch.commandNonce = nonce;
        } else if (action === 'PUSH_BRANDING') {
          patch.pendingCommand = 'FORCE_SYNC_BRANDING';
          patch.commandNonce = nonce;
        }

        const [updated] = await db
          .update(desktopWorkstations)
          .set(patch)
          .where(eq(desktopWorkstations.id, existing.id))
          .returning();

        await appendChainedAuditEvent({
          action: `DESKTOP_WORKSTATION_${action}`,
          actorName: actor.name,
          actorEmail: actor.email,
          details: {
            workstationId: updated.workstationId,
            hostname: updated.hostname,
            approvalStatus: updated.approvalStatus,
            pendingCommand: updated.pendingCommand,
            reason,
          },
        }).catch(() => {});

        res.json({
          workstation: updated,
          message: `Action ${action} queued for ${updated.hostname}.`,
        });
      } catch {
        res.status(500).json({error: 'Unable to execute workstation control action.'});
      }
    },
  );

  // Web Admin Fleet Console: update per-workstation department, printing, export, Studio & LAN policy
  router.put(
    '/api/v1/desktop/fleet/workstations/:workstationId/policy',
    requireAuth,
    async (req: AuthRequest, res) => {
      if (!isAdminUser(req)) {
        res.status(403).json({error: 'Administrator privileges required.'});
        return;
      }
      const parsed = fleetPolicySchema.safeParse(req.body || {});
      if (!parsed.success) {
        res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid workstation policy.'});
        return;
      }
      const workstationId = String(req.params['workstationId'] || '').trim();
      try {
        const actor = actorFromReq(req);
        const tenantId = getCurrentTenantId();
        const scope = getCurrentTenantScope();
        const [existing] = await db
          .select()
          .from(desktopWorkstations)
          .where(eq(desktopWorkstations.workstationId, workstationId))
          .limit(1);

        if (!existing) {
          res.status(404).json({error: 'Desktop workstation not found.'});
          return;
        }
        if (!canAdminAccessWorkstation(existing.tenantId, tenantId, Boolean(scope?.isPrimaryTenant ?? true))) {
          res.status(403).json({error: 'Cannot manage a workstation belonging to another hospital tenant.'});
          return;
        }

        const nextPolicy: DesktopWorkstationPolicy = {
          allowedDepartments: parsed.data.allowedDepartments.map((d) => d.toUpperCase()),
          canPrint: parsed.data.canPrint,
          canExportPdf: parsed.data.canExportPdf,
          canUseStudio: parsed.data.canUseStudio,
          canUseLan: parsed.data.canUseLan,
          canSignUpStaff: parsed.data.canSignUpStaff,
          offlineMaxDays: parsed.data.offlineMaxDays,
        };
        const nonce = crypto.randomBytes(12).toString('hex');

        const [updated] = await db
          .update(desktopWorkstations)
          .set({
            policyJson: nextPolicy,
            pendingCommand: existing.pendingCommand === 'NONE' ? 'FORCE_SYNC_BRANDING' : existing.pendingCommand,
            commandNonce: existing.pendingCommand === 'NONE' ? nonce : existing.commandNonce,
            updatedAt: new Date(),
          })
          .where(eq(desktopWorkstations.id, existing.id))
          .returning();

        await appendChainedAuditEvent({
          action: 'DESKTOP_WORKSTATION_POLICY_UPDATED',
          actorName: actor.name,
          actorEmail: actor.email,
          details: {
            workstationId: updated.workstationId,
            hostname: updated.hostname,
            policy: nextPolicy,
          },
        }).catch(() => {});

        res.json({workstation: updated, policy: nextPolicy});
      } catch {
        res.status(500).json({error: 'Unable to save workstation policy.'});
      }
    },
  );

  // Web Admin Fleet Console: push latest hospital branding & policies to all approved workstations
  router.post('/api/v1/desktop/fleet/push-branding-all', requireAuth, async (req: AuthRequest, res) => {
    if (!isAdminUser(req)) {
      res.status(403).json({error: 'Administrator privileges required.'});
      return;
    }
    try {
      const actor = actorFromReq(req);
      const tenantId = getCurrentTenantId();
      const scope = getCurrentTenantScope();
      const isPrimary = Boolean(scope?.isPrimaryTenant ?? true);
      const rows = await db.select().from(desktopWorkstations);
      const targets = rows.filter(
        (r) => canAdminAccessWorkstation(r.tenantId, tenantId, isPrimary) && r.approvalStatus === 'APPROVED',
      );
      const nonce = crypto.randomBytes(12).toString('hex');
      const now = new Date();
      for (const target of targets) {
        if (target.pendingCommand === 'NONE' || target.pendingCommand === 'FORCE_SYNC_BRANDING') {
          await db
            .update(desktopWorkstations)
            .set({pendingCommand: 'FORCE_SYNC_BRANDING', commandNonce: nonce, updatedAt: now})
            .where(eq(desktopWorkstations.id, target.id));
        }
      }
      await appendChainedAuditEvent({
        action: 'DESKTOP_FLEET_BRANDING_PUSHED',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {targetCount: targets.length, nonce},
      }).catch(() => {});

      res.json({
        pushedCount: targets.length,
        nonce,
        message: `Queued hospital branding and policy push to ${targets.length} active workstation(s).`,
      });
    } catch {
      res.status(500).json({error: 'Unable to push branding across desktop fleet.'});
    }
  });

  // Bidirectional Hospital Branding Sync for Desktop Branding Studio
  router.get('/api/v1/desktop/branding', requireAuth, desktopSyncLimiter, async (_req: AuthRequest, res) => {
    try {
      const tenantId = getCurrentTenantId();
      const branding = await getHospitalBranding(tenantId);
      res.json({branding, syncedAt: new Date().toISOString()});
    } catch {
      res.status(500).json({error: 'Unable to load hospital branding.'});
    }
  });

  router.put('/api/v1/desktop/branding', requireAuth, desktopSyncLimiter, async (req: AuthRequest, res) => {
    const role = String(req.user?.['role'] || '').toUpperCase();
    const canEdit = isAdminUser(req) || ['EXECUTIVE', 'DIRECTOR', 'MEDICAL_DIRECTOR', 'CMO'].includes(role);
    if (!canEdit) {
      res.status(403).json({error: 'Administrator or Director privileges required to update hospital branding.'});
      return;
    }
    const parsed = desktopBrandingPatchSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid hospital branding payload.'});
      return;
    }
    try {
      const actor = actorFromReq(req);
      const tenantId = getCurrentTenantId();
      const current = await getHospitalBranding(tenantId);
      const merged = {...current, ...parsed.data};
      const updated = await updateHospitalBranding(merged, tenantId);

      await appendChainedAuditEvent({
        action: 'DESKTOP_BRANDING_UPDATED',
        actorName: actor.name,
        actorEmail: actor.email,
        details: {
          hospitalName: updated.hospitalName,
          primaryColor: updated.primaryColor,
          accentColor: updated.accentColor,
          headerLayout: updated.headerLayout,
        },
      }).catch(() => {});

      res.json({branding: updated, syncedAt: new Date().toISOString()});
    } catch {
      res.status(500).json({error: 'Unable to save hospital branding.'});
    }
  });

  return router;
}
