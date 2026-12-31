/**
 * @module server/tenant-context
 *
 * Multi-tenant SaaS isolation layer for OPES CDMS.
 *
 * Provides:
 * 1. Request-scoped `AsyncLocalStorage<TenantScope>` propagation so every repository
 *    and route handler can inspect the verified tenant context without prop-drilling.
 * 2. Express middleware (`attachTenantScope`) that resolves the caller's authoritative
 *    hospital campus (`users.defaultTenantId`) from PostgreSQL and rejects unauthorized
 *    `X-Tenant-Id` header spoofing with HTTP `403 TENANT_ISOLATION_VIOLATION`.
 * 3. Deterministic record-level boundary checks (`assertTenantRecordAccess`) respecting
 *    `platformSettings.campusIsolationMode` (`STRICT_CAMPUS` | `SHARED_PATIENTS` | `INTAKE_ONLY`).
 * 4. An idempotent PostgreSQL Row-Level Security (RLS) policy generator for shared-database
 *    multi-tenant SaaS clusters.
 */
import {AsyncLocalStorage} from 'node:async_hooks';
import {eq} from 'drizzle-orm';
import type {NextFunction, Response} from 'express';
import {db} from '../db/index.ts';
import {tenants, users} from '../db/schema.ts';
import type {AuthRequest} from '../middleware/auth.ts';
import {isAdminRole} from '../shared/permissions.ts';
import {logger} from './logger.ts';

export type CampusIsolationMode = 'STRICT_CAMPUS' | 'SHARED_PATIENTS' | 'INTAKE_ONLY';

/**
 * Verified tenant scope attached to an authenticated HTTP request.
 */
export interface TenantScope {
  /** Authoritative hospital tenant ID (`tenants.id`), or `null` when unscoped in single-campus mode. */
  tenantId: number | null;
  /** Whether the resolved tenant is the platform's primary seeded hospital campus. */
  isPrimaryTenant: boolean;
  /** Authenticated staff user's database role (`ADMIN`, `EXECUTIVE`, `PHYSICIAN`, etc.). */
  actorRole: string;
  /** Lowercased authenticated staff email. */
  actorEmail: string;
  /** Whether the actor is allowed to view/switch across hospital campuses (`ADMIN` or `EXECUTIVE`). */
  canSwitchTenants: boolean;
  /** Active platform isolation mode (`STRICT_CAMPUS` by default). */
  isolationMode: CampusIsolationMode;
}

const tenantStorage = new AsyncLocalStorage<TenantScope>();

let cachedPrimaryTenant: {id: number | null; expiresAt: number} | null = null;

/**
 * Looks up the primary hospital tenant ID (`tenants.isPrimary = true`) with a short
 * 30-second in-memory cache to avoid redundant DB round-trips per API request.
 */
export async function getPrimaryTenantId(): Promise<number | null> {
  const now = Date.now();
  if (cachedPrimaryTenant && cachedPrimaryTenant.expiresAt > now) {
    return cachedPrimaryTenant.id;
  }
  try {
    const [row] = await db
      .select({id: tenants.id})
      .from(tenants)
      .where(eq(tenants.isPrimary, true))
      .limit(1);
    const id = row?.id ?? null;
    cachedPrimaryTenant = {id, expiresAt: now + 30_000};
    return id;
  } catch {
    return null;
  }
}

/**
 * Executes `fn` inside an isolated `AsyncLocalStorage` tenant scope.
 * Primarily used by HTTP middleware and unit/integration tests.
 */
export function runWithTenantScope<T>(scope: TenantScope, fn: () => T): T {
  return tenantStorage.run(scope, fn);
}

/**
 * Returns the active request's verified `TenantScope`, or `null` when invoked outside
 * an authenticated request context (e.g., background seeders or public catalog routes).
 */
export function getCurrentTenantScope(): TenantScope | null {
  return tenantStorage.getStore() ?? null;
}

/**
 * Convenience helper returning the active verified `tenantId` (or `null` if unscoped).
 */
export function getCurrentTenantId(): number | null {
  return tenantStorage.getStore()?.tenantId ?? null;
}

