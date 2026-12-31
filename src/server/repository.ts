import {createHash, randomBytes} from 'node:crypto';
import {and, desc, eq, inArray, isNull, or, sql, type SQL} from 'drizzle-orm';
import {db} from '../db/index.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {
  autoResolveDeficienciesForDocument,
  triggerRoutingRulesForEvent,
} from './enterprise-dms-repository.ts';
import {
  approvalSteps,
  auditEvents,
  clinicalMacros,
  contracts,
  departments,
  documentComments,
  documentInstances,
  documentTemplates,
  documentVersions,
  hospitalBranding,
  opsSettings,
  patients,
  userFavoriteTemplates,
  users,
  vaultFiles,
} from '../db/schema.ts';
import {
  DEFAULT_BRANDING,
  DOCUMENT_TYPE_LABELS,
  STATUS_LABELS,
  type AnalyticsSummary,
  type ClinicalMacro,
  type DocumentStatus,
  type DocumentTypeCode,
  type HospitalBranding,
  type TemplateSchema,
} from '../shared/types.ts';
import {canAccessSensitiveDept} from '../shared/permissions.ts';
import {expandMultilingualSearchTerms} from '../shared/form-languages.ts';
import {
  computeDocumentHash,
  generateDocumentUid,
  generateVerificationCode,
  maskMrn,
  maskPatientName,
} from './hash.ts';
import {getPolicyAlertsForUser} from './dms-repository.ts';
import {enforceRoutingRuleOnSubmit} from './services/opes-routing-enforcer.ts';

function sanitizeDbError(context: string, error: unknown): never {
  console.error(`Database error [${context}]:`, error);
  throw new Error('Database operation failed. Please try again later.', {cause: error});
}

function mapBrandingRow(row: typeof hospitalBranding.$inferSelect): HospitalBranding {
  return {
    hospitalName: row.hospitalName,
    tagline: row.tagline,
    address: row.address,
    phone: row.phone,
    emergencyPhone: row.emergencyPhone,
    email: row.email,
    website: row.website,
    licenseNumber: row.licenseNumber,
    authorizationNumber: row.authorizationNumber,
    regionalDelegation: row.regionalDelegation,
    healthDistrict: row.healthDistrict,
    healthArea: row.healthArea,
    facilityCategory: row.facilityCategory,
    facilityStatus: row.facilityStatus,
    primaryColor: row.primaryColor,
    accentColor: row.accentColor,
    logoDataUrl: row.logoDataUrl,
    watermarkDataUrl: row.watermarkDataUrl,
    watermarkEnabled: row.watermarkEnabled,
    watermarkOpacity: row.watermarkOpacity,
    signatureDataUrl: row.signatureDataUrl,
    signatureName: row.signatureName,
    signatureTitle: row.signatureTitle,
    stampDataUrl: row.stampDataUrl,
    certificateLogoDataUrl: row.certificateLogoDataUrl ?? '',
    defaultCertificateBorderId: row.defaultCertificateBorderId ?? '',
    certificateSealConfig: (row.certificateSealConfig as HospitalBranding['certificateSealConfig']) ?? null,
    headerLayout: (row.headerLayout as HospitalBranding['headerLayout']) || 'CLASSIC',
    defaultPaperSize:
      row.defaultPaperSize === 'A5' ||
      row.defaultPaperSize === 'LONG_3X' ||
      row.defaultPaperSize === 'LONG_4X'
        ? row.defaultPaperSize
        : 'A4',
    footerDisclaimer: row.footerDisclaimer,
  };
}

function brandingSlugForTenant(tenantId?: number | null): string {
  return tenantId && Number.isInteger(tenantId) && tenantId > 0 ? `tenant-${tenantId}` : 'default';
}

export async function getHospitalBranding(tenantId?: number | null): Promise<HospitalBranding> {
  try {
    if (tenantId && Number.isInteger(tenantId) && tenantId > 0) {
      const [campusRow] = await db
        .select()
        .from(hospitalBranding)
        .where(eq(hospitalBranding.slug, brandingSlugForTenant(tenantId)));
      if (campusRow) return mapBrandingRow(campusRow);
    }
    const [row] = await db
      .select()
      .from(hospitalBranding)
      .where(eq(hospitalBranding.slug, 'default'));
    if (!row) return DEFAULT_BRANDING;
    return mapBrandingRow(row);
  } catch (error) {
    sanitizeDbError('getHospitalBranding', error);
  }
}

export async function updateHospitalBranding(
  patch: HospitalBranding,
  tenantId?: number | null,
): Promise<HospitalBranding> {
  try {
    const slug = brandingSlugForTenant(tenantId);
    const dbPatch = {
      ...patch,
      certificateLogoDataUrl: patch.certificateLogoDataUrl ?? '',
      defaultCertificateBorderId: patch.defaultCertificateBorderId ?? '',
      certificateSealConfig: (patch.certificateSealConfig ?? null) as Record<string, unknown> | null,
      updatedAt: new Date(),
    };
    const [row] = await db
      .insert(hospitalBranding)
      .values({
        slug,
        ...dbPatch,
      })
      .onConflictDoUpdate({
        target: hospitalBranding.slug,
        set: dbPatch,
      })
      .returning();
    return mapBrandingRow(row);
  } catch (error) {
    sanitizeDbError('updateHospitalBranding', error);
  }
}

export async function listCampusBrandingSlugs(): Promise<
  Array<{slug: string; tenantId: number | null; hospitalName: string; primaryColor: string; updatedAt: string}>
> {
  try {
    const rows = await db
      .select({
        slug: hospitalBranding.slug,
        hospitalName: hospitalBranding.hospitalName,
        primaryColor: hospitalBranding.primaryColor,
        updatedAt: hospitalBranding.updatedAt,
      })
      .from(hospitalBranding);
    return rows.map((r) => {
      const match = /^tenant-(\d+)$/.exec(r.slug);
      return {
        slug: r.slug,
        tenantId: match ? Number(match[1]) : null,
        hospitalName: r.hospitalName,
        primaryColor: r.primaryColor,
        updatedAt: r.updatedAt.toISOString(),
      };
    });
  } catch (error) {
    sanitizeDbError('listCampusBrandingSlugs', error);
  }
}

export async function deleteCampusBrandingOverride(tenantId: number): Promise<boolean> {
  try {
    const slug = brandingSlugForTenant(tenantId);
    if (slug === 'default') return false;
    const deleted = await db
      .delete(hospitalBranding)
      .where(eq(hospitalBranding.slug, slug))
      .returning({id: hospitalBranding.id});
    return deleted.length > 0;
  } catch (error) {
    sanitizeDbError('deleteCampusBrandingOverride', error);
  }
}

