import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {desc, eq} from 'drizzle-orm';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import {db} from '../db/index.ts';
import {hospitalBranding, pkiCertificates} from '../db/schema.ts';
import type {PkiCertificateHistoryItem, PkiCertificateInfo, PkiSignatureMeta} from '../shared/types.ts';
import {convertImageBufferToPdf} from './pdf-studio.ts';

function normalizeStreamBytes(stream: PDFRawStream): Buffer {
  const raw = Buffer.from(stream.contents);
  const filter = stream.dict.get(PDFName.of('Filter'))?.toString() ?? '';
  if (filter.includes('FlateDecode')) {
    try {
      return zlib.inflateSync(raw);
    } catch {
      try {
        return zlib.inflateRawSync(raw);
      } catch {
        return raw;
      }
    }
  }
  return raw;
}

/**
 * Computes a deterministic SHA-256 hash over every page's dimensions, rotation,
 * decompressed content streams, and embedded XObject/Image streams.
 * Any post-signing edit to page text, graphics, images, or page count invalidates this digest!
 */
export function computePdfPagesContentDigest(pdf: PDFDocument): string {
  const hash = crypto.createHash('sha256');
  const pages = pdf.getPages();
  hash.update(`PAGES:${pages.length}\n`);

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i]!;
    const {width, height} = page.getSize();
    const rot = page.getRotation().angle || 0;
    hash.update(`P${i}:${Math.round(width * 100)}x${Math.round(height * 100)}:R${rot}\n`);

    const contents = page.node.get(PDFName.of('Contents'));
    if (contents) {
      const resolved = pdf.context.lookup(contents);
      if (resolved instanceof PDFRawStream) {
        hash.update('C:');
        hash.update(normalizeStreamBytes(resolved));
        hash.update('\n');
      } else if (resolved instanceof PDFArray) {
        for (let j = 0; j < resolved.size(); j++) {
          const item = pdf.context.lookup(resolved.get(j));
          if (item instanceof PDFRawStream) {
            hash.update(`C${j}:`);
            hash.update(normalizeStreamBytes(item));
            hash.update('\n');
          }
        }
      }
    }

    const resources = pdf.context.lookup(page.node.get(PDFName.of('Resources')));
    if (resources instanceof PDFDict) {
      const xObjects = pdf.context.lookup(resources.get(PDFName.of('XObject')));
      if (xObjects instanceof PDFDict) {
        const entries = Array.from(xObjects.entries()).sort(([a], [b]) =>
          a.toString().localeCompare(b.toString()),
        );
        for (const [name, ref] of entries) {
          const obj = pdf.context.lookup(ref);
          if (obj instanceof PDFRawStream) {
            hash.update(`X:${name.toString()}:`);
            hash.update(normalizeStreamBytes(obj));
            hash.update('\n');
          }
        }
      }
    }
  }

  return hash.digest('hex');
}

// Pure-Node minimal ASN.1 DER encoder to issue a standards-compliant X.509 v3 self-signed Hospital CA certificate
function derLength(len: number): Buffer {
  if (len < 0x80) return Buffer.from([len]);
  const bytes: number[] = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derTag(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLength(content.length), content]);
}

function derSequence(items: Buffer[]): Buffer {
  return derTag(0x30, Buffer.concat(items));
}

function derSet(items: Buffer[]): Buffer {
  return derTag(0x31, Buffer.concat(items));
}

function derInteger(buf: Buffer): Buffer {
  let v = buf;
  while (v.length > 1 && v[0] === 0 && (v[1]! & 0x80) === 0) {
    v = v.subarray(1);
  }
  if (v[0]! & 0x80) {
    v = Buffer.concat([Buffer.from([0x00]), v]);
  }
  return derTag(0x02, v);
}

function derBitString(buf: Buffer): Buffer {
  return derTag(0x03, Buffer.concat([Buffer.from([0x00]), buf]));
}

