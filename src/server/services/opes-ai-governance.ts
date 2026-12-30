/**
 * @module server/services/opes-ai-governance
 *
 * Server-side Document-Governance AI engine powered by `@google/genai` Interactions API.
 * Strictly human-in-the-loop (advisory drafts only — never auto-signs, auto-redacts,
 * auto-releases, diagnoses, prescribes, or overwrites finalized records).
 *
 * Privacy & Safety Guarantees:
 * - Uses `store: false` on every call so requests are never stored server-side.
 * - Reads `GEMINI_API_KEY` exclusively from server environment.
 * - Propagates real configuration/upstream HTTP errors via `AiGovernanceError`
 *   (never masks failures with fabricated or heuristic outputs).
 */
import {GoogleGenAI} from '@google/genai';

export const AI_GOVERNANCE_MODEL = 'gemini-helium' as const;
const HUMAN_REVIEW_DISCLAIMER =
  'AI Draft — Human clinician, privacy officer, or HIM review is required before taking action.';

export class AiGovernanceError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'AiGovernanceError';
    this.statusCode = statusCode;
  }
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env['GEMINI_API_KEY']?.trim());
}

function getClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey) {
    throw new AiGovernanceError(
      'GEMINI_API_KEY is not configured on the server. AI governance tools require a valid server-side Gemini API key.',
      503,
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
  });
}

function mapUpstreamError(err: unknown): AiGovernanceError {
  if (err instanceof AiGovernanceError) return err;
  const anyErr = err as {status?: number; statusCode?: number; message?: string};
  const status = Number(anyErr?.status || anyErr?.statusCode || 0);
  const rawMessage = String(anyErr?.message || 'AI request failed.').trim();
  if (status === 401 || status === 403 || /api key|permission|unauthorized/i.test(rawMessage)) {
    return new AiGovernanceError('Gemini API authentication or permission failed on the server.', status === 401 ? 401 : 403);
  }
  if (status === 429 || /quota|rate limit|resource exhausted/i.test(rawMessage)) {
    return new AiGovernanceError('Gemini API rate limit or quota exceeded. Please try again shortly.', 429);
  }
  if (status >= 400 && status < 500) {
    return new AiGovernanceError(rawMessage || 'AI request was rejected by the upstream service.', status);
  }
  return new AiGovernanceError(rawMessage || 'Upstream AI service returned an unexpected error.', 502);
}

async function runStructuredJson<T>(params: {
  systemInstruction: string;
  input: string | Array<{type: 'text'; text: string} | {type: 'document'; mime_type: string; data: string}>;
  schema: Record<string, unknown>;
}): Promise<T> {
  const ai = getClient();
  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: AI_GOVERNANCE_MODEL,
      system_instruction: params.systemInstruction,
      input: params.input,
      generation_config: {thinking_level: 'low'},
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: params.schema,
      },
    });
  } catch (err) {
    throw mapUpstreamError(err);
  }

  const rawText = (interaction.output_text ?? '').trim();
  if (!rawText) {
    throw new AiGovernanceError('Upstream AI service returned an empty response.', 502);
  }
  try {
    return JSON.parse(rawText) as T;
  } catch {
    throw new AiGovernanceError('Upstream AI service returned invalid structured JSON.', 502);
  }
}

function clamp01(value: unknown, fallback = 0): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, Math.round(n * 1000) / 1000));
}

// ─── 1. AI PII Detection for ROI Redaction Studio ────────────────────────────

export interface PiiRedactionFinding {
  category:
    | 'PATIENT_NAME'
    | 'MRN'
    | 'DOB'
    | 'PHONE'
    | 'EMAIL'
    | 'ADDRESS'
    | 'NATIONAL_ID_SSN'
    | 'INSURANCE_ID'
    | 'THIRD_PARTY_NAME'
    | 'OTHER_PHI';
  snippetMasked: string;
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  rationale: string;
  confidence: number;
}

export interface PiiRedactionScanResult {
  findings: PiiRedactionFinding[];
  disclaimer: string;
}

const PII_CATEGORIES = new Set<string>([
  'PATIENT_NAME',
  'MRN',
  'DOB',
  'PHONE',
  'EMAIL',
  'ADDRESS',
  'NATIONAL_ID_SSN',
  'INSURANCE_ID',
  'THIRD_PARTY_NAME',
  'OTHER_PHI',
]);

