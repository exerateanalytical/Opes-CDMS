import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useCallback, useEffect, useState} from 'react';
import {
  ArrowRightLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  FileCheck2,
  FileKey2,
  FolderKanban,
  GitCompareArrows,
  History,
  Layers,
  Link2,
  Lock,
  MessageSquare,
  PenTool,
  Plus,
  RotateCcw,
  Scale,
  ShieldCheck,
  Trash2,
  Unlock,
  XCircle,
} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import {downloadBase64Pdf} from '../lib/dms-certificates-pdf.ts';
import type {
  ApprovalStep,
  DmsBinder,
  DocumentAclRecord,
  DocumentComment,
  DocumentInstance,
  DocumentLinkRecord,
  DocumentShareLink,
  DocumentTemplate,
  DocumentVersion,
  StaffMentionUser,
  WorkflowStage,
} from '../shared/types.ts';
import {WORKFLOW_STAGE_LABELS} from '../shared/types.ts';
import {
  canApproveDisposition,
  canApproveStep,
  canForceCheckIn,
  canManageResourceAcls,
  canSignPki,
  getRequiredApproverHint,
} from '../shared/permissions.ts';
import {ClinicalQrCode, generateQrDataUrl} from './ClinicalQrCode.tsx';
import {buildVerifyUrl} from '../shared/verification.ts';

interface ApprovalMetaInfo {
  estimatedAmount?: number;
  ceoThresholdAmount?: number;
  ceoSkipped?: boolean;
  currency?: string;
}

interface CollabDrawerProps {
  document: DocumentInstance;
  template: DocumentTemplate;
  versions: DocumentVersion[];
  comments: DocumentComment[];
  isSignedIn: boolean;
  currentUserRole?: string;
  currentUserEmail?: string;
  onAddComment: (payload: {body: string; sectionTitle?: string; mentionedEmails?: string[]}) => Promise<void>;
  onToggleResolve: (commentId: number, resolved: boolean) => Promise<void>;
  onRestoreVersion: (versionNumber: number) => Promise<void>;
  onCosign: () => Promise<void>;
  onOpenVerify: (code: string) => void;
  onCompareVersions?: () => void;
  onWorkflowChanged?: (stage: WorkflowStage) => void;
  onConvertedDocument?: (docId: number, label: string) => void;
  onExportFormat?: (format: 'erp_csv' | 'fhir' | 'hl7') => void;
  onDocumentMetaChanged?: () => void;
  onOpenDocument?: (docId: number) => void;
  canCosign?: boolean;
  cosignDisabledReason?: string;
}

