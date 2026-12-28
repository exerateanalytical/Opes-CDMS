import {describe, expect, it} from 'vitest';
import {canCosignDocument, canFinalizeDocument} from '../src/shared/permissions.ts';
import {hashSecret, verifySecret} from '../src/server/staff-auth.ts';

const SAFE_ESIG_DATA_URL_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

describe('Bulk Co-Signature Workflow Guards', () => {
  it('ensures every role eligible for bulk co-signature can also finalize/lock records and cannot self co-sign', () => {
    const cosignRoles = ['ADMIN', 'EXECUTIVE', 'PHYSICIAN', 'SURGEON', 'PRINCIPAL_INVESTIGATOR'];
    for (const role of cosignRoles) {
      expect(canCosignDocument(role, false)).toBe(true);
      expect(canCosignDocument(role, true)).toBe(false);
      expect(canFinalizeDocument(role)).toBe(true);
    }

    const deniedRoles = ['NURSE', 'CLINICIAN', 'STAFF', 'LAB_TECH', 'REGULATORY_INSPECTOR'];
    for (const role of deniedRoles) {
      expect(canCosignDocument(role, false)).toBe(false);
    }
  });

  it('verifies salted scrypt signing PINs and rejects mismatches or malformed hashes', () => {
    const pinHash = hashSecret('482910');
    expect(pinHash).toContain(':');
    expect(verifySecret('482910', pinHash)).toBe(true);
    expect(verifySecret('482911', pinHash)).toBe(false);
    expect(verifySecret('', pinHash)).toBe(false);
    expect(verifySecret('482910', 'not-a-valid-hash')).toBe(false);
  });

  it('accepts only raster base64 image data URLs for e-signature attestation', () => {
    expect(SAFE_ESIG_DATA_URL_RE.test('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==')).toBe(true);
    expect(SAFE_ESIG_DATA_URL_RE.test('data:image/jpeg;base64,/9j/4AAQSkZJRg==')).toBe(true);
    expect(SAFE_ESIG_DATA_URL_RE.test('data:image/webp;base64,UklGRh4AAABXRUJQ')).toBe(true);
    expect(SAFE_ESIG_DATA_URL_RE.test('data:image/svg+xml;base64,PHN2Zy8+')).toBe(false);
    expect(SAFE_ESIG_DATA_URL_RE.test('data:text/html;base64,PHNjcmlwdD4=')).toBe(false);
    expect(SAFE_ESIG_DATA_URL_RE.test('javascript:alert(1)')).toBe(false);
  });
});
