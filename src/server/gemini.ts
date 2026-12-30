import {GoogleGenAI} from '@google/genai';
import type {DocumentTemplate, FieldSuggestionItem} from '../shared/types.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {getCpanelOpsSettings} from './cpanel-ops-service.ts';
import {extractLocalDocumentOcr} from './local-ocr.ts';

function getClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
  });
}

export async function suggestFormFieldValues(params: {
  template: DocumentTemplate;
  formData: Record<string, unknown>;
  clinicalContext: string;
}): Promise<FieldSuggestionItem[]> {
  const ai = getClient();

  const candidateFields = params.template.schemaJson.sections
    .flatMap((section) =>
      section.fields
        .filter(
          (f) =>
            f.type !== 'signature' &&
            f.type !== 'vitals_grid' &&
            f.type !== 'medication_table' &&
            f.type !== 'lab_grid',
        )
        .map((f) => ({
          key: f.key,
          label: f.label,
          section: section.title,
          type: f.type,
          options: f.options ?? undefined,
          currentValue: params.formData[f.key] ?? '',
        })),
    )
    .slice(0, 45);

  const filledSummary = candidateFields
    .filter((f) => String(f.currentValue).trim().length > 0)
    .map((f) => `- ${f.label} (${f.key}): ${String(f.currentValue)}`)
    .join('\n');

  const emptyFields = candidateFields
    .filter((f) => String(f.currentValue).trim().length === 0)
    .map(
      (f) =>
        `- key="${f.key}" | label="${f.label}" | type=${f.type}${f.options ? ` | options=[${f.options.join(', ')}]` : ''}`,
    )
    .join('\n');

  const prompt = [
    `Clinical Document: ${params.template.title} (${params.template.code}, ${params.template.documentType})`,
    `Department: ${params.template.departmentCode}`,
    params.clinicalContext.trim()
      ? `Clinician Brief / Dictation:\n${params.clinicalContext.trim()}`
      : 'Clinician Brief: Not provided; suggest clean, safe, standard clinical documentation wording or template-appropriate entries for key blank fields.',
    filledSummary ? `Already Filled Fields:\n${filledSummary}` : 'Already Filled Fields: None yet.',
    `Empty Eligible Fields:\n${emptyFields || 'None'}`,
    '',
    'Propose up to 8 high-value, clinically sound suggestions strictly for empty eligible fields listed above.',
    'For select/radio fields, ONLY pick an exact string from options[]. For checkbox/checklist_row, return "true" or "false".',
    'Never invent patient identifiers (name, MRN, DOB). Return concise, objective documentation drafts that the clinician can review and edit.',
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are a clinical documentation assistant helping licensed clinicians complete structured hospital forms quickly and accurately. Only output valid JSON matching the requested schema. Keep each suggestion concise, clinically safe, and clearly labeled as a draft for clinician review.',
    input: prompt,
    generation_config: {thinking_level: 'low'},
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            fieldKey: {type: 'string', description: 'Exact key from Empty Eligible Fields'},
            label: {type: 'string', description: 'Exact field label'},
            suggestedValue: {type: 'string', description: 'Suggested clinical draft value'},
            rationale: {type: 'string', description: 'Brief 1-sentence reason for the suggestion'},
          },
          required: ['fieldKey', 'label', 'suggestedValue', 'rationale'],
        },
      },
    },
  });

  const text = interaction.output_text?.trim() || '[]';
  const parsed = JSON.parse(text) as unknown;
  if (!Array.isArray(parsed)) return [];

  const validKeys = new Map(candidateFields.map((f) => [f.key, f]));
  return parsed
    .filter(
      (item): item is FieldSuggestionItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as FieldSuggestionItem).fieldKey === 'string' &&
        validKeys.has((item as FieldSuggestionItem).fieldKey) &&
        typeof (item as FieldSuggestionItem).suggestedValue === 'string',
    )
    .map((item) => ({
      fieldKey: item.fieldKey,
      label: validKeys.get(item.fieldKey)?.label ?? item.label,
      suggestedValue: item.suggestedValue,
      rationale: String(item.rationale ?? ''),
    }))
    .slice(0, 8);
}

const ALLOWED_OCR_CATEGORIES = new Set<string>([
  'SCANNED_CONSENT',
  'LAB_FAX',
  'REFERRAL',
  'INSURANCE_CARD',
  'VENDOR_CONTRACT',
  'ACCREDITATION',
  'OTHER',
]);

