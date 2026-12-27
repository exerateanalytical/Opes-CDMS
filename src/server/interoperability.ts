import type {
  CustomFieldDef,
  DocumentInstance,
  DocumentTemplate,
  HospitalBranding,
  TemplateField,
} from '../shared/types.ts';
import {CUSTOM_FIELDS_KEY} from '../shared/types.ts';
import {matchStandardCodingForField} from '../shared/terminology-seed.ts';

function flattenTemplateFields(
  template: DocumentTemplate,
  formData: Record<string, unknown> = {},
): Array<TemplateField & {sectionTitle: string}> {
  const result: Array<TemplateField & {sectionTitle: string}> = [];
  const sectionTitleById = new Map<string, string>();
  for (const section of template.schemaJson.sections) {
    sectionTitleById.set(section.id, section.title);
    for (const field of section.fields) {
      result.push({...field, sectionTitle: section.title});
    }
  }
  const customRaw = formData[CUSTOM_FIELDS_KEY];
  if (Array.isArray(customRaw)) {
    for (const cf of customRaw as CustomFieldDef[]) {
      if (cf && typeof cf.key === 'string' && typeof cf.label === 'string') {
        result.push({
          ...cf,
          sectionTitle: sectionTitleById.get(cf.sectionId) ?? 'Additional Fields',
        });
      }
    }
  }
  return result;
}

function stringifyValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

