/**
 * @module expo-app/src/lib/lanPeerClient
 *
 * Local-Network (LAN) Offline Collaboration Client for the OPES CDMS Mobile App.
 * Connects directly over hospital Wi-Fi to any paired OPES CDMS Desktop workstation
 * running the LAN Peer Hub (default port 47821) when internet is unavailable.
 *
 * Security model:
 * - Requires the 6-digit hospital pairing code generated during onboarding.
 * - Uses timestamped nonce + HMAC-SHA256 signature headers on every PHI sync call.
 * - Stores paired peer credentials in `expo-secure-store` (never plain AsyncStorage).
 */
import * as SecureStore from 'expo-secure-store';

const LAN_PEER_STORE_KEY = 'opes_lan_peer_config_v1';

export interface PairedLanPeer {
  nodeId: string;
  hospitalName: string;
  address: string;
  syncPort: number;
  clusterKey: string;
  pairedAt: string;
}

export interface LanPingResponse {
  ok: boolean;
  nodeId: string;
  deviceName: string;
  hospitalName: string;
  campusHash: string;
  pairingRequired: boolean;
  syncPort: number;
}

export interface LanSyncDocument {
  uid: string;
  templateCode: string;
  title: string;
  departmentCode?: string;
  patientName?: string;
  patientMrn?: string;
  status?: string;
  formData: Record<string, unknown>;
  versionNumber?: number;
  updatedAt: string;
}

export async function loadPairedLanPeer(): Promise<PairedLanPeer | null> {
  try {
    const raw = await SecureStore.getItemAsync(LAN_PEER_STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PairedLanPeer;
    if (!parsed?.address || !parsed?.clusterKey) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function savePairedLanPeer(peer: PairedLanPeer): Promise<void> {
  await SecureStore.setItemAsync(LAN_PEER_STORE_KEY, JSON.stringify(peer));
}

export async function clearPairedLanPeer(): Promise<void> {
  await SecureStore.deleteItemAsync(LAN_PEER_STORE_KEY);
}

/** Validates a private/LAN IPv4 or `.local` hostname to avoid accidental public relays. */
export function isValidLanHost(host: string): boolean {
  const clean = host.trim();
  if (!clean) return false;
  if (/\.local$/i.test(clean)) return true;
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)\d{1,3}\.\d{1,3}$/.test(clean)) return true;
  return clean === 'localhost' || clean === '127.0.0.1';
}

export async function pingDesktopLanHub(
  address: string,
  syncPort = 47821,
): Promise<LanPingResponse> {
  const cleanHost = address.trim();
  if (!isValidLanHost(cleanHost)) {
    throw new Error('Enter a local hospital Wi-Fi IP address (e.g. 192.168.1.24) or .local hostname.');
  }
  const res = await fetch(`http://${cleanHost}:${syncPort}/lan/ping`, {method: 'GET'});
  if (!res.ok) {
    throw new Error(`No OPES Desktop Hub responded at ${cleanHost}:${syncPort}.`);
  }
  return (await res.json()) as LanPingResponse;
}

export async function pairMobileWithDesktopHub(input: {
  address: string;
  syncPort?: number;
  pairingCode: string;
  deviceName?: string;
}): Promise<PairedLanPeer> {
  const cleanHost = input.address.trim();
  const syncPort = input.syncPort ?? 47821;
  if (!isValidLanHost(cleanHost)) {
    throw new Error('Pairing is restricted to local hospital Wi-Fi/LAN addresses.');
  }
  const res = await fetch(`http://${cleanHost}:${syncPort}/lan/pair`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      pairingCode: input.pairingCode.trim(),
      deviceName: input.deviceName || 'OPES Mobile App',
      deviceType: 'mobile',
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    paired?: boolean;
    nodeId?: string;
    hospitalName?: string;
    clusterKey?: string;
    error?: string;
  };
  if (!res.ok || !data.paired || !data.clusterKey) {
    throw new Error(data.error || 'Invalid pairing code or desktop rejected pairing.');
  }
  const peer: PairedLanPeer = {
    nodeId: data.nodeId || 'DESKTOP-HUB',
    hospitalName: data.hospitalName || 'Hospital Desktop Hub',
    address: cleanHost,
    syncPort,
    clusterKey: data.clusterKey,
    pairedAt: new Date().toISOString(),
  };
  await savePairedLanPeer(peer);
  return peer;
}

/**
 * Generates an HMAC-SHA256 request signature using WebCrypto (`SubtleCrypto`)
 * when available in the runtime, so the mobile app carries zero extra native deps.
 */
async function signLanPayload(secret: string, payload: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('WebCrypto subtle API unavailable in this JS runtime; enable Hermes/Expo crypto.');
  }
  const enc = new TextEncoder();
  const key = await subtle.importKey(
    'raw',
    enc.encode(secret),
    {name: 'HMAC', hash: 'SHA-256'},
    false,
    ['sign'],
  );
  const sig = await subtle.sign('HMAC', key, enc.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function randomNonceHex(): string {
  const bytes = new Uint8Array(12);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function syncMobileWithDesktopLanHub(input: {
  peer: PairedLanPeer;
  documents: LanSyncDocument[];
  since?: string;
}): Promise<{
  pushedAccepted: number;
  pushedConflicts: number;
  pulledDocuments: LanSyncDocument[];
  serverTime: string;
}> {
  const base = `http://${input.peer.address}:${input.peer.syncPort}`;
  const signedRequest = async (method: 'GET' | 'POST', urlPath: string, bodyObj?: unknown) => {
    const rawBody = bodyObj ? JSON.stringify(bodyObj) : '';
    const ts = String(Date.now());
    const nonce = randomNonceHex();
    const sig = await signLanPayload(
      input.peer.clusterKey,
      `${ts}.${nonce}.${method}.${urlPath}.${rawBody}`,
    );
    const res = await fetch(`${base}${urlPath}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-OPES-LAN-TS': ts,
        'X-OPES-LAN-NONCE': nonce,
        'X-OPES-LAN-SIG': sig,
      },
      body: method === 'POST' ? rawBody : undefined,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(String(data['error'] || `LAN sync failed (HTTP ${res.status}).`));
    }
    return data;
  };

  let pushedAccepted = 0;
  let pushedConflicts = 0;
  if (input.documents.length > 0) {
    const pushRes = (await signedRequest('POST', '/lan/sync/push', {
      nodeId: 'opes-mobile-app',
      documents: input.documents,
    })) as {accepted?: unknown[]; conflicts?: unknown[]};
    pushedAccepted = Array.isArray(pushRes.accepted) ? pushRes.accepted.length : 0;
    pushedConflicts = Array.isArray(pushRes.conflicts) ? pushRes.conflicts.length : 0;
  }

  const pullPath = input.since
    ? `/lan/sync/pull?since=${encodeURIComponent(input.since)}`
    : '/lan/sync/pull';
  const pullRes = (await signedRequest('GET', pullPath)) as {
    documents?: LanSyncDocument[];
    serverTime?: string;
  };

  return {
    pushedAccepted,
    pushedConflicts,
    pulledDocuments: Array.isArray(pullRes.documents) ? pullRes.documents : [],
    serverTime: pullRes.serverTime || new Date().toISOString(),
  };
}
