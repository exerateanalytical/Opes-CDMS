/**
 * @module server/routes/form-suggestions-routes
 *
 * Doctor & staff clinical form/field suggestion workflow with strict server-side
 * duplicate-form prevention. Existing templates cannot be re-suggested as new forms
 * (returns HTTP 409 with matching catalog templates), while existing forms can always
 * receive structured field/section improvement requests.
 */
import express from 'express';
import {desc, eq, ne} from 'drizzle-orm';
import {z} from 'zod';
import {db} from '../../db/index.ts';
import {documentTemplates, formSuggestions} from '../../db/schema.ts';
import {requireAuth, type AuthRequest} from '../../middleware/auth.ts';
import {upsertUser} from '../repository.ts';
import {getCurrentTenantId} from '../tenant-context.ts';
import {withSeed} from './route-context.ts';

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'at',
  'by',
  'clinical',
  'document',
  'for',
  'form',
  'forms',
  'from',
  'general',
  'hospital',
  'in',
  'medical',
  'new',
  'of',
  'on',
  'or',
  'patient',
  'record',
  'sheet',
  'standard',
  'template',
  'the',
  'to',
  'with',
]);

function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stemToken(token: string): string {
  if (token.length > 5 && token.endsWith('ies')) return `${token.slice(0, -3)}y`;
  if (token.length > 4 && token.endsWith('es')) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1);
  return token;
}

function tokenizeSignificant(raw: string): string[] {
  const norm = normalizeText(raw);
  if (!norm) return [];
  const words = norm
    .split(' ')
    .map((w) => stemToken(w))
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  if (words.length === 0) {
    return norm
      .split(' ')
      .map((w) => stemToken(w))
      .filter((w) => w.length >= 2);
  }
  return Array.from(new Set(words));
}

function computeTitleSimilarity(
  queryTitle: string,
  candidateTitle: string,
  candidateCode: string,
  queryDept?: string,
  candidateDept?: string,
): {score: number; exact: boolean; reason: string} {
  const qNorm = normalizeText(queryTitle);
  const cNorm = normalizeText(candidateTitle);
  const cCodeNorm = normalizeText(candidateCode);

  if (!qNorm || !cNorm) return {score: 0, exact: false, reason: ''};

  if (qNorm === cNorm || qNorm === cCodeNorm) {
    return {score: 1, exact: true, reason: 'Exact match in existing form catalog'};
  }

  const qTokens = tokenizeSignificant(queryTitle);
  const cTokens = tokenizeSignificant(candidateTitle);
  if (qTokens.length === 0 || cTokens.length === 0) {
    return {score: 0, exact: false, reason: ''};
  }

  const qSet = new Set(qTokens);
  const cSet = new Set(cTokens);
  let overlap = 0;
  for (const t of qSet) {
    if (cSet.has(t)) overlap += 1;
  }

  // Also check significant stripped-title equality (e.g. "SOAP Note Form" vs "SOAP Note")
  const qSigPhrase = qTokens.slice().sort().join(' ');
  const cSigPhrase = cTokens.slice().sort().join(' ');
  if (qSigPhrase === cSigPhrase && qTokens.length >= 1) {
    return {score: 0.98, exact: true, reason: 'Matches existing form title in catalog'};
  }

  const union = new Set([...qTokens, ...cTokens]).size;
  const jaccard = union > 0 ? overlap / union : 0;
  const containment = overlap / Math.min(qSet.size, cSet.size);
  const sameDept =
    Boolean(queryDept) &&
    Boolean(candidateDept) &&
    queryDept!.toUpperCase() !== 'ALL' &&
    queryDept!.toUpperCase() === candidateDept!.toUpperCase();

  // Direct substring match when the shorter phrase has at least 2 meaningful words
  if (
    (cNorm.includes(qNorm) || qNorm.includes(cNorm)) &&
    Math.min(qTokens.length, cTokens.length) >= 2 &&
    containment >= 0.85
  ) {
    return {
      score: Math.max(0.88, jaccard),
      exact: true,
      reason: 'An existing form already covers this title',
    };
  }

  const weightedScore = jaccard * 0.72 + containment * 0.28 + (sameDept && overlap >= 2 ? 0.08 : 0);

  if (jaccard >= 0.62 || (sameDept && jaccard >= 0.5 && overlap >= 2)) {
    return {
      score: Math.min(0.95, weightedScore),
      exact: true,
      reason: 'Very close match already exists in the form catalog',
    };
  }

  return {
    score: Math.min(0.8, weightedScore),
    exact: false,
    reason: overlap >= 1 ? 'Related existing form' : '',
  };
}

