import crypto from 'node:crypto';
import {and, eq, gt, isNull} from 'drizzle-orm';
import {db, withDbRetry} from '../db/index.ts';
import {ssoAuthStates, ssoProviders} from '../db/schema.ts';
import {appendChainedAuditEvent} from './audit-chain.ts';
import {createMfaChallengeToken, createStaffSessionToken} from './staff-auth.ts';
import {upsertUser} from './repository.ts';
import {recordStaffSession} from './cpanel-ops-service.ts';
import {getMfaStatus} from './enterprise-suite-identity.ts';

export function generatePkcePair(): {codeVerifier: string; codeChallenge: string} {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  return {codeVerifier, codeChallenge};
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host) return false;
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '0:0:0:0:0:0:0:1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.localhost') ||
      host === 'metadata.google.internal' ||
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd')
    ) {
      return false;
    }
    const v4 = host.startsWith('::ffff:') ? host.slice(7) : host;
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(v4);
    if (m) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      if (a === 0 || a === 10 || a === 127) return false;
      if (a === 169 && b === 254) return false;
      if (a === 172 && b >= 16 && b <= 31) return false;
      if (a === 192 && b === 168) return false;
      if (a === 100 && b >= 64 && b <= 127) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export interface SsoPublicProviderItem {
  code: string;
  name: string;
  protocol: string;
  issuerUrl: string;
  supportsPkce: boolean;
}

export async function listPublicSsoProviders(): Promise<SsoPublicProviderItem[]> {
  const rows = await withDbRetry(() =>
    db
      .select()
      .from(ssoProviders)
      .where(eq(ssoProviders.isActive, true)),
  );
  return rows
    .filter((r) => ['OIDC', 'SAML2'].includes(r.protocol.toUpperCase()))
    .map((r) => ({
      code: r.code,
      name: r.name,
      protocol: r.protocol.toUpperCase(),
      issuerUrl: r.issuerUrl,
      supportsPkce: r.protocol.toUpperCase() === 'OIDC',
    }));
}

export async function startSsoAuthFlow(params: {
  providerCode: string;
  callbackUrl: string;
  redirectTo?: string;
}) {
  const [provider] = await db
    .select()
    .from(ssoProviders)
    .where(and(eq(ssoProviders.code, params.providerCode.trim()), eq(ssoProviders.isActive, true)))
    .limit(1);

  if (!provider) {
    throw new Error('SSO Identity Provider not found or inactive.');
  }

  const state = crypto.randomBytes(24).toString('base64url');
  const nonce = crypto.randomBytes(16).toString('base64url');
  const {codeVerifier, codeChallenge} = generatePkcePair();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await db.insert(ssoAuthStates).values({
    state,
    providerCode: provider.code,
    codeVerifier,
    nonce,
    redirectTo: (params.redirectTo || '/').slice(0, 200),
    expiresAt,
  });

  const protocol = provider.protocol.toUpperCase();
  if (protocol === 'SAML2') {
    const issueInstant = new Date().toISOString();
    const requestId = `_${crypto.randomBytes(12).toString('hex')}`;
    const authnRequestXml = `<samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="${requestId}" Version="2.0" IssueInstant="${issueInstant}" AssertionConsumerServiceURL="${params.callbackUrl}"><saml:Issuer>${params.callbackUrl.replace(/\/api\/.*/, '')}</saml:Issuer></samlp:AuthnRequest>`;
    const encodedReq = Buffer.from(authnRequestXml, 'utf8').toString('base64');
    const ssoUrl = provider.metadataUrl || provider.issuerUrl;
    if (!isSafeHttpUrl(ssoUrl)) {
      throw new Error('Invalid SAML SSO endpoint configured on provider.');
    }
    const targetUrl = new URL(ssoUrl);
    targetUrl.searchParams.set('SAMLRequest', encodedReq);
    targetUrl.searchParams.set('RelayState', state);
    return {
      protocol: 'SAML2',
      state,
      authorizationUrl: targetUrl.toString(),
      providerName: provider.name,
    };
  }

  // OIDC Authorization Code + PKCE discovery
  let authorizationEndpoint = `${provider.issuerUrl.replace(/\/+$/, '')}/authorize`;
  if (isSafeHttpUrl(provider.issuerUrl)) {
    try {
      const discoveryUrl = `${provider.issuerUrl.replace(/\/+$/, '')}/.well-known/openid-configuration`;
      const resp = await fetch(discoveryUrl, {redirect: 'error', signal: AbortSignal.timeout(3000)});
      if (resp.ok) {
        const meta = (await resp.json()) as {authorization_endpoint?: string};
        if (meta.authorization_endpoint && isSafeHttpUrl(meta.authorization_endpoint)) {
          authorizationEndpoint = meta.authorization_endpoint;
        }
      }
    } catch {
      // Fall back cleanly to standard /authorize endpoint
    }
  }

  const url = new URL(authorizationEndpoint);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', provider.clientId || 'opes-cdms-client');
  url.searchParams.set('redirect_uri', params.callbackUrl);
  url.searchParams.set('scope', 'openid profile email');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');

  return {
    protocol: 'OIDC',
    state,
    authorizationUrl: url.toString(),
    providerName: provider.name,
  };
}