export async function upsertUser(uid: string, email: string, displayName?: string) {
  try {
    const cleanEmail = email.trim();
    const cleanName = displayName?.trim() || cleanEmail.split('@')[0] || 'Clinician';
    const [existingByUid] = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (existingByUid) {
      const [updated] = await db
        .update(users)
        .set({
          email: cleanEmail || existingByUid.email,
          displayName: existingByUid.displayName || cleanName,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingByUid.id))
        .returning();
      return updated!;
    }

    if (cleanEmail) {
      const [existingByEmail] = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${cleanEmail.toLowerCase()}`)
        .limit(1);
      if (existingByEmail) {
        const [linked] = await db
          .update(users)
          .set({
            uid,
            displayName: existingByEmail.displayName || cleanName,
            updatedAt: new Date(),
          })
          .where(eq(users.id, existingByEmail.id))
          .returning();
        return linked!;
      }
    }

    const [created] = await db
      .insert(users)
      .values({uid, email: cleanEmail, displayName: cleanName})
      .returning();
    return created!;
  } catch (error) {
    sanitizeDbError('upsertUser', error);
  }
}

export async function listDepartmentsWithCounts() {
  try {
    const rows = await db
      .select({
        id: departments.id,
        code: departments.code,
        name: departments.name,
        description: departments.description,
        floorWing: departments.floorWing,
        sortOrder: departments.sortOrder,
        templateCount: sql<number>`count(${documentTemplates.id})::int`,
      })
      .from(departments)
      .leftJoin(documentTemplates, eq(departments.code, documentTemplates.departmentCode))
      .groupBy(departments.id)
      .orderBy(departments.sortOrder);
    return rows;
  } catch (error) {
    sanitizeDbError('listDepartmentsWithCounts', error);
  }
}

function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

function tokenizeSearchQuery(raw: string): string[] {
  return raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 8);
}

function likeContains(column: unknown, token: string): SQL {
  const escaped = escapeLikePattern(token);
  return sql`${column} ILIKE ${`%${escaped}%`} ESCAPE '\\'`;
}

export async function listTemplates(filters: {
  department?: string;
  departments?: string[];
  type?: string;
  category?: string;
  status?: string;
  onlyCustom?: boolean;
  codes?: string[];
  q?: string;
  page?: number;
  limit?: number;
}) {
  try {
    const conditions: SQL[] = [];
    if (filters.department && filters.department !== 'ALL') {
      conditions.push(eq(documentTemplates.departmentCode, filters.department));
    } else if (filters.departments && filters.departments.length > 0) {
      conditions.push(inArray(documentTemplates.departmentCode, filters.departments.map((d) => d.toUpperCase())));
    }
    if (filters.type && filters.type !== 'ALL') {
      conditions.push(eq(documentTemplates.documentType, filters.type));
    }
    if (filters.category && filters.category !== 'ALL') {
      conditions.push(eq(documentTemplates.category, filters.category));
    }
    if (filters.status && filters.status !== 'ALL') {
      conditions.push(eq(documentTemplates.status, filters.status.toUpperCase()));
    } else if (!filters.status) {
      // Default catalog shows active published templates only.
      conditions.push(eq(documentTemplates.status, 'ACTIVE'));
    }
    if (filters.onlyCustom) {
      conditions.push(eq(documentTemplates.isCustom, true));
    }
    if (filters.codes && filters.codes.length > 0) {
      conditions.push(inArray(documentTemplates.code, filters.codes.map((c) => c.toUpperCase())));
    }

    const rawQ = filters.q?.trim() ?? '';
    const tokens = tokenizeSearchQuery(rawQ);
    const limit = filters.limit ? Math.min(Math.max(filters.limit, 1), 200) : 60;
    const page = filters.page ? Math.max(filters.page, 1) : 1;

    for (const tok of tokens) {
      const {terms, deptCodes} = expandMultilingualSearchTerms(tok);
      const clauses: SQL[] = [];
      for (const term of terms) {
        const c = or(
          likeContains(documentTemplates.title, term),
          likeContains(documentTemplates.code, term),
          likeContains(documentTemplates.departmentCode, term),
          likeContains(documentTemplates.description, term),
          likeContains(documentTemplates.category, term),
          likeContains(documentTemplates.documentType, term),
        );
        if (c) clauses.push(c);
      }
      if (deptCodes.length > 0) {
        clauses.push(inArray(documentTemplates.departmentCode, deptCodes));
      }
      const tokCond = clauses.length > 0 ? or(...clauses) : undefined;
      if (tokCond) conditions.push(tokCond);
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [{count: total}] = await db
      .select({count: sql<number>`count(*)::int`})
      .from(documentTemplates)
      .where(whereClause);

    if (tokens.length === 0) {
      const rows = await db
        .select()
        .from(documentTemplates)
        .where(whereClause)
        .orderBy(documentTemplates.departmentCode, documentTemplates.code)
        .limit(limit)
        .offset((page - 1) * limit);

      return {templates: rows, total, page, limit};
    }

    // Parameterized relevance ranking in PostgreSQL
    const exactEscaped = escapeLikePattern(rawQ.toLowerCase());
    const prefixPattern = `${exactEscaped}%`;
    const containsPattern = `%${exactEscaped}%`;
    const rankExpr = sql<number>`(
      CASE
        WHEN lower(${documentTemplates.code}) = ${rawQ.toLowerCase()} THEN 100
        WHEN lower(${documentTemplates.title}) = ${rawQ.toLowerCase()} THEN 95
        WHEN lower(${documentTemplates.code}) LIKE ${prefixPattern} ESCAPE '\\' THEN 80
        WHEN lower(${documentTemplates.title}) LIKE ${prefixPattern} ESCAPE '\\' THEN 70
        WHEN lower(${documentTemplates.title}) LIKE ${containsPattern} ESCAPE '\\' THEN 50
        WHEN lower(${documentTemplates.code}) LIKE ${containsPattern} ESCAPE '\\' THEN 45
        WHEN lower(${documentTemplates.departmentCode}) = ${rawQ.toLowerCase()} THEN 35
        ELSE 15
      END
    )`;

    const rows = await db
      .select()
      .from(documentTemplates)
      .where(whereClause)
      .orderBy(desc(rankExpr), documentTemplates.departmentCode, documentTemplates.code)
      .limit(limit)
      .offset((page - 1) * limit);

    return {
      templates: rows,
      total,
      page,
      limit,
    };
  } catch (error) {
    sanitizeDbError('listTemplates', error);
  }
}

export async function getCatalogSummary() {
  try {
    const [totalRow] = await db
      .select({count: sql<number>`count(*)::int`})
      .from(documentTemplates);
    const byType = await db
      .select({
        documentType: documentTemplates.documentType,
        count: sql<number>`count(*)::int`,
      })
      .from(documentTemplates)
      .groupBy(documentTemplates.documentType);
    return {
      totalTemplates: totalRow?.count ?? 0,
      byType,
    };
  } catch (error) {
    sanitizeDbError('getCatalogSummary', error);
  }
}

export async function getTemplateByCode(code: string) {
  try {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return null;
    const [row] = await db
      .select()
      .from(documentTemplates)
      .where(eq(documentTemplates.code, normalized));
    return row ?? null;
  } catch (error) {
    sanitizeDbError('getTemplateByCode', error);
  }
}

export async function incrementTemplateDownloadCount(code: string): Promise<number | null> {
  try {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return null;
    const [row] = await db
      .update(documentTemplates)
      .set({
        downloadCount: sql`${documentTemplates.downloadCount} + 1`,
      })
      .where(sql`UPPER(${documentTemplates.code}) = ${normalized}`)
      .returning({downloadCount: documentTemplates.downloadCount});
    return row ? row.downloadCount : null;
  } catch (error) {
    sanitizeDbError('incrementTemplateDownloadCount', error);
  }
}

const ADMIN_SCOPE_DEPTS = ['ADMIN', 'HR', 'INV', 'FIN', 'FAC', 'IT'];

export async function unifiedSearch(input: {
  q: string;
  scope?: string;
  limit?: number;
  viewer?: {role: string; email: string};
}) {
  const startedAt = Date.now();
  try {
    const rawQ = input.q.trim();
    const qLower = rawQ.toLowerCase();
    const tokens = tokenizeSearchQuery(rawQ);
    const scope = (input.scope || 'ALL').toUpperCase();
    const maxTpl = Math.min(Math.max(input.limit ?? 12, 1), 30);
    const exactEscaped = escapeLikePattern(qLower);
    const prefixPattern = `${exactEscaped}%`;
    const containsPattern = `%${exactEscaped}%`;

    const includeDepts = scope === 'ALL' || scope === 'DEPARTMENTS' || scope === 'ADMIN';
    const includeTemplates = scope === 'ALL' || scope === 'TEMPLATES' || scope === 'ADMIN';
    const includeDocs = scope === 'ALL' || scope === 'RECORDS' || scope === 'ADMIN';
    const includePatients = scope === 'ALL' || scope === 'PATIENTS';
    const includeVault = scope === 'ALL' || scope === 'VAULT' || scope === 'ADMIN';

    const opsRowsPromise = db
      .select({restrictHrFinance: opsSettings.restrictHrFinance})
      .from(opsSettings)
      .where(eq(opsSettings.slug, 'default'))
      .limit(1);

    // 1. Departments SQL search + live template counts
    const deptConditions: SQL[] = [];
    if (scope === 'ADMIN') {
      deptConditions.push(inArray(departments.code, ADMIN_SCOPE_DEPTS));
    }
    for (const tok of tokens) {
      const {terms, deptCodes} = expandMultilingualSearchTerms(tok);
      const clauses: SQL[] = [];
      for (const term of terms) {
        const c = or(
          likeContains(departments.code, term),
          likeContains(departments.name, term),
          likeContains(departments.description, term),
          likeContains(departments.floorWing, term),
        );
        if (c) clauses.push(c);
      }
      if (deptCodes.length > 0) {
        clauses.push(inArray(departments.code, deptCodes));
      }
      const tokCond = clauses.length > 0 ? or(...clauses) : undefined;
      if (tokCond) deptConditions.push(tokCond);
    }
    const deptWhere = deptConditions.length > 0 ? and(...deptConditions) : undefined;

    const deptPromise = includeDepts
      ? Promise.all([
          db
            .select({count: sql<number>`count(*)::int`})
            .from(departments)
            .where(deptWhere),
          db
            .select({
              id: departments.id,
              code: departments.code,
              name: departments.name,
              description: departments.description,
              floorWing: departments.floorWing,
              sortOrder: departments.sortOrder,
              templateCount: sql<number>`(SELECT count(*)::int FROM document_templates dt WHERE dt.department_code = ${departments.code} AND dt.status = 'ACTIVE')`,
            })
            .from(departments)
            .where(deptWhere)
            .orderBy(
              ...(tokens.length > 0
                ? [
                    desc(
                      sql<number>`CASE
                        WHEN lower(${departments.code}) = ${qLower} THEN 100
                        WHEN lower(${departments.name}) = ${qLower} THEN 95
                        WHEN lower(${departments.code}) LIKE ${prefixPattern} ESCAPE '\\' THEN 80
                        WHEN lower(${departments.name}) LIKE ${prefixPattern} ESCAPE '\\' THEN 70
                        WHEN lower(${departments.name}) LIKE ${containsPattern} ESCAPE '\\' THEN 45
                        ELSE 15
                      END`,
                    ),
                  ]
                : []),
              departments.sortOrder,
              departments.name,
            )
            .limit(8),
        ])
      : Promise.resolve([[{count: 0}], []] as const);

    // 2. Templates SQL search (active published templates, ranked in PostgreSQL)
    const tplConditions: SQL[] = [eq(documentTemplates.status, 'ACTIVE')];
    if (scope === 'ADMIN') {
      tplConditions.push(inArray(documentTemplates.departmentCode, ADMIN_SCOPE_DEPTS));
    }
    for (const tok of tokens) {
      const {terms, deptCodes} = expandMultilingualSearchTerms(tok);
      const clauses: SQL[] = [];
      for (const term of terms) {
        const c = or(
          likeContains(documentTemplates.title, term),
          likeContains(documentTemplates.code, term),
          likeContains(documentTemplates.departmentCode, term),
          likeContains(documentTemplates.category, term),
          likeContains(documentTemplates.documentType, term),
          likeContains(documentTemplates.description, term),
        );
        if (c) clauses.push(c);
      }
      if (deptCodes.length > 0) {
        clauses.push(inArray(documentTemplates.departmentCode, deptCodes));
      }
      const tokCond = clauses.length > 0 ? or(...clauses) : undefined;
      if (tokCond) tplConditions.push(tokCond);
    }
    const tplWhere = and(...tplConditions);

    const tplPromise = includeTemplates
      ? Promise.all([
          db
            .select({count: sql<number>`count(*)::int`})
            .from(documentTemplates)
            .where(tplWhere),
          db
            .select()
            .from(documentTemplates)
            .where(tplWhere)
            .orderBy(
              ...(tokens.length > 0
                ? [
                    desc(
                      sql<number>`CASE
                        WHEN lower(${documentTemplates.code}) = ${qLower} THEN 100
                        WHEN lower(${documentTemplates.title}) = ${qLower} THEN 95
                        WHEN lower(${documentTemplates.code}) LIKE ${prefixPattern} ESCAPE '\\' THEN 80
                        WHEN lower(${documentTemplates.title}) LIKE ${prefixPattern} ESCAPE '\\' THEN 70
                        WHEN lower(${documentTemplates.title}) LIKE ${containsPattern} ESCAPE '\\' THEN 50
                        WHEN lower(${documentTemplates.code}) LIKE ${containsPattern} ESCAPE '\\' THEN 45
                        WHEN lower(${documentTemplates.departmentCode}) = ${qLower} THEN 35
                        ELSE 15
                      END`,
                    ),
                  ]
                : []),
              documentTemplates.departmentCode,
              documentTemplates.code,
            )
            .limit(maxTpl),
        ])
      : Promise.resolve([[{count: 0}], []] as const);

    // 3. Patients SQL search
    const patConditions: SQL[] = [];
    for (const tok of tokens) {
      const c = or(
        likeContains(patients.fullName, tok),
        likeContains(patients.mrn, tok),
        likeContains(patients.phone, tok),
        likeContains(patients.allergies, tok),
        likeContains(patients.wardUnit, tok),
        likeContains(patients.bedLabel, tok),
      );
      if (c) patConditions.push(c);
    }
    const patWhere = patConditions.length > 0 ? and(...patConditions) : undefined;

    const patPromise = includePatients
      ? Promise.all([
          db
            .select({count: sql<number>`count(*)::int`})
            .from(patients)
            .where(patWhere),
          db
            .select({
              id: patients.id,
              mrn: patients.mrn,
              fullName: patients.fullName,
              dateOfBirth: patients.dateOfBirth,
              sex: patients.sex,
              phone: patients.phone,
              bloodGroup: patients.bloodGroup,
              allergies: patients.allergies,
              wardUnit: patients.wardUnit,
              bedLabel: patients.bedLabel,
              updatedAt: patients.updatedAt,
            })
            .from(patients)
            .where(patWhere)
            .orderBy(
              ...(tokens.length > 0
                ? [
                    desc(
                      sql<number>`CASE
                        WHEN lower(${patients.mrn}) = ${qLower} THEN 100
                        WHEN lower(${patients.fullName}) = ${qLower} THEN 95
                        WHEN lower(${patients.mrn}) LIKE ${prefixPattern} ESCAPE '\\' THEN 85
                        WHEN lower(${patients.fullName}) LIKE ${prefixPattern} ESCAPE '\\' THEN 75
                        WHEN lower(${patients.fullName}) LIKE ${containsPattern} ESCAPE '\\' THEN 55
                        ELSE 20
                      END`,
                    ),
                  ]
                : []),
              desc(patients.updatedAt),
            )
            .limit(8),
        ])
      : Promise.resolve([[{count: 0}], []] as const);

    // 4. Document Instances SQL search (access-filtered below)
    const docConditions: SQL[] = [];
    if (scope === 'ADMIN') {
      docConditions.push(inArray(documentInstances.departmentCode, ADMIN_SCOPE_DEPTS));
    }
    for (const tok of tokens) {
      const {terms, deptCodes} = expandMultilingualSearchTerms(tok);
      const clauses: SQL[] = [];
      const baseCond = or(
        likeContains(documentInstances.uid, tok),
        likeContains(documentInstances.patientName, tok),
        likeContains(documentInstances.patientMrn, tok),
        likeContains(documentInstances.verificationCode, tok),
        likeContains(documentInstances.authorName, tok),
        likeContains(documentInstances.encounterNumber, tok),
      );
      if (baseCond) clauses.push(baseCond);
      for (const term of terms) {
        const c = or(
          likeContains(documentInstances.title, term),
          likeContains(documentInstances.templateCode, term),
          likeContains(documentInstances.departmentCode, term),
        );
        if (c) clauses.push(c);
      }
      if (deptCodes.length > 0) {
        clauses.push(inArray(documentInstances.departmentCode, deptCodes));
      }
      const tokCond = clauses.length > 0 ? or(...clauses) : undefined;
      if (tokCond) docConditions.push(tokCond);
    }
    const docWhere = docConditions.length > 0 ? and(...docConditions) : undefined;

    const docPromise = includeDocs
      ? db
          .select({
            id: documentInstances.id,
            uid: documentInstances.uid,
            templateId: documentInstances.templateId,
            templateCode: documentInstances.templateCode,
            templateVersion: documentInstances.templateVersion,
            title: documentInstances.title,
            departmentCode: documentInstances.departmentCode,
            documentType: documentInstances.documentType,
            patientName: documentInstances.patientName,
            patientMrn: documentInstances.patientMrn,
            patientDob: documentInstances.patientDob,
            encounterNumber: documentInstances.encounterNumber,
            status: documentInstances.status,
            workflowStage: documentInstances.workflowStage,
            versionNumber: documentInstances.versionNumber,
            verificationCode: documentInstances.verificationCode,
            authorName: documentInstances.authorName,
            authorEmail: documentInstances.authorEmail,
            updatedAt: documentInstances.updatedAt,
          })
          .from(documentInstances)
          .where(docWhere)
          .orderBy(
            ...(tokens.length > 0
              ? [
                  desc(
                    sql<number>`CASE
                      WHEN lower(${documentInstances.uid}) = ${qLower} THEN 100
                      WHEN lower(${documentInstances.verificationCode}) = ${qLower} THEN 100
                      WHEN lower(${documentInstances.patientMrn}) = ${qLower} THEN 90
                      WHEN lower(${documentInstances.title}) LIKE ${prefixPattern} ESCAPE '\\' THEN 75
                      WHEN lower(${documentInstances.patientName}) LIKE ${prefixPattern} ESCAPE '\\' THEN 70
                      WHEN lower(${documentInstances.title}) LIKE ${containsPattern} ESCAPE '\\' THEN 50
                      ELSE 20
                    END`,
                  ),
                ]
              : []),
            desc(documentInstances.updatedAt),
          )
          .limit(60)
      : Promise.resolve([]);

    // 5. Vault Files SQL search (no binary payload!)
    const vaultConditions: SQL[] = [isNull(vaultFiles.archivedAt)];
    if (scope === 'ADMIN') {
      vaultConditions.push(inArray(vaultFiles.departmentCode, ADMIN_SCOPE_DEPTS));
    }
    for (const tok of tokens) {
      const c = or(
        likeContains(vaultFiles.uid, tok),
        likeContains(vaultFiles.title, tok),
        likeContains(vaultFiles.fileName, tok),
        likeContains(vaultFiles.patientName, tok),
        likeContains(vaultFiles.patientMrn, tok),
        likeContains(vaultFiles.vendorName, tok),
        likeContains(vaultFiles.ocrSummary, tok),
        likeContains(vaultFiles.ocrText, tok),
        likeContains(vaultFiles.departmentCode, tok),
      );
      if (c) vaultConditions.push(c);
    }
    const vaultWhere = and(...vaultConditions);

    const vaultPromise = includeVault
      ? db
          .select({
            id: vaultFiles.id,
            uid: vaultFiles.uid,
            title: vaultFiles.title,
            fileName: vaultFiles.fileName,
            category: vaultFiles.category,
            departmentCode: vaultFiles.departmentCode,
            patientMrn: vaultFiles.patientMrn,
            patientName: vaultFiles.patientName,
            vendorName: vaultFiles.vendorName,
            ocrSummary: vaultFiles.ocrSummary,
            ocrStatus: vaultFiles.ocrStatus,
            uploadedByEmail: vaultFiles.uploadedByEmail,
            updatedAt: vaultFiles.updatedAt,
          })
          .from(vaultFiles)
          .where(vaultWhere)
          .orderBy(desc(vaultFiles.updatedAt))
          .limit(30)
      : Promise.resolve([]);

    const [
      opsRows,
      [deptCountRows, matchedDepts],
      [tplCountRows, matchedTemplates],
      [patCountRows, matchedPatients],
      rawDocs,
      rawVault,
    ] = await Promise.all([
      opsRowsPromise,
      deptPromise,
      tplPromise,
      patPromise,
      docPromise,
      vaultPromise,
    ]);

    const restrictHrFin = opsRows[0]?.restrictHrFinance ?? true;
    const viewerRole = input.viewer?.role ?? '';
    const viewerEmail = (input.viewer?.email ?? '').toLowerCase();

    const allowedDocs =
      restrictHrFin && viewerRole
        ? rawDocs.filter((d) =>
            canAccessSensitiveDept(
              viewerRole,
              d.departmentCode,
              Boolean(d.authorEmail && d.authorEmail.toLowerCase() === viewerEmail),
            ),
          )
        : rawDocs;

    const allowedVault =
      restrictHrFin && viewerRole
        ? rawVault.filter((v) =>
            canAccessSensitiveDept(
              viewerRole,
              v.departmentCode,
              Boolean(v.uploadedByEmail && v.uploadedByEmail.toLowerCase() === viewerEmail),
            ),
          )
        : rawVault;

    const deptTotal = deptCountRows[0]?.count ?? 0;
    const tplTotal = tplCountRows[0]?.count ?? 0;
    const patTotal = patCountRows[0]?.count ?? 0;
    const docTotal = allowedDocs.length;
    const vaultTotal = allowedVault.length;

    return {
      query: rawQ,
      scope,
      tookMs: Date.now() - startedAt,
      counts: {
        templates: tplTotal,
        records: docTotal,
        patients: patTotal,
        vault: vaultTotal,
        departments: deptTotal,
        total: tplTotal + docTotal + patTotal + vaultTotal + deptTotal,
      },
      departments: matchedDepts,
      templates: matchedTemplates,
      patients: matchedPatients,
      records: allowedDocs.slice(0, 10),
      vaultFiles: allowedVault.slice(0, 8),
    };
  } catch (error) {
    sanitizeDbError('unifiedSearch', error);
  }
}

export async function listDocuments(filters: {
  department?: string;
  status?: string;
  q?: string;
  tenantId?: number | null;
  includeNullTenant?: boolean;
}) {
  try {
    const conditions: SQL[] = [];
    if (filters.tenantId) {
      const cond = filters.includeNullTenant
        ? or(eq(documentInstances.tenantId, filters.tenantId), isNull(documentInstances.tenantId))
        : eq(documentInstances.tenantId, filters.tenantId);
      if (cond) conditions.push(cond);
    }
    if (filters.department && filters.department !== 'ALL') {
      conditions.push(eq(documentInstances.departmentCode, filters.department));
    }
    if (filters.status && filters.status !== 'ALL') {
      conditions.push(eq(documentInstances.status, filters.status));
    }

    const rawQ = filters.q?.trim() ?? '';
    const tokens = tokenizeSearchQuery(rawQ);
    for (const tok of tokens) {
      const {terms, deptCodes} = expandMultilingualSearchTerms(tok);
      const clauses: SQL[] = [];
      const baseCond = or(
        likeContains(documentInstances.uid, tok),
        likeContains(documentInstances.patientName, tok),
        likeContains(documentInstances.patientMrn, tok),
        likeContains(documentInstances.verificationCode, tok),
        likeContains(documentInstances.authorName, tok),
        likeContains(documentInstances.encounterNumber, tok),
      );
      if (baseCond) clauses.push(baseCond);
      for (const term of terms) {
        const c = or(
          likeContains(documentInstances.title, term),
          likeContains(documentInstances.templateCode, term),
          likeContains(documentInstances.departmentCode, term),
        );
        if (c) clauses.push(c);
      }
      if (deptCodes.length > 0) {
        clauses.push(inArray(documentInstances.departmentCode, deptCodes));
      }
      const tokCond = clauses.length > 0 ? or(...clauses) : undefined;
      if (tokCond) conditions.push(tokCond);
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const rows = await db
      .select()
      .from(documentInstances)
      .where(whereClause)
      .orderBy(desc(documentInstances.updatedAt));

    return rows;
  } catch (error) {
    sanitizeDbError('listDocuments', error);
  }
}

export async function getDocumentById(id: number) {
  try {
    const [doc] = await db
      .select()
      .from(documentInstances)
      .where(eq(documentInstances.id, id));
    return doc ?? null;
  } catch (error) {
    sanitizeDbError('getDocumentById', error);
  }
}

export async function getDocumentByUid(uid: string) {
  try {
    const normalized = uid.trim().toUpperCase();
    if (!normalized) return null;
    const [doc] = await db
      .select()
      .from(documentInstances)
      .where(eq(documentInstances.uid, normalized));
    return doc ?? null;
  } catch (error) {
    sanitizeDbError('getDocumentByUid', error);
  }
}

export async function createDocumentFromTemplate(input: {
  templateCode: string;
  patientName: string;
  patientMrn: string;
  patientDob: string;
  encounterNumber: string;
  formData: Record<string, unknown>;
  authorUserId?: number | null;
  authorName: string;
  authorEmail: string;
  parentDocumentId?: number | null;
  parentUid?: string | null;
  amendmentReason?: string | null;
  tenantId?: number | null;
}) {
  try {
    const template = await getTemplateByCode(input.templateCode);
    if (!template) return null;

    const mergedData: Record<string, unknown> = {
      ...input.formData,
      ...(input.patientName ? {patient_name: input.patientName} : {}),
      ...(input.patientMrn ? {patient_mrn: input.patientMrn} : {}),
      ...(input.patientDob ? {patient_dob: input.patientDob} : {}),
      ...(input.encounterNumber ? {encounter_no: input.encounterNumber} : {}),
    };

    const uid = generateDocumentUid();
    const verificationCode = generateVerificationCode();
    const contentHash = computeDocumentHash({
      templateCode: template.code,
      templateVersion: template.currentVersion,
      patientName: input.patientName,
      patientMrn: input.patientMrn,
      patientDob: input.patientDob,
      formData: mergedData,
    });

    const [created] = await db
      .insert(documentInstances)
      .values({
        uid,
        templateId: template.id,
        templateCode: template.code,
        templateVersion: template.currentVersion,
        title: input.parentUid ? `${template.title} (Addendum)` : template.title,
        departmentCode: template.departmentCode,
        documentType: template.documentType,
        patientName: input.patientName,
        patientMrn: input.patientMrn,
        patientDob: input.patientDob,
        ...(input.tenantId ? {tenantId: input.tenantId} : {}),
        encounterNumber: input.encounterNumber,
        status: 'DRAFT',
        versionNumber: 1,
        formData: mergedData,
        verificationCode,
        contentHash,
        authorUserId: input.authorUserId ?? null,
        authorName: input.authorName,
        authorEmail: input.authorEmail,
        requiresCosign: template.requiresCosign,
        parentDocumentId: input.parentDocumentId ?? null,
        parentUid: input.parentUid ?? null,
        amendmentReason: input.amendmentReason ?? null,
      })
      .returning();

    await db.insert(documentVersions).values({
      documentId: created.id,
      versionNumber: 1,
      summary: input.parentUid
        ? `Addendum issued for ${input.parentUid}: ${input.amendmentReason ?? ''}`.trim()
        : 'Initial document created',
      status: 'DRAFT',
      formData: mergedData,
      contentHash,
      editedByUserId: input.authorUserId ?? null,
      editedByName: input.authorName,
    });

    await appendChainedAuditEvent({
      documentId: created.id,
      templateCode: template.code,
      action: input.parentUid ? 'ADDENDUM_CREATED' : 'CREATED',
      actorName: input.authorName,
      actorEmail: input.authorEmail,
      details: {
        uid: created.uid,
        versionNumber: 1,
        ...(input.parentUid ? {parentUid: input.parentUid, reason: input.amendmentReason} : {}),
      },
    });

    // Fire event-driven routing rules + auto-resolve matching MISSING_DOCUMENT deficiencies
    await Promise.allSettled([
      triggerRoutingRulesForEvent({
        triggerEvent: 'DOCUMENT_CREATED',
        targetType: 'DOCUMENT',
        targetId: created.id,
        targetLabel: `${created.uid} — ${created.title}`,
        departmentCode: created.departmentCode,
        category: template.code,
        tags: [],
        missingMrn: !created.patientMrn,
        actorName: input.authorName,
        actorEmail: input.authorEmail,
      }),
      autoResolveDeficienciesForDocument({
        event: 'CREATED',
        documentId: created.id,
        patientMrn: created.patientMrn,
        encounterNumber: created.encounterNumber,
        templateCode: template.code,
        actorName: input.authorName,
        actorEmail: input.authorEmail,
      }),
    ]);

    return created;
  } catch (error) {
    sanitizeDbError('createDocumentFromTemplate', error);
  }
}

export interface RequisitionPacketMeta {
  packetId: string;
  priority: 'ROUTINE' | 'URGENT' | 'STAT';
  clinicalIndication: string;
  orderingDepartment: string;
  itemIndex: number;
  itemCount: number;
  createdAt: string;
  createdByName: string;
  createdByEmail: string;
  itemNote?: string;
}

export async function listRequisitionTemplates() {
  try {
    const rows = await db
      .select({
        id: documentTemplates.id,
        code: documentTemplates.code,
        title: documentTemplates.title,
        departmentCode: documentTemplates.departmentCode,
        documentType: documentTemplates.documentType,
        category: documentTemplates.category,
        description: documentTemplates.description,
        requiresCosign: documentTemplates.requiresCosign,
      })
      .from(documentTemplates)
      .where(
        and(
          eq(documentTemplates.status, 'ACTIVE'),
          or(
            eq(documentTemplates.documentType, 'ORDER'),
            sql`${documentTemplates.code} LIKE 'LAB-REQ-%'`,
            sql`${documentTemplates.code} LIKE 'RAD-REQ-%'`,
            sql`${documentTemplates.code} LIKE 'LAB-BLD-%'`,
            sql`${documentTemplates.code} LIKE 'LAB-COC-%'`,
          ),
        ),
      );

    // Exclude non-clinical procurement / finance order forms
    const clinical = rows.filter(
      (r) => r.departmentCode !== 'FIN' && r.departmentCode !== 'INV',
    );

    const deptOrder = (code: string) => {
      if (code === 'LAB') return 0;
      if (code === 'RAD') return 1;
      if (code === 'CARD') return 2;
      if (code === 'ER') return 3;
      if (code === 'ICU') return 4;
      if (code === 'IM') return 5;
      return 10;
    };

    clinical.sort((a, b) => {
      const da = deptOrder(a.departmentCode);
      const dbOrder = deptOrder(b.departmentCode);
      if (da !== dbOrder) return da - dbOrder;
      if (a.departmentCode !== b.departmentCode) {
        return a.departmentCode.localeCompare(b.departmentCode);
      }
      return a.code.localeCompare(b.code);
    });

    const deptCounts: Record<string, number> = {};
    for (const r of clinical) {
      deptCounts[r.departmentCode] = (deptCounts[r.departmentCode] ?? 0) + 1;
    }

    return {templates: clinical, departmentCounts: deptCounts};
  } catch (error) {
    sanitizeDbError('listRequisitionTemplates', error);
  }
}

export async function createBatchRequisitionPacket(input: {
  templateCodes: string[];
  patientName: string;
  patientMrn: string;
  patientDob: string;
  patientSex?: string;
  patientPhone?: string;
  allergies?: string;
  encounterNumber: string;
  wardRoom?: string;
  orderingDepartment?: string;
  priority: 'ROUTINE' | 'URGENT' | 'STAT';
  clinicalIndication: string;
  itemNotes?: Record<string, string>;
  submitToQueue: boolean;
  authorUserId?: number | null;
  authorName: string;
  authorEmail: string;
  tenantId?: number | null;
}) {
  try {
    const packetId = `REQ-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;
    const now = new Date();
    const orderDate = now.toISOString().slice(0, 10);
    const orderTime = now.toISOString().slice(11, 16);
    const uniqueCodes = Array.from(new Set(input.templateCodes.map((c) => c.trim().toUpperCase())));

    const loadedTemplates = await db
      .select()
      .from(documentTemplates)
      .where(and(eq(documentTemplates.status, 'ACTIVE'), inArray(documentTemplates.code, uniqueCodes)));

    const templateMap = new Map(loadedTemplates.map((t) => [t.code.toUpperCase(), t]));
    const validTemplates = uniqueCodes
      .map((code) => templateMap.get(code))
      .filter((t): t is typeof documentTemplates.$inferSelect => Boolean(t));

    const failures: Array<{templateCode: string; reason: string}> = [];
    for (const code of uniqueCodes) {
      const tpl = templateMap.get(code);
      if (!tpl) {
        failures.push({templateCode: code, reason: 'Template not found or inactive.'});
      } else if (tpl.departmentCode === 'FIN' || tpl.departmentCode === 'INV') {
        failures.push({templateCode: code, reason: 'Non-clinical procurement template excluded.'});
      }
    }

    const eligibleTemplates = validTemplates.filter(
      (t) => t.departmentCode !== 'FIN' && t.departmentCode !== 'INV',
    );

    const priorityLabel =
      input.priority === 'STAT'
        ? 'STAT / Immediate'
        : input.priority === 'URGENT'
          ? 'Urgent'
          : 'Routine';

    const createdDocs: Array<typeof documentInstances.$inferSelect> = [];
    const targetStatus: DocumentStatus = input.submitToQueue ? 'IN_REVIEW' : 'DRAFT';

    for (let i = 0; i < eligibleTemplates.length; i += 1) {
      const template = eligibleTemplates[i];
      const itemNote = input.itemNotes?.[template.code]?.trim() || '';

      const mergedData: Record<string, unknown> = {
        ...(input.patientName ? {patient_name: input.patientName} : {}),
        ...(input.patientMrn ? {patient_mrn: input.patientMrn} : {}),
        ...(input.patientDob ? {patient_dob: input.patientDob} : {}),
        ...(input.patientSex ? {patient_sex: input.patientSex} : {}),
        ...(input.patientPhone ? {patient_phone: input.patientPhone} : {}),
        ...(input.allergies ? {allergies: input.allergies} : {}),
        ...(input.encounterNumber ? {encounter_no: input.encounterNumber} : {}),
        ...(input.wardRoom ? {ward_room: input.wardRoom} : {}),
        ...(input.orderingDepartment ? {ordering_dept: input.orderingDepartment} : {}),
        attending_physician: input.authorName,
        priority: priorityLabel,
        order_date: orderDate,
        order_time: orderTime,
        collection_date: orderDate,
        collection_time: orderTime,
        indication: input.clinicalIndication,
        clinical_indication: input.clinicalIndication,
        ...(itemNote ? {specific_request: itemNote} : {}),
        packet_id: packetId,
      };

      const uid = generateDocumentUid();
      const verificationCode = generateVerificationCode();
      const contentHash = computeDocumentHash({
        templateCode: template.code,
        templateVersion: template.currentVersion,
        patientName: input.patientName,
        patientMrn: input.patientMrn,
        patientDob: input.patientDob,
        formData: mergedData,
      });

      const packetMeta: RequisitionPacketMeta = {
        packetId,
        priority: input.priority,
        clinicalIndication: input.clinicalIndication,
        orderingDepartment: input.orderingDepartment || '',
        itemIndex: i + 1,
        itemCount: eligibleTemplates.length,
        createdAt: now.toISOString(),
        createdByName: input.authorName,
        createdByEmail: input.authorEmail,
        ...(itemNote ? {itemNote} : {}),
      };

      const [created] = await db
        .insert(documentInstances)
        .values({
          uid,
          templateId: template.id,
          templateCode: template.code,
          templateVersion: template.currentVersion,
          title: template.title,
          departmentCode: template.departmentCode,
          documentType: template.documentType,
          patientName: input.patientName,
          patientMrn: input.patientMrn,
          patientDob: input.patientDob,
          ...(input.tenantId ? {tenantId: input.tenantId} : {}),
          encounterNumber: input.encounterNumber,
          status: targetStatus,
          versionNumber: 1,
          formData: mergedData,
          verificationCode,
          contentHash,
          authorUserId: input.authorUserId ?? null,
          authorName: input.authorName,
          authorEmail: input.authorEmail,
          requiresCosign: template.requiresCosign,
          tags: ['REQUISITION_PACKET', packetId, input.priority],
          approvalMeta: {requisitionPacket: packetMeta},
        })
        .returning();

      await db.insert(documentVersions).values({
        documentId: created.id,
        versionNumber: 1,
        summary: input.submitToQueue
          ? `Batch requisition packet ${packetId} (${input.priority}) submitted to Review Queue`
          : `Batch requisition packet ${packetId} (${input.priority}) created as draft`,
        status: targetStatus,
        formData: mergedData,
        contentHash,
        editedByUserId: input.authorUserId ?? null,
        editedByName: input.authorName,
      });

      await appendChainedAuditEvent({
        documentId: created.id,
        templateCode: template.code,
        action: input.submitToQueue ? 'REQUISITION_PACKET_SUBMITTED' : 'REQUISITION_PACKET_DRAFTED',
        actorName: input.authorName,
        actorEmail: input.authorEmail,
        details: {
          uid: created.uid,
          packetId,
          priority: input.priority,
          departmentCode: template.departmentCode,
          itemIndex: i + 1,
          itemCount: eligibleTemplates.length,
        },
      });

      await Promise.allSettled([
        triggerRoutingRulesForEvent({
          triggerEvent: 'DOCUMENT_CREATED',
          targetType: 'DOCUMENT',
          targetId: created.id,
          targetLabel: `${created.uid} — ${created.title}`,
          departmentCode: created.departmentCode,
          category: template.code,
          tags: ['REQUISITION_PACKET', packetId, input.priority],
          missingMrn: !created.patientMrn,
          actorName: input.authorName,
          actorEmail: input.authorEmail,
        }),
        autoResolveDeficienciesForDocument({
          event: 'CREATED',
          documentId: created.id,
          patientMrn: created.patientMrn,
          encounterNumber: created.encounterNumber,
          templateCode: template.code,
          actorName: input.authorName,
          actorEmail: input.authorEmail,
        }),
      ]);

      createdDocs.push(created);
    }

    if (createdDocs.length > 0) {
      await appendChainedAuditEvent({
        documentId: null,
        action: 'REQUISITION_PACKET_BATCH',
        actorName: input.authorName,
        actorEmail: input.authorEmail,
        details: {
          packetId,
          priority: input.priority,
          submitToQueue: input.submitToQueue,
          requestedCount: uniqueCodes.length,
          createdCount: createdDocs.length,
          failedCount: failures.length,
          departments: Array.from(new Set(createdDocs.map((d) => d.departmentCode))),
          documentIds: createdDocs.map((d) => d.id),
          templateCodes: createdDocs.map((d) => d.templateCode),
        },
      });
    }

    return {
      packetId,
      priority: input.priority,
      submittedToQueue: input.submitToQueue,
      createdCount: createdDocs.length,
      failedCount: failures.length,
      documents: createdDocs,
      failures,
    };
  } catch (error) {
    sanitizeDbError('createBatchRequisitionPacket', error);
  }
}

export async function getRequisitionPacketById(
  packetId: string,
  viewer?: {role: string; email: string},
) {
  try {
    const cleanId = packetId.trim().toUpperCase();
    if (!cleanId) return null;

    const [rawDocs, opsRows] = await Promise.all([
      db
        .select()
        .from(documentInstances)
        .where(
          sql`upper(coalesce(${documentInstances.approvalMeta}->'requisitionPacket'->>'packetId', '')) = ${cleanId}`,
        )
        .orderBy(documentInstances.id),
      db
        .select({restrictHrFinance: opsSettings.restrictHrFinance})
        .from(opsSettings)
        .where(eq(opsSettings.slug, 'default'))
        .limit(1),
    ]);

    if (rawDocs.length === 0) return null;

    const restrictHrFin = opsRows[0]?.restrictHrFinance ?? true;
    const viewerEmailLower = (viewer?.email ?? '').toLowerCase();
    const visibleDocs =
      restrictHrFin && viewer
        ? rawDocs.filter((d) =>
            canAccessSensitiveDept(
              viewer.role,
              d.departmentCode,
              Boolean(d.authorEmail && d.authorEmail.toLowerCase() === viewerEmailLower),
            ),
          )
        : rawDocs;

    if (visibleDocs.length === 0) return null;

    visibleDocs.sort((a, b) => {
      const ma = (a.approvalMeta as {requisitionPacket?: {itemIndex?: number}} | null)
        ?.requisitionPacket?.itemIndex ?? 999;
      const mb = (b.approvalMeta as {requisitionPacket?: {itemIndex?: number}} | null)
        ?.requisitionPacket?.itemIndex ?? 999;
      return ma - mb || a.id - b.id;
    });

    const codes = Array.from(new Set(visibleDocs.map((d) => d.templateCode)));
    const tplRows =
      codes.length > 0
        ? await db
            .select()
            .from(documentTemplates)
            .where(inArray(documentTemplates.code, codes))
        : [];

    const templatesByCode: Record<string, typeof documentTemplates.$inferSelect> = {};
    for (const tpl of tplRows) {
      templatesByCode[tpl.code] = tpl;
    }

    const firstMeta = (
      visibleDocs[0].approvalMeta as {requisitionPacket?: RequisitionPacketMeta} | null
    )?.requisitionPacket;

    return {
      packetId: cleanId,
      meta: firstMeta ?? {
        packetId: cleanId,
        priority: 'ROUTINE' as const,
        clinicalIndication: '',
        orderingDepartment: visibleDocs[0].departmentCode,
        itemIndex: 1,
        itemCount: visibleDocs.length,
        createdAt: visibleDocs[0].createdAt.toISOString(),
        createdByName: visibleDocs[0].authorName,
        createdByEmail: visibleDocs[0].authorEmail,
      },
      documents: visibleDocs,
      templatesByCode,
    };
  } catch (error) {
    sanitizeDbError('getRequisitionPacketById', error);
  }
}

export async function getPatientChartLauncherData(input: {
  mrn: string;
  userEmail: string;
  userRole: string;
}) {
  try {
    const cleanMrn = input.mrn.trim();
    if (!cleanMrn) return null;

    const [patientRows, rawDocs, favRows, opsRows] = await Promise.all([
      db
        .select()
        .from(patients)
        .where(sql`lower(${patients.mrn}) = ${cleanMrn.toLowerCase()}`)
        .limit(1),
      db
        .select()
        .from(documentInstances)
        .where(sql`lower(${documentInstances.patientMrn}) = ${cleanMrn.toLowerCase()}`)
        .orderBy(desc(documentInstances.updatedAt))
        .limit(40),
      db
        .select({templateCode: userFavoriteTemplates.templateCode})
        .from(userFavoriteTemplates)
        .where(sql`lower(${userFavoriteTemplates.userEmail}) = ${input.userEmail.toLowerCase()}`)
        .orderBy(desc(userFavoriteTemplates.createdAt))
        .limit(12),
      db
        .select({restrictHrFinance: opsSettings.restrictHrFinance})
        .from(opsSettings)
        .where(eq(opsSettings.slug, 'default'))
        .limit(1),
    ]);

    const restrictHrFin = opsRows[0]?.restrictHrFinance ?? true;
    const viewerEmailLower = input.userEmail.toLowerCase();
    const visibleDocs = restrictHrFin
      ? rawDocs.filter((d) =>
          canAccessSensitiveDept(
            input.userRole,
            d.departmentCode,
            Boolean(d.authorEmail && d.authorEmail.toLowerCase() === viewerEmailLower),
          ),
        )
      : rawDocs;

    // Group requisition packets linked to this patient
    const packetMap = new Map<
      string,
      {
        packetId: string;
        priority: 'ROUTINE' | 'URGENT' | 'STAT';
        clinicalIndication: string;
        itemCount: number;
        departments: string[];
        createdAt: string;
        createdByName: string;
        documentIds: number[];
      }
    >();

    for (const doc of visibleDocs) {
      const meta = (doc.approvalMeta as {requisitionPacket?: RequisitionPacketMeta} | null)
        ?.requisitionPacket;
      if (!meta?.packetId) continue;
      const existing = packetMap.get(meta.packetId);
      if (existing) {
        if (!existing.documentIds.includes(doc.id)) existing.documentIds.push(doc.id);
        if (!existing.departments.includes(doc.departmentCode)) {
          existing.departments.push(doc.departmentCode);
        }
      } else {
        packetMap.set(meta.packetId, {
          packetId: meta.packetId,
          priority: meta.priority || 'ROUTINE',
          clinicalIndication: meta.clinicalIndication || '',
          itemCount: meta.itemCount || 1,
          departments: [doc.departmentCode],
          createdAt: meta.createdAt || doc.createdAt.toISOString(),
          createdByName: meta.createdByName || doc.authorName,
          documentIds: [doc.id],
        });
      }
    }

    const recentPackets = Array.from(packetMap.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    // Build quick-launch template codes: patient's recent templates -> user favorites -> clinical defaults
    const orderedCodes: string[] = [];
    const seen = new Set<string>();
    const pushCode = (code: string, _source?: string) => {
      const upper = code.trim().toUpperCase();
      if (!upper || seen.has(upper)) return;
      seen.add(upper);
      orderedCodes.push(upper);
    };

    const patientRecentSet = new Set<string>();
    for (const d of visibleDocs) {
      if (d.departmentCode === 'HR' || d.departmentCode === 'FIN' || d.departmentCode === 'INV') continue;
      patientRecentSet.add(d.templateCode.toUpperCase());
      pushCode(d.templateCode);
      if (orderedCodes.length >= 6) break;
    }

    const favSet = new Set(favRows.map((f) => f.templateCode.toUpperCase()));
    for (const fav of favRows) {
      pushCode(fav.templateCode);
      if (orderedCodes.length >= 12) break;
    }

    const defaults = ['ER-TRI-001', 'LAB-REQ-001', 'RAD-REQ-001', 'PHARM-RX-001', 'NOTES-REG-CONS-01'];
    for (const def of defaults) {
      pushCode(def);
    }

    const tplRows =
      orderedCodes.length > 0
        ? await db
            .select({
              id: documentTemplates.id,
              code: documentTemplates.code,
              title: documentTemplates.title,
              departmentCode: documentTemplates.departmentCode,
              documentType: documentTemplates.documentType,
              category: documentTemplates.category,
            })
            .from(documentTemplates)
            .where(
              and(
                eq(documentTemplates.status, 'ACTIVE'),
                inArray(documentTemplates.code, orderedCodes),
              ),
            )
        : [];

    const tplMap = new Map(tplRows.map((t) => [t.code.toUpperCase(), t]));
    const quickTemplates = orderedCodes
      .map((code) => {
        const tpl = tplMap.get(code);
        if (!tpl) return null;
        return {
          ...tpl,
          source: patientRecentSet.has(code)
            ? ('PATIENT_RECENT' as const)
            : favSet.has(code)
              ? ('FAVORITE' as const)
              : ('SUGGESTED' as const),
        };
      })
      .filter((t): t is NonNullable<typeof t> => Boolean(t))
      .slice(0, 10);

    return {
      patient: patientRows[0] ?? null,
      recentDocuments: visibleDocs.slice(0, 8),
      recentPackets: recentPackets.slice(0, 6),
      quickTemplates,
    };
  } catch (error) {
    sanitizeDbError('getPatientChartLauncherData', error);
  }
}

export async function updateDocumentContent(input: {
  id: number;
  formData: Record<string, unknown>;
  patientName?: string;
  patientMrn?: string;
  patientDob?: string;
  encounterNumber?: string;
  status?: string;
  createVersionSnapshot: boolean;
  summary?: string;
  expectedUpdatedAt?: string;
  editorUserId?: number | null;
  editorName: string;
  editorEmail: string;
}) {
  try {
    const txResult = await db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(documentInstances)
        .where(eq(documentInstances.id, input.id))
        .limit(1);
      if (!current) return null;
      if (current.lockedAt) {
        throw new Error('LOCKED_DOCUMENT');
      }
      if (input.expectedUpdatedAt) {
        const clientTs = new Date(input.expectedUpdatedAt).getTime();
        const serverTs = current.updatedAt.getTime();
        if (Number.isFinite(clientTs) && serverTs - clientTs > 2000) {
          const err = new Error('CONFLICT_DOCUMENT') as Error & {serverDocument?: typeof current};
          err.serverDocument = current;
          throw err;
        }
      }

      const patientName = input.patientName ?? (String(input.formData['patient_name'] ?? current.patientName));
      const patientMrn = input.patientMrn ?? (String(input.formData['patient_mrn'] ?? current.patientMrn));
      const patientDob = input.patientDob ?? (String(input.formData['patient_dob'] ?? current.patientDob));
      const encounterNumber =
        input.encounterNumber ?? (String(input.formData['encounter_no'] ?? current.encounterNumber));
      const nextStatus = input.status ?? current.status;
      const nextVersion = input.createVersionSnapshot ? current.versionNumber + 1 : current.versionNumber;

      const contentHash = computeDocumentHash({
        templateCode: current.templateCode,
        templateVersion: current.templateVersion,
        patientName,
        patientMrn,
        patientDob,
        formData: input.formData,
      });

      const [updated] = await tx
        .update(documentInstances)
        .set({
          patientName,
          patientMrn,
          patientDob,
          encounterNumber,
          status: nextStatus,
          versionNumber: nextVersion,
          formData: input.formData,
          contentHash,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(documentInstances.id, input.id),
            eq(documentInstances.versionNumber, current.versionNumber),
            isNull(documentInstances.lockedAt),
          ),
        )
        .returning();

      if (!updated) {
        const [fresh] = await tx
          .select()
          .from(documentInstances)
          .where(eq(documentInstances.id, input.id))
          .limit(1);
        if (fresh?.lockedAt) {
          throw new Error('LOCKED_DOCUMENT');
        }
        const err = new Error('CONFLICT_DOCUMENT') as Error & {serverDocument?: typeof current};
        err.serverDocument = fresh ?? current;
        throw err;
      }

      if (input.createVersionSnapshot) {
        await tx.insert(documentVersions).values({
          documentId: updated.id,
          versionNumber: nextVersion,
          summary: input.summary?.trim() || `Saved revision v${nextVersion}`,
          status: nextStatus,
          formData: input.formData,
          contentHash,
          editedByUserId: input.editorUserId ?? null,
          editedByName: input.editorName,
        });
      }

      return {updated, nextVersion};
    });

    if (!txResult) return null;
    const {updated, nextVersion} = txResult;

    if (input.createVersionSnapshot) {
      await appendChainedAuditEvent({
        documentId: updated.id,
        templateCode: updated.templateCode,
        action: 'VERSION_SAVED',
        actorName: input.editorName,
        actorEmail: input.editorEmail,
        details: {versionNumber: nextVersion, summary: input.summary ?? ''},
      });
    }

    return updated;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'LOCKED_DOCUMENT' || error.message === 'CONFLICT_DOCUMENT')
    ) {
      throw error;
    }
    sanitizeDbError('updateDocumentContent', error);
  }
}

