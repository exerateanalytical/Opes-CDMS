import {describe, expect, it} from 'vitest';
import {isReadOnlyInspectorRole} from '../src/shared/permissions.ts';
import {listRequisitionTemplates} from '../src/server/repository.ts';

describe('Batch Diagnostic Requisition Packet (CDMS)', () => {
  it('blocks read-only regulatory inspectors from creating requisition packets', () => {
    expect(isReadOnlyInspectorRole('REGULATORY_INSPECTOR')).toBe(true);
    expect(isReadOnlyInspectorRole('PHYSICIAN')).toBe(false);
    expect(isReadOnlyInspectorRole('SURGEON')).toBe(false);
    expect(isReadOnlyInspectorRole('ADMIN')).toBe(false);
    expect(isReadOnlyInspectorRole('NURSE')).toBe(false);
  });

  it.skipIf(!process.env['DATABASE_URL'])('returns active clinical requisition templates with LAB and RAD prioritized and procurement excluded', async () => {
    const data = await listRequisitionTemplates();
    expect(data.templates.length).toBeGreaterThanOrEqual(20);
    expect(data.departmentCounts['LAB']).toBeGreaterThanOrEqual(10);
    expect(data.departmentCounts['RAD']).toBeGreaterThanOrEqual(10);
    expect(data.departmentCounts['FIN']).toBeUndefined();
    expect(data.departmentCounts['INV']).toBeUndefined();
    expect(data.templates[0]?.departmentCode).toBe('LAB');
    expect(data.templates.every((t) => t.departmentCode !== 'FIN' && t.departmentCode !== 'INV')).toBe(true);
  });
});
