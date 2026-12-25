import crypto from 'node:crypto';

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  return `{${sortedKeys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
}

export function computeDocumentHash(payload: {
  templateCode: string;
  templateVersion: string;
  patientName: string;
  patientMrn: string;
  patientDob: string;
  formData: Record<string, unknown>;
}): string {
  const canonical = stableStringify({
    templateCode: payload.templateCode,
    templateVersion: payload.templateVersion,
    patientName: payload.patientName.trim(),
    patientMrn: payload.patientMrn.trim(),
    patientDob: payload.patientDob.trim(),
    formData: payload.formData,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function generateVerificationCode(): string {
  return `MCV-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

export function generateDocumentUid(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `DOC-${year}-${suffix}`;
}

export function maskPatientName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'Blank / Handwritten Template';
  return trimmed
    .split(/\s+/)
    .map((part) => (part.length <= 2 ? `${part[0] ?? ''}*` : `${part.slice(0, 2)}${'*'.repeat(Math.min(part.length - 2, 4))}`))
    .join(' ');
}

export function maskMrn(mrn: string): string {
  const trimmed = mrn.trim();
  if (!trimmed) return 'Unassigned';
  if (trimmed.length <= 4) return '****';
  return `${'*'.repeat(trimmed.length - 4)}${trimmed.slice(-4)}`;
}
