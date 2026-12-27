/**
 * @module tests/permissions.test
 *
 * Unit tests for OPES CDMS Role-Based Access Control (RBAC) and HR/Finance
 * sensitive department compartmentalization rules.
 */
import {describe, expect, it} from 'vitest';
import {
  canAccessSensitiveDept,
  canCosignDocument,
  canEditBranding,
  canFinalizeDocument,
  canManageRoles,
  canVoidDocument,
  getDefaultRouteForRole,
} from '../src/shared/permissions.ts';

describe('Clinical RBAC & Sensitive Department Isolation', () => {
  it('isolates HR and Finance records from general clinicians unless authored', () => {
    expect(canAccessSensitiveDept('NURSE', 'HR', false)).toBe(false);
    expect(canAccessSensitiveDept('PHYSICIAN', 'FIN', false)).toBe(false);
    expect(canAccessSensitiveDept('PHYSICIAN', 'HR', true)).toBe(true);
    expect(canAccessSensitiveDept('HR_MANAGER', 'HR', false)).toBe(true);
    expect(canAccessSensitiveDept('FINANCE_OFFICER', 'FIN', false)).toBe(true);
    expect(canAccessSensitiveDept('ADMIN', 'HR', false)).toBe(true);
    expect(canAccessSensitiveDept('EXECUTIVE', 'FIN', false)).toBe(true);
  });

  it('enforces clinical finalization, co-sign, void, and admin role management gates', () => {
    expect(canFinalizeDocument('PHYSICIAN')).toBe(true);
    expect(canFinalizeDocument('ADMIN')).toBe(true);
    expect(canCosignDocument('PHYSICIAN')).toBe(true);
    expect(canVoidDocument('ADMIN')).toBe(true);
    expect(canManageRoles('ADMIN')).toBe(true);
    expect(canManageRoles('PHYSICIAN')).toBe(false);
    expect(canManageRoles('NURSE')).toBe(false);
    expect(canEditBranding('ADMIN')).toBe(true);
    expect(canEditBranding('NURSE')).toBe(false);
  });

  it('routes roles to appropriate landing workspaces', () => {
    expect(getDefaultRouteForRole('ADMIN')).toBe('dashboard');
    expect(getDefaultRouteForRole('PHYSICIAN')).toBe('dashboard');
    expect(getDefaultRouteForRole('FINANCE_OFFICER')).toBe('ops-hub');
  });
});