export async function listDocumentVersions(documentId: number) {
  try {
    return await db
      .select()
      .from(documentVersions)
      .where(eq(documentVersions.documentId, documentId))
      .orderBy(desc(documentVersions.versionNumber));
  } catch (error) {
    sanitizeDbError('listDocumentVersions', error);
  }
}

export async function restoreDocumentVersion(input: {
  documentId: number;
  versionNumber: number;
  editorUserId?: number | null;
  editorName: string;
  editorEmail: string;
}) {
  try {
    const current = await getDocumentById(input.documentId);
    if (!current) return null;
    if (current.lockedAt) throw new Error('LOCKED_DOCUMENT');

    const [snapshot] = await db
      .select()
      .from(documentVersions)
      .where(
        and(
          eq(documentVersions.documentId, input.documentId),
          eq(documentVersions.versionNumber, input.versionNumber),
        ),
      );
    if (!snapshot) return null;

    return await updateDocumentContent({
      id: input.documentId,
      formData: snapshot.formData as Record<string, unknown>,
      createVersionSnapshot: true,
      summary: `Restored content from v${input.versionNumber}`,
      editorUserId: input.editorUserId,
      editorName: input.editorName,
      editorEmail: input.editorEmail,
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'LOCKED_DOCUMENT') throw error;
    sanitizeDbError('restoreDocumentVersion', error);
  }
}

export async function finalizeDocument(input: {
  id: number;
  actorUserId?: number | null;
  actorName: string;
  actorEmail: string;
}) {
  try {
    const txResult = await db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(documentInstances)
        .where(eq(documentInstances.id, input.id))
        .limit(1);
      if (!current) return null;
      if (current.lockedAt) {
        return {document: current, alreadyLocked: true as const};
      }

      const nextVersion = current.versionNumber + 1;
      const now = new Date();
      const contentHash = computeDocumentHash({
        templateCode: current.templateCode,
        templateVersion: current.templateVersion,
        patientName: current.patientName,
        patientMrn: current.patientMrn,
        patientDob: current.patientDob,
        formData: current.formData as Record<string, unknown>,
      });

      const [updated] = await tx
        .update(documentInstances)
        .set({
          status: 'FINALIZED',
          versionNumber: nextVersion,
          contentHash,
          lockedAt: now,
          updatedAt: now,
        })
        .where(and(eq(documentInstances.id, input.id), isNull(documentInstances.lockedAt)))
        .returning();

      if (!updated) {
        const [fresh] = await tx
          .select()
          .from(documentInstances)
          .where(eq(documentInstances.id, input.id))
          .limit(1);
        return fresh ? {document: fresh, alreadyLocked: true as const} : null;
      }

      await tx.insert(documentVersions).values({
        documentId: updated.id,
        versionNumber: nextVersion,
        summary: 'Finalized & cryptographically locked for print/archive',
        status: 'FINALIZED',
        formData: updated.formData,
        contentHash,
        editedByUserId: input.actorUserId ?? null,
        editedByName: input.actorName,
      });

      return {document: updated, nextVersion, contentHash, alreadyLocked: false as const};
    });

    if (!txResult) return null;
    if (txResult.alreadyLocked) return txResult.document;
    const {document: updated, nextVersion, contentHash} = txResult;

    await appendChainedAuditEvent({
      documentId: updated.id,
      templateCode: updated.templateCode,
      action: 'FINALIZED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {versionNumber: nextVersion, contentHash},
    });

    // Auto-resolve open MISSING_SIGNATURE & MISSING_DOCUMENT chart deficiencies immediately
    await autoResolveDeficienciesForDocument({
      event: 'FINALIZED',
      documentId: updated.id,
      patientMrn: updated.patientMrn,
      encounterNumber: updated.encounterNumber,
      templateCode: updated.templateCode,
      actorName: input.actorName,
      actorEmail: input.actorEmail,
    }).catch(() => {});

    return updated;
  } catch (error) {
    sanitizeDbError('finalizeDocument', error);
  }
}

