import {
  ADMISSION_REGISTER_COLUMNS,
  MINSANTE_COL2_ROLLOVER_EXAMPLES,
  MINSANTE_EXPLOITATION_SECTION,
  MINSANTE_GENERAL_PRESENTATION,
  type RegisterColumnSpec,
} from '../shared/admission-register.ts';

interface MinsanteInstructionsSheetsProps {
  /** Optional language view filter; defaults to BOTH (authentic side-by-side EN/FR booklet) */
  language?: 'BOTH' | 'EN' | 'FR';
}

function splitBilingualExample(example: string, lang: 'en' | 'fr'): string {
  const parts = example.split(' / ');
  if (parts.length === 2) {
    return lang === 'en' ? parts[0] : parts[1];
  }
  return example;
}

function renderCol2RolloverSubTable(lang: 'en' | 'fr') {
  return (
    <div className="overflow-x-auto print:overflow-visible">
      <table className="w-full border-collapse text-[8.5px] font-mono tabular-nums text-center">
        <thead>
          <tr className="bg-slate-100 border-b border-slate-500">
            <th className="border-r border-slate-400 px-1 py-0.5 font-bold">
              {lang === 'en' ? 'Date' : 'Date du jour'}
            </th>
            <th className="px-1 py-0.5 font-bold">N°</th>
          </tr>
        </thead>
        <tbody>
          {MINSANTE_COL2_ROLLOVER_EXAMPLES.map((ex, i) => (
            <tr key={i} className="border-b border-slate-300 last:border-b-0">
              <td className="border-r border-slate-400 px-1 py-0.5">
                {ex.date || '—'}
              </td>
              <td className="px-1 py-0.5 font-semibold">{ex.num}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderInstructionTable(cols: RegisterColumnSpec[], lang: 'en' | 'fr') {
  return (
    <div className="overflow-x-auto print:overflow-visible">
      <table className="w-full border-collapse border border-slate-700 text-[9.5px] leading-snug text-left">
        <thead>
          <tr className="bg-slate-200/90 border-b border-slate-700 text-slate-900 font-bold text-center">
            <th className="border-r border-slate-600 px-1 py-1 w-[34px]">
              {lang === 'en' ? 'Column N°' : 'N° de Colone'}
            </th>
            <th className="border-r border-slate-600 px-1.5 py-1 w-[86px]">
              {lang === 'en' ? 'Title' : 'Intitulé'}
            </th>
            <th className="border-r border-slate-600 px-1.5 py-1">
              {lang === 'en' ? 'Instruction' : 'Instructions'}
            </th>
            <th className="px-1 py-1 w-[84px]">
              {lang === 'en' ? 'Example / Standard' : 'Exemple / Norme'}
            </th>
          </tr>
        </thead>
        <tbody>
          {cols.map((col) => (
            <tr key={col.colNum} className="border-b border-slate-500 last:border-b-0 align-top">
              <td
                className={`border-r border-slate-600 px-1 py-1 text-center font-mono font-bold ${
                  col.isRedDate ? 'text-red-700' : 'text-slate-900'
                }`}
              >
                {col.colNum}
              </td>
              <td className="border-r border-slate-600 px-1.5 py-1 font-semibold text-slate-900">
                {lang === 'en' ? col.enLabel : col.frLabel}
                {col.colNum === 3 && (
                  <div className="text-[8.5px] font-normal text-slate-600 mt-0.5">
                    {lang === 'en' ? '1. New Case / 2. Old Case' : '1. Nouveau Cas / 2. Ancien Cas'}
                  </div>
                )}
              </td>
              <td className="border-r border-slate-600 px-1.5 py-1 text-slate-800">
                {lang === 'en' ? col.enInstruction : col.frInstruction}
              </td>
              <td
                className={`px-1 py-1 text-center ${
                  col.colNum === 2 ? 'p-0' : ''
                } ${col.isRedDate ? 'text-red-700 font-mono font-semibold' : 'text-slate-800'}`}
              >
                {col.colNum === 2
                  ? renderCol2RolloverSubTable(lang)
                  : splitBilingualExample(col.example, lang)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Verbatim 2-Page Bilingual MINSANTE Instructions on Maintenance & Exploitation of Registers
 * (Matches the uploaded physical booklet pages: Page 1 Cols 1–8 + Page 2 Cols 9–24 & Section 3)
 */
export function MinsanteInstructionsSheets({language = 'BOTH'}: MinsanteInstructionsSheetsProps) {
  const cols1to8 = ADMISSION_REGISTER_COLUMNS.filter((c) => c.colNum >= 1 && c.colNum <= 8);
  const cols9to24 = ADMISSION_REGISTER_COLUMNS.filter((c) => c.colNum >= 9 && c.colNum <= 24);
  const showEn = language === 'BOTH' || language === 'EN';
  const showFr = language === 'BOTH' || language === 'FR';

  return (
    <div className="space-y-4">
      {/* INSTRUCTIONS PAGE 1: Section 1 (General Presentation) + Section 2 (Cols 1–8) */}
      <div className="print-page-break border border-slate-700 bg-white p-3 sm:p-4 space-y-3">
        <div
          className={`grid grid-cols-1 ${
            showEn && showFr ? 'lg:grid-cols-2 print:grid-cols-2' : ''
          } gap-4`}
        >
          {/* ENGLISH SIDE */}
          {showEn && (
            <div className="space-y-2 border-b lg:border-b-0 lg:border-r print:border-b-0 print:border-r border-slate-300 pb-3 lg:pb-0 lg:pr-4 print:pb-0 print:pr-3">
              <div className="text-center border-b border-slate-700 pb-1.5">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-navy">
                  {MINSANTE_GENERAL_PRESENTATION.enTitle}
                </h3>
              </div>

              <div className="space-y-1 text-[9.5px] leading-snug text-slate-800">
                <div className="font-bold text-slate-900">
                  {MINSANTE_GENERAL_PRESENTATION.enSec1Heading}
                </div>
                {MINSANTE_GENERAL_PRESENTATION.enSec1Paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>

              <div className="bg-slate-200 border border-slate-600 py-1 px-2 text-center text-[10px] font-extrabold uppercase tracking-wider text-slate-900">
                {MINSANTE_GENERAL_PRESENTATION.enBanner}
              </div>

              <div className="space-y-1 text-[9.5px] leading-snug text-slate-800">
                <p className="font-bold text-slate-900">
                  {MINSANTE_GENERAL_PRESENTATION.enSubLead}
                </p>
                {MINSANTE_GENERAL_PRESENTATION.enWorkflowParagraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>

              <div className="pt-1 space-y-1.5">
                <div className="text-[10px] font-bold text-slate-900">2. Filling the form:</div>
                {renderInstructionTable(cols1to8, 'en')}
              </div>
            </div>
          )}

          {/* FRENCH SIDE */}
          {showFr && (
            <div className="space-y-2">
              <div className="text-center border-b border-slate-700 pb-1.5">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-navy">
                  {MINSANTE_GENERAL_PRESENTATION.frTitle}
                </h3>
              </div>

              <div className="space-y-1 text-[9.5px] leading-snug text-slate-800">
                <div className="font-bold text-slate-900">
                  {MINSANTE_GENERAL_PRESENTATION.frSec1Heading}
                </div>
                {MINSANTE_GENERAL_PRESENTATION.frSec1Paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>

              <div className="bg-slate-200 border border-slate-600 py-1 px-2 text-center text-[10px] font-extrabold uppercase tracking-wider text-slate-900">
                {MINSANTE_GENERAL_PRESENTATION.frBanner}
              </div>

              <div className="space-y-1 text-[9.5px] leading-snug text-slate-800">
                <p className="font-bold text-slate-900">
                  {MINSANTE_GENERAL_PRESENTATION.frSubLead}
                </p>
                {MINSANTE_GENERAL_PRESENTATION.frWorkflowParagraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>

              <div className="pt-1 space-y-1.5">
                <div className="text-[10px] font-bold text-slate-900">2. Remplissage :</div>
                {renderInstructionTable(cols1to8, 'fr')}
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-slate-400 pt-1 flex items-center justify-between text-[8.5px] font-mono uppercase tracking-widest text-slate-500">
          <span>HOSPITALIZATION REGISTER</span>
          <span>OFFICIAL INSTRUCTIONS · PAGE 1 OF 2 (COLS 1 – 8)</span>
        </div>
      </div>

      {/* INSTRUCTIONS PAGE 2: Continuation Table (Cols 9–24) + Section 3 (Exploitation) */}
      <div className="print-page-break border border-slate-700 bg-white p-3 sm:p-4 space-y-3">
        <div
          className={`grid grid-cols-1 ${
            showEn && showFr ? 'lg:grid-cols-2 print:grid-cols-2' : ''
          } gap-4`}
        >
          {/* ENGLISH SIDE */}
          {showEn && (
            <div className="space-y-2.5 border-b lg:border-b-0 lg:border-r print:border-b-0 print:border-r border-slate-300 pb-3 lg:pb-0 lg:pr-4 print:pb-0 print:pr-3">
              {renderInstructionTable(cols9to24, 'en')}

              <div className="pt-1.5 space-y-1 text-[9.5px] leading-snug text-slate-800 border-t border-slate-300">
                <div className="font-bold text-slate-900">
                  {MINSANTE_EXPLOITATION_SECTION.enHeading}
                </div>
                {MINSANTE_EXPLOITATION_SECTION.enParagraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
            </div>
          )}

          {/* FRENCH SIDE */}
          {showFr && (
            <div className="space-y-2.5">
              {renderInstructionTable(cols9to24, 'fr')}

              <div className="pt-1.5 space-y-1 text-[9.5px] leading-snug text-slate-800 border-t border-slate-300">
                <div className="font-bold text-slate-900">
                  {MINSANTE_EXPLOITATION_SECTION.frHeading}
                </div>
                {MINSANTE_EXPLOITATION_SECTION.frParagraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-slate-400 pt-1 flex items-center justify-between text-[8.5px] font-mono uppercase tracking-widest text-slate-500">
          <span>HOSPITALIZATION REGISTER</span>
          <span>OFFICIAL INSTRUCTIONS · PAGE 2 OF 2 (COLS 9 – 24 &amp; EXPLOITATION)</span>
        </div>
      </div>
    </div>
  );
}
