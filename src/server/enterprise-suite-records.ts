import crypto from 'node:crypto';
import JSZip from 'jszip';
import {desc, eq, inArray} from 'drizzle-orm';
import {db} from '../db/index.ts';
import {
  auditEvents,
  documentInstances,
  legalMatterItems,
  legalMatters,
  physicalCustodyEvents,
  physicalLocations,
  physicalRecords,
  retentionEventRules,
  tenants,
  vaultFiles,
} from '../db/schema.ts';
import {appendChainedAuditEvent, verifyAuditHashChain} from './audit-chain.ts';
import {getStoredObjectBuffer} from './object-storage.ts';

function makeCode(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

// ─── Physical Records Management (Locations, Boxes, Charts, Custody Log) ────
export async function listPhysicalLocations() {
  const [locs, recs] = await Promise.all([
    db.select().from(physicalLocations).orderBy(physicalLocations.code),
    db.select({locationId: physicalRecords.locationId, status: physicalRecords.status}).from(physicalRecords),
  ]);
  const counts = new Map<number, number>();
  for (const r of recs) {
    if (r.locationId && r.status !== 'DESTROYED') {
      counts.set(r.locationId, (counts.get(r.locationId) ?? 0) + 1);
    }
  }
  return locs.map((l) => ({
    ...l,
    usedCount: counts.get(l.id) ?? 0,
    createdAt: l.createdAt.toISOString(),
    updatedAt: l.updatedAt.toISOString(),
  }));
}

export async function createPhysicalLocation(input: {
  code: string;
  facility: string;
  room: string;
  aisle?: string;
  rackShelf?: string;
  storageType?: string;
  capacity?: number;
  notes?: string;
}) {
  const [created] = await db
    .insert(physicalLocations)
    .values({
      code: input.code.trim().toUpperCase(),
      facility: input.facility.trim(),
      room: input.room.trim(),
      aisle: (input.aisle ?? '').trim(),
      rackShelf: (input.rackShelf ?? '').trim(),
      storageType: (input.storageType || 'ONSITE_ARCHIVE').trim().toUpperCase(),
      capacity: Math.max(1, input.capacity ?? 100),
      notes: (input.notes ?? '').trim(),
    })
    .returning();
  return {...created!, createdAt: created!.createdAt.toISOString(), updatedAt: created!.updatedAt.toISOString()};
}

export async function listPhysicalRecords() {
  const [recs, locs] = await Promise.all([
    db.select().from(physicalRecords).orderBy(desc(physicalRecords.updatedAt)).limit(200),
    db.select().from(physicalLocations),
  ]);
  const locMap = new Map(locs.map((l) => [l.id, l]));
  return recs.map((r) => {
    const loc = r.locationId ? locMap.get(r.locationId) : undefined;
    return {
      ...r,
      locationCode: loc?.code ?? '',
      locationLabel: loc ? `${loc.facility} · ${loc.room}${loc.aisle ? ` · Aisle ${loc.aisle}` : ''}${loc.rackShelf ? ` · ${loc.rackShelf}` : ''}` : 'Unassigned',
      dueBackAt: r.dueBackAt?.toISOString() ?? null,
      retentionUntil: r.retentionUntil?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  });
}

export async function createPhysicalRecord(input: {
  title: string;
  recordType: string;
  patientMrn?: string;
  departmentCode: string;
  locationId?: number | null;
  retentionYears?: number;
  notes?: string;
  actorName: string;
  actorEmail: string;
}) {
  const barcode = makeCode('PHY');
  const retYears = Math.max(1, input.retentionYears ?? 7);
  const retentionUntil = new Date(Date.now() + retYears * 365.25 * 86400 * 1000);
  const [created] = await db
    .insert(physicalRecords)
    .values({
      barcode,
      title: input.title.trim(),
      recordType: input.recordType.trim().toUpperCase(),
      patientMrn: (input.patientMrn ?? '').trim().toUpperCase(),
      departmentCode: input.departmentCode.trim().toUpperCase(),
      locationId: input.locationId ?? null,
      status: 'IN_STORAGE',
      retentionUntil,
      notes: (input.notes ?? '').trim(),
      createdByEmail: input.actorEmail,
    })
    .returning();

  await db.insert(physicalCustodyEvents).values({
    physicalRecordId: created!.id,
    eventType: 'CREATED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    custodianName: 'HIM Archive',
    notes: `Barcoded ${barcode} entered into physical records register.`,
  });

  await appendChainedAuditEvent({
    action: 'PHYSICAL_RECORD_CREATED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {barcode, title: created!.title, departmentCode: created!.departmentCode},
  });

  return {
    ...created!,
    dueBackAt: null,
    retentionUntil: created!.retentionUntil?.toISOString() ?? null,
    createdAt: created!.createdAt.toISOString(),
    updatedAt: created!.updatedAt.toISOString(),
  };
}

export async function recordPhysicalCustodyAction(input: {
  recordId: number;
  action: 'CHECK_OUT' | 'CHECK_IN' | 'TRANSFER' | 'TOGGLE_HOLD';
  custodianName?: string;
  custodianEmail?: string;
  dueDays?: number;
  locationId?: number | null;
  notes?: string;
  actorName: string;
  actorEmail: string;
}) {
  const [rec] = await db
    .select()
    .from(physicalRecords)
    .where(eq(physicalRecords.id, input.recordId))
    .limit(1);
  if (!rec) throw new Error('Physical record not found.');

  if (input.action === 'CHECK_OUT') {
    const dueBackAt = new Date(Date.now() + Math.max(1, input.dueDays ?? 7) * 86400 * 1000);
    await db
      .update(physicalRecords)
      .set({
        status: 'CHECKED_OUT',
        checkedOutToName: (input.custodianName || input.actorName).trim(),
        checkedOutToEmail: (input.custodianEmail || input.actorEmail).trim().toLowerCase(),
        dueBackAt,
        updatedAt: new Date(),
      })
      .where(eq(physicalRecords.id, rec.id));
  } else if (input.action === 'CHECK_IN') {
    await db
      .update(physicalRecords)
      .set({
        status: 'IN_STORAGE',
        checkedOutToName: '',
        checkedOutToEmail: '',
        dueBackAt: null,
        locationId: input.locationId ?? rec.locationId,
        updatedAt: new Date(),
      })
      .where(eq(physicalRecords.id, rec.id));
  } else if (input.action === 'TRANSFER') {
    await db
      .update(physicalRecords)
      .set({
        locationId: input.locationId ?? rec.locationId,
        updatedAt: new Date(),
      })
      .where(eq(physicalRecords.id, rec.id));
  } else if (input.action === 'TOGGLE_HOLD') {
    await db
      .update(physicalRecords)
      .set({legalHold: !rec.legalHold, updatedAt: new Date()})
      .where(eq(physicalRecords.id, rec.id));
  }

  await db.insert(physicalCustodyEvents).values({
    physicalRecordId: rec.id,
    eventType: input.action === 'TOGGLE_HOLD' ? 'HOLD_CHANGED' : input.action,
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    custodianName: (input.custodianName || input.actorName).trim(),
    notes: (input.notes ?? '').trim(),
  });

  await appendChainedAuditEvent({
    action: `PHYSICAL_${input.action}`,
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {barcode: rec.barcode, custodian: input.custodianName || input.actorName},
  });

  const [updated] = await db
    .select()
    .from(physicalRecords)
    .where(eq(physicalRecords.id, rec.id))
    .limit(1);
  return {
    ...updated!,
    dueBackAt: updated!.dueBackAt?.toISOString() ?? null,
    retentionUntil: updated!.retentionUntil?.toISOString() ?? null,
    createdAt: updated!.createdAt.toISOString(),
    updatedAt: updated!.updatedAt.toISOString(),
  };
}

export async function listPhysicalCustodyEvents(recordId: number) {
  const rows = await db
    .select()
    .from(physicalCustodyEvents)
    .where(eq(physicalCustodyEvents.physicalRecordId, recordId))
    .orderBy(desc(physicalCustodyEvents.createdAt));
  return rows.map((r) => ({...r, createdAt: r.createdAt.toISOString()}));
}

// ─── Event-Based Retention Rules ────────────────────────────────────────────
export async function listRetentionEventRules() {
  const rows = await db.select().from(retentionEventRules).orderBy(desc(retentionEventRules.createdAt));
  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function createRetentionEventRule(input: {
  name: string;
  departmentCode?: string;
  recordCategory?: string;
  triggerEvent: string;
  yearsAfterEvent: number;
  dispositionAction?: string;
  authorityCitation?: string;
  actorEmail: string;
  actorName: string;
}) {
  const code = makeCode('RET');
  const [created] = await db
    .insert(retentionEventRules)
    .values({
      code,
      name: input.name.trim(),
      departmentCode: (input.departmentCode || 'ALL').trim().toUpperCase(),
      recordCategory: (input.recordCategory || 'ALL').trim().toUpperCase(),
      triggerEvent: input.triggerEvent.trim().toUpperCase(),
      yearsAfterEvent: Math.max(1, Math.min(100, input.yearsAfterEvent)),
      dispositionAction: (input.dispositionAction || 'FOUR_EYES_REVIEW').trim().toUpperCase(),
      authorityCitation: (input.authorityCitation ?? '').trim(),
      createdByEmail: input.actorEmail,
    })
    .returning();
  await appendChainedAuditEvent({
    action: 'RETENTION_EVENT_RULE_CREATED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {code, triggerEvent: created!.triggerEvent, yearsAfterEvent: created!.yearsAfterEvent},
  });
  return {...created!, createdAt: created!.createdAt.toISOString(), updatedAt: created!.updatedAt.toISOString()};
}

export function calculateEventRetentionDate(eventDateIso: string, yearsAfterEvent: number) {
  const base = new Date(eventDateIso);
  if (Number.isNaN(base.getTime())) throw new Error('Invalid event date.');
  const target = new Date(base);
  target.setFullYear(target.getFullYear() + Math.max(1, Math.min(100, yearsAfterEvent)));
  return {
    eventDate: base.toISOString().slice(0, 10),
    yearsAfterEvent,
    eligibleForDispositionAt: target.toISOString().slice(0, 10),
    isEligibleNow: target.getTime() <= Date.now(),
  };
}

// ─── Legal Matters & eDiscovery Workspaces ──────────────────────────────────
export async function listLegalMatters() {
  const [matters, items] = await Promise.all([
    db.select().from(legalMatters).orderBy(desc(legalMatters.createdAt)),
    db.select().from(legalMatterItems),
  ]);
  const byMatter = new Map<number, typeof items>();
  for (const item of items) {
    const list = byMatter.get(item.matterId) ?? [];
    list.push(item);
    byMatter.set(item.matterId, list);
  }
  return matters.map((m) => ({
    ...m,
    items: (byMatter.get(m.id) ?? []).map((i) => ({...i, createdAt: i.createdAt.toISOString()})),
    closedAt: m.closedAt?.toISOString() ?? null,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  }));
}

export async function createLegalMatter(input: {
  title: string;
  docketNumber?: string;
  leadCounsel?: string;
  custodians?: string[];
  description?: string;
  actorName: string;
  actorEmail: string;
}) {
  const matterCode = makeCode('MAT');
  const [created] = await db
    .insert(legalMatters)
    .values({
      matterCode,
      docketNumber: (input.docketNumber ?? '').trim(),
      title: input.title.trim(),
      leadCounsel: (input.leadCounsel ?? '').trim(),
      custodiansJson: (input.custodians ?? []).map((c) => c.trim()).filter(Boolean),
      description: (input.description ?? '').trim(),
      status: 'OPEN_HOLD',
      openedByEmail: input.actorEmail,
    })
    .returning();
  await appendChainedAuditEvent({
    action: 'LEGAL_MATTER_OPENED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {matterCode, docketNumber: created!.docketNumber, title: created!.title},
  });
  return {
    ...created!,
    items: [],
    closedAt: null,
    createdAt: created!.createdAt.toISOString(),
    updatedAt: created!.updatedAt.toISOString(),
  };
}

export async function attachItemToLegalMatter(input: {
  matterId: number;
  targetType: 'DOCUMENT' | 'VAULT_FILE' | 'PHYSICAL_RECORD';
  targetId: number;
  actorName: string;
  actorEmail: string;
}) {
  const [matter] = await db
    .select()
    .from(legalMatters)
    .where(eq(legalMatters.id, input.matterId))
    .limit(1);
  if (!matter) throw new Error('Legal matter not found.');

  let targetUid = '';
  let targetTitle = '';
  const holdReason = `Legal Matter ${matter.matterCode}${matter.docketNumber ? ` (${matter.docketNumber})` : ''}: ${matter.title}`;

  if (input.targetType === 'DOCUMENT') {
    const [doc] = await db.select().from(documentInstances).where(eq(documentInstances.id, input.targetId)).limit(1);
    if (!doc) throw new Error('Document not found.');
    targetUid = doc.uid;
    targetTitle = doc.title;
    await db
      .update(documentInstances)
      .set({legalHold: true, legalHoldReason: holdReason, updatedAt: new Date()})
      .where(eq(documentInstances.id, doc.id));
  } else if (input.targetType === 'VAULT_FILE') {
    const [vf] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, input.targetId)).limit(1);
    if (!vf) throw new Error('Vault file not found.');
    targetUid = vf.uid;
    targetTitle = vf.title;
    await db
      .update(vaultFiles)
      .set({legalHold: true, legalHoldReason: holdReason, updatedAt: new Date()})
      .where(eq(vaultFiles.id, vf.id));
  } else {
    const [pr] = await db.select().from(physicalRecords).where(eq(physicalRecords.id, input.targetId)).limit(1);
    if (!pr) throw new Error('Physical record not found.');
    targetUid = pr.barcode;
    targetTitle = pr.title;
    await db
      .update(physicalRecords)
      .set({legalHold: true, updatedAt: new Date()})
      .where(eq(physicalRecords.id, pr.id));
  }

  await db
    .insert(legalMatterItems)
    .values({
      matterId: matter.id,
      targetType: input.targetType,
      targetId: input.targetId,
      targetUid,
      targetTitle,
      addedByEmail: input.actorEmail,
    })
    .onConflictDoNothing();

  await appendChainedAuditEvent({
    action: 'LEGAL_MATTER_HOLD_ATTACHED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {matterCode: matter.matterCode, targetType: input.targetType, targetUid},
  });

  return {matterCode: matter.matterCode, targetUid, targetTitle, legalHoldApplied: true};
}

export async function exportLegalMatterDiscoveryZip(matterId: number, actorName: string, actorEmail: string) {
  const [matter] = await db.select().from(legalMatters).where(eq(legalMatters.id, matterId)).limit(1);
  if (!matter) throw new Error('Legal matter not found.');
  const items = await db.select().from(legalMatterItems).where(eq(legalMatterItems.matterId, matterId));

  const zip = new JSZip();
  const csvRows = ['ItemType,UID,Title,Department,SHA256,LegalHold'];
  const metadataList: unknown[] = [];

  for (const item of items) {
    if (item.targetType === 'DOCUMENT') {
      const [doc] = await db.select().from(documentInstances).where(eq(documentInstances.id, item.targetId)).limit(1);
      if (!doc) continue;
      const jsonStr = JSON.stringify(doc, null, 2);
      const hash = crypto.createHash('sha256').update(jsonStr).digest('hex');
      zip.file(`natives/DOC_${doc.uid}.json`, jsonStr);
      csvRows.push(`DOCUMENT,"${doc.uid}","${doc.title.replace(/"/g, '""')}","${doc.departmentCode}","${hash}",true`);
      metadataList.push({type: 'DOCUMENT', uid: doc.uid, title: doc.title, sha256: hash, mrn: doc.patientMrn});
    } else if (item.targetType === 'VAULT_FILE') {
      const [vf] = await db.select().from(vaultFiles).where(eq(vaultFiles.id, item.targetId)).limit(1);
      if (!vf) continue;
      const bytes = await getStoredObjectBuffer({
        storageDriver: vf.storageDriver,
        storageKey: vf.storageKey,
        fallbackBase64: vf.fileDataBase64,
      });
      if (bytes) {
        const safeName = vf.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
        zip.file(`natives/VLT_${vf.uid}_${safeName}`, bytes);
      }
      csvRows.push(`VAULT_FILE,"${vf.uid}","${vf.title.replace(/"/g, '""')}","${vf.departmentCode}","${vf.sha256Hash}",true`);
      metadataList.push({type: 'VAULT_FILE', uid: vf.uid, title: vf.title, sha256: vf.sha256Hash, mrn: vf.patientMrn});
    } else {
      csvRows.push(`PHYSICAL_RECORD,"${item.targetUid}","${item.targetTitle.replace(/"/g, '""')}","HIM","PHYSICAL_CUSTODY",true`);
      metadataList.push({type: 'PHYSICAL_RECORD', barcode: item.targetUid, title: item.targetTitle});
    }
  }

  zip.file('loadfile/manifest.csv', csvRows.join('\n'));
  zip.file(
    'loadfile/ediscovery_metadata.json',
    JSON.stringify(
      {
        matterCode: matter.matterCode,
        docketNumber: matter.docketNumber,
        title: matter.title,
        leadCounsel: matter.leadCounsel,
        custodians: matter.custodiansJson,
        exportedAt: new Date().toISOString(),
        exportedBy: actorEmail,
        itemCount: metadataList.length,
        items: metadataList,
      },
      null,
      2,
    ),
  );

  await db
    .update(legalMatters)
    .set({status: 'DISCOVERY_EXPORTED', updatedAt: new Date()})
    .where(eq(legalMatters.id, matterId));

  await appendChainedAuditEvent({
    action: 'EDISCOVERY_BUNDLE_EXPORTED',
    actorName,
    actorEmail,
    details: {matterCode: matter.matterCode, itemCount: metadataList.length},
  });

  const buffer = await zip.generateAsync({type: 'nodebuffer'});
  return {fileName: `${matter.matterCode}_eDiscovery_LoadFile.zip`, buffer};
}

// ─── Multi-Tenancy Registry & Compliance Backup Manifest ────────────────────
export async function listTenants() {
  const rows = await db.select().from(tenants).orderBy(desc(tenants.isPrimary), tenants.name);
  if (rows.length === 0) {
    const [primary] = await db
      .insert(tenants)
      .values({
        slug: 'opes-primary',
        name: 'OPES CDMS — Primary Campus',
        region: 'primary',
        kmsKeyFingerprint: crypto.createHash('sha256').update('opes-kms-primary').digest('hex').slice(0, 24).toUpperCase(),
        storageBucket: process.env['DMS_S3_BUCKET'] || 'local-vault',
        retentionDefaultYears: 7,
        complianceProfile: 'HIPAA_ISO15489_DOD5015',
        isPrimary: true,
        isActive: true,
      })
      .returning();
    return [{...primary!, createdAt: primary!.createdAt.toISOString(), updatedAt: primary!.updatedAt.toISOString()}];
  }
  return rows.map((r) => ({...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString()}));
}

export async function createTenant(input: {
  slug: string;
  name: string;
  region?: string;
  retentionDefaultYears?: number;
  complianceProfile?: string;
  actorName: string;
  actorEmail: string;
}) {
  const cleanSlug = input.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
  const kmsKeyFingerprint = crypto
    .createHash('sha256')
    .update(`${cleanSlug}|${Date.now()}|${crypto.randomBytes(8).toString('hex')}`)
    .digest('hex')
    .slice(0, 24)
    .toUpperCase();
  const [created] = await db
    .insert(tenants)
    .values({
      slug: cleanSlug,
      name: input.name.trim(),
      region: (input.region || 'primary').trim(),
      kmsKeyFingerprint,
      storageBucket: `tenant-${cleanSlug}-vault`,
      retentionDefaultYears: Math.max(1, input.retentionDefaultYears ?? 7),
      complianceProfile: (input.complianceProfile || 'HIPAA_ISO15489').trim().toUpperCase(),
      isPrimary: false,
      isActive: true,
    })
    .returning();
  await appendChainedAuditEvent({
    action: 'TENANT_PROVISIONED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {slug: cleanSlug, name: created!.name, kmsKeyFingerprint},
  });
  return {...created!, createdAt: created!.createdAt.toISOString(), updatedAt: created!.updatedAt.toISOString()};
}

export async function buildComplianceReadinessSnapshot() {
  const [tenantList, chain, physList, retList, mattersList, auditRows] = await Promise.all([
    listTenants(),
    verifyAuditHashChain(),
    db.select({id: physicalRecords.id, status: physicalRecords.status, legalHold: physicalRecords.legalHold}).from(physicalRecords),
    db.select({id: retentionEventRules.id}).from(retentionEventRules),
    db.select({id: legalMatters.id, status: legalMatters.status}).from(legalMatters),
    db.select({id: auditEvents.id}).from(auditEvents),
  ]);
  const [docCountRows, vaultCountRows] = await Promise.all([
    db.select({id: documentInstances.id}).from(documentInstances),
    db.select({id: vaultFiles.id}).from(vaultFiles),
  ]);
  const heldVaultIds = await db
    .select({id: vaultFiles.id})
    .from(vaultFiles)
    .where(eq(vaultFiles.legalHold, true));

  return {
    generatedAt: new Date().toISOString(),
    standardsAlignment: ['HIPAA Security Rule Controls', 'ISO 15489 Records Management', 'DoD 5015.2 Hold/Disposition Model', 'RFC 6238 TOTP MFA', 'SCIM 2.0 Provisioning', 'RFC 3161 Timestamp Ready'],
    auditChain: chain,
    inventory: {
      tenants: tenantList.length,
      documents: docCountRows.length,
      vaultFiles: vaultCountRows.length,
      vaultLegalHolds: heldVaultIds.length,
      physicalRecords: physList.length,
      physicalCheckedOut: physList.filter((p) => p.status === 'CHECKED_OUT').length,
      retentionEventRules: retList.length,
      openLegalMatters: mattersList.filter((m) => m.status !== 'CLOSED').length,
      auditEventsTotal: auditRows.length,
    },
    tenants: tenantList.map((t) => ({slug: t.slug, name: t.name, region: t.region, kmsKeyFingerprint: t.kmsKeyFingerprint, complianceProfile: t.complianceProfile})),
    storageLockMode: process.env['DMS_S3_OBJECT_LOCK_MODE'] || 'LOCAL_APPEND_ONLY',
  };
}

export async function closeLegalMatter(matterId: number, actorName: string, actorEmail: string) {
  const [matter] = await db.select().from(legalMatters).where(eq(legalMatters.id, matterId)).limit(1);
  if (!matter) throw new Error('Legal matter not found.');
  const items = await db.select().from(legalMatterItems).where(eq(legalMatterItems.matterId, matterId));
  const docIds = items.filter((i) => i.targetType === 'DOCUMENT').map((i) => i.targetId);
  const vaultIds = items.filter((i) => i.targetType === 'VAULT_FILE').map((i) => i.targetId);
  const physIds = items.filter((i) => i.targetType === 'PHYSICAL_RECORD').map((i) => i.targetId);
  if (docIds.length > 0) {
    await db.update(documentInstances).set({legalHold: false, legalHoldReason: '', updatedAt: new Date()}).where(inArray(documentInstances.id, docIds));
  }
  if (vaultIds.length > 0) {
    await db.update(vaultFiles).set({legalHold: false, legalHoldReason: '', updatedAt: new Date()}).where(inArray(vaultFiles.id, vaultIds));
  }
  if (physIds.length > 0) {
    await db.update(physicalRecords).set({legalHold: false, updatedAt: new Date()}).where(inArray(physicalRecords.id, physIds));
  }
  const [updated] = await db
    .update(legalMatters)
    .set({status: 'CLOSED', closedAt: new Date(), updatedAt: new Date()})
    .where(eq(legalMatters.id, matterId))
    .returning();
  await appendChainedAuditEvent({
    action: 'LEGAL_MATTER_CLOSED',
    actorName,
    actorEmail,
    details: {matterCode: matter.matterCode, releasedItems: items.length},
  });
  return {
    ...updated!,
    closedAt: updated!.closedAt?.toISOString() ?? null,
    createdAt: updated!.createdAt.toISOString(),
    updatedAt: updated!.updatedAt.toISOString(),
  };
}