export interface BulkCosignAttestation {
  batchId: string;
  method: 'PIN' | 'ESIGNATURE' | 'SAVED_ESIGNATURE';
  signatureSha256: string;
  signedByName: string;
  signedByEmail: string;
  signedByRole: string;
  signedByLicense?: string;
  signedAt: string;
  locked: boolean;
  note?: string;
  attestationStatement: string;
  signatureDataUrl?: string;
}

export async function cosignAndLockDocumentForBatch(input: {
  id: number;
  actorUserId?: number | null;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  actorLicense?: string;
  lockDocument: boolean;
  attestation: Omit<BulkCosignAttestation, 'locked' | 'signedAt'>;
}): Promise<
  | {outcome: 'not_found'}
  | {outcome: 'voided'}
  | {outcome: 'already_cosigned'; document: typeof documentInstances.$inferSelect}
  | {
      outcome: 'signed_and_locked' | 'signed_only';
      document: typeof documentInstances.$inferSelect;
    }
> {
  try {
    const now = new Date();
    const txResult = await db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(documentInstances)
        .where(eq(documentInstances.id, input.id))
        .limit(1);

      if (!current) return {outcome: 'not_found' as const};
      if (current.status === 'VOID') return {outcome: 'voided' as const};
      if (current.cosignedAt) {
        return {outcome: 'already_cosigned' as const, document: current};
      }

      const shouldLock =
        input.lockDocument && current.status !== 'FINALIZED' && !current.lockedAt;
      const existingMeta =
        current.approvalMeta && typeof current.approvalMeta === 'object' && !Array.isArray(current.approvalMeta)
          ? (current.approvalMeta as Record<string, unknown>)
          : {};

      const fullAttestation: BulkCosignAttestation = {
        ...input.attestation,
        locked: shouldLock,
        signedAt: now.toISOString(),
      };
      const mergedMeta: Record<string, unknown> = {
        ...existingMeta,
        cosignAttestation: fullAttestation,
      };

      if (shouldLock) {
        const nextVersion = current.versionNumber + 1;
        const contentHash = computeDocumentHash({
          templateCode: current.templateCode,
          templateVersion: current.templateVersion,
          patientName: current.patientName,
          patientMrn: current.patientMrn,
          patientDob: current.patientDob,
          formData: current.formData as Record<string, unknown>,
        });

        const [updated] = await tx
          .update(documentInstances)
          .set({
            status: 'FINALIZED',
            versionNumber: nextVersion,
            contentHash,
            lockedAt: now,
            cosignedByName: input.actorName,
            cosignedAt: now,
            approvalMeta: mergedMeta,
            updatedAt: now,
          })
          .where(and(eq(documentInstances.id, input.id), isNull(documentInstances.cosignedAt)))
          .returning();

        if (!updated) {
          return {outcome: 'already_cosigned' as const, document: current};
        }

        const methodLabel =
          input.attestation.method === 'PIN'
            ? 'authenticated PIN'
            : input.attestation.method === 'SAVED_ESIGNATURE'
              ? 'saved e-signature'
              : 'e-signature';

        await tx.insert(documentVersions).values({
          documentId: updated.id,
          versionNumber: nextVersion,
          summary: `Bulk co-signed & cryptographically locked via ${methodLabel} (${input.attestation.batchId})`,
          status: 'FINALIZED',
          formData: updated.formData,
          contentHash,
          editedByUserId: input.actorUserId ?? null,
          editedByName: input.actorName,
        });

        return {outcome: 'signed_and_locked' as const, document: updated, contentHash, nextVersion};
      }

      const [updated] = await tx
        .update(documentInstances)
        .set({
          cosignedByName: input.actorName,
          cosignedAt: now,
          approvalMeta: mergedMeta,
          updatedAt: now,
        })
        .where(and(eq(documentInstances.id, input.id), isNull(documentInstances.cosignedAt)))
        .returning();

      if (!updated) {
        return {outcome: 'already_cosigned' as const, document: current};
      }

      return {
        outcome: 'signed_only' as const,
        document: updated,
        contentHash: updated.contentHash,
        nextVersion: updated.versionNumber,
      };
    });

    if (txResult.outcome !== 'signed_and_locked' && txResult.outcome !== 'signed_only') {
      return txResult;
    }

    const {document: updated} = txResult;

    await appendChainedAuditEvent({
      documentId: updated.id,
      templateCode: updated.templateCode,
      action: txResult.outcome === 'signed_and_locked' ? 'BULK_COSIGNED_LOCKED' : 'BULK_COSIGNED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {
        batchId: input.attestation.batchId,
        method: input.attestation.method,
        signatureSha256: input.attestation.signatureSha256,
        locked: txResult.outcome === 'signed_and_locked',
        versionNumber: txResult.nextVersion,
        contentHash: txResult.contentHash,
        ...(input.attestation.note ? {note: input.attestation.note} : {}),
      },
    });

    await autoResolveDeficienciesForDocument({
      event: 'COSIGNED',
      documentId: updated.id,
      patientMrn: updated.patientMrn,
      encounterNumber: updated.encounterNumber,
      templateCode: updated.templateCode,
      actorName: input.actorName,
      actorEmail: input.actorEmail,
    }).catch(() => {});

    if (txResult.outcome === 'signed_and_locked') {
      await autoResolveDeficienciesForDocument({
        event: 'FINALIZED',
        documentId: updated.id,
        patientMrn: updated.patientMrn,
        encounterNumber: updated.encounterNumber,
        templateCode: updated.templateCode,
        actorName: input.actorName,
        actorEmail: input.actorEmail,
      }).catch(() => {});
    }

    return {outcome: txResult.outcome, document: updated};
  } catch (error) {
    sanitizeDbError('cosignAndLockDocumentForBatch', error);
  }
}

export async function cosignDocument(input: {
  id: number;
  actorName: string;
  actorEmail: string;
}) {
  try {
    const [updated] = await db
      .update(documentInstances)
      .set({
        cosignedByName: input.actorName,
        cosignedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(documentInstances.id, input.id))
      .returning();
    if (!updated) return null;

    await appendChainedAuditEvent({
      documentId: updated.id,
      templateCode: updated.templateCode,
      action: 'COSIGNED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {cosignedByName: input.actorName},
    });

    // Auto-resolve open MISSING_COSIGN deficiencies immediately
    await autoResolveDeficienciesForDocument({
      event: 'COSIGNED',
      documentId: updated.id,
      patientMrn: updated.patientMrn,
      encounterNumber: updated.encounterNumber,
      templateCode: updated.templateCode,
      actorName: input.actorName,
      actorEmail: input.actorEmail,
    }).catch(() => {});

    return updated;
  } catch (error) {
    sanitizeDbError('cosignDocument', error);
  }
}

export async function recordPrintEvent(input: {
  id: number;
  mode: 'FILLED' | 'BLANK';
  actorName: string;
  actorEmail: string;
}) {
  try {
    const [updated] = await db
      .update(documentInstances)
      .set({
        printCount: sql`${documentInstances.printCount} + 1`,
        lastPrintedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(documentInstances.id, input.id))
      .returning();
    if (!updated) return null;

    await appendChainedAuditEvent({
      documentId: updated.id,
      templateCode: updated.templateCode,
      action: 'PRINTED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {mode: input.mode, printCount: updated.printCount},
    });

    return updated;
  } catch (error) {
    sanitizeDbError('recordPrintEvent', error);
  }
}

export async function recordDownloadEvent(input: {
  id: number;
  format: 'PDF' | 'HTML';
  mode: 'FILLED' | 'BLANK';
  paperSize: string;
  actorName: string;
  actorEmail: string;
}) {
  try {
    const [doc] = await db
      .select()
      .from(documentInstances)
      .where(eq(documentInstances.id, input.id));
    if (!doc) return null;

    await appendChainedAuditEvent({
      documentId: doc.id,
      templateCode: doc.templateCode,
      action: 'DOWNLOADED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {format: input.format, mode: input.mode, paperSize: input.paperSize, uid: doc.uid},
    });

    return doc;
  } catch (error) {
    sanitizeDbError('recordDownloadEvent', error);
  }
}

export async function listComments(documentId: number) {
  try {
    return await db
      .select()
      .from(documentComments)
      .where(eq(documentComments.documentId, documentId))
      .orderBy(desc(documentComments.createdAt));
  } catch (error) {
    sanitizeDbError('listComments', error);
  }
}

export async function addComment(input: {
  documentId: number;
  parentCommentId?: number | null;
  fieldKey?: string | null;
  sectionTitle?: string | null;
  body: string;
  mentionedEmails?: string[];
  authorUserId?: number | null;
  authorName: string;
  authorRole: string;
  authorEmail: string;
}) {
  try {
    const cleanMentions = Array.from(
      new Set((input.mentionedEmails ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean)),
    ).slice(0, 20);
    const [comment] = await db
      .insert(documentComments)
      .values({
        documentId: input.documentId,
        parentCommentId: input.parentCommentId ?? null,
        fieldKey: input.fieldKey ?? null,
        sectionTitle: input.sectionTitle ?? null,
        body: input.body.trim(),
        mentionedEmails: cleanMentions,
        authorUserId: input.authorUserId ?? null,
        authorName: input.authorName,
        authorRole: input.authorRole,
      })
      .returning();

    await appendChainedAuditEvent({
      documentId: input.documentId,
      action: 'COMMENT_ADDED',
      actorName: input.authorName,
      actorEmail: input.authorEmail,
      details: {
        commentId: comment.id,
        parentCommentId: input.parentCommentId ?? null,
        sectionTitle: input.sectionTitle ?? null,
        mentionedEmails: cleanMentions,
      },
    });

    return comment;
  } catch (error) {
    sanitizeDbError('addComment', error);
  }
}

export async function getCommentById(commentId: number) {
  try {
    const [comment] = await db
      .select()
      .from(documentComments)
      .where(eq(documentComments.id, commentId))
      .limit(1);
    return comment ?? null;
  } catch (error) {
    sanitizeDbError('getCommentById', error);
  }
}

export async function toggleCommentResolved(commentId: number, resolved: boolean) {
  try {
    const [updated] = await db
      .update(documentComments)
      .set({resolved})
      .where(eq(documentComments.id, commentId))
      .returning();
    return updated ?? null;
  } catch (error) {
    sanitizeDbError('toggleCommentResolved', error);
  }
}

export async function verifyByCode(code: string) {
  try {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return null;

    const [doc] = await db
      .select()
      .from(documentInstances)
      .where(
        normalized.startsWith('DOC-')
          ? eq(documentInstances.uid, normalized)
          : eq(documentInstances.verificationCode, normalized),
      )
      .limit(1);

    if (!doc) {
      return null;
    }

    const recomputed = computeDocumentHash({
      templateCode: doc.templateCode,
      templateVersion: doc.templateVersion,
      patientName: doc.patientName,
      patientMrn: doc.patientMrn,
      patientDob: doc.patientDob,
      formData: doc.formData as Record<string, unknown>,
    });

    const [previousStats] = await db
      .select({
        count: sql<number>`count(*)::int`,
        lastAt: sql<Date | null>`max(${auditEvents.createdAt})`,
      })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.documentId, doc.id),
          eq(auditEvents.action, 'VERIFIED'),
        ),
      );

    const [brandRow] = await db.select().from(hospitalBranding).limit(1);
    const verifiedNow = new Date();

    await appendChainedAuditEvent({
      documentId: doc.id,
      templateCode: doc.templateCode,
      action: 'VERIFIED',
      actorName: 'QR Verification Scanner',
      actorEmail: '',
      details: {
        verificationCode: doc.verificationCode,
        queriedCode: normalized,
        hashMatch: recomputed === doc.contentHash,
      },
    });

    return {
      valid: recomputed === doc.contentHash && doc.status !== 'VOID',
      verificationCode: doc.verificationCode,
      documentUid: doc.uid,
      title: doc.title,
      templateCode: doc.templateCode,
      templateVersion: doc.templateVersion,
      departmentCode: doc.departmentCode,
      documentType: doc.documentType,
      status: doc.status,
      workflowStage: doc.workflowStage,
      versionNumber: doc.versionNumber,
      patientMasked: maskPatientName(doc.patientName),
      patientMrnMasked: maskMrn(doc.patientMrn),
      authorName: doc.authorName,
      cosignedByName: doc.cosignedByName,
      requiresCosign: doc.requiresCosign,
      parentUid: doc.parentUid,
      amendmentReason: doc.amendmentReason,
      voidReason: doc.voidReason,
      voidedByName: doc.voidedByName,
      voidedAt: doc.voidedAt,
      contentHash: doc.contentHash,
      computedHashMatch: recomputed === doc.contentHash,
      hasPkiSeal: Boolean(doc.pkiSignatureJson),
      legalHold: Boolean(doc.legalHold),
      hospitalName: brandRow?.hospitalName || DEFAULT_BRANDING.hospitalName,
      hospitalLicense: brandRow?.licenseNumber || DEFAULT_BRANDING.licenseNumber,
      verificationCount: (previousStats?.count ?? 0) + 1,
      lastVerifiedAt: previousStats?.lastAt ? new Date(previousStats.lastAt).toISOString() : null,
      verifiedAt: verifiedNow.toISOString(),
      printCount: doc.printCount,
      updatedAt: doc.updatedAt,
      createdAt: doc.createdAt,
    };
  } catch (error) {
    sanitizeDbError('verifyByCode', error);
  }
}

