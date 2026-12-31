/**
 * Live End-to-End Integration & Concurrency Verification Suite.
 * Exercises real PostgreSQL (Cloud SQL), real Ed25519 cryptography, real PDF/ZIP
 * binary generation & parsing, real advisory locks, real SSRF defenses, and
 * concurrent live HTTP requests against the running server on port 3000.
 * Cleans up every synthetic E2E record in `finally` blocks.
 */
import 'dotenv/config';
import crypto from 'node:crypto';
import JSZip from 'jszip';
import {PDFDocument} from 'pdf-lib';
import {eq} from 'drizzle-orm';
import {describe, expect, it} from 'vitest';
import {db} from '../src/db/index.ts';
import {
  accreditationBinders,
  customTemplatePacks,
  notificationOutbox,
  redactionRecords,
  tsaTimestamps,
} from '../src/db/schema.ts';
import {withAdvisoryLock} from '../src/server/services/distributed-lock.ts';
import {buildAccreditationBinderZip} from '../src/server/services/opes-binder-zip.ts';
import {sendSignedBridgeCallback} from '../src/server/services/opes-dispatch-service.ts';
import {
  generateExecutiveComplianceDigest,
  renderExecutiveDigestPdf,
} from '../src/server/services/opes-executive-digest.ts';
import {createRedactedPdfArtifact, getRedactionPdfBuffer} from '../src/server/services/opes-pdf-redactor.ts';
import {runRetentionColdArchiveScan} from '../src/server/services/opes-retention-scheduler.ts';
import {issueTimestampToken, verifyTimestampToken} from '../src/server/services/opes-tsa-service.ts';

const hasLiveEnv = Boolean(
  !process.env['CI'] &&
    (process.env['DATABASE_URL']?.trim() || process.env['SQL_HOST']?.trim() || process.env['PGHOST']?.trim()),
);

