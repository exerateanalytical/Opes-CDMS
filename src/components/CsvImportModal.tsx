import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useMemo, useRef, useState} from 'react';
import {AlertCircle, CheckCircle2, Download, Loader2, Upload, X} from 'lucide-react';
import {
  downloadPatientsCsvTemplate,
  downloadStaffCsvTemplate,
  parsePatientsCsv,
  parseStaffCsv,
  type ParsedPatientRow,
  type ParsedStaffRow,
} from '../lib/csv-import.ts';
import {authFetch} from '../lib/firebase.ts';

interface CsvImportModalProps {
  mode: 'patients' | 'staff';
  onClose: () => void;
  onImported: (message: string) => void;
}

export function CsvImportModal({mode, onClose, onImported}: CsvImportModalProps) {
  const {t} = useLanguage();
  const isStaff = mode === 'staff';
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState('');
  const [patientRows, setPatientRows] = useState<ParsedPatientRow[]>([]);
  const [staffRows, setStaffRows] = useState<ParsedStaffRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validPatientRows = useMemo(() => patientRows.filter((r) => r.valid), [patientRows]);
  const validStaffRows = useMemo(() => staffRows.filter((r) => r.valid), [staffRows]);

  const totalCount = isStaff ? staffRows.length : patientRows.length;
  const validCount = isStaff ? validStaffRows.length : validPatientRows.length;
  const invalidCount = totalCount - validCount;

  const handleFile = async (file: File) => {
    setError(null);
    setFileName(file.name);
    try {
      const text = await file.text();
      if (isStaff) {
        const parsed = parseStaffCsv(text);
        if (parsed.length === 0) {
          setError('No data rows detected. Ensure the CSV has a header row and at least one staff row.');
        }
        setStaffRows(parsed);
      } else {
        const parsed = parsePatientsCsv(text);
        if (parsed.length === 0) {
          setError('No data rows detected. Ensure the CSV has a header row and at least one patient row.');
        }
        setPatientRows(parsed);
      }
    } catch {
      setError('Unable to read the selected CSV file.');
    }
  };

  const handleImport = async () => {
    if (validCount === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      if (isStaff) {
        const res = await authFetch('/api/v1/admin/cpanel/users/bulk-import', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            rows: validStaffRows.map(({valid: _v, error: _e, ...rest}) => rest),
          }),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as {error?: string};
          throw new Error(err.error || 'Bulk staff CSV import failed.');
        }
        const data = (await res.json()) as {
          importedCount: number;
          failedCount: number;
          errors?: Array<{row: number; email: string; error: string}>;
        };
        const suffix =
          data.failedCount > 0
            ? ` (${data.failedCount} row${data.failedCount === 1 ? '' : 's'} failed — check duplicate emails or staff IDs)`
            : '';
        onImported(`Imported ${data.importedCount} staff account${data.importedCount === 1 ? '' : 's'}${suffix}.`);
        onClose();
      } else {
        const res = await authFetch('/api/v1/patients/bulk-import', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            rows: validPatientRows.map(({valid: _v, error: _e, ...rest}) => rest),
          }),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as {error?: string};
          throw new Error(err.error || 'Bulk CSV import failed.');
        }
        const data = (await res.json()) as {importedCount: number; updatedCount: number};
        onImported(
          `Imported ${data.importedCount} new patient(s) and updated ${data.updatedCount}.`,
        );
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-navy">
              {isStaff ? 'Bulk Import Staff Accounts (CSV)' : t('wsx.csvImportTitle')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isStaff
                ? 'Upload up to 200 staff accounts across any of the 14 clinical and administrative roles.'
                : 'Upload up to 500 patient profiles. Matching MRNs update existing records cleanly.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-navy hover:bg-slate-100 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4 text-navy" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed border-slate-300 bg-slate-50 px-4 py-4">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold text-navy truncate">
                {fileName ? `Selected: ${fileName}` : 'Choose a CSV file from your computer'}
              </div>
              <div className="text-xs text-slate-500">
                {isStaff
                  ? 'Required: email, staffId, displayName, role (optional: departmentCode, jobTitle, pin, isActive)'
                  : 'Required: mrn, fullName (optional: dateOfBirth, sex, bloodGroup, phone, emergencyContact, allergies, address, wardUnit, bedLabel, maritalStatus, occupation, motherInitial, indigenceStatus, notes)'}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={isStaff ? downloadStaffCsvTemplate : downloadPatientsCsvTemplate}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-navy" />
                Template CSV
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 text-white" />
                Select CSV
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFile(file);
                }}
              />
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
              <AlertCircle className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {totalCount > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="inline-flex items-center gap-1 font-semibold text-teal-clinical">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {validCount} valid row(s) ready
                </span>
                {invalidCount > 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {invalidCount} row(s) will be skipped
                  </span>
                )}
              </div>

              <div className="border border-slate-200 rounded-md overflow-x-auto max-h-64">
                {isStaff ? (
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Staff ID</th>
                        <th className="py-2 px-3">Name</th>
                        <th className="py-2 px-3">Email</th>
                        <th className="py-2 px-3">Role</th>
                        <th className="py-2 px-3">Dept</th>
                        <th className="py-2 px-3">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {staffRows.slice(0, 25).map((r, i) => (
                        <tr key={`${r.email}-${i}`} className={r.valid ? '' : 'bg-red-50/50'}>
                          <td className="py-1.5 px-3 font-semibold">
                            {r.valid ? (
                              <span className="text-teal-clinical">OK</span>
                            ) : (
                              <span className="text-red-700">Skip</span>
                            )}
                          </td>
                          <td className="py-1.5 px-3 font-mono">{r.staffId || '—'}</td>
                          <td className="py-1.5 px-3 font-medium">{r.displayName || '—'}</td>
                          <td className="py-1.5 px-3 text-slate-600">{r.email || '—'}</td>
                          <td className="py-1.5 px-3 font-mono text-[11px]">{r.role}</td>
                          <td className="py-1.5 px-3 text-slate-600">{r.departmentCode || '—'}</td>
                          <td className="py-1.5 px-3 text-red-700">{r.error || (r.isActive ? 'Active' : 'Inactive')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">MRN</th>
                        <th className="py-2 px-3">Full Name</th>
                        <th className="py-2 px-3">DOB / Sex</th>
                        <th className="py-2 px-3">Marital / Occ.</th>
                        <th className="py-2 px-3">Ward / Indigence</th>
                        <th className="py-2 px-3">Allergies</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {patientRows.slice(0, 25).map((r, i) => (
                        <tr key={`${r.mrn}-${i}`} className={r.valid ? '' : 'bg-red-50/50'}>
                          <td className="py-1.5 px-3 font-semibold">
                            {r.valid ? (
                              <span className="text-teal-clinical">OK</span>
                            ) : (
                              <span className="text-red-700">Skip</span>
                            )}
                          </td>
                          <td className="py-1.5 px-3 font-mono">{r.mrn || '—'}</td>
                          <td className="py-1.5 px-3 font-medium">{r.fullName || '—'}</td>
                          <td className="py-1.5 px-3 text-slate-600">
                            {r.dateOfBirth || '—'} / {r.sex || '—'}
                          </td>
                          <td className="py-1.5 px-3 text-slate-600">
                            {r.maritalStatus || '—'} · {r.occupation || '—'}
                          </td>
                          <td className="py-1.5 px-3 text-slate-600">
                            {r.wardUnit || '—'}{r.bedLabel ? ` / ${r.bedLabel}` : ''}{r.indigenceStatus ? ` (${r.indigenceStatus})` : ''}
                          </td>
                          <td className="py-1.5 px-3 text-slate-600">{r.allergies || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
              {totalCount > 25 && (
                <p className="text-xs text-slate-500">Showing first 25 of {totalCount} rows.</p>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || validCount === 0}
            onClick={() => void handleImport()}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-45 cursor-pointer"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />}
            Import {validCount > 0 ? `${validCount} Row${validCount === 1 ? '' : 's'}` : ''}
          </button>
        </div>
      </div>
    </div>
  );
}