export async function listRecentAudit(
  options:
    | number
    | {limit?: number; action?: string; q?: string; from?: string; to?: string} = 60,
  viewer?: {role: string; email: string},
) {
  try {
    const opts = typeof options === 'number' ? {limit: options} : options;
    const limit = Math.min(Math.max(opts.limit ?? 100, 1), 500);
    const conditions = [];
    if (opts.action && opts.action !== 'ALL') {
      conditions.push(eq(auditEvents.action, opts.action));
    }
    if (opts.from) {
      const d = new Date(opts.from);
      if (!Number.isNaN(d.getTime())) {
        conditions.push(sql`${auditEvents.createdAt} >= ${d}`);
      }
    }
    if (opts.to) {
      const d = new Date(opts.to);
      if (!Number.isNaN(d.getTime())) {
        // Include entire end date
        d.setHours(23, 59, 59, 999);
        conditions.push(sql`${auditEvents.createdAt} <= ${d}`);
      }
    }

    const q = opts.q?.trim().toLowerCase();
    const fetchCap = q || viewer ? Math.min(limit * 4, 1500) : limit;
    const [opsRows, rawRows] = await Promise.all([
      db.select({restrictHrFinance: opsSettings.restrictHrFinance}).from(opsSettings).where(eq(opsSettings.slug, 'default')).limit(1),
      conditions.length
        ? db
            .select()
            .from(auditEvents)
            .where(and(...conditions))
            .orderBy(desc(auditEvents.createdAt))
            .limit(fetchCap)
        : db
            .select()
            .from(auditEvents)
            .orderBy(desc(auditEvents.createdAt))
            .limit(fetchCap),
    ]);

    let rows = rawRows;
    const restrictHrFin = opsRows[0]?.restrictHrFinance ?? true;
    if (restrictHrFin && viewer) {
      const docIds = Array.from(
        new Set(rows.map((r) => r.documentId).filter((id): id is number => typeof id === 'number' && id > 0)),
      );
      const docMetaMap = new Map<number, {departmentCode: string; authorEmail: string}>();
      if (docIds.length > 0) {
        const docs = await db
          .select({
            id: documentInstances.id,
            departmentCode: documentInstances.departmentCode,
            authorEmail: documentInstances.authorEmail,
          })
          .from(documentInstances)
          .where(inArray(documentInstances.id, docIds));
        for (const d of docs) {
          docMetaMap.set(d.id, {departmentCode: d.departmentCode, authorEmail: d.authorEmail});
        }
      }
      const viewerEmailLower = viewer.email.toLowerCase();
      rows = rows.filter((ev) => {
        if (!ev.documentId) return true;
        const meta = docMetaMap.get(ev.documentId);
        if (!meta) return true;
        return canAccessSensitiveDept(
          viewer.role,
          meta.departmentCode,
          Boolean(meta.authorEmail && meta.authorEmail.toLowerCase() === viewerEmailLower),
        );
      });
    }

    if (!q) return rows.slice(0, limit);

    return rows
      .filter((ev) => {
        const hay = [
          ev.action,
          ev.actorName,
          ev.actorEmail,
          ev.templateCode ?? '',
          JSON.stringify(ev.details ?? {}),
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .slice(0, limit);
  } catch (error) {
    sanitizeDbError('listRecentAudit', error);
  }
}

export async function logAuditEvent(params: {
  documentId?: number | null;
  templateCode?: string | null;
  action: string;
  actorName: string;
  actorEmail: string;
  details?: Record<string, unknown>;
}) {
  try {
    return await appendChainedAuditEvent({
      documentId: params.documentId ?? null,
      templateCode: params.templateCode ?? null,
      action: params.action,
      actorName: params.actorName,
      actorEmail: params.actorEmail,
      details: params.details ?? {},
    });
  } catch (error) {
    sanitizeDbError('logAuditEvent', error);
  }
}

export async function updateUserProfile(
  uid: string,
  patch: {
    displayName: string;
    role: string;
    departmentCode?: string | null;
    jobTitle: string;
    facility: string;
    education: string;
    licenseNumber: string;
    licensingBody: string;
    phone: string;
    signatureDataUrl: string;
  },
) {
  try {
    const [updated] = await db
      .update(users)
      .set({
        displayName: patch.displayName,
        role: patch.role,
        departmentCode: patch.departmentCode || null,
        jobTitle: patch.jobTitle,
        facility: patch.facility,
        education: patch.education,
        licenseNumber: patch.licenseNumber,
        licensingBody: patch.licensingBody,
        phone: patch.phone,
        signatureDataUrl: patch.signatureDataUrl,
        updatedAt: new Date(),
      })
      .where(eq(users.uid, uid))
      .returning();
    return updated ?? null;
  } catch (error) {
    sanitizeDbError('updateUserProfile', error);
  }
}

export async function getUserWorkSummary(user: typeof users.$inferSelect) {
  try {
    const emailLower = user.email.toLowerCase();

    const authoredRows = await db
      .select()
      .from(documentInstances)
      .where(
        or(
          eq(documentInstances.authorUserId, user.id),
          sql`lower(${documentInstances.authorEmail}) = ${emailLower}`,
        ),
      )
      .orderBy(desc(documentInstances.updatedAt));

    const authoredIds = new Set(authoredRows.map((d) => d.id));

    // Documents the user edited versions on, commented on, or co-signed
    const [versionContribs, commentContribs, cosignContribs] = await Promise.all([
      db
        .select({documentId: documentVersions.documentId})
        .from(documentVersions)
        .where(eq(documentVersions.editedByUserId, user.id)),
      db
        .select({documentId: documentComments.documentId})
        .from(documentComments)
        .where(eq(documentComments.authorUserId, user.id)),
      db
        .select({id: documentInstances.id})
        .from(documentInstances)
        .where(sql`lower(coalesce(${documentInstances.cosignedByName}, '')) = ${user.displayName.toLowerCase()}`),
    ]);

    const contribRoleMap = new Map<number, Set<string>>();
    const addRole = (docId: number, label: string) => {
      if (authoredIds.has(docId)) return;
      const set = contribRoleMap.get(docId) ?? new Set<string>();
      set.add(label);
      contribRoleMap.set(docId, set);
    };
    for (const row of versionContribs) addRole(row.documentId, 'Edited Version');
    for (const row of commentContribs) addRole(row.documentId, 'Reviewed / Commented');
    for (const row of cosignContribs) addRole(row.id, 'Co-signed');

    const contribIds = Array.from(contribRoleMap.keys());
    const contributedRows = contribIds.length
      ? await db
          .select()
          .from(documentInstances)
          .where(inArray(documentInstances.id, contribIds))
          .orderBy(desc(documentInstances.updatedAt))
      : [];

    const contributedDocuments = contributedRows.map((doc) => ({
      ...doc,
      contributionRole: Array.from(contribRoleMap.get(doc.id) ?? []).join(' · '),
    }));

    const userEvents = await db
      .select()
      .from(auditEvents)
      .where(sql`lower(${auditEvents.actorEmail}) = ${emailLower}`)
      .orderBy(desc(auditEvents.createdAt))
      .limit(100);

    const printedEvents = userEvents.filter((e) => e.action.startsWith('PRINT'));
    const downloadedEvents = userEvents.filter(
      (e) => e.action === 'EXPORTED' || e.action === 'DOWNLOADED',
    );

    return {
      profile: user,
      stats: {
        filedCount: authoredRows.length,
        contributedCount: contributedDocuments.length,
        printedCount: printedEvents.length,
        downloadedCount: downloadedEvents.length,
      },
      authoredDocuments: authoredRows,
      contributedDocuments,
      printedEvents,
      downloadedEvents,
      recentActivity: userEvents.slice(0, 30),
    };
  } catch (error) {
    sanitizeDbError('getUserWorkSummary', error);
  }
}

export async function importExternalDocument(params: {
  templateCode: string;
  patientName: string;
  patientMrn: string;
  patientDob: string;
  encounterNumber: string;
  formData: Record<string, unknown>;
  sourceSystem: string;
  actorUserId: number;
  actorName: string;
  actorEmail: string;
}) {
  const created = await createDocumentFromTemplate({
    templateCode: params.templateCode,
    patientName: params.patientName,
    patientMrn: params.patientMrn,
    patientDob: params.patientDob,
    encounterNumber: params.encounterNumber,
    formData: params.formData,
    authorUserId: params.actorUserId,
    authorName: params.actorName,
    authorEmail: params.actorEmail,
  });
  if (!created) return null;

  await logAuditEvent({
    documentId: created.id,
    templateCode: created.templateCode,
    action: 'IMPORTED',
    actorName: params.actorName,
    actorEmail: params.actorEmail,
    details: {uid: created.uid, sourceSystem: params.sourceSystem},
  });

  return created;
}

export async function deleteDraftDocument(input: {
  id: number;
  actorName: string;
  actorEmail: string;
}): Promise<
  | {outcome: 'deleted'; uid: string; templateCode: string}
  | {outcome: 'not_found'}
  | {outcome: 'locked'}
> {
  try {
    const res = await db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(documentInstances)
        .where(eq(documentInstances.id, input.id));
      if (!current) {
        return {outcome: 'not_found' as const};
      }
      if (current.status === 'FINALIZED' || current.lockedAt !== null) {
        return {outcome: 'locked' as const};
      }

      await tx.delete(documentComments).where(eq(documentComments.documentId, input.id));
      await tx.delete(documentVersions).where(eq(documentVersions.documentId, input.id));
      await tx.delete(documentInstances).where(eq(documentInstances.id, input.id));

      return {
        outcome: 'deleted' as const,
        uid: current.uid,
        templateCode: current.templateCode,
        deletedDocumentId: current.id,
        title: current.title,
        previousStatus: current.status,
      };
    });

    if (res.outcome === 'deleted') {
      await appendChainedAuditEvent({
        documentId: null,
        templateCode: res.templateCode,
        action: 'DRAFT_DELETED',
        actorName: input.actorName,
        actorEmail: input.actorEmail,
        details: {
          deletedDocumentId: res.deletedDocumentId,
          uid: res.uid,
          title: res.title,
          previousStatus: res.previousStatus,
        },
      });
    }
    return res;
  } catch (error) {
    sanitizeDbError('deleteDraftDocument', error);
  }
}

export async function submitDocumentForReview(input: {
  id: number;
  actorName: string;
  actorEmail: string;
}) {
  try {
    const current = await getDocumentById(input.id);
    if (!current) return {outcome: 'not_found' as const};
    if (current.lockedAt || current.status === 'FINALIZED' || current.status === 'VOID') {
      return {outcome: 'locked' as const};
    }

    const [updated] = await db
      .update(documentInstances)
      .set({
        status: 'IN_REVIEW',
        updatedAt: new Date(),
      })
      .where(eq(documentInstances.id, input.id))
      .returning();

    await appendChainedAuditEvent({
      documentId: updated.id,
      templateCode: updated.templateCode,
      action: 'SUBMITTED_FOR_REVIEW',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {uid: updated.uid, previousStatus: current.status},
    });

    // Fire DOCUMENT_SUBMITTED event-driven routing rules (e.g. Review SLA escalation)
    await triggerRoutingRulesForEvent({
      triggerEvent: 'DOCUMENT_SUBMITTED',
      targetType: 'DOCUMENT',
      targetId: updated.id,
      targetLabel: `${updated.uid} — ${updated.title}`,
      departmentCode: updated.departmentCode,
      category: updated.templateCode,
      tags: [],
      missingMrn: !updated.patientMrn,
      actorName: input.actorName,
      actorEmail: input.actorEmail,
    }).catch(() => {});

    // Enforce Leadership conditional routing & delegation rules directly on the document
    const appliedRule = await enforceRoutingRuleOnSubmit({
      documentId: updated.id,
      documentUid: updated.uid,
      documentTitle: updated.title,
      departmentCode: updated.departmentCode,
      documentType: updated.documentType,
      currentApprovalMeta: (updated.approvalMeta ?? {}) as Record<string, unknown>,
      actorEmail: input.actorEmail,
    }).catch(() => null);

    return {outcome: 'updated' as const, document: appliedRule ? {...updated, requiresCosign: true} : updated, appliedRule};
  } catch (error) {
    sanitizeDbError('submitDocumentForReview', error);
  }
}

export async function issueAddendumDocument(input: {
  parentId: number;
  reason: string;
  actorUserId?: number | null;
  actorName: string;
  actorEmail: string;
}) {
  try {
    const parent = await getDocumentById(input.parentId);
    if (!parent) return {outcome: 'not_found' as const};
    if (parent.status === 'VOID') return {outcome: 'voided' as const};
    if (parent.status !== 'FINALIZED' && !parent.lockedAt) {
      return {outcome: 'not_finalized' as const};
    }

    const created = await createDocumentFromTemplate({
      templateCode: parent.templateCode,
      patientName: parent.patientName,
      patientMrn: parent.patientMrn,
      patientDob: parent.patientDob,
      encounterNumber: parent.encounterNumber,
      formData: (parent.formData as Record<string, unknown>) ?? {},
      authorUserId: input.actorUserId ?? null,
      authorName: input.actorName,
      authorEmail: input.actorEmail,
      parentDocumentId: parent.id,
      parentUid: parent.uid,
      amendmentReason: input.reason.trim(),
    });
    if (!created) return {outcome: 'not_found' as const};

    await appendChainedAuditEvent({
      documentId: parent.id,
      templateCode: parent.templateCode,
      action: 'ADDENDUM_ISSUED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {
        originalUid: parent.uid,
        addendumId: created.id,
        addendumUid: created.uid,
        reason: input.reason.trim(),
      },
    });

    return {outcome: 'created' as const, document: created};
  } catch (error) {
    sanitizeDbError('issueAddendumDocument', error);
  }
}

export async function voidDocumentRecord(input: {
  id: number;
  reason: string;
  actorName: string;
  actorEmail: string;
}) {
  try {
    const current = await getDocumentById(input.id);
    if (!current) return {outcome: 'not_found' as const};
    if (current.status === 'VOID') return {outcome: 'already_void' as const};

    const now = new Date();
    const [updated] = await db
      .update(documentInstances)
      .set({
        status: 'VOID',
        voidReason: input.reason.trim(),
        voidedByName: input.actorName,
        voidedAt: now,
        lockedAt: current.lockedAt ?? now,
        updatedAt: now,
      })
      .where(eq(documentInstances.id, input.id))
      .returning();

    await appendChainedAuditEvent({
      documentId: updated.id,
      templateCode: updated.templateCode,
      action: 'VOIDED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {uid: updated.uid, reason: input.reason.trim(), previousStatus: current.status},
    });

    return {outcome: 'voided' as const, document: updated};
  } catch (error) {
    sanitizeDbError('voidDocumentRecord', error);
  }
}

export async function listReviewQueue(viewer?: {role: string; email: string}) {
  try {
    const [rawDocs, opsRows] = await Promise.all([
      db.select().from(documentInstances).orderBy(desc(documentInstances.updatedAt)),
      db.select({restrictHrFinance: opsSettings.restrictHrFinance}).from(opsSettings).where(eq(opsSettings.slug, 'default')).limit(1),
    ]);

    const restrictHrFin = opsRows[0]?.restrictHrFinance ?? true;
    const viewerEmailLower = (viewer?.email ?? '').toLowerCase();
    const allDocs =
      restrictHrFin && viewer
        ? rawDocs.filter((d) =>
            canAccessSensitiveDept(
              viewer.role,
              d.departmentCode,
              Boolean(d.authorEmail && d.authorEmail.toLowerCase() === viewerEmailLower),
            ),
          )
        : rawDocs;

    const inReview = allDocs.filter((d) => d.status === 'IN_REVIEW');
    const awaitingCosign = allDocs.filter(
      (d) =>
        d.status !== 'VOID' &&
        !d.cosignedAt &&
        (d.requiresCosign || d.status === 'IN_REVIEW'),
    );
    const addendums = allDocs.filter((d) => Boolean(d.parentDocumentId));
    const voided = allDocs.filter((d) => d.status === 'VOID');

    const pendingIds = new Set<number>([
      ...inReview.map((d) => d.id),
      ...awaitingCosign.map((d) => d.id),
    ]);

    return {
      counts: {
        pending: pendingIds.size,
        inReview: inReview.length,
        awaitingCosign: awaitingCosign.length,
        addendums: addendums.length,
        voided: voided.length,
      },
      documents: allDocs.filter(
        (d) =>
          pendingIds.has(d.id) ||
          Boolean(d.parentDocumentId) ||
          d.status === 'VOID',
      ),
    };
  } catch (error) {
    sanitizeDbError('listReviewQueue', error);
  }
}

export async function listPatients(
  query?: string,
  options?: {tenantId?: number | null; includeNullTenant?: boolean},
) {
  try {
    const rawQ = query?.trim() ?? '';
    const tokens = tokenizeSearchQuery(rawQ);
    const conditions: SQL[] = [];
    if (options?.tenantId) {
      const tCond = options.includeNullTenant
        ? or(eq(patients.tenantId, options.tenantId), isNull(patients.tenantId))
        : eq(patients.tenantId, options.tenantId);
      if (tCond) conditions.push(tCond);
    }
    if (tokens.length === 0) {
      return await db
        .select()
        .from(patients)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(patients.updatedAt));
    }
    for (const tok of tokens) {
      const c = or(
        likeContains(patients.fullName, tok),
        likeContains(patients.mrn, tok),
        likeContains(patients.phone, tok),
        likeContains(patients.allergies, tok),
        likeContains(patients.wardUnit, tok),
        likeContains(patients.bedLabel, tok),
      );
      if (c) conditions.push(c);
    }
    const qLower = rawQ.toLowerCase();
    const prefixPattern = `${escapeLikePattern(qLower)}%`;
    return await db
      .select()
      .from(patients)
      .where(and(...conditions))
      .orderBy(
        desc(
          sql<number>`CASE
            WHEN lower(${patients.mrn}) = ${qLower} THEN 100
            WHEN lower(${patients.fullName}) = ${qLower} THEN 95
            WHEN lower(${patients.mrn}) LIKE ${prefixPattern} ESCAPE '\\' THEN 85
            WHEN lower(${patients.fullName}) LIKE ${prefixPattern} ESCAPE '\\' THEN 75
            ELSE 20
          END`,
        ),
        desc(patients.updatedAt),
      );
  } catch (error) {
    sanitizeDbError('listPatients', error);
  }
}

