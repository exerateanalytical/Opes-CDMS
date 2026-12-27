import {useEffect, useState} from 'react';
import {ExternalLink, Image as ImageIcon, Plus, Trash2, X} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';

export interface DicomStudyItem {
  id: number;
  studyCode: string;
  documentId: number | null;
  patientMrn: string;
  patientName: string;
  modality: string;
  studyInstanceUid: string;
  accessionNumber: string;
  seriesCount: number;
  instanceCount: number;
  dicomwebUrl: string;
  viewerLaunchUrl: string;
  studyDescription: string;
  radiologistFindings: string;
  studyDate: string;
  createdAt: string;
}

interface DicomStudyModalProps {
  documentId?: number;
  patientMrn?: string;
  patientName?: string;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function DicomStudyModal({
  documentId,
  patientMrn = '',
  patientName = '',
  onClose,
  onToast,
}: DicomStudyModalProps) {
  const [studies, setStudies] = useState<DicomStudyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [modality, setModality] = useState<'CR' | 'CT' | 'MR' | 'US' | 'DX' | 'MG' | 'XA'>('CR');
  const [studyUid, setStudyUid] = useState('');
  const [accession, setAccession] = useState('');
  const [description, setDescription] = useState('');
  const [viewerUrl, setViewerUrl] = useState('');
  const [findings, setFindings] = useState('');

  const loadStudies = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (documentId) qs.set('documentId', String(documentId));
      else if (patientMrn) qs.set('patientMrn', patientMrn);
      const res = await authFetch(`/api/v1/imaging/studies?${qs.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as {studies?: DicomStudyItem[]};
        setStudies(data.studies ?? []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStudies();
  }, [documentId, patientMrn]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studyUid.trim()) {
      onToast('Enter a DICOM StudyInstanceUID.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/v1/imaging/studies', {
        method: 'POST',
        body: JSON.stringify({
          documentId,
          patientMrn,
          patientName,
          modality,
          studyInstanceUid: studyUid.trim(),
          accessionNumber: accession.trim(),
          studyDescription: description.trim(),
          viewerLaunchUrl: viewerUrl.trim(),
          radiologistFindings: findings.trim(),
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {error?: string};
        onToast(err.error || 'Failed to link DICOM study.');
        return;
      }
      setStudyUid('');
      setAccession('');
      setDescription('');
      setViewerUrl('');
      setFindings('');
      onToast('DICOM/PACS study linked to chart.');
      await loadStudies();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    const res = await authFetch(`/api/v1/imaging/studies/${id}`, {method: 'DELETE'});
    if (res.ok) {
      setStudies((prev) => prev.filter((s) => s.id !== id));
      onToast('DICOM study link removed.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-5 py-3.5 bg-navy text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ImageIcon className="w-4 h-4 text-[#14B8A6]" />
            <div>
              <h2 className="text-sm font-bold">DICOM / PACS Imaging Studies</h2>
              <p className="text-xs text-slate-300">
                {patientName ? `${patientName} (${patientMrn || 'Unlinked MRN'})` : 'Link radiology studies via StudyInstanceUID & DICOMweb'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-md cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <form onSubmit={(e) => void handleCreate(e)} className="border border-slate-200 bg-slate-50 rounded-md p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-navy">Link New PACS Study</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Modality</label>
                <select
                  value={modality}
                  onChange={(e) => setModality(e.target.value as typeof modality)}
                  className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900"
                >
                  <option value="CR">CR — Computed Radiography</option>
                  <option value="DX">DX — Digital X-Ray</option>
                  <option value="CT">CT — Computed Tomography</option>
                  <option value="MR">MR — MRI Scan</option>
                  <option value="US">US — Ultrasound</option>
                  <option value="MG">MG — Mammography</option>
                  <option value="XA">XA — Angiography</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">StudyInstanceUID *</label>
                <input
                  type="text"
                  required
                  value={studyUid}
                  onChange={(e) => setStudyUid(e.target.value)}
                  placeholder="1.2.840.113619.2.55.3.604688119.868..."
                  className="w-full h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-mono text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Accession Number</label>
                <input
                  type="text"
                  value={accession}
                  onChange={(e) => setAccession(e.target.value)}
                  placeholder="ACC-2026-00412"
                  className="w-full h-9 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Study Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Chest PA & Lateral / Obstetric Ultrasound"
                  className="w-full h-9 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">OHIF / PACS Viewer URL (Optional)</label>
                <input
                  type="url"
                  value={viewerUrl}
                  onChange={(e) => setViewerUrl(e.target.value)}
                  placeholder="https://pacs.hospital.org/ohif/viewer?..."
                  className="w-full h-9 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Radiologist Impression</label>
                <input
                  type="text"
                  value={findings}
                  onChange={(e) => setFindings(e.target.value)}
                  placeholder="Clear lung fields; normal cardiomediastinal silhouette."
                  className="w-full h-9 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-3.5 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{saving ? 'Linking…' : 'Attach DICOM Study'}</span>
              </button>
            </div>
          </form>

          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Linked Imaging Studies ({studies.length})
            </div>
            {loading ? (
              <div className="text-xs text-slate-500 py-4">Loading linked DICOM studies…</div>
            ) : studies.length === 0 ? (
              <div className="text-xs text-slate-500 border border-slate-200 rounded-md p-4 bg-white">
                No PACS/DICOM studies attached to this record yet.
              </div>
            ) : (
              studies.map((st) => (
                <div key={st.id} className="border border-slate-200 rounded-md p-3.5 bg-white flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-navy bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                        {st.modality}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {st.studyDescription || st.studyCode}
                      </span>
                      {st.accessionNumber && (
                        <span className="text-xs font-mono text-slate-500">Acc: {st.accessionNumber}</span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-slate-600 break-all">UID: {st.studyInstanceUid}</div>
                    {st.radiologistFindings && (
                      <div className="text-xs text-slate-700">{st.radiologistFindings}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {st.viewerLaunchUrl && (
                      <a
                        href={st.viewerLaunchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-2.5 rounded-md border border-navy text-xs font-semibold text-navy hover:bg-slate-50 inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open PACS Viewer</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDelete(st.id)}
                      className="h-8 w-8 rounded-md border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-300 inline-flex items-center justify-center cursor-pointer"
                      aria-label="Remove study link"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
