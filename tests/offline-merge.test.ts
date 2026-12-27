import {describe, expect, it} from 'vitest';
import {computeOfflineFieldDiffs, mergeFormDataBySelections} from '../src/lib/offline-store.ts';

describe('Offline Sync Field-Level Diff & Conflict Merge', () => {
  it('identifies differing fields while ignoring internal underscore metadata keys', () => {
    const localForm = {
      chief_complaint: 'Fever and chills x3 days',
      temperature: '39.2',
      blood_pressure: '118/74',
      _internal_cache: 'local-only',
    };
    const serverForm = {
      chief_complaint: 'Fever x3 days',
      temperature: '39.2',
      blood_pressure: '122/80',
      lab_notes: 'Malaria RDT Positive',
      _internal_cache: 'server-only',
    };

    const diffs = computeOfflineFieldDiffs(localForm, serverForm);
    const keys = diffs.map((d) => d.key);
    expect(keys).toEqual(['chief_complaint', 'blood_pressure', 'lab_notes']);
    expect(keys).not.toContain('temperature');
    expect(keys).not.toContain('_internal_cache');
  });

  it('merges local and server values per clinician selection', () => {
    const localForm = {
      chief_complaint: 'Fever and rigors',
      blood_pressure: '118/74',
    };
    const serverForm = {
      chief_complaint: 'Fever',
      blood_pressure: '126/82',
      lab_notes: 'Hb 11.4 g/dL',
    };

    const merged = mergeFormDataBySelections(localForm, serverForm, {
      chief_complaint: 'local',
      blood_pressure: 'server',
      lab_notes: 'server',
    });

    expect(merged['chief_complaint']).toBe('Fever and rigors');
    expect(merged['blood_pressure']).toBe('126/82');
    expect(merged['lab_notes']).toBe('Hb 11.4 g/dL');
  });
});