/**
 * Evaluates whether a caller operating under `scope` is permitted to read or mutate
 * a database record tagged with `recordTenantId`.
 *
 * Security invariants:
 * - Cross-tenant access where both `scope.tenantId` and `recordTenantId` are non-null
 *   and unequal is ALWAYS denied unless `scope.canSwitchTenants` is explicitly enabled
 *   AND `allowCrossTenantAdmin` is true.
 * - Legacy records with `recordTenantId === null` are permitted for the primary campus
 *   (or admins) so existing seeded records remain accessible during migration.
 * - Non-primary isolated hospital tenants CANNOT read `null`-tenant primary records.
 *
 * @param recordTenantId - The `tenantId` column stored on the target DB row.
 * @param scope - Verified caller tenant scope (defaults to current `AsyncLocalStorage` scope).
 * @param options - Optional override for cross-campus admin audits or shared patient lookups.
 * @returns `{ allowed: boolean; reason?: string }`
 */
export function evaluateTenantRecordAccess(
  recordTenantId: number | null | undefined,
  scope: TenantScope | null = getCurrentTenantScope(),
  options?: {allowCrossTenantAdmin?: boolean; isPatientRecord?: boolean},
): {allowed: boolean; reason?: string} {
  if (!scope || scope.tenantId === null) {
    return {allowed: true};
  }

  // Shared patient lookup is permitted ONLY when platform isolation is explicitly SHARED_PATIENTS
  if (options?.isPatientRecord && scope.isolationMode === 'SHARED_PATIENTS') {
    return {allowed: true};
  }

  // Record belongs to an explicit tenant
  if (recordTenantId !== null && recordTenantId !== undefined) {
    if (recordTenantId === scope.tenantId) {
      return {allowed: true};
    }
    if (options?.allowCrossTenantAdmin && scope.canSwitchTenants) {
      return {allowed: true};
    }
    return {
      allowed: false,
      reason: `TENANT_ISOLATION_VIOLATION: Record belongs to campus #${recordTenantId}, caller is scoped to campus #${scope.tenantId}.`,
    };
  }

  // Legacy / primary-campus records with NULL tenant_id:
  // Only accessible by the primary campus or platform admins; isolated secondary hospitals are blocked.
  if (scope.isPrimaryTenant || scope.canSwitchTenants) {
    return {allowed: true};
  }
  return {
    allowed: false,
    reason: `TENANT_ISOLATION_VIOLATION: Unscoped primary-campus record is hidden from isolated campus #${scope.tenantId}.`,
  };
}

/**
 * Throws a structured `TENANT_ISOLATION_VIOLATION` error if the active caller cannot
 * access the given `recordTenantId`.
 *
 * @throws Error with prefix `TENANT_ISOLATION_VIOLATION`
 */
export function assertTenantRecordAccess(
  recordTenantId: number | null | undefined,
  scope: TenantScope | null = getCurrentTenantScope(),
  options?: {allowCrossTenantAdmin?: boolean; isPatientRecord?: boolean},
): void {
  const verdict = evaluateTenantRecordAccess(recordTenantId, scope, options);
  if (!verdict.allowed) {
    throw new Error(verdict.reason || 'TENANT_ISOLATION_VIOLATION');
  }
}

/**
 * Express middleware mounted after `requireAuth` (or globally after optional auth)
 * that resolves the authenticated user's authoritative tenant assignment from PostgreSQL,
 * validates any `X-Tenant-Id` header override against admin privileges, and binds the
 * verified `TenantScope` into `AsyncLocalStorage` for downstream handlers.
 */
