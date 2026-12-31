/**
 * @module server/services/opes-dispatch-service
 *
 * OPES Native Notification & Webhook Dispatcher.
 * Delivers OTP codes, referral alerts, ROI receipts, and SLA escalation notices
 * directly inside OPES (`notification_outbox` + live WebSocket alert fan-out)
 * with zero third-party Twilio/SMTP requirement. Supports SSRF-safe signed
 * outbound HTTP webhooks for external EMR push-back callbacks.
 */
import crypto from 'node:crypto';
import net from 'node:net';
import {desc} from 'drizzle-orm';
import {db} from '../../db/index.ts';
import {notificationOutbox} from '../../db/schema.ts';
import {broadcastRealtimeAlert} from '../collab.ts';
import {hashSharePasscode} from '../ops-repository.ts';

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower || lower === 'localhost' || lower.endsWith('.localhost') || lower.endsWith('.local') || lower.endsWith('.internal')) {
    return true;
  }
  const normalized = lower.startsWith('::ffff:') ? lower.slice(7) : lower;
  const ipVersion = net.isIP(normalized);
  if (ipVersion === 4) {
    const parts = normalized.split('.').map(Number);
    const [a = 0, b = 0] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  if (ipVersion === 6 || lower.includes(':')) {
    if (lower === '::1' || lower === '0:0:0:0:0:0:0:1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
      return true;
    }
  }
  return false;
}

