/**
 * @module server/services/sms-messaging-service
 *
 * Outbound SMS / WhatsApp (Twilio & Africa's Talking) and Expo Push Notification
 * dispatch service. Credentials are read strictly from server-side process.env.
 */

export type SmsProviderId = 'twilio' | 'africastalking' | 'none';

export interface MessagingProviderSummary {
  smsProvider: SmsProviderId;
  smsConfigured: boolean;
  whatsappConfigured: boolean;
  expoPushEnabled: boolean;
  fromIdentifier: string;
}

export interface SendSmsResult {
  delivered: boolean;
  provider: SmsProviderId;
  channel: 'SMS' | 'WHATSAPP';
  messageId?: string;
  error?: string;
}

const PHONE_E164_REGEX = /^\+?[1-9]\d{6,15}$/;

export function normalizePhoneNumber(raw: string): string | null {
  const cleaned = String(raw || '').replace(/[\s\-().]/g, '').replace(/^00/, '+');
  if (!PHONE_E164_REGEX.test(cleaned)) return null;
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

export function getMessagingProviderSummary(): MessagingProviderSummary {
  const explicit = String(process.env['SMS_PROVIDER'] || '').trim().toLowerCase();
  const hasTwilio = Boolean(
    process.env['TWILIO_ACCOUNT_SID']?.trim() &&
      process.env['TWILIO_AUTH_TOKEN']?.trim() &&
      process.env['TWILIO_FROM_NUMBER']?.trim(),
  );
  const hasAt = Boolean(
    process.env['AFRICASTALKING_API_KEY']?.trim() && process.env['AFRICASTALKING_USERNAME']?.trim(),
  );

  let smsProvider: SmsProviderId = 'none';
  if (explicit === 'twilio' && hasTwilio) smsProvider = 'twilio';
  else if (explicit === 'africastalking' && hasAt) smsProvider = 'africastalking';
  else if (hasTwilio) smsProvider = 'twilio';
  else if (hasAt) smsProvider = 'africastalking';

  const whatsappFrom = process.env['TWILIO_WHATSAPP_FROM']?.trim() || '';

  return {
    smsProvider,
    smsConfigured: smsProvider !== 'none',
    whatsappConfigured: hasTwilio && Boolean(whatsappFrom),
    expoPushEnabled: true,
    fromIdentifier:
      smsProvider === 'twilio'
        ? process.env['TWILIO_FROM_NUMBER']?.trim() || ''
        : smsProvider === 'africastalking'
          ? process.env['AFRICASTALKING_SENDER_ID']?.trim() || 'OPESCDMS'
          : '',
  };
}

export async function sendClinicalSmsOrWhatsapp(params: {
  to: string;
  body: string;
  channel?: 'SMS' | 'WHATSAPP';
}): Promise<SendSmsResult> {
  const channel = params.channel ?? 'SMS';
  const to = normalizePhoneNumber(params.to);
  if (!to) {
    return {
      delivered: false,
      provider: 'none',
      channel,
      error: 'Enter a valid international phone number (e.g. +2348012345678).',
    };
  }
  const messageBody = String(params.body || '').trim().slice(0, 640);
  if (!messageBody) {
    return {delivered: false, provider: 'none', channel, error: 'Message body cannot be empty.'};
  }

  const summary = getMessagingProviderSummary();
  if (channel === 'WHATSAPP' && !summary.whatsappConfigured) {
    return {
      delivered: false,
      provider: summary.smsProvider,
      channel,
      error: 'Twilio WhatsApp credentials (TWILIO_WHATSAPP_FROM) are not configured on the server.',
    };
  }
  if (summary.smsProvider === 'none') {
    return {
      delivered: false,
      provider: 'none',
      channel,
      error: 'No SMS gateway configured. Set TWILIO_* or AFRICASTALKING_* variables in server environment.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    if (summary.smsProvider === 'twilio') {
      const sid = process.env['TWILIO_ACCOUNT_SID']!.trim();
      const authToken = process.env['TWILIO_AUTH_TOKEN']!.trim();
      const from =
        channel === 'WHATSAPP'
          ? `whatsapp:${process.env['TWILIO_WHATSAPP_FROM']!.trim().replace(/^whatsapp:/, '')}`
          : process.env['TWILIO_FROM_NUMBER']!.trim();
      const target = channel === 'WHATSAPP' ? `whatsapp:${to}` : to;
      const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`;
      const form = new URLSearchParams({To: target, From: from, Body: messageBody});
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${authToken}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => ({}))) as {sid?: string; message?: string};
      if (!res.ok) {
        return {
          delivered: false,
          provider: 'twilio',
          channel,
          error: json.message || `Twilio HTTP ${res.status}`,
        };
      }
      return {delivered: true, provider: 'twilio', channel, messageId: json.sid};
    }

    // Africa's Talking REST API
    const apiKey = process.env['AFRICASTALKING_API_KEY']!.trim();
    const username = process.env['AFRICASTALKING_USERNAME']!.trim();
    const senderId = process.env['AFRICASTALKING_SENDER_ID']?.trim();
    const isSandbox = username.toLowerCase() === 'sandbox';
    const endpoint = isSandbox
      ? 'https://api.sandbox.africastalking.com/version1/messaging'
      : 'https://api.africastalking.com/version1/messaging';
    const form = new URLSearchParams({username, to, message: messageBody});
    if (senderId) form.set('from', senderId);

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        apiKey,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: controller.signal,
    });
    const json = (await res.json().catch(() => ({}))) as {
      SMSMessageData?: {Recipients?: Array<{messageId?: string; status?: string}>};
    };
    if (!res.ok) {
      return {delivered: false, provider: 'africastalking', channel, error: `Africa's Talking HTTP ${res.status}`};
    }
    const first = json.SMSMessageData?.Recipients?.[0];
    return {
      delivered: true,
      provider: 'africastalking',
      channel,
      messageId: first?.messageId || 'at-dispatched',
    };
  } catch (err) {
    return {
      delivered: false,
      provider: summary.smsProvider,
      channel,
      error: err instanceof Error ? err.message : 'SMS dispatch failed',
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Dispatches real push notifications to registered Expo mobile devices via Expo Push API.
 */
export async function sendExpoPushNotifications(
  messages: Array<{
    to: string;
    title: string;
    body: string;
    data?: Record<string, unknown>;
    priority?: 'default' | 'normal' | 'high';
  }>,
): Promise<{sent: number; failed: number}> {
  const valid = messages.filter((m) => /^ExponentPushToken\[.+\]$/.test(m.to) || /^ExpoPushToken\[.+\]$/.test(m.to));
  if (valid.length === 0) return {sent: 0, failed: 0};

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(
        valid.map((m) => ({
          to: m.to,
          sound: 'default',
          title: m.title.slice(0, 120),
          body: m.body.slice(0, 280),
          data: m.data ?? {},
          priority: m.priority ?? 'high',
        })),
      ),
      signal: controller.signal,
    });
    if (!res.ok) return {sent: 0, failed: valid.length};
    return {sent: valid.length, failed: 0};
  } catch {
    return {sent: 0, failed: valid.length};
  } finally {
    clearTimeout(timeout);
  }
}
