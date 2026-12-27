import {useEffect, useState} from 'react';
import {Copy, Download, Printer, Tag, X} from 'lucide-react';
import {authFetch} from '../lib/firebase.ts';
import type {GeneratedThermalLabel, ThermalLabelType} from '../shared/zpl-labels.ts';
import {ClinicalQrCode} from './ClinicalQrCode.tsx';

interface ThermalLabelModalProps {
  patientName: string;
  patientMrn: string;
  patientDob?: string;
  patientSex?: string;
  wardRoom?: string;
  verificationCode?: string;
  initialType?: ThermalLabelType;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function ThermalLabelModal({
  patientName,
  patientMrn,
  patientDob = '',
  patientSex = '',
  wardRoom = '',
  verificationCode = '',
  initialType = 'WRISTBAND',
  onClose,
  onToast,
}: ThermalLabelModalProps) {
  const [labelType, setLabelType] = useState<ThermalLabelType>(initialType);
  const [specimenType, setSpecimenType] = useState('EDTA Whole Blood');
  const [medicationName, setMedicationName] = useState('Artemether/Lumefantrine 20/120mg');
  const [dosageInstructions, setDosageInstructions] = useState('Take 4 tablets every 12 hours for 3 days with food');
  const [generated, setGenerated] = useState<GeneratedThermalLabel | null>(null);
  const [loading, setLoading] = useState(false);

  const generate = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/v1/labels/generate', {
        method: 'POST',
        body: JSON.stringify({
          labelType,
          patientName: patientName || 'Unassigned Patient',
          patientMrn: patientMrn || 'UNASSIGNED',
          patientDob,
          patientSex,
          wardRoom,
          specimenType,
          medicationName,
          dosageInstructions,
          verificationCode,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {label: GeneratedThermalLabel};
        setGenerated(data.label);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void generate();
  }, [labelType]);

  const handleDownloadZpl = () => {
    if (!generated) return;
    const blob = new Blob([generated.zpl], {type: 'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${patientMrn || 'label'}-${labelType.toLowerCase()}.zpl`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Downloaded Zebra .ZPL label file.');
  };

  const handleCopyZpl = async () => {
    if (!generated) return;
    try {
      await navigator.clipboard.writeText(generated.zpl);
      onToast('Copied Zebra ZPL-II commands to clipboard.');
    } catch {
      onToast('Clipboard unavailable.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-5 py-3.5 bg-navy text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Tag className="w-4 h-4 text-[#14B8A6]" />
            <div>
              <h2 className="text-sm font-bold">Thermal Label &amp; Wristband Studio</h2>
              <p className="text-xs text-slate-300">Zebra ZPL-II &amp; ESC/POS Barcode Generator</p>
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

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                {id: 'WRISTBAND', label: 'Patient Wristband'},
                {id: 'SPECIMEN', label: 'Lab Specimen Tube'},
                {id: 'PHARMACY', label: 'Pharmacy Bottle'},
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLabelType(opt.id)}
                className={`h-9 px-3 rounded-md border text-xs font-semibold cursor-pointer ${
                  labelType === opt.id
                    ? 'bg-navy text-white border-navy'
                    : 'bg-white text-slate-700 border-slate-300 hover:border-navy'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {labelType === 'SPECIMEN' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Specimen Type</label>
                <input
                  type="text"
                  value={specimenType}
                  onChange={(e) => setSpecimenType(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-300 px-3 text-xs"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => void generate()}
                  className="h-9 px-3 rounded-md border border-navy text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                >
                  Refresh Label
                </button>
              </div>
            </div>
          )}

          {labelType === 'PHARMACY' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Medication Name</label>
                <input
                  type="text"
                  value={medicationName}
                  onChange={(e) => setMedicationName(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-300 px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Dosage / SIG Instructions</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={dosageInstructions}
                    onChange={(e) => setDosageInstructions(e.target.value)}
                    className="flex-1 h-9 rounded-md border border-slate-300 px-3 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void generate()}
                    className="h-9 px-3 rounded-md border border-navy text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>
          )}

          {loading ? (
            <div className="p-6 text-center text-xs text-slate-500">Generating ZPL &amp; ESC/POS payload…</div>
          ) : (
            generated && (
              <>
                {/* Visual Thermal Sticker Preview */}
                <div className="border-2 border-dashed border-slate-400 rounded-md p-4 bg-white flex items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {generated.dimensionsLabel}
                    </div>
                    <div className="font-mono text-xs whitespace-pre-wrap text-slate-900 leading-relaxed">
                      {generated.escPosTextPreview}
                    </div>
                    <div className="pt-1 flex items-center gap-1.5 font-mono text-xs font-bold text-navy">
                      <span>CODE-128:</span>
                      <span>||| ||| | |||| || {generated.barcodeValue} || ||| |</span>
                    </div>
                  </div>
                  <ClinicalQrCode value={generated.barcodeValue} size={76} title={patientMrn || 'LABEL'} />
                </div>

                {/* ZPL Raw Output */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Zebra ZPL-II Printer Stream</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyZpl()}
                        className="h-8 px-2.5 rounded-md border border-slate-300 text-xs font-semibold text-slate-700 hover:border-navy inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy ZPL</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadZpl}
                        className="h-8 px-2.5 rounded-md border border-navy text-xs font-semibold text-navy hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download .ZPL</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="h-8 px-2.5 rounded-md bg-navy text-white text-xs font-semibold hover:bg-navy-hover inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print</span>
                      </button>
                    </div>
                  </div>
                  <pre className="p-3 rounded-md bg-slate-900 text-emerald-300 font-mono text-[11px] overflow-x-auto leading-relaxed">
                    {generated.zpl}
                  </pre>
                </div>
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
}
