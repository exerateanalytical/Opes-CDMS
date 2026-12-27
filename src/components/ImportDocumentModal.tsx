import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useRef, useState} from 'react';
import {Upload, X} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {DocumentInstance} from '../shared/types.ts';

interface ImportDocumentModalProps {
  onClose: () => void;
  onImported: (doc: DocumentInstance) => void;
}

const SAMPLE_PAYLOAD = `{
  "templateCode": "ER-TRI-001",
  "patientName": "David Mensah",
  "patientMrn": "MRN-902418",
  "patientDob": "1989-03-22",
  "encounterNumber": "ENC-EXT-4410",
  "sourceSystem": "OpenMRS",
  "formData": {
    "chief_complaint": "Acute right lower quadrant pain for 12 hours",
    "esi_level": "ESI 2 · Emergent",
    "allergies": "NKDA"
  }
}`;

export function ImportDocumentModal({onClose, onImported}: ImportDocumentModalProps) {
  const {t} = useLanguage();
  const [rawJson, setRawJson] = useState(SAMPLE_PAYLOAD);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRawJson(String(reader.result ?? ''));
      setError(null);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      setError('Invalid JSON syntax. Please check your payload.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/v1/documents/import', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      const body = (await res.json().catch(() => ({}))) as {
        document?: DocumentInstance;
        error?: string;
      };
      if (!res.ok || !body.document) {
        throw new Error(body.error ?? 'Import failed.');
      }
      onImported(body.document);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to import document.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Import Clinical Document JSON"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-2xl bg-white border border-slate-300 rounded-md overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-navy">{t('wsx.importJsonTitle')}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Accepts OPES Canonical JSON (<span className="font-mono">opes.clinical.document/v1</span>) or flat <span className="font-mono">{`{templateCode, patientName, formData}`}</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-navy hover:bg-slate-100 rounded-sm cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4 text-navy" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-700">JSON Payload</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-white" />
              Load .json File
            </button>
          </div>

          <textarea
            rows={12}
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            className="w-full font-mono text-xs rounded-sm border border-slate-300 bg-slate-50 p-3 focus:border-navy focus:bg-white focus:outline-none"
          />

          {error && (
            <div className="rounded-sm border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Importing…' : 'Ingest & Create Record'}
          </button>
        </div>
      </form>
    </div>
  );
}