export async function upsertPatientRecord(input: {
  mrn: string;
  fullName: string;
  dateOfBirth?: string;
  sex?: string;
  phone?: string;
  address?: string;
  bloodGroup?: string;
  allergies?: string;
  wardUnit?: string;
  bedLabel?: string;
  maritalStatus?: string;
  occupation?: string;
  emergencyContact?: string;
  motherInitial?: string;
  indigenceStatus?: string;
  notes?: string;
  opesHealthId?: string;
  healthIdConsent?: boolean;
  tenantId?: number | null;
  actorEmail: string;
}) {
  try {
    const cleanMrn = input.mrn.trim().toUpperCase();
    const wardUnit = input.wardUnit?.trim() || 'General Ward';
    const bedLabel = input.bedLabel?.trim() ?? '';
    const maritalStatus = input.maritalStatus?.trim() ?? '';
    const occupation = input.occupation?.trim() ?? '';
    const emergencyContact = input.emergencyContact?.trim() ?? '';
    const motherInitial = (input.motherInitial?.trim() ?? '').slice(0, 2).toUpperCase();
    const indigenceStatus = input.indigenceStatus?.trim() ?? '';
    const opesHealthId = input.opesHealthId?.trim().toUpperCase() ?? '';
    const healthIdConsent = Boolean(input.healthIdConsent);
    const hasHealthIdInput = input.opesHealthId !== undefined;
    const hasConsentInput = input.healthIdConsent !== undefined;
    const [row] = await db
      .insert(patients)
      .values({
        mrn: cleanMrn,
        fullName: input.fullName.trim(),
        dateOfBirth: input.dateOfBirth?.trim() ?? '',
        sex: input.sex?.trim() ?? '',
        phone: input.phone?.trim() ?? '',
        address: input.address?.trim() ?? '',
        bloodGroup: input.bloodGroup?.trim() ?? '',
        allergies: input.allergies?.trim() ?? '',
        wardUnit,
        bedLabel,
        maritalStatus,
        occupation,
        emergencyContact,
        motherInitial,
        indigenceStatus,
        notes: input.notes?.trim() ?? '',
        opesHealthId,
        healthIdConsent,
        ...(input.tenantId ? {tenantId: input.tenantId} : {}),
        createdByEmail: input.actorEmail,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: patients.mrn,
        set: {
          fullName: input.fullName.trim(),
          dateOfBirth: input.dateOfBirth?.trim() ?? '',
          sex: input.sex?.trim() ?? '',
          phone: input.phone?.trim() ?? '',
          address: input.address?.trim() ?? '',
          bloodGroup: input.bloodGroup?.trim() ?? '',
          allergies: input.allergies?.trim() ?? '',
          wardUnit,
          bedLabel,
          maritalStatus,
          occupation,
          emergencyContact,
          motherInitial,
          indigenceStatus,
          notes: input.notes?.trim() ?? '',
          ...(hasHealthIdInput ? {opesHealthId} : {}),
          ...(hasConsentInput ? {healthIdConsent} : {}),
          ...(input.tenantId ? {tenantId: input.tenantId} : {}),
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  } catch (error) {
    sanitizeDbError('upsertPatientRecord', error);
  }
}


export async function deletePatientRecord(id: number) {
  try {
    const [deleted] = await db.delete(patients).where(eq(patients.id, id)).returning();
    return deleted ?? null;
  } catch (error) {
    sanitizeDbError('deletePatientRecord', error);
  }
}

export async function listStaffUsers() {
  try {
    return await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        displayName: users.displayName,
        role: users.role,
        departmentCode: users.departmentCode,
        jobTitle: users.jobTitle,
        licenseNumber: users.licenseNumber,
        staffId: users.staffId,
        isActive: users.isActive,
        hasPin: sql<boolean>`${users.pinHash} <> ''`,
        hasPassword: sql<boolean>`${users.passwordHash} <> ''`,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .orderBy(users.id);
  } catch (error) {
    sanitizeDbError('listStaffUsers', error);
  }
}

export async function updateStaffUserRole(input: {
  targetUserId: number;
  role: string;
  actorName: string;
  actorEmail: string;
}) {
  try {
    const [updated] = await db
      .update(users)
      .set({role: input.role.trim().toUpperCase(), updatedAt: new Date()})
      .where(eq(users.id, input.targetUserId))
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        displayName: users.displayName,
        role: users.role,
        departmentCode: users.departmentCode,
        jobTitle: users.jobTitle,
        licenseNumber: users.licenseNumber,
        staffId: users.staffId,
        isActive: users.isActive,
        hasPin: sql<boolean>`${users.pinHash} <> ''`,
        hasPassword: sql<boolean>`${users.passwordHash} <> ''`,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      });
    if (!updated) return null;

    await appendChainedAuditEvent({
      documentId: null,
      action: 'ROLE_UPDATED',
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      details: {targetUserId: updated.id, targetEmail: updated.email, role: updated.role},
    });
    return updated;
  } catch (error) {
    sanitizeDbError('updateStaffUserRole', error);
  }
}

export async function listNotificationsForUser(user: {
  email: string;
  role: string;
}) {
  try {
    const emailLower = user.email.toLowerCase();
    const canCosignRole = ['ADMIN', 'PHYSICIAN', 'SURGEON'].includes(user.role.toUpperCase());

    const [rawDocs, recentEvents, allContracts, pendingSteps, opsPolicyRows] =
      await Promise.all([
        db
          .select()
          .from(documentInstances)
          .orderBy(desc(documentInstances.updatedAt))
          .limit(120),
        db
          .select()
          .from(auditEvents)
          .where(
            inArray(auditEvents.action, [
              'ADDENDUM_ISSUED',
              'VOIDED',
              'COMMENT_ADDED',
              'SUBMITTED_FOR_REVIEW',
              'EXTERNAL_ESIGNED',
              'DOCUMENT_SHARED',
            ]),
          )
          .orderBy(desc(auditEvents.createdAt))
          .limit(35),
        db.select().from(contracts).limit(100),
        db
          .select()
          .from(approvalSteps)
          .where(eq(approvalSteps.status, 'PENDING'))
          .limit(60),
        db.select().from(opsSettings).where(eq(opsSettings.slug, 'default')).limit(1),
      ]);

    const restrictHrFin = opsPolicyRows[0]?.restrictHrFinance ?? true;
    const allDocs = restrictHrFin
      ? rawDocs.filter((d) =>
          canAccessSensitiveDept(
            user.role,
            d.departmentCode,
            Boolean(d.authorEmail && d.authorEmail.toLowerCase() === emailLower),
          ),
        )
      : rawDocs;
    const rawDocById = new Map(rawDocs.map((d) => [d.id, d]));

    const docById = new Map(allDocs.map((d) => [d.id, d]));

    const items: Array<{
      id: string;
      kind:
        | 'REVIEW_REQUEST'
        | 'COSIGN_NEEDED'
        | 'ADDENDUM_ISSUED'
        | 'RECORD_VOIDED'
        | 'COMMENT'
        | 'MENTION'
        | 'APPROVAL_NEEDED'
        | 'CONTRACT_EXPIRY'
        | 'LICENSE_EXPIRY'
        | 'EXTERNAL_ESIGNED'
        | 'SHARED'
        | 'POLICY_ACK_NEEDED'
        | 'POLICY_REVIEW_DUE';
      title: string;
      subtitle: string;
      documentId: number | null;
      documentUid: string | null;
      departmentCode: string | null;
      actionRequired: boolean;
      createdAt: string;
    }> = [];

    // Contract renewal / expiry alerts (within 60 days or expired)
    const todayMs = new Date().setHours(0, 0, 0, 0);
    for (const c of allContracts) {
      if (c.status === 'TERMINATED' || c.status === 'DRAFT' || !c.endDate) continue;
      const endMs = new Date(`${c.endDate}T00:00:00`).getTime();
      if (Number.isNaN(endMs)) continue;
      const daysLeft = Math.ceil((endMs - todayMs) / (1000 * 60 * 60 * 24));
      if (daysLeft <= Math.max(c.renewalNoticeDays || 60, 45)) {
        items.push({
          id: `contract-exp:${c.id}:${c.endDate}`,
          kind: 'CONTRACT_EXPIRY',
          title:
            daysLeft < 0
              ? `Contract EXPIRED: ${c.title}`
              : `Contract expiring in ${daysLeft}d: ${c.title}`,
          subtitle: `${c.vendorName || c.contractCode} · Value ${c.currency} ${c.valueAmount || '—'} · Ends ${c.endDate}`,
          documentId: c.documentId ?? null,
          documentUid: c.contractCode,
          departmentCode: c.departmentCode,
          actionRequired: daysLeft <= 30,
          createdAt: c.updatedAt.toISOString(),
        });
      }
    }

    // Staff / HR license expiry alerts extracted from saved HR docs
    for (const doc of allDocs) {
      if (doc.status === 'VOID' || doc.departmentCode !== 'HR') continue;
      const data = (doc.formData ?? {}) as Record<string, unknown>;
      const rawExp = String(data['license_expiry'] ?? data['hr_license_exp'] ?? '').trim();
      if (!rawExp) continue;
      const expMs = new Date(`${rawExp}T00:00:00`).getTime();
      if (Number.isNaN(expMs)) continue;
      const daysLeft = Math.ceil((expMs - todayMs) / (1000 * 60 * 60 * 24));
      if (daysLeft <= 60) {
        items.push({
          id: `license-exp:${doc.id}:${rawExp}`,
          kind: 'LICENSE_EXPIRY',
          title:
            daysLeft < 0
              ? `License EXPIRED: ${String(data['clinician_name'] ?? data['hr_emp_name'] ?? doc.title)}`
              : `License expiring in ${daysLeft}d: ${String(data['clinician_name'] ?? data['hr_emp_name'] ?? doc.title)}`,
          subtitle: `${doc.uid} · Renewal due ${rawExp}`,
          documentId: doc.id,
          documentUid: doc.uid,
          departmentCode: 'HR',
          actionRequired: daysLeft <= 30,
          createdAt: doc.updatedAt.toISOString(),
        });
      }
    }

    // Multi-step approval routing alerts (first pending step per doc)
    const seenApprovalDoc = new Set<number>();
    for (const step of pendingSteps.sort((a, b) => a.stepOrder - b.stepOrder)) {
      if (seenApprovalDoc.has(step.documentId)) continue;
      seenApprovalDoc.add(step.documentId);
      const doc = docById.get(step.documentId);
      if (!doc || doc.status === 'VOID') continue;
      items.push({
        id: `approval:${step.id}`,
        kind: 'APPROVAL_NEEDED',
        title: `Approval needed (${step.roleLabel}): ${doc.title}`,
        subtitle: `Submitted by ${doc.authorName || 'Staff'} · ${doc.uid} (${doc.departmentCode})`,
        documentId: doc.id,
        documentUid: doc.uid,
        departmentCode: doc.departmentCode,
        actionRequired: true,
        createdAt: step.createdAt.toISOString(),
      });
    }


    for (const doc of allDocs) {
      if (doc.status === 'VOID') continue;
      if (doc.status === 'IN_REVIEW') {
        items.push({
          id: `review:${doc.id}:v${doc.versionNumber}`,
          kind: 'REVIEW_REQUEST',
          title: `Review requested: ${doc.title}`,
          subtitle: `Submitted by ${doc.authorName || 'Clinician'}${doc.patientName ? ` · Patient: ${doc.patientName}` : ''}`,
          documentId: doc.id,
          documentUid: doc.uid,
          departmentCode: doc.departmentCode,
          actionRequired: true,
          createdAt: doc.updatedAt.toISOString(),
        });
      }
      if (!doc.cosignedAt && doc.requiresCosign) {
        const isAuthor = doc.authorEmail.toLowerCase() === emailLower;
        if (canCosignRole && !isAuthor) {
          items.push({
            id: `cosign:${doc.id}:v${doc.versionNumber}`,
            kind: 'COSIGN_NEEDED',
            title: `Co-signature required: ${doc.title}`,
            subtitle: `Authored by ${doc.authorName || 'Clinician'}${doc.patientName ? ` · ${doc.patientName}` : ''}`,
            documentId: doc.id,
            documentUid: doc.uid,
            departmentCode: doc.departmentCode,
            actionRequired: true,
            createdAt: doc.updatedAt.toISOString(),
          });
        }
      }
    }

    for (const ev of recentEvents) {
      if (ev.documentId && rawDocById.has(ev.documentId) && !docById.has(ev.documentId)) {
        continue;
      }
      const linked = ev.documentId ? docById.get(ev.documentId) : undefined;
      const details = (ev.details ?? {}) as Record<string, unknown>;
      if (ev.action === 'VOIDED') {
        items.push({
          id: `event:${ev.id}`,
          kind: 'RECORD_VOIDED',
          title: `Record voided: ${linked?.title ?? String(details['uid'] ?? ev.templateCode ?? 'Record')}`,
          subtitle: `${ev.actorName}: ${String(details['reason'] ?? 'Invalidated')}`,
          documentId: ev.documentId,
          documentUid: linked?.uid ?? (typeof details['uid'] === 'string' ? details['uid'] : null),
          departmentCode: linked?.departmentCode ?? null,
          actionRequired: false,
          createdAt: ev.createdAt.toISOString(),
        });
      } else if (ev.action === 'ADDENDUM_ISSUED') {
        items.push({
          id: `event:${ev.id}`,
          kind: 'ADDENDUM_ISSUED',
          title: `Addendum issued: ${String(details['addendumUid'] ?? linked?.title ?? 'Linked Copy')}`,
          subtitle: `${ev.actorName} amended ${String(details['originalUid'] ?? linked?.uid ?? '')} — ${String(details['reason'] ?? '')}`.trim(),
          documentId:
            typeof details['addendumId'] === 'number'
              ? (details['addendumId'] as number)
              : ev.documentId,
          documentUid:
            typeof details['addendumUid'] === 'string'
              ? details['addendumUid']
              : linked?.uid ?? null,
          departmentCode: linked?.departmentCode ?? null,
          actionRequired: false,
          createdAt: ev.createdAt.toISOString(),
        });
      } else if (ev.action === 'COMMENT_ADDED') {
        const mentioned = Array.isArray(details['mentionedEmails'])
          ? (details['mentionedEmails'] as string[]).map((e) => String(e).toLowerCase())
          : [];
        const isMentioned = mentioned.includes(emailLower);
        items.push({
          id: `event:${ev.id}`,
          kind: isMentioned ? 'MENTION' : 'COMMENT',
          title: isMentioned
            ? `${ev.actorName} mentioned you in ${linked?.uid ?? ev.templateCode ?? 'a record'}`
            : `New review comment on ${linked?.uid ?? ev.templateCode ?? 'record'}`,
          subtitle: `${ev.actorName}${details['sectionTitle'] ? ` in ${String(details['sectionTitle'])}` : ''}`,
          documentId: ev.documentId,
          documentUid: linked?.uid ?? null,
          departmentCode: linked?.departmentCode ?? null,
          actionRequired: isMentioned,
          createdAt: ev.createdAt.toISOString(),
        });
      } else if (ev.action === 'EXTERNAL_ESIGNED') {
        const signerName = String(details['signerName'] ?? ev.actorName ?? 'External Counterparty');
        const signerTitle = details['signerTitle'] ? ` (${String(details['signerTitle'])})` : '';
        items.push({
          id: `event:${ev.id}`,
          kind: 'EXTERNAL_ESIGNED',
          title: `Counterparty e-signed: ${linked?.title ?? String(details['title'] ?? details['uid'] ?? 'Document')}`,
          subtitle: `${signerName}${signerTitle} applied a verified e-signature to ${linked?.uid ?? String(details['uid'] ?? '')}`,
          documentId: ev.documentId,
          documentUid: linked?.uid ?? (typeof details['uid'] === 'string' ? details['uid'] : null),
          departmentCode: linked?.departmentCode ?? null,
          actionRequired: true,
          createdAt: ev.createdAt.toISOString(),
        });
      } else if (ev.action === 'DOCUMENT_SHARED') {
        const targetEmail = String(details['granteeValue'] ?? '').toLowerCase();
        const targetType = String(details['granteeType'] ?? 'USER_EMAIL');
        const isRecipient =
          (targetType === 'USER_EMAIL' && targetEmail === emailLower) ||
          (targetType === 'ROLE' && targetEmail === user.role.toLowerCase());
        if (isRecipient) {
          items.push({
            id: `event:${ev.id}`,
            kind: 'SHARED',
            title: `${ev.actorName} shared ${linked?.uid ?? 'a form'} with you`,
            subtitle: `${linked?.title ?? 'Clinical form'} · Access: ${String(details['permission'] ?? 'VIEW')}${details['note'] ? ` · "${String(details['note'])}"` : ''}`,
            documentId: ev.documentId,
            documentUid: linked?.uid ?? null,
            departmentCode: linked?.departmentCode ?? null,
            actionRequired: true,
            createdAt: ev.createdAt.toISOString(),
          });
        }
      }
    }

    // Policy / SOP mandatory read-and-acknowledge & annual review alerts
    try {
      const policyAlerts = await getPolicyAlertsForUser(user);
      for (const pa of policyAlerts) {
        items.push({
          id: pa.id,
          kind: pa.kind,
          title: pa.title,
          subtitle: pa.subtitle,
          documentId: null,
          documentUid: null,
          departmentCode: pa.departmentCode,
          actionRequired: pa.actionRequired,
          createdAt: pa.createdAt,
        });
      }
    } catch (polErr) {
      console.error('Policy alerts check skipped:', polErr);
    }

    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return items.slice(0, 60);
  } catch (error) {
    sanitizeDbError('listNotificationsForUser', error);
  }
}

function generateCustomTemplateCode(departmentCode: string, documentType: string): string {
  const dept = departmentCode.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 4) || 'GEN';
  const type = documentType.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 3) || 'FRM';
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const ts = Date.now().toString(36).slice(-2).toUpperCase();
  return `${dept}-${type}-C${ts}${rand}`;
}

