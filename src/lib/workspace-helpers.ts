/**
 * @module lib/workspace-helpers
 *
 * Shared workspace route types, navigation item contracts, pagination defaults,
 * and display helpers extracted from `App.tsx` so navigation components and
 * workspace shells stay cleanly decoupled.
 */
import type React from 'react';
import type {DmsTabId} from '../components/DmsVaultView.tsx';
import type {EnterpriseDmsTab} from '../components/EnterpriseDmsView.tsx';
import {
  type DocumentInstance,
  type DocumentTypeCode,
  isNonPatientDepartment,
} from '../shared/types.ts';

/** Canonical authenticated workspace route identifiers across OPES CDMS. */
export type AppRoute =
  | 'dashboard'
  | 'ops-hub'
  | 'vendors'
  | 'dms-vault'
  | 'enterprise-dms'
  | 'enterprise-suite'
  | 'templates'
  | 'studio'
  | 'packets'
  | 'records'
  | 'queue'
  | 'patients'
  | 'ward-ops'
  | 'analytics'
  | 'editor'
  | 'branding'
  | 'hospital-book'
  | 'account'
  | 'verify'
  | 'api'
  | 'audit'
  | 'admin-panel'
  | 'intake-queue'
  | 'rcm-billing'
  | 'research-suite'
  | 'pharmacy'
  | 'lab-lis'
  | 'schedule'
  | 'messaging'
  | 'pilot-setup'
  | 'compliance-hub'
  | 'ai-studio'
  | 'desktop-app'
  | 'about';

/** Single role-filtered navigation destination inside the workspace sidebar. */
export interface LifecycleNavItem {
  key: string;
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{className?: string}>;
  iconColor?: string;
  badgeCount?: number;
  enterpriseTab?: EnterpriseDmsTab;
  dmsTab?: DmsTabId;
  modeHint?: 'clinical' | 'admin';
  keywords?: string;
}

/** Semantic navigation domain group keys for sidebar and hamburger drawer accordions. */
export type NavGroupKey = 'clinical' | 'forms' | 'records' | 'operations' | 'system';

/** Collapsible or pinned domain group displayed inside the workspace sidebar & mobile drawer. */
export interface LifecycleNavGroup {
  key: NavGroupKey;
  stage: string;
  collapsible: boolean;
  items: LifecycleNavItem[];
}

/** Exhaustive clinical and administrative document classification codes. */
export const ALL_DOC_TYPES: DocumentTypeCode[] = [
  'NOTE',
  'FORM',
  'CONSENT',
  'REPORT',
  'ORDER',
  'CHECKLIST',
  'ASSESSMENT',
  'CERTIFICATE',
  'PRESCRIPTION',
  'DISCHARGE',
  'CHART',
];

/** Default template catalog pagination window. */
export const PAGE_SIZE = 50;

/**
 * Returns true when `doc` is a finalized patient-facing clinical document
 * (excluding HR/Finance/Procurement internal administrative files).
 */
export function isFinalizedPatientClinicalRecord(doc: DocumentInstance): boolean {
  return doc.status === 'FINALIZED' && !isNonPatientDepartment(doc.departmentCode);
}

/**
 * Computes two-character uppercase initials for staff avatar badges.
 */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}
