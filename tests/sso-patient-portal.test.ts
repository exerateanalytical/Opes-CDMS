import {describe, expect, it} from 'vitest';
import {
  createPatientPortalToken,
  verifyPatientPortalToken,
} from '../src/server/patient-portal-rcm.ts';
import {validateSamlAssertionXml} from '../src/server/sso-runtime.ts';

describe('Enterprise SAML 2.0 SSO & Patient Portal Token Isolation', () => {
  it('parses and validates a valid SAML 2.0 assertion with issuer and time window', () => {
    const now = new Date('2026-06-01T12:00:00.000Z');
    const xml = `
      <samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion">
        <saml:Issuer>https://idp.hospital.org/saml</saml:Issuer>
        <samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></samlp:Status>
        <saml:Assertion>
          <saml:Conditions NotBefore="2026-06-01T11:55:00.000Z" NotOnOrAfter="2026-06-01T12:15:00.000Z">
            <saml:AudienceRestriction><saml:Audience>https://cdms.hospital.org</saml:Audience></saml:AudienceRestriction>
          </saml:Conditions>
          <saml:Subject><saml:NameID>dr.mbarga@hospital.org</saml:NameID></saml:Subject>
          <saml:AttributeStatement>
            <saml:Attribute Name="displayName"><saml:AttributeValue>Dr. Pascal Mbarga</saml:AttributeValue></saml:Attribute>
            <saml:Attribute Name="role"><saml:AttributeValue>PHYSICIAN</saml:AttributeValue></saml:Attribute>
          </saml:AttributeStatement>
        </saml:Assertion>
      </samlp:Response>
    `;
    const parsed = validateSamlAssertionXml({
      samlResponseBase64: Buffer.from(xml, 'utf8').toString('base64'),
      expectedIssuer: 'https://idp.hospital.org/saml/',
      now,
    });

    expect(parsed.email).toBe('dr.mbarga@hospital.org');
    expect(parsed.displayName).toBe('Dr. Pascal Mbarga');
    expect(parsed.role).toBe('PHYSICIAN');
  });

  it('rejects expired or wrong-issuer SAML assertions', () => {
    const xml = `
      <samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion">
        <saml:Issuer>https://rogue-idp.example.com</saml:Issuer>
        <saml:Assertion>
          <saml:Conditions NotOnOrAfter="2026-06-01T11:00:00.000Z"/>
          <saml:Subject><saml:NameID>user@hospital.org</saml:NameID></saml:Subject>
        </saml:Assertion>
      </samlp:Response>
    `;
    const b64 = Buffer.from(xml, 'utf8').toString('base64');

    expect(() =>
      validateSamlAssertionXml({
        samlResponseBase64: b64,
        expectedIssuer: 'https://idp.hospital.org',
        now: new Date('2026-06-01T10:30:00.000Z'),
      }),
    ).toThrow(/Issuer mismatch/i);

    expect(() =>
      validateSamlAssertionXml({
        samlResponseBase64: b64,
        now: new Date('2026-06-01T12:00:00.000Z'),
      }),
    ).toThrow(/expired/i);
  });

  it('issues domain-isolated opespat1.* patient portal tokens and rejects staff or tampered tokens', () => {
    const token = createPatientPortalToken({
      mrn: 'mrn-8842',
      opesHealthId: 'ohn-cm-8842',
      fullName: 'Celine Ndongo',
      ttlSeconds: 3600,
    });
    expect(token.startsWith('opespat1.')).toBe(true);

    const decoded = verifyPatientPortalToken(token);
    expect(decoded?.mrn).toBe('MRN-8842');
    expect(decoded?.opesHealthId).toBe('OHN-CM-8842');
    expect(decoded?.sub).toBe('patient');

    // Rejects staff token prefix
    expect(verifyPatientPortalToken('opes1.abc.def')).toBeNull();

    // Rejects tampered signature
    expect(verifyPatientPortalToken(`${token}X`)).toBeNull();
  });
});