export interface DuplicateMatchTemplate {
  code: string;
  title: string;
  departmentCode: string;
  documentType: string;
  category: string;
  similarity: number;
  exact: boolean;
  reason: string;
}

export interface DuplicateCheckResult {
  exists: boolean;
  reason: string;
  exactMatch: DuplicateMatchTemplate | null;
  similarTemplates: DuplicateMatchTemplate[];
  similarSuggestions: Array<{
    id: number;
    suggestionUid: string;
    proposedTitle: string;
    departmentCode: string;
    status: string;
    upvotes: number;
    similarity: number;
  }>;
}

async function checkFormDuplicates(
  proposedTitle: string,
  departmentCode?: string,
): Promise<DuplicateCheckResult> {
  const trimmed = proposedTitle.trim();
  if (trimmed.length < 3) {
    return {
      exists: false,
      reason: '',
      exactMatch: null,
      similarTemplates: [],
      similarSuggestions: [],
    };
  }

  const [allTemplates, existingSuggestions] = await Promise.all([
    db
      .select({
        code: documentTemplates.code,
        title: documentTemplates.title,
        departmentCode: documentTemplates.departmentCode,
        documentType: documentTemplates.documentType,
        category: documentTemplates.category,
      })
      .from(documentTemplates),
    db
      .select({
        id: formSuggestions.id,
        suggestionUid: formSuggestions.suggestionUid,
        proposedTitle: formSuggestions.proposedTitle,
        departmentCode: formSuggestions.departmentCode,
        status: formSuggestions.status,
        upvotes: formSuggestions.upvotes,
      })
      .from(formSuggestions)
      .where(ne(formSuggestions.status, 'DECLINED')),
  ]);

  const templateMatches: DuplicateMatchTemplate[] = [];
  for (const tpl of allTemplates) {
    const sim = computeTitleSimilarity(
      trimmed,
      tpl.title,
      tpl.code,
      departmentCode,
      tpl.departmentCode,
    );
    if (sim.exact || sim.score >= 0.42) {
      templateMatches.push({
        code: tpl.code,
        title: tpl.title,
        departmentCode: tpl.departmentCode,
        documentType: tpl.documentType,
        category: tpl.category,
        similarity: Math.round(sim.score * 100),
        exact: sim.exact,
        reason: sim.reason,
      });
    }
  }
  templateMatches.sort((a, b) => {
    if (a.exact !== b.exact) return a.exact ? -1 : 1;
    return b.similarity - a.similarity;
  });

  const suggestionMatches: DuplicateCheckResult['similarSuggestions'] = [];
  for (const sug of existingSuggestions) {
    if (!sug.proposedTitle) continue;
    const sim = computeTitleSimilarity(
      trimmed,
      sug.proposedTitle,
      sug.suggestionUid,
      departmentCode,
      sug.departmentCode,
    );
    if (sim.exact || sim.score >= 0.55) {
      suggestionMatches.push({
        id: sug.id,
        suggestionUid: sug.suggestionUid,
        proposedTitle: sug.proposedTitle,
        departmentCode: sug.departmentCode,
        status: sug.status,
        upvotes: sug.upvotes,
        similarity: Math.round(sim.score * 100),
      });
    }
  }
  suggestionMatches.sort((a, b) => b.similarity - a.similarity);

  const exactMatch = templateMatches.find((m) => m.exact) ?? null;
  const duplicatePendingSuggestion = suggestionMatches.find((s) => s.similarity >= 85) ?? null;

  const exists = Boolean(exactMatch || duplicatePendingSuggestion);
  const reason = exactMatch
    ? `A matching form ("${exactMatch.title}" · ${exactMatch.code}) already exists in the catalog. Please open it or suggest field improvements to it instead.`
    : duplicatePendingSuggestion
      ? `A matching new-form request ("${duplicatePendingSuggestion.proposedTitle}" · ${duplicatePendingSuggestion.suggestionUid}) is already open. Please upvote that request instead.`
      : '';

  return {
    exists,
    reason,
    exactMatch,
    similarTemplates: templateMatches.slice(0, 6),
    similarSuggestions: suggestionMatches.slice(0, 4),
  };
}

const suggestedFieldSchema = z.object({
  label: z.string().trim().min(2).max(140),
  fieldType: z
    .enum(['text', 'textarea', 'number', 'date', 'time', 'select', 'checkbox', 'radio', 'signature'])
    .default('text'),
  section: z.string().trim().max(120).optional().default('General'),
  required: z.boolean().optional().default(false),
  notes: z.string().trim().max(300).optional().default(''),
});

