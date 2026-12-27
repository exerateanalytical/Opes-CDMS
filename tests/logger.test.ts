/**
 * @module tests/logger.test
 *
 * Unit tests verifying enterprise structured NDJSON logging and automatic
 * redaction of credentials, tokens, and signature data URLs.
 */
import {describe, expect, it} from 'vitest';
import {formatStructuredLog, redactLogValue} from '../src/server/logger.ts';

describe('Structured JSON Logger & Secret Redaction', () => {
  it('redacts secret keys, Bearer/staff session tokens, and large image data URLs', () => {
    const sanitized = redactLogValue({
      actorEmail: 'admin@opeshealth.demo',
      password: 'SuperSecretPassword!',
      clientSecret: 'paypal-secret-xyz',
      authorization: 'Bearer eyJhbGciOiJSUzI1NiJ9.payload.sig',
      sessionToken: 'opes1.eyJ1aWQiOiIxIn0.deadbeef',
      signatureDataUrl: `data:image/png;base64,${'A'.repeat(256)}`,
      nested: {
        apiKey: 'AIzaSyFakeKey12345',
        safeField: 'ER',
      },
    }) as Record<string, unknown>;

    expect(sanitized.actorEmail).toBe('admin@opeshealth.demo');
    expect(sanitized.password).toBe('[REDACTED]');
    expect(sanitized.clientSecret).toBe('[REDACTED]');
    expect(sanitized.authorization).toBe('[REDACTED]');
    expect(sanitized.sessionToken).toBe('[REDACTED]');
    expect(sanitized.signatureDataUrl).toBe('[REDACTED]');
    expect((sanitized.nested as Record<string, unknown>).apiKey).toBe('[REDACTED]');
    expect((sanitized.nested as Record<string, unknown>).safeField).toBe('ER');
  });

  it('produces valid single-line NDJSON records with timestamp and service metadata', () => {
    const line = formatStructuredLog('info', 'audit_check', {
      requestId: 'req-123',
      tenantId: 4,
    });
    expect(line).not.toContain('\n');
    const parsed = JSON.parse(line) as Record<string, unknown>;
    expect(parsed.service).toBe('opes-cdms');
    expect(parsed.level).toBe('info');
    expect(parsed.message).toBe('audit_check');
    expect(parsed.requestId).toBe('req-123');
    expect(parsed.tenantId).toBe(4);
    expect(typeof parsed.timestamp).toBe('string');
  });
});