function escapeCsvCell(raw: string): string {
  // Neutralize spreadsheet formula injection (CSV/DDE triggers) while keeping plain negative numbers intact
  const trimmedStart = raw.replace(/^[\u0000-\u0020]+/, '');
  const isPlainNegativeNumber = /^-\d+(\.\d+)?$/.test(raw.trim());
  const needsFormulaPrefix =
    !isPlainNegativeNumber && /^[=+\-@\t\r]/.test(trimmedStart.length > 0 ? raw : '');
  const normalized = needsFormulaPrefix ? `'${raw}` : raw;
  if (
    normalized.includes('"') ||
    normalized.includes(',') ||
    normalized.includes('\n') ||
    normalized.includes('\r')
  ) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

export function buildCanonicalExport(
  doc: DocumentInstance,
  template: DocumentTemplate,
  branding: HospitalBranding,
) {
  const fields = flattenTemplateFields(template, doc.formData).map((field) => ({
    section: field.sectionTitle,
    key: field.key,
    label: field.label,
    type: field.type,
    unit: field.unit ?? null,
    value: doc.formData[field.key] ?? null,
  }));

  return {
    schema: 'opes.clinical.document/v1',
    exportedAt: new Date().toISOString(),
    poweredBy: 'OPES CDMS',
    organization: {
      name: branding.hospitalName,
      address: branding.address,
      phone: branding.phone,
      emergencyPhone: branding.emergencyPhone,
      email: branding.email,
      website: branding.website,
      licenseNumber: branding.licenseNumber,
      authorizationNumber: branding.authorizationNumber,
    },
    template: {
      code: template.code,
      title: template.title,
      version: template.currentVersion,
      departmentCode: template.departmentCode,
      documentType: template.documentType,
      category: template.category,
      retentionYears: template.retentionYears,
    },
    document: {
      uid: doc.uid,
      status: doc.status,
      versionNumber: doc.versionNumber,
      verificationCode: doc.verificationCode,
      contentHashSha256: doc.contentHash,
      encounterNumber: doc.encounterNumber,
      authorName: doc.authorName,
      authorEmail: doc.authorEmail,
      cosignedByName: doc.cosignedByName ?? null,
      cosignedAt: doc.cosignedAt ?? null,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    },
    patient: {
      name: doc.patientName,
      mrn: doc.patientMrn,
      dateOfBirth: doc.patientDob,
    },
    fields,
    registerEntries: {
      admissionRows: Array.isArray(doc.formData['admission_register_rows'])
        ? doc.formData['admission_register_rows']
        : [],
      consultationRows: Array.isArray(doc.formData['consultation_register_rows'])
        ? doc.formData['consultation_register_rows']
        : [],
    },
    formData: doc.formData,
  };
}

export function buildFhirBundle(
  doc: DocumentInstance,
  template: DocumentTemplate,
  branding: HospitalBranding,
  opesHealthId?: string,
) {
  const patientId = `patient-${doc.uid}`;
  const orgId = 'organization-hospital';
  const practitionerId = `practitioner-${doc.uid}`;
  const compositionId = `composition-${doc.uid}`;

  const observations = flattenTemplateFields(template, doc.formData)
    .filter((field) => {
      const val = doc.formData[field.key];
      return val !== undefined && val !== null && val !== '';
    })
    .map((field, idx) => {
      const val = doc.formData[field.key];
      const obsId = `obs-${doc.uid}-${idx + 1}`;
      const isBool = typeof val === 'boolean';
      const numVal = typeof val === 'number' ? val : Number.NaN;
      const valueEntry = isBool
        ? {valueBoolean: val}
        : !Number.isNaN(numVal) && field.type === 'number'
          ? {valueQuantity: {value: numVal, unit: field.unit ?? undefined}}
          : {valueString: stringifyValue(val)};

      const stdCoding = matchStandardCodingForField(field.label, field.key);
      return {
        fullUrl: `urn:uuid:${obsId}`,
        resource: {
          resourceType: 'Observation',
          id: obsId,
          status: doc.status === 'FINALIZED' ? 'final' : 'preliminary',
          category: [
            {
              coding: [
                {
                  system: 'http://terminology.hl7.org/CodeSystem/observation-category',
                  code: field.type === 'vitals_grid' ? 'vital-signs' : 'exam',
                  display: field.sectionTitle,
                },
              ],
            },
          ],
          code: {
            text: field.label,
            coding: [
              ...(stdCoding ? [stdCoding] : []),
              {
                system: 'https://opeshealthsystems.org/fhir/form-fields',
                code: `${template.code}.${field.key}`,
                display: field.label,
              },
            ],
          },
          subject: {reference: `urn:uuid:${patientId}`},
          effectiveDateTime: doc.updatedAt,
          ...valueEntry,
        },
      };
    });

  return {
    resourceType: 'Bundle',
    id: `bundle-${doc.uid}`,
    meta: {
      lastUpdated: new Date().toISOString(),
      tag: [
        {
          system: 'https://opeshealthsystems.org/fhir/source',
          code: 'OPES_DOCUMENT_ENGINE',
          display: 'Powered by OPES CDMS',
        },
      ],
    },
    identifier: {
      system: 'https://opeshealthsystems.org/fhir/verification',
      value: doc.verificationCode,
    },
    type: 'document',
    timestamp: new Date().toISOString(),
    entry: [
      {
        fullUrl: `urn:uuid:${compositionId}`,
        resource: {
          resourceType: 'Composition',
          id: compositionId,
          status: doc.status === 'FINALIZED' ? 'final' : 'preliminary',
          type: {
            coding: [
              {
                system: 'https://opeshealthsystems.org/fhir/template-code',
                code: template.code,
                display: template.title,
              },
            ],
            text: template.title,
          },
          subject: {reference: `urn:uuid:${patientId}`},
          date: doc.updatedAt,
          author: [{reference: `urn:uuid:${practitionerId}`}],
          custodian: {reference: `urn:uuid:${orgId}`},
          title: doc.title,
          section: (() => {
            const customFields: CustomFieldDef[] = Array.isArray(doc.formData?.[CUSTOM_FIELDS_KEY])
              ? (doc.formData[CUSTOM_FIELDS_KEY] as CustomFieldDef[]).filter(
                  (cf) => cf && typeof cf.key === 'string' && typeof cf.label === 'string',
                )
              : [];
            const knownSectionIds = new Set(template.schemaJson.sections.map((s) => s.id));
            const sections = template.schemaJson.sections.map((section) => {
              const sectionKeys = new Set([
                ...section.fields.map((f) => `${template.code}.${f.key}`),
                ...customFields
                  .filter((cf) => cf.sectionId === section.id)
                  .map((cf) => `${template.code}.${cf.key}`),
              ]);
              return {
                title: section.title,
                code: {text: section.id},
                entry: observations
                  .filter((entry) => sectionKeys.has(entry.resource.code.coding[0]?.code ?? ''))
                  .map((entry) => ({reference: entry.fullUrl})),
              };
            });
            const orphanedCustom = customFields.filter((cf) => !knownSectionIds.has(cf.sectionId));
            if (orphanedCustom.length > 0) {
              const orphanKeys = new Set(orphanedCustom.map((cf) => `${template.code}.${cf.key}`));
              sections.push({
                title: 'Additional Clinical Fields',
                code: {text: 'additional_clinical_fields'},
                entry: observations
                  .filter((entry) => orphanKeys.has(entry.resource.code.coding[0]?.code ?? ''))
                  .map((entry) => ({reference: entry.fullUrl})),
              });
            }
            return sections;
          })(),
        },
      },
      {
        fullUrl: `urn:uuid:${patientId}`,
        resource: {
          resourceType: 'Patient',
          id: patientId,
          identifier: [
            {
              system: 'https://opeshealthsystems.org/fhir/mrn',
              value: doc.patientMrn || doc.uid,
            },
            ...(opesHealthId && opesHealthId.trim()
              ? [
                  {
                    system: 'https://opeshealthnetwork.com/fhir/health-id',
                    value: opesHealthId.trim().toUpperCase(),
                  },
                ]
              : []),
          ],
          name: [
            {
              text:
                doc.patientName ||
                (['ADMIN', 'HR', 'INV', 'FIN', 'FAC', 'IT'].includes(template.departmentCode)
                  ? `Institutional Record (${template.departmentCode})`
                  : 'Unassigned Patient'),
            },
          ],
          birthDate: doc.patientDob || undefined,
        },
      },
      {
        fullUrl: `urn:uuid:${orgId}`,
        resource: {
          resourceType: 'Organization',
          id: orgId,
          identifier: [
            {system: 'https://opeshealthsystems.org/fhir/license', value: branding.licenseNumber},
            {
              system: 'https://opeshealthsystems.org/fhir/authorization',
              value: branding.authorizationNumber,
            },
          ],
          name: branding.hospitalName,
          telecom: [
            ...(branding.phone ? [{system: 'phone', value: branding.phone}] : []),
            ...(branding.email ? [{system: 'email', value: branding.email}] : []),
            ...(branding.website ? [{system: 'url', value: branding.website}] : []),
          ],
          address: branding.address ? [{text: branding.address}] : [],
        },
      },
      {
        fullUrl: `urn:uuid:${practitionerId}`,
        resource: {
          resourceType: 'Practitioner',
          id: practitionerId,
          name: [{text: doc.authorName || 'Clinician'}],
          telecom: doc.authorEmail ? [{system: 'email', value: doc.authorEmail}] : [],
        },
      },
      ...observations,
      ...(() => {
        const registerResources: Array<{fullUrl: string; resource: Record<string, unknown>}> = [];
        const admRows = Array.isArray(doc.formData['admission_register_rows'])
          ? (doc.formData['admission_register_rows'] as Array<Record<string, unknown>>)
          : [];
        admRows.forEach((row, idx) => {
          if (!row || typeof row !== 'object') return;
          const name = String(row['col4Name'] ?? '').trim();
          const dx = String(row['col15EntryDiagnosis'] ?? '').trim();
          if (!name && !dx) return;
          const rPatId = `reg-adm-patient-${doc.uid}-${idx + 1}`;
          const rEncId = `reg-adm-encounter-${doc.uid}-${idx + 1}`;
          const code = String(row['col9PatientCode'] ?? '').trim() || `${doc.uid}-R${idx + 1}`;
          const sexRaw = String(row['col5Sex'] ?? '').trim().toUpperCase();
          registerResources.push({
            fullUrl: `urn:uuid:${rPatId}`,
            resource: {
              resourceType: 'Patient',
              id: rPatId,
              identifier: [{system: 'https://opeshealthsystems.org/fhir/minsante-code', value: code}],
              name: [{text: name || 'Unknown Patient'}],
              gender: sexRaw === 'M' ? 'male' : sexRaw === 'F' ? 'female' : 'unknown',
              telecom: row['col12Contact'] ? [{system: 'phone', value: String(row['col12Contact'])}] : [],
              address: row['col11Residence'] ? [{text: String(row['col11Residence'])}] : [],
            },
          });
          registerResources.push({
            fullUrl: `urn:uuid:${rEncId}`,
            resource: {
              resourceType: 'Encounter',
              id: rEncId,
              status: row['col18DischargeDate'] ? 'finished' : 'in-progress',
              class: {
                system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
                code: 'IMP',
                display: 'inpatient encounter',
              },
              subject: {reference: `urn:uuid:${rPatId}`},
              period: {
                start: String(row['col14EntryDate'] ?? row['col1Date'] ?? '').trim() || undefined,
                end: String(row['col18DischargeDate'] ?? '').trim() || undefined,
              },
              hospitalization: row['col22Future']
                ? {dischargeDisposition: {text: String(row['col22Future'])}}
                : undefined,
            },
          });
          if (dx) {
            const condId = `reg-adm-cond-${doc.uid}-${idx + 1}`;
            registerResources.push({
              fullUrl: `urn:uuid:${condId}`,
              resource: {
                resourceType: 'Condition',
                id: condId,
                subject: {reference: `urn:uuid:${rPatId}`},
                encounter: {reference: `urn:uuid:${rEncId}`},
                code: {text: dx},
              },
            });
          }
          const medText = [row['col17ReceivedTreatment'], row['col21RelayTreatment']]
            .map((v) => String(v ?? '').trim())
            .filter(Boolean)
            .join(' | ');
          if (medText) {
            const medId = `reg-adm-med-${doc.uid}-${idx + 1}`;
            registerResources.push({
              fullUrl: `urn:uuid:${medId}`,
              resource: {
                resourceType: 'MedicationStatement',
                id: medId,
                status: 'active',
                subject: {reference: `urn:uuid:${rPatId}`},
                context: {reference: `urn:uuid:${rEncId}`},
                medicationCodeableConcept: {text: medText},
              },
            });
          }
        });

        const consRows = Array.isArray(doc.formData['consultation_register_rows'])
          ? (doc.formData['consultation_register_rows'] as Array<Record<string, unknown>>)
          : [];
        consRows.forEach((row, idx) => {
          if (!row || typeof row !== 'object') return;
          const name = String(row['col4Name'] ?? '').trim();
          const dx = String(row['col15Diagnosis'] ?? '').trim();
          if (!name && !dx) return;
          const rPatId = `reg-cons-patient-${doc.uid}-${idx + 1}`;
          const rEncId = `reg-cons-encounter-${doc.uid}-${idx + 1}`;
          const mrn = String(row['col7Mrn'] ?? '').trim() || `${doc.uid}-C${idx + 1}`;
          const sexRaw = String(row['col5Sex'] ?? '').trim().toUpperCase();
          registerResources.push({
            fullUrl: `urn:uuid:${rPatId}`,
            resource: {
              resourceType: 'Patient',
              id: rPatId,
              identifier: [{system: 'https://opeshealthsystems.org/fhir/mrn', value: mrn}],
              name: [{text: name || 'Unknown Patient'}],
              gender: sexRaw === 'M' ? 'male' : sexRaw === 'F' ? 'female' : 'unknown',
              telecom: row['col9Contact'] ? [{system: 'phone', value: String(row['col9Contact'])}] : [],
              address: row['col8Residence'] ? [{text: String(row['col8Residence'])}] : [],
            },
          });
          registerResources.push({
            fullUrl: `urn:uuid:${rEncId}`,
            resource: {
              resourceType: 'Encounter',
              id: rEncId,
              status: 'finished',
              class: {
                system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
                code: 'AMB',
                display: 'ambulatory consultation',
              },
              subject: {reference: `urn:uuid:${rPatId}`},
              period: {
                start: String(row['col1Date'] ?? '').trim() || undefined,
              },
              reasonCode: row['col11Complaint'] ? [{text: String(row['col11Complaint'])}] : undefined,
            },
          });
          if (dx) {
            const condId = `reg-cons-cond-${doc.uid}-${idx + 1}`;
            registerResources.push({
              fullUrl: `urn:uuid:${condId}`,
              resource: {
                resourceType: 'Condition',
                id: condId,
                subject: {reference: `urn:uuid:${rPatId}`},
                encounter: {reference: `urn:uuid:${rEncId}`},
                code: {text: dx},
              },
            });
          }
          const medText = String(row['col16Treatment'] ?? '').trim();
          if (medText) {
            const medId = `reg-cons-med-${doc.uid}-${idx + 1}`;
            registerResources.push({
              fullUrl: `urn:uuid:${medId}`,
              resource: {
                resourceType: 'MedicationStatement',
                id: medId,
                status: 'active',
                subject: {reference: `urn:uuid:${rPatId}`},
                context: {reference: `urn:uuid:${rEncId}`},
                medicationCodeableConcept: {text: medText},
              },
            });
          }
        });

        return registerResources;
      })(),
    ],
  };
}

export function buildFlatCsv(doc: DocumentInstance, template: DocumentTemplate): string {
  const header = [
    'document_uid',
    'template_code',
    'verification_code',
    'patient_name',
    'patient_mrn',
    'section',
    'field_key',
    'field_label',
    'field_type',
    'value',
  ].join(',');

  const lines: string[] = [];
  for (const field of flattenTemplateFields(template, doc.formData)) {
    const rawVal = doc.formData[field.key];
    if (
      (field.key === 'admission_register_rows' ||
        field.key === 'consultation_register_rows' ||
        field.type === 'admission_register_table' ||
        field.type === 'consultation_register_table') &&
      Array.isArray(rawVal)
    ) {
      const prefix = field.type === 'consultation_register_table' || field.key === 'consultation_register_rows'
        ? 'Consultation Row'
        : 'Admission Row';
      rawVal.forEach((entry, idx) => {
        if (!entry || typeof entry !== 'object') return;
        const rec = entry as Record<string, unknown>;
        const nonEmpty = Object.entries(rec).filter(([, v]) => String(v ?? '').trim() !== '');
        if (nonEmpty.length === 0) return;
        const rowPatientName = String(rec['col4Name'] ?? doc.patientName ?? '').trim();
        const rowPatientMrn = String(rec['col9PatientCode'] ?? rec['col7Mrn'] ?? doc.patientMrn ?? '').trim();
        for (const [colKey, colVal] of nonEmpty) {
          lines.push(
            [
              doc.uid,
              template.code,
              doc.verificationCode,
              rowPatientName,
              rowPatientMrn,
              `${field.sectionTitle} (${prefix} ${idx + 1})`,
              `${field.key}[${idx + 1}].${colKey}`,
              colKey,
              'register_cell',
              stringifyValue(colVal),
            ]
              .map((cell) => escapeCsvCell(String(cell ?? '')))
              .join(','),
          );
        }
      });
      continue;
    }

    lines.push(
      [
        doc.uid,
        template.code,
        doc.verificationCode,
        doc.patientName,
        doc.patientMrn,
        field.sectionTitle,
        field.key,
        field.label,
        field.type,
        stringifyValue(rawVal),
      ]
        .map((cell) => escapeCsvCell(String(cell ?? '')))
        .join(','),
    );
  }

  return [header, ...lines].join('\n');
}

function escapeHl7Field(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\\/g, '\\E\\')
    .replace(/\|/g, '\\F\\')
    .replace(/\^/g, '\\S\\')
    .replace(/~/g, '\\R\\')
    .replace(/&/g, '\\T\\')
    .trim();
}