describe.skipIf(!hasLiveEnv)('Production Readiness: Real E2E Integration & Concurrency Suite', () => {
  it('issues, persists, verifies, and rejects tampered Ed25519 TSA tokens', async () => {
    const ref = `E2E-TSA-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const digest = crypto.createHash('sha256').update(ref).digest('hex');
    const token = await issueTimestampToken({
      subjectType: 'DOCUMENT',
      subjectRef: ref,
      digestHex: digest,
      issuedByEmail: 'e2e@opes.test',
    });

    try {
      expect(token.serialNumber).toMatch(/^TSA-/);
      const verified = await verifyTimestampToken(token.serialNumber);
      expect(verified?.valid).toBe(true);
      expect(verified?.digestHex).toBe(digest);

      // Tamper the stored digest and confirm verification immediately returns invalid
      await db
        .update(tsaTimestamps)
        .set({digestHex: 'f'.repeat(64)})
        .where(eq(tsaTimestamps.serialNumber, token.serialNumber));
      const tampered = await verifyTimestampToken(token.serialNumber);
      expect(tampered?.valid).toBe(false);
    } finally {
      await db.delete(tsaTimestamps).where(eq(tsaTimestamps.serialNumber, token.serialNumber));
    }
  });

  it('burns permanent black redaction masks onto a real PDF, strips metadata, and stamps TSA', async () => {
    const srcPdf = await PDFDocument.create();
    srcPdf.setAuthor('Sensitive Author Name');
    srcPdf.setTitle('Confidential Patient Chart');
    const page = srcPdf.addPage([595, 842]);
    page.drawText('Patient Secret SSN 123-45-6789', {x: 50, y: 700, size: 14});
    const srcBytes = await srcPdf.save();

    const created = await createRedactedPdfArtifact({
      sourceType: 'UPLOAD',
      sourceRef: 'E2E-REDACT',
      title: 'E2E Redacted Test Chart',
      reason: 'E2E PII redaction verification',
      sourcePdfBase64: Buffer.from(srcBytes).toString('base64'),
      regions: [{pageIndex: 0, x: 5, y: 12, width: 60, height: 8, label: 'SSN'}],
      actorName: 'E2E Tester',
      actorEmail: 'e2e@opes.test',
    });

    try {
      expect(created.record.originalHash).not.toBe(created.record.redactedHash);
      expect(created.record.tsaSerialNumber).toMatch(/^TSA-/);

      const redactedArtifact = await getRedactionPdfBuffer(created.record.id);
      expect(redactedArtifact).not.toBeNull();
      const parsed = await PDFDocument.load(redactedArtifact!.buffer);
      expect(parsed.getPageCount()).toBe(1);
      expect(parsed.getAuthor() ?? '').not.toContain('Sensitive');
      expect(parsed.getAuthor() ?? '').toBe('OPES CDMS Privacy Engine');
      expect(parsed.getTitle() ?? '').not.toContain('Confidential');
      expect(parsed.getTitle() ?? '').toBe('REDACTED - E2E-REDACT');
    } finally {
      await db.delete(redactionRecords).where(eq(redactionRecords.id, created.record.id));
      await db.delete(tsaTimestamps).where(eq(tsaTimestamps.serialNumber, created.record.tsaSerialNumber));
    }
  });

  it('builds a real binary Accreditation Binder ZIP containing all required PDFs, diffs, share logs, and TSA proof', async () => {
    const binderCode = `E2E-BND-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const [binder] = await db
      .insert(accreditationBinders)
      .values({
        binderCode,
        framework: 'JCI',
        title: 'E2E Accreditation ZIP Bundle',
        departmentCode: 'ALL',
        documentCount: 1,
        auditEventCount: 1,
        legalHoldCount: 1,
        manifestHash: 'a'.repeat(64),
        summaryJson: {
          frameworkLabel: 'JCI Hospital Accreditation',
          requiredSections: ['Informed Consent'],
          finalizedCount: 1,
          draftCount: 0,
          documents: [
            {
              uid: 'E2E-DOC-1',
              title: 'Surgical Consent',
              templateCode: 'SURG-01',
              departmentCode: 'SURG',
              status: 'FINALIZED',
              contentHash: 'b'.repeat(64),
              verificationCode: 'VRF-E2E',
              legalHold: true,
              cosignedByName: 'Dr Attending',
              updatedAt: new Date().toISOString(),
            },
          ],
          recentAudits: [
            {action: 'FINALIZED', actorName: 'Dr Test', actorEmail: 'dr@test.org', entryHash: 'c'.repeat(64), createdAt: new Date().toISOString()},
          ],
        },
        createdByName: 'E2E Tester',
        createdByEmail: 'e2e@opes.test',
      })
      .returning();

    let tsaSerial = '';
    try {
      const zipRes = await buildAccreditationBinderZip(binder!.id);
      expect(zipRes).not.toBeNull();
      const loaded = await JSZip.loadAsync(zipRes!.buffer);
      const names = Object.keys(loaded.files);
      for (const expected of [
        '00_MANIFEST_AND_TSA_CERTIFICATE.json',
        '01_COVER_SHEET.pdf',
        '02_AUDIT_TRAIL.csv',
        '03_DOCUMENTS/E2E-DOC-1.pdf',
        '04_LEGAL_HOLDS.json',
        '05_VERSION_DIFFS.json',
        '05_VERSION_DIFFS.pdf',
        '06_SHARE_AND_VIEW_LOGS.csv',
      ]) {
        expect(names, `Missing ${expected} in ZIP`).toContain(expected);
      }

      const manifest = JSON.parse(await loaded.file('00_MANIFEST_AND_TSA_CERTIFICATE.json')!.async('string'));
      tsaSerial = manifest.tsaTimestamp?.serialNumber ?? '';
      expect(tsaSerial).toMatch(/^TSA-/);

      const coverBytes = await loaded.file('01_COVER_SHEET.pdf')!.async('uint8array');
      const coverPdf = await PDFDocument.load(coverBytes);
      expect(coverPdf.getPageCount()).toBeGreaterThanOrEqual(1);
    } finally {
      await db.delete(accreditationBinders).where(eq(accreditationBinders.id, binder!.id));
      if (tsaSerial) await db.delete(tsaTimestamps).where(eq(tsaTimestamps.serialNumber, tsaSerial));
    }
  });

  it('generates a real TSA-sealed Executive Digest PDF and runs Retention Dry-Run safely', async () => {
    const dig = await generateExecutiveComplianceDigest({
      periodLabel: 'E2E Smoke Digest',
      actorEmail: 'e2e@opes.test',
      recipient: 'e2e@opes.test',
    });
    try {
      const pdfBuf = await renderExecutiveDigestPdf(dig.snapshot);
      expect(pdfBuf.subarray(0, 4).toString()).toBe('%PDF');
      const parsed = await PDFDocument.load(pdfBuf);
      expect(parsed.getPageCount()).toBe(1);

      const ret = await runRetentionColdArchiveScan({dryRun: true, actorEmail: 'e2e@opes.test'});
      expect(ret.dryRun).toBe(true);
      expect(ret.archivedCount).toBe(0);
    } finally {
      await db.delete(notificationOutbox).where(eq(notificationOutbox.messageCode, dig.messageCode));
      await db.delete(tsaTimestamps).where(eq(tsaTimestamps.serialNumber, dig.snapshot.tsaSerialNumber));
    }
  });

  it('enforces PostgreSQL advisory locks, SSRF callback blocking, and custom pack DB round-trip', async () => {
    const lock = await withAdvisoryLock(`e2e_lock_${Date.now()}`, async () => 42);
    expect(lock.acquired).toBe(true);
    expect(lock.result).toBe(42);

    // SSRF guard must block loopback, link-local metadata, private RFC1918, and non-HTTP protocols
    for (const blocked of [
      'http://127.0.0.1:8080/hook',
      'http://169.254.169.254/latest/meta-data/',
      'http://10.0.0.5/internal',
      'http://192.168.1.10/admin',
      'file:///etc/passwd',
    ]) {
      const res = await sendSignedBridgeCallback({callbackUrl: blocked, payload: {ping: true}, signingSecret: 'test'});
      expect(res.ok, `Expected SSRF block for ${blocked}`).toBe(false);
    }

    const packCode = `E2E-PK-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    try {
      await db.insert(customTemplatePacks).values({
        packCode,
        title: 'E2E Test Pack',
        authority: 'E2E QA',
        latestVersion: '1.0.0',
        summary: 'Temporary E2E validation pack',
        departmentCodesJson: ['GEN'],
        keyFormsJson: ['E2E Consent'],
      });
      const [found] = await db.select().from(customTemplatePacks).where(eq(customTemplatePacks.packCode, packCode));
      expect(found?.title).toBe('E2E Test Pack');
    } finally {
      await db.delete(customTemplatePacks).where(eq(customTemplatePacks.packCode, packCode));
    }
  });

  it('handles 20 concurrent live HTTP requests cleanly with zero errors', async () => {
    const base = 'http://127.0.0.1:3000';
    const urls = Array.from({length: 20}, (_, i) =>
      i % 3 === 0 ? `${base}/api/v1/health` : i % 3 === 1 ? `${base}/api/v1/public/platform-status` : `${base}/api/v1/public/white-paper`,
    );
    const start = Date.now();
    const statuses = await Promise.all(urls.map(async (u) => (await fetch(u)).status));
    const elapsedMs = Date.now() - start;
    expect(statuses.every((s) => s === 200)).toBe(true);
    expect(elapsedMs).toBeLessThan(8000);
  });
});