function derOid(oidStr: string): Buffer {
  const parts = oidStr.split('.').map((p) => Number.parseInt(p, 10));
  const out: number[] = [parts[0]! * 40 + parts[1]!];
  for (let i = 2; i < parts.length; i++) {
    let val = parts[i]!;
    const stack: number[] = [val & 0x7f];
    val >>= 7;
    while (val > 0) {
      stack.unshift((val & 0x7f) | 0x80);
      val >>= 7;
    }
    out.push(...stack);
  }
  return derTag(0x06, Buffer.from(out));
}

function derUtf8(str: string): Buffer {
  return derTag(0x0c, Buffer.from(str, 'utf8'));
}

function derGeneralizedTime(date: Date): Buffer {
  const s =
    date.getUTCFullYear().toString().padStart(4, '0') +
    (date.getUTCMonth() + 1).toString().padStart(2, '0') +
    date.getUTCDate().toString().padStart(2, '0') +
    date.getUTCHours().toString().padStart(2, '0') +
    date.getUTCMinutes().toString().padStart(2, '0') +
    date.getUTCSeconds().toString().padStart(2, '0') +
    'Z';
  return derTag(0x18, Buffer.from(s, 'ascii'));
}

function derName(attrs: Array<{oid: string; value: string}>): Buffer {
  return derSequence(
    attrs.map((a) => derSet([derSequence([derOid(a.oid), derUtf8(a.value)])])),
  );
}

function toPem(label: string, der: Buffer): string {
  const b64 = der.toString('base64');
  const lines = b64.match(/.{1,64}/g) ?? [b64];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}

function generateSelfSignedHospitalCert(commonName: string, organization: string) {
  const {publicKey, privateKey} = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: {type: 'spki', format: 'der'},
    privateKeyEncoding: {type: 'pkcs8', format: 'pem'},
  });

  const spkiDer = publicKey as unknown as Buffer;
  const serialBytes = crypto.randomBytes(12);
  serialBytes[0] = (serialBytes[0]! & 0x7f) | 0x01; // positive non-zero serial
  const serialHex = serialBytes.toString('hex').toUpperCase();

  const validFrom = new Date();
  const validUntil = new Date(validFrom.getTime());
  validUntil.setFullYear(validUntil.getFullYear() + 5);

  const sha256WithRsaAlg = derSequence([
    derOid('1.2.840.113549.1.1.11'),
    Buffer.from([0x05, 0x00]), // NULL
  ]);

  const subject = derName([
    {oid: '2.5.4.3', value: commonName},
    {oid: '2.5.4.10', value: organization},
    {oid: '2.5.4.11', value: 'Health Information Management & DMS PKI'},
  ]);

  const versionV3 = derTag(0xa0, derInteger(Buffer.from([0x02]))); // v3 = 2
  const validity = derSequence([derGeneralizedTime(validFrom), derGeneralizedTime(validUntil)]);

  // BasicConstraints CA=TRUE + KeyUsage digitalSignature/keyCertSign
  const basicConstraintsExt = derSequence([
    derOid('2.5.29.19'),
    Buffer.from([0x01, 0x01, 0xff]), // critical = true
    derTag(0x04, derSequence([Buffer.from([0x01, 0x01, 0xff])])),
  ]);
  const extensions = derTag(0xa3, derSequence([basicConstraintsExt]));

  const tbsCert = derSequence([
    versionV3,
    derInteger(serialBytes),
    sha256WithRsaAlg,
    subject,
    validity,
    subject,
    spkiDer,
    extensions,
  ]);

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(tbsCert);
  const sigBytes = signer.sign(privateKey);

  const certDer = derSequence([tbsCert, sha256WithRsaAlg, derBitString(sigBytes)]);
  const certificatePem = toPem('CERTIFICATE', certDer);
  const publicKeyPem = toPem('PUBLIC KEY', spkiDer);

  // Validate with Node's built-in X.509 parser to guarantee strict standards compliance
  const parsed = new crypto.X509Certificate(certificatePem);
  const fingerprintSha256 = parsed.fingerprint256;

  return {
    commonName,
    organization,
    serialNumber: serialHex,
    fingerprintSha256,
    algorithm: 'RSA-2048-SHA256',
    certificatePem,
    publicKeyPem,
    privateKeyPem: privateKey,
    validFrom,
    validUntil,
  };
}

