import {useCallback, useEffect, useRef, useState} from 'react';
import {getAuthToken} from '../lib/firebase.ts';
import type {CollaboratorPresence, DocumentComment} from '../shared/types.ts';

interface CollabOptions {
  documentId: number | null;
  userName: string;
  userRole: string;
  enabled: boolean;
  onFieldDelta: (fieldKey: string, value: unknown, authorName: string) => void;
  onSavedEvent: (payload: {versionNumber: number; contentHash: string; status: string; authorName: string}) => void;
  onCommentCreated: (comment: DocumentComment) => void;
  onCommentUpdated: (comment: DocumentComment) => void;
  onRestored: (payload: {versionNumber: number; formData: Record<string, unknown>; contentHash: string; authorName: string}) => void;
  onFinalized: (payload: {versionNumber: number; contentHash: string; status: string; authorName: string}) => void;
  onExternalSigned?: (payload: {signerName: string; signerTitle?: string; signedAt: string; signatureHash: string}) => void;
  onCollaboratorsUpdated?: () => void;
  onReconnectSync?: () => void;
}

const DELTA_THROTTLE_MS = 100;
const BASE_RECONNECT_MS = 1200;
const MAX_RECONNECT_MS = 15_000;

export function useCollabSocket(options: CollabOptions) {
  const {documentId, userName, userRole, enabled} = options;
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [canEdit, setCanEdit] = useState(true);
  const [members, setMembers] = useState<CollaboratorPresence[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const clientIdRef = useRef<string>(`cli-${Math.random().toString(36).slice(2, 10)}`);
  const callbacksRef = useRef(options);
  callbacksRef.current = options;

  // Track pending deltas while temporarily disconnected & throttle rapid typing per field
  const pendingDeltasRef = useRef<Map<string, unknown>>(new Map());
  const throttleTimersRef = useRef<Map<string, number>>(new Map());
  const lastSentAtRef = useRef<Map<string, number>>(new Map());
  const hasConnectedOnceRef = useRef(false);

  const flushPendingDeltas = useCallback((socket: WebSocket) => {
    if (socket.readyState !== WebSocket.OPEN) return;
    if (pendingDeltasRef.current.size === 0) return;
    for (const [fieldKey, value] of pendingDeltasRef.current.entries()) {
      socket.send(JSON.stringify({type: 'field:delta', fieldKey, value}));
    }
    pendingDeltasRef.current.clear();
  }, []);

  useEffect(() => {
    hasConnectedOnceRef.current = false;
    pendingDeltasRef.current.clear();
    for (const timer of throttleTimersRef.current.values()) {
      window.clearTimeout(timer);
    }
    throttleTimersRef.current.clear();

    if (!enabled || !documentId) {
      setConnected(false);
      setReconnecting(false);
      setMembers([]);
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    const connect = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}/ws/collab`);
      wsRef.current = socket;

      socket.onopen = () => {
        if (cancelled) return;
        // Uses shared auth token helper supporting BOTH Firebase Auth and Ward PIN / staff sessions
        void getAuthToken()
          .then((token) => {
            if (!token || cancelled || socket.readyState !== WebSocket.OPEN) {
              socket.close(4001, 'Missing auth token');
              return;
            }
            socket.send(
              JSON.stringify({
                type: 'room:join',
                roomId: `doc:${documentId}`,
                clientId: clientIdRef.current,
                name: userName,
                role: userRole,
                token,
              }),
            );
          })
          .catch(() => {
            socket.close();
          });
      };

      socket.onmessage = (event) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          const type = String(msg['type'] ?? '');
          if (type === 'room:joined') {
            const isReconnect = hasConnectedOnceRef.current;
            hasConnectedOnceRef.current = true;
            attempt = 0;
            setConnected(true);
            setReconnecting(false);
            setCanEdit(msg['canEdit'] !== false);
            if (isReconnect) {
              // Authoritative resync after reconnect before replaying buffered deltas
              callbacksRef.current.onReconnectSync?.();
            }
            if (msg['canEdit'] !== false) {
              flushPendingDeltas(socket);
            } else {
              pendingDeltasRef.current.clear();
            }
          } else if (type === 'presence:state') {
            setMembers((msg['members'] as CollaboratorPresence[]) ?? []);
          } else if (type === 'field:delta') {
            if (msg['clientId'] === clientIdRef.current) return;
            callbacksRef.current.onFieldDelta(
              String(msg['fieldKey'] ?? ''),
              msg['value'],
              String(msg['authorName'] ?? 'Collaborator'),
            );
          } else if (type === 'doc:saved') {
            callbacksRef.current.onSavedEvent({
              versionNumber: Number(msg['versionNumber'] ?? 1),
              contentHash: String(msg['contentHash'] ?? ''),
              status: String(msg['status'] ?? 'DRAFT'),
              authorName: String(msg['authorName'] ?? 'Collaborator'),
            });
          } else if (type === 'comment:created' && msg['comment']) {
            callbacksRef.current.onCommentCreated(msg['comment'] as DocumentComment);
          } else if (type === 'comment:updated' && msg['comment']) {
            callbacksRef.current.onCommentUpdated(msg['comment'] as DocumentComment);
          } else if (type === 'doc:restored') {
            callbacksRef.current.onRestored({
              versionNumber: Number(msg['versionNumber'] ?? 1),
              formData: (msg['formData'] as Record<string, unknown>) ?? {},
              contentHash: String(msg['contentHash'] ?? ''),
              authorName: String(msg['authorName'] ?? 'Collaborator'),
            });
          } else if (type === 'doc:finalized') {
            setCanEdit(false);
            callbacksRef.current.onFinalized({
              versionNumber: Number(msg['versionNumber'] ?? 1),
              contentHash: String(msg['contentHash'] ?? ''),
              status: String(msg['status'] ?? 'FINALIZED'),
              authorName: String(msg['authorName'] ?? 'Collaborator'),
            });
          } else if (type === 'doc:external_signed') {
            callbacksRef.current.onExternalSigned?.({
              signerName: String(msg['signerName'] ?? 'Counterparty'),
              signerTitle: typeof msg['signerTitle'] === 'string' ? msg['signerTitle'] : undefined,
              signedAt: String(msg['signedAt'] ?? new Date().toISOString()),
              signatureHash: String(msg['signatureHash'] ?? ''),
            });
          } else if (type === 'collab:updated') {
            callbacksRef.current.onCollaboratorsUpdated?.();
          } else if (type === 'collab:readonly') {
            setCanEdit(false);
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onclose = (event) => {
        if (cancelled) return;
        setConnected(false);
        if (event.code === 4001 || event.code === 4003 || event.code === 4004) {
          setReconnecting(false);
          return;
        }
        attempt += 1;
        setReconnecting(true);
        const delay = Math.min(MAX_RECONNECT_MS, BASE_RECONNECT_MS * Math.pow(1.6, attempt - 1));
        reconnectTimer = window.setTimeout(connect, delay);
      };

      socket.onerror = () => {
        socket.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      for (const timer of throttleTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      throttleTimersRef.current.clear();
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [documentId, enabled, userName, userRole, flushPendingDeltas]);

  const sendFieldFocus = useCallback((fieldKey: string | null) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({type: 'field:focus', fieldKey}));
    }
  }, []);

  const sendFieldDelta = useCallback((fieldKey: string, value: unknown) => {
    if (!fieldKey) return;
    const emitNow = () => {
      lastSentAtRef.current.set(fieldKey, Date.now());
      if (wsRef.current?.readyState === WebSocket.OPEN && connected) {
        wsRef.current.send(JSON.stringify({type: 'field:delta', fieldKey, value}));
      } else {
        // Buffer latest field state while reconnecting so no clinician edits are lost
        pendingDeltasRef.current.set(fieldKey, value);
      }
    };

    const existingTimer = throttleTimersRef.current.get(fieldKey);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      throttleTimersRef.current.delete(fieldKey);
    }

    const lastSent = lastSentAtRef.current.get(fieldKey) ?? 0;
    const elapsed = Date.now() - lastSent;
    if (elapsed >= DELTA_THROTTLE_MS) {
      emitNow();
    } else {
      pendingDeltasRef.current.set(fieldKey, value);
      const timer = window.setTimeout(() => {
        throttleTimersRef.current.delete(fieldKey);
        const latest = pendingDeltasRef.current.get(fieldKey);
        if (latest !== undefined && wsRef.current?.readyState === WebSocket.OPEN) {
          pendingDeltasRef.current.delete(fieldKey);
          lastSentAtRef.current.set(fieldKey, Date.now());
          wsRef.current.send(JSON.stringify({type: 'field:delta', fieldKey, value: latest}));
        }
      }, DELTA_THROTTLE_MS - elapsed);
      throttleTimersRef.current.set(fieldKey, timer);
    }
  }, [connected]);

  const requestSync = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({type: 'doc:sync_request'}));
    }
  }, []);

  return {
    connected,
    reconnecting,
    canEdit,
    members,
    clientId: clientIdRef.current,
    sendFieldFocus,
    sendFieldDelta,
    requestSync,
  };
}