export function CollabDrawer({
  document: doc,
  template,
  versions,
  comments,
  isSignedIn,
  currentUserRole,
  currentUserEmail,
  onAddComment,
  onToggleResolve,
  onRestoreVersion,
  onCosign,
  onOpenVerify,
  onCompareVersions,
  onWorkflowChanged,
  onConvertedDocument,
  onExportFormat,
  onDocumentMetaChanged,
  onOpenDocument,
  canCosign = true,
  cosignDisabledReason,
}: CollabDrawerProps) {
  const {t} = useLanguage();
  const [activeTab, setActiveTab] = useState<'comments' | 'approvals' | 'versions' | 'verify' | 'dms'>('comments');
  const [draftComment, setDraftComment] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [mentionedEmails, setMentionedEmails] = useState<string[]>([]);
  const [staffList, setStaffList] = useState<StaffMentionUser[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  const [approvalSteps, setApprovalSteps] = useState<ApprovalStep[]>([]);
  const [workflowStage, setWorkflowStage] = useState<WorkflowStage>(doc.workflowStage ?? 'DRAFT');
  const [approvalMeta, setApprovalMeta] = useState<ApprovalMetaInfo>(
    ((doc as unknown as {approvalMeta?: ApprovalMetaInfo}).approvalMeta ?? {}),
  );
  const [decisionNote, setDecisionNote] = useState('');
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const [convertBusy, setConvertBusy] = useState<'GRN' | 'INVOICE' | null>(null);

  const [shareLinks, setShareLinks] = useState<DocumentShareLink[]>([]);
  const [shareRecipient, setShareRecipient] = useState('');
  const [shareEmail, setShareEmail] = useState('');
  const [shareDays, setShareDays] = useState(7);
  const [shareAllowSign, setShareAllowSign] = useState(true);
  const [latestShareUrl, setLatestShareUrl] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);

  const [bindersList, setBindersList] = useState<DmsBinder[]>([]);
  const [selectedBinderId, setSelectedBinderId] = useState('');
  const [dmsBusy, setDmsBusy] = useState(false);
  const [dmsNotice, setDmsNotice] = useState<string | null>(null);

  // Enterprise DMS inline state (PKI, Cross-Doc Links, Per-Doc ACL, Disposition)
  const [docLinks, setDocLinks] = useState<DocumentLinkRecord[]>([]);
  const [docAcls, setDocAcls] = useState<DocumentAclRecord[]>([]);
  const [linkTargetType, setLinkTargetType] = useState<'DOCUMENT' | 'VAULT_FILE'>('DOCUMENT');
  const [linkTargetId, setLinkTargetId] = useState('');
  const [linkRelation, setLinkRelation] = useState<
    'REFERS_TO' | 'SUPPORTS' | 'SUPERSEDES' | 'CONSENT_FOR' | 'ATTACHMENT_OF' | 'COUNTER_REFERRAL'
  >('REFERS_TO');
  const [aclGranteeType, setAclGranteeType] = useState<'ROLE' | 'USER_EMAIL'>('ROLE');
  const [aclGranteeValue, setAclGranteeValue] = useState('');
  const [aclPermission, setAclPermission] = useState<'VIEW' | 'EDIT' | 'ADMIN' | 'DENY'>('DENY');
  const [aclRestricted, setAclRestricted] = useState(false);
  const [pkiBusy, setPkiBusy] = useState(false);
  const [dispBusy, setDispBusy] = useState(false);
  const [edmsNotice, setEdmsNotice] = useState<string | null>(null);

  useEffect(() => {
    setWorkflowStage(doc.workflowStage ?? 'DRAFT');
    setApprovalMeta(((doc as unknown as {approvalMeta?: ApprovalMetaInfo}).approvalMeta ?? {}));
    setApprovalError(null);
    setEdmsNotice(null);
  }, [doc.id, doc.workflowStage]);

  const loadApprovals = useCallback(async () => {
    if (!isSignedIn) return;
    const res = await authFetch(`/api/v1/documents/${doc.id}/approvals`);
    if (res.ok) {
      const d = (await res.json()) as {steps: ApprovalStep[]};
      setApprovalSteps(d.steps ?? []);
    }
  }, [doc.id, isSignedIn]);

  const loadShares = useCallback(async () => {
    if (!isSignedIn) return;
    const res = await authFetch(`/api/v1/documents/${doc.id}/shares`);
    if (res.ok) {
      const d = (await res.json()) as {links: DocumentShareLink[]};
      setShareLinks(d.links ?? []);
    }
  }, [doc.id, isSignedIn]);

  const loadDocEnterpriseDms = useCallback(async () => {
    if (!isSignedIn) return;
    const [linksRes, aclsRes] = await Promise.all([
      authFetch(`/api/v1/dms/links?sourceType=DOCUMENT&sourceId=${doc.id}`),
      authFetch(`/api/v1/dms/acls?resourceType=DOCUMENT&resourceId=${doc.id}`),
    ]);
    if (linksRes.ok) {
      const d = (await linksRes.json()) as {links?: DocumentLinkRecord[]};
      setDocLinks(d.links ?? []);
    }
    if (aclsRes.ok) {
      const d = (await aclsRes.json()) as {acls?: DocumentAclRecord[]};
      setDocAcls(d.acls ?? []);
    }
  }, [doc.id, isSignedIn]);

  useEffect(() => {
    if (!isSignedIn) return;
    void authFetch('/api/v1/staff/mentions')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: {staff?: StaffMentionUser[]} | null) => {
        if (d?.staff) setStaffList(d.staff);
      });
  }, [isSignedIn]);

  useEffect(() => {
    if (activeTab === 'approvals') void loadApprovals();
    if (activeTab === 'verify') {
      void loadShares();
      if (isSignedIn) {
        void authFetch('/api/v1/dms/binders')
          .then((r) => (r.ok ? r.json() : null))
          .then((d: {binders?: DmsBinder[]} | null) => {
            if (d?.binders) setBindersList(d.binders);
          });
      }
    }
    if (activeTab === 'dms') {
      void loadDocEnterpriseDms();
    }
  }, [activeTab, isSignedIn, loadApprovals, loadShares, loadDocEnterpriseDms]);

  const handlePkiSignDoc = async () => {
    setPkiBusy(true);
    setEdmsNotice(null);
    try {
      const res = await authFetch(`/api/v1/dms/pki/sign-document/${doc.id}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({reason: `Official Clinical Attestation — ${doc.uid}`}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        signedPdfBase64?: string;
        fileName?: string;
        pkiMeta?: {certificateSerial: string};
        error?: string;
      };
      if (!res.ok || !data.signedPdfBase64) {
        setEdmsNotice(data.error ?? 'Unable to apply X.509 PKI seal.');
        return;
      }
      downloadBase64Pdf(data.signedPdfBase64, data.fileName || `${doc.uid}-PKI-SIGNED.pdf`);
      setEdmsNotice(`X.509 PKI PDF sealed & downloaded (Serial ${data.pkiMeta?.certificateSerial.slice(0, 12) ?? ''}).`);
    } finally {
      setPkiBusy(false);
    }
  };

  const handleAddDocLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = Number(linkTargetId);
    if (!Number.isInteger(targetId) || targetId <= 0) return;
    setEdmsNotice(null);
    const res = await authFetch('/api/v1/dms/links', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        sourceType: 'DOCUMENT',
        sourceId: doc.id,
        targetType: linkTargetType,
        targetId,
        relationType: linkRelation,
      }),
    });
    const d = (await res.json().catch(() => ({}))) as {error?: string};
    if (!res.ok) {
      setEdmsNotice(d.error ?? 'Could not create relationship link.');
      return;
    }
    setLinkTargetId('');
    setEdmsNotice('Cross-document link created.');
    await loadDocEnterpriseDms();
  };

  const handleDeleteDocLink = async (linkId: number) => {
    const res = await authFetch(`/api/v1/dms/links/${linkId}`, {method: 'DELETE'});
    if (res.ok) {
      setEdmsNotice('Link removed.');
      await loadDocEnterpriseDms();
    }
  };

  const handleGrantDocAcl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aclGranteeValue.trim()) return;
    setEdmsNotice(null);
    const res = await authFetch('/api/v1/dms/acls', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        resourceType: 'DOCUMENT',
        resourceId: doc.id,
        granteeType: aclGranteeType,
        granteeValue: aclGranteeValue.trim(),
        permission: aclPermission,
        isRestrictedMode: aclRestricted,
        reason: aclRestricted ? 'VIP / Break-Glass Restricted Chart' : 'Document-level ACL rule',
      }),
    });
    const d = (await res.json().catch(() => ({}))) as {error?: string};
    if (!res.ok) {
      setEdmsNotice(d.error ?? 'Could not add ACL rule.');
      return;
    }
    setAclGranteeValue('');
    setEdmsNotice('Per-document ACL rule saved.');
    await loadDocEnterpriseDms();
  };

  const handleRevokeDocAcl = async (aclId: number) => {
    const res = await authFetch(`/api/v1/dms/acls/${aclId}`, {method: 'DELETE'});
    if (res.ok) {
      setEdmsNotice('ACL rule revoked.');
      await loadDocEnterpriseDms();
    }
  };

  const handleQueueDocDisposition = async () => {
    setDispBusy(true);
    setEdmsNotice(null);
    try {
      const res = await authFetch('/api/v1/dms/disposition', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          targetType: 'DOCUMENT',
          targetId: doc.id,
          reason: `Scheduled retention review for ${doc.uid}`,
        }),
      });
      const d = (await res.json().catch(() => ({}))) as {error?: string};
      if (!res.ok) {
        setEdmsNotice(d.error ?? 'Could not queue disposition request.');
        return;
      }
      setEdmsNotice('Queued for 4-Eyes Disposition approval in Enterprise DMS.');
    } finally {
      setDispBusy(false);
    }
  };

  const handleToggleCheckOut = async () => {
    setDmsBusy(true);
    setDmsNotice(null);
    const isCheckedOut = Boolean(doc.checkedOutByEmail);
    const isMine = Boolean(
      currentUserEmail &&
        doc.checkedOutByEmail &&
        doc.checkedOutByEmail.toLowerCase() === currentUserEmail.toLowerCase(),
    );
    try {
      const res = await authFetch(isCheckedOut ? '/api/v1/dms/checkin' : '/api/v1/dms/checkout', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          itemType: 'DOCUMENT',
          id: doc.id,
          force: isCheckedOut && !isMine && canForceCheckIn(currentUserRole),
          note: isCheckedOut ? undefined : 'Exclusive editing check-out',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {error?: string};
      if (!res.ok) {
        setDmsNotice(data.error ?? 'Check-out update failed.');
        return;
      }
      setDmsNotice(isCheckedOut ? 'Document checked back in.' : 'Checked out for exclusive editing.');
      onDocumentMetaChanged?.();
    } finally {
      setDmsBusy(false);
    }
  };

  const handleAddToBinder = async () => {
    if (!selectedBinderId) return;
    setDmsBusy(true);
    setDmsNotice(null);
    try {
      const res = await authFetch(`/api/v1/dms/binders/${Number(selectedBinderId)}/items`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({itemType: 'DOCUMENT', itemId: doc.id}),
      });
      if (res.ok) {
        setDmsNotice('Filed into selected DMS binder.');
        setSelectedBinderId('');
      } else {
        setDmsNotice('Could not link document to binder.');
      }
    } finally {
      setDmsBusy(false);
    }
  };

  const mentionMatch = draftComment.match(/@([a-z0-9._-]*)$/i);
  const mentionSuggestions = mentionMatch
    ? staffList
        .filter((u) => {
          const q = mentionMatch[1].toLowerCase();
          return !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
        })
        .slice(0, 5)
    : [];

  const insertMention = (member: StaffMentionUser) => {
    setDraftComment((prev) => prev.replace(/@([a-z0-9._-]*)$/i, `@${member.name} `));
    setMentionedEmails((prev) => (prev.includes(member.email) ? prev : [...prev, member.email]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftComment.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onAddComment({
        body: draftComment.trim(),
        sectionTitle: selectedSection || undefined,
        mentionedEmails,
      });
      setDraftComment('');
      setSelectedSection('');
      setMentionedEmails([]);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartApprovals = async () => {
    setApprovalBusy(true);
    setApprovalError(null);
    try {
      const res = await authFetch(`/api/v1/documents/${doc.id}/approvals/initiate`, {method: 'POST'});
      if (res.ok) {
        const d = (await res.json()) as {
          steps: ApprovalStep[];
          workflowStage: WorkflowStage;
          approvalMeta?: ApprovalMetaInfo;
        };
        setApprovalSteps(d.steps);
        setWorkflowStage(d.workflowStage);
        if (d.approvalMeta) setApprovalMeta(d.approvalMeta);
        onWorkflowChanged?.(d.workflowStage);
      } else {
        const errBody = (await res.json().catch(() => ({}))) as {error?: string};
        setApprovalError(errBody.error ?? 'Unable to start approval chain.');
      }
    } finally {
      setApprovalBusy(false);
    }
  };

  const handleDecide = async (stepId: number, decision: 'APPROVED' | 'REJECTED') => {
    setApprovalBusy(true);
    setApprovalError(null);
    try {
      const res = await authFetch(`/api/v1/documents/${doc.id}/approvals/${stepId}/decide`, {
        method: 'POST',
        body: JSON.stringify({decision, note: decisionNote.trim()}),
      });
      if (res.ok) {
        const d = (await res.json()) as {steps: ApprovalStep[]; workflowStage: WorkflowStage};
        setApprovalSteps(d.steps);
        setWorkflowStage(d.workflowStage);
        setDecisionNote('');
        onWorkflowChanged?.(d.workflowStage);
      } else {
        const errBody = (await res.json().catch(() => ({}))) as {error?: string};
        setApprovalError(errBody.error ?? 'Unable to record approval decision.');
      }
    } finally {
      setApprovalBusy(false);
    }
  };

  const handleConvertPo = async (target: 'GRN' | 'INVOICE') => {
    setConvertBusy(target);
    setApprovalError(null);
    try {
      const res = await authFetch(`/api/v1/documents/${doc.id}/convert`, {
        method: 'POST',
        body: JSON.stringify({target}),
      });
      if (res.ok) {
        const d = (await res.json()) as {document: {id: number; uid: string}};
        onConvertedDocument?.(
          d.document.id,
          target === 'INVOICE' ? '3-Way Invoice Match' : 'Goods Received Note (GRN)',
        );
      } else {
        const errBody = (await res.json().catch(() => ({}))) as {error?: string};
        setApprovalError(errBody.error ?? 'Unable to convert purchase order.');
      }
    } finally {
      setConvertBusy(null);
    }
  };

  const handleExecute = async () => {
    setApprovalBusy(true);
    setApprovalError(null);
    try {
      const res = await authFetch(`/api/v1/documents/${doc.id}/execute`, {method: 'POST'});
      if (res.ok) {
        setWorkflowStage('EXECUTED');
        onWorkflowChanged?.('EXECUTED');
      }
    } finally {
      setApprovalBusy(false);
    }
  };

  const handleCreateShare = async (e: React.FormEvent) => {
    e.preventDefault();
    setShareBusy(true);
    try {
      const res = await authFetch(`/api/v1/documents/${doc.id}/shares`, {
        method: 'POST',
        body: JSON.stringify({
          recipientLabel: shareRecipient.trim() || 'External Recipient',
          recipientEmail: shareEmail.trim(),
          expiresInDays: shareDays,
          allowSign: shareAllowSign,
        }),
      });
      if (res.ok) {
        const d = (await res.json()) as {token: string; link: DocumentShareLink};
        const url = `${window.location.origin}/?share=${encodeURIComponent(d.token)}`;
        setLatestShareUrl(url);
        setShareRecipient('');
        setShareEmail('');
        await loadShares();
      }
    } finally {
      setShareBusy(false);
    }
  };

  const handleRevokeShare = async (shareId: number) => {
    const res = await authFetch(`/api/v1/documents/${doc.id}/shares/${shareId}`, {method: 'DELETE'});
    if (res.ok) await loadShares();
  };

  const isPoLike =
    ['PRO-PO-101', 'PHARM-ORD-101', 'INV-REQ-101'].includes(template.code) ||
    template.documentType === 'ORDER';

  const verifyUrl = buildVerifyUrl(doc.verificationCode);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <aside className="no-print w-full xl:w-[360px] shrink-0 border border-slate-200 bg-white rounded-lg flex flex-col self-start xl:sticky xl:top-20 max-h-[calc(100vh-6rem)]">
      {/* Segmented Tabs */}
      <div className="tab-strip flex items-center overflow-x-auto border-b border-slate-200 p-1.5 gap-1 bg-white rounded-t-lg">
        {[
          {id: 'comments' as const, label: 'Notes', count: comments.filter((c) => !c.resolved).length, icon: MessageSquare},
          {id: 'approvals' as const, label: 'Route', count: approvalSteps.filter((s) => s.status === 'PENDING').length, icon: ClipboardCheck},
          {id: 'versions' as const, label: 'Hist', count: versions.length, icon: History},
          {id: 'verify' as const, label: 'Share', count: null, icon: ShieldCheck},
          {id: 'dms' as const, label: 'DMS', count: docLinks.length + docAcls.length || null, icon: Layers},
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex-1 min-w-[60px] inline-flex flex-col items-center justify-center py-1.5 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer shrink-0 ${
                active ? 'bg-navy text-white' : 'text-navy hover:bg-slate-100'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-white' : 'text-navy'}`} />
              <span className="mt-0.5 whitespace-nowrap">
                {t.label}
                {t.count !== null && t.count > 0 ? ` (${t.count})` : ''}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="p-4 overflow-y-auto flex-1">
        {activeTab === 'comments' && (
          <div className="space-y-4">
            {isSignedIn ? (
              <form onSubmit={handleSubmit} className="space-y-2 pb-4 border-b border-slate-200 relative">
                <select
                  value={selectedSection}
                  onChange={(e) => setSelectedSection(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700 bg-white focus:border-navy focus:outline-none"
                >
                  <option value="">General document note</option>
                  {template.schemaJson.sections.map((section) => (
                    <option key={section.id} value={section.title}>
                      {section.title}
                    </option>
                  ))}
                </select>
                <div className="relative">
                  <textarea
                    rows={2}
                    value={draftComment}
                    onChange={(e) => setDraftComment(e.target.value)}
                    placeholder="Add review note… type @ to mention a teammate"
                    className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs text-slate-900 focus:border-navy focus:outline-none resize-none"
                  />
                  {mentionSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 bottom-full mb-1 z-20 rounded-md border border-slate-300 bg-white divide-y divide-slate-100">
                      {mentionSuggestions.map((m) => (
                        <button
                          key={m.email}
                          type="button"
                          onClick={() => insertMention(m)}
                          className="w-full text-left px-2.5 py-1.5 hover:bg-slate-50 cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-navy">@{m.name}</div>
                          <div className="text-xs text-slate-500">{m.email} · {m.role}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {mentionedEmails.length > 0 && (
                  <div className="text-xs text-teal-clinical font-medium">
                    Will notify: {mentionedEmails.join(', ')}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={!draftComment.trim() || submitting}
                  className="w-full rounded-md bg-navy py-1.5 text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Posting…' : 'Post Comment'}
                </button>
              </form>
            ) : (
              <p className="text-xs text-slate-500 pb-3 border-b border-slate-200">
                Sign in to post collaborative review comments.
              </p>
            )}

            {comments.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">{t('wsx.collabNoComments')}</p>
            ) : (
              <ul className="space-y-3">
                {comments.map((comment) => (
                  <li
                    key={comment.id}
                    className={`pb-3 border-b border-slate-100 last:border-b-0 ${comment.resolved ? 'opacity-60' : ''}`}
                  >
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">{comment.authorName}</span>
                      <span className="text-slate-400 font-mono tabular-nums">
                        {new Date(comment.createdAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}
                      </span>
                    </div>
                    {comment.sectionTitle && (
                      <div className="text-xs text-navy font-medium mt-0.5">{comment.sectionTitle}</div>
                    )}
                    <p className="text-xs text-slate-700 mt-1 leading-relaxed">{comment.body}</p>
                    {isSignedIn && (
                      <button
                        type="button"
                        onClick={() => onToggleResolve(comment.id, !comment.resolved)}
                        className="mt-1.5 px-2.5 py-1 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                      >
                        {comment.resolved ? 'Reopen' : 'Mark resolved'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {activeTab === 'approvals' && (
          <div className="space-y-4">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs uppercase tracking-wide font-semibold text-slate-500">Current Stage</div>
                <div className="text-xs font-bold text-navy">
                  {WORKFLOW_STAGE_LABELS[workflowStage] ?? workflowStage}
                </div>
              </div>
              {workflowStage === 'EXECUTED' && <Lock className="w-4 h-4 text-teal-clinical" />}
            </div>

            {typeof approvalMeta.ceoThresholdAmount === 'number' && (
              <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs space-y-0.5">
                <div className="flex items-center justify-between font-mono text-navy">
                  <span>Evaluated Value</span>
                  <span className="font-bold">
                    {approvalMeta.currency || 'USD'} {(approvalMeta.estimatedAmount ?? 0).toLocaleString()}
                  </span>
                </div>
                <div className={approvalMeta.ceoSkipped ? 'text-teal-clinical font-medium' : 'text-amber-800 font-medium'}>
                  {approvalMeta.ceoSkipped
                    ? `CEO step auto-skipped (below ${approvalMeta.currency || 'USD'} ${approvalMeta.ceoThresholdAmount.toLocaleString()} limit)`
                    : `Executive / CEO sign-off required (≥ ${approvalMeta.currency || 'USD'} ${approvalMeta.ceoThresholdAmount.toLocaleString()} or contract/CapEx)`}
                </div>
              </div>
            )}

            {approvalError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {approvalError}
              </div>
            )}

            {approvalSteps.length === 0 ? (
              <div className="space-y-2.5 text-xs text-slate-600">
                <p>
                  Route this document through role-enforced approvals: <strong>Department Manager → Finance / Procurement</strong> (plus <strong>Executive / CEO</strong> above spend threshold) → <strong>Executed</strong>.
                </p>
                {isSignedIn && doc.status !== 'VOID' && (
                  <button
                    type="button"
                    disabled={approvalBusy}
                    onClick={() => void handleStartApprovals()}
                    className="w-full rounded-md bg-navy py-2 text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                  >
                    {approvalBusy ? 'Starting…' : 'Start Multi-Step Approval Chain'}
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {approvalSteps.map((step, idx) => {
                  const prevDone = idx === 0 || approvalSteps[idx - 1].status === 'APPROVED';
                  const isActivePending = step.status === 'PENDING' && prevDone && workflowStage !== 'REJECTED';
                  const roleAllowed = canApproveStep(currentUserRole, step.requiredRole);
                  return (
                    <div
                      key={step.id}
                      className={`rounded-md border p-3 text-xs space-y-2 ${
                        isActivePending ? 'border-navy bg-slate-50' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-navy">
                          {step.stepOrder}. {step.roleLabel}
                        </span>
                        {step.status === 'APPROVED' ? (
                          <CheckCircle2 className="w-4 h-4 text-teal-clinical" />
                        ) : step.status === 'REJECTED' ? (
                          <XCircle className="w-4 h-4 text-red-700" />
                        ) : (
                          <Clock className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      {step.decidedAt ? (
                        <div className="text-xs text-slate-600">
                          <div>{step.status} by <strong>{step.approverName}</strong></div>
                          {step.decisionNote && <div className="italic mt-0.5">&ldquo;{step.decisionNote}&rdquo;</div>}
                        </div>
                      ) : isActivePending && isSignedIn ? (
                        roleAllowed ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={decisionNote}
                              onChange={(e) => setDecisionNote(e.target.value)}
                              placeholder="Approval remark or reason…"
                              className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                            />
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                disabled={approvalBusy}
                                onClick={() => void handleDecide(step.id, 'APPROVED')}
                                className="flex-1 rounded-md bg-teal-clinical py-1 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={approvalBusy}
                                onClick={() => void handleDecide(step.id, 'REJECTED')}
                                className="flex-1 rounded-md border border-red-300 bg-white py-1 text-xs font-semibold text-red-800 hover:bg-red-50 cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1.5">
                            Requires: {getRequiredApproverHint(step.requiredRole)}
                          </div>
                        )
                      ) : (
                        <div className="text-xs text-slate-400">Waiting for prior step</div>
                      )}
                    </div>
                  );
                })}

                {workflowStage === 'APPROVED' && isSignedIn && (
                  <button
                    type="button"
                    disabled={approvalBusy}
                    onClick={() => void handleExecute()}
                    className="w-full rounded-md bg-navy py-2 text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                  >
                    Mark Executed &amp; Permanently Lock
                  </button>
                )}

                {workflowStage === 'REJECTED' && isSignedIn && (
                  <button
                    type="button"
                    disabled={approvalBusy}
                    onClick={() => void handleStartApprovals()}
                    className="w-full rounded-md border border-navy py-1.5 text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                  >
                    Restart Approval Routing
                  </button>
                )}
              </div>
            )}

            {/* One-Click PO Conversion -> GRN or 3-Way Invoice Match */}
            {isSignedIn && isPoLike && doc.status !== 'VOID' && (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2 pt-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-navy">
                  <ArrowRightLeft className="w-3.5 h-3.5 text-navy" />
                  Procurement Conversion
                </div>
                <p className="text-xs text-slate-600">
                  Carry vendor, PO number, tax rate, and line items into a linked receiving or AP voucher.
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    disabled={convertBusy !== null}
                    onClick={() => void handleConvertPo('GRN')}
                    className="w-full rounded-md border border-slate-300 bg-white py-1.5 px-2.5 text-xs font-semibold text-navy hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                  >
                    {convertBusy === 'GRN' ? 'Creating GRN…' : 'Convert to Goods Received Note (GRN)'}
                  </button>
                  <button
                    type="button"
                    disabled={convertBusy !== null}
                    onClick={() => void handleConvertPo('INVOICE')}
                    className="w-full rounded-md bg-navy py-1.5 px-2.5 text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                  >
                    {convertBusy === 'INVOICE' ? 'Creating Invoice Match…' : 'Convert to 3-Way Invoice Match'}
                  </button>
                </div>
              </div>
            )}

            {/* ERP CSV & FHIR Export */}
            {onExportFormat && (
              <div className="rounded-md border border-slate-200 bg-white p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-navy">
                  <Download className="w-3.5 h-3.5 text-navy" />
                  ERP &amp; EMR Interoperability Export
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onExportFormat('erp_csv')}
                    className="rounded-md border border-slate-300 bg-slate-50 py-1.5 px-2 text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                  >
                    ERP CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportFormat('fhir')}
                    className="rounded-md border border-slate-300 bg-slate-50 py-1.5 px-2 text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                  >
                    FHIR R4
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportFormat('hl7')}
                    className="rounded-md border border-slate-300 bg-slate-50 py-1.5 px-2 text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
                  >
                    HL7 v2
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'versions' && (
          <div className="space-y-3">
            {onCompareVersions && versions.length >= 2 && (
              <button
                type="button"
                onClick={onCompareVersions}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-navy py-2 text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                <GitCompareArrows className="w-3.5 h-3.5 text-white" />
                Compare Versions Side-by-Side
              </button>
            )}
            <ul className="divide-y divide-slate-200">
              {versions.map((ver) => {
                const isCurrent = ver.versionNumber === doc.versionNumber;
                return (
                  <li key={ver.id} className="py-3 first:pt-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 font-mono tabular-nums">
                        Version {ver.versionNumber}
                      </span>
                      <span className="text-xs text-slate-500">{isCurrent ? 'Current' : ver.status}</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{ver.summary}</p>
                    <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-400">
                      <span>{ver.editedByName}</span>
                      <span>·</span>
                      <span className="tabular-nums">{new Date(ver.createdAt).toLocaleDateString()}</span>
                    </div>
                    {!isCurrent && !doc.lockedAt && isSignedIn && (
                      <button
                        type="button"
                        onClick={() => onRestoreVersion(ver.versionNumber)}
                        className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3 text-white" />
                        Restore
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {activeTab === 'verify' && (
          <div className="space-y-4">
            {/* DMS Check-Out & Binder Controls */}
            {isSignedIn && (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-navy">
                    <FolderKanban className="w-3.5 h-3.5 text-navy" />
                    DMS Lock &amp; Binders
                  </div>
                  {doc.legalHold && (
                    <span className="text-xs font-bold px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900">
                      LEGAL HOLD
                    </span>
                  )}
                </div>
                {doc.checkedOutByEmail ? (
                  <p className="text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-md px-2 py-1">
                    Checked out by <strong>{doc.checkedOutByName || doc.checkedOutByEmail}</strong>
                  </p>
                ) : (
                  <p className="text-xs text-slate-600">
                    Check out to lock edits exclusively while revising this record.
                  </p>
                )}
                <button
                  type="button"
                  disabled={dmsBusy}
                  onClick={() => void handleToggleCheckOut()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-navy bg-white py-1.5 text-xs font-semibold text-navy hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                >
                  {doc.checkedOutByEmail ? (
                    <>
                      <Unlock className="w-3.5 h-3.5 text-navy" />
                      {currentUserEmail &&
                      doc.checkedOutByEmail.toLowerCase() === currentUserEmail.toLowerCase()
                        ? 'Check In Document'
                        : canForceCheckIn(currentUserRole)
                          ? 'Force Check-In (Admin)'
                          : 'Checked Out by Another User'}
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5 text-navy" />
                      Check Out for Exclusive Edit
                    </>
                  )}
                </button>
                {bindersList.length > 0 && (
                  <div className="flex gap-1.5 pt-1 border-t border-slate-200">
                    <select
                      value={selectedBinderId}
                      onChange={(e) => setSelectedBinderId(e.target.value)}
                      className="flex-1 min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="">File into DMS binder…</option>
                      {bindersList.map((b) => (
                        <option key={b.id} value={String(b.id)}>
                          {b.code} — {b.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!selectedBinderId || dmsBusy}
                      onClick={() => void handleAddToBinder()}
                      className="px-2.5 py-1 rounded-md bg-navy text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                    >
                      File
                    </button>
                  </div>
                )}
                {dmsNotice && <p className="text-xs text-teal-clinical font-medium">{dmsNotice}</p>}
              </div>
            )}

            {/* External Share / E-Signature Link Generator */}
            {isSignedIn && (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-navy">
                  <Link2 className="w-3.5 h-3.5 text-navy" />
                  Share &amp; Request E-Signature
                </div>
                <p className="text-xs text-slate-600">
                  Send an expiring link to a vendor, auditor, or new hire — optionally allowing them to draw &amp; submit a binding e-signature.
                </p>
                <form onSubmit={handleCreateShare} className="space-y-1.5">
                  <input
                    type="text"
                    value={shareRecipient}
                    onChange={(e) => setShareRecipient(e.target.value)}
                    placeholder="Recipient / Vendor / Candidate name"
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="email"
                      value={shareEmail}
                      onChange={(e) => setShareEmail(e.target.value)}
                      placeholder="Email (optional)"
                      className="flex-1 min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                    <select
                      value={shareDays}
                      onChange={(e) => setShareDays(Number(e.target.value))}
                      className="rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
                    >
                      <option value={1}>1d</option>
                      <option value={7}>7d</option>
                      <option value={30}>30d</option>
                      <option value={90}>90d</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-1.5 text-xs text-navy font-medium pt-0.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shareAllowSign}
                      onChange={(e) => setShareAllowSign(e.target.checked)}
                    />
                    <PenTool className="w-3 h-3 text-navy" />
                    <span>Allow counterparty to draw &amp; submit e-signature</span>
                  </label>
                  <button
                    type="submit"
                    disabled={shareBusy}
                    className="w-full rounded-md bg-navy py-1.5 text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                  >
                    {shareBusy ? 'Generating…' : shareAllowSign ? 'Create E-Signature Link' : 'Create View-Only Link'}
                  </button>
                </form>

                {latestShareUrl && (
                  <div className="rounded-md border border-teal-clinical/40 bg-white p-2 space-y-1">
                    <div className="text-xs font-semibold text-teal-clinical">Link ready — copy now (shown once)</div>
                    <div className="flex items-center gap-1.5">
                      <input readOnly value={latestShareUrl} className="flex-1 min-w-0 font-mono text-xs bg-slate-50 px-1.5 py-1 border border-slate-200 rounded-md" />
                      <button
                        type="button"
                        onClick={() => void handleCopy(latestShareUrl)}
                        className="p-1.5 rounded-md bg-navy text-white cursor-pointer"
                        aria-label="Copy share URL"
                      >
                        <Copy className="w-3 h-3 text-white" />
                      </button>
                    </div>
                  </div>
                )}

                {shareLinks.length > 0 && (
                  <ul className="space-y-1.5 pt-1">
                    {shareLinks.slice(0, 5).map((lk) => (
                      <li key={lk.id} className="flex items-start justify-between gap-2 text-xs text-slate-600 border-t border-slate-200 pt-1.5">
                        <div className="min-w-0">
                          <div className="truncate">
                            <span className="font-semibold text-navy">{lk.recipientLabel}</span> · {lk.viewCount} views · {lk.revokedAt ? 'Revoked' : `Exp ${new Date(lk.expiresAt).toLocaleDateString()}`}
                          </div>
                          {lk.signedAt ? (
                            <div className="inline-flex items-center gap-1 text-teal-clinical font-semibold mt-0.5">
                              <FileCheck2 className="w-3 h-3" />
                              E-Signed by {lk.signerName} ({new Date(lk.signedAt).toLocaleDateString()})
                            </div>
                          ) : lk.allowSign && !lk.revokedAt ? (
                            <div className="text-amber-800 font-medium mt-0.5">Awaiting counterparty e-signature</div>
                          ) : null}
                        </div>
                        {!lk.revokedAt && (
                          <button
                            type="button"
                            onClick={() => void handleRevokeShare(lk.id)}
                            className="text-red-700 hover:underline cursor-pointer shrink-0"
                            title="Revoke link"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="flex flex-col items-center py-3 border-b border-slate-200">
              <ClinicalQrCode
                value={verifyUrl}
                size={132}
                onClick={() => onOpenVerify(doc.verificationCode)}
                title="Open live verification check"
              />
              <div className="mt-2 flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-navy tabular-nums">
                  {doc.verificationCode}
                </span>
                <button type="button" onClick={() => void handleCopy(doc.verificationCode)} className="text-navy cursor-pointer" aria-label="Copy verification code">
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void generateQrDataUrl(verifyUrl, 512).then((url) => {
                      const a = window.document.createElement('a');
                      a.href = url;
                      a.download = `${doc.verificationCode}-qr.png`;
                      a.click();
                    });
                  }}
                  className="text-teal-clinical hover:text-navy cursor-pointer"
                  aria-label="Download QR image"
                  title="Download QR PNG"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => onOpenVerify(doc.verificationCode)}
                className="mt-2 px-3 py-1.5 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
              >
                Open Public Verification Check
              </button>
            </div>

            <dl className="space-y-2 text-xs">
              <div><dt className="text-slate-500">Reference</dt><dd className="font-mono text-slate-900 mt-0.5">{doc.uid}</dd></div>
              <div><dt className="text-slate-500">SHA-256 Hash</dt><dd className="font-mono text-xs text-slate-700 break-all mt-0.5">{doc.contentHash}</dd></div>
              <div><dt className="text-slate-500">Print Audit</dt><dd className="font-mono text-slate-900 mt-0.5">{doc.printCount} printed</dd></div>
            </dl>

            {isSignedIn && !doc.cosignedByName && doc.status !== 'VOID' && (
              canCosign ? (
                <button
                  type="button"
                  onClick={onCosign}
                  className="w-full rounded-md bg-navy py-2 text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
                >
                  Apply Attending Co-Signature
                </button>
              ) : (
                <p className="text-xs text-slate-500 border border-slate-200 rounded-md bg-slate-50 px-3 py-2">
                  {cosignDisabledReason || 'A second attending clinician is required to co-sign.'}
                </p>
              )
            )}
          </div>
        )}

        {activeTab === 'dms' && (
          <div className="space-y-4">
            {edmsNotice && (
              <div className="rounded-md border border-teal-clinical/40 bg-emerald-50/60 px-2.5 py-2 text-xs font-medium text-navy">
                {edmsNotice}
              </div>
            )}

            {/* 1. X.509 PKI Digital Seal */}
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-navy">
                <FileKey2 className="w-3.5 h-3.5 text-navy" />
                X.509 PKI Digital Seal
              </div>
              <p className="text-xs text-slate-600">
                Export an official PDF sealed with the Hospital RSA-2048 X.509 CA and tamper-evident page digest.
              </p>
              {isSignedIn && canSignPki(currentUserRole) ? (
                <button
                  type="button"
                  disabled={pkiBusy}
                  onClick={() => void handlePkiSignDoc()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-navy py-1.5 text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-50 cursor-pointer"
                >
                  <FileKey2 className="w-3.5 h-3.5 text-white" />
                  {pkiBusy ? 'Sealing PDF…' : 'Sign & Download PKI PDF'}
                </button>
              ) : (
                <p className="text-xs text-slate-500">
                  Authorized physicians, nurses, records officers, or admins can apply X.509 seals.
                </p>
              )}
            </div>

            {/* 2. Cross-Document Links */}
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-navy">
                  <Link2 className="w-3.5 h-3.5 text-navy" />
                  Related Records ({docLinks.length})
                </div>
                <span className="font-mono text-xs text-slate-500">Doc #{doc.id}</span>
              </div>
              {docLinks.length === 0 ? (
                <p className="text-xs text-slate-500">{t('wsx.collabNoLinks')}</p>
              ) : (
                <ul className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-md">
                  {docLinks.map((lk) => {
                    const isOutgoing = lk.sourceType === 'DOCUMENT' && lk.sourceId === doc.id;
                    const peerType = isOutgoing ? lk.targetType : lk.sourceType;
                    const peerId = isOutgoing ? lk.targetId : lk.sourceId;
                    const peerLabel = isOutgoing
                      ? lk.targetTitle || lk.targetUid || ''
                      : lk.sourceTitle || lk.sourceUid || '';
                    return (
                      <li key={lk.id} className="px-2 py-1.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-bold text-navy">
                            {isOutgoing ? '→ ' : '← '}
                            {lk.relationType.replace(/_/g, ' ')}
                          </div>
                          <div className="truncate text-slate-700">
                            {peerType} #{peerId}
                            {peerLabel ? ` · ${peerLabel}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {peerType === 'DOCUMENT' && onOpenDocument && (
                            <button
                              type="button"
                              onClick={() => onOpenDocument(peerId)}
                              className="text-xs font-semibold text-teal-clinical hover:underline cursor-pointer"
                            >
                              Open
                            </button>
                          )}
                          {isSignedIn && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteDocLink(lk.id)}
                              className="text-red-700 hover:underline cursor-pointer"
                              title="Remove link"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {isSignedIn && (
                <form onSubmit={handleAddDocLink} className="space-y-1.5 pt-1 border-t border-slate-200">
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={linkTargetType}
                      onChange={(e) => setLinkTargetType(e.target.value as 'DOCUMENT' | 'VAULT_FILE')}
                      className="rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
                    >
                      <option value="DOCUMENT">Document</option>
                      <option value="VAULT_FILE">Vault File</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={linkTargetId}
                      onChange={(e) => setLinkTargetId(e.target.value)}
                      placeholder="Target ID"
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                    />
                  </div>
                  <div className="flex gap-1.5">
                    <select
                      value={linkRelation}
                      onChange={(e) =>
                        setLinkRelation(
                          e.target.value as
                            | 'REFERS_TO'
                            | 'SUPPORTS'
                            | 'SUPERSEDES'
                            | 'CONSENT_FOR'
                            | 'ATTACHMENT_OF'
                            | 'COUNTER_REFERRAL',
                        )
                      }
                      className="flex-1 min-w-0 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
                    >
                      <option value="REFERS_TO">Refers To</option>
                      <option value="SUPPORTS">Supports</option>
                      <option value="CONSENT_FOR">Consent For</option>
                      <option value="ATTACHMENT_OF">Attachment Of</option>
                      <option value="SUPERSEDES">Supersedes</option>
                      <option value="COUNTER_REFERRAL">Counter-Referral</option>
                    </select>
                    <button
                      type="submit"
                      disabled={!linkTargetId}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-navy text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-white" />
                      Link
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* 3. Per-Document ACL / VIP Break-Glass */}
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-navy">
                <Lock className="w-3.5 h-3.5 text-navy" />
                Per-Document ACL ({docAcls.length})
              </div>
              {docAcls.length === 0 ? (
                <p className="text-xs text-slate-500">Default hospital RBAC applies (no overrides).</p>
              ) : (
                <ul className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-md">
                  {docAcls.map((a) => (
                    <li key={a.id} className="px-2 py-1.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-bold text-navy">
                          {a.permission}
                          {a.isRestrictedMode ? ' · VIP LOCK' : ''}
                        </div>
                        <div className="truncate text-slate-700">
                          {a.granteeType === 'ROLE' ? 'Role: ' : ''}
                          {a.granteeValue}
                        </div>
                      </div>
                      {isSignedIn && canManageResourceAcls(currentUserRole) && (
                        <button
                          type="button"
                          onClick={() => void handleRevokeDocAcl(a.id)}
                          className="text-red-700 hover:underline shrink-0 cursor-pointer"
                          title="Revoke ACL"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {isSignedIn && canManageResourceAcls(currentUserRole) && (
                <form onSubmit={handleGrantDocAcl} className="space-y-1.5 pt-1 border-t border-slate-200">
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={aclGranteeType}
                      onChange={(e) => setAclGranteeType(e.target.value as 'ROLE' | 'USER_EMAIL')}
                      className="rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
                    >
                      <option value="ROLE">Role</option>
                      <option value="USER_EMAIL">User Email</option>
                    </select>
                    <select
                      value={aclPermission}
                      onChange={(e) => setAclPermission(e.target.value as 'VIEW' | 'EDIT' | 'ADMIN' | 'DENY')}
                      className="rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
                    >
                      <option value="DENY">DENY</option>
                      <option value="VIEW">VIEW</option>
                      <option value="EDIT">EDIT</option>
                      <option value="ADMIN">ADMIN</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={aclGranteeValue}
                    onChange={(e) => setAclGranteeValue(e.target.value)}
                    placeholder={aclGranteeType === 'ROLE' ? 'e.g. NURSE or CLINICIAN' : 'user@hospital.org'}
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aclRestricted}
                      onChange={(e) => setAclRestricted(e.target.checked)}
                    />
                    VIP Restricted Mode (explicit allowlist only)
                  </label>
                  <button
                    type="submit"
                    disabled={!aclGranteeValue.trim()}
                    className="w-full rounded-md bg-navy py-1.5 text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-40 cursor-pointer"
                  >
                    Apply Document ACL Rule
                  </button>
                </form>
              )}
            </div>

            {/* 4. 4-Eyes Records Disposition */}
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-navy">
                <Scale className="w-3.5 h-3.5 text-navy" />
                4-Eyes Retention Disposition
              </div>
              {doc.legalHold ? (
                <p className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-2 py-1.5">
                  Protected by Active Legal Hold — disposition is blocked.
                </p>
              ) : isSignedIn && canApproveDisposition(currentUserRole) ? (
                <button
                  type="button"
                  disabled={dispBusy}
                  onClick={() => void handleQueueDocDisposition()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-navy bg-white py-1.5 text-xs font-semibold text-navy hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                >
                  <Scale className="w-3.5 h-3.5 text-navy" />
                  {dispBusy ? 'Queueing…' : 'Queue for 4-Eyes Disposition'}
                </button>
              ) : (
                <p className="text-xs text-slate-500">
                  Records Officers and Admins can queue documents for dual-signoff disposition.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