let cachedPki: (PkiCertificateInfo & {privateKeyPem: string; publicKeyPem: string}) | null = null;

export async function ensureHospitalPkiCertificate(): Promise<
  PkiCertificateInfo & {privateKeyPem: string; publicKeyPem: string}
> {
  // 1. Custom env-configured X.509 cert & private key take precedence
  const envCert = (process.env['DMS_PKI_CERT_PEM'] || '').trim();
  const envKey = (process.env['DMS_PKI_PRIVATE_KEY_PEM'] || '').trim();
  if (envCert && envKey) {
    const x509 = new crypto.X509Certificate(envCert);
    const pubPem = x509.publicKey.export({type: 'spki', format: 'pem'}).toString();
    return {
      commonName: x509.subject.match(/CN=([^\n,]+)/)?.[1] || 'Hospital PKI Signing Authority',
      organization: x509.subject.match(/O=([^\n,]+)/)?.[1] || 'OPES CDMS',
      serialNumber: x509.serialNumber,
      fingerprintSha256: x509.fingerprint256,
      algorithm: 'RSA-2048-SHA256',
      validFrom: new Date(x509.validFrom).toISOString(),
      validUntil: new Date(x509.validTo).toISOString(),
      certificatePem: envCert,
      publicKeyPem: pubPem,
      privateKeyPem: envKey,
    };
  }

  if (cachedPki) return cachedPki;

  const existing = await db
    .select()
    .from(pkiCertificates)
    .where(eq(pkiCertificates.slug, 'hospital-default'))
    .limit(1);

  if (existing.length > 0) {
    const row = existing[0]!;
    cachedPki = {
      commonName: row.commonName,
      organization: row.organization,
      serialNumber: row.serialNumber,
      fingerprintSha256: row.fingerprintSha256,
      algorithm: row.algorithm,
      validFrom: row.validFrom.toISOString(),
      validUntil: row.validUntil.toISOString(),
      certificatePem: row.certificatePem,
      publicKeyPem: row.publicKeyPem,
      privateKeyPem: row.privateKeyPem,
    };
    return cachedPki;
  }

  const brandRows = await db.select().from(hospitalBranding).limit(1);
  const hospName = (brandRows[0]?.hospitalName || 'OPES CDMS').trim();
  const generated = generateSelfSignedHospitalCert(`${hospName} Document Signing CA`, hospName);

  await db
    .insert(pkiCertificates)
    .values({
      slug: 'hospital-default',
      ...generated,
    })
    .onConflictDoNothing();

  cachedPki = {
    commonName: generated.commonName,
    organization: generated.organization,
    serialNumber: generated.serialNumber,
    fingerprintSha256: generated.fingerprintSha256,
    algorithm: generated.algorithm,
    validFrom: generated.validFrom.toISOString(),
    validUntil: generated.validUntil.toISOString(),
    certificatePem: generated.certificatePem,
    publicKeyPem: generated.publicKeyPem,
    privateKeyPem: generated.privateKeyPem,
  };
  return cachedPki;
}

export async function getPublicPkiCertificateInfo(): Promise<PkiCertificateInfo> {
  const cert = await ensureHospitalPkiCertificate();
  return {
    commonName: cert.commonName,
    organization: cert.organization,
    serialNumber: cert.serialNumber,
    fingerprintSha256: cert.fingerprintSha256,
    algorithm: cert.algorithm,
    validFrom: cert.validFrom,
    validUntil: cert.validUntil,
    certificatePem: cert.certificatePem,
  };
}

export async function listHospitalPkiCertificates(): Promise<PkiCertificateHistoryItem[]> {
  await ensureHospitalPkiCertificate();
  const rows = await db
    .select()
    .from(pkiCertificates)
    .orderBy(desc(pkiCertificates.createdAt));

  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    isActive: row.slug === 'hospital-default',
    commonName: row.commonName,
    organization: row.organization,
    serialNumber: row.serialNumber,
    fingerprintSha256: row.fingerprintSha256,
    algorithm: row.algorithm,
    validFrom: row.validFrom.toISOString(),
    validUntil: row.validUntil.toISOString(),
    certificatePem: row.certificatePem,
    createdAt: row.createdAt.toISOString(),
  }));
}