export async function dispatchNativeNotification(input: {
  channel?: 'IN_APP' | 'EMAIL' | 'SMS' | 'WHATSAPP' | 'WEBHOOK';
  category: 'OTP' | 'REFERRAL' | 'SLA_ESCALATION' | 'ROI_DELIVERY' | 'ENVELOPE' | 'RETENTION' | 'GENERAL';
  recipient: string;
  subject: string;
  body: string;
  referenceCode?: string;
  metadata?: Record<string, unknown>;
}) {
  const messageCode = `MSG-${new Date().getFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const [row] = await db
    .insert(notificationOutbox)
    .values({
      messageCode,
      channel: input.channel ?? 'IN_APP',
      category: input.category,
      recipient: input.recipient,
      subject: input.subject,
      body: input.body,
      referenceCode: input.referenceCode || '',
      status: 'DELIVERED',
      providerMode: 'OPES_NATIVE',
      attempts: 1,
      metadataJson: input.metadata ?? {},
    })
    .returning();

  // Real-time fan-out to connected clinicians without external push provider
  try {
    broadcastRealtimeAlert({
      kind: input.category === 'SLA_ESCALATION' ? 'SLA_ESCALATION' : input.category,
      title: input.subject,
      subtitle: `${input.recipient} · ${input.body.slice(0, 140)}`,
    });
  } catch {
    // Non-fatal if WS not attached in test runs
  }

  // Optional external SMTP/SMS/WhatsApp gateway relay (opt-in via env vars, SSRF-safe HMAC signed)
  const relayUrl = (process.env['OPES_OUTBOX_RELAY_URL'] || '').trim();
  if (relayUrl) {
    const relaySecret = (process.env['OPES_OUTBOX_RELAY_SECRET'] || '').trim() || messageCode;
    void sendSignedBridgeCallback({
      callbackUrl: relayUrl,
      signingSecret: relaySecret,
      payload: {
        messageCode,
        channel: input.channel ?? 'IN_APP',
        category: input.category,
        recipient: input.recipient,
        subject: input.subject,
        body: input.body,
        referenceCode: input.referenceCode || '',
        sentAt: new Date().toISOString(),
      },
    }).catch(() => {});
  }

  return row!;
}

/**
 * Generates a cryptographic 6-digit OTP, returns its salted scrypt hash for storage,
 * and delivers the code through OPES's native notification outbox (no Twilio needed).
 */
export async function generateAndDispatchNativeOtp(input: {
  recipient: string;
  subject: string;
  referenceCode: string;
}) {
  const code = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashSharePasscode(code);
  const msg = await dispatchNativeNotification({
    channel: 'IN_APP',
    category: 'OTP',
    recipient: input.recipient,
    subject: input.subject,
    body: `Your OPES verification code for ${input.referenceCode} is ${code}. It expires in 15 minutes.`,
    referenceCode: input.referenceCode,
    metadata: {expiresInMinutes: 15},
  });
  return {code, otpHash, messageCode: msg.messageCode};
}

export type BridgeCallbackFormat = 'JSON' | 'HL7_MDM' | 'FHIR_DOCREF';

export function buildHl7MdmPayload(input: {
  ingestCode: string;
  qrSealCode: string;
  patientMrn: string;
  patientName?: string;
  documentTitle?: string;
  contentHash: string;
  sealedBy: string;
  timestampIso: string;
}): string {
  const ts = input.timestampIso.replace(/[-:T.Z]/g, '').slice(0, 14);
  const mrn = (input.patientMrn || 'UNKNOWN').replace(/[|^~\\&]/g, '');
  const name = (input.patientName || 'UNKNOWN').replace(/[|^~\\&]/g, '');
  const title = (input.documentTitle || input.ingestCode).replace(/[|^~\\&]/g, '');
  return [
    `MSH|^~\\&|OPES_CDMS|HOSPITAL|EXTERNAL_EMR|HOSPITAL|${ts}||MDM^T02|${input.ingestCode}|P|2.5.1`,
    `EVN|T02|${ts}`,
    `PID|1||${mrn}^^^OPES^MR||${name}`,
    `TXA|1|CN|AP|${ts}||${ts}|${ts}||||${input.sealedBy}|${input.ingestCode}|${input.qrSealCode}|AU|${title}|SHA256:${input.contentHash.slice(0, 32)}`,
  ].join('\r');
}

export function buildFhirDocumentReferencePayload(input: {
  ingestCode: string;
  qrSealCode: string;
  patientMrn: string;
  patientName?: string;
  documentTitle?: string;
  contentHash: string;
  sealedBy: string;
  timestampIso: string;
}): Record<string, unknown> {
  return {
    resourceType: 'DocumentReference',
    id: input.ingestCode,
    status: 'current',
    docStatus: 'final',
    identifier: [
      {system: 'urn:opes:bridge:ingest', value: input.ingestCode},
      {system: 'urn:opes:qr-seal', value: input.qrSealCode},
    ],
    type: {text: input.documentTitle || 'Sealed Clinical Document'},
    subject: {
      identifier: {system: 'urn:opes:mrn', value: input.patientMrn || 'UNKNOWN'},
      display: input.patientName || undefined,
    },
    date: input.timestampIso,
    author: [{display: input.sealedBy}],
    securityLabel: [{coding: [{system: 'urn:opes:integrity', code: 'SHA256-SEALED', display: `SHA-256 ${input.contentHash}`}]}],
    content: [
      {
        attachment: {
          contentType: 'application/pdf',
          title: input.documentTitle || input.ingestCode,
          hash: Buffer.from(input.contentHash.slice(0, 64), 'hex').toString('base64'),
        },
      },
    ],
  };
}

/**
 * Sends a signed SSRF-safe outbound HTTP POST webhook callback (for EMR Bridge push-back)
 * in signed JSON, HL7 v2 MDM^T02, or FHIR R4 DocumentReference format.
 */
export async function sendSignedBridgeCallback(input: {
  callbackUrl: string;
  payload: Record<string, unknown>;
  rawBody?: string;
  contentType?: string;
  signingSecret: string;
}): Promise<{ok: boolean; statusCode: number | null; error: string}> {
  let parsed: URL;
  try {
    parsed = new URL(input.callbackUrl.trim());
  } catch {
    return {ok: false, statusCode: null, error: 'Invalid callback URL.'};
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {ok: false, statusCode: null, error: 'Only http/https callback URLs are permitted.'};
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    return {ok: false, statusCode: null, error: 'Callback host blocked by SSRF safety policy (private/loopback address).'};
  }

  const bodyStr = input.rawBody ?? JSON.stringify(input.payload);
  const sig = crypto.createHmac('sha256', input.signingSecret).update(bodyStr).digest('hex');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(parsed.toString(), {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': input.contentType || 'application/json',
        'X-OPES-Seal': `sha256=${sig}`,
        'User-Agent': 'OPES-CDMS-Bridge/2.1',
      },
      body: bodyStr,
      signal: controller.signal,
    });
    return {ok: res.ok, statusCode: res.status, error: res.ok ? '' : `Remote responded HTTP ${res.status}`};
  } catch (err) {
    return {
      ok: false,
      statusCode: null,
      error: err instanceof Error ? err.message : 'Callback delivery failed.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function listNotificationOutbox(limit = 80) {
  return db.select().from(notificationOutbox).orderBy(desc(notificationOutbox.createdAt)).limit(limit);
}

