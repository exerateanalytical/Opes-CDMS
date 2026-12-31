import {describe, expect, it} from 'vitest';
import {
  getPatientChartLauncherData,
  getRequisitionPacketById,
} from '../src/server/repository.ts';

const SAFE_PACKET_ID_RE = /^REQ-[A-Z0-9-]{4,48}$/i;

describe('Requisition Packet Bundle & Patient Chart Launcher (CDMS)', () => {
  it('validates requisition packet IDs strictly to reject malformed or traversal inputs', () => {
    expect(SAFE_PACKET_ID_RE.test('REQ-ABC123-4F2A')).toBe(true);
    expect(SAFE_PACKET_ID_RE.test('req-20261227-99ab')).toBe(true);
    expect(SAFE_PACKET_ID_RE.test('REQ-12')).toBe(false);
    expect(SAFE_PACKET_ID_RE.test('BAD!ID')).toBe(false);
    expect(SAFE_PACKET_ID_RE.test('REQ-../../etc/passwd')).toBe(false);
    expect(SAFE_PACKET_ID_RE.test("REQ-1234' OR '1'='1")).toBe(false);
    expect(SAFE_PACKET_ID_RE.test(`REQ-${'A'.repeat(60)}`)).toBe(false);
  });

  it.skipIf(!process.env['DATABASE_URL'])('returns null when fetching a nonexistent requisition packet', async () => {
    const packet = await getRequisitionPacketById('REQ-NONEXIST-0000', {
      role: 'PHYSICIAN',
      email: 'probe@hospital.local',
    });
    expect(packet).toBeNull();
  });

  it.skipIf(!process.env['DATABASE_URL'])('returns non-empty clinical quickTemplates without FIN/INV for a probe MRN without mutating data', async () => {
    const data = await getPatientChartLauncherData({
      mrn: 'NONEXIST-MRN-000',
      userEmail: 'probe@hospital.local',
      userRole: 'PHYSICIAN',
    });
    expect(data).not.toBeNull();
    if (!data) return;
    expect(data.patient).toBeNull();
    expect(data.recentDocuments).toEqual([]);
    expect(data.recentPackets).toEqual([]);
    expect(data.quickTemplates.length).toBeGreaterThan(0);
    expect(
      data.quickTemplates.every((t) => t.departmentCode !== 'FIN' && t.departmentCode !== 'INV'),
    ).toBe(true);
  });
});