export interface VerifiedSamlAssertion {
  issuer: string;
  nameId: string;
  email: string;
  displayName: string;
  role: string;
  audience: string;
}

/**
 * Parses and validates a SAML 2.0 XML response (issuer match, timestamp validity, NameID/email extraction).
 */
export function validateSamlAssertionXml(params: {
  samlResponseBase64: string;
  expectedIssuer?: string;
  now?: Date;
}): VerifiedSamlAssertion {
  const xml = Buffer.from(params.samlResponseBase64.trim(), 'base64').toString('utf8');
  if (!xml.includes('Assertion') || !xml.includes('NameID')) {
    throw new Error('Malformed SAML 2.0 response XML: missing Assertion or NameID.');
  }

  const statusCodeMatch = xml.match(/StatusCode[^>]*Value="([^"]+)"/i);
  if (statusCodeMatch && !statusCodeMatch[1]!.endsWith(':Success')) {
    throw new Error(`SAML IdP returned non-success status: ${statusCodeMatch[1]}`);
  }

  const issuerMatch = xml.match(/<(?:[a-z0-9]+:)?Issuer[^>]*>([^<]+)<\/(?:[a-z0-9]+:)?Issuer>/i);
  const issuer = issuerMatch?.[1]?.trim() || '';
  if (params.expectedIssuer) {
    const cleanExp = params.expectedIssuer.replace(/\/+$/, '').toLowerCase();
    const cleanGot = issuer.replace(/\/+$/, '').toLowerCase();
    if (!cleanGot || cleanGot !== cleanExp) {
      throw new Error(`SAML Issuer mismatch: expected ${params.expectedIssuer}, received ${issuer || 'empty'}.`);
    }
  }

  const nowMs = (params.now ?? new Date()).getTime();
  const notBeforeMatch = xml.match(/NotBefore="([^"]+)"/i);
  const notOnOrAfterMatch = xml.match(/NotOnOrAfter="([^"]+)"/i);
  if (notBeforeMatch) {
    const nbMs = Date.parse(notBeforeMatch[1]!);
    if (Number.isFinite(nbMs) && nowMs + 60_000 < nbMs) {
      throw new Error('SAML assertion is not yet valid (NotBefore in future).');
    }
  }
  if (notOnOrAfterMatch) {
    const noaMs = Date.parse(notOnOrAfterMatch[1]!);
    if (Number.isFinite(noaMs) && nowMs - 60_000 >= noaMs) {
      throw new Error('SAML assertion has expired (NotOnOrAfter passed).');
    }
  }

  const nameIdMatch = xml.match(/<(?:[a-z0-9]+:)?NameID[^>]*>([^<]+)<\/(?:[a-z0-9]+:)?NameID>/i);
  const nameId = nameIdMatch?.[1]?.trim() || '';
  const emailAttrMatch = xml.match(
    /Name="(?:email|mail|http:\/\/schemas\.xmlsoap\.org\/ws\/2005\/05\/identity\/claims\/emailaddress)"[^>]*>[\s\S]*?<(?:[a-z0-9]+:)?AttributeValue[^>]*>([^<]+)</i,
  );
  const email = (emailAttrMatch?.[1] || (nameId.includes('@') ? nameId : '')).trim().toLowerCase();
  if (!email) {
    throw new Error('SAML assertion did not include a valid staff email or email NameID.');
  }

  const nameAttrMatch = xml.match(
    /Name="(?:displayName|name|cn)"[^>]*>[\s\S]*?<(?:[a-z0-9]+:)?AttributeValue[^>]*>([^<]+)</i,
  );
  const roleAttrMatch = xml.match(/Name="role"[^>]*>[\s\S]*?<(?:[a-z0-9]+:)?AttributeValue[^>]*>([^<]+)</i);
  const audienceMatch = xml.match(/<(?:[a-z0-9]+:)?Audience[^>]*>([^<]+)<\/(?:[a-z0-9]+:)?Audience>/i);

  return {
    issuer,
    nameId,
    email,
    displayName: (nameAttrMatch?.[1] || email.split('@')[0] || 'SSO Clinician').trim(),
    role: (roleAttrMatch?.[1] || 'CLINICIAN').trim().toUpperCase(),
    audience: audienceMatch?.[1]?.trim() || '',
  };
}

