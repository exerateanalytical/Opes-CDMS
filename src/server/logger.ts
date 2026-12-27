/**
 * @module server/logger
 *
 * Enterprise structured JSON logger for OPES CDMS.
 *
 * Emits single-line NDJSON records to stdout/stderr compatible with Cloud Logging,
 * Datadog, Elastic/OpenSearch, and Grafana Loki. Automatically redacts secrets,
 * credentials, tokens, private keys, and raw biometric/signature data URLs before
 * serialization so sensitive payloads never leak into log aggregators.
 */
import crypto from 'node:crypto';
import type {NextFunction, Request, Response} from 'express';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogContext {
  requestId?: string;
  tenantId?: number | null;
  actorEmail?: string;
  actorRole?: string;
  route?: string;
  method?: string;
  statusCode?: number;
  durationMs?: number;
  [key: string]: unknown;
}

const REDACTED_KEY_PATTERN =
  /(pass(word|phrase)?|secret|token|authorization|cookie|apikey|api_key|privatekey|private_key|signaturedataurl|pin|mfa_?secret|client_?secret|access_?key)/i;

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function getMinLevel(): LogLevel {
  const configured = (process.env['LOG_LEVEL'] || 'info').trim().toLowerCase();
  if (configured === 'debug' || configured === 'info' || configured === 'warn' || configured === 'error') {
    return configured;
  }
  return 'info';
}

/**
 * Recursively sanitizes objects and Error instances for structured logging,
 * replacing sensitive key values with `[REDACTED]` and truncating oversized strings.
 *
 * @param value - Arbitrary structured payload or error value.
 * @param depth - Internal recursion guard to avoid circular serialization crashes.
 * @returns JSON-safe redacted representation.
 */
export function redactLogValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return '[MAX_DEPTH]';
  if (value === null || value === undefined) return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      ...(process.env['NODE_ENV'] !== 'production' && value.stack ? {stack: value.stack} : {}),
    };
  }
  if (typeof value === 'string') {
    if (value.startsWith('Bearer ') || value.startsWith('opes1.') || value.startsWith('opesmfa1.')) {
      return '[REDACTED_TOKEN]';
    }
    if (value.startsWith('data:image/') && value.length > 128) {
      return `[DATA_URL:${value.length}B]`;
    }
    return value.length > 1000 ? `${value.slice(0, 1000)}…[truncated]` : value;
  }
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => redactLogValue(item, depth + 1));
  }

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (REDACTED_KEY_PATTERN.test(k)) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = redactLogValue(v, depth + 1);
    }
  }
  return out;
}

/**
 * Formats a single structured JSON log line without side effects.
 */
export function formatStructuredLog(level: LogLevel, message: string, context?: LogContext): string {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    service: 'opes-cdms',
    message,
    ...(context ? (redactLogValue(context) as Record<string, unknown>) : {}),
  };
  return JSON.stringify(payload);
}

function emit(level: LogLevel, message: string, context?: LogContext): void {
  if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[getMinLevel()]) return;
  const line = formatStructuredLog(level, message, context);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}

/** Application-wide structured logger instance. */
export const logger = {
  debug: (message: string, context?: LogContext) => emit('debug', message, context),
  info: (message: string, context?: LogContext) => emit('info', message, context),
  warn: (message: string, context?: LogContext) => emit('warn', message, context),
  error: (message: string, context?: LogContext) => emit('error', message, context),
};

export interface RequestWithCorrelation extends Request {
  requestId?: string;
}

/**
 * Express middleware that attaches an `X-Request-Id` correlation header to every
 * HTTP request/response and logs API completion latency in structured JSON.
 */
export function requestCorrelationMiddleware(
  req: RequestWithCorrelation,
  res: Response,
  next: NextFunction,
): void {
  const incoming = String(req.headers['x-request-id'] || '').trim();
  const requestId =
    incoming && /^[a-zA-Z0-9._-]{6,64}$/.test(incoming)
      ? incoming
      : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = Date.now();
  res.on('finish', () => {
    if (!req.originalUrl.startsWith('/api/')) return;
    const durationMs = Date.now() - startedAt;
    const level: LogLevel =
      res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'debug';
    emit(level, 'http_request_completed', {
      requestId,
      method: req.method,
      route: req.originalUrl.split('?')[0],
      statusCode: res.statusCode,
      durationMs,
    });
  });

  next();
}