const createSuggestionSchema = z.object({
  suggestionType: z.enum(['NEW_FORM', 'IMPROVE_EXISTING']),
  targetTemplateCode: z.string().trim().max(80).optional().default(''),
  proposedTitle: z.string().trim().max(180).optional().default(''),
  departmentCode: z.string().trim().max(32).optional().default('GEN'),
  documentType: z.string().trim().max(40).optional().default('FORM'),
  suggestedFields: z.array(suggestedFieldSchema).max(30).optional().default([]),
  rationale: z.string().trim().min(6, 'Please provide a brief clinical rationale (at least 6 characters).').max(2000),
});

const reviewSuggestionSchema = z.object({
  status: z.enum(['PENDING', 'UNDER_REVIEW', 'APPROVED', 'IMPLEMENTED', 'DECLINED']),
  reviewNote: z.string().trim().max(1000).optional().default(''),
});

const REVIEWER_ROLES = new Set([
  'ADMIN',
  'SUPER_ADMIN',
  'HOSPITAL_ADMIN',
  'MEDICAL_DIRECTOR',
  'CLINICAL_LEAD',
  'HIM_OFFICER',
  'DEPARTMENT_HEAD',
]);

export function createFormSuggestionsRouter(): express.Router {
  const router = express.Router();

  /**
   * GET /api/v1/form-suggestions/check-duplicate
   * Real-time catalog duplicate check before proposing a new form.
   */
  router.get('/api/v1/form-suggestions/check-duplicate', withSeed, requireAuth, async (req, res) => {
    try {
      const title = typeof req.query['title'] === 'string' ? req.query['title'] : '';
      const departmentCode =
        typeof req.query['departmentCode'] === 'string' ? req.query['departmentCode'] : undefined;
      const result = await checkFormDuplicates(title, departmentCode);
      res.json(result);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to check form catalog for duplicates.',
      });
    }
  });

  /**
   * GET /api/v1/form-suggestions
   * Lists clinical form & field improvement suggestions.
   */
  router.get('/api/v1/form-suggestions', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const typeFilter = typeof req.query['type'] === 'string' ? req.query['type'].toUpperCase() : 'ALL';
      const statusFilter = typeof req.query['status'] === 'string' ? req.query['status'].toUpperCase() : 'ALL';
      const mineOnly = req.query['mine'] === 'true';

      const rows = await db
        .select()
        .from(formSuggestions)
        .orderBy(desc(formSuggestions.upvotes), desc(formSuggestions.createdAt))
        .limit(200);

      const filtered = rows.filter((row) => {
        if (typeFilter !== 'ALL' && row.suggestionType !== typeFilter) return false;
        if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
        if (mineOnly && row.submittedByEmail.toLowerCase() !== actor.email.toLowerCase()) return false;
        return true;
      });

      res.json({
        suggestions: filtered,
        canReview: REVIEWER_ROLES.has(actor.role.toUpperCase()),
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load form suggestions.',
      });
    }
  });

  /**
   * POST /api/v1/form-suggestions
   * Creates a new form proposal (strictly blocked with HTTP 409 if an existing
   * catalog template already matches) or an improvement / new-fields request for
   * an existing template.
   */
  router.post('/api/v1/form-suggestions', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = createSuggestionSchema.safeParse(req.body);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        res.status(400).json({
          error: firstIssue?.message || 'Invalid form suggestion payload.',
          issues: parsed.error.issues,
        });
        return;
      }

      const payload = parsed.data;
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const tenantId = getCurrentTenantId();

      let targetTemplateCode = '';
      let targetTemplateTitle = '';
      let proposedTitle = payload.proposedTitle.trim();
      let departmentCode = (payload.departmentCode || 'GEN').toUpperCase();
      let documentType = (payload.documentType || 'FORM').toUpperCase();

      if (payload.suggestionType === 'NEW_FORM') {
        if (proposedTitle.length < 4) {
          res.status(400).json({
            error: 'Please enter a descriptive proposed form title (at least 4 characters).',
          });
          return;
        }
        // STRICT SERVER-SIDE DUPLICATE GUARD
        const dupCheck = await checkFormDuplicates(proposedTitle, departmentCode);
        if (dupCheck.exists) {
          res.status(409).json({
            code: 'FORM_ALREADY_EXISTS',
            error: dupCheck.reason,
            exactMatch: dupCheck.exactMatch,
            similarTemplates: dupCheck.similarTemplates,
            similarSuggestions: dupCheck.similarSuggestions,
          });
          return;
        }
      } else {
        // IMPROVE_EXISTING
        const requestedCode = payload.targetTemplateCode.trim();
        if (!requestedCode) {
          res.status(400).json({
            error: 'Please select the existing form template you want to improve.',
          });
          return;
        }
        const [tpl] = await db
          .select({
            code: documentTemplates.code,
            title: documentTemplates.title,
            departmentCode: documentTemplates.departmentCode,
            documentType: documentTemplates.documentType,
          })
          .from(documentTemplates)
          .where(eq(documentTemplates.code, requestedCode));

        if (!tpl) {
          res.status(404).json({
            error: `Form template "${requestedCode}" was not found in the catalog.`,
          });
          return;
        }
        targetTemplateCode = tpl.code;
        targetTemplateTitle = tpl.title;
        departmentCode = tpl.departmentCode;
        documentType = tpl.documentType;
        if (!proposedTitle) {
          proposedTitle = `Improve: ${tpl.title}`;
        }
        if (payload.suggestedFields.length === 0 && payload.rationale.trim().length < 12) {
          res.status(400).json({
            error: 'Please add at least one proposed field or describe the clinical improvement needed.',
          });
          return;
        }
      }

      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
      const suggestionUid = `SUG-${stamp}-${rand}`;

      const [created] = await db
        .insert(formSuggestions)
        .values({
          suggestionUid,
          tenantId,
          suggestionType: payload.suggestionType,
          targetTemplateCode,
          targetTemplateTitle,
          proposedTitle,
          departmentCode,
          documentType,
          suggestedFieldsJson: payload.suggestedFields,
          rationale: payload.rationale.trim(),
          status: 'PENDING',
          submittedByEmail: actor.email,
          submittedByName: actor.displayName || actor.email,
          submittedByRole: actor.role,
          upvotes: 1,
          upvotedByJson: actor.email ? [actor.email.toLowerCase()] : [],
        })
        .returning();

      res.status(201).json({suggestion: created});
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to submit form suggestion.',
      });
    }
  });

  /**
   * POST /api/v1/form-suggestions/:id/upvote
   * Toggles a colleague endorsement on an open suggestion.
   */
  router.post('/api/v1/form-suggestions/:id/upvote', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({error: 'Invalid suggestion ID.'});
        return;
      }
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      const emailKey = actor.email.toLowerCase();

      const [existing] = await db
        .select()
        .from(formSuggestions)
        .where(eq(formSuggestions.id, id));
      if (!existing) {
        res.status(404).json({error: 'Suggestion not found.'});
        return;
      }

      const voters = Array.isArray(existing.upvotedByJson) ? [...existing.upvotedByJson] : [];
      const idx = voters.indexOf(emailKey);
      let nextVoters: string[];
      if (idx >= 0) {
        nextVoters = voters.filter((v) => v !== emailKey);
      } else {
        nextVoters = [...voters, emailKey];
      }

      const [updated] = await db
        .update(formSuggestions)
        .set({
          upvotedByJson: nextVoters,
          upvotes: Math.max(0, nextVoters.length),
          updatedAt: new Date(),
        })
        .where(eq(formSuggestions.id, id))
        .returning();

      res.json({suggestion: updated});
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to update endorsement.',
      });
    }
  });

  /**
   * PATCH /api/v1/form-suggestions/:id
   * Clinical governance review & status transition (RBAC-enforced).
   */
  router.patch('/api/v1/form-suggestions/:id', withSeed, requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({error: 'Invalid suggestion ID.'});
        return;
      }
      const actor = await upsertUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);
      if (!REVIEWER_ROLES.has(actor.role.toUpperCase())) {
        res.status(403).json({
          error: 'Only clinical leads, HIM officers, or administrators can review form suggestions.',
        });
        return;
      }

      const parsed = reviewSuggestionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({error: 'Invalid review update payload.'});
        return;
      }

      const [updated] = await db
        .update(formSuggestions)
        .set({
          status: parsed.data.status,
          reviewNote: parsed.data.reviewNote.trim(),
          reviewedByName: actor.displayName || actor.email,
          reviewedByEmail: actor.email,
          reviewedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(formSuggestions.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({error: 'Suggestion not found.'});
        return;
      }

      res.json({suggestion: updated});
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to update suggestion status.',
      });
    }
  });

  return router;
}