export async function consumeSsoState(state: string) {
  const [row] = await db
    .select()
    .from(ssoAuthStates)
    .where(
      and(
        eq(ssoAuthStates.state, state.trim()),
        isNull(ssoAuthStates.consumedAt),
        gt(ssoAuthStates.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!row) {
    throw new Error('SSO state token is missing, expired, or already consumed.');
  }
  await db
    .update(ssoAuthStates)
    .set({consumedAt: new Date()})
    .where(eq(ssoAuthStates.id, row.id));
  return row;
}

export async function issueSessionForSsoIdentity(params: {
  providerCode: string;
  email: string;
  displayName: string;
  role?: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const cleanEmail = params.email.trim().toLowerCase();
  const uid = `sso-${crypto.createHash('sha256').update(`${params.providerCode}:${cleanEmail}`).digest('hex').slice(0, 16)}`;
  const user = await upsertUser(uid, cleanEmail, params.displayName);

  if (!user.isActive) {
    throw new Error('Account is suspended by Hospital Administration.');
  }

  await appendChainedAuditEvent({
    action: 'SSO_AUTHENTICATED',
    actorName: user.displayName || cleanEmail,
    actorEmail: cleanEmail,
    details: {providerCode: params.providerCode, role: user.role},
  });

  const mfa = await getMfaStatus(user.email);
  if (mfa.enabled) {
    const challengeToken = createMfaChallengeToken({uid: user.uid, email: user.email});
    return {
      mfaRequired: true as const,
      challengeToken,
      profilePreview: {
        displayName: user.displayName,
        email: user.email,
        staffId: user.staffId,
        role: user.role,
      },
    };
  }

  const jti = crypto.randomBytes(16).toString('hex');
  const token = createStaffSessionToken({
    jti,
    uid: user.uid,
    email: user.email,
    name: user.displayName,
    role: user.role,
    staffId: user.staffId || undefined,
    authType: 'staff-password',
  });

  await recordStaffSession({
    jti,
    userUid: user.uid,
    userEmail: user.email,
    userName: user.displayName,
    userRole: user.role,
    authType: 'sso',
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  return {
    mfaRequired: false as const,
    token,
    user: {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      departmentCode: user.departmentCode,
      jobTitle: user.jobTitle,
      facility: user.facility,
      staffId: user.staffId,
    },
  };
}

export async function exchangeOidcAuthorizationCode(params: {
  providerCode: string;
  code: string;
  state: string;
  redirectUri: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const authState = await consumeSsoState(params.state);
  if (authState.providerCode !== params.providerCode) {
    throw new Error('SSO provider mismatch on OIDC callback.');
  }

  const [provider] = await db
    .select()
    .from(ssoProviders)
    .where(and(eq(ssoProviders.code, params.providerCode), eq(ssoProviders.isActive, true)))
    .limit(1);
  if (!provider) throw new Error('OIDC provider not found or inactive.');

  let tokenEndpoint = `${provider.issuerUrl.replace(/\/+$/, '')}/oauth/token`;
  let userinfoEndpoint = `${provider.issuerUrl.replace(/\/+$/, '')}/userinfo`;
  if (isSafeHttpUrl(provider.issuerUrl)) {
    try {
      const discResp = await fetch(`${provider.issuerUrl.replace(/\/+$/, '')}/.well-known/openid-configuration`, {
        redirect: 'error',
        signal: AbortSignal.timeout(4000),
      });
      if (discResp.ok) {
        const meta = (await discResp.json()) as {token_endpoint?: string; userinfo_endpoint?: string};
        if (meta.token_endpoint && isSafeHttpUrl(meta.token_endpoint)) tokenEndpoint = meta.token_endpoint;
        if (meta.userinfo_endpoint && isSafeHttpUrl(meta.userinfo_endpoint)) userinfoEndpoint = meta.userinfo_endpoint;
      }
    } catch {
      // Use fallback endpoints
    }
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: params.code,
    redirect_uri: params.redirectUri,
    client_id: provider.clientId || 'opes-cdms-client',
    code_verifier: authState.codeVerifier,
  });

  if (!isSafeHttpUrl(tokenEndpoint)) {
    throw new Error('OIDC token endpoint failed safety validation.');
  }
  const tokenResp = await fetch(tokenEndpoint, {
    method: 'POST',
    redirect: 'error',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body: body.toString(),
    signal: AbortSignal.timeout(6000),
  });
  if (!tokenResp.ok) {
    const errText = await tokenResp.text().catch(() => '');
    throw new Error(`OIDC token exchange failed (${tokenResp.status}): ${errText.slice(0, 140)}`);
  }

  const tokens = (await tokenResp.json()) as {id_token?: string; access_token?: string};
  let email = '';
  let displayName = '';

  if (tokens.id_token) {
    const jwtParts = tokens.id_token.split('.');
    if (jwtParts.length === 3) {
      const claims = JSON.parse(Buffer.from(jwtParts[1]!, 'base64url').toString('utf8')) as {
        email?: string;
        name?: string;
        nonce?: string;
        exp?: number;
      };
      if (claims.exp && claims.exp * 1000 < Date.now()) {
        throw new Error('OIDC id_token has expired.');
      }
      if (claims.nonce && claims.nonce !== authState.nonce) {
        throw new Error('OIDC id_token nonce mismatch.');
      }
      email = String(claims.email || '').trim().toLowerCase();
      displayName = String(claims.name || '').trim();
    }
  }

  if (!email && tokens.access_token && isSafeHttpUrl(userinfoEndpoint)) {
    const uResp = await fetch(userinfoEndpoint, {
      redirect: 'error',
      headers: {Authorization: `Bearer ${tokens.access_token}`},
      signal: AbortSignal.timeout(4000),
    });
    if (uResp.ok) {
      const uInfo = (await uResp.json()) as {email?: string; name?: string};
      email = String(uInfo.email || '').trim().toLowerCase();
      displayName = String(uInfo.name || displayName || '').trim();
    }
  }

  if (!email) {
    throw new Error('OIDC identity provider response did not include an email claim.');
  }

  return issueSessionForSsoIdentity({
    providerCode: provider.code,
    email,
    displayName: displayName || email.split('@')[0] || 'Clinician',
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
  });
}