export async function createCustomTemplate(input: {
  code?: string;
  title: string;
  departmentCode: string;
  documentType: string;
  category: string;
  pageSize?: 'A4' | 'A5' | 'Letter' | 'LONG_3X' | 'LONG_4X';
  orientation?: 'PORTRAIT' | 'LANDSCAPE';
  description: string;
  retentionYears?: number;
  requiresCosign?: boolean;
  status: 'DRAFT' | 'ACTIVE';
  clonedFromCode?: string | null;
  createdByEmail: string;
  schemaJson: TemplateSchema;
}) {
  try {
    const code = (
      input.code?.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '-') ||
      generateCustomTemplateCode(input.departmentCode, input.documentType)
    ).slice(0, 40);

    const [created] = await db
      .insert(documentTemplates)
      .values({
        code,
        title: input.title.trim(),
        departmentCode: input.departmentCode.toUpperCase(),
        documentType: input.documentType.toUpperCase(),
        category: input.category.trim() || 'Custom',
        currentVersion: '1.0',
        status: input.status,
        pageSize: input.pageSize || 'A4',
        orientation: input.orientation || 'PORTRAIT',
        description: input.description.trim() || 'Custom hospital template.',
        retentionYears: input.retentionYears ?? 7,
        requiresCosign: Boolean(input.requiresCosign),
        isCustom: true,
        clonedFromCode: input.clonedFromCode ? input.clonedFromCode.toUpperCase() : null,
        createdByEmail: input.createdByEmail.toLowerCase(),
        schemaJson: input.schemaJson,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return created;
  } catch (error) {
    sanitizeDbError('createCustomTemplate', error);
  }
}

export async function updateCustomTemplate(input: {
  id: number;
  title?: string;
  departmentCode?: string;
  documentType?: string;
  category?: string;
  currentVersion?: string;
  pageSize?: 'A4' | 'A5' | 'Letter' | 'LONG_3X' | 'LONG_4X';
  orientation?: 'PORTRAIT' | 'LANDSCAPE';
  description?: string;
  retentionYears?: number;
  requiresCosign?: boolean;
  status?: 'DRAFT' | 'ACTIVE' | 'RETIRED';
  schemaJson?: TemplateSchema;
}) {
  try {
    const patch: Partial<typeof documentTemplates.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.title !== undefined) patch.title = input.title.trim();
    if (input.departmentCode !== undefined) patch.departmentCode = input.departmentCode.toUpperCase();
    if (input.documentType !== undefined) patch.documentType = input.documentType.toUpperCase();
    if (input.category !== undefined) patch.category = input.category.trim() || 'Custom';
    if (input.currentVersion !== undefined) patch.currentVersion = input.currentVersion.trim();
    if (input.pageSize !== undefined) patch.pageSize = input.pageSize;
    if (input.orientation !== undefined) patch.orientation = input.orientation;
    if (input.description !== undefined) patch.description = input.description.trim();
    if (input.retentionYears !== undefined) patch.retentionYears = input.retentionYears;
    if (input.requiresCosign !== undefined) patch.requiresCosign = input.requiresCosign;
    if (input.status !== undefined) patch.status = input.status;
    if (input.schemaJson !== undefined) patch.schemaJson = input.schemaJson;

    const [updated] = await db
      .update(documentTemplates)
      .set(patch)
      .where(eq(documentTemplates.id, input.id))
      .returning();

    return updated ?? null;
  } catch (error) {
    sanitizeDbError('updateCustomTemplate', error);
  }
}

export async function getTemplateById(id: number) {
  try {
    const [row] = await db
      .select()
      .from(documentTemplates)
      .where(eq(documentTemplates.id, id));
    return row ?? null;
  } catch (error) {
    sanitizeDbError('getTemplateById', error);
  }
}

export async function listFavoriteTemplateCodes(userEmail: string): Promise<string[]> {
  try {
    const rows = await db
      .select({templateCode: userFavoriteTemplates.templateCode})
      .from(userFavoriteTemplates)
      .where(eq(userFavoriteTemplates.userEmail, userEmail.toLowerCase()))
      .orderBy(desc(userFavoriteTemplates.createdAt));
    return rows.map((r) => r.templateCode);
  } catch (error) {
    sanitizeDbError('listFavoriteTemplateCodes', error);
  }
}

export async function toggleFavoriteTemplate(
  userEmail: string,
  templateCode: string,
): Promise<{templateCode: string; favorited: boolean; codes: string[]}> {
  try {
    const email = userEmail.toLowerCase();
    const code = templateCode.trim().toUpperCase();
    const existing = await db
      .select()
      .from(userFavoriteTemplates)
      .where(
        and(
          eq(userFavoriteTemplates.userEmail, email),
          eq(userFavoriteTemplates.templateCode, code),
        ),
      );

    let favorited = false;
    if (existing.length > 0) {
      await db
        .delete(userFavoriteTemplates)
        .where(
          and(
            eq(userFavoriteTemplates.userEmail, email),
            eq(userFavoriteTemplates.templateCode, code),
          ),
        );
      favorited = false;
    } else {
      await db
        .insert(userFavoriteTemplates)
        .values({userEmail: email, templateCode: code})
        .onConflictDoNothing();
      favorited = true;
    }
    const codes = await listFavoriteTemplateCodes(email);
    return {templateCode: code, favorited, codes};
  } catch (error) {
    sanitizeDbError('toggleFavoriteTemplate', error);
  }
}

export async function getAnalyticsSummary(windowDays = 30): Promise<AnalyticsSummary> {
  try {
    const safeDays = Math.min(Math.max(Math.round(windowDays), 7), 365);
    const cutoff = new Date(Date.now() - safeDays * 86400_000);

    const [allDepts, allDocs, allTemplates] = await Promise.all([
      db.select().from(departments).orderBy(departments.sortOrder),
      db.select().from(documentInstances).orderBy(desc(documentInstances.createdAt)),
      db
        .select({
          id: documentTemplates.id,
          isCustom: documentTemplates.isCustom,
          status: documentTemplates.status,
        })
        .from(documentTemplates),
    ]);

    const deptNameMap = new Map(allDepts.map((d) => [d.code, d.name]));
    const windowDocs = allDocs.filter((d) => d.createdAt >= cutoff);

    let drafts = 0;
    let inReview = 0;
    let finalized = 0;
    let printed = 0;
    let voided = 0;
    let addendums = 0;
    let awaitingCosign = 0;
    let printTotal = 0;
    const finalizeHoursList: number[] = [];
    const cosignHoursList: number[] = [];

    const deptAgg = new Map<
      string,
      {
        departmentCode: string;
        departmentName: string;
        total: number;
        finalized: number;
        inReview: number;
        draft: number;
        voided: number;
        finalizeHours: number[];
      }
    >();
    const typeCounts = new Map<string, number>();

    for (const doc of windowDocs) {
      printTotal += doc.printCount ?? 0;
      if (doc.parentDocumentId) addendums++;
      if (doc.status === 'DRAFT') drafts++;
      else if (doc.status === 'IN_REVIEW') inReview++;
      else if (doc.status === 'FINALIZED') finalized++;
      else if (doc.status === 'PRINTED') printed++;
      else if (doc.status === 'VOID') voided++;

      if (doc.requiresCosign && !doc.cosignedAt && doc.status !== 'VOID') {
        awaitingCosign++;
      }

      const finHrs = doc.lockedAt
        ? Math.max(0, (doc.lockedAt.getTime() - doc.createdAt.getTime()) / 3600_000)
        : null;
      if (finHrs !== null) finalizeHoursList.push(finHrs);

      if (doc.cosignedAt) {
        const base = doc.lockedAt ?? doc.createdAt;
        const hrs = Math.max(0, (doc.cosignedAt.getTime() - base.getTime()) / 3600_000);
        cosignHoursList.push(hrs);
      }

      const existingDept = deptAgg.get(doc.departmentCode) ?? {
        departmentCode: doc.departmentCode,
        departmentName: deptNameMap.get(doc.departmentCode) ?? doc.departmentCode,
        total: 0,
        finalized: 0,
        inReview: 0,
        draft: 0,
        voided: 0,
        finalizeHours: [],
      };
      existingDept.total += 1;
      if (doc.status === 'FINALIZED' || doc.status === 'PRINTED') existingDept.finalized += 1;
      else if (doc.status === 'IN_REVIEW') existingDept.inReview += 1;
      else if (doc.status === 'DRAFT') existingDept.draft += 1;
      else if (doc.status === 'VOID') existingDept.voided += 1;
      if (finHrs !== null) existingDept.finalizeHours.push(finHrs);
      deptAgg.set(doc.departmentCode, existingDept);

      typeCounts.set(doc.documentType, (typeCounts.get(doc.documentType) ?? 0) + 1);
    }

    const avg = (nums: number[]): number | null => {
      if (nums.length === 0) return null;
      return Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1));
    };

    const byDepartment = Array.from(deptAgg.values())
      .map((d) => ({
        departmentCode: d.departmentCode,
        departmentName: d.departmentName,
        total: d.total,
        finalized: d.finalized,
        inReview: d.inReview,
        draft: d.draft,
        voided: d.voided,
        avgFinalizeHours: avg(d.finalizeHours),
      }))
      .sort((a, b) => b.total - a.total);

    const byDocumentType = Array.from(typeCounts.entries())
      .map(([documentType, count]) => ({
        documentType,
        label: DOCUMENT_TYPE_LABELS[documentType as DocumentTypeCode] ?? documentType,
        count,
      }))
      .sort((a, b) => b.count - a.count);

    const statusOrder: DocumentStatus[] = ['DRAFT', 'IN_REVIEW', 'FINALIZED', 'PRINTED', 'VOID'];
    const statusMap: Record<DocumentStatus, number> = {
      DRAFT: drafts,
      IN_REVIEW: inReview,
      FINALIZED: finalized,
      PRINTED: printed,
      VOID: voided,
    };
    const byStatus = statusOrder.map((status) => ({
      status,
      label: STATUS_LABELS[status],
      count: statusMap[status],
    }));

    // Daily trend for up to last 14 buckets (or 14 points across window)
    const trendDays = Math.min(safeDays, 14);
    const dayMap = new Map<string, {date: string; created: number; finalized: number}>();
    const today = new Date();
    for (let i = trendDays - 1; i >= 0; i--) {
      const dt = new Date(today.getTime() - i * 86400_000);
      const key = dt.toISOString().slice(0, 10);
      dayMap.set(key, {date: key, created: 0, finalized: 0});
    }
    for (const doc of windowDocs) {
      const cKey = doc.createdAt.toISOString().slice(0, 10);
      const cBucket = dayMap.get(cKey);
      if (cBucket) cBucket.created += 1;
      if (doc.lockedAt) {
        const fKey = doc.lockedAt.toISOString().slice(0, 10);
        const fBucket = dayMap.get(fKey);
        if (fBucket) fBucket.finalized += 1;
      }
    }

    const customTemplates = allTemplates.filter((t) => t.isCustom).length;
    const draftTemplates = allTemplates.filter((t) => t.status === 'DRAFT').length;

    return {
      windowDays: safeDays,
      totals: {
        documents: windowDocs.length,
        drafts,
        inReview,
        finalized,
        printed,
        voided,
        addendums,
        awaitingCosign,
        avgFinalizeHours: avg(finalizeHoursList),
        avgCosignHours: avg(cosignHoursList),
        voidRatePercent:
          windowDocs.length > 0 ? Number(((voided / windowDocs.length) * 100).toFixed(1)) : 0,
        printTotal,
        templatesTotal: allTemplates.length,
        customTemplates,
        draftTemplates,
      },
      byDepartment,
      byDocumentType,
      byStatus,
      dailyTrend: Array.from(dayMap.values()),
    };
  } catch (error) {
    sanitizeDbError('getAnalyticsSummary', error);
  }
}

let macrosSeedPromise: Promise<void> | null = null;

function mapClinicalMacro(row: typeof clinicalMacros.$inferSelect): ClinicalMacro {
  return {
    id: row.id,
    shortcut: row.shortcut,
    title: row.title,
    category: row.category,
    content: row.content,
    isShared: row.isShared,
    createdByName: row.createdByName,
    createdByEmail: row.createdByEmail,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}


export async function ensureClinicalMacrosSeeded() {
  if (!macrosSeedPromise) {
    macrosSeedPromise = (async () => {
      const [{cnt}] = await db.select({cnt: sql<number>`count(*)::int`}).from(clinicalMacros);
      if (cnt > 0) return;
      await db
        .insert(clinicalMacros)
        .values([
          {
            shortcut: '.normexam',
            title: 'Normal Physical Examination',
            category: 'SOAP',
            content:
              'Alert, oriented x3, in no acute distress. HEENT normocephalic, atraumatic. Heart regular rate and rhythm, no murmurs. Lungs clear to auscultation bilaterally. Abdomen soft, non-tender, non-distended. Extremities warm without edema.',
            isShared: true,
            createdByName: 'OPES Clinical Standards',
            createdByEmail: 'system@opeshealthsystems.org',
          },
          {
            shortcut: '.sepsis',
            title: 'Sepsis Screening & Bundle',
            category: 'Assessment',
            content:
              'Sepsis screening initiated per OPES protocol. Obtained blood cultures x2, serum lactate, CBC, BMP. Started empiric IV broad-spectrum antibiotics and crystalloid resuscitation per weight. Repeat vitals and NEWS2 reassessment q1h.',
            isShared: true,
            createdByName: 'OPES Clinical Standards',
            createdByEmail: 'system@opeshealthsystems.org',
          },
          {
            shortcut: '.copd',
            title: 'COPD Exacerbation Plan',
            category: 'SOAP',
            content:
              'Continue nebulized bronchodilators (albuterol/ipratropium) q4h PRN wheezing, systemic corticosteroids as ordered, titrate supplemental O2 to maintain target SpO2. Monitor work of breathing and respiratory rate closely.',
            isShared: true,
            createdByName: 'OPES Clinical Standards',
            createdByEmail: 'system@opeshealthsystems.org',
          },
          {
            shortcut: '.disch',
            title: 'Standard Discharge Precautions',
            category: 'Discharge',
            content:
              'Return to the Emergency Department immediately for fever >38.5°C, worsening shortness of breath, chest pain, syncope, severe uncontrolled pain, or inability to tolerate oral fluids. Follow up with primary clinician within 7 days.',
            isShared: true,
            createdByName: 'OPES Clinical Standards',
            createdByEmail: 'system@opeshealthsystems.org',
          },
          {
            shortcut: '.chestpain',
            title: 'Chest Pain Rule-Out Workup',
            category: 'Assessment',
            content:
              'Serial 12-lead ECGs and high-sensitivity troponins at 0h and 3h ordered. Continuous telemetry monitoring active. Aspirin administered unless contraindicated. Reassessed pain severity and hemodynamics.',
            isShared: true,
            createdByName: 'OPES Clinical Standards',
            createdByEmail: 'system@opeshealthsystems.org',
          },
          {
            shortcut: '.sbar',
            title: 'Structured SBAR Handover Template',
            category: 'Handover',
            content:
              'S: Patient presenting issue and current status.\nB: Pertinent history, allergies, and recent interventions.\nA: Current clinical impression and NEWS2 trend.\nR: Pending tasks, escalation parameters, and reassessment interval.',
            isShared: true,
            createdByName: 'OPES Clinical Standards',
            createdByEmail: 'system@opeshealthsystems.org',
          },
          {
            shortcut: '.consent',
            title: 'Informed Consent Attestation',
            category: 'Consent',
            content:
              'Risks, benefits, and reasonable alternatives including observation were explained to the patient in plain language. All questions were answered satisfactorily, and the patient demonstrated understanding and voluntary agreement.',
            isShared: true,
            createdByName: 'OPES Clinical Standards',
            createdByEmail: 'system@opeshealthsystems.org',
          },
          {
            shortcut: '.neuro',
            title: 'Focused Neuro Check',
            category: 'Assessment',
            content:
              'GCS 15/15 (E4 V5 M6). Pupils equal, round, and reactive to light. Cranial nerves II-XII intact. Motor strength 5/5 symmetrically in all extremities. No focal sensory deficits or dysarthria noted.',
            isShared: true,
            createdByName: 'OPES Clinical Standards',
            createdByEmail: 'system@opeshealthsystems.org',
          },
        ])
        .onConflictDoNothing();
    })().finally(() => {
      macrosSeedPromise = null;
    });
  }
  await macrosSeedPromise;
}

export async function listClinicalMacros(q?: string, category?: string): Promise<ClinicalMacro[]> {
  try {
    await ensureClinicalMacrosSeeded();
    const rows = await db.select().from(clinicalMacros).orderBy(clinicalMacros.shortcut);
    const term = q?.trim().toLowerCase() ?? '';
    const cat = category?.trim().toUpperCase() ?? '';
    return rows
      .filter((r) => {
        if (cat && cat !== 'ALL' && r.category.toUpperCase() !== cat) return false;
        if (!term) return true;
        return (
          r.shortcut.toLowerCase().includes(term) ||
          r.title.toLowerCase().includes(term) ||
          r.content.toLowerCase().includes(term) ||
          r.category.toLowerCase().includes(term)
        );
      })
      .map(mapClinicalMacro);
  } catch (error) {
    sanitizeDbError('listClinicalMacros', error);
  }
}

export async function createClinicalMacro(input: {
  shortcut: string;
  title: string;
  category: string;
  content: string;
  isShared?: boolean;
  actorName: string;
  actorEmail: string;
}): Promise<ClinicalMacro> {
  try {
    const cleanShortcut = input.shortcut.trim().startsWith('.')
      ? input.shortcut.trim().toLowerCase()
      : `.${input.shortcut.trim().toLowerCase()}`;
    const [inserted] = await db
      .insert(clinicalMacros)
      .values({
        shortcut: cleanShortcut.replace(/\s+/g, ''),
        title: input.title.trim(),
        category: input.category.trim() || 'SOAP',
        content: input.content.trim(),
        isShared: input.isShared ?? true,
        createdByName: input.actorName,
        createdByEmail: input.actorEmail.toLowerCase(),
      })
      .returning();
    return mapClinicalMacro(inserted);
  } catch (error) {
    sanitizeDbError('createClinicalMacro', error);
  }
}

export async function getClinicalMacroById(id: number): Promise<ClinicalMacro | null> {
  try {
    const [row] = await db
      .select()
      .from(clinicalMacros)
      .where(eq(clinicalMacros.id, id))
      .limit(1);
    return row ? mapClinicalMacro(row) : null;
  } catch (error) {
    sanitizeDbError('getClinicalMacroById', error);
  }
}

export async function updateClinicalMacro(
  id: number,
  input: {shortcut?: string; title?: string; category?: string; content?: string; isShared?: boolean},
): Promise<ClinicalMacro | null> {
  try {
    const updates: Partial<typeof clinicalMacros.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.shortcut !== undefined) {
      const clean = input.shortcut.trim().startsWith('.')
        ? input.shortcut.trim().toLowerCase()
        : `.${input.shortcut.trim().toLowerCase()}`;
      updates.shortcut = clean.replace(/\s+/g, '');
    }
    if (input.title !== undefined) updates.title = input.title.trim();
    if (input.category !== undefined) updates.category = input.category.trim() || 'SOAP';
    if (input.content !== undefined) updates.content = input.content.trim();
    if (input.isShared !== undefined) updates.isShared = input.isShared;

    const [updated] = await db
      .update(clinicalMacros)
      .set(updates)
      .where(eq(clinicalMacros.id, id))
      .returning();
    return updated ? mapClinicalMacro(updated) : null;
  } catch (error) {
    sanitizeDbError('updateClinicalMacro', error);
  }
}

export async function deleteClinicalMacro(id: number): Promise<boolean> {
  try {
    const [deleted] = await db
      .delete(clinicalMacros)
      .where(eq(clinicalMacros.id, id))
      .returning({id: clinicalMacros.id});
    return Boolean(deleted);
  } catch (error) {
    sanitizeDbError('deleteClinicalMacro', error);
  }
}

