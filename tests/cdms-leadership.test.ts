import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {
  ACCREDITATION_FRAMEWORKS,
  DEFAULT_ROI_REDACTION_ITEMS,
  REGULATORY_TEMPLATE_PACKS,
  computePaperAndHoursSaved,
  computeSlaStatus,
  doesRoutingRuleMatch,
  pickEffectiveRoutingRule,
  summarizeRedactionChecklist,
  validateVisitPacketConsistency,
} from '../src/shared/cdms-leadership.ts';

describe('CDMS Industry-Leader Governance & Portability Helpers', () => {
  it('defines accreditation frameworks and regulatory template packs with diffs', () => {
    expect(ACCREDITATION_FRAMEWORKS.length).toBeGreaterThanOrEqual(5);
    expect(REGULATORY_TEMPLATE_PACKS.length).toBeGreaterThanOrEqual(5);
    for (const pack of REGULATORY_TEMPLATE_PACKS) {
      expect(pack.packCode).toBeTruthy();
      expect(pack.latestVersion).not.toBe(pack.previousVersion);
      expect(pack.highlightChanges.length).toBeGreaterThan(0);
    }
  });

  it('matches conditional routing rules by priority and flags', () => {
    const rules = [
      {departmentCode: 'ALL', documentType: 'ALL', riskLevel: 'ANY', priority: 100, isActive: true, slaHours: 24},
      {departmentCode: 'SURG', documentType: 'CONSENT', riskLevel: 'HIGH', priority: 10, isActive: true, slaHours: 2},
      {departmentCode: 'SURG', documentType: 'CONSENT', riskLevel: 'HIGH', priority: 1, isActive: false, slaHours: 1},
    ];
    expect(doesRoutingRuleMatch(rules[1]!, {departmentCode: 'SURG', documentType: 'CONSENT', riskLevel: 'HIGH'})).toBe(true);
    expect(doesRoutingRuleMatch(rules[1]!, {departmentCode: 'OPD', documentType: 'NOTE', riskLevel: 'STANDARD'})).toBe(false);
    const chosen = pickEffectiveRoutingRule(rules, {departmentCode: 'SURG', documentType: 'CONSENT', riskLevel: 'HIGH'});
    expect(chosen?.slaHours).toBe(2);
  });

  it('computes SLA status accurately across on-track, at-risk, and breached states', () => {
    const now = Date.parse('2026-12-28T12:00:00Z');
    expect(computeSlaStatus('2026-12-28T11:00:00Z', 10, now).status).toBe('ON_TRACK');
    expect(computeSlaStatus('2026-12-28T03:00:00Z', 10, now).status).toBe('AT_RISK');
    expect(computeSlaStatus('2026-12-27T12:00:00Z', 10, now).status).toBe('BREACHED');
  });

  it('calculates paper/time/cost savings and ROI redaction completion gates', () => {
    const impact = computePaperAndHoursSaved({
      digitalDocuments: 100,
      finalizedDocuments: 80,
      referralPackets: 10,
      roiFulfilled: 5,
    });
    expect(impact.paperPagesSaved).toBe(500);
    expect(impact.adminHoursSaved).toBeGreaterThan(10);
    expect(impact.estimatedCostSavedUsd).toBeGreaterThan(150);

    expect(summarizeRedactionChecklist(DEFAULT_ROI_REDACTION_ITEMS).allComplete).toBe(false);
    const allDone = DEFAULT_ROI_REDACTION_ITEMS.map((item) => ({...item, checked: true}));
    expect(summarizeRedactionChecklist(allDone).allComplete).toBe(true);
  });

  it('validates cross-form Visit Packet consistency and extracts autofill values', () => {
    const clean = validateVisitPacketConsistency([
      {id: 1, uid: 'DOC-1', title: 'Intake', templateCode: 'T1', status: 'FINALIZED', patientName: 'Jane Doe', patientMrn: 'MRN-1', formData: {bloodType: 'O+'}},
      {id: 2, uid: 'DOC-2', title: 'Consent', templateCode: 'T2', status: 'FINALIZED', patientName: 'Jane Doe', patientMrn: 'MRN-1', formData: {allergy: 'None'}},
    ]);
    expect(clean.valid).toBe(true);
    expect(clean.autofill['bloodType']).toBe('O+');
    expect(clean.autofill['allergy']).toBe('None');

    const bad = validateVisitPacketConsistency([
      {id: 1, uid: 'DOC-1', title: 'Intake', templateCode: 'T1', status: 'FINALIZED', patientName: 'Jane Doe', patientMrn: 'MRN-1'},
      {id: 2, uid: 'DOC-2', title: 'Consent', templateCode: 'T2', status: 'DRAFT', patientName: 'Jane Doe', patientMrn: 'MRN-9', requiresCosign: true},
    ]);
    expect(bad.valid).toBe(false);
    expect(bad.issues.some((i) => i.code === 'MRN_MISMATCH')).toBe(true);
    expect(bad.issues.some((i) => i.code === 'MISSING_COSIGN')).toBe(true);
  });

  it('ships all self-hosted engines, mobile panel, white paper, and clean header-only passcodes', () => {
    for (const file of [
      'src/components/CdmsCommandView.tsx',
      'src/components/PublicReferralView.tsx',
      'src/components/PublicRoiDeliveryView.tsx',
      'src/server/routes/cdms-leadership-routes.ts',
      'src/server/services/opes-tsa-service.ts',
      'src/server/services/opes-dispatch-service.ts',
      'src/server/services/opes-binder-zip.ts',
      'src/server/services/opes-pdf-redactor.ts',
      'src/server/services/opes-template-pack-installer.ts',
      'expo-app/src/components/ComplianceHubPanel.tsx',
      'docs/OPES_CDMS_WHITE_PAPER.md',
    ]) {
      expect(existsSync(file), `Missing ${file}`).toBe(true);
      const src = readFileSync(file, 'utf8');
      expect(src).not.toMatch(/window\.(alert|confirm|open)\s*\(/);
    }

    const routeSrc = readFileSync('src/server/routes/cdms-leadership-routes.ts', 'utf8');
    expect(routeSrc).toContain("req.headers['x-referral-passcode']");
    expect(routeSrc).toContain("req.headers['x-roi-passcode']");
    expect(routeSrc).not.toContain("req.query['passcode']");

    const dispatchSrc = readFileSync('src/server/services/opes-dispatch-service.ts', 'utf8');
    expect(dispatchSrc).toContain('isPrivateOrBlockedHost');

    const wp = readFileSync('docs/OPES_CDMS_WHITE_PAPER.md', 'utf8');
    expect(wp).toContain('Complete Platform Module Catalog');
    expect(wp).toContain('Ed25519');
    expect(wp).toContain('careRcmBillingEnabled: false');
  });

  it('wires end-to-end routing enforcement, binder diffs/logs, retention cold-archive, digests, OCR packet autofill, HL7/FHIR push-back, and mobile route', async () => {
    const {buildFhirDocumentReferencePayload, buildHl7MdmPayload} = await import('../src/server/services/opes-dispatch-service.ts');
    const {checkRoutingCosignRequirement} = await import('../src/server/services/opes-routing-enforcer.ts');

    const hl7 = buildHl7MdmPayload({
      ingestCode: 'BRG-001',
      qrSealCode: 'QR-123',
      patientMrn: 'MRN-42',
      patientName: 'Alice Test',
      documentTitle: 'Operative Note',
      contentHash: 'a'.repeat(64),
      sealedBy: 'dr@example.com',
      timestampIso: '2026-12-28T12:00:00Z',
    });
    expect(hl7).toContain('MDM^T02');
    expect(hl7).toContain('MRN-42');
    expect(hl7).toContain('QR-123');

    const fhir = buildFhirDocumentReferencePayload({
      ingestCode: 'BRG-001',
      qrSealCode: 'QR-123',
      patientMrn: 'MRN-42',
      contentHash: 'b'.repeat(64),
      sealedBy: 'dr@example.com',
      timestampIso: '2026-12-28T12:00:00Z',
    });
    expect(fhir['resourceType']).toBe('DocumentReference');
    expect(fhir['docStatus']).toBe('final');

    expect(
      checkRoutingCosignRequirement({
        approvalMeta: {routingRuleApplied: {ruleCode: 'R1', ruleName: 'Surg Consent', requiredExtraRole: 'DEPT_HEAD', slaHours: 2, dueAt: '', escalationEmail: 'head@hosp.org', delegatedToEmail: 'delegate@hosp.org', delegatedToName: 'Dr Delegate'}},
        signerRole: 'NURSE',
        signerEmail: 'nurse@hosp.org',
      }).allowed,
    ).toBe(false);
    expect(
      checkRoutingCosignRequirement({
        approvalMeta: {routingRuleApplied: {ruleCode: 'R1', ruleName: 'Surg Consent', requiredExtraRole: 'DEPT_HEAD', slaHours: 2, dueAt: '', escalationEmail: 'head@hosp.org', delegatedToEmail: 'delegate@hosp.org', delegatedToName: 'Dr Delegate'}},
        signerRole: 'PHYSICIAN',
        signerEmail: 'delegate@hosp.org',
      }).allowed,
    ).toBe(true);

    for (const file of [
      'src/server/services/opes-routing-enforcer.ts',
      'src/server/services/opes-retention-scheduler.ts',
      'src/server/services/opes-executive-digest.ts',
      'expo-app/app/compliance-hub.tsx',
    ]) {
      expect(existsSync(file), `Missing ${file}`).toBe(true);
    }

    const zipSrc = readFileSync('src/server/services/opes-binder-zip.ts', 'utf8');
    expect(zipSrc).toContain('05_VERSION_DIFFS.json');
    expect(zipSrc).toContain('06_SHARE_AND_VIEW_LOGS.csv');

    const ocrSrc = readFileSync('src/server/routes/clinical-ocr-routes.ts', 'utf8');
    expect(ocrSrc).toContain('packetValidation');
    expect(ocrSrc).toContain('validateVisitPacketConsistency');

    const execSrc = readFileSync('expo-app/app/executive.tsx', 'utf8');
    expect(execSrc).toContain('/compliance-hub');
  });
});