function toHl7Timestamp(rawDate?: string): string {
  const d = rawDate ? new Date(rawDate) : new Date();
  if (Number.isNaN(d.getTime())) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(rawDate ?? '').trim());
    if (m) {
      return `${m[3]}${m[2].padStart(2, '0')}${m[1].padStart(2, '0')}000000`;
    }
    return new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  }
  return d.toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
}

function normalizeHl7Sex(raw: unknown): string {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s === 'M' || s === 'MALE') return 'M';
  if (s === 'F' || s === 'FEMALE') return 'F';
  return 'U';
}

export function buildHl7v2Message(
  doc: DocumentInstance,
  template: DocumentTemplate,
  branding: HospitalBranding,
): string {
  const ts = toHl7Timestamp(doc.updatedAt);
  const fac = escapeHl7Field(branding.hospitalName || 'OPES_HEALTH_DMS');
  const admRows = Array.isArray(doc.formData['admission_register_rows'])
    ? (doc.formData['admission_register_rows'] as Array<Record<string, unknown>>).filter(
        (r) => r && typeof r === 'object' && (String(r['col4Name'] ?? '').trim() || String(r['col15EntryDiagnosis'] ?? '').trim()),
      )
    : [];
  const consRows = Array.isArray(doc.formData['consultation_register_rows'])
    ? (doc.formData['consultation_register_rows'] as Array<Record<string, unknown>>).filter(
        (r) => r && typeof r === 'object' && (String(r['col4Name'] ?? '').trim() || String(r['col15Diagnosis'] ?? '').trim()),
      )
    : [];

  const segments: string[] = [];

  if (admRows.length > 0 || consRows.length > 0) {
    admRows.forEach((row, idx) => {
      const msgId = `${doc.uid}-ADM-${idx + 1}`;
      const outcome = String(row['col22Future'] ?? '').trim();
      const disDate = String(row['col18DischargeDate'] ?? '').trim();
      const eventType = outcome || disDate ? 'A03' : 'A01';
      const patCode = escapeHl7Field(row['col9PatientCode'] || `${doc.uid}-R${idx + 1}`);
      const patName = escapeHl7Field(row['col4Name'] || 'UNKNOWN');
      const ward = escapeHl7Field(doc.formData['ward_service'] || branding.healthDistrict || 'INPATIENT');
      const admTs = toHl7Timestamp(String(row['col14EntryDate'] ?? row['col1Date'] ?? doc.createdAt));
      const disTs = disDate ? toHl7Timestamp(disDate) : '';
      segments.push(`MSH|^~\\&|OPES_DMS|${fac}|HIS|${fac}|${ts}||ADT^${eventType}|${msgId}|P|2.5.1`);
      segments.push(`EVN|${eventType}|${ts}`);
      segments.push(
        `PID|${idx + 1}||${patCode}^^^OPES^MR||${patName}|||${normalizeHl7Sex(row['col5Sex'])}|||${escapeHl7Field(row['col11Residence'])}||${escapeHl7Field(row['col12Contact'])}|||${escapeHl7Field(row['col7Marital'])}`,
      );
      segments.push(
        `PV1|${idx + 1}|I|${ward}|||||||||||||||||${escapeHl7Field(doc.encounterNumber || msgId)}||||||||||||||||||||||||${admTs}|${disTs}`,
      );
      const entryDx = String(row['col15EntryDiagnosis'] ?? '').trim();
      if (entryDx) {
        segments.push(`DG1|1||${escapeHl7Field(entryDx)}|${escapeHl7Field(entryDx)}|${admTs}|A`);
      }
      const exitDx = String(row['col20DischargeDiagnosis'] ?? '').trim();
      if (exitDx) {
        segments.push(`DG1|2||${escapeHl7Field(exitDx)}|${escapeHl7Field(exitDx)}|${disTs || ts}|F`);
      }
      const meds = [row['col17ReceivedTreatment'], row['col21RelayTreatment']]
        .map((v) => String(v ?? '').trim())
        .filter(Boolean)
        .join(' | ');
      if (meds) {
        segments.push(`OBX|1|TX|RX^TREATMENT||${escapeHl7Field(meds)}||||||F`);
      }
      if (outcome) {
        segments.push(`OBX|2|TX|OUTCOME^DISCHARGE_DISPOSITION||${escapeHl7Field(outcome)}||||||F`);
      }
    });

    consRows.forEach((row, idx) => {
      const msgId = `${doc.uid}-CONS-${idx + 1}`;
      const mrn = escapeHl7Field(row['col7Mrn'] || `${doc.uid}-C${idx + 1}`);
      const patName = escapeHl7Field(row['col4Name'] || 'UNKNOWN');
      const clinic = escapeHl7Field(doc.formData['clinic_service'] || 'OUTPATIENT');
      const visitTs = toHl7Timestamp(String(row['col1Date'] ?? doc.createdAt));
      segments.push(`MSH|^~\\&|OPES_DMS|${fac}|HIS|${fac}|${ts}||ORU^R01|${msgId}|P|2.5.1`);
      segments.push(
        `PID|${idx + 1}||${mrn}^^^OPES^MR||${patName}|||${normalizeHl7Sex(row['col5Sex'])}|||${escapeHl7Field(row['col8Residence'])}||${escapeHl7Field(row['col9Contact'])}`,
      );
      segments.push(
        `PV1|${idx + 1}|O|${clinic}|||||||||||||||||${msgId}||||||||||||||||||||||||${visitTs}`,
      );
      const dx = String(row['col15Diagnosis'] ?? '').trim();
      if (dx) {
        segments.push(`DG1|1||${escapeHl7Field(dx)}|${escapeHl7Field(dx)}|${visitTs}|W`);
      }
      let obxSeq = 1;
      const obsPairs: Array<[string, string, unknown]> = [
        ['VITALS', 'Vitals', row['col10Vitals']],
        ['CC', 'Chief Complaint', row['col11Complaint']],
        ['NOTES', 'Clinical Notes', row['col12ClinicalNotes']],
        ['INV', 'Investigations', row['col13Investigations']],
        ['FIND', 'Findings', row['col14Findings']],
        ['RX', 'Treatment', row['col16Treatment']],
        ['DISP', 'Disposition', row['col17Disposition']],
      ];
      for (const [code, label, val] of obsPairs) {
        const clean = String(val ?? '').trim();
        if (!clean) continue;
        segments.push(`OBX|${obxSeq}|TX|${code}^${label}||${escapeHl7Field(clean)}||||||F`);
        obxSeq += 1;
      }
    });

    return segments.join('\r\n') + '\r\n';
  }

  // Standard single-patient clinical document HL7 v2.5.1 ORU^R01
  segments.push(`MSH|^~\\&|OPES_DMS|${fac}|HIS|${fac}|${ts}||ORU^R01|${escapeHl7Field(doc.uid)}|P|2.5.1`);
  segments.push(
    `PID|1||${escapeHl7Field(doc.patientMrn || doc.uid)}^^^OPES^MR||${escapeHl7Field(doc.patientName || 'UNKNOWN')}||${escapeHl7Field(doc.patientDob || '').replace(/-/g, '')}|U`,
  );
  segments.push(
    `PV1|1|O|${escapeHl7Field(doc.departmentCode)}|||||||||||||||||${escapeHl7Field(doc.encounterNumber || doc.uid)}||||||||||||||||||||||||${toHl7Timestamp(doc.createdAt)}`,
  );
  segments.push(`OBR|1|${escapeHl7Field(doc.uid)}||${escapeHl7Field(template.code)}^${escapeHl7Field(template.title)}|||${ts}`);
  let seq = 1;
  for (const field of flattenTemplateFields(template, doc.formData)) {
    const val = doc.formData[field.key];
    if (val === undefined || val === null || val === '') continue;
    segments.push(
      `OBX|${seq}|TX|${escapeHl7Field(field.key)}^${escapeHl7Field(field.label)}||${escapeHl7Field(stringifyValue(val))}|${escapeHl7Field(field.unit ?? '')}|||||${doc.status === 'FINALIZED' ? 'F' : 'P'}`,
    );
    seq += 1;
  }

  return segments.join('\r\n') + '\r\n';
}

