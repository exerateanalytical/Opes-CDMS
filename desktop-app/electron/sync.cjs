/**
 * HTTPS delta sync client for OPES CDMS Desktop.
 * Synchronizes local offline SQLite records bidirectionally with https://opescdms.com
 * (or any custom HTTPS endpoint configured by the hospital).
 */
async function performAccountSync({syncEndpoint, bearerToken, localDb, deviceId}) {
  const baseUrl = String(syncEndpoint || 'https://opescdms.com').replace(/\/+$/, '');
  if (!/^https:\/\//i.test(baseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(baseUrl)) {
    throw new Error('Sync endpoint must use HTTPS (or localhost for local development).');
  }
  if (!bearerToken) {
    throw new Error('Sign in to your opescdms.com account before syncing.');
  }

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${bearerToken}`,
  };

  // 1. Push pending offline documents
  const pending = localDb.getPendingSyncDocuments();
  let pushResult = {accepted: [], conflicts: []};
  if (pending.length > 0) {
    const pushRes = await fetch(`${baseUrl}/api/v1/desktop/sync/push`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        deviceId: deviceId || 'opes-desktop-v1',
        documents: pending,
      }),
    });
    if (!pushRes.ok) {
      const errBody = await pushRes.json().catch(() => ({}));
      throw new Error(errBody.error || `Sync push failed (HTTP ${pushRes.status}).`);
    }
    pushResult = await pushRes.json();
    if (Array.isArray(pushResult.accepted) && pushResult.accepted.length > 0) {
      localDb.markDocumentsSynced(pushResult.accepted);
    }
    if (
      Array.isArray(pushResult.conflicts) &&
      pushResult.conflicts.length > 0 &&
      typeof localDb.markDocumentsConflict === 'function'
    ) {
      localDb.markDocumentsConflict(pushResult.conflicts);
    }
  }

  // 2. Pull remote updates since last sync cursor and persist into local SQLite
  const lastSyncAt = localDb.getMeta('last_sync_at') || '';
  const pullUrl = lastSyncAt
    ? `${baseUrl}/api/v1/desktop/sync/pull?since=${encodeURIComponent(lastSyncAt)}`
    : `${baseUrl}/api/v1/desktop/sync/pull`;
  const pullRes = await fetch(pullUrl, {method: 'GET', headers});
  if (!pullRes.ok) {
    const errBody = await pullRes.json().catch(() => ({}));
    throw new Error(errBody.error || `Sync pull failed (HTTP ${pullRes.status}).`);
  }
  const pullData = await pullRes.json();

  let pulledApplied = {accepted: [], conflicts: []};
  if (Array.isArray(pullData.documents) && pullData.documents.length > 0) {
    pulledApplied = localDb.applyRemotePeerDocuments(pullData.documents, 'SYNCED');
  }

  let appliedTemplateCount = 0;
  if (Array.isArray(pullData.templates) && pullData.templates.length > 0) {
    const fullTemplates = pullData.templates.filter(
      (t) => t && t.code && t.schemaJson && typeof t.schemaJson === 'object',
    );
    if (fullTemplates.length > 0 && typeof localDb.upsertCatalogDelta === 'function') {
      const deltaRes = localDb.upsertCatalogDelta([], fullTemplates);
      appliedTemplateCount = deltaRes.templates || fullTemplates.length;
    } else {
      appliedTemplateCount = pullData.templates.length;
    }
  }

  const sharedPulledCount = Array.isArray(pullData.documents)
    ? pullData.documents.filter((d) => d && d.isSharedWithMe).length
    : 0;

  if (pullData.serverTime) {
    localDb.setMeta('last_sync_at', pullData.serverTime);
  }
  localDb.appendAudit('ACCOUNT_SYNC_COMPLETED', 'desktop-user', {
    endpoint: baseUrl,
    pushed: (pushResult.accepted || []).length,
    pushConflicts: (pushResult.conflicts || []).length,
    pulledDocs: pulledApplied.accepted.length,
    sharedPulled: sharedPulledCount,
    pulledTemplates: appliedTemplateCount,
    pullConflicts: pulledApplied.conflicts.length,
  });

  return {
    syncEndpoint: baseUrl,
    serverTime: pullData.serverTime || new Date().toISOString(),
    pushedCount: (pushResult.accepted || []).length,
    conflictCount: (pushResult.conflicts || []).length + pulledApplied.conflicts.length,
    conflicts: [...(pushResult.conflicts || []), ...pulledApplied.conflicts],
    pulledDocumentCount: pulledApplied.accepted.length,
    sharedPulledCount,
    pulledTemplateCount: appliedTemplateCount,
  };
}

// Pure CDMS only — clinical operations sync (Patients, Shifts, Pharmacy, Lab) belongs in desktop-emr-app/ per ADR-007.
module.exports = {performAccountSync};