export async function detectPiiRedactionSuggestions(params: {
  text?: string;
  pdfBase64?: string;
  reason?: string;
}): Promise<PiiRedactionScanResult> {
  const hasPdf = Boolean(params.pdfBase64?.trim());
  const cleanText = String(params.text || '').trim().slice(0, 24000);
  if (!hasPdf && !cleanText) {
    throw new AiGovernanceError('Provide either text content or a PDF file to scan for PII.', 400);
  }

  const instructions = [
    'Scan the provided clinical/administrative record for sensitive personal or protected health identifiers (PII/PHI) that may require redaction prior to external Release of Information (ROI).',
    params.reason ? `Release reason / context: ${params.reason.trim().slice(0, 300)}` : '',
    'IMPORTANT PRIVACY RULE: In `snippetMasked`, return a masked preview only (e.g. "J*** D**", "***-**-4821", "MRN-***91") — never echo full unmasked sensitive identifiers.',
    'For PDF pages, provide normalized bounding boxes (0.0 to 1.0) with origin at TOP-LEFT of the page (x, y, width, height) and 0-based `pageIndex`.',
    'For plain text without PDF coordinates, provide sensible placeholder normalized box coordinates (x=0.08, width=0.5, height=0.03, stacked y) on pageIndex=0 so the privacy officer can review and adjust them in the Redaction Studio.',
    'These are proposals ONLY for human review.',
  ]
    .filter(Boolean)
    .join('\n');

  const input = hasPdf
    ? [
        {
          type: 'document' as const,
          mime_type: 'application/pdf',
          data: params.pdfBase64!.replace(/^data:application\/pdf;base64,/i, '').trim(),
        },
        {
          type: 'text' as const,
          text: instructions + (cleanText ? `\nAdditional text notes:\n${cleanText.slice(0, 6000)}` : ''),
        },
      ]
    : `${instructions}\n\nDocument Text:\n${cleanText}`;

  const parsed = await runStructuredJson<{findings?: unknown[]}>({
    systemInstruction:
      'You are a healthcare HIPAA/GDPR privacy assistant proposing PII/PHI redaction regions for a human ROI privacy officer. Output strictly valid JSON matching the schema. Never reproduce raw unmasked sensitive identifiers in snippetMasked.',
    input,
    schema: {
      type: 'object',
      properties: {
        findings: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              category: {
                type: 'string',
                enum: Array.from(PII_CATEGORIES),
              },
              snippetMasked: {type: 'string'},
              pageIndex: {type: 'integer'},
              x: {type: 'number'},
              y: {type: 'number'},
              width: {type: 'number'},
              height: {type: 'number'},
              rationale: {type: 'string'},
              confidence: {type: 'number'},
            },
            required: ['category', 'snippetMasked', 'pageIndex', 'x', 'y', 'width', 'height', 'rationale', 'confidence'],
          },
        },
      },
      required: ['findings'],
    },
  });

  const list = Array.isArray(parsed.findings) ? parsed.findings : [];
  const findings: PiiRedactionFinding[] = list.slice(0, 60).map((item, idx) => {
    const row = (item || {}) as Record<string, unknown>;
    const cat = String(row['category'] || 'OTHER_PHI').toUpperCase();
    const x = clamp01(row['x'], 0.08);
    const y = clamp01(row['y'], Math.min(0.9, 0.1 + idx * 0.04));
    const width = Math.max(0.02, Math.min(1 - x, clamp01(row['width'], 0.35)));
    const height = Math.max(0.015, Math.min(1 - y, clamp01(row['height'], 0.03)));
    return {
      category: (PII_CATEGORIES.has(cat) ? cat : 'OTHER_PHI') as PiiRedactionFinding['category'],
      snippetMasked: String(row['snippetMasked'] || '[masked]').slice(0, 80),
      pageIndex: Math.max(0, Math.floor(Number(row['pageIndex']) || 0)),
      x,
      y,
      width,
      height,
      rationale: String(row['rationale'] || 'Potential identifier requiring privacy officer verification.').slice(0, 240),
      confidence: clamp01(row['confidence'], 0.7),
    };
  });

  return {
    findings,
    disclaimer: HUMAN_REVIEW_DISCLAIMER,
  };
}

