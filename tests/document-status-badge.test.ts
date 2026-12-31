import {describe, expect, it} from 'vitest';
import {shouldAnimateStatusTransition} from '../src/components/DocumentStatusBadge.tsx';

describe('DocumentStatusBadge transition gating', () => {
  it('animates when the same record transitions across draft, review, and finalized stages', () => {
    expect(shouldAnimateStatusTransition(42, 42, 'DRAFT', 'IN_REVIEW')).toBe(true);
    expect(shouldAnimateStatusTransition(42, 42, 'IN_REVIEW', 'FINALIZED')).toBe(true);
    expect(shouldAnimateStatusTransition('doc-1', 'doc-1', 'FINALIZED', 'DRAFT')).toBe(true);
  });

  it('does not falsely animate when switching to a different record or when status is unchanged', () => {
    expect(shouldAnimateStatusTransition(10, 11, 'DRAFT', 'FINALIZED')).toBe(false);
    expect(shouldAnimateStatusTransition(42, 42, 'FINALIZED', 'finalized')).toBe(false);
    expect(shouldAnimateStatusTransition(undefined, 'doc-1', 'DRAFT', 'IN_REVIEW')).toBe(false);
  });

  it('animates when recordKey is omitted and status changes', () => {
    expect(shouldAnimateStatusTransition(undefined, undefined, 'DRAFT', 'FINALIZED')).toBe(true);
  });
});
