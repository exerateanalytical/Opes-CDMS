import {useCallback, useEffect, useRef, useState} from 'react';
import {auth} from '../lib/firebase.ts';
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
}

export function useCollabSocket(options: CollabOptions) {
  const {documentId, userName, userRole, enabled} = options;
  const [connected, setConnected] = useState(false);
  const [members, setMembers] = useState<CollaboratorPresence[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const clientIdRef = useRef<string>(`cli-${Math.random().toString(36).slice(2, 10)}`);
  const callbacksRef = useRef(options);
  callbacksRef.current = options;

  useEffect(() => {
    if (!enabled || !documentId) {
      setConnected(false);
      setMembers([]);
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}/ws/collab`);
      wsRef.current = socket;

      socket.onopen = () => {
        if (cancelled) return;
        const currentUser = auth.currentUser;
        if (!currentUser) {
          socket.close();
          return;
        }
        void currentUser
          .getIdToken()
          .then((token) => {
            if (cancelled || socket.readyState !== WebSocket.OPEN) return;
            setConnected(true);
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
          if (type === 'presence:state') {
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
            callbacksRef.current.onFinalized({
              versionNumber: Number(msg['versionNumber'] ?? 1),
              contentHash: String(msg['contentHash'] ?? ''),
              status: String(msg['status'] ?? 'FINALIZED'),
              authorName: String(msg['authorName'] ?? 'Collaborator'),
            });
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onclose = (event) => {
        if (cancelled) return;
        setConnected(false);
        if (event.code === 4001) return;
        reconnectTimer = window.setTimeout(connect, 3000);
      };

      socket.onerror = () => {
        socket.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [documentId, enabled, userName, userRole]);

  const sendFieldFocus = useCallback((fieldKey: string | null) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({type: 'field:focus', fieldKey}));
    }
  }, []);

  const sendFieldDelta = useCallback((fieldKey: string, value: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({type: 'field:delta', fieldKey, value}));
    }
  }, []);

  return {
    connected,
    members,
    clientId: clientIdRef.current,
    sendFieldFocus,
    sendFieldDelta,
  };
}
