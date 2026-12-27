import {createHash, randomBytes} from 'node:crypto';
import {eq, or, sql} from 'drizzle-orm';
import {db} from '../db/index.ts';
import {platformSettings, users} from '../db/schema.ts';
import type {UserProfile} from '../shared/types.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {getMfaStatus, verifyMfaChallenge} from './enterprise-suite-identity.ts';
import {
  createMfaChallengeToken,
  createStaffSessionToken,
  hashSecret,
  verifyMfaChallengeToken,
  verifySecret,
} from './staff-auth.ts';

function mapUserProfile(row: typeof users.$inferSelect): UserProfile {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    departmentCode: row.departmentCode,
    jobTitle: row.jobTitle,
    facility: row.facility,
    education: row.education,
    licenseNumber: row.licenseNumber,
    licensingBody: row.licensingBody,
    phone: row.phone,
    signatureDataUrl: row.signatureDataUrl,
    staffId: row.staffId,
    hasPin: Boolean(row.pinHash),
    hasPassword: Boolean(row.passwordHash),
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function provisionStaffCredential(input: {
  email: string;
  staffId: string;
  displayName: string;
  role: string;
  departmentCode?: string | null;
  jobTitle?: string;
  password?: string;
  pin?: string;
  isActive?: boolean;
  actorName: string;
  actorEmail: string;
}): Promise<UserProfile> {
  const emailNorm = input.email.trim().toLowerCase();
  const staffIdNorm = input.staffId.trim().toUpperCase();
  const roleNorm = input.role.trim().toUpperCase();

  const existing = await db
    .select()
    .from(users)
    .where(
      or(
        sql`lower(${users.email}) = ${emailNorm}`,
        staffIdNorm ? sql`upper(${users.staffId}) = ${staffIdNorm}` : sql`false`,
      ),
    )
    .limit(1);

  const passwordHash = input.password?.trim() ? hashSecret(input.password.trim()) : undefined;
  const pinHash = input.pin?.trim() ? hashSecret(input.pin.trim()) : undefined;

  let saved: typeof users.$inferSelect;
  if (existing[0]) {
    const [updated] = await db
      .update(users)
      .set({
        email: emailNorm,
        staffId: staffIdNorm || existing[0].staffId,
        displayName: input.displayName.trim() || existing[0].displayName,
        role: roleNorm,
        departmentCode: input.departmentCode !== undefined ? input.departmentCode : existing[0].departmentCode,
        jobTitle: input.jobTitle !== undefined ? input.jobTitle.trim() : existing[0].jobTitle,
        ...(passwordHash ? {passwordHash} : {}),
        ...(pinHash ? {pinHash} : {}),
        ...(input.isActive !== undefined ? {isActive: input.isActive} : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing[0].id))
      .returning();
    saved = updated!;
  } else {
    const generatedUid = `staff-${createHash('sha256').update(emailNorm).digest('hex').slice(0, 20)}`;
    const [created] = await db
      .insert(users)
      .values({
        uid: generatedUid,
        email: emailNorm,
        staffId: staffIdNorm,
        displayName: input.displayName.trim() || emailNorm.split('@')[0] || 'Staff',
        role: roleNorm,
        departmentCode: input.departmentCode ?? null,
        jobTitle: input.jobTitle?.trim() ?? '',
        passwordHash: passwordHash ?? '',
        pinHash: pinHash ?? '',
        isActive: input.isActive ?? true,
      })
      .returning();
    saved = created!;
  }

  await appendChainedAuditEvent({
    documentId: null,
    action: 'STAFF_CREDENTIALS_UPDATED',
    actorName: input.actorName,
    actorEmail: input.actorEmail,
    details: {
      targetEmail: saved.email,
      staffId: saved.staffId,
      role: saved.role,
      passwordSet: Boolean(passwordHash),
      pinSet: Boolean(pinHash),
      isActive: saved.isActive,
    },
  });

  return mapUserProfile(saved);
}

export async function setOwnWardPin(input: {
  uid: string;
  email: string;
  pin: string;
  staffId?: string;
}): Promise<UserProfile | null> {
  const pinHash = hashSecret(input.pin.trim());
  const cleanStaffId = input.staffId?.trim().toUpperCase();
  const [updated] = await db
    .update(users)
    .set({
      pinHash,
      ...(cleanStaffId ? {staffId: cleanStaffId} : {}),
      updatedAt: new Date(),
    })
    .where(or(eq(users.uid, input.uid), sql`lower(${users.email}) = ${input.email.toLowerCase()}`))
    .returning();
  return updated ? mapUserProfile(updated) : null;
}

export type StaffLoginResult =
  | {mfaRequired?: false; token: string; profile: UserProfile}
  | {
      mfaRequired: true;
      challengeToken: string;
      profilePreview: {displayName: string; email: string; staffId: string; role: string};
    };

export async function authenticateStaffLogin(input: {
  identifier: string;
  password: string;
}): Promise<StaffLoginResult | null> {
  const raw = input.identifier.trim();
  const lower = raw.toLowerCase();
  const upper = raw.toUpperCase();
  const [userRow] = await db
    .select()
    .from(users)
    .where(
      or(
        sql`lower(${users.email}) = ${lower}`,
        sql`upper(${users.staffId}) = ${upper}`,
        sql`lower(split_part(${users.email}, '@', 1)) = ${lower}`,
      ),
    )
    .limit(1);

  if (!userRow || !userRow.isActive || !userRow.passwordHash) {
    return null;
  }
  if (!verifySecret(input.password, userRow.passwordHash)) {
    return null;
  }

  // Enforce TOTP MFA when enabled for this staff account
  const mfa = await getMfaStatus(userRow.email);
  if (mfa.enabled) {
    const challengeToken = createMfaChallengeToken({uid: userRow.uid, email: userRow.email});
    await appendChainedAuditEvent({
      documentId: null,
      action: 'STAFF_MFA_CHALLENGE_ISSUED',
      actorName: userRow.displayName || userRow.email,
      actorEmail: userRow.email,
      details: {staffId: userRow.staffId, role: userRow.role},
    });
    return {
      mfaRequired: true,
      challengeToken,
      profilePreview: {
        displayName: userRow.displayName || userRow.email,
        email: userRow.email,
        staffId: userRow.staffId || '',
        role: userRow.role,
      },
    };
  }

  const token = createStaffSessionToken({
    uid: userRow.uid,
    email: userRow.email,
    name: userRow.displayName || userRow.email,
    role: userRow.role,
    staffId: userRow.staffId || undefined,
    authType: 'staff-password',
  });

  await appendChainedAuditEvent({
    documentId: null,
    action: 'STAFF_PASSWORD_SIGNIN',
    actorName: userRow.displayName || userRow.email,
    actorEmail: userRow.email,
    details: {staffId: userRow.staffId, role: userRow.role},
  });

  return {mfaRequired: false, token, profile: mapUserProfile(userRow)};
}

export async function completeStaffMfaLogin(input: {
  challengeToken: string;
  code: string;
}): Promise<{token: string; profile: UserProfile; verifiedVia: string} | null> {
  const challenge = verifyMfaChallengeToken(input.challengeToken.trim());
  if (!challenge) return null;

  const [userRow] = await db
    .select()
    .from(users)
    .where(eq(users.uid, challenge.uid))
    .limit(1);
  if (!userRow || !userRow.isActive) return null;

  const check = await verifyMfaChallenge(userRow.email, input.code);
  if (!check.verified) return null;

  const token = createStaffSessionToken({
    uid: userRow.uid,
    email: userRow.email,
    name: userRow.displayName || userRow.email,
    role: userRow.role,
    staffId: userRow.staffId || undefined,
    authType: 'staff-password',
  });

  await appendChainedAuditEvent({
    documentId: null,
    action: 'STAFF_MFA_SIGNIN',
    actorName: userRow.displayName || userRow.email,
    actorEmail: userRow.email,
    details: {staffId: userRow.staffId, role: userRow.role, verifiedVia: check.via},
  });

  return {token, profile: mapUserProfile(userRow), verifiedVia: check.via};
}

export async function authenticateStaffPinSwitch(input: {
  identifier: string;
  pin: string;
  previousActorEmail?: string;
  auditAction?: 'WARD_PIN_SWITCH' | 'STAFF_PIN_SIGNIN';
}): Promise<{token: string; profile: UserProfile} | null> {
  const raw = input.identifier.trim();
  const lower = raw.toLowerCase();
  const upper = raw.toUpperCase();
  const [userRow] = await db
    .select()
    .from(users)
    .where(
      or(
        sql`lower(${users.email}) = ${lower}`,
        sql`upper(${users.staffId}) = ${upper}`,
        sql`lower(split_part(${users.email}, '@', 1)) = ${lower}`,
      ),
    )
    .limit(1);

  if (!userRow || !userRow.isActive || !userRow.pinHash) {
    return null;
  }
  if (!verifySecret(input.pin.trim(), userRow.pinHash)) {
    return null;
  }

  const token = createStaffSessionToken({
    uid: userRow.uid,
    email: userRow.email,
    name: userRow.displayName || userRow.email,
    role: userRow.role,
    staffId: userRow.staffId || undefined,
    authType: 'pin-switch',
  });

  await appendChainedAuditEvent({
    documentId: null,
    action: input.auditAction ?? 'WARD_PIN_SWITCH',
    actorName: userRow.displayName || userRow.email,
    actorEmail: userRow.email,
    details: {
      staffId: userRow.staffId,
      role: userRow.role,
      ...(input.previousActorEmail ? {previousOperator: input.previousActorEmail} : {}),
    },
  });

  return {token, profile: mapUserProfile(userRow)};
}

export interface DemoAccountSpec {
  role:
    | 'ADMIN'
    | 'PHYSICIAN'
    | 'NURSE'
    | 'EXECUTIVE'
    | 'PRINCIPAL_INVESTIGATOR'
    | 'CRA_MONITOR'
    | 'DATA_MANAGER'
    | 'REGULATORY_INSPECTOR'
    | 'API_DEVELOPER';
  staffId: string;
  email: string;
  displayName: string;
  jobTitle: string;
  departmentCode: string | null;
  category: 'HOSPITAL_CDMS' | 'RESEARCH_AND_API';
  dashboardLabel: string;
}

export const DEMO_ACCOUNT_SPECS: DemoAccountSpec[] = [
  {
    role: 'ADMIN',
    staffId: 'STF-101',
    email: 'admin@opeshealth.demo',
    displayName: 'Dr. Samuel Okafor',
    jobTitle: 'Hospital Administrator',
    departmentCode: 'ADMIN',
    category: 'HOSPITAL_CDMS',
    dashboardLabel: 'Full CDMS + Admin Console',
  },
  {
    role: 'PHYSICIAN',
    staffId: 'STF-104',
    email: 'dr.mensah@opeshealth.demo',
    displayName: 'Dr. Amara Mensah',
    jobTitle: 'Attending Physician',
    departmentCode: 'IM',
    category: 'HOSPITAL_CDMS',
    dashboardLabel: 'Clinical Charting & Co-Sign',
  },
  {
    role: 'NURSE',
    staffId: 'STF-208',
    email: 'nurse.ada@opeshealth.demo',
    displayName: 'Adaeze Nwosu',
    jobTitle: 'Ward Charge Nurse',
    departmentCode: 'NURS',
    category: 'HOSPITAL_CDMS',
    dashboardLabel: 'Nursing Flowsheets & Ward PIN',
  },
  {
    role: 'EXECUTIVE',
    staffId: 'STF-102',
    email: 'director@opeshealth.demo',
    displayName: 'Dr. David Boateng',
    jobTitle: 'Medical Director / HIM Lead',
    departmentCode: 'ADMIN',
    category: 'HOSPITAL_CDMS',
    dashboardLabel: 'Executive Compliance & HIM',
  },
  {
    role: 'PRINCIPAL_INVESTIGATOR',
    staffId: 'RES-301',
    email: 'pi@opeshealth.demo',
    displayName: 'Prof. Dr. Samuel Okafor, PI',
    jobTitle: 'Principal Investigator (EDC / Trials)',
    departmentCode: 'EDC',
    category: 'RESEARCH_AND_API',
    dashboardLabel: 'PI Trial Command & Part 11 Sign-Off',
  },
  {
    role: 'CRA_MONITOR',
    staffId: 'RES-302',
    email: 'cra@opeshealth.demo',
    displayName: 'Claire Mbarga, CRA',
    jobTitle: 'Senior CRA Monitor & eTMF QA',
    departmentCode: 'ETMF',
    category: 'RESEARCH_AND_API',
    dashboardLabel: 'CRA SDV, eTMF QC & Gap Audit',
  },
  {
    role: 'DATA_MANAGER',
    staffId: 'RES-303',
    email: 'dm@opeshealth.demo',
    displayName: 'Dr. Jean-Luc Tchoua',
    jobTitle: 'Clinical Data Manager (EDC / CDISC)',
    departmentCode: 'EDC',
    category: 'RESEARCH_AND_API',
    dashboardLabel: 'EDC Edit Checks, CDISC & DB Lock',
  },
  {
    role: 'REGULATORY_INSPECTOR',
    staffId: 'INS-401',
    email: 'inspector@opeshealth.demo',
    displayName: 'Dr. Fatima Bello',
    jobTitle: 'Regulatory Inspector (Read-Only)',
    departmentCode: 'ETMF',
    category: 'RESEARCH_AND_API',
    dashboardLabel: 'Read-Only FDA / EMA / WHO Audit',
  },
  {
    role: 'API_DEVELOPER',
    staffId: 'DEV-501',
    email: 'developer@opeshealth.demo',
    displayName: 'Kofi Mensah',
    jobTitle: 'EMR / IHIS API Lead Engineer',
    departmentCode: 'ADMIN',
    category: 'RESEARCH_AND_API',
    dashboardLabel: 'EMR / IHIS Clinical Forms API Console',
  },
];

const ALL_DEMO_ROLE_LIST = DEMO_ACCOUNT_SPECS.map((s) => s.role);

async function getDemoPolicy(): Promise<{enabledRoles: string[]; deletedEmails: string[]}> {
  try {
    const [row] = await db
      .select({
        enabledDemoRoles: platformSettings.enabledDemoRoles,
        deletedDemoEmails: platformSettings.deletedDemoEmails,
      })
      .from(platformSettings)
      .where(eq(platformSettings.slug, 'default'))
      .limit(1);
    if (!row) {
      return {
        enabledRoles: [...ALL_DEMO_ROLE_LIST],
        deletedEmails: [],
      };
    }
    const enabledRoles = Array.isArray(row.enabledDemoRoles)
      ? (row.enabledDemoRoles as string[]).map((r) => String(r).toUpperCase())
      : [...ALL_DEMO_ROLE_LIST];
    const deletedEmails = Array.isArray(row.deletedDemoEmails)
      ? (row.deletedDemoEmails as string[]).map((e) => String(e).toLowerCase())
      : [];
    return {enabledRoles, deletedEmails};
  } catch {
    return {
      enabledRoles: [...ALL_DEMO_ROLE_LIST],
      deletedEmails: [],
    };
  }
}

export async function seedDemoStaffAccounts(forceRole?: string): Promise<void> {
  const configuredPassword = process.env.DEMO_ACCOUNT_PASSWORD?.trim();
  const policy = await getDemoPolicy();
  for (const spec of DEMO_ACCOUNT_SPECS) {
    if (forceRole && spec.role !== forceRole.toUpperCase()) continue;
    if (!forceRole && policy.deletedEmails.includes(spec.email.toLowerCase())) {
      continue;
    }
    const uid = `demo-${spec.role.toLowerCase()}-${createHash('sha256').update(spec.email).digest('hex').slice(0, 12)}`;
    const existing = await db
      .select({id: users.id})
      .from(users)
      .where(
        or(
          eq(users.uid, uid),
          sql`lower(${users.email}) = ${spec.email.toLowerCase()}`,
          sql`upper(${users.staffId}) = ${spec.staffId.toUpperCase()}`,
        ),
      )
      .limit(1);
    if (existing.length > 0) continue;

    const randomPw = configuredPassword || randomBytes(18).toString('base64url');
    const randomPin = String(1000 + (randomBytes(2).readUInt16BE(0) % 9000));
    await db
      .insert(users)
      .values({
        uid,
        email: spec.email,
        staffId: spec.staffId,
        displayName: spec.displayName,
        role: spec.role,
        departmentCode: spec.departmentCode,
        jobTitle: spec.jobTitle,
        facility: 'Opes General Hospital',
        passwordHash: hashSecret(randomPw),
        pinHash: hashSecret(randomPin),
        isActive: true,
      })
      .onConflictDoNothing({target: users.uid});
  }
}

export async function authenticateDemoLogin(roleInput: string): Promise<{token: string; profile: UserProfile} | null> {
  if (process.env.ALLOW_DEMO_LOGIN === 'false') {
    return null;
  }
  const roleUpper = roleInput.trim().toUpperCase();
  const spec = DEMO_ACCOUNT_SPECS.find((item) => item.role === roleUpper);
  if (!spec) {
    return null;
  }

  const policy = await getDemoPolicy();
  if (!policy.enabledRoles.includes(roleUpper) || policy.deletedEmails.includes(spec.email.toLowerCase())) {
    return null;
  }

  let [userRow] = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${spec.email.toLowerCase()}`)
    .limit(1);

  if (!userRow) {
    await seedDemoStaffAccounts();
    [userRow] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${spec.email.toLowerCase()}`)
      .limit(1);
  }

  if (!userRow || !userRow.isActive) {
    return null;
  }

  const token = createStaffSessionToken({
    uid: userRow.uid,
    email: userRow.email,
    name: userRow.displayName || userRow.email,
    role: userRow.role,
    staffId: userRow.staffId || undefined,
    authType: 'staff-password',
  });

  await appendChainedAuditEvent({
    documentId: null,
    action: 'STAFF_DEMO_SIGNIN',
    actorName: userRow.displayName || userRow.email,
    actorEmail: userRow.email,
    details: {staffId: userRow.staffId, role: userRow.role},
  });

  return {token, profile: mapUserProfile(userRow)};
}
