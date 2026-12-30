import type {Server as HttpServer} from 'node:http';
import {eq} from 'drizzle-orm';
import {WebSocket, WebSocketServer} from 'ws';
import {db} from '../db/index.ts';
import {documentInstances, opsSettings, users} from '../db/schema.ts';
import {verifyBearerToken} from '../middleware/auth.ts';
import {canAccessSensitiveDept} from '../shared/permissions.ts';
import type {CollaboratorPresence} from '../shared/types.ts';

import {checkResourceAclAccess} from './enterprise-dms-repository.ts';

interface RoomMember {
  socket: WebSocket;
  presence: CollaboratorPresence;
  email: string;
  canEdit: boolean;
}

const MAX_WS_PAYLOAD_BYTES = 512 * 1024; // 512 KB
const AUTH_TIMEOUT_MS = 15_000;
const HEARTBEAT_INTERVAL_MS = 30_000;
const ROOM_ID_PATTERN = /^doc:(\d+)$/;

const PRESENCE_COLORS = [
  '#0F2942',
  '#1D6B6F',
  '#2E5FA8',
  '#6B4C8A',
  '#9A5B13',
  '#9B2C3E',
];

const rooms = new Map<string, Map<string, RoomMember>>();
const alertSubscribers = new Set<WebSocket>();

export function broadcastRealtimeAlert(alert: {
  kind: string;
  title: string;
  subtitle: string;
  documentId?: number | null;
}) {
  if (alertSubscribers.size === 0) return;
  const payload = JSON.stringify({
    type: 'alert:push',
    alert: {
      ...alert,
      createdAt: new Date().toISOString(),
    },
  });
  for (const sock of alertSubscribers) {
    if (sock.readyState === WebSocket.OPEN) {
      sock.send(payload);
    } else {
      alertSubscribers.delete(sock);
    }
  }
}

function getRoom(roomId: string): Map<string, RoomMember> {
  let room = rooms.get(roomId);
  if (!room) {
    room = new Map();
    rooms.set(roomId, room);
  }
  return room;
}

function broadcastPresence(roomId: string) {
  const room = rooms.get(roomId);
  if (!room) return;
  const members = Array.from(room.values()).map((member) => member.presence);
  const payload = JSON.stringify({type: 'presence:state', roomId, members});
  for (const member of room.values()) {
    if (member.socket.readyState === WebSocket.OPEN) {
      member.socket.send(payload);
    }
  }
}

export function broadcastToDocument(
  documentId: number | string,
  event: Record<string, unknown>,
  excludeClientId?: string,
) {
  const roomId = `doc:${documentId}`;
  const room = rooms.get(roomId);
  if (!room) return;
  const payload = JSON.stringify(event);
  for (const [clientId, member] of room.entries()) {
    if (excludeClientId && clientId === excludeClientId) continue;
    if (member.socket.readyState === WebSocket.OPEN) {
      member.socket.send(payload);
    }
  }
}

