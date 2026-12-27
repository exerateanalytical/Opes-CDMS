import {useLanguage} from '../contexts/LanguageContext.tsx';
import {useState} from 'react';
import {AlertTriangle, FilePlus2, X} from 'lucide-react';
import type {DocumentInstance} from '../shared/types.ts';

interface LifecycleActionModalProps {
  mode: 'addendum' | 'void';
  document: DocumentInstance;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<void>;
}

export function LifecycleActionModal({
  mode,
  document: doc,
  submitting,
  onClose,
  onSubmit,
}: LifecycleActionModalProps) {
  const {t} = useLanguage();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const isVoid = mode === 'void';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setError('Please enter a clear reason of at least 5 characters.');
      return;
    }
    setError(null);
    try {
      await onSubmit(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
      <div className="w-full max-w-lg rounded-md border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-start gap-2.5">
            {isVoid ? (
              <AlertTriangle className="w-5 h-5 text-navy shrink-0 mt-0.5" />
            ) : (
              <FilePlus2 className="w-5 h-5 text-navy shrink-0 mt-0.5" />
            )}
            <div>
              <h2 className="text-base font-bold text-navy">
                {isVoid ? 'Void Clinical Record' : 'Issue Linked Addendum / Amendment'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
                {doc.uid} · {doc.templateCode} · {doc.patientName || 'Institutional Record'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('wsx.close')}
            className="text-navy hover:opacity-70 cursor-pointer"
          >
            <X className="w-4 h-4 text-navy" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            {isVoid
              ? 'Voiding permanently locks this record and flags its public QR verification code with a VOID warning showing the reason, reviewer, and timestamp. It will also be excluded from finalized ZIP bundles.'
              : 'The original finalized record remains cryptographically locked and intact. This creates a new editable draft linked to the original record with all current values copied forward.'}
          </p>

          <div>
            <label
              htmlFor="lifecycle-reason-input"
              className="block text-xs font-semibold text-navy mb-1.5"
            >
              {isVoid ? 'Required Void Reason' : 'Required Addendum / Amendment Reason'}
            </label>
            <textarea
              id="lifecycle-reason-input"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder={
                isVoid
                  ? 'e.g., Entered under wrong patient MRN; re-issued as corrected record.'
                  : 'e.g., Updated discharge medication dosage following pharmacy reconciliation.'
              }
              className="w-full rounded-sm border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-navy focus:outline-none resize-none"
            />
          </div>

          {error && (
            <div className="rounded-sm border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-3.5 py-2 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              {t('wsx.cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting || reason.trim().length < 5}
              className={`px-4 py-2 rounded-sm text-xs font-semibold text-white disabled:opacity-50 cursor-pointer ${
                isVoid ? 'bg-red-700 hover:bg-red-800' : 'bg-navy hover:bg-navy-hover'
              }`}
            >
              {submitting
                ? 'Processing…'
                : isVoid
                  ? 'Confirm Void Record'
                  : 'Create Linked Addendum'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