export function buildErpCsvExport(doc: DocumentInstance, template: DocumentTemplate): string {
  const data = (doc.formData ?? {}) as Record<string, unknown>;
  const parseNum = (val: unknown) => {
    const n = Number(String(val ?? '').replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) ? n : 0;
  };
  const currency = String(data['org_currency'] ?? 'USD').trim() || 'USD';
  const taxRate = Math.max(0, parseNum(data['tax_rate'] ?? 0));
  const vendorName = String(
    data['vendor_name'] ?? data['supplier_name'] ?? data['counterparty_name'] ?? '',
  ).trim();
  const refNo = String(data['org_ref_no'] ?? data['invoice_no'] ?? doc.uid).trim();
  const poRef = String(data['po_ref'] ?? doc.parentUid ?? '').trim();
  const issueDate = String(data['org_date'] ?? data['invoice_date'] ?? doc.createdAt.slice(0, 10)).trim();
  const costCenter = String(data['org_cost_center'] ?? '').trim();

  // Locate primary line items table
  let itemRows: Array<Record<string, string>> = [];
  for (const val of Object.values(data)) {
    if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'object' && val[0] !== null && 'col0' in val[0]) {
      itemRows = val as Array<Record<string, string>>;
      break;
    }
  }
  const nonEmptyRows = itemRows.filter((r) =>
    Object.values(r).some((v) => String(v ?? '').trim().length > 0),
  );

  const subtotal =
    nonEmptyRows.length > 0
      ? nonEmptyRows.reduce((sum, r) => sum + parseNum(r['col2']) * parseNum(r['col3']), 0)
      : parseNum(data['contract_value'] ?? data['value_amount'] ?? 0);
  const taxAmount = subtotal * (taxRate / 100);
  const grandTotal = subtotal + taxAmount;

  const header = [
    'document_uid',
    'template_code',
    'document_type',
    'status',
    'workflow_stage',
    'issue_date',
    'reference_no',
    'po_reference',
    'department_code',
    'cost_center',
    'vendor_name',
    'currency',
    'tax_rate_pct',
    'line_no',
    'item_code',
    'description',
    'quantity',
    'unit_price',
    'line_total',
    'document_subtotal',
    'document_tax',
    'document_grand_total',
    'verification_code',
  ].join(',');

  const rowsToEmit =
    nonEmptyRows.length > 0
      ? nonEmptyRows.map((r, idx) => {
          const qty = parseNum(r['col2']);
          const price = parseNum(r['col3']);
          const lineTotal = qty * price || parseNum(r['col4']);
          return [
            doc.uid,
            template.code,
            template.documentType,
            doc.status,
            doc.workflowStage ?? 'DRAFT',
            issueDate,
            refNo,
            poRef,
            doc.departmentCode,
            costCenter,
            vendorName,
            currency,
            taxRate.toFixed(2),
            String(idx + 1),
            String(r['col0'] ?? ''),
            String(r['col1'] ?? ''),
            qty ? String(qty) : String(r['col2'] ?? ''),
            price ? price.toFixed(2) : String(r['col3'] ?? ''),
            lineTotal.toFixed(2),
            subtotal.toFixed(2),
            taxAmount.toFixed(2),
            grandTotal.toFixed(2),
            doc.verificationCode,
          ];
        })
      : [
          [
            doc.uid,
            template.code,
            template.documentType,
            doc.status,
            doc.workflowStage ?? 'DRAFT',
            issueDate,
            refNo,
            poRef,
            doc.departmentCode,
            costCenter,
            vendorName,
            currency,
            taxRate.toFixed(2),
            '1',
            template.code,
            doc.title,
            '1',
            subtotal.toFixed(2),
            subtotal.toFixed(2),
            subtotal.toFixed(2),
            taxAmount.toFixed(2),
            grandTotal.toFixed(2),
            doc.verificationCode,
          ],
        ];

  return [
    header,
    ...rowsToEmit.map((cols) => cols.map((cell) => escapeCsvCell(String(cell ?? ''))).join(',')),
  ].join('\n');
}