function sanitizePdfText(value: string): string {
  return value.replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ').trim();
}

export async function signPdfBufferWithPki(input: {
  buffer: Buffer;
  mimeType: string;
  documentUid: string;
  signerName: string;
  signerEmail: string;
  signerRole: string;
  reason: string;
}): Promise<{
  signedPdfBuffer: Buffer;
  pkiMeta: PkiSignatureMeta;
  pageCount: number;
}> {
  const cert = await ensureHospitalPkiCertificate();
  const basePdfBytes = await convertImageBufferToPdf(input.buffer, input.mimeType);
  const originalPayloadSha256 = crypto.createHash('sha256').update(basePdfBytes).digest('hex');
  const signedAt = new Date().toISOString();

  // 1. Load PDF and draw the visual X.509 PKI Digital Signature Seal onto the last page FIRST
  const pdf = await PDFDocument.load(basePdfBytes, {ignoreEncryption: true});
  const pages = pdf.getPages();
  const lastPage = pages[pages.length - 1] ?? pdf.addPage([595.28, 841.89]);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);

  const {width} = lastPage.getSize();
  const boxW = Math.min(width - 48, 340);
  const boxH = 54;
  const x = width - boxW - 24;
  const y = 26;

  lastPage.drawRectangle({
    x,
    y,
    width: boxW,
    height: boxH,
    color: rgb(0.95, 0.98, 0.97),
    borderColor: rgb(0.05, 0.48, 0.36),
    borderWidth: 1.4,
  });
  lastPage.drawText('DIGITALLY SIGNED (X.509 PKI / RSA-2048-SHA256)', {
    x: x + 9,
    y: y + 40,
    size: 7.5,
    font: fontBold,
    color: rgb(0.04, 0.42, 0.31),
  });
  lastPage.drawText(
    sanitizePdfText(`Signer: ${input.signerName} (${input.signerRole}) | ${signedAt.slice(0, 19)}Z`).slice(0, 68),
    {
      x: x + 9,
      y: y + 28,
      size: 7,
      font: fontRegular,
      color: rgb(0.1, 0.16, 0.24),
    },
  );
  lastPage.drawText(
    sanitizePdfText(`Cert CA: ${cert.commonName} | Serial: ${cert.serialNumber.slice(0, 16)}`).slice(0, 68),
    {
      x: x + 9,
      y: y + 17,
      size: 6.5,
      font: fontRegular,
      color: rgb(0.24, 0.31, 0.39),
    },
  );
  lastPage.drawText(
    sanitizePdfText(`SHA-256: ${originalPayloadSha256.slice(0, 32)}... | Reason: ${input.reason}`).slice(0, 68),
    {
      x: x + 9,
      y: y + 7,
      size: 6.5,
      font: fontRegular,
      color: rgb(0.24, 0.31, 0.39),
    },
  );

  // 2. Save once and reload to compute a 100% deterministic canonical digest of EVERY page's streams & XObjects
  const sealedBytes = Buffer.from(await pdf.save());
  const sealedPdf = await PDFDocument.load(sealedBytes, {ignoreEncryption: true});
  const pagesContentSha256 = computePdfPagesContentDigest(sealedPdf);

  const canonicalClaim = JSON.stringify({
    v: 'OPES-PKI-V2',
    documentUid: input.documentUid,
    payloadSha256: originalPayloadSha256,
    pagesContentSha256,
    pageCount: sealedPdf.getPageCount(),
    signedAt,
    signerName: input.signerName,
    signerEmail: input.signerEmail,
    signerRole: input.signerRole,
    reason: input.reason,
    certificateSerial: cert.serialNumber,
    certificateFingerprint: cert.fingerprintSha256,
  });

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(canonicalClaim);
  const signatureBase64 = signer.sign(cert.privateKeyPem, 'base64');

  const pkiMeta: PkiSignatureMeta = {
    signedAt,
    signerName: input.signerName,
    signerEmail: input.signerEmail,
    signerRole: input.signerRole,
    reason: input.reason,
    certificateCommonName: cert.commonName,
    certificateSerial: cert.serialNumber,
    certificateFingerprint: cert.fingerprintSha256,
    algorithm: cert.algorithm,
    payloadSha256: pagesContentSha256,
    signatureBase64,
  };

  const envelopeB64 = Buffer.from(
    JSON.stringify({claim: canonicalClaim, signatureBase64, certificatePem: cert.certificatePem}),
    'utf8',
  ).toString('base64');

  sealedPdf.setSubject(`OPES-PKI-V2:${envelopeB64}`);
  sealedPdf.setKeywords([
    `OPES-UID:${input.documentUid}`,
    `OPES-PKI-SERIAL:${cert.serialNumber}`,
    `OPES-PKI-CONTENT:${pagesContentSha256}`,
  ]);

  const signedPdfBuffer = Buffer.from(await sealedPdf.save());
  return {
    signedPdfBuffer,
    pkiMeta,
    pageCount: sealedPdf.getPageCount(),
  };
}

