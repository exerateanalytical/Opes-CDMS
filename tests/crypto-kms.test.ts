import crypto from 'node:crypto';
import {describe, expect, it} from 'vitest';
import {
  decryptWithDek,
  encryptWithDek,
  isEncryptedPhiEnvelope,
  resolveMasterKey,
  unwrapDekWithMasterKey,
  wrapDekWithMasterKey,
} from '../src/server/crypto-kms.ts';

describe('Enterprise Envelope Encryption (AES-256-GCM KMS)', () => {
  it('resolves deterministic 32-byte master key from hex or passphrase', () => {
    const hexKey = '0123456789abcdef'.repeat(4);
    const r1 = resolveMasterKey(hexKey);
    expect(r1.source).toBe('env');
    expect(r1.key.length).toBe(32);
    expect(r1.key.toString('hex')).toBe(hexKey);

    const r2 = resolveMasterKey('enterprise-hospital-passphrase-2026');
    expect(r2.source).toBe('env');
    expect(r2.key.length).toBe(32);
  });

  it('wraps and unwraps a tenant DEK with AES-256-GCM integrity', () => {
    const master = crypto.randomBytes(32);
    const dek = crypto.randomBytes(32);
    const wrapped = wrapDekWithMasterKey(dek, master);
    expect(wrapped.startsWith('kek1:')).toBe(true);

    const unwrapped = unwrapDekWithMasterKey(wrapped, master);
    expect(unwrapped.equals(dek)).toBe(true);

    // Wrong master key must fail GCM authentication
    const wrongMaster = crypto.randomBytes(32);
    expect(() => unwrapDekWithMasterKey(wrapped, wrongMaster)).toThrow();
  });

  it('encrypts and decrypts PHI payloads with AAD binding and detects tampering', () => {
    const dek = crypto.randomBytes(32);
    const keyId = 'DEK-T1-V1-ABCD1234';
    const phi = JSON.stringify({patient: 'Amara N.', diagnosis: 'B50.0 Cerebral malaria'});

    const envelope = encryptWithDek(phi, dek, keyId, 'doc:101');
    expect(isEncryptedPhiEnvelope(envelope)).toBe(true);
    expect(isEncryptedPhiEnvelope(phi)).toBe(false);

    const decrypted = decryptWithDek(envelope, dek, 'doc:101');
    expect(decrypted).toBe(phi);

    // AAD mismatch must fail
    expect(() => decryptWithDek(envelope, dek, 'doc:999')).toThrow();

    // Tampered ciphertext must fail GCM tag verification
    const parts = envelope.split(':');
    parts[5] = Buffer.from('tampered-payload').toString('base64url');
    expect(() => decryptWithDek(parts.join(':'), dek, 'doc:101')).toThrow();
  });
});
