/**
 * @module server/services/opes-routing-enforcer
 *
 * Enforces conditional `routing_escalation_rules` and active `signer_delegations`
 * directly inside the document submission and co-signature workflows.
 */
import {and, eq, gte, lte, sql} from 'drizzle-orm';
import {db} from '../../db/index.ts';
import {documentInstances, routingEscalationRules, signerDelegations} from '../../db/schema.ts';
import {pickEffectiveRoutingRule} from '../../shared/cdms-leadership.ts';
import {dispatchNativeNotification} from './opes-dispatch-service.ts';

export interface AppliedRoutingDecision {
  ruleCode: string;
  ruleName: string;
  requiredExtraRole: string;
  slaHours: number;
  dueAt: string;
  escalationEmail: string;
  delegatedToEmail: string;
  delegatedToName: string;
}

const ROLE_SATISFIES_MAP: Record<string, string[]> = {
  ATTENDING: ['PHYSICIAN', 'ATTENDING', 'SURGEON', 'CONSULTANT', 'DEPT_HEAD', 'MEDICAL_DIRECTOR', 'ADMIN', 'SUPER_ADMIN'],
  DEPT_HEAD: ['DEPT_HEAD', 'MEDICAL_DIRECTOR', 'CHIEF_MEDICAL_OFFICER', 'ADMIN', 'SUPER_ADMIN'],
  RECORDS_OFFICER: ['RECORDS_OFFICER', 'HIM_DIRECTOR', 'COMPLIANCE_OFFICER', 'ADMIN', 'SUPER_ADMIN'],
  ANESTHESIA: ['ANESTHESIOLOGIST', 'ANESTHESIA', 'PHYSICIAN', 'DEPT_HEAD', 'ADMIN', 'SUPER_ADMIN'],
  ADMIN: ['ADMIN', 'SUPER_ADMIN', 'MEDICAL_DIRECTOR'],
};

function normalizeRole(role: string): string {
  return (role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export async function enforceRoutingRuleOnSubmit(input: {
  documentId: number;
  documentUid: string;
  documentTitle: string;
  departmentCode: string;
  documentType: string;
  riskLevel?: string;
  currentApprovalMeta?: Record<string, unknown>;
  actorEmail: string;
}): Promise<AppliedRoutingDecision | null> {
  const rules = await db
    .select()
    .from(routingEscalationRules)
    .where(eq(routingEscalationRules.isActive, true));

  const matched = pickEffectiveRoutingRule(rules, {
    departmentCode: input.departmentCode,
    documentType: input.documentType,
    riskLevel: input.riskLevel || 'STANDARD',
  });
  if (!matched) return null;

  // Check if escalation recipient has an active out-of-office delegation
  let delegatedToEmail = '';
  let delegatedToName = '';
  if (matched.autoDelegateOnLeave && matched.escalationEmail) {
    const now = new Date();
    const [delegation] = await db
      .select()
      .from(signerDelegations)
      .where(
        and(
          eq(signerDelegations.isActive, true),
          eq(signerDelegations.delegatorEmail, matched.escalationEmail.toLowerCase()),
          lte(signerDelegations.startsAt, now),
          gte(signerDelegations.endsAt, now),
        ),
      )
      .limit(1);
    if (delegation) {
      delegatedToEmail = delegation.delegateEmail;
      delegatedToName = delegation.delegateName || delegation.delegateEmail;
    }
  }

  const dueAt = new Date(Date.now() + Math.max(1, matched.slaHours) * 3_600_000).toISOString();
  const decision: AppliedRoutingDecision = {
    ruleCode: matched.ruleCode,
    ruleName: matched.name,
    requiredExtraRole: matched.requiredExtraRole,
    slaHours: matched.slaHours,
    dueAt,
    escalationEmail: matched.escalationEmail,
    delegatedToEmail,
    delegatedToName,
  };

  const nextMeta = {
    ...(input.currentApprovalMeta ?? {}),
    routingRuleApplied: decision,
  };

  await Promise.all([
    db
      .update(documentInstances)
      .set({
        requiresCosign: matched.requiredExtraRole && matched.requiredExtraRole !== 'NONE' ? true : undefined,
        approvalMeta: nextMeta,
        updatedAt: new Date(),
      })
      .where(eq(documentInstances.id, input.documentId)),
    db
      .update(routingEscalationRules)
      .set({hitCount: sql`${routingEscalationRules.hitCount} + 1`, updatedAt: new Date()})
      .where(eq(routingEscalationRules.id, matched.id)),
  ]);

  const notifyRecipient = delegatedToEmail || matched.escalationEmail;
  if (notifyRecipient) {
    void dispatchNativeNotification({
      channel: 'IN_APP',
      category: 'SLA_ESCALATION',
      recipient: notifyRecipient,
      subject: `Routing Rule ${matched.ruleCode}: Review Required`,
      body: `${input.documentUid} (${input.documentTitle}) requires ${matched.requiredExtraRole} co-sign within ${matched.slaHours}h (due ${dueAt.slice(0, 16).replace('T', ' ')} UTC).${delegatedToEmail ? ` Delegated from ${matched.escalationEmail}.` : ''}`,
      referenceCode: input.documentUid,
      metadata: {documentId: input.documentId, ruleCode: matched.ruleCode, requiredExtraRole: matched.requiredExtraRole},
    }).catch(() => {});
  }

  return decision;
}

export function checkRoutingCosignRequirement(input: {
  approvalMeta: unknown;
  signerRole: string;
  signerEmail: string;
}): {allowed: boolean; reason?: string; requiredRole?: string} {
  const meta = (input.approvalMeta ?? {}) as {routingRuleApplied?: AppliedRoutingDecision};
  const applied = meta.routingRuleApplied;
  if (!applied || !applied.requiredExtraRole || applied.requiredExtraRole === 'NONE') {
    return {allowed: true};
  }

  const required = normalizeRole(applied.requiredExtraRole);
  const actual = normalizeRole(input.signerRole);
  const email = (input.signerEmail || '').trim().toLowerCase();

  // Explicit escalation recipient or active delegate always satisfies the rule
  if (
    (applied.escalationEmail && email === applied.escalationEmail.toLowerCase()) ||
    (applied.delegatedToEmail && email === applied.delegatedToEmail.toLowerCase())
  ) {
    return {allowed: true, requiredRole: required};
  }

  const allowedRoles = ROLE_SATISFIES_MAP[required] ?? [required, 'ADMIN', 'SUPER_ADMIN'];
  if (allowedRoles.includes(actual)) {
    return {allowed: true, requiredRole: required};
  }

  return {
    allowed: false,
    requiredRole: required,
    reason: `Routing rule ${applied.ruleCode} (${applied.ruleName}) requires co-signature by role ${required}${applied.delegatedToEmail ? ` or delegate ${applied.delegatedToEmail}` : ''}.`,
  };
}