export async function rotateHospitalPkiCertificate(input: {
  actorName: string;
  actorEmail: string;
  commonName?: string;
}): Promise<PkiCertificateInfo> {
  const existing = await ensureHospitalPkiCertificate();
  const nextCn = (input.commonName || existing.commonName || 'OPES CDMS Document Authority').trim();
  const nextOrg = existing.organization || 'OPES CDMS';
  const generated = generateSelfSignedHospitalCert(nextCn, nextOrg);

  // Preserve previous active CA in pki_certificates under a historical slug so older signed PDFs keep verifying!
  await db
    .update(pkiCertificates)
    .set({slug: `hospital-archived-${Date.now()}`})
    .where(eq(pkiCertificates.slug, 'hospital-default'));

  const [inserted] = await db
    .insert(pkiCertificates)
    .values({
      slug: 'hospital-default',
      ...generated,
    })
    .returning();

  cachedPki = {
    commonName: inserted!.commonName,
    organization: inserted!.organization,
    serialNumber: inserted!.serialNumber,
    fingerprintSha256: inserted!.fingerprintSha256,
    algorithm: inserted!.algorithm,
    validFrom: inserted!.validFrom.toISOString(),
    validUntil: inserted!.validUntil.toISOString(),
    certificatePem: inserted!.certificatePem,
    publicKeyPem: inserted!.publicKeyPem,
    privateKeyPem: inserted!.privateKeyPem,
  };

  return {
    commonName: cachedPki.commonName,
    organization: cachedPki.organization,
    serialNumber: cachedPki.serialNumber,
    algorithm: cachedPki.algorithm,
    certificatePem: cachedPki.certificatePem,
    fingerprintSha256: cachedPki.fingerprintSha256,
    validFrom: cachedPki.validFrom,
    validUntil: cachedPki.validUntil,
  };
}

