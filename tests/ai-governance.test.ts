import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('OPES Document-Governance AI Guardrails', () => {
  const serviceSrc = read('src/server/services/opes-ai-governance.ts');
  const routeSrc = read('src/server/routes/ai-governance-routes.ts');
  const uiSrc = read('src/components/AiGovernancePanel.tsx');
  const cpanelSrc = read('src/server/cpanel-ops-service.ts');
  const serverSrc = read('server.ts');
  const commandViewSrc = read('src/components/CdmsCommandView.tsx');

  it('uses @google/genai Interactions API server-side only with gemini-helium and store: false', () => {
    expect(serviceSrc).toContain("import {GoogleGenAI} from '@google/genai'");
    expect(serviceSrc).toContain("AI_GOVERNANCE_MODEL = 'gemini-helium'");
    expect(serviceSrc).toContain('ai.interactions.create(');
    expect(serviceSrc).toContain('store: false');
    expect(serviceSrc).toContain('interaction.output_text');
    expect(serviceSrc).toContain("headers: {'User-Agent': 'aistudio-build'}");
    expect(uiSrc).not.toContain('@google/genai');
    expect(uiSrc).not.toContain('GEMINI_API_KEY');
  });

  it('avoids deprecated Gemini API parameters and never masks errors with fake outputs', () => {
    expect(serviceSrc).not.toContain('ai.models.generateContent');
    expect(serviceSrc).not.toContain('thinking_budget');
    expect(serviceSrc).not.toContain('temperature:');
    expect(serviceSrc).not.toContain('top_p:');
    expect(serviceSrc).not.toContain('top_k:');
    expect(serviceSrc).not.toContain('SchemaType');
    expect(serviceSrc).toContain('throw new AiGovernanceError(');
    expect(serviceSrc).toContain('throw mapUpstreamError(err)');
  });

  it('exports all 7 document-governance AI capabilities with human-in-the-loop disclaimers', () => {
    for (const fn of [
      'detectPiiRedactionSuggestions',
      'coachDocumentPreSign',
      'explainClinicalDocumentPlainLanguage',
      'summarizeReferralPacket',
      'draftFormTemplateFromPrompt',
      'explainRegulatoryPackDiff',
      'answerCitedPolicyQuestion',
    ]) {
      expect(serviceSrc).toContain(`export async function ${fn}(`);
    }
    expect(serviceSrc).toContain('Human clinician, privacy officer, or HIM review is required');
  });

  it('protects every AI route with requireAuth, aiAssistEnabled feature flag, and metadata-only audit logs', () => {
    expect(cpanelSrc).toContain('aiAssistEnabled: true');
    expect(routeSrc).toContain("featureFlags['aiAssistEnabled'] === false");
    expect(routeSrc).toContain("action: 'AI_GOVERNANCE_ASSIST'");
    expect(routeSrc).toContain("eq(policyDocuments.status, 'PUBLISHED')");
    expect(routeSrc).toContain('isAdminRole(actor.role)');
    expect(serverSrc).toContain('app.use(createAiGovernanceRouter(withSeed));');

    for (const endpoint of [
      '/api/v1/ai-governance/status',
      '/api/v1/ai-governance/context',
      '/api/v1/ai-governance/settings',
      '/api/v1/ai-governance/pii-redaction-scan',
      '/api/v1/ai-governance/presign-coach',
      '/api/v1/ai-governance/plain-language',
      '/api/v1/ai-governance/referral-summary',
      '/api/v1/ai-governance/draft-template',
      '/api/v1/ai-governance/draft-template/save',
      '/api/v1/ai-governance/pack-diff-explain',
      '/api/v1/ai-governance/policy-qa',
    ]) {
      expect(routeSrc).toContain(`'${endpoint}'`);
      const after = routeSrc.slice(routeSrc.indexOf(`'${endpoint}'`), routeSrc.indexOf(`'${endpoint}'`) + 140);
      expect(after).toContain('requireAuth');
    }
  });

  it('renders no API key input or window.alert/confirm/open in AI Studio UI and wires tab cleanly', () => {
    expect(uiSrc).not.toContain('window.alert');
    expect(uiSrc).not.toContain('window.confirm');
    expect(uiSrc).not.toContain('window.open');
    expect(uiSrc).not.toMatch(/type=["']password["']/i);
    expect(uiSrc).toContain('Human Review Required');
    expect(uiSrc).toContain('Approve & Save to Catalog');
    expect(commandViewSrc).toContain("import {AiGovernancePanel} from './AiGovernancePanel.tsx'");
    expect(commandViewSrc).toContain("{id: 'ai', label: 'AI Studio', icon: Sparkles}");
  });

  it('closes all 6 integration gaps: tenant isolation, rate limit, legacy parity, PDF handoff, stale resets, and editor/palette shortcuts', () => {
    const coreRoutesSrc = read('src/server/routes/core-platform-routes.ts');
    const geminiSrc = read('src/server/gemini.ts');
    const editorSrc = read('src/components/workspace/FormEditorWorkspace.tsx');
    const paletteSrc = read('src/components/CommandPalette.tsx');
    const appSrc = read('src/App.tsx');

    // 1. Multi-tenant isolation on AI governance routes
    expect(routeSrc).toContain('evaluateTenantRecordAccess');
    expect(routeSrc).toContain('Cross-tenant document access denied.');
    expect(routeSrc).toContain('Cross-tenant referral access denied.');

    // 2. PDF byte handoff from AI Studio to ROI Redaction Studio
    expect(uiSrc).toContain('data:application/pdf;base64,${piiPdfBase64}');
    expect(commandViewSrc).toContain('payload.pdfBase64 ? {fileBase64: payload.pdfBase64}');

    // 3. Stale output resets when switching referral/pack
    expect(uiSrc).toContain('setRefResult(null)');
    expect(uiSrc).toContain('setPackDiffResult(null)');

    // 4. Direct Document Editor & Command Palette integration
    expect(editorSrc).toContain('EditorAiAssistModal');
    expect(editorSrc).toContain('AI Pre-Sign Quality Coach');
    expect(editorSrc).toContain('Plain-Language Explainer');
    expect(paletteSrc).toContain("id: 'ai-studio'");
    expect(appSrc).toContain("route === 'ai-studio'");

    // 5. Legacy AI endpoints honor aiAssistEnabled kill-switch and write audit events
    expect(coreRoutesSrc).toContain("featureFlags['aiAssistEnabled'] === false");
    expect(coreRoutesSrc).toContain("feature: 'FIELD_SUGGESTIONS'");
    expect(geminiSrc).toContain("featureFlags['aiAssistEnabled'] === false");
    expect(geminiSrc).toContain("feature: 'DOCUMENT_OCR'");

    // 6. Rate limiter applied to all POST /api/v1/ai-governance/* endpoints
    const postMatches = routeSrc.match(/router\.post\([\s\S]{0,140}?aiSuggestLimiter/g) || [];
    expect(postMatches.length).toBeGreaterThanOrEqual(8);
  });
});
