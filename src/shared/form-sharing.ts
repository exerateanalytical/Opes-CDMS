/**
 * @module shared/form-sharing
 *
 * Pure helpers for industry-standard clinical form sharing and real-time collaboration:
 * share link lifecycle status, ready-to-send message templates, collaborator permission
 * labels, idempotent comment merging, and comment thread grouping.
 */

import type {DocumentComment, DocumentShareLink} from './types.ts';

export type ShareLinkStatus = 'REVOKED' | 'EXPIRED' | 'SIGNED' | 'LIMIT_REACHED' | 'ACTIVE';

export interface SharePermissionPreset {
  permission: 'VIEW' | 'EDIT' | 'ADMIN';
  label: string;
  description: string;
}

export const COLLABORATOR_PERMISSION_PRESETS: ReadonlyArray<SharePermissionPreset> = [
  {
    permission: 'VIEW',
    label: 'View & Comment',
    description: 'Read the form, see live edits, and post review notes.',
  },
  {
    permission: 'EDIT',
    label: 'Edit',
    description: 'Edit fields collaboratively in real time and save revisions.',
  },
  {
    permission: 'ADMIN',
    label: 'Manage & Co-Sign',
    description: 'Edit, share with other staff, and manage access.',
  },
];

export function getCollaboratorPermissionLabel(permission: string): string {
  const upper = permission.toUpperCase();
  if (upper === 'ADMIN') return 'Manage & Co-Sign';
  if (upper === 'EDIT') return 'Edit';
  if (upper === 'DENY') return 'Blocked';
  return 'View & Comment';
}

export function computeShareLinkStatus(
  link: Pick<DocumentShareLink, 'revokedAt' | 'expiresAt' | 'signedAt' | 'viewCount' | 'maxViews'>,
  nowMs: number = Date.now(),
): ShareLinkStatus {
  if (link.revokedAt) return 'REVOKED';
  if (link.signedAt) return 'SIGNED';
  const expMs = new Date(link.expiresAt).getTime();
  if (!Number.isFinite(expMs) || expMs <= nowMs) return 'EXPIRED';
  if (typeof link.maxViews === 'number' && link.maxViews > 0 && link.viewCount >= link.maxViews) {
    return 'LIMIT_REACHED';
  }
  return 'ACTIVE';
}

export function getShareLinkStatusLabel(status: ShareLinkStatus): string {
  switch (status) {
    case 'REVOKED':
      return 'Revoked';
    case 'EXPIRED':
      return 'Expired';
    case 'SIGNED':
      return 'E-Signed';
    case 'LIMIT_REACHED':
      return 'View limit reached';
    default:
      return 'Active';
  }
}

export function buildShareMessageTemplate(input: {
  recipientLabel: string;
  documentTitle: string;
  documentUid: string;
  shareUrl: string;
  expiresAtIso: string;
  allowSign: boolean;
  hasPasscode: boolean;
  senderName?: string;
}): string {
  const recipient = input.recipientLabel.trim() || 'Colleague';
  const actionLine = input.allowSign
    ? 'Please review and submit your electronic signature using the secure link below:'
    : 'Please review the clinical document using the secure link below:';
  const expLabel = new Date(input.expiresAtIso).toLocaleDateString();
  const passcodeLine = input.hasPasscode
    ? '\nAccess passcode: [shared separately for security]'
    : '';
  const signOff = input.senderName ? `\n\nRegards,\n${input.senderName}` : '';
  return `Hello ${recipient},\n\n${actionLine}\n${input.documentTitle} (${input.documentUid})\n${input.shareUrl}\nExpires: ${expLabel}${passcodeLine}${signOff}`;
}

export function mergeUniqueComments(
  existing: DocumentComment[],
  incoming: DocumentComment[],
): DocumentComment[] {
  const map = new Map<number, DocumentComment>();
  for (const c of existing) map.set(c.id, c);
  for (const c of incoming) map.set(c.id, c);
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export interface CommentThread {
  root: DocumentComment;
  replies: DocumentComment[];
}

export function groupCommentsByThread(comments: DocumentComment[]): CommentThread[] {
  const byId = new Map<number, DocumentComment>();
  for (const c of comments) byId.set(c.id, c);

  const roots: DocumentComment[] = [];
  const repliesByParent = new Map<number, DocumentComment[]>();

  for (const c of comments) {
    const parentId = c.parentCommentId ?? null;
    if (parentId && byId.has(parentId) && parentId !== c.id) {
      const list = repliesByParent.get(parentId) ?? [];
      list.push(c);
      repliesByParent.set(parentId, list);
    } else {
      roots.push(c);
    }
  }

  roots.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return roots.map((root) => {
    const replies = (repliesByParent.get(root.id) ?? []).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
    return {root, replies};
  });
}

export function getPresenceInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