// ─── 2. Pre-Sign Form Quality & Deficiency Coach ─────────────────────────────

export interface PreSignIssue {
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  fieldOrSection: string;
  message: string;
  recommendation: string;
}

export interface PreSignCoachResult {
  readinessScore: number;
  verdict: 'READY' | 'REVIEW_RECOMMENDED' | 'DEFICIENCIES_FOUND';
  issues: PreSignIssue[];
  disclaimer: string;
}

export async function coachDocumentPreSign(params: {
  title: string;
  documentType: string;
  departmentCode: string;
  patientMrn: string;
  patientName: string;
  status: string;
  requiresCosign: boolean;
  hasCosign: boolean;
  formData: Record<string, unknown>;
}): Promise<PreSignCoachResult> {
  const safeFormText = JSON.stringify(params.formData ?? {}).slice(0, 14000);
  const prompt = [
    `Document Title: ${params.title}`,
    `Type: ${params.documentType} | Department: ${params.departmentCode} | Status: ${params.status}`,
    `Patient Identifier Present: name=${Boolean(params.patientName.trim())}, mrn=${Boolean(params.patientMrn.trim())}`,
    `Requires Co-Sign: ${params.requiresCosign} | Co-Signed: ${params.hasCosign}`,
    `Structured Form Content (JSON): ${safeFormText}`,
    '',
    'Review this clinical/hospital document strictly for DOCUMENTATION QUALITY AND COMPLETENESS before submission or signing.',
    'Check for: missing attestations, blank critical consent/risk/alternative fields, inconsistent dates, missing witness/interpreter blocks, vague wording, or missing co-sign readiness.',
    'Do NOT provide medical diagnoses or treatment advice.',
  ].join('\n');

  const parsed = await runStructuredJson<{
    readinessScore?: number;
    verdict?: string;
    issues?: unknown[];
  }>({
    systemInstruction:
      'You are a Health Information Management (HIM) documentation quality coach. Audit form completeness, legal/consent clarity, and attestation readiness without offering medical diagnosis or treatment recommendations. Return strictly valid JSON.',
    input: prompt,
    schema: {
      type: 'object',
      properties: {
        readinessScore: {type: 'integer', description: '0 to 100 documentation completeness score'},
        verdict: {type: 'string', enum: ['READY', 'REVIEW_RECOMMENDED', 'DEFICIENCIES_FOUND']},
        issues: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              severity: {type: 'string', enum: ['HIGH', 'MEDIUM', 'LOW']},
              fieldOrSection: {type: 'string'},
              message: {type: 'string'},
              recommendation: {type: 'string'},
            },
            required: ['severity', 'fieldOrSection', 'message', 'recommendation'],
          },
        },
      },
      required: ['readinessScore', 'verdict', 'issues'],
    },
  });

  const verdictRaw = String(parsed.verdict || 'REVIEW_RECOMMENDED').toUpperCase();
  const verdict: PreSignCoachResult['verdict'] =
    verdictRaw === 'READY' || verdictRaw === 'DEFICIENCIES_FOUND' ? verdictRaw : 'REVIEW_RECOMMENDED';

  const issues: PreSignIssue[] = (Array.isArray(parsed.issues) ? parsed.issues : []).slice(0, 16).map((item) => {
    const row = (item || {}) as Record<string, unknown>;
    const sev = String(row['severity'] || 'MEDIUM').toUpperCase();
    return {
      severity: (sev === 'HIGH' || sev === 'LOW' ? sev : 'MEDIUM') as PreSignIssue['severity'],
      fieldOrSection: String(row['fieldOrSection'] || 'General').slice(0, 120),
      message: String(row['message'] || '').slice(0, 320),
      recommendation: String(row['recommendation'] || '').slice(0, 320),
    };
  });

  return {
    readinessScore: Math.max(0, Math.min(100, Math.round(Number(parsed.readinessScore) || 0))),
    verdict,
    issues,
    disclaimer: HUMAN_REVIEW_DISCLAIMER,
  };
}

// ─── 3. Plain-Language Consent & Discharge Explainer (Multilingual) ─────────

export interface PlainLanguageResult {
  language: string;
  readingLevel: string;
  headline: string;
  plainSummary: string;
  keyPoints: string[];
  questionsForDoctor: string[];
  disclaimer: string;
}