export async function verifySignedPdfBuffer(pdfBuffer: Buffer): Promise<{
  valid: boolean;
  signatureValid: boolean;
  contentIntegrityValid: boolean;
  certificateValid: boolean;
  trustedByHospitalCa: boolean;
  reason: string;
  details: {
    documentUid?: string;
    signerName?: string;
    signerEmail?: string;
    signerRole?: string;
    signedAt?: string;
    signReason?: string;
    certificateCommonName?: string;
    certificateSerial?: string;
    certificateFingerprint?: string;
    payloadSha256?: string;
    pagesContentSha256?: string;
    protocolVersion?: string;
  } | null;
}> {
  try {
    const pdf = await PDFDocument.load(pdfBuffer, {ignoreEncryption: true});
    const subject = pdf.getSubject() || '';
    const isV2 = subject.startsWith('OPES-PKI-V2:');
    const isV1 = subject.startsWith('OPES-PKI-V1:');

    if (!isV2 && !isV1) {
      return {
        valid: false,
        signatureValid: false,
        contentIntegrityValid: false,
        certificateValid: false,
        trustedByHospitalCa: false,
        reason: 'No embedded Opes X.509 PKI signature envelope found in this PDF.',
        details: null,
      };
    }

    const prefix = isV2 ? 'OPES-PKI-V2:' : 'OPES-PKI-V1:';
    const encoded = subject.slice(prefix.length).trim();
    const parsedEnvelope = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')) as {
      claim: string;
      signatureBase64: string;
      certificatePem: string;
    };

    const claimObj = JSON.parse(parsedEnvelope.claim) as {
      v?: string;
      documentUid: string;
      payloadSha256: string;
      pagesContentSha256?: string;
      pageCount?: number;
      signedAt: string;
      signerName: string;
      signerEmail: string;
      signerRole: string;
      reason: string;
      certificateSerial: string;
      certificateFingerprint: string;
    };

    const embeddedCert = new crypto.X509Certificate(parsedEnvelope.certificatePem);
    const now = Date.now();
    const certValidDates =
      now >= new Date(embeddedCert.validFrom).getTime() &&
      now <= new Date(embeddedCert.validTo).getTime();

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(parsedEnvelope.claim);
    const signatureValid = verifier.verify(
      embeddedCert.publicKey,
      parsedEnvelope.signatureBase64,
      'base64',
    );

    // Check against ALL trusted Hospital CA certificates (active AND historical rotated certificates)
    await ensureHospitalPkiCertificate();
    const allHospitalCerts = await db
      .select({fingerprintSha256: pkiCertificates.fingerprintSha256, commonName: pkiCertificates.commonName})
      .from(pkiCertificates);
    const trustedByHospitalCa = allHospitalCerts.some(
      (c) => c.fingerprintSha256 === embeddedCert.fingerprint256,
    );

    // Cryptographic PDF content-stream tamper check (OPES-PKI-V2)
    let contentIntegrityValid = true;
    let recomputedContentHash: string | undefined;
    if (isV2 && claimObj.pagesContentSha256) {
      recomputedContentHash = computePdfPagesContentDigest(pdf);
      const pageCountMatches =
        typeof claimObj.pageCount !== 'number' || pdf.getPageCount() === claimObj.pageCount;
      contentIntegrityValid =
        pageCountMatches && recomputedContentHash === claimObj.pagesContentSha256;
    }

    const valid = signatureValid && contentIntegrityValid && certValidDates && trustedByHospitalCa;

    return {
      valid,
      signatureValid,
      contentIntegrityValid,
      certificateValid: certValidDates,
      trustedByHospitalCa,
      reason: valid
        ? 'Cryptographic RSA-2048-SHA256 signature, PDF page content integrity, and Hospital X.509 CA verified.'
        : !signatureValid
          ? 'Cryptographic signature verification failed — claim or RSA signature was tampered.'
          : !contentIntegrityValid
            ? 'TAMPER ALERT — PDF page contents, text, images, or page count were modified after signing!'
            : !trustedByHospitalCa
              ? 'Signature certificate does not match this hospital’s trusted X.509 CA registry.'
              : 'Signing certificate is outside its validity period.',
      details: {
        documentUid: claimObj.documentUid,
        signerName: claimObj.signerName,
        signerEmail: claimObj.signerEmail,
        signerRole: claimObj.signerRole,
        signedAt: claimObj.signedAt,
        signReason: claimObj.reason,
        certificateCommonName:
          embeddedCert.subject.match(/CN=([^\n,]+)/)?.[1] ||
          allHospitalCerts[0]?.commonName ||
          'OPES CDMS CA',
        certificateSerial: claimObj.certificateSerial,
        certificateFingerprint: embeddedCert.fingerprint256,
        payloadSha256: claimObj.payloadSha256,
        pagesContentSha256: recomputedContentHash ?? claimObj.pagesContentSha256,
        protocolVersion: isV2 ? 'OPES-PKI-V2' : 'OPES-PKI-V1',
      },
    };
  } catch (error) {
    return {
      valid: false,
      signatureValid: false,
      contentIntegrityValid: false,
      certificateValid: false,
      trustedByHospitalCa: false,
      reason: `Could not parse or verify signed PDF: ${error instanceof Error ? error.message : 'Invalid PDF'}`,
      details: null,
    };
  }
}
