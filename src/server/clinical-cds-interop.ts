import crypto from 'node:crypto';
import {and, desc, eq, ilike, or, sql} from 'drizzle-orm';
import {db} from '../db/index.ts';
import {
  criticalValueAlerts,
  dicomStudyLinks,
  documentInstances,
  documentTemplates,
  hospitalBranding,
  interopMessages,
  patients,
  terminologyCodes,
} from '../db/schema.ts';
import {evaluateFullClinicalCds} from '../shared/clinical-cds.ts';
import {CURATED_TERMINOLOGY_CODES} from '../shared/terminology-seed.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {getCurrentTenantId, assertTenantRecordAccess} from './tenant-context.ts';

let terminologySeeded = false;

export async function ensureTerminologySeeded(): Promise<void> {
  if (terminologySeeded) return;
  const existing = await db
    .select({count: sql<number>`count(*)::int`})
    .from(terminologyCodes);
  if ((existing[0]?.count ?? 0) < CURATED_TERMINOLOGY_CODES.length) {
    for (const item of CURATED_TERMINOLOGY_CODES) {
      await db
        .insert(terminologyCodes)
        .values({
          system: item.system,
          code: item.code,
          display: item.display,
          category: item.category,
          isNotifiableIdsr: Boolean(item.isNotifiableIdsr),
          defaultSeverity: item.defaultSeverity ?? 'NORMAL',
          unit: item.unit ?? '',
          refRange: item.refRange ?? '',
          synonyms: item.synonyms ?? '',
        })
        .onConflictDoUpdate({
          target: [terminologyCodes.system, terminologyCodes.code],
          set: {
            display: item.display,
            category: item.category,
            isNotifiableIdsr: Boolean(item.isNotifiableIdsr),
            defaultSeverity: item.defaultSeverity ?? 'NORMAL',
            unit: item.unit ?? '',
            refRange: item.refRange ?? '',
            synonyms: item.synonyms ?? '',
          },
        });
    }
  }
  terminologySeeded = true;
}

export async function searchTerminology(params: {
  q?: string;
  system?: string;
  idsrOnly?: boolean;
  limit?: number;
}) {
  await ensureTerminologySeeded();
  const cleanQ = (params.q ?? '').trim();
  const cleanSystem = (params.system ?? '').trim().toUpperCase();
  const limit = Math.min(Math.max(params.limit ?? 30, 1), 100);

  const conditions = [];
  if (cleanSystem && ['ICD10', 'LOINC', 'SNOMED', 'RXNORM'].includes(cleanSystem)) {
    conditions.push(eq(terminologyCodes.system, cleanSystem));
  }
  if (params.idsrOnly) {
    conditions.push(eq(terminologyCodes.isNotifiableIdsr, true));
  }
  if (cleanQ) {
    const pat = `%${cleanQ}%`;
    conditions.push(
      or(
        ilike(terminologyCodes.code, pat),
        ilike(terminologyCodes.display, pat),
        ilike(terminologyCodes.category, pat),
        ilike(terminologyCodes.synonyms, pat),
      ),
    );
  }

  return db
    .select()
    .from(terminologyCodes)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .limit(limit);
}

// ─── Critical Value Alerts & Clinician Read-Back Escalation ──────────────────