export async function explainClinicalDocumentPlainLanguage(params: {
  title: string;
  documentType: string;
  language: string;
  formSummary: string;
}): Promise<PlainLanguageResult> {
  const cleanSummary = String(params.formSummary || '').trim().slice(0, 16000);
  if (!cleanSummary) {
    throw new AiGovernanceError('Provide document text or select a document to explain.', 400);
  }
  const targetLang = String(params.language || 'English').trim().slice(0, 60) || 'English';

  const parsed = await runStructuredJson<{
    headline?: string;
    plainSummary?: string;
    keyPoints?: unknown[];
    questionsForDoctor?: unknown[];
  }>({
    systemInstruction:
      'You translate and explain clinical consent and discharge documents at a friendly 6th-grade reading level in the requested language. Never add new diagnoses, medication changes, or clinical promises that are not explicitly in the source text. Clearly stay faithful to the original record.',
    input: [
      `Target Language: ${targetLang}`,
      `Document Title: ${params.title}`,
      `Document Type: ${params.documentType}`,
      '',
      `Source Document Content:\n${cleanSummary}`,
      '',
      'Return a clear headline, a short plainSummary paragraph, 4-6 concise keyPoints, and 3-5 helpful questionsForDoctor written in the target language.',
    ].join('\n'),
    schema: {
      type: 'object',
      properties: {
        headline: {type: 'string'},
        plainSummary: {type: 'string'},
        keyPoints: {type: 'array', items: {type: 'string'}},
        questionsForDoctor: {type: 'array', items: {type: 'string'}},
      },
      required: ['headline', 'plainSummary', 'keyPoints', 'questionsForDoctor'],
    },
  });

  return {
    language: targetLang,
    readingLevel: 'Grade 6 (Plain Language)',
    headline: String(parsed.headline || params.title).slice(0, 200),
    plainSummary: String(parsed.plainSummary || '').slice(0, 2500),
    keyPoints: (Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [])
      .map((s) => String(s).trim())
      .filter(Boolean)
      .slice(0, 8),
    questionsForDoctor: (Array.isArray(parsed.questionsForDoctor) ? parsed.questionsForDoctor : [])
      .map((s) => String(s).trim())
      .filter(Boolean)
      .slice(0, 6),
    disclaimer: HUMAN_REVIEW_DISCLAIMER,
  };
}

// ─── 4. Referral Packet Auto-Summarizer ──────────────────────────────────────

export interface ReferralSummaryResult {
  headline: string;
  fiveBulletHandoff: string[];
  missingItemsChecklist: string[];
  disclaimer: string;
}

export async function summarizeReferralPacket(params: {
  packetCode: string;
  urgency: string;
  toFacilityName: string;
  clinicalSummary: string;
  attachedDocs: Array<{title: string; templateCode: string; status: string}>;
}): Promise<ReferralSummaryResult> {
  const docsList =
    params.attachedDocs.length > 0
      ? params.attachedDocs.map((d) => `- ${d.title} (${d.templateCode}, status: ${d.status})`).join('\n')
      : '- No attached document snapshots recorded.';

  const parsed = await runStructuredJson<{
    headline?: string;
    fiveBulletHandoff?: unknown[];
    missingItemsChecklist?: unknown[];
  }>({
    systemInstruction:
      'You prepare structured cross-facility referral handoff briefs strictly from the supplied packet summary and attached record list. Never fabricate labs, diagnoses, medications, or test results not provided in the source packet.',
    input: [
      `Referral Packet: ${params.packetCode}`,
      `Urgency: ${params.urgency}`,
      `Receiving Facility: ${params.toFacilityName}`,
      `Source Summary:\n${params.clinicalSummary.trim().slice(0, 12000) || 'No clinical summary provided.'}`,
      `Attached Documents:\n${docsList}`,
      '',
      'Return exactly 5 concise handoff bullets covering: (1) Reason for referral, (2) Urgency & destination, (3) Documented findings/notes, (4) Attached records summary, (5) Verification/follow-up notes.',
      'Also list any missing documentation items a receiving clinic would typically ask to verify.',
    ].join('\n'),
    schema: {
      type: 'object',
      properties: {
        headline: {type: 'string'},
        fiveBulletHandoff: {type: 'array', items: {type: 'string'}},
        missingItemsChecklist: {type: 'array', items: {type: 'string'}},
      },
      required: ['headline', 'fiveBulletHandoff', 'missingItemsChecklist'],
    },
  });

  return {
    headline: String(parsed.headline || `Referral Handoff: ${params.packetCode}`).slice(0, 220),
    fiveBulletHandoff: (Array.isArray(parsed.fiveBulletHandoff) ? parsed.fiveBulletHandoff : [])
      .map((s) => String(s).trim())
      .filter(Boolean)
      .slice(0, 5),
    missingItemsChecklist: (Array.isArray(parsed.missingItemsChecklist) ? parsed.missingItemsChecklist : [])
      .map((s) => String(s).trim())
      .filter(Boolean)
      .slice(0, 8),
    disclaimer: HUMAN_REVIEW_DISCLAIMER,
  };
}

