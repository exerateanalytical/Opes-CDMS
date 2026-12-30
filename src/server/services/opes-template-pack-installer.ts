/**
 * @module server/services/opes-template-pack-installer
 *
 * Provisions real, usable clinical form templates inside `document_templates`
 * when a hospital installs or upgrades a Regulatory Template Pack (WHO, JCI,
 * ISO 15189, MINSANTE, Maternal Safety). Safely ensures referenced department
 * codes exist before inserting templates.
 */
import {eq} from 'drizzle-orm';
import {db} from '../../db/index.ts';
import {departments, documentTemplates} from '../../db/schema.ts';
import type {RegulatoryTemplatePack} from '../../shared/cdms-leadership.ts';

function slugifyCode(packCode: string, idx: number): string {
  const base = packCode.replace(/[^A-Z0-9]/gi, '').slice(0, 10).toUpperCase();
  return `PK-${base}-${String(idx + 1).padStart(2, '0')}`;
}

function buildPackFormSchema(pack: RegulatoryTemplatePack, formTitle: string) {
  return {
    version: pack.latestVersion,
    authority: pack.authority,
    packCode: pack.packCode,
    sections: [
      {
        title: 'Patient & Encounter Verification',
        fields: [
          {key: 'patient_name', label: 'Patient Full Name', type: 'text', required: true},
          {key: 'patient_mrn', label: 'Medical Record Number (MRN)', type: 'text', required: true},
          {key: 'two_identifier_verified', label: 'Two-identifier verification completed', type: 'checkbox', required: true},
          {key: 'assessment_date', label: 'Date / Time', type: 'date', required: true},
        ],
      },
      {
        title: formTitle,
        fields: [
          {key: 'clinical_summary', label: 'Clinical Findings / Procedure Summary', type: 'textarea', required: true},
          {key: 'risk_level', label: 'Risk Classification', type: 'select', options: ['STANDARD', 'HIGH', 'CRITICAL'], required: true},
          {key: 'safety_checks_complete', label: `Compliant with ${pack.authority} v${pack.latestVersion} checklist`, type: 'checkbox', required: true},
          {key: 'language_interpreter_used', label: 'Interpreter / Translator used (if applicable)', type: 'checkbox', required: false},
        ],
      },
      {
        title: 'Attestation & Signatures',
        fields: [
          {key: 'clinician_name', label: 'Responsible Clinician Name & Role', type: 'text', required: true},
          {key: 'witness_name', label: 'Witness / Co-Signer Name (if required)', type: 'text', required: false},
          {key: 'clinician_signature', label: 'Clinician Signature', type: 'signature', required: true},
        ],
      },
    ],
  };
}

export async function provisionTemplatesForPack(input: {
  pack: RegulatoryTemplatePack;
  actorEmail: string;
}): Promise<{insertedCount: number; updatedCount: number; codes: string[]}> {
  const {pack, actorEmail} = input;
  const fallbackDept = 'GEN';

  const existingDepts = await db.select({code: departments.code}).from(departments);
  const deptSet = new Set(existingDepts.map((d) => d.code.toUpperCase()));
  const deptCode =
    pack.departmentCodes.find((c) => deptSet.has(c.toUpperCase()))?.toUpperCase() ||
    (deptSet.has(fallbackDept) ? fallbackDept : existingDepts[0]?.code || 'GEN');

  let insertedCount = 0;
  let updatedCount = 0;
  const codes: string[] = [];

  for (let i = 0; i < pack.keyForms.length; i++) {
    const formTitle = pack.keyForms[i]!;
    const code = slugifyCode(pack.packCode, i);
    codes.push(code);
    const description = `[${pack.authority} · ${pack.packCode} v${pack.latestVersion}] ${pack.summary}`;
    const schemaJson = buildPackFormSchema(pack, formTitle);

    const [existing] = await db
      .select({id: documentTemplates.id})
      .from(documentTemplates)
      .where(eq(documentTemplates.code, code))
      .limit(1);

    if (existing) {
      await db
        .update(documentTemplates)
        .set({
          title: formTitle,
          currentVersion: pack.latestVersion,
          description,
          schemaJson,
          updatedAt: new Date(),
        })
        .where(eq(documentTemplates.id, existing.id));
      updatedCount += 1;
    } else {
      await db.insert(documentTemplates).values({
        code,
        title: formTitle,
        departmentCode: deptCode,
        documentType: /consent/i.test(formTitle) ? 'CONSENT' : /certificate/i.test(formTitle) ? 'CERTIFICATE' : /checklist|guide/i.test(formTitle) ? 'CHECKLIST' : 'FORM',
        category: pack.authority,
        currentVersion: pack.latestVersion,
        status: 'ACTIVE',
        description,
        retentionYears: pack.packCode.includes('ISO') ? 10 : 7,
        requiresCosign: /high-risk|transfusion|consent/i.test(formTitle),
        isCustom: true,
        createdByEmail: actorEmail,
        schemaJson,
      });
      insertedCount += 1;
    }
  }

  return {insertedCount, updatedCount, codes};
}
