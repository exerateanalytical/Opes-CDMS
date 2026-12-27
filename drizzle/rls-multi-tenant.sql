-- =============================================================================
-- OPES CDMS — PostgreSQL Row-Level Security (RLS) Multi-Tenant SaaS Policies
-- Apply to shared-database multi-tenant PostgreSQL deployments as a superuser:
--   psql "$DATABASE_URL" -f drizzle/rls-multi-tenant.sql
-- =============================================================================

-- Enforce strict campus isolation on public.patients
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opes_tenant_isolation_patients ON public.patients;
CREATE POLICY opes_tenant_isolation_patients ON public.patients
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
    OR (tenant_id IS NULL AND current_setting('app.is_primary_tenant', true) = 'true')
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
  );

-- Enforce strict campus isolation on public.document_instances
ALTER TABLE public.document_instances ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opes_tenant_isolation_document_instances ON public.document_instances;
CREATE POLICY opes_tenant_isolation_document_instances ON public.document_instances
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
    OR (tenant_id IS NULL AND current_setting('app.is_primary_tenant', true) = 'true')
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
  );

-- Enforce strict campus isolation on public.vault_files
ALTER TABLE public.vault_files ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opes_tenant_isolation_vault_files ON public.vault_files;
CREATE POLICY opes_tenant_isolation_vault_files ON public.vault_files
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
    OR (tenant_id IS NULL AND current_setting('app.is_primary_tenant', true) = 'true')
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
  );

-- Enforce strict campus isolation on public.intake_sessions
ALTER TABLE public.intake_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opes_tenant_isolation_intake_sessions ON public.intake_sessions;
CREATE POLICY opes_tenant_isolation_intake_sessions ON public.intake_sessions
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
    OR (tenant_id IS NULL AND current_setting('app.is_primary_tenant', true) = 'true')
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
  );

-- Enforce strict campus isolation on public.intake_submissions
ALTER TABLE public.intake_submissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opes_tenant_isolation_intake_submissions ON public.intake_submissions;
CREATE POLICY opes_tenant_isolation_intake_submissions ON public.intake_submissions
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
    OR (tenant_id IS NULL AND current_setting('app.is_primary_tenant', true) = 'true')
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
  );

-- Enforce strict campus isolation on public.payment_transactions
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opes_tenant_isolation_payment_transactions ON public.payment_transactions;
CREATE POLICY opes_tenant_isolation_payment_transactions ON public.payment_transactions
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
    OR (tenant_id IS NULL AND current_setting('app.is_primary_tenant', true) = 'true')
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
  );

-- Enforce strict campus isolation on public.dept_overrides
ALTER TABLE public.dept_overrides ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opes_tenant_isolation_dept_overrides ON public.dept_overrides;
CREATE POLICY opes_tenant_isolation_dept_overrides ON public.dept_overrides
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
    OR (tenant_id IS NULL AND current_setting('app.is_primary_tenant', true) = 'true')
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
  );

-- Enforce strict campus isolation on public.health_network_configs
ALTER TABLE public.health_network_configs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opes_tenant_isolation_health_network_configs ON public.health_network_configs;
CREATE POLICY opes_tenant_isolation_health_network_configs ON public.health_network_configs
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
    OR (tenant_id IS NULL AND current_setting('app.is_primary_tenant', true) = 'true')
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
  );

-- Enforce strict campus isolation on public.health_network_sync_logs
ALTER TABLE public.health_network_sync_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opes_tenant_isolation_health_network_sync_logs ON public.health_network_sync_logs;
CREATE POLICY opes_tenant_isolation_health_network_sync_logs ON public.health_network_sync_logs
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
    OR (tenant_id IS NULL AND current_setting('app.is_primary_tenant', true) = 'true')
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::integer
  );
