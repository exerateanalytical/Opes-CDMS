/**
 * HTTPS delta sync client for OPES CDMS Desktop.
 * Synchronizes local offline SQLite records with https://opescdms.com
 * (or any custom self-hosted endpoint configured in config.json).
 */
async function performAccountSync({syncEndpoint, bearerToken, localDb}) {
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
        deviceId: 'opes-desktop-v1',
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
  }

  // 2. Pull remote updates since last sync cursor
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
  if (pullData.serverTime) {
    localDb.setMeta('last_sync_at', pullData.serverTime);
  }
  localDb.appendAudit('ACCOUNT_SYNC_COMPLETED', 'desktop-user', {
    endpoint: baseUrl,
    pushed: (pushResult.accepted || []).length,
    conflicts: (pushResult.conflicts || []).length,
    pulledDocs: (pullData.documents || []).length,
  });

  return {
    syncEndpoint: baseUrl,
    serverTime: pullData.serverTime || new Date().toISOString(),
    pushedCount: (pushResult.accepted || []).length,
    conflictCount: (pushResult.conflicts || []).length,
    conflicts: pushResult.conflicts || [],
    pulledDocumentCount: (pullData.documents || []).length,
    pulledTemplateCount: (pullData.templates || []).length,
  };
}

module.exports = {performAccountSync};