export async function bulkImportPatients(
  rows: Array<{
    mrn: string;
    fullName: string;
    dateOfBirth?: string;
    sex?: string;
    phone?: string;
    address?: string;
    bloodGroup?: string;
    allergies?: string;
    wardUnit?: string;
    bedLabel?: string;
    maritalStatus?: string;
    occupation?: string;
    emergencyContact?: string;
    motherInitial?: string;
    indigenceStatus?: string;
    notes?: string;
  }>,
  actorEmail: string,
): Promise<{importedCount: number; updatedCount: number}> {
  try {
    let importedCount = 0;
    let updatedCount = 0;
    for (const r of rows) {
      const mrn = r.mrn.trim().toUpperCase();
      const [existing] = await db
        .select({id: patients.id})
        .from(patients)
        .where(eq(patients.mrn, mrn))
        .limit(1);
      if (existing) {
        await db
          .update(patients)
          .set({
            fullName: r.fullName.trim(),
            dateOfBirth: r.dateOfBirth?.trim() ?? '',
            sex: r.sex?.trim() ?? '',
            phone: r.phone?.trim() ?? '',
            address: r.address?.trim() ?? '',
            bloodGroup: r.bloodGroup?.trim() ?? '',
            allergies: r.allergies?.trim() ?? '',
            ...(r.wardUnit ? {wardUnit: r.wardUnit.trim()} : {}),
            ...(r.bedLabel !== undefined ? {bedLabel: r.bedLabel.trim()} : {}),
            ...(r.maritalStatus !== undefined ? {maritalStatus: r.maritalStatus.trim()} : {}),
            ...(r.occupation !== undefined ? {occupation: r.occupation.trim()} : {}),
            ...(r.emergencyContact !== undefined ? {emergencyContact: r.emergencyContact.trim()} : {}),
            ...(r.motherInitial !== undefined ? {motherInitial: r.motherInitial.trim().slice(0, 2).toUpperCase()} : {}),
            ...(r.indigenceStatus !== undefined ? {indigenceStatus: r.indigenceStatus.trim()} : {}),
            notes: r.notes?.trim() ?? '',
            updatedAt: new Date(),
          })
          .where(eq(patients.id, existing.id));
        updatedCount += 1;
      } else {
        await db.insert(patients).values({
          mrn,
          fullName: r.fullName.trim(),
          dateOfBirth: r.dateOfBirth?.trim() ?? '',
          sex: r.sex?.trim() ?? '',
          phone: r.phone?.trim() ?? '',
          address: r.address?.trim() ?? '',
          bloodGroup: r.bloodGroup?.trim() ?? '',
          allergies: r.allergies?.trim() ?? '',
          wardUnit: r.wardUnit?.trim() || 'General Ward',
          bedLabel: r.bedLabel?.trim() ?? '',
          maritalStatus: r.maritalStatus?.trim() ?? '',
          occupation: r.occupation?.trim() ?? '',
          emergencyContact: r.emergencyContact?.trim() ?? '',
          motherInitial: (r.motherInitial?.trim() ?? '').slice(0, 2).toUpperCase(),
          indigenceStatus: r.indigenceStatus?.trim() ?? '',
          notes: r.notes?.trim() ?? '',
          createdByEmail: actorEmail.toLowerCase(),
        });
        importedCount += 1;
      }
    }
    return {importedCount, updatedCount};
  } catch (error) {
    sanitizeDbError('bulkImportPatients', error);
  }
}


function normalizeRegisterDateToIso(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const day = String(dmy[1]).padStart(2, '0');
    const month = String(dmy[2]).padStart(2, '0');
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    return `${year}-${month}-${day}`;
  }
  const ymd = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (ymd) {
    return `${ymd[1]}-${String(ymd[2]).padStart(2, '0')}-${String(ymd[3]).padStart(2, '0')}`;
  }
  return null;
}

function parseWardAndBedFromNote(text: string): {wardUnit?: string; bedLabel?: string} {
  const res: {wardUnit?: string; bedLabel?: string} = {};
  const wardMatch = text.match(/Ward:\s*([^·|,\n]+)/i);
  if (wardMatch?.[1]?.trim()) res.wardUnit = wardMatch[1].trim().slice(0, 100);
  const bedMatch = text.match(/Bed\s+([A-Za-z0-9-]+)/i);
  if (bedMatch?.[1]?.trim()) res.bedLabel = `Bed ${bedMatch[1].trim()}`.slice(0, 40);
  return res;
}

export async function syncRegisterRowsToPatients(input: {
  templateCode: string;
  formData: Record<string, unknown>;
  actorEmail: string;
}): Promise<{syncedCount: number; createdCount: number; updatedCount: number}> {
  const admRows = Array.isArray(input.formData['admission_register_rows'])
    ? (input.formData['admission_register_rows'] as Array<Record<string, unknown>>)
    : [];
  const consRows = Array.isArray(input.formData['consultation_register_rows'])
    ? (input.formData['consultation_register_rows'] as Array<Record<string, unknown>>)
    : [];

  if (admRows.length === 0 && consRows.length === 0) {
    return {syncedCount: 0, createdCount: 0, updatedCount: 0};
  }

  let createdCount = 0;
  let updatedCount = 0;
  const coverWard = String(input.formData['ward_service'] ?? input.formData['clinic_service'] ?? '').trim();

  const upsertOne = async (payload: {
    mrn: string;
    fullName: string;
    sex?: string;
    phone?: string;
    emergencyContact?: string;
    address?: string;
    maritalStatus?: string;
    occupation?: string;
    indigenceStatus?: string;
    wardUnit?: string;
    bedLabel?: string;
    clearBed?: boolean;
    outcomeNote?: string;
  }) => {
    const cleanMrn = payload.mrn.trim().toUpperCase().slice(0, 64);
    const cleanName = payload.fullName.trim().slice(0, 160);
    if (!cleanMrn || !cleanName) return;

    const [existing] = await db
      .select()
      .from(patients)
      .where(eq(patients.mrn, cleanMrn))
      .limit(1);

    const normSex =
      payload.sex?.trim().toUpperCase() === 'M'
        ? 'Male'
        : payload.sex?.trim().toUpperCase() === 'F'
          ? 'Female'
          : '';

    const statusSuffix = payload.outcomeNote?.trim()
      ? `[${input.templateCode}] ${payload.outcomeNote.trim()}`
      : '';

    if (existing) {
      let nextNotes = existing.notes;
      if (statusSuffix && !existing.notes.includes(statusSuffix)) {
        nextNotes = existing.notes
          ? `${existing.notes} | ${statusSuffix}`.slice(0, 600)
          : statusSuffix.slice(0, 600);
      }
      const nextBedLabel = payload.clearBed
        ? ''
        : payload.bedLabel !== undefined && payload.bedLabel.trim()
          ? payload.bedLabel.trim()
          : existing.bedLabel;
      await db
        .update(patients)
        .set({
          fullName: existing.fullName || cleanName,
          sex: existing.sex || normSex,
          phone: payload.phone?.trim() || existing.phone,
          emergencyContact: payload.emergencyContact?.trim() || existing.emergencyContact,
          address: payload.address?.trim() || existing.address,
          maritalStatus: payload.maritalStatus?.trim() || existing.maritalStatus,
          occupation: payload.occupation?.trim() || existing.occupation,
          indigenceStatus: payload.indigenceStatus?.trim() || existing.indigenceStatus,
          wardUnit: payload.wardUnit?.trim() || existing.wardUnit || 'General Ward',
          bedLabel: nextBedLabel,
          notes: nextNotes,
          updatedAt: new Date(),
        })
        .where(eq(patients.id, existing.id));
      updatedCount += 1;
    } else {
      await db.insert(patients).values({
        mrn: cleanMrn,
        fullName: cleanName,
        sex: normSex,
        phone: payload.phone?.trim() ?? '',
        emergencyContact: payload.emergencyContact?.trim() ?? '',
        address: payload.address?.trim() ?? '',
        maritalStatus: payload.maritalStatus?.trim() ?? '',
        occupation: payload.occupation?.trim() ?? '',
        indigenceStatus: payload.indigenceStatus?.trim() ?? '',
        wardUnit: payload.wardUnit?.trim() || coverWard || 'General Ward',
        bedLabel: payload.clearBed ? '' : (payload.bedLabel?.trim() ?? ''),
        notes: statusSuffix.slice(0, 600),
        createdByEmail: input.actorEmail.toLowerCase(),
      });
      createdCount += 1;
    }
  };

  try {
    for (const r of admRows) {
      if (!r || typeof r !== 'object') continue;
      const name = String(r['col4Name'] ?? '').trim();
      const mrn = String(r['col9PatientCode'] ?? '').trim();
      if (!name || !mrn) continue;

      const rawContact = String(r['col12Contact'] ?? '').trim();
      const [phonePart, nokPart] = rawContact.split('/').map((s) => s.trim());
      const obs = String(r['col24Observations'] ?? '').trim();
      const parsedLoc = parseWardAndBedFromNote(obs);
      const outcome = String(r['col22Future'] ?? '').trim();
      const disDate = String(r['col18DischargeDate'] ?? '').trim();
      const isDischarged = Boolean(outcome || disDate);
      const wardUnit = isDischarged
        ? 'Discharged'
        : parsedLoc.wardUnit || coverWard || undefined;

      await upsertOne({
        mrn,
        fullName: name,
        sex: String(r['col5Sex'] ?? ''),
        phone: phonePart || '',
        emergencyContact: nokPart || '',
        address: String(r['col11Residence'] ?? ''),
        maritalStatus: String(r['col7Marital'] ?? ''),
        occupation: String(r['col10Occupation'] ?? ''),
        indigenceStatus: String(r['col23ReceiptIndigence'] ?? ''),
        wardUnit,
        bedLabel: isDischarged ? '' : parsedLoc.bedLabel,
        clearBed: isDischarged,
        outcomeNote: outcome
          ? `Outcome: ${outcome}${disDate ? ` (${disDate})` : ''}`
          : disDate
            ? `Discharged (${disDate})`
            : '',
      });
    }

    for (const r of consRows) {
      if (!r || typeof r !== 'object') continue;
      const name = String(r['col4Name'] ?? '').trim();
      const mrn = String(r['col7Mrn'] ?? '').trim();
      if (!name || !mrn) continue;
      const disposition = String(r['col17Disposition'] ?? '').trim();
      const isAdmitted = /admit|hospitalis/i.test(disposition);

      await upsertOne({
        mrn,
        fullName: name,
        sex: String(r['col5Sex'] ?? ''),
        phone: String(r['col9Contact'] ?? ''),
        address: String(r['col8Residence'] ?? ''),
        wardUnit: isAdmitted ? coverWard || 'Inpatient Admission' : undefined,
        outcomeNote: disposition ? `Consult: ${disposition}` : '',
      });
    }

    return {
      syncedCount: createdCount + updatedCount,
      createdCount,
      updatedCount,
    };
  } catch (error) {
    console.error('Register-to-patient sync warning:', error);
    return {syncedCount: createdCount + updatedCount, createdCount, updatedCount};
  }
}

export interface RegisterAggregateTotals {
  totalAdmissions: number;
  totalConsultations: number;
  newCases: number;
  oldCases: number;
  maleCount: number;
  femaleCount: number;
  ageUnder5: number;
  age5To14: number;
  age15Plus: number;
  pregnantCount: number;
  curedCount: number;
  referredCount: number;
  counterReferredCount: number;
  damaCount: number;
  runAwayCount: number;
  diedCount: number;
  totalStayDays: number;
  avgStayDays: number | null;
  topDiagnoses: Array<{diagnosis: string; count: number}>;
}

function emptyAggregateTotals(): RegisterAggregateTotals {
  return {
    totalAdmissions: 0,
    totalConsultations: 0,
    newCases: 0,
    oldCases: 0,
    maleCount: 0,
    femaleCount: 0,
    ageUnder5: 0,
    age5To14: 0,
    age15Plus: 0,
    pregnantCount: 0,
    curedCount: 0,
    referredCount: 0,
    counterReferredCount: 0,
    damaCount: 0,
    runAwayCount: 0,
    diedCount: 0,
    totalStayDays: 0,
    avgStayDays: null,
    topDiagnoses: [],
  };
}

function tallyAgeBand(rawAge: string, bucket: RegisterAggregateTotals) {
  const s = rawAge.trim().toLowerCase();
  if (!s) return;
  if (s.includes('mo') || s.includes('jour') || s.includes('day') || s.includes('sem') || s.includes('wk')) {
    bucket.ageUnder5 += 1;
    return;
  }
  const n = parseFloat(s.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(n)) return;
  if (n < 5) bucket.ageUnder5 += 1;
  else if (n < 15) bucket.age5To14 += 1;
  else bucket.age15Plus += 1;
}

export async function getRegistersSummary(options: {month?: string; date?: string}) {
  try {
    const now = new Date();
    const defaultDate = now.toISOString().slice(0, 10);
    const targetDate = options.date && /^\d{4}-\d{2}-\d{2}$/.test(options.date) ? options.date : defaultDate;
    const targetMonth =
      options.month && /^\d{4}-\d{2}$/.test(options.month)
        ? options.month
        : targetDate.slice(0, 7);

    const docs = await db
      .select()
      .from(documentInstances)
      .where(
        and(
          inArray(documentInstances.templateCode, ['NURS-REG-HOSP-01', 'NOTES-REG-CONS-01']),
          sql`${documentInstances.status} <> 'VOID'`,
        ),
      )
      .orderBy(desc(documentInstances.updatedAt));

    const daily = emptyAggregateTotals();
    const monthly = emptyAggregateTotals();
    const dailyDx = new Map<string, number>();
    const monthlyDx = new Map<string, number>();
    let dailyStayCount = 0;
    let monthlyStayCount = 0;
    let maxOrderInMonth = 0;
    let maxConsultOrderInMonth = 0;

    const recordDiagnosis = (dx: string, map: Map<string, number>) => {
      const clean = dx.trim();
      if (!clean) return;
      const key = clean.slice(0, 80);
      map.set(key, (map.get(key) ?? 0) + 1);
    };

    for (const doc of docs) {
      const fd = (doc.formData ?? {}) as Record<string, unknown>;
      const admRows = Array.isArray(fd['admission_register_rows'])
        ? (fd['admission_register_rows'] as Array<Record<string, unknown>>)
        : [];
      for (const r of admRows) {
        if (!r || typeof r !== 'object') continue;
        const name = String(r['col4Name'] ?? '').trim();
        const dx = String(r['col15EntryDiagnosis'] ?? '').trim();
        if (!name && !dx) continue;
        const isoDate = normalizeRegisterDateToIso(r['col1Date']) ?? doc.createdAt.toISOString().slice(0, 10);
        const orderNum = parseInt(String(r['col2OrderMonth'] ?? ''), 10);
        if (isoDate.startsWith(targetMonth) && Number.isFinite(orderNum) && orderNum > maxOrderInMonth) {
          maxOrderInMonth = orderNum;
        }

        const applyToBucket = (bucket: RegisterAggregateTotals, dxMap: Map<string, number>, isDaily: boolean) => {
          bucket.totalAdmissions += 1;
          const cas = String(r['col3Case'] ?? '').trim();
          if (cas === '1') bucket.newCases += 1;
          else if (cas === '2') bucket.oldCases += 1;
          const sex = String(r['col5Sex'] ?? '').trim().toUpperCase();
          if (sex === 'M') bucket.maleCount += 1;
          else if (sex === 'F') bucket.femaleCount += 1;
          tallyAgeBand(String(r['col6Age'] ?? ''), bucket);
          if (String(r['col8Pregnant'] ?? '').trim() === '1') bucket.pregnantCount += 1;
          const outcome = String(r['col22Future'] ?? '').toLowerCase();
          if (outcome.includes('guéri') || outcome.includes('cured')) bucket.curedCount += 1;
          else if (outcome.includes('contre référé') || outcome.includes('counter referred')) bucket.counterReferredCount += 1;
          else if (outcome.includes('référé') || outcome.includes('referred')) bucket.referredCount += 1;
          else if (outcome.includes('avis') || outcome.includes('dama') || outcome.includes('against')) bucket.damaCount += 1;
          else if (outcome.includes('évadé') || outcome.includes('run')) bucket.runAwayCount += 1;
          else if (outcome.includes('décès') || outcome.includes('died')) bucket.diedCount += 1;

          const days = Number(String(r['col19HospDays'] ?? '').replace(/[^0-9.]/g, ''));
          if (Number.isFinite(days) && days > 0) {
            bucket.totalStayDays += days;
            if (isDaily) dailyStayCount += 1;
            else monthlyStayCount += 1;
          }
          recordDiagnosis(dx || String(r['col20DischargeDiagnosis'] ?? ''), dxMap);
        };

        if (isoDate.startsWith(targetMonth)) applyToBucket(monthly, monthlyDx, false);
        if (isoDate === targetDate) applyToBucket(daily, dailyDx, true);
      }

      const consRows = Array.isArray(fd['consultation_register_rows'])
        ? (fd['consultation_register_rows'] as Array<Record<string, unknown>>)
        : [];
      for (const r of consRows) {
        if (!r || typeof r !== 'object') continue;
        const name = String(r['col4Name'] ?? '').trim();
        const dx = String(r['col15Diagnosis'] ?? '').trim();
        if (!name && !dx) continue;
        const isoDate = normalizeRegisterDateToIso(r['col1Date']) ?? doc.createdAt.toISOString().slice(0, 10);
        const consOrderNum = parseInt(String(r['col2Order'] ?? ''), 10);
        if (isoDate.startsWith(targetMonth) && Number.isFinite(consOrderNum) && consOrderNum > maxConsultOrderInMonth) {
          maxConsultOrderInMonth = consOrderNum;
        }

        const applyCons = (bucket: RegisterAggregateTotals, dxMap: Map<string, number>) => {
          bucket.totalConsultations += 1;
          const cas = String(r['col3Case'] ?? '').trim();
          if (cas === '1') bucket.newCases += 1;
          else if (cas === '2') bucket.oldCases += 1;
          const sex = String(r['col5Sex'] ?? '').trim().toUpperCase();
          if (sex === 'M') bucket.maleCount += 1;
          else if (sex === 'F') bucket.femaleCount += 1;
          tallyAgeBand(String(r['col6Age'] ?? ''), bucket);
          recordDiagnosis(dx, dxMap);
        };

        if (isoDate.startsWith(targetMonth)) applyCons(monthly, monthlyDx);
        if (isoDate === targetDate) applyCons(daily, dailyDx);
      }
    }

    const toTop = (m: Map<string, number>) =>
      Array.from(m.entries())
        .map(([diagnosis, count]) => ({diagnosis, count}))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);

    daily.avgStayDays = dailyStayCount > 0 ? Math.round((daily.totalStayDays / dailyStayCount) * 10) / 10 : null;
    monthly.avgStayDays =
      monthlyStayCount > 0 ? Math.round((monthly.totalStayDays / monthlyStayCount) * 10) / 10 : null;
    daily.topDiagnoses = toTop(dailyDx);
    monthly.topDiagnoses = toTop(monthlyDx);

    return {
      targetDate,
      targetMonth,
      volumeCount: docs.length,
      nextMonthlyOrderNumber: maxOrderInMonth + 1,
      nextConsultationOrderNumber: maxConsultOrderInMonth + 1,
      daily,
      monthly,
    };
  } catch (error) {
    sanitizeDbError('getRegistersSummary', error);
  }
}
