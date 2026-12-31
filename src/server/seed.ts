import {eq, sql} from 'drizzle-orm';
import {db, withDbRetry} from '../db/index.ts';
import {
  auditEvents,
  departments,
  documentComments,
  documentInstances,
  documentTemplates,
  documentVersions,
  hospitalBranding,
} from '../db/schema.ts';
import {DEFAULT_BRANDING} from '../shared/types.ts';
import {SEED_DEPARTMENTS, SEED_TEMPLATES} from './catalog-data.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {computeDocumentHash, generateVerificationCode} from './hash.ts';
import {seedDemoStaffAccounts} from './staff-repository.ts';

let seedPromise: Promise<void> | null = null;
let seeded = false;

export async function ensureSeeded(): Promise<void> {
  if (seeded) return;
  if (!seedPromise) {
    seedPromise = runSeed()
      .then(() => {
        seeded = true;
      })
      .catch((error) => {
        seedPromise = null;
        throw error;
      });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  await withDbRetry(() =>
    db
      .insert(hospitalBranding)
      .values({
        slug: 'default',
        ...DEFAULT_BRANDING,
        certificateSealConfig: (DEFAULT_BRANDING.certificateSealConfig ?? null) as Record<string, unknown> | null,
      })
      .onConflictDoNothing({target: hospitalBranding.slug}),
  );

  await seedDemoStaffAccounts();

  for (const dept of SEED_DEPARTMENTS) {
    await db
      .insert(departments)
      .values(dept)
      .onConflictDoUpdate({
        target: departments.code,
        set: {
          name: dept.name,
          description: dept.description,
          floorWing: dept.floorWing,
          sortOrder: dept.sortOrder,
        },
      });
  }

  // Batch insert missing templates and run one-time completeness upgrade when needed
  const existingCountRes = await db
    .select({count: sql<number>`count(*)::int`})
    .from(documentTemplates);
  const existingCount = existingCountRes[0]?.count ?? 0;

  const migrationRes = await db
    .select({count: sql<number>`count(*)::int`})
    .from(auditEvents)
    .where(sql`${auditEvents.action} = 'CATALOG_MIGRATION' AND ${auditEvents.templateCode} = 'CATALOG-OPS-V22-EXHAUSTIVE-AUDIT-1560'`);
  const needsCompletenessUpgrade = (migrationRes[0]?.count ?? 0) === 0;

  if (existingCount < SEED_TEMPLATES.length || needsCompletenessUpgrade) {
    const CHUNK = 80;
    for (let i = 0; i < SEED_TEMPLATES.length; i += CHUNK) {
      const batch = SEED_TEMPLATES.slice(i, i + CHUNK).map((tpl) => ({
        code: tpl.code,
        title: tpl.title,
        departmentCode: tpl.departmentCode,
        documentType: tpl.documentType,
        category: tpl.category,
        currentVersion: tpl.currentVersion,
        pageSize: tpl.pageSize,
        orientation: tpl.orientation,
        description: tpl.description,
        retentionYears: tpl.retentionYears,
        requiresCosign: tpl.requiresCosign,
        schemaJson: tpl.schemaJson,
      }));
      await db
        .insert(documentTemplates)
        .values(batch)
        .onConflictDoUpdate({
          target: documentTemplates.code,
          set: {
            title: sql`excluded.title`,
            category: sql`excluded.category`,
            pageSize: sql`excluded.page_size`,
            orientation: sql`excluded.orientation`,
            schemaJson: sql`excluded.schema_json`,
            description: sql`excluded.description`,
            requiresCosign: sql`excluded.requires_cosign`,
            updatedAt: new Date(),
          },
        });
    }

    if (needsCompletenessUpgrade) {
      await appendChainedAuditEvent({
        templateCode: 'CATALOG-OPS-V22-EXHAUSTIVE-AUDIT-1560',
        action: 'CATALOG_MIGRATION',
        actorName: 'System Catalog Sync',
        actorEmail: '',
        details: {
          templatesUpdated: SEED_TEMPLATES.length,
          version: 'CATALOG-OPS-V22-EXHAUSTIVE-AUDIT-1560',
        },
      });
    }
  }

  const countResult = await db
    .select({count: sql<number>`count(*)::int`})
    .from(documentInstances);

  if ((countResult[0]?.count ?? 0) > 0) {
    return;
  }

  const templateRows = await db.select().from(documentTemplates);
  const byCode = new Map(templateRows.map((row) => [row.code, row]));

  const sampleRecords = [
    {
      uid: 'DOC-2026-ER4821',
      templateCode: 'ER-TRI-001',
      status: 'IN_REVIEW',
      patientName: 'Elena Alvarez',
      patientMrn: 'MRN-847291',
      patientDob: '1984-06-14',
      encounterNumber: 'ENC-2026-10942',
      authorName: 'Dr. Hannah Brooks, RN',
      authorEmail: 'h.brooks@meridian-clinical.org',
      verificationCode: 'MCV-ER4821A90F',
      formData: {
        patient_name: 'Elena Alvarez',
        patient_mrn: 'MRN-847291',
        patient_dob: '1984-06-14',
        patient_sex: 'Female',
        encounter_no: 'ENC-2026-10942',
        ward_room: 'Acute Bay 04',
        allergies: 'Penicillin (hives)',
        arrival_date: '2026-12-19',
        arrival_time: '07:42',
        arrival_mode: 'EMS / Ambulance',
        esi_level: 'ESI 2 · Emergent',
        chief_complaint: 'Substernal chest pressure radiating to left jaw for 45 minutes with diaphoresis.',
        vitals: {bp: '148/92', hr: '104', rr: '20', temp: '36.8', spo2: '97', pain: '7/10', weight: '68 kg', height: '165 cm'},
        gcs_total: '15',
        airway_status: 'Patent / Unlabored',
        isolation_flag: 'Standard',
        triage_notes: '12-lead ECG obtained within 6 minutes of arrival. Aspirin 325 mg PO given by EMS.',
        assigned_zone: 'Resuscitation Bay',
        triage_signature: 'Hannah Brooks, RN · LIC-448912',
      },
      comments: [
        {
          sectionTitle: 'Baseline Vital Signs & Neurologic Screen',
          fieldKey: 'vitals',
          body: 'Repeat blood pressure after nitroglycerin 0.4 mg SL and link serial troponin order LAB-REQ-001.',
          authorName: 'Dr. Samuel Okafor, MD',
          authorRole: 'PHYSICIAN',
        },
      ],
    },
    {
      uid: 'DOC-2026-SG2104',
      templateCode: 'SURG-CON-001',
      status: 'DRAFT',
      patientName: 'Marcus Chen',
      patientMrn: 'MRN-512084',
      patientDob: '1972-11-03',
      encounterNumber: 'ENC-2026-10885',
      authorName: 'Dr. Claire Beaumont, MD',
      authorEmail: 'c.beaumont@meridian-clinical.org',
      verificationCode: 'MCV-SG2104B7C2',
      formData: {
        patient_name: 'Marcus Chen',
        patient_mrn: 'MRN-512084',
        patient_dob: '1972-11-03',
        patient_sex: 'Male',
        encounter_no: 'ENC-2026-10885',
        ward_room: 'Pre-Op Holding 02',
        allergies: 'NKDA',
        procedure_name: 'Laparoscopic Cholecystectomy with Intraoperative Cholangiogram',
        laterality: 'Not Applicable',
        scheduled_date: '2026-12-20',
        indication: 'Symptomatic cholelithiasis with recurrent biliary colic.',
        specific_risks: 'Bleeding, surgical site infection, bile duct injury, conversion to open procedure, anesthetic complications.',
        alternatives: 'Continued dietary modification and conservative observation.',
        auth_anesthesia: true,
        auth_blood: true,
        auth_tissue: true,
        auth_questions: true,
        surgeon_sig: 'Claire Beaumont, MD · LIC-991042',
      },
      comments: [
        {
          sectionTitle: 'Execution & Witness Signatures',
          fieldKey: 'witness_sig',
          body: 'Awaiting independent nursing witness verification prior to pre-op sedation.',
          authorName: 'Nadia Patel, RN',
          authorRole: 'NURSE',
        },
      ],
    },
    {
      uid: 'DOC-2026-IM9033',
      templateCode: 'IM-DIS-002',
      status: 'FINALIZED',
      patientName: 'Arthur Lindqvist',
      patientMrn: 'MRN-309412',
      patientDob: '1958-02-27',
      encounterNumber: 'ENC-2026-10412',
      authorName: 'Dr. Priya Nair, MD',
      authorEmail: 'p.nair@meridian-clinical.org',
      cosignedByName: 'Dr. David Morales, MD',
      verificationCode: 'MCV-IM9033D4E1',
      formData: {
        patient_name: 'Arthur Lindqvist',
        patient_mrn: 'MRN-309412',
        patient_dob: '1958-02-27',
        patient_sex: 'Male',
        encounter_no: 'ENC-2026-10412',
        ward_room: 'Ward 5C · Bed 08',
        allergies: 'Sulfonamides (rash)',
        admit_date: '2026-12-14',
        discharge_date: '2026-12-19',
        discharge_condition: 'Improved',
        principal_dx: 'Community-Acquired Pneumonia (J18.9)',
        secondary_dx: 'Type 2 Diabetes Mellitus, Hypertension',
        hospital_course: 'Presented with 3 days of productive cough and hypoxia (SpO2 89% RA). Started on ceftriaxone + azithromycin with rapid defervescence and weaning to room air by hospital day 3.',
        medications: [
          {medication: 'Amoxicillin-Clavulanate', dose: '875/125 mg', route: 'PO', frequency: 'BID', instructions: 'Complete 3 remaining days with meals'},
          {medication: 'Metformin', dose: '500 mg', route: 'PO', frequency: 'BID', instructions: 'Resume home dose'},
          {medication: 'Lisinopril', dose: '10 mg', route: 'PO', frequency: 'Daily', instructions: 'Continue home dose'},
        ],
        followup: 'Primary care follow-up in 7 days. Repeat chest radiograph in 6 weeks.',
        warning_signs: 'Return immediately for worsening shortness of breath, fever >38.5°C, chest pain, or confusion.',
        discharge_physician: 'Priya Nair, MD · LIC-662019',
      },
      comments: [],
    },
    {
      uid: 'DOC-2026-RX7715',
      templateCode: 'PHARM-RX-001',
      status: 'FINALIZED',
      patientName: 'Sofia Rossi',
      patientMrn: 'MRN-742105',
      patientDob: '1991-09-09',
      encounterNumber: 'ENC-2026-10918',
      authorName: 'Dr. Thomas Weber, MD',
      authorEmail: 't.weber@meridian-clinical.org',
      verificationCode: 'MCV-RX7715F8A4',
      formData: {
        patient_name: 'Sofia Rossi',
        patient_mrn: 'MRN-742105',
        patient_dob: '1991-09-09',
        patient_sex: 'Female',
        encounter_no: 'ENC-2026-10918',
        ward_room: 'Outpatient Clinic 3',
        allergies: 'NKDA',
        medications: [
          {medication: 'Sumatriptan', dose: '50 mg', route: 'PO', frequency: 'PRN', instructions: 'Take 1 tab at migraine onset; max 2 tabs / 24h'},
          {medication: 'Ondansetron ODT', dose: '4 mg', route: 'SL', frequency: 'Q8H PRN', instructions: 'Dissolve under tongue for nausea'},
        ],
        substitution: 'Generic substitution permitted',
        pharmacy_notes: 'Review triptan cardiovascular precautions and hydration guidance.',
        prescriber_license: 'MD-CH-814092',
        rx_date: '2026-12-19',
        prescriber_sig: 'Thomas Weber, MD',
      },
      comments: [],
    },
  ];

  for (const sample of sampleRecords) {
    const tpl = byCode.get(sample.templateCode);
    if (!tpl) continue;

    const contentHash = computeDocumentHash({
      templateCode: tpl.code,
      templateVersion: tpl.currentVersion,
      patientName: sample.patientName,
      patientMrn: sample.patientMrn,
      patientDob: sample.patientDob,
      formData: sample.formData,
    });

    const existing = await db
      .select({id: documentInstances.id})
      .from(documentInstances)
      .where(eq(documentInstances.uid, sample.uid));
    if (existing.length > 0) continue;

    const [created] = await db
      .insert(documentInstances)
      .values({
        uid: sample.uid,
        templateId: tpl.id,
        templateCode: tpl.code,
        templateVersion: tpl.currentVersion,
        title: tpl.title,
        departmentCode: tpl.departmentCode,
        documentType: tpl.documentType,
        patientName: sample.patientName,
        patientMrn: sample.patientMrn,
        patientDob: sample.patientDob,
        encounterNumber: sample.encounterNumber,
        status: sample.status,
        versionNumber: 1,
        formData: sample.formData,
        verificationCode: sample.verificationCode || generateVerificationCode(),
        contentHash,
        authorName: sample.authorName,
        authorEmail: sample.authorEmail,
        cosignedByName: sample.cosignedByName ?? null,
        cosignedAt: sample.cosignedByName ? new Date() : null,
        lockedAt: sample.status === 'FINALIZED' ? new Date() : null,
      })
      .returning();

    await db.insert(documentVersions).values({
      documentId: created.id,
      versionNumber: 1,
      summary: 'Initial clinical record created from master template',
      status: sample.status,
      formData: sample.formData,
      contentHash,
      editedByName: sample.authorName,
    });

    for (const comment of sample.comments) {
      await db.insert(documentComments).values({
        documentId: created.id,
        sectionTitle: comment.sectionTitle,
        fieldKey: comment.fieldKey,
        body: comment.body,
        authorName: comment.authorName,
        authorRole: comment.authorRole,
      });
    }

    await appendChainedAuditEvent({
      documentId: created.id,
      templateCode: tpl.code,
      action: sample.status === 'FINALIZED' ? 'FINALIZED' : 'CREATED',
      actorName: sample.authorName,
      actorEmail: sample.authorEmail,
      details: {uid: sample.uid, versionNumber: 1, source: 'initial_catalog_seed'},
    });
  }
}
