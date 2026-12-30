import {describe, expect, it} from 'vitest';
import {
  CARE_MODULE_DEFINITIONS,
  DEFAULT_CARE_MODULE_FLAGS,
  resolveCareModuleFlags,
} from '../src/shared/care-modules.ts';
import {
  buildShareMessageTemplate,
  computeShareLinkStatus,
  getCollaboratorPermissionLabel,
  getPresenceInitials,
  groupCommentsByThread,
  mergeUniqueComments,
} from '../src/shared/form-sharing.ts';
import {hashSharePasscode, verifySharePasscode} from '../src/server/ops-repository.ts';
import type {DocumentComment} from '../src/shared/types.ts';

describe('EMR modules default-OFF posture', () => {
  it('switches off all 6 EMR/hospital-ops modules by default', () => {
    expect(CARE_MODULE_DEFINITIONS.length).toBe(6);
    expect(DEFAULT_CARE_MODULE_FLAGS.careWardOpsEnabled).toBe(false);
    expect(DEFAULT_CARE_MODULE_FLAGS.carePharmacyEnabled).toBe(false);
    expect(DEFAULT_CARE_MODULE_FLAGS.careLabLisEnabled).toBe(false);
    expect(DEFAULT_CARE_MODULE_FLAGS.careScheduleEnabled).toBe(false);
    expect(DEFAULT_CARE_MODULE_FLAGS.careMessagingEnabled).toBe(false);
    expect(DEFAULT_CARE_MODULE_FLAGS.careRcmBillingEnabled).toBe(false);

    const resolved = resolveCareModuleFlags(null);
    expect(Object.values(resolved).every((v) => v === false)).toBe(true);

    const partial = resolveCareModuleFlags({careRcmBillingEnabled: true});
    expect(partial.careRcmBillingEnabled).toBe(true);
    expect(partial.careWardOpsEnabled).toBe(false);
  });
});

describe('Form sharing & collaboration helpers', () => {
  const future = '2099-01-01T00:00:00.000Z';
  const past = '2020-01-01T00:00:00.000Z';

  it('computes share link lifecycle statuses with strict precedence', () => {
    expect(
      computeShareLinkStatus({revokedAt: past, signedAt: future, expiresAt: future, viewCount: 0, maxViews: 1}),
    ).toBe('REVOKED');
    expect(
      computeShareLinkStatus({revokedAt: null, signedAt: future, expiresAt: past, viewCount: 5, maxViews: 1}),
    ).toBe('SIGNED');
    expect(
      computeShareLinkStatus({revokedAt: null, signedAt: null, expiresAt: past, viewCount: 0, maxViews: 10}),
    ).toBe('EXPIRED');
    expect(
      computeShareLinkStatus({revokedAt: null, signedAt: null, expiresAt: future, viewCount: 1, maxViews: 1}),
    ).toBe('LIMIT_REACHED');
    expect(
      computeShareLinkStatus({revokedAt: null, signedAt: null, expiresAt: future, viewCount: 0, maxViews: 1}),
    ).toBe('ACTIVE');
  });

  it('hashes and verifies share link passcodes with per-link scrypt salts', () => {
    const hashA = hashSharePasscode('Ward-4829');
    const hashB = hashSharePasscode('Ward-4829');
    expect(hashA).not.toBe('');
    expect(hashA).not.toContain('Ward-4829');
    expect(hashA).not.toBe(hashB); // unique random salt per link
    expect(verifySharePasscode('Ward-4829', hashA)).toBe(true);
    expect(verifySharePasscode('wrong-pass', hashA)).toBe(false);
    expect(verifySharePasscode('', hashA)).toBe(false);
    expect(verifySharePasscode('', '')).toBe(true);
  });

  it('builds share message template without leaking secrets', () => {
    const msg = buildShareMessageTemplate({
      recipientLabel: 'Dr. Alice Ng',
      documentTitle: 'Discharge Summary',
      documentUid: 'DOC-2026-AB12',
      shareUrl: 'https://example.org/?share=tok123',
      expiresAtIso: future,
      allowSign: true,
      hasPasscode: true,
    });
    expect(msg).toContain('Dr. Alice Ng');
    expect(msg).toContain('electronic signature');
    expect(msg).toContain('shared separately for security');
  });

  it('merges comments idempotently by id', () => {
    const c1: DocumentComment = {
      id: 1,
      documentId: 10,
      body: 'First',
      resolved: false,
      authorName: 'Dr. A',
      authorRole: 'CLINICIAN',
      createdAt: '2026-01-01T10:00:00.000Z',
    };
    const c2: DocumentComment = {
      id: 2,
      documentId: 10,
      body: 'Second',
      resolved: false,
      authorName: 'Dr. B',
      authorRole: 'NURSE',
      createdAt: '2026-01-01T11:00:00.000Z',
    };
    const merged = mergeUniqueComments([c1, c2], [c1, {...c2, resolved: true}]);
    expect(merged).toHaveLength(2);
    expect(merged[0]?.id).toBe(2);
    expect(merged[0]?.resolved).toBe(true);
  });

  it('groups threaded replies chronologically under parent comment', () => {
    const root: DocumentComment = {
      id: 10,
      documentId: 1,
      body: 'Check dosage',
      resolved: false,
      authorName: 'Dr. A',
      authorRole: 'ATTENDING',
      createdAt: '2026-01-01T09:00:00.000Z',
    };
    const r1: DocumentComment = {
      id: 11,
      documentId: 1,
      parentCommentId: 10,
      body: 'Verified 500mg',
      resolved: false,
      authorName: 'Nurse B',
      authorRole: 'NURSE',
      createdAt: '2026-01-01T09:05:00.000Z',
    };
    const r2: DocumentComment = {
      id: 12,
      documentId: 1,
      parentCommentId: 10,
      body: 'Thanks, resolved.',
      resolved: false,
      authorName: 'Dr. A',
      authorRole: 'ATTENDING',
      createdAt: '2026-01-01T09:10:00.000Z',
    };
    const threads = groupCommentsByThread([r2, root, r1]);
    expect(threads).toHaveLength(1);
    expect(threads[0]?.root.id).toBe(10);
    expect(threads[0]?.replies.map((r) => r.id)).toEqual([11, 12]);
  });

  it('formats presence initials and permission labels cleanly', () => {
    expect(getPresenceInitials('Dr. Marie Claire')).toBe('DC');
    expect(getPresenceInitials('Samuel')).toBe('SA');
    expect(getCollaboratorPermissionLabel('VIEW')).toBe('View & Comment');
    expect(getCollaboratorPermissionLabel('EDIT')).toBe('Edit');
    expect(getCollaboratorPermissionLabel('ADMIN')).toBe('Manage & Co-Sign');
  });
});