export async function syncCriticalAlertsForDocument(params: {
  documentId: number;
  documentUid: string;
  patientMrn: string;
  patientName: string;
  patientDob?: string;
  allergies?: string;
  formData: Record<string, unknown>;
  actorEmail: string;
}) {
  const tenantId = getCurrentTenantId();
  const cds = evaluateFullClinicalCds({
    formData: params.formData,
    linkedPatientAllergies: params.allergies,
    patientDob: params.patientDob,
  });

  const createdAlerts = [];
  for (const crit of cds.criticalValues) {
    const existing = await db
      .select({id: criticalValueAlerts.id})
      .from(criticalValueAlerts)
      .where(
        and(
          eq(criticalValueAlerts.documentId, params.documentId),
          eq(criticalValueAlerts.parameterName, crit.parameterName),
          eq(criticalValueAlerts.status, 'OPEN'),
        ),
      )
      .limit(1);
    if (existing.length > 0) continue;

    const alertUid = `CRIT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const slaDueAt = new Date(Date.now() + 15 * 60 * 1000); // 15-min panic read-back SLA
    const [row] = await db
      .insert(criticalValueAlerts)
      .values({
        alertUid,
        tenantId,
        documentId: params.documentId,
        documentUid: params.documentUid,
        patientMrn: params.patientMrn,
        patientName: params.patientName,
        parameterName: crit.parameterName,
        observedValue: crit.observedValue,
        unit: crit.unit,
        thresholdRule: crit.thresholdRule,
        severity: crit.severity,
        status: 'OPEN',
        detectedByEmail: params.actorEmail,
        slaDueAt,
      })
      .returning();
    if (row) createdAlerts.push(row);
  }

  return {cds, createdAlerts};
}

export async function listCriticalValueAlerts(statusFilter?: string) {
  const tenantId = getCurrentTenantId();
  const rows = await db
    .select()
    .from(criticalValueAlerts)
    .where(statusFilter ? eq(criticalValueAlerts.status, statusFilter.toUpperCase()) : undefined)
    .orderBy(desc(criticalValueAlerts.createdAt))
    .limit(100);

  return rows
    .filter((r) => tenantId === null || r.tenantId === null || r.tenantId === tenantId)
    .map((r) => ({
      ...r,
      slaDueAt: r.slaDueAt.toISOString(),
      acknowledgedAt: r.acknowledgedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    }));
}

export async function acknowledgeCriticalValueAlert(params: {
  id: number;
  readBackNote: string;
  actionTaken: string;
  actorName: string;
  actorEmail: string;
}) {
  const [existing] = await db
    .select()
    .from(criticalValueAlerts)
    .where(eq(criticalValueAlerts.id, params.id))
    .limit(1);
  if (!existing) throw new Error('Critical value alert not found.');
  assertTenantRecordAccess(existing.tenantId);

  const [updated] = await db
    .update(criticalValueAlerts)
    .set({
      status: 'ACKNOWLEDGED',
      acknowledgedByName: params.actorName,
      acknowledgedByEmail: params.actorEmail,
      readBackNote: params.readBackNote.trim(),
      actionTaken: params.actionTaken.trim(),
      acknowledgedAt: new Date(),
    })
    .where(eq(criticalValueAlerts.id, params.id))
    .returning();

  await appendChainedAuditEvent({
    action: 'CRITICAL_VALUE_READBACK_ACKNOWLEDGED',
    actorName: params.actorName,
    actorEmail: params.actorEmail,
    details: {
      alertUid: updated!.alertUid,
      patientMrn: updated!.patientMrn,
      parameterName: updated!.parameterName,
      observedValue: updated!.observedValue,
      readBackNote: updated!.readBackNote,
      actionTaken: updated!.actionTaken,
    },
  });

  return {
    ...updated!,
    slaDueAt: updated!.slaDueAt.toISOString(),
    acknowledgedAt: updated!.acknowledgedAt?.toISOString() ?? null,
    createdAt: updated!.createdAt.toISOString(),
  };
}

// ─── DICOMweb / PACS Study Linkage ───────────────────────────────────────────

export async function listDicomStudyLinks(filters?: {documentId?: number; patientMrn?: string}) {
  const tenantId = getCurrentTenantId();
  const conds = [];
  if (filters?.documentId) conds.push(eq(dicomStudyLinks.documentId, filters.documentId));
  if (filters?.patientMrn) conds.push(eq(dicomStudyLinks.patientMrn, filters.patientMrn));
  const rows = await db
    .select()
    .from(dicomStudyLinks)
    .where(conds.length > 0 ? and(...conds) : undefined)
    .orderBy(desc(dicomStudyLinks.createdAt))
    .limit(100);

  return rows
    .filter((r) => tenantId === null || r.tenantId === null || r.tenantId === tenantId)
    .map((r) => ({...r, createdAt: r.createdAt.toISOString()}));
}

export async function createDicomStudyLink(params: {
  documentId?: number;
  patientMrn?: string;
  patientName?: string;
  modality: string;
  studyInstanceUid: string;
  accessionNumber?: string;
  seriesCount?: number;
  instanceCount?: number;
  dicomwebUrl?: string;
  viewerLaunchUrl?: string;
  studyDescription?: string;
  radiologistFindings?: string;
  studyDate?: string;
  actorEmail: string;
  actorName: string;
}) {
  const tenantId = getCurrentTenantId();
  const pacsBase = (process.env['PACS_DICOMWEB_BASE_URL'] || '').trim().replace(/\/+$/, '');
  const cleanUid = params.studyInstanceUid.trim();
  const dicomwebUrl =
    params.dicomwebUrl?.trim() || (pacsBase ? `${pacsBase}/studies/${encodeURIComponent(cleanUid)}` : '');
  const viewerLaunchUrl =
    params.viewerLaunchUrl?.trim() ||
    (pacsBase ? `${pacsBase}/ohif/viewer?StudyInstanceUIDs=${encodeURIComponent(cleanUid)}` : '');
  const studyCode = `DCM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const [created] = await db
    .insert(dicomStudyLinks)
    .values({
      studyCode,
      tenantId,
      documentId: params.documentId ?? null,
      patientMrn: (params.patientMrn ?? '').trim(),
      patientName: (params.patientName ?? '').trim(),
      modality: params.modality.trim().toUpperCase(),
      studyInstanceUid: cleanUid,
      accessionNumber: (params.accessionNumber ?? '').trim(),
      seriesCount: Math.max(1, params.seriesCount ?? 1),
      instanceCount: Math.max(1, params.instanceCount ?? 1),
      dicomwebUrl,
      viewerLaunchUrl,
      studyDescription: (params.studyDescription ?? '').trim(),
      radiologistFindings: (params.radiologistFindings ?? '').trim(),
      studyDate: (params.studyDate ?? new Date().toISOString().slice(0, 10)).trim(),
      linkedByEmail: params.actorEmail,
    })
    .returning();

  await appendChainedAuditEvent({
    action: 'DICOM_STUDY_LINKED',
    actorName: params.actorName,
    actorEmail: params.actorEmail,
    details: {
      studyCode: created!.studyCode,
      modality: created!.modality,
      studyInstanceUid: created!.studyInstanceUid,
      documentId: created!.documentId,
      patientMrn: created!.patientMrn,
    },
  });

  return {...created!, createdAt: created!.createdAt.toISOString()};
}

export async function deleteDicomStudyLink(id: number) {
  const [existing] = await db.select().from(dicomStudyLinks).where(eq(dicomStudyLinks.id, id)).limit(1);
  if (!existing) return false;
  assertTenantRecordAccess(existing.tenantId);
  await db.delete(dicomStudyLinks).where(eq(dicomStudyLinks.id, id));
  return true;
}

// ─── Bidirectional FHIR R4 REST API + SMART on FHIR Discovery ────────────────

export function buildSmartConfiguration(origin: string) {
  return {
    issuer: origin,
    jwks_uri: `${origin}/.well-known/jwks.json`,
    authorization_endpoint: `${origin}/api/v1/auth/sso/authorize`,
    token_endpoint: `${origin}/api/v1/auth/sso/token`,
    capabilities: [
      'launch-ehr',
      'launch-standalone',
      'client-public',
      'client-confidential-symmetric',
      'context-ehr-patient',
      'context-ehr-encounter',
      'permission-patient',
      'permission-user',
      'sso-openid-connect',
    ],
    scopes_supported: [
      'openid',
      'profile',
      'fhirUser',
      'launch/patient',
      'patient/Patient.read',
      'patient/DocumentReference.read',
      'user/DocumentReference.write',
      'user/Bundle.write',
    ],
    code_challenge_methods_supported: ['S256'],
  };
}

export function buildFhirR4CapabilityStatement(origin: string) {
  return {
    resourceType: 'CapabilityStatement',
    id: 'opes-cdms-fhir-r4',
    status: 'active',
    date: new Date().toISOString().slice(0, 10),
    publisher: 'OPES Health Systems',
    kind: 'instance',
    software: {name: 'OPES CDMS Clinical Document Engine', version: '4.2.0'},
    implementation: {description: 'Bidirectional FHIR R4 & SMART-on-FHIR Clinical Endpoint', url: `${origin}/api/v1/fhir/r4`},
    fhirVersion: '4.0.1',
    format: ['json', 'application/fhir+json'],
    rest: [
      {
        mode: 'server',
        security: {
          cors: true,
          service: [
            {
              coding: [
                {
                  system: 'http://terminology.hl7.org/CodeSystem/restful-security-service',
                  code: 'SMART-on-FHIR',
                  display: 'SMART on FHIR / OAuth2 PKCE',
                },
              ],
            },
          ],
        },
        resource: [
          {
            type: 'Patient',
            interaction: [{code: 'read'}, {code: 'search-type'}],
            searchParam: [
              {name: 'identifier', type: 'token'},
              {name: 'name', type: 'string'},
            ],
          },
          {
            type: 'DocumentReference',
            interaction: [{code: 'read'}, {code: 'search-type'}],
            searchParam: [
              {name: 'patient', type: 'reference'},
              {name: 'status', type: 'token'},
            ],
          },
          {type: 'Bundle', interaction: [{code: 'create'}]},
        ],
      },
    ],
  };
}

export async function searchFhirPatients(query: {identifier?: string; name?: string}) {
  const tenantId = getCurrentTenantId();
  const conds = [];
  if (query.identifier) conds.push(ilike(patients.mrn, `%${query.identifier.trim()}%`));
  if (query.name) conds.push(ilike(patients.fullName, `%${query.name.trim()}%`));

  const rows = await db
    .select()
    .from(patients)
    .where(conds.length > 0 ? and(...conds) : undefined)
    .limit(50);

  const visible = rows.filter((p) => tenantId === null || p.tenantId === null || p.tenantId === tenantId);
  return {
    resourceType: 'Bundle',
    type: 'searchset',
    total: visible.length,
    entry: visible.map((p) => ({
      resource: {
        resourceType: 'Patient',
        id: String(p.id),
        identifier: [
          {system: 'https://opeshealthsystems.org/fhir/mrn', value: p.mrn},
          ...(p.opesHealthId ? [{system: 'https://opeshealthnetwork.com/fhir/health-id', value: p.opesHealthId}] : []),
        ],
        name: [{text: p.fullName}],
        gender: p.sex.toLowerCase().startsWith('f') ? 'female' : p.sex.toLowerCase().startsWith('m') ? 'male' : 'unknown',
        birthDate: p.dateOfBirth || undefined,
      },
    })),
  };
}

export async function searchFhirDocumentReferences(query: {patientMrn?: string; status?: string}) {
  const tenantId = getCurrentTenantId();
  const conds = [];
  if (query.patientMrn) conds.push(eq(documentInstances.patientMrn, query.patientMrn.trim()));
  if (query.status) conds.push(eq(documentInstances.status, query.status.trim().toUpperCase()));

  const rows = await db
    .select()
    .from(documentInstances)
    .where(conds.length > 0 ? and(...conds) : undefined)
    .orderBy(desc(documentInstances.updatedAt))
    .limit(50);

  const visible = rows.filter((d) => tenantId === null || d.tenantId === null || d.tenantId === tenantId);
  return {
    resourceType: 'Bundle',
    type: 'searchset',
    total: visible.length,
    entry: visible.map((d) => ({
      resource: {
        resourceType: 'DocumentReference',
        id: d.uid,
        masterIdentifier: {system: 'https://opeshealthsystems.org/fhir/verification', value: d.verificationCode},
        status: d.status === 'VOIDED' ? 'entered-in-error' : 'current',
        docStatus: d.status === 'FINALIZED' ? 'final' : 'preliminary',
        subject: {display: d.patientName, identifier: {system: 'https://opeshealthsystems.org/fhir/mrn', value: d.patientMrn}},
        date: d.updatedAt.toISOString(),
        description: d.title,
      },
    })),
  };
}

export async function ingestFhirR4Bundle(params: {
  bundle: Record<string, unknown>;
  actorName: string;
  actorEmail: string;
}) {
  if (params.bundle['resourceType'] !== 'Bundle') {
    throw new Error('Inbound FHIR payload must have resourceType="Bundle".');
  }
  const tenantId = getCurrentTenantId();
  const entries = Array.isArray(params.bundle['entry'])
    ? (params.bundle['entry'] as Array<{resource?: Record<string, unknown>}>)
    : [];

  let patientsUpserted = 0;
  let observationsParsed = 0;
  let conditionsParsed = 0;
  let firstPatientMrn = '';
  let firstPatientName = '';
  const formDataPayload: Record<string, unknown> = {
    fhir_bundle_id: String(params.bundle['id'] || `FHIR-${Date.now()}`),
    clinical_findings: [],
  };

  for (const item of entries) {
    const res = item?.resource;
    if (!res || typeof res !== 'object') continue;
    const rt = String(res['resourceType'] || '');
    if (rt === 'Patient') {
      const ids = Array.isArray(res['identifier']) ? (res['identifier'] as Array<{value?: string}>) : [];
      const mrn = String(ids[0]?.value || `FHIR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`);
      const names = Array.isArray(res['name']) ? (res['name'] as Array<{text?: string; given?: string[]; family?: string}>) : [];
      const fullName =
        names[0]?.text ||
        [...(names[0]?.given ?? []), names[0]?.family].filter(Boolean).join(' ') ||
        'FHIR Imported Patient';
      const dob = String(res['birthDate'] || '');
      const sex = String(res['gender'] || '');
      firstPatientMrn = firstPatientMrn || mrn;
      firstPatientName = firstPatientName || fullName;

      const [existing] = await db.select().from(patients).where(eq(patients.mrn, mrn)).limit(1);
      if (existing) {
        await db
          .update(patients)
          .set({fullName, dateOfBirth: dob || existing.dateOfBirth, sex: sex || existing.sex, updatedAt: new Date()})
          .where(eq(patients.id, existing.id));
      } else {
        await db.insert(patients).values({
          mrn,
          fullName,
          dateOfBirth: dob,
          sex,
          tenantId,
        });
      }
      patientsUpserted++;
    } else if (rt === 'Observation') {
      const codeObj = res['code'] as {text?: string; coding?: Array<{code?: string; display?: string}>} | undefined;
      const label = codeObj?.text || codeObj?.coding?.[0]?.display || codeObj?.coding?.[0]?.code || `obs_${observationsParsed + 1}`;
      const qty = res['valueQuantity'] as {value?: unknown; unit?: string} | undefined;
      const val = qty?.value !== undefined ? `${qty.value} ${qty.unit || ''}`.trim() : String(res['valueString'] ?? res['valueBoolean'] ?? '');
      if (val) {
        (formDataPayload['clinical_findings'] as string[]).push(`${label}: ${val}`);
        formDataPayload[label.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 48)] = val;
      }
      observationsParsed++;
    } else if (rt === 'Condition') {
      const codeObj = res['code'] as {text?: string; coding?: Array<{code?: string; display?: string}>} | undefined;
      const dx = codeObj?.text || codeObj?.coding?.[0]?.display || codeObj?.coding?.[0]?.code || '';
      if (dx) {
        formDataPayload['primary_diagnosis'] = formDataPayload['primary_diagnosis']
          ? `${String(formDataPayload['primary_diagnosis'])}; ${dx}`
          : dx;
      }
      conditionsParsed++;
    }
  }

  let createdDocUid: string | null = null;
  if (observationsParsed > 0 || conditionsParsed > 0) {
    const [tpl] = await db.select().from(documentTemplates).limit(1);
    if (tpl) {
      const uid = `DOC-FHIR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const verificationCode = `MCV-FH${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const contentHash = crypto.createHash('sha256').update(JSON.stringify(formDataPayload)).digest('hex');
      await db.insert(documentInstances).values({
        uid,
        templateId: tpl.id,
        templateCode: tpl.code,
        templateVersion: tpl.currentVersion,
        departmentCode: tpl.departmentCode,
        documentType: tpl.documentType,
        title: `Inbound FHIR R4 Record — ${firstPatientName || firstPatientMrn || 'Patient'}`,
        status: 'DRAFT',
        patientName: firstPatientName,
        patientMrn: firstPatientMrn,
        authorName: params.actorName,
        authorEmail: params.actorEmail,
        formData: {
          ...formDataPayload,
          clinical_summary: (formDataPayload['clinical_findings'] as string[]).join('\n'),
        },
        contentHash,
        verificationCode,
        tenantId,
      });
      createdDocUid = uid;
    }
  }

  const msgCode = `FHR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  await db.insert(interopMessages).values({
    messageCode: msgCode,
    direction: 'INBOUND',
    protocol: 'FHIR_R4',
    messageType: 'Bundle',
    patientMrn: firstPatientMrn,
    status: 'PROCESSED',
    rawPayload: JSON.stringify(params.bundle).slice(0, 20000),
    parsedSummaryJson: {patientsUpserted, observationsParsed, conditionsParsed, createdDocUid},
    actorEmail: params.actorEmail,
  });

  await appendChainedAuditEvent({
    action: 'FHIR_BUNDLE_INGESTED',
    actorName: params.actorName,
    actorEmail: params.actorEmail,
    details: {msgCode, patientsUpserted, observationsParsed, conditionsParsed, createdDocUid},
  });

  return {
    messageCode: msgCode,
    patientsUpserted,
    observationsParsed,
    conditionsParsed,
    createdDocUid,
  };
}

// ─── DHIS2 / WHO IDSR Epidemiological Aggregate Export ───────────────────────

function getIsoEpidemiologicalWeek(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}W${String(weekNo).padStart(2, '0')}`;
}

export async function buildDhis2IdsrAggregate(period?: string) {
  const tenantId = getCurrentTenantId();
  const [branding] = await db.select().from(hospitalBranding).limit(1);
  const docs = await db.select().from(documentInstances).orderBy(desc(documentInstances.createdAt)).limit(500);
  const scopedDocs = docs.filter((d) => tenantId === null || d.tenantId === null || d.tenantId === tenantId);

  const targetPeriod = period?.trim() || getIsoEpidemiologicalWeek(new Date());
  const orgUnit = (process.env['DHIS2_ORG_UNIT_ID'] || branding?.licenseNumber || 'OPES-FACILITY-01').trim();

  const IDSR_MATCHERS: Array<{dataElement: string; code: string; label: string; regex: RegExp}> = [
    {dataElement: 'IDSR_MALARIA_CONFIRMED', code: 'B50.9', label: 'Malaria (Confirmed / Rapid Test)', regex: /\bmalaria\b|paludisme|plasmodium/i},
    {dataElement: 'IDSR_EBOLA_SUSPECTED', code: 'A98.4', label: 'Ebola / Viral Hemorrhagic Fever', regex: /\bebola\b|marburg|vhf/i},
    {dataElement: 'IDSR_MPOX_CASE', code: 'B04', label: 'Mpox (Monkeypox)', regex: /\bmpox\b|monkeypox|variole du singe/i},
    {dataElement: 'IDSR_YELLOW_FEVER', code: 'A95.9', label: 'Yellow Fever', regex: /yellow fever|fievre jaune/i},
    {dataElement: 'IDSR_CHOLERA', code: 'A00.9', label: 'Cholera / Acute Watery Diarrhea', regex: /\bcholera\b/i},
    {dataElement: 'IDSR_VIRAL_HEPATITIS', code: 'B16.9', label: 'Acute Viral Hepatitis (B/C/E)', regex: /hepatitis|hepatite/i},
    {dataElement: 'IDSR_MEASLES', code: 'B05.9', label: 'Measles', regex: /\bmeasles\b|rougeole/i},
    {dataElement: 'IDSR_MENINGITIS', code: 'A39.0', label: 'Bacterial Meningitis', regex: /meningitis|meningite/i},
    {dataElement: 'IDSR_LASSA_FEVER', code: 'A96.2', label: 'Lassa Fever', regex: /\blassa\b/i},
  ];

  const counts = new Map<string, number>();
  for (const m of IDSR_MATCHERS) counts.set(m.dataElement, 0);

  for (const doc of scopedDocs) {
    const blob = `${doc.templateCode} ${doc.title} ${JSON.stringify(doc.formData || {})}`;
    for (const m of IDSR_MATCHERS) {
      if (m.regex.test(blob)) {
        counts.set(m.dataElement, (counts.get(m.dataElement) ?? 0) + 1);
      }
    }
  }

  return {
    dataSet: 'WHO_IDSR_WEEKLY_AGGREGATE',
    completeDate: new Date().toISOString().slice(0, 10),
    period: targetPeriod,
    orgUnit,
    facilityName: branding?.hospitalName || 'OPES CDMS Hospital',
    dhis2Configured: Boolean(process.env['DHIS2_BASE_URL']),
    dataValues: IDSR_MATCHERS.map((m) => ({
      dataElement: m.dataElement,
      icd10Code: m.code,
      label: m.label,
      period: targetPeriod,
      orgUnit,
      value: String(counts.get(m.dataElement) ?? 0),
    })),
  };
}