// ─── 5A. AI Form Builder (Draft Template JSON) ───────────────────────────────

export interface DraftedTemplateResult {
  code: string;
  title: string;
  documentType: string;
  category: string;
  departmentCode: string;
  description: string;
  requiresCosign: boolean;
  schemaJson: {
    sections: Array<{
      id: string;
      title: string;
      fields: Array<{
        key: string;
        label: string;
        type: 'text' | 'textarea' | 'date' | 'time' | 'number' | 'select' | 'radio' | 'checkbox' | 'signature';
        required?: boolean;
        options?: string[];
        placeholder?: string;
        span?: 1 | 2 | 3 | 4;
      }>;
    }>;
  };
  disclaimer: string;
}

const ALLOWED_DOC_TYPES = new Set([
  'NOTE',
  'FORM',
  'CONSENT',
  'REPORT',
  'ORDER',
  'CHECKLIST',
  'ASSESSMENT',
  'CERTIFICATE',
  'PRESCRIPTION',
  'DISCHARGE',
  'CHART',
]);

const ALLOWED_FIELD_TYPES = new Set([
  'text',
  'textarea',
  'date',
  'time',
  'number',
  'select',
  'radio',
  'checkbox',
  'signature',
]);

export async function draftFormTemplateFromPrompt(params: {
  prompt: string;
  departmentCode: string;
}): Promise<DraftedTemplateResult> {
  const cleanPrompt = String(params.prompt || '').trim().slice(0, 4000);
  if (cleanPrompt.length < 10) {
    throw new AiGovernanceError('Describe the form you want to draft in at least 10 characters.', 400);
  }
  const dept = String(params.departmentCode || 'GEN').trim().toUpperCase().slice(0, 16) || 'GEN';

  const parsed = await runStructuredJson<Record<string, unknown>>({
    systemInstruction:
      'You are an OPES CDMS clinical form architect. Convert natural-language requests into clean, structured, printable hospital document template schemas. Use clear snake_case field keys, sensible clinical sections, and include attestation/signature fields where appropriate. Return strictly valid JSON.',
    input: [
      `Target Department Code: ${dept}`,
      `Form Request:\n${cleanPrompt}`,
      '',
      'Generate a complete draft template with 2-5 sections and 3-8 fields per section. Use code format like "AI-DRAFT-..." (uppercase letters, numbers, hyphens).',
    ].join('\n'),
    schema: {
      type: 'object',
      properties: {
        code: {type: 'string'},
        title: {type: 'string'},
        documentType: {type: 'string', enum: Array.from(ALLOWED_DOC_TYPES)},
        category: {type: 'string'},
        description: {type: 'string'},
        requiresCosign: {type: 'boolean'},
        sections: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: {type: 'string'},
              title: {type: 'string'},
              fields: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    key: {type: 'string'},
                    label: {type: 'string'},
                    type: {type: 'string', enum: Array.from(ALLOWED_FIELD_TYPES)},
                    required: {type: 'boolean'},
                    options: {type: 'array', items: {type: 'string'}},
                    placeholder: {type: 'string'},
                    span: {type: 'integer'},
                  },
                  required: ['key', 'label', 'type'],
                },
              },
            },
            required: ['id', 'title', 'fields'],
          },
        },
      },
      required: ['code', 'title', 'documentType', 'category', 'description', 'requiresCosign', 'sections'],
    },
  });

  const rawDocType = String(parsed['documentType'] || 'FORM').toUpperCase();
  const safeCode = String(parsed['code'] || 'AI-FORM-DRAFT')
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'AI-FORM-DRAFT';

  const rawSections = Array.isArray(parsed['sections']) ? parsed['sections'] : [];
  const sections = rawSections.slice(0, 8).map((sec, sIdx) => {
    const s = (sec || {}) as Record<string, unknown>;
    const rawFields = Array.isArray(s['fields']) ? s['fields'] : [];
    return {
      id: String(s['id'] || `section_${sIdx + 1}`)
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .slice(0, 40),
      title: String(s['title'] || `Section ${sIdx + 1}`).slice(0, 120),
      fields: rawFields.slice(0, 16).map((f, fIdx) => {
        const fld = (f || {}) as Record<string, unknown>;
        const rawType = String(fld['type'] || 'text').toLowerCase();
        const type = (ALLOWED_FIELD_TYPES.has(rawType) ? rawType : 'text') as
          | 'text'
          | 'textarea'
          | 'date'
          | 'time'
          | 'number'
          | 'select'
          | 'radio'
          | 'checkbox'
          | 'signature';
        const spanRaw = Math.round(Number(fld['span']) || (type === 'textarea' ? 4 : 2));
        const span = Math.max(1, Math.min(4, spanRaw)) as 1 | 2 | 3 | 4;
        const options = Array.isArray(fld['options'])
          ? fld['options'].map((o) => String(o).trim()).filter(Boolean).slice(0, 20)
          : undefined;
        return {
          key: String(fld['key'] || `field_${sIdx + 1}_${fIdx + 1}`)
            .toLowerCase()
            .replace(/[^a-z0-9_]+/g, '_')
            .slice(0, 48),
          label: String(fld['label'] || `Field ${fIdx + 1}`).slice(0, 140),
          type,
          required: Boolean(fld['required']),
          ...(options && options.length > 0 ? {options} : {}),
          ...(fld['placeholder'] ? {placeholder: String(fld['placeholder']).slice(0, 140)} : {}),
          span,
        };
      }),
    };
  });

  return {
    code: safeCode,
    title: String(parsed['title'] || 'Draft Clinical Form').slice(0, 160),
    documentType: ALLOWED_DOC_TYPES.has(rawDocType) ? rawDocType : 'FORM',
    category: String(parsed['category'] || 'Clinical Governance').slice(0, 80),
    departmentCode: dept,
    description: String(parsed['description'] || cleanPrompt.slice(0, 240)).slice(0, 500),
    requiresCosign: Boolean(parsed['requiresCosign']),
    schemaJson: {sections},
    disclaimer: HUMAN_REVIEW_DISCLAIMER,
  };
}