export async function extractDocumentOcr(params: {
  base64Data: string;
  mimeType: string;
  fileName: string;
}): Promise<import('../shared/types.ts').OcrExtractionResult> {
  try {
    const ops = await getCpanelOpsSettings();
    if (ops.featureFlags['aiAssistEnabled'] === false) {
      return extractLocalDocumentOcr(params);
    }
  } catch {
    // Fall back safely to local OCR if settings lookup fails
    return extractLocalDocumentOcr(params);
  }
  if (!process.env['GEMINI_API_KEY']?.trim()) {
    return extractLocalDocumentOcr(params);
  }
  const started = Date.now();
  try {
    const ai = getClient();
    const isPdf = params.mimeType === 'application/pdf';
    const mediaPart = isPdf
      ? {
          type: 'document' as const,
          mime_type: 'application/pdf',
          data: params.base64Data,
        }
      : {
          type: 'image' as const,
          mime_type: params.mimeType,
          data: params.base64Data,
        };

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an enterprise healthcare document OCR & indexing engine for OPES CDMS. Transcribe all legible text faithfully without fabricating missing data, write a 1-2 sentence clinical/administrative summary, classify the document category, detect any patient name, patient MRN, or vendor name if explicitly present in the file, and suggest 3-6 concise lowercase search tags.',
      input: [
        mediaPart,
        {
          type: 'text',
          text: `Perform complete OCR extraction and document metadata indexing on "${params.fileName}". Return strictly valid JSON matching the schema. If a field such as patient name, MRN, or vendor is not present in the document, return an empty string "".`,
        },
      ],
      generation_config: {thinking_level: 'low'},
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            ocrText: {type: 'string', description: 'Complete verbatim extracted text from the document'},
            summary: {type: 'string', description: 'Concise 1-2 sentence summary of the document'},
            suggestedCategory: {
              type: 'string',
              enum: [
                'SCANNED_CONSENT',
                'LAB_FAX',
                'REFERRAL',
                'INSURANCE_CARD',
                'VENDOR_CONTRACT',
                'ACCREDITATION',
                'OTHER',
              ],
            },
            detectedPatientName: {type: 'string'},
            detectedPatientMrn: {type: 'string'},
            detectedVendorName: {type: 'string'},
            suggestedTags: {
              type: 'array',
              items: {type: 'string'},
            },
          },
          required: [
            'ocrText',
            'summary',
            'suggestedCategory',
            'detectedPatientName',
            'detectedPatientMrn',
            'detectedVendorName',
            'suggestedTags',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const cat = String(parsed.suggestedCategory || 'OTHER').toUpperCase();
    const tags = Array.isArray(parsed.suggestedTags)
      ? parsed.suggestedTags
          .map((t) => String(t).trim().toLowerCase())
          .filter((t) => t.length > 0)
          .slice(0, 8)
      : [];

    await appendChainedAuditEvent({
      action: 'AI_GOVERNANCE_ASSIST',
      actorName: 'OPES OCR Engine',
      actorEmail: 'system-ocr@opes-cdms.local',
      details: {
        feature: 'DOCUMENT_OCR',
        model: 'gemini-helium',
        store: false,
        status: 'SUCCESS',
        durationMs: Date.now() - started,
        mimeType: params.mimeType,
        humanReviewRequired: true,
      },
    }).catch(() => undefined);

    return {
      ocrText: String(parsed.ocrText || '').trim(),
      summary: String(parsed.summary || '').trim(),
      suggestedCategory: (ALLOWED_OCR_CATEGORIES.has(cat)
        ? cat
        : 'OTHER') as import('../shared/types.ts').VaultFileCategory,
      detectedPatientName: String(parsed.detectedPatientName || '').trim(),
      detectedPatientMrn: String(parsed.detectedPatientMrn || '').trim(),
      detectedVendorName: String(parsed.detectedVendorName || '').trim(),
      suggestedTags: tags,
    };
  } catch {
    await appendChainedAuditEvent({
      action: 'AI_GOVERNANCE_ASSIST',
      actorName: 'OPES OCR Engine',
      actorEmail: 'system-ocr@opes-cdms.local',
      details: {
        feature: 'DOCUMENT_OCR',
        model: 'gemini-helium',
        store: false,
        status: 'ERROR',
        durationMs: Date.now() - started,
        mimeType: params.mimeType,
      },
    }).catch(() => undefined);
    return extractLocalDocumentOcr(params);
  }
}