export function createTenantContextMiddleware(
  getIsolationMode: () => Promise<CampusIsolationMode>,
) {
  return async function tenantContextMiddleware(
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    if (!req.user?.uid) {
      next();
      return;
    }

    try {
      const email = (req.user.email || '').trim().toLowerCase();
      const [dbUser] = await db
        .select({
          role: users.role,
          email: users.email,
          defaultTenantId: users.defaultTenantId,
        })
        .from(users)
        .where(eq(users.uid, req.user.uid))
        .limit(1);

      const actorRole = dbUser?.role || String(req.user['role'] || 'PHYSICIAN');
      const actorEmail = (dbUser?.email || email).toLowerCase();
      const canSwitchTenants = isAdminRole(actorRole) || actorRole === 'EXECUTIVE';
      const primaryTenantId = await getPrimaryTenantId();
      const isolationMode = await getIsolationMode();

      let resolvedTenantId = dbUser?.defaultTenantId ?? primaryTenantId;

      const headerRaw = String(req.headers['x-tenant-id'] || '').trim();
      if (headerRaw) {
        const requestedId = Number(headerRaw);
        if (!Number.isInteger(requestedId) || requestedId <= 0) {
          res.status(400).json({error: 'Invalid X-Tenant-Id header'});
          return;
        }
        // Only platform admins/executives may switch active campus via X-Tenant-Id;
        // regular staff must strictly remain inside their assigned hospital campus.
        if (resolvedTenantId !== null && requestedId !== resolvedTenantId && !canSwitchTenants) {
          logger.warn('tenant_header_spoof_blocked', {
            actorEmail,
            actorRole,
            assignedTenantId: resolvedTenantId,
            requestedTenantId: requestedId,
          });
          res.status(403).json({
            error: 'TENANT_ISOLATION_VIOLATION: You cannot access another hospital campus.',
          });
          return;
        }
        resolvedTenantId = requestedId;
      }

      const scope: TenantScope = {
        tenantId: resolvedTenantId,
        isPrimaryTenant:
          resolvedTenantId === null || primaryTenantId === null || resolvedTenantId === primaryTenantId,
        actorRole,
        actorEmail,
        canSwitchTenants,
        isolationMode,
      };

      res.setHeader('X-Active-Tenant-Id', resolvedTenantId ? String(resolvedTenantId) : 'primary');

      tenantStorage.run(scope, () => {
        next();
      });
    } catch (err) {
      logger.error('tenant_context_resolution_failed', {error: err});
      next();
    }
  };
}

/**
 * Generates an idempotent PostgreSQL Row-Level Security (RLS) migration script for
 * operators deploying OPES CDMS in shared-database multi-tenant SaaS mode.
 *
 * When applied, PostgreSQL itself enforces tenant boundaries via
 * `SET LOCAL app.current_tenant_id = '<id>'` inside database transactions.
 */
export function buildPostgresRlsMigrationSql(): string {
  const tenantTables = [
    'accreditation_binders',
    'bridge_ingest_tokens',
    'bridge_ingested_items',
    'cashier_shifts',
    'clinical_studies',
    'critical_value_alerts',
    'department_overrides',
    'desktop_licenses',
    'desktop_workstations',
    'developer_api_keys',
    'dicom_study_links',
    'document_instances',
    'form_suggestions',
    'health_network_configs',
    'health_network_sync_queue',
    'installed_template_packs',
    'intake_sessions',
    'intake_submissions',
    'patients',
    'payment_transactions',
    'rcm_claims',
    'rcm_invoices',
    'referral_packets',
    'routing_escalation_rules',
    'signer_delegations',
    'tenant_encryption_keys',
    'vault_files',
  ];

  const blocks = tenantTables.map((table) => {
    const policyName = `opes_tenant_isolation_${table}`;
    return [
      `-- Enforce strict campus isolation on public.${table}`,
      `ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`,
      `DROP POLICY IF EXISTS ${policyName} ON public.${table};`,
      `CREATE POLICY ${policyName} ON public.${table}`,
      `  USING (`,
      `    current_setting('app.bypass_rls', true) = 'on'`,
      `    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL`,
      `    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer`,
      `    OR (tenant_id IS NULL AND current_setting('app.is_primary_tenant', true) = 'true')`,
      `  )`,
      `  WITH CHECK (`,
      `    current_setting('app.bypass_rls', true) = 'on'`,
      `    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL`,
      `    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer`,
      `  );`,
    ].join('\n');
  });

  return [
    '-- =============================================================================',
    '-- OPES CDMS — PostgreSQL Row-Level Security (RLS) Multi-Tenant SaaS Policies',
    '-- Apply to shared-database multi-tenant PostgreSQL deployments as a superuser.',
    '-- =============================================================================',
    '',
    ...blocks,
    '',
  ].join('\n');
}
