import {describe, expect, it} from 'vitest';
import {
  getLicensePublicKeyInfo,
  serializeLicensePayload,
  verifyDesktopLicenseCertificate,
  type DesktopLicensePayload,
} from '../src/server/services/opes-license-service.ts';

describe('OPES Desktop 1-Year Ed25519 License Engine', () => {
  it('exposes only public Ed25519 verification metadata targeting opescdms.com', () => {
    const info = getLicensePublicKeyInfo();
    expect(info.algorithm).toBe('Ed25519');
    expect(info.defaultValidityDays).toBe(365);
    expect(info.graceMode).toBe('read-only-export');
    expect(info.syncEndpoint).toContain('opescdms.com');
    expect(info.publicKeyPem).toContain('BEGIN PUBLIC KEY');
    expect(info.publicKeyPem).not.toContain('PRIVATE KEY');
  });

  it('rejects malformed or missing signature payloads safely', async () => {
    const res = await verifyDesktopLicenseCertificate({
      certificate: {payload: {licenseId: 'LIC-TEST'}},
      checkRevocation: false,
    });
    expect(res.valid).toBe(false);
    expect(res.readOnlyAllowed).toBe(true);
    expect(res.status).toBe('INVALID_FORMAT');
  });

  it('rejects tampered signatures while preserving read-only access', async () => {
    const info = getLicensePublicKeyInfo();
    const payload: DesktopLicensePayload = {
      v: '1.0',
      standard: 'OPES-DESKTOP-LICENSE',
      authority: 'OPES CDMS License Authority',
      keyId: info.keyId,
      licenseId: 'LIC-2026-TAMPER',
      organizationName: 'Test Clinic',
      licensedToEmail: 'admin@opescdms.com',
      tenantId: 1,
      maxSeats: 5,
      deviceFingerprint: '',
      syncEndpoint: 'https://opescdms.com',
      features: ['offline-templates'],
      graceMode: 'read-only-export',
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString(),
    };
    const res = await verifyDesktopLicenseCertificate({
      certificate: {
        payload,
        canonicalPayload: serializeLicensePayload(payload),
        signatureB64: Buffer.from('not-a-valid-ed25519-signature').toString('base64'),
      },
      checkRevocation: false,
    });
    expect(res.valid).toBe(false);
    expect(res.readOnlyAllowed).toBe(true);
    expect(res.status).toBe('INVALID_SIGNATURE');
  });
});