// ─── 5B. Regulatory Pack Diff Explainer ──────────────────────────────────────

export interface PackDiffExplanationResult {
  executiveSummary: string;
  impactedTeams: string[];
  actionChecklist: string[];
  disclaimer: string;
}

export async function explainRegulatoryPackDiff(params: {
  packCode: string;
  title: string;
  authority: string;
  previousVersion: string;
  latestVersion: string;
  highlightChanges: string[];
}): Promise<PackDiffExplanationResult> {
  const parsed = await runStructuredJson<{
    executiveSummary?: string;
    impactedTeams?: unknown[];
    actionChecklist?: unknown[];
  }>({
    systemInstruction:
      'You are a healthcare regulatory compliance analyst explaining template pack version changes to hospital administrators and HIM teams in plain English. Stick strictly to the supplied changelog items without inventing new regulations.',
    input: [
      `Pack: ${params.title} (${params.packCode})`,
      `Authority: ${params.authority}`,
      `Version Change: ${params.previousVersion || 'None'} -> ${params.latestVersion}`,
      `Changelog Highlights:\n${params.highlightChanges.map((c) => `- ${c}`).join('\n') || '- Version refresh'}`,
      '',
      'Explain what changed in plain English, which hospital teams are impacted, and a concrete rollout checklist.',
    ].join('\n'),
    schema: {
      type: 'object',
      properties: {
        executiveSummary: {type: 'string'},
        impactedTeams: {type: 'array', items: {type: 'string'}},
        actionChecklist: {type: 'array', items: {type: 'string'}},
      },
      required: ['executiveSummary', 'impactedTeams', 'actionChecklist'],
    },
  });

  return {
    executiveSummary: String(parsed.executiveSummary || '').slice(0, 1800),
    impactedTeams: (Array.isArray(parsed.impactedTeams) ? parsed.impactedTeams : [])
      .map((s) => String(s).trim())
      .filter(Boolean)
      .slice(0, 10),
    actionChecklist: (Array.isArray(parsed.actionChecklist) ? parsed.actionChecklist : [])
      .map((s) => String(s).trim())
      .filter(Boolean)
      .slice(0, 10),
    disclaimer: HUMAN_REVIEW_DISCLAIMER,
  };
}

