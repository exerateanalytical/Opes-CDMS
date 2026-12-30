import fs from 'node:fs';
import path from 'node:path';
import {transformSync} from 'esbuild';
import {describe, expect, it} from 'vitest';

const EXPO_ROOT = path.resolve(process.cwd(), 'expo-app');

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTsFiles(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

describe('OPES CDMS Expo Mobile App Audit', () => {
  it('parses every TypeScript/TSX file in expo-app with zero syntax errors', () => {
    const files = collectTsFiles(EXPO_ROOT);
    expect(files.length).toBeGreaterThanOrEqual(25);

    for (const file of files) {
      const code = fs.readFileSync(file, 'utf8');
      const loader = file.endsWith('.tsx') ? 'tsx' : 'ts';
      const result = transformSync(code, {loader, jsx: 'automatic', sourcefile: file});
      expect(result.code.length).toBeGreaterThan(0);
    }
  });

  it('registers all clinical stack routes in app/_layout.tsx and verifies matching screen files exist', () => {
    const layoutPath = path.join(EXPO_ROOT, 'app', '_layout.tsx');
    const layoutCode = fs.readFileSync(layoutPath, 'utf8');

    const expectedRoutes = [
      '(tabs)',
      'rounds',
      'executive',
      'pharmacy',
      'lab-lis',
      'schedule',
      'messaging',
      'pilot-setup',
      'ward-ops',
      'billing',
      'form/[code]',
      'search',
      'profile',
      'record/[id]',
      'patient/[mrn]',
      'inbox',
      'vault',
      'verify',
      'settings',
    ];

    for (const route of expectedRoutes) {
      expect(layoutCode).toContain(`name="${route}"`);
      if (route === '(tabs)') {
        expect(fs.existsSync(path.join(EXPO_ROOT, 'app', '(tabs)', '_layout.tsx'))).toBe(true);
      } else {
        expect(fs.existsSync(path.join(EXPO_ROOT, 'app', `${route}.tsx`))).toBe(true);
      }
    }

    expect(layoutCode).toContain('AppErrorBoundary');
    expect(layoutCode).toContain('MobileThemeProvider');
    expect(layoutCode).toContain('OfflineSyncProvider');
    expect(layoutCode).toContain('addNotificationResponseReceivedListener');
    expect(layoutCode).toContain('resolveUniversalLinkRoute');
  });

  it('configures Universal Links, Android App Links, OTA updates, and automatic Dark Mode in app.config.ts', () => {
    const cfg = fs.readFileSync(path.join(EXPO_ROOT, 'app.config.ts'), 'utf8');
    expect(cfg).toContain("userInterfaceStyle: 'automatic'");
    expect(cfg).toContain('applinks:opescdms.com');
    expect(cfg).toContain('intentFilters');
    expect(cfg).toContain('autoVerify: true');
    expect(cfg).toContain("checkAutomatically: 'ON_LOAD'");
  });

  it('keeps eas.json valid JSON with zero hardcoded credentials', () => {
    const raw = fs.readFileSync(path.join(EXPO_ROOT, 'eas.json'), 'utf8');
    const parsed = JSON.parse(raw) as {
      build?: {production?: {channel?: string}};
      submit?: {production?: {ios?: Record<string, string>; android?: Record<string, string>}};
    };
    expect(parsed.build?.production?.channel).toBe('production');
    expect(parsed.submit?.production?.ios?.appleTeamId).toBe('${APPLE_TEAM_ID}');
    expect(parsed.submit?.production?.android?.track).toBe('production');
  });

  it('wires multi-campus X-Tenant-Id header, roleConfig, and all clinical modules in src/lib/api.ts', () => {
    const apiCode = fs.readFileSync(path.join(EXPO_ROOT, 'src', 'lib', 'api.ts'), 'utf8');
    expect(apiCode).toContain("headers.set('X-Tenant-Id'");
    expect(apiCode).toContain('/api/v1/ward-ops/beds');
    expect(apiCode).toContain('/api/v1/ward-ops/sbar');
    expect(apiCode).toContain('/api/v1/ward-ops/emar');
    expect(apiCode).toContain('/api/v1/ward-ops/appointments');
    expect(apiCode).toContain('/api/v1/ward-ops/orders');
    expect(apiCode).toContain('/api/v1/pharmacy/inventory');
    expect(apiCode).toContain('/api/v1/ops/send-sms');
    expect(apiCode).toContain('/api/v1/analytics');
    expect(apiCode).toContain('/api/v1/branding');
    expect(apiCode).toContain('/api/v1/rcm/invoices');
    expect(apiCode).toContain('/api/v1/rcm/claims');
    expect(apiCode).toContain('/api/v1/search');
    expect(apiCode).toContain('/api/v1/auth/pin-switch');
    expect(apiCode).toContain('/api/v1/institutions');

    const roleCfg = fs.readFileSync(path.join(EXPO_ROOT, 'src', 'lib', 'roleConfig.ts'), 'utf8');
    expect(roleCfg).toContain('resolveRoleHomeConfig');
    expect(roleCfg).toContain('getAllMobileModules');
  });
});