export function attachCollaborationServer(httpServer: HttpServer) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });

  const aliveSockets = new WeakMap<WebSocket, boolean>();

  const heartbeatTimer = setInterval(() => {
    for (const client of wss.clients) {
      if (aliveSockets.get(client) === false) {
        client.terminate();
        continue;
      }
      aliveSockets.set(client, false);
      if (client.readyState === WebSocket.OPEN) {
        client.ping();
      }
    }
  }, HEARTBEAT_INTERVAL_MS);
  heartbeatTimer.unref();

  wss.on('close', () => {
    clearInterval(heartbeatTimer);
    rooms.clear();
    alertSubscribers.clear();
  });

  httpServer.on('upgrade', (request, socket, head) => {
    const rawUrl = request.url ?? '';
    let pathname = '';
    try {
      pathname = new URL(rawUrl, 'http://localhost').pathname;
    } catch {
      return;
    }
    if (pathname !== '/ws/collab') {
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (socket) => {
    let activeRoomId: string | null = null;
    let activeDocumentId: number | null = null;
    let activeClientId: string | null = null;
    let authenticatedUid: string | null = null;

    aliveSockets.set(socket, true);
    socket.on('pong', () => {
      aliveSockets.set(socket, true);
    });

    const authTimeout = setTimeout(() => {
      if (!authenticatedUid && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({type: 'auth:error', error: 'Authentication timeout'}));
        socket.close(4001, 'Authentication timeout');
      }
    }, AUTH_TIMEOUT_MS);
    authTimeout.unref();

    const leaveCurrentRoom = () => {
      if (!activeRoomId || !activeClientId) return;
      const room = rooms.get(activeRoomId);
      if (room) {
        room.delete(activeClientId);
        if (room.size === 0) {
          rooms.delete(activeRoomId);
        } else {
          broadcastPresence(activeRoomId);
        }
      }
      activeRoomId = null;
      activeDocumentId = null;
      activeClientId = null;
    };

    socket.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg['type'] ?? '');

      if (type === 'alerts:subscribe') {
        const token = typeof msg['token'] === 'string' ? msg['token'].trim() : '';
        if (!token) return;
        void (async () => {
          try {
            const {user: decoded} = await verifyBearerToken(token);
            if (!decoded || socket.readyState !== WebSocket.OPEN) return;
            clearTimeout(authTimeout);
            authenticatedUid = decoded.uid;
            alertSubscribers.add(socket);
            socket.send(JSON.stringify({type: 'alerts:subscribed'}));
          } catch {
            // Ignore invalid alert subscription tokens
          }
        })();
        return;
      }

      if (type === 'room:join') {
        const roomId = String(msg['roomId'] ?? '').trim();
        const clientId = String(msg['clientId'] ?? '').trim().slice(0, 80);
        const token = typeof msg['token'] === 'string' ? msg['token'].trim() : '';
        const fallbackName = String(msg['name'] ?? 'Clinician').slice(0, 80);
        const roomMatch = ROOM_ID_PATTERN.exec(roomId);
        const documentId = roomMatch ? Number(roomMatch[1]) : NaN;

        if (!roomMatch || !Number.isInteger(documentId) || documentId <= 0 || !clientId || !token) {
          socket.send(JSON.stringify({type: 'auth:error', error: 'Valid roomId and authentication token required'}));
          socket.close(4001, 'Unauthorized');
          return;
        }

        void (async () => {
          try {
            const {user: decoded} = await verifyBearerToken(token);
            if (!decoded) {
              if (socket.readyState === WebSocket.OPEN) {
                socket.send(JSON.stringify({type: 'auth:error', error: 'Invalid or expired authentication token'}));
                socket.close(4001, 'Unauthorized');
              }
              return;
            }
            if (socket.readyState !== WebSocket.OPEN) return;

            const [[doc], [dbUser], [opsRow]] = await Promise.all([
              db
                .select({
                  id: documentInstances.id,
                  departmentCode: documentInstances.departmentCode,
                  authorEmail: documentInstances.authorEmail,
                  versionNumber: documentInstances.versionNumber,
                  contentHash: documentInstances.contentHash,
                  status: documentInstances.status,
                  updatedAt: documentInstances.updatedAt,
                })
                .from(documentInstances)
                .where(eq(documentInstances.id, documentId))
                .limit(1),
              db
                .select({
                  role: users.role,
                  email: users.email,
                  displayName: users.displayName,
                })
                .from(users)
                .where(eq(users.uid, decoded.uid))
                .limit(1),
              db
                .select({restrictHrFinance: opsSettings.restrictHrFinance})
                .from(opsSettings)
                .where(eq(opsSettings.slug, 'default'))
                .limit(1),
            ]);

            if (socket.readyState !== WebSocket.OPEN) return;

            if (!doc) {
              socket.send(JSON.stringify({type: 'auth:error', error: 'Document not found'}));
              socket.close(4004, 'Not found');
              return;
            }

            const tokenRole = typeof decoded['role'] === 'string' ? decoded['role'] : undefined;
            const viewerRole = dbUser?.role || tokenRole || 'CLINICIAN';
            const viewerEmail = (dbUser?.email || decoded.email || '').toLowerCase();
            const restrictHrFin = opsRow?.restrictHrFinance ?? true;
            const isAuthor = Boolean(
              doc.authorEmail && viewerEmail && doc.authorEmail.toLowerCase() === viewerEmail,
            );

            // Check per-document ACLs / internal shares first
            const [viewAcl, editAcl] = await Promise.all([
              checkResourceAclAccess({
                resourceType: 'DOCUMENT',
                resourceId: doc.id,
                viewer: {email: viewerEmail, role: viewerRole},
                requiredPermission: 'VIEW',
              }),
              checkResourceAclAccess({
                resourceType: 'DOCUMENT',
                resourceId: doc.id,
                viewer: {email: viewerEmail, role: viewerRole},
                requiredPermission: 'EDIT',
              }),
            ]);

            if (socket.readyState !== WebSocket.OPEN) return;

            if (!viewAcl.allowed) {
              socket.send(JSON.stringify({type: 'auth:error', error: viewAcl.reason || 'Access denied by document sharing policy'}));
              socket.close(4003, 'Forbidden');
              return;
            }

            const hasExplicitGrant = viewAcl.restrictedMode && viewAcl.allowed;
            if (restrictHrFin && !hasExplicitGrant && !canAccessSensitiveDept(viewerRole, doc.departmentCode, isAuthor)) {
              socket.send(JSON.stringify({type: 'auth:error', error: 'Restricted HR/Finance record'}));
              socket.close(4003, 'Forbidden');
              return;
            }

            clearTimeout(authTimeout);
            authenticatedUid = decoded.uid;
            leaveCurrentRoom();
            activeRoomId = roomId;
            activeDocumentId = doc.id;
            activeClientId = clientId;

            const room = getRoom(roomId);
            const color = PRESENCE_COLORS[room.size % PRESENCE_COLORS.length];
            const authoritativeName = (
              dbUser?.displayName ||
              (decoded.name ? String(decoded.name) : '') ||
              fallbackName
            ).slice(0, 80);

            const canEdit = editAcl.allowed && doc.status !== 'FINALIZED' && doc.status !== 'VOID';

            room.set(clientId, {
              socket,
              email: viewerEmail,
              canEdit,
              presence: {
                clientId,
                name: authoritativeName,
                role: viewerRole,
                color,
                activeFieldKey: null,
                canEdit,
                joinedAt: new Date().toISOString(),
              },
            });
            socket.send(
              JSON.stringify({
                type: 'room:joined',
                roomId,
                documentId: doc.id,
                canEdit,
                versionNumber: doc.versionNumber,
                contentHash: doc.contentHash,
                status: doc.status,
                updatedAt: doc.updatedAt.toISOString(),
              }),
            );
            broadcastPresence(roomId);
          } catch {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({type: 'auth:error', error: 'Invalid session token'}));
              socket.close(4001, 'Unauthorized');
            }
          }
        })();
        return;
      }

      if (!authenticatedUid || !activeRoomId || !activeClientId) return;
      const room = rooms.get(activeRoomId);
      const member = room?.get(activeClientId);
      if (!room || !member) return;

      if (type === 'doc:sync_request' && activeDocumentId) {
        void (async () => {
          try {
            const [doc] = await db
              .select({
                versionNumber: documentInstances.versionNumber,
                contentHash: documentInstances.contentHash,
                status: documentInstances.status,
                updatedAt: documentInstances.updatedAt,
              })
              .from(documentInstances)
              .where(eq(documentInstances.id, activeDocumentId!))
              .limit(1);
            if (!doc || socket.readyState !== WebSocket.OPEN) return;
            socket.send(
              JSON.stringify({
                type: 'doc:sync_state',
                roomId: activeRoomId,
                versionNumber: doc.versionNumber,
                contentHash: doc.contentHash,
                status: doc.status,
                updatedAt: doc.updatedAt.toISOString(),
                members: Array.from(room.values()).map((m) => m.presence),
              }),
            );
          } catch {
            // ignore transient sync error
          }
        })();
        return;
      }

      if (type === 'field:focus') {
        member.presence.activeFieldKey = msg['fieldKey']
          ? String(msg['fieldKey']).slice(0, 120)
          : null;
        broadcastPresence(activeRoomId);
        return;
      }

      if (type === 'field:delta') {
        if (!member.canEdit) {
          socket.send(JSON.stringify({type: 'collab:readonly', error: 'View-only access cannot broadcast edits.'}));
          return;
        }
        const fieldKey = String(msg['fieldKey'] ?? '').slice(0, 120);
        if (!fieldKey) return;
        let serializedValueLen = 0;
        try {
          serializedValueLen = JSON.stringify(msg['value'] ?? null).length;
        } catch {
          return;
        }
        if (serializedValueLen > 32_000) return;

        const payload = JSON.stringify({
          type: 'field:delta',
          roomId: activeRoomId,
          clientId: activeClientId,
          authorName: member.presence.name,
          authorColor: member.presence.color,
          fieldKey,
          value: msg['value'],
          updatedAt: new Date().toISOString(),
        });
        for (const [id, other] of room.entries()) {
          if (id === activeClientId) continue;
          if (other.socket.readyState === WebSocket.OPEN) {
            other.socket.send(payload);
          }
        }
        return;
      }

      if (type === 'doc:saved') {
        if (!member.canEdit) return;
        const payload = JSON.stringify({
          type: 'doc:saved',
          roomId: activeRoomId,
          clientId: activeClientId,
          authorName: member.presence.name,
          versionNumber:
            typeof msg['versionNumber'] === 'number' ? msg['versionNumber'] : undefined,
          contentHash:
            typeof msg['contentHash'] === 'string' ? msg['contentHash'].slice(0, 128) : undefined,
          status: typeof msg['status'] === 'string' ? msg['status'].slice(0, 32) : undefined,
          updatedAt: new Date().toISOString(),
        });
        for (const [id, other] of room.entries()) {
          if (id === activeClientId) continue;
          if (other.socket.readyState === WebSocket.OPEN) {
            other.socket.send(payload);
          }
        }
      }
    });

    socket.on('close', () => {
      clearTimeout(authTimeout);
      alertSubscribers.delete(socket);
      leaveCurrentRoom();
    });
    socket.on('error', () => {
      clearTimeout(authTimeout);
      alertSubscribers.delete(socket);
      leaveCurrentRoom();
    });
  });

  return wss;
}