// ─── 6. Cited Policy & SOP Q&A ───────────────────────────────────────────────

export interface PolicySourceDoc {
  policyCode: string;
  title: string;
  version: string;
  departmentCode: string;
  summary: string;
  bodyMarkdown: string;
}

export interface PolicyQaCitation {
  policyCode: string;
  title: string;
  version: string;
  quote: string;
}

export interface PolicyQaResult {
  answer: string;
  citations: PolicyQaCitation[];
  groundedInApprovedPolicies: boolean;
  disclaimer: string;
}

export async function answerCitedPolicyQuestion(params: {
  question: string;
  policies: PolicySourceDoc[];
}): Promise<PolicyQaResult> {
  const cleanQuestion = String(params.question || '').trim().slice(0, 1500);
  if (cleanQuestion.length < 4) {
    throw new AiGovernanceError('Enter a clear policy or SOP question.', 400);
  }
  if (params.policies.length === 0) {
    return {
      answer: 'No published hospital policies are currently available in the repository to answer this question.',
      citations: [],
      groundedInApprovedPolicies: false,
      disclaimer: HUMAN_REVIEW_DISCLAIMER,
    };
  }

  const corpus = params.policies
    .slice(0, 18)
    .map(
      (p) =>
        `=== POLICY ${p.policyCode} | v${p.version} | ${p.title} (${p.departmentCode}) ===\nSummary: ${p.summary}\n${p.bodyMarkdown.slice(0, 2200)}`,
    )
    .join('\n\n');

  const validCodes = new Map(params.policies.map((p) => [p.policyCode, p]));

  const parsed = await runStructuredJson<{
    answer?: string;
    groundedInApprovedPolicies?: boolean;
    citations?: unknown[];
  }>({
    systemInstruction:
      'You are a strict hospital policy librarian. Answer ONLY using the provided approved policy documents. If the answer is not explicitly supported by the provided policies, state clearly that no approved policy covers the question and set groundedInApprovedPolicies=false with citations=[]. Always include exact policyCode, title, version, and a short verbatim quote for every claim.',
    input: [
      `Question: ${cleanQuestion}`,
      '',
      'Approved Policy Corpus:',
      corpus,
    ].join('\n'),
    schema: {
      type: 'object',
      properties: {
        answer: {type: 'string'},
        groundedInApprovedPolicies: {type: 'boolean'},
        citations: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              policyCode: {type: 'string'},
              title: {type: 'string'},
              version: {type: 'string'},
              quote: {type: 'string'},
            },
            required: ['policyCode', 'title', 'version', 'quote'],
          },
        },
      },
      required: ['answer', 'groundedInApprovedPolicies', 'citations'],
    },
  });

  const citations: PolicyQaCitation[] = (Array.isArray(parsed.citations) ? parsed.citations : [])
    .map((c) => {
      const row = (c || {}) as Record<string, unknown>;
      const code = String(row['policyCode'] || '').trim();
      const matched = validCodes.get(code);
      if (!matched) return null;
      return {
        policyCode: matched.policyCode,
        title: matched.title,
        version: matched.version,
        quote: String(row['quote'] || '').slice(0, 320),
      };
    })
    .filter((c): c is PolicyQaCitation => c !== null)
    .slice(0, 8);

  return {
    answer: String(parsed.answer || '').slice(0, 3000),
    citations,
    groundedInApprovedPolicies: Boolean(parsed.groundedInApprovedPolicies) && citations.length > 0,
    disclaimer: HUMAN_REVIEW_DISCLAIMER,
  };
}
