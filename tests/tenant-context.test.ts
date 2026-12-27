/**
 * @module tests/tenant-context.test
 *
 * Unit tests verifying shared-database multi-tenant SaaS isolation invariants:
 * - Concurrent `AsyncLocalStorage` tenant context separation
 * - Strict campus record boundary enforcement
 * - Legacy primary-campus (`null`) record isolation from secondary isolated hospitals
 * - PostgreSQL Row-Level Security (RLS) policy SQL generation
 */
import {describe, expect, it} from 'vitest';
import {
  assertTenantRecordAccess,
  buildPostgresRlsMigrationSql,
  evaluateTenantRecordAccess,
  getCurrentTenantId,
  runWithTenantScope,
  type TenantScope,
} from '../src/server/tenant-context.ts';

const hospitalAScope: TenantScope = {
  tenantId: 1,
  isPrimaryTenant: true,
  actorRole: 'PHYSICIAN',
  actorEmail: 'doc-a@hospital-a.org',
  canSwitchTenants: false,
  isolationMode: 'STRICT_CAMPUS',
};

const hospitalBScope: TenantScope = {
  tenantId: 2,
  isPrimaryTenant: false,
  actorRole: 'PHYSICIAN',
  actorEmail: 'doc-b@hospital-b.org',
  canSwitchTenants: false,
  isolationMode: 'STRICT_CAMPUS',
};

describe('Multi-tenant SaaS isolation context', () => {
  it('isolates AsyncLocalStorage tenant scopes across concurrent async flows', async () => {
    const [resA, resB] = await Promise.all([
      runWithTenantScope(hospitalAScope, async () => {
        await new Promise((r) => setTimeout(r, 15));
        return getCurrentTenantId();
      }),
      runWithTenantScope(hospitalBScope, async () => {
        await new Promise((r) => setTimeout(r, 5));
        return getCurrentTenantId();
      }),
    ]);
    expect(resA).toBe(1);
    expect(resB).toBe(2);
    expect(getCurrentTenantId()).toBeNull();
  });

  it('permits same-campus access and blocks cross-campus access', () => {
    expect(evaluateTenantRecordAccess(1, hospitalAScope).allowed).toBe(true);
    expect(evaluateTenantRecordAccess(2, hospitalBScope).allowed).toBe(true);

    const cross = evaluateTenantRecordAccess(2, hospitalAScope);
    expect(cross.allowed).toBe(false);
    expect(cross.reason).toContain('TENANT_ISOLATION_VIOLATION');

    expect(() => assertTenantRecordAccess(1, hospitalBScope)).toThrow(
      /TENANT_ISOLATION_VIOLATION/,
    );
  });

  it('hides unscoped legacy primary records from isolated secondary campuses', () => {
    expect(evaluateTenantRecordAccess(null, hospitalAScope).allowed).toBe(true);
    expect(evaluateTenantRecordAccess(null, hospitalBScope).allowed).toBe(false);
  });

  it('allows shared patient lookups only when isolationMode is SHARED_PATIENTS', () => {
    const sharedScope: TenantScope = {...hospitalBScope, isolationMode: 'SHARED_PATIENTS'};
    expect(
      evaluateTenantRecordAccess(1, sharedScope, {isPatientRecord: true}).allowed,
    ).toBe(true);
    expect(
      evaluateTenantRecordAccess(1, sharedScope, {isPatientRecord: false}).allowed,
    ).toBe(false);
  });

  it('generates PostgreSQL Row-Level Security policies for all core tenant tables', () => {
    const sql = buildPostgresRlsMigrationSql();
    for (const table of [
      'patients',
      'document_instances',
      'vault_files',
      'intake_sessions',
      'intake_submissions',
      'payment_transactions',
    ]) {
      expect(sql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
      expect(sql).toContain(`opes_tenant_isolation_${table}`);
    }
  });
});
