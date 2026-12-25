import {useEffect, useState} from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  LayoutList,
  Maximize2,
  Minimize2,
  Plus,
  RotateCw,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CONSULTATION_DISPOSITION_OPTIONS,
  CONSULTATION_REGISTER_COLUMNS,
  CONSULTATION_ROWS_PER_PAGE,
  buildConsultationRegisterCsv,
  buildConsultationRowFromPatient,
  computeConsultationSummary,
  computeNextConsultationOrderNumber,
  createEmptyConsultationRow,
  isConsultationRowEmpty,
  type ConsultationColumnSpec,
  type ConsultationRegisterRow,
} from '../shared/consultation-register.ts';
import {computeMinsanteAgeFromDob, formatTodayDdMmYyyy} from '../shared/admission-register.ts';
import {authFetch} from '../lib/firebase.ts';
import {
  PAPER_SIZE_SPECS,
  type DocumentInstance,
  type HospitalBranding,
  type PaperSize,
  type PatientRecord,
} from '../shared/types.ts';
import {RegisterReportsModal} from './RegisterReportsModal.tsx';

interface ConsultationBookLedgerProps {
  value: unknown;
  isBlank: boolean;
  readOnly: boolean;
  paperSize?: PaperSize;
  branding?: HospitalBranding;
  wardLabel?: string;
  patients?: PatientRecord[];
  documents?: DocumentInstance[];
  onChange: (rows: ConsultationRegisterRow[]) => void;
  onFocusField?: () => void;
  onBlurField?: () => void;
}

type ViewMode = 'continuous' | 'card';
type TableDisplayMode = 'both' | 'filled' | 'blank';

function normalizeRows(raw: unknown): ConsultationRegisterRow[] {
  if (Array.isArray(raw) && raw.length > 0) {
    return raw.map((item) => {
      const base = createEmptyConsultationRow();
      if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        for (const col of CONSULTATION_REGISTER_COLUMNS) {
          const val = rec[col.key];
          if (val !== undefined && val !== null) {
            base[col.key] = String(val);
          }
        }
      }
      return base;
    });
  }
  return Array.from({length: 3}, (_, idx) =>
    createEmptyConsultationRow(idx + 1, idx === 0 ? formatTodayDdMmYyyy() : ''),
  );
}

const TOTAL_18_WEIGHT = CONSULTATION_REGISTER_COLUMNS.reduce((acc, c) => acc + c.pdfWeight, 0);
const TOTAL_18_WIDE_PX = CONSULTATION_REGISTER_COLUMNS.reduce((acc, c) => acc + c.minWidthPx, 0) + 64;

const VERTICAL_TEXT_STYLE = {
  writingMode: 'vertical-rl' as const,
  transform: 'rotate(180deg)',
};

export function ConsultationBookLedger({
  value,
  isBlank,
  readOnly,
  paperSize = 'LONG_3X',
  branding,
  wardLabel,
  patients = [],
  documents = [],
  onChange,
  onFocusField,
  onBlurField,
}: ConsultationBookLedgerProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('continuous');
  const [tableDisplay, setTableDisplay] = useState<TableDisplayMode>('both');
  const [fitAllOnScreen, setFitAllOnScreen] = useState<boolean>(false);
  const [hardCopyHeaders, setHardCopyHeaders] = useState<boolean>(true);
  const [selectedRowIdx, setSelectedRowIdx] = useState<number>(0);
  const [rowSearch, setRowSearch] = useState<string>('');
  const [dispFilter, setDispFilter] = useState<string>('ALL');
  const [targetRowChoice, setTargetRowChoice] = useState<'auto' | number>('auto');
  const [reportModalMode, setReportModalMode] = useState<'daily' | 'monthly' | null>(null);
  const [serverNextOrder, setServerNextOrder] = useState<number | null>(null);
  const [autoFillNotice, setAutoFillNotice] = useState<{
    rowIdx: number;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (isBlank) return;
    let cancelled = false;
    void authFetch('/api/v1/registers/summary')
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {nextConsultationOrderNumber?: number};
      })
      .then((data) => {
        if (!cancelled && data && typeof data.nextConsultationOrderNumber === 'number') {
          setServerNextOrder(data.nextConsultationOrderNumber);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isBlank, documents.length]);

  const paperSpec = PAPER_SIZE_SPECS[paperSize] ?? PAPER_SIZE_SPECS.LONG_3X;
  const wideScrollPx =
    paperSize === 'LONG_4X'
      ? Math.round(TOTAL_18_WIDE_PX * 1.38)
      : paperSize === 'LONG_3X'
        ? Math.round(TOTAL_18_WIDE_PX * 1.12)
        : TOTAL_18_WIDE_PX;
  const paperBannerLabel =
    paperSize === 'LONG_4X'
      ? '4×A4 EXTRA-LONG BOOK (1188 × 210 mm LANDSCAPE)'
      : paperSize === 'LONG_3X'
        ? '3×A4 LONG BOOK (891 × 210 mm LANDSCAPE)'
        : paperSize === 'A5'
          ? 'A5 LANDSCAPE (210 × 148 mm)'
          : 'A4 LANDSCAPE (297 × 210 mm)';

  const rows = normalizeRows(value);
  const blankPrintRows = Array.from({length: CONSULTATION_ROWS_PER_PAGE}, () =>
    createEmptyConsultationRow(),
  );
  const activeCardIdx = Math.min(selectedRowIdx, Math.max(0, rows.length - 1));
  const summary = computeConsultationSummary(rows);
  const showFilledSection = tableDisplay === 'both' || tableDisplay === 'filled';
  const showBlankSection = tableDisplay === 'both' || tableDisplay === 'blank';

  const filteredIndexedRows = rows
    .map((row, idx) => ({row, idx}))
    .filter(({row}) => {
      if (dispFilter !== 'ALL' && row.col17Disposition !== dispFilter) return false;
      const q = rowSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        row.col4Name.toLowerCase().includes(q) ||
        row.col7Mrn.toLowerCase().includes(q) ||
        row.col11Complaint.toLowerCase().includes(q) ||
        row.col12ClinicalNotes.toLowerCase().includes(q) ||
        row.col15Diagnosis.toLowerCase().includes(q) ||
        row.col16Treatment.toLowerCase().includes(q)
      );
    });

  const blankIndexedRows = blankPrintRows.map((row, idx) => ({row, idx}));

  const getNextOrder = (list: ConsultationRegisterRow[]): number => {
    const localNext = computeNextConsultationOrderNumber(documents, list, formatTodayDdMmYyyy());
    return Math.max(localNext, serverNextOrder ?? 1);
  };

  const applyPatientToRow = (patient: PatientRecord, explicitRowIdx?: number) => {
    let destIdx: number;
    let shouldAppend = false;

    if (typeof explicitRowIdx === 'number' && explicitRowIdx >= 0 && explicitRowIdx < rows.length) {
      destIdx = explicitRowIdx;
    } else if (typeof targetRowChoice === 'number' && targetRowChoice >= 0 && targetRowChoice < rows.length) {
      destIdx = targetRowChoice;
    } else {
      const firstEmptyIdx = rows.findIndex((r) => isConsultationRowEmpty(r));
      if (firstEmptyIdx >= 0) {
        destIdx = firstEmptyIdx;
      } else {
        destIdx = rows.length;
        shouldAppend = true;
      }
    }

    const orderNumber = shouldAppend
      ? getNextOrder(rows)
      : parseInt(rows[destIdx]?.col2Order || '', 10) || destIdx + 1;

    const {row: filledRow, filledCount, hadPriorRecords} = buildConsultationRowFromPatient(patient, {
      orderNumber,
      existingDocuments: documents,
      existingRow: shouldAppend ? undefined : rows[destIdx],
    });

    const nextRows = shouldAppend
      ? [...rows, filledRow]
      : rows.map((r, i) => (i === destIdx ? filledRow : r));

    onChange(nextRows);
    setSelectedRowIdx(destIdx);
    setAutoFillNotice({
      rowIdx: destIdx,
      message: `Consultation Row #${destIdx + 1} auto-filled (${filledCount} columns) for ${patient.fullName}${
        patient.mrn ? ` (${patient.mrn})` : ''
      }${hadPriorRecords ? ' including prior clinical notes & vitals' : ''} — click any cell to type or update.`,
    });
  };

  const updateCell = (rowIndex: number, key: keyof ConsultationRegisterRow, nextVal: string) => {
    if (key === 'col4Name' && patients.length > 0 && nextVal.trim()) {
      const normalized = nextVal.trim().toLowerCase();
      const matched = patients.find(
        (p) =>
          p.fullName.trim().toLowerCase() === normalized ||
          `${p.fullName.trim()} (${p.mrn.trim()})`.toLowerCase() === normalized,
      );
      if (matched && rows[rowIndex]?.col4Name.trim().toLowerCase() !== matched.fullName.trim().toLowerCase()) {
        applyPatientToRow(matched, rowIndex);
        return;
      }
    }
    const nextRows = rows.map((row, idx) => (idx === rowIndex ? {...row, [key]: nextVal} : row));
    onChange(nextRows);
  };

  const addRow = () => {
    const nextRows = [...rows, createEmptyConsultationRow(getNextOrder(rows), formatTodayDdMmYyyy())];
    onChange(nextRows);
    setSelectedRowIdx(nextRows.length - 1);
  };

  const removeRow = (rowIndex: number) => {
    if (rows.length <= 1) return;
    const nextRows = rows.filter((_, i) => i !== rowIndex);
    onChange(nextRows);
    setSelectedRowIdx(Math.min(activeCardIdx, nextRows.length - 1));
  };

  const handleExportCsv = () => {
    const csv = buildConsultationRegisterCsv(rows);
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Consultation-Notes-Book-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const renderCellInput = (
    row: ConsultationRegisterRow,
    rowIndex: number,
    col: ConsultationColumnSpec,
    compact = true,
  ) => {
    const cellVal = row[col.key] ?? '';
    const baseTextCls = col.isRedDate
      ? 'text-red-700 font-semibold font-mono tabular-nums register-date-red'
      : col.inputKind === 'code' || col.isDateSlash
        ? 'font-mono tabular-nums text-slate-900'
        : 'text-slate-900';
    const aria = `Row ${rowIndex + 1} · Col ${col.colNum}: ${col.frLabel} / ${col.enLabel}`;

    if (col.inputKind === 'select' && col.options) {
      return (
        <select
          aria-label={aria}
          value={cellVal}
          disabled={readOnly}
          onFocus={() => onFocusField?.()}
          onBlur={() => onBlurField?.()}
          onChange={(e) => updateCell(rowIndex, col.key, e.target.value)}
          className={`w-full rounded-[2px] ${
            compact
              ? fitAllOnScreen
                ? 'px-0.5 py-0.5 text-[9px] bg-transparent'
                : 'px-1 py-1 text-[11px] bg-transparent'
              : 'px-2.5 py-1.5 text-[12.5px] border border-slate-300 bg-white'
          } ${baseTextCls} focus:bg-slate-50 focus:outline-none`}
        >
          <option value="">—</option>
          {col.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {compact && col.colNum !== 17 ? opt.value : opt.label}
            </option>
          ))}
        </select>
      );
    }

    if (col.inputKind === 'textarea') {
      return (
        <textarea
          aria-label={aria}
          rows={compact ? 2 : 3}
          value={cellVal}
          disabled={readOnly}
          onFocus={() => onFocusField?.()}
          onBlur={() => onBlurField?.()}
          onChange={(e) => updateCell(rowIndex, col.key, e.target.value)}
          placeholder={compact ? '' : col.placeholder}
          className={`w-full rounded-[2px] resize-y leading-snug ${
            compact
              ? fitAllOnScreen
                ? 'px-1 py-0.5 text-[9px] bg-transparent'
                : 'px-1.5 py-1 text-[11px] bg-transparent'
              : 'px-2.5 py-1.5 text-[12.5px] border border-slate-300 bg-white'
          } ${baseTextCls} placeholder:text-slate-300 focus:bg-slate-50 focus:outline-none`}
        />
      );
    }

    return (
      <input
        type="text"
        aria-label={aria}
        list={col.colNum === 4 && patients.length > 0 ? 'consultation-book-patients-datalist' : undefined}
        value={cellVal}
        disabled={readOnly}
        onFocus={() => onFocusField?.()}
        onBlur={() => onBlurField?.()}
        onChange={(e) => updateCell(rowIndex, col.key, e.target.value)}
        placeholder={col.colNum === 4 && patients.length > 0 ? col.placeholder : compact ? '' : col.placeholder}
        className={`w-full rounded-[2px] ${
          compact
            ? fitAllOnScreen
              ? 'px-0.5 py-0.5 text-[9px] bg-transparent'
              : 'px-1.5 py-1 text-[11px] bg-transparent'
            : 'px-2.5 py-1.5 text-[12.5px] border border-slate-300 bg-white'
        } ${baseTextCls} placeholder:text-slate-300 focus:bg-slate-50 focus:outline-none`}
      />
    );
  };

  const renderHeaderInner = (col: ConsultationColumnSpec, compactFit: boolean) => {
    const boxH = compactFit ? 'h-[126px] print:h-[108px]' : 'h-[148px] print:h-[108px]';
    const mainTxt = compactFit ? 'text-[7.5px] print:text-[6.2px]' : 'text-[10px] print:text-[6.2px]';
    const subTxt = compactFit ? 'text-[5.5px] print:text-[4.8px]' : 'text-[7.5px] print:text-[4.8px]';

    if (!hardCopyHeaders || col.headerOrientation === 'horizontal') {
      return (
        <div className={`w-full ${hardCopyHeaders ? boxH : 'py-2'} flex flex-col items-center justify-center px-1.5 text-center leading-tight select-none`}>
          <div className={`${mainTxt} font-bold text-slate-900 break-words`}>
            {col.frLabel === col.enLabel ? col.frLabel : `${col.frLabel} /`}
          </div>
          {col.frLabel !== col.enLabel && (
            <div className={`${mainTxt} italic font-medium text-slate-700 break-words mt-0.5`}>
              {col.enLabel}
            </div>
          )}
        </div>
      );
    }

    if (col.headerOrientation === 'horizontal_with_vertical_sub') {
      return (
        <div className={`w-full ${boxH} flex flex-col items-center justify-between overflow-hidden px-0.5 py-1.5 select-none`}>
          <div style={VERTICAL_TEXT_STYLE} className="text-left leading-[1.12]">
            {col.subLines?.map((l, i) => (
              <div key={i} className={`${subTxt} font-medium text-slate-700 whitespace-nowrap`}>
                {l}
              </div>
            ))}
          </div>
          <div className="text-center leading-tight pb-1">
            <div className={`${mainTxt} font-bold text-slate-900`}>{col.frLabel} /</div>
            <div className={`${mainTxt} italic font-medium text-slate-700`}>{col.enLabel}</div>
          </div>
        </div>
      );
    }

    return (
      <div className={`w-full ${boxH} flex items-end justify-center overflow-hidden px-0.5 py-2 select-none`}>
        <div style={VERTICAL_TEXT_STYLE} className="text-left leading-tight whitespace-nowrap">
          <span className={`${mainTxt} font-bold text-slate-900`}>{col.frLabel} / </span>
          <span className={`${mainTxt} italic font-medium text-slate-700`}>{col.enLabel}</span>
          {col.subLines?.[0] && (
            <span className={`${subTxt} font-normal text-slate-600`}> {col.subLines[0]}</span>
          )}
        </div>
      </div>
    );
  };

  const renderUnifiedTable = (
    sheetRows: Array<{row: ConsultationRegisterRow; idx: number}>,
    blankLayout: boolean,
    compactFit: boolean,
  ) => {
    const tableStyle = compactFit ? undefined : {width: `${wideScrollPx}px`};
    return (
      <div className="border border-slate-700 bg-white overflow-x-auto print:overflow-visible">
        <div
          className={`${
            blankLayout ? 'bg-slate-800' : 'bg-[#0F2942]'
          } text-white px-3 py-1.5 flex items-center justify-between gap-2 text-[10.5px] font-semibold tracking-wide`}
        >
          <span>
            {blankLayout
              ? "UNFILLED / BLANK CONSULTATION NOTES BOOK — REGISTRE DE CONSULTATION (15 RULED ROWS · READY TO PRINT)"
              : "FILLED / LIVE DOCTOR'S CONSULTATION NOTES BOOK — REGISTRE DE CONSULTATION (EDITABLE · AUTO-FILL ENABLED)"}
          </span>
          <span className="font-mono text-[9.5px] text-slate-200 uppercase whitespace-nowrap">
            {paperBannerLabel} · COLS 1 → 18
          </span>
        </div>

        <table
          className="register-unified-table w-full border-collapse text-left table-fixed print:w-full print:min-w-0"
          style={tableStyle}
        >
          <thead>
            <tr className="bg-slate-50 border-b border-slate-500">
              <th
                className={`${
                  !blankLayout && !compactFit ? 'sticky left-0 z-20 bg-slate-100' : 'bg-slate-100'
                } border-r border-slate-500 px-0.5 py-1.5 text-center align-bottom ${
                  compactFit ? 'text-[7px] w-[22px]' : 'text-[9.5px] w-[34px]'
                } font-bold text-slate-700 print:static print:text-[6.5px] print:w-[18px]`}
              >
                #
              </th>
              {CONSULTATION_REGISTER_COLUMNS.map((col) => {
                const pctWidth = `${((col.pdfWeight / TOTAL_18_WEIGHT) * 97.5).toFixed(2)}%`;
                return (
                  <th
                    key={col.colNum}
                    title={`Col ${col.colNum}: ${col.frLabel} / ${col.enLabel}`}
                    style={{width: pctWidth}}
                    className={`p-0 align-bottom text-center border-r last:border-r-0 ${
                      col.colNum === 9
                        ? 'border-r-[2.5px] border-r-[#0F2942]'
                        : 'border-slate-400'
                    }`}
                  >
                    {renderHeaderInner(col, compactFit)}
                  </th>
                );
              })}
              {!blankLayout && !readOnly && (
                <th className="border-l border-slate-400 px-1 py-1.5 w-[28px] no-print" />
              )}
            </tr>
            <tr className="bg-slate-200/95 border-b border-slate-700 font-mono font-bold">
              <th
                className={`${
                  !blankLayout && !compactFit ? 'sticky left-0 z-20 bg-slate-200' : 'bg-slate-200'
                } border-r border-slate-500 py-0.5 text-center ${
                  compactFit ? 'text-[7px]' : 'text-[9px]'
                } text-slate-600 print:static print:text-[6.5px]`}
              >
                Row
              </th>
              {CONSULTATION_REGISTER_COLUMNS.map((col) => (
                <th
                  key={col.colNum}
                  className={`py-0.5 text-center border-r last:border-r-0 ${
                    compactFit ? 'text-[7.5px]' : 'text-[10px]'
                  } print:text-[6.5px] ${
                    col.colNum === 9
                      ? 'border-r-[2.5px] border-r-[#0F2942]'
                      : 'border-slate-400'
                  } ${col.isRedDate ? 'text-red-700' : 'text-slate-900'}`}
                >
                  {col.colNum}
                </th>
              ))}
              {!blankLayout && !readOnly && (
                <th className="border-l border-slate-400 py-0.5 no-print" />
              )}
            </tr>
          </thead>

          <tbody>
            {sheetRows.map(({row, idx: rIdx}, displayIdx) => (
              <tr
                key={rIdx}
                className={`border-b border-slate-400 last:border-b-0 ${
                  !blankLayout && autoFillNotice?.rowIdx === rIdx
                    ? 'bg-teal-50/70'
                    : displayIdx % 2 === 1 && !blankLayout
                      ? 'bg-slate-50/40 hover:bg-slate-100/50'
                      : 'bg-white hover:bg-slate-50/40'
                }`}
              >
                <td
                  className={`${
                    !blankLayout && !compactFit ? 'sticky left-0 z-10' : ''
                  } bg-slate-200/85 border-r border-slate-500 px-0.5 py-1 text-center font-mono ${
                    compactFit ? 'text-[7.5px]' : 'text-[10px]'
                  } print:static print:text-[6.5px] font-bold text-[#0F2942] align-middle`}
                >
                  {blankLayout ? (
                    rIdx + 1
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRowIdx(rIdx);
                        setViewMode('card');
                      }}
                      title="Open row in Guided Consultation Entry"
                      className="hover:underline cursor-pointer"
                    >
                      {rIdx + 1}
                    </button>
                  )}
                </td>
                {CONSULTATION_REGISTER_COLUMNS.map((col) => (
                  <td
                    key={col.colNum}
                    className={`border-r last:border-r-0 align-top ${
                      col.colNum === 9
                        ? 'border-r-[2.5px] border-r-[#0F2942]'
                        : 'border-slate-300'
                    } ${blankLayout ? 'h-[36px] px-0.5 text-center align-middle' : 'p-0.5'}`}
                  >
                    {blankLayout ? (
                      rIdx === 0 && col.colNum === 1 ? (
                        <span className="font-mono text-[9px] text-red-600 tracking-wider">--/--/--</span>
                      ) : (
                        <span className="block h-7" />
                      )
                    ) : (
                      renderCellInput(row, rIdx, col, true)
                    )}
                  </td>
                ))}
                {!blankLayout && !readOnly && (
                  <td className="border-l border-slate-300 p-1 text-center align-middle no-print">
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeRow(rIdx)}
                        className="text-[#0F2942] hover:opacity-70 cursor-pointer"
                        aria-label={`Remove consultation row ${rIdx + 1}`}
                      >
                        <Trash2 className="w-3 h-3 text-[#0F2942]" />
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-t border-slate-400 bg-slate-50 px-3 py-1 flex items-center justify-between text-[8.5px] font-mono uppercase tracking-widest text-slate-600">
          <span>DOCTOR&apos;S CONSULTATION NOTES BOOK</span>
          <span>ONE UNIFIED 18-COLUMN LONG LANDSCAPE TABLE · {paperSpec.shortLabel} ({sheetRows.length} ROWS)</span>
        </div>
      </div>
    );
  };

  const activeCardRow = rows[activeCardIdx] ?? createEmptyConsultationRow(1);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="no-print rounded-sm border border-slate-200 bg-slate-50 px-3 py-2 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#0F2942] mr-1">Book View:</span>
            <button
              type="button"
              onClick={() => setViewMode('continuous')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold cursor-pointer ${
                viewMode === 'continuous'
                  ? 'bg-[#0F2942] text-white'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <FileSpreadsheet className={`w-3.5 h-3.5 ${viewMode === 'continuous' ? 'text-white' : 'text-[#0F2942]'}`} />
              Long Consultation Table (Cols 1–18)
            </button>
            {!isBlank && (
              <button
                type="button"
                onClick={() => setViewMode('card')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold cursor-pointer ${
                  viewMode === 'card'
                    ? 'bg-[#0F2942] text-white'
                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <LayoutList className={`w-3.5 h-3.5 ${viewMode === 'card' ? 'text-white' : 'text-[#0F2942]'}`} />
                Guided Consultation Entry
              </button>
            )}
            <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-200/80 rounded-sm ml-1">
              {(
                [
                  {id: 'both', label: 'Both (Filled + Unfilled)'},
                  {id: 'filled', label: 'Filled Only'},
                  {id: 'blank', label: 'Unfilled Only'},
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTableDisplay(opt.id)}
                  className={`px-2 py-0.5 rounded-sm text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                    tableDisplay === opt.id
                      ? 'bg-[#0F2942] text-white'
                      : 'text-[#0F2942] hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {viewMode === 'continuous' && (
              <button
                type="button"
                onClick={() => setFitAllOnScreen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold cursor-pointer ${
                  fitAllOnScreen
                    ? 'bg-[#173A5C] text-white'
                    : 'bg-white border border-slate-300 text-[#0F2942] hover:bg-slate-100'
                }`}
              >
                {fitAllOnScreen ? (
                  <Maximize2 className="w-3.5 h-3.5 text-white" />
                ) : (
                  <Minimize2 className="w-3.5 h-3.5 text-[#0F2942]" />
                )}
                {fitAllOnScreen ? `Panoramic ${paperSpec.shortLabel} (${wideScrollPx}px)` : 'Fit All 18 Cols on Screen'}
              </button>
            )}
            {viewMode !== 'card' && (
              <button
                type="button"
                onClick={() => setHardCopyHeaders((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold cursor-pointer ${
                  hardCopyHeaders
                    ? 'bg-[#173A5C] text-white'
                    : 'bg-white border border-slate-300 text-[#0F2942] hover:bg-slate-100'
                }`}
              >
                <RotateCw className={`w-3.5 h-3.5 ${hardCopyHeaders ? 'text-white' : 'text-[#0F2942]'}`} />
                {hardCopyHeaders ? 'Hard-Copy Headers: ON' : 'Hard-Copy Headers: OFF'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!isBlank && (
              <>
                <button
                  type="button"
                  onClick={() => setReportModalMode('daily')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-100 cursor-pointer"
                  title="Generate printable Daily 3-Copy Collection Sheet"
                >
                  <ClipboardCheck className="w-3.5 h-3.5 text-[#0F2942]" />
                  Daily 3-Copy Slip
                </button>
                <button
                  type="button"
                  onClick={() => setReportModalMode('monthly')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-100 cursor-pointer"
                  title="Generate aggregated Monthly Activity Report (MAR / RMA)"
                >
                  <CalendarDays className="w-3.5 h-3.5 text-[#0F2942]" />
                  Monthly MAR/RMA
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-100 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#0F2942]" />
              Export CSV
            </button>
            {!readOnly && (
              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-[#0F2942] text-xs font-semibold text-white hover:bg-[#173A5C] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-white" />
                Add Consultation Row
              </button>
            )}
          </div>
        </div>

        {/* Patient Auto-Fill Bar */}
        {!readOnly && (
          <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0F2942] whitespace-nowrap">
              <UserCheck className="w-3.5 h-3.5 text-[#1D6B6F]" />
              Auto-Fill Patient:
            </span>
            <select
              aria-label="Select saved patient to auto-fill consultation row"
              defaultValue=""
              onChange={(e) => {
                const found = patients.find((p) => String(p.id) === e.target.value);
                if (found) applyPatientToRow(found);
                e.target.value = '';
              }}
              className="rounded-sm border border-[#0F2942]/30 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 focus:border-[#0F2942] focus:outline-none max-w-[300px]"
            >
              <option value="">
                {patients.length > 0
                  ? `Select patient (${patients.length} saved) to auto-fill…`
                  : 'No saved patients yet — type directly in any cell'}
              </option>
              {patients.map((p) => {
                const ageStr = computeMinsanteAgeFromDob(p.dateOfBirth);
                return (
                  <option key={p.id} value={String(p.id)}>
                    {p.fullName} · {p.mrn}
                    {p.sex ? ` · ${p.sex}` : ''}
                    {ageStr ? ` · ${ageStr}` : ''}
                  </option>
                );
              })}
            </select>
            <select
              aria-label="Target consultation row"
              value={targetRowChoice === 'auto' ? 'auto' : String(targetRowChoice)}
              onChange={(e) =>
                setTargetRowChoice(e.target.value === 'auto' ? 'auto' : Number(e.target.value))
              }
              className="rounded-sm border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 focus:border-[#0F2942] focus:outline-none"
            >
              <option value="auto">Into: Next Empty / New Row</option>
              {rows.map((r, i) => (
                <option key={i} value={String(i)}>
                  Into: Row #{i + 1}
                  {r.col4Name.trim() ? ` (${r.col4Name.trim().slice(0, 18)})` : ' (Empty)'}
                </option>
              ))}
            </select>
            <span className="text-[11px] text-slate-500">
              Or click any cell to write consultation notes manually.
            </span>
          </div>
        )}

        {autoFillNotice && (
          <div className="rounded-sm border border-teal-300 bg-teal-50 px-3 py-1.5 flex items-center justify-between gap-2 text-xs text-[#0F2942]">
            <span className="font-medium">{autoFillNotice.message}</span>
            <button
              type="button"
              onClick={() => setAutoFillNotice(null)}
              className="p-0.5 text-[#0F2942] hover:opacity-70 cursor-pointer shrink-0"
              aria-label="Dismiss notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-slate-200">
          <div className="relative flex-1 max-w-[280px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={rowSearch}
              onChange={(e) => setRowSearch(e.target.value)}
              placeholder="Search patient, complaint, diagnosis, Rx..."
              className="w-full pl-7 pr-2 py-1 rounded-sm border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter by disposition"
            value={dispFilter}
            onChange={(e) => setDispFilter(e.target.value)}
            className="rounded-sm border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:border-[#0F2942] focus:outline-none"
          >
            <option value="ALL">All Dispositions (Décision)</option>
            {CONSULTATION_DISPOSITION_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* SECTION A — FILLED & FILLABLE CONSULTATION BOOK TABLE */}
      {showFilledSection && (
        <div className="space-y-3">
          {tableDisplay === 'both' && (
            <div className="border border-slate-200 rounded-sm bg-slate-50 px-3 py-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#0F2942]">
                1. Filled &amp; Fillable Doctor&apos;s Consultation Book ({rows.length} Active Rows)
              </div>
              <div className="text-[11px] text-slate-600">
                Select any patient to auto-fill demographics &amp; history, or type consultation notes directly · Formatted for{' '}
                <span className="font-mono font-semibold text-[#0F2942]">{paperSpec.label}</span>
              </div>
            </div>
          )}

          {viewMode === 'continuous' ? (
            <div className="print-page-break">
              {renderUnifiedTable(filteredIndexedRows, false, fitAllOnScreen)}
            </div>
          ) : (
            <div className="border border-slate-300 rounded-sm bg-white p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-sm bg-[#0F2942] text-white">
                    CONSULT #{activeCardIdx + 1} of {rows.length}
                  </span>
                  <span className="text-sm font-bold text-[#0F2942]">
                    {activeCardRow.col4Name || 'New Consultation Entry'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={activeCardIdx <= 0}
                    onClick={() => setSelectedRowIdx((i) => Math.max(0, i - 1))}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={activeCardIdx >= rows.length - 1}
                    onClick={() => setSelectedRowIdx((i) => Math.min(rows.length - 1, i + 1))}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] disabled:opacity-40 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {CONSULTATION_REGISTER_COLUMNS.map((col) => (
                  <div
                    key={col.colNum}
                    className={`space-y-1 ${col.inputKind === 'textarea' ? 'sm:col-span-2 lg:col-span-3' : ''}`}
                  >
                    <label className="block text-[11px] font-semibold text-slate-700">
                      <span className="inline-block font-mono mr-1 px-1 rounded-[2px] text-[10px] bg-slate-200 text-slate-800">
                        {col.colNum}
                      </span>
                      {col.frLabel} / <span className="italic font-normal">{col.enLabel}</span>
                    </label>
                    {renderCellInput(activeCardRow, activeCardIdx, col, false)}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Filled Consultation Summary */}
          <div className="border border-slate-300 rounded-sm bg-slate-50/90 px-3 py-2 flex flex-wrap items-center justify-between gap-3 text-[11px]">
            <div className="font-bold text-[#0F2942] uppercase tracking-wide text-[10.5px]">
              Filled Consultation Book · Daily Summary
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-[11px]">
              <span>Consults: <strong className="text-[#0F2942]">{summary.totalConsults}</strong></span>
              <span>New (1): <strong>{summary.newCases}</strong></span>
              <span>Old (2): <strong>{summary.oldCases}</strong></span>
              <span className="text-emerald-700">Home: <strong>{summary.homeCount}</strong></span>
              <span className="text-[#0F2942]">Admitted: <strong>{summary.admittedCount}</strong></span>
              <span className="text-amber-700">Referred: <strong>{summary.referredCount}</strong></span>
              <span className="text-teal-700">Follow-Up: <strong>{summary.followUpCount}</strong></span>
              <span className="text-red-700">Died: <strong>{summary.diedCount}</strong></span>
            </div>
          </div>
        </div>
      )}

      {/* SECTION B — UNFILLED / BLANK PRINTABLE CONSULTATION BOOK TABLE (Always Shown!) */}
      {showBlankSection && (
        <div className="space-y-3 pt-2">
          <div className="border border-slate-200 rounded-sm bg-slate-100/80 px-3 py-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-800">
              {tableDisplay === 'both' ? '2. ' : ''}Unfilled / Blank Printable Consultation Book Table ({CONSULTATION_ROWS_PER_PAGE} Empty Ruled Rows)
            </div>
            <div className="text-[11px] text-slate-600">
              Long landscape desk register book ready for hospital printing &amp; handwritten consultation notes on{' '}
              <span className="font-mono font-semibold text-slate-800">{paperSpec.label}</span>
            </div>
          </div>

          <div className="print-page-break">
            {renderUnifiedTable(blankIndexedRows, true, fitAllOnScreen)}
          </div>

          <div className="border border-slate-300 rounded-sm bg-slate-50/90 px-3 py-2 flex flex-wrap items-center justify-between gap-3 text-[11px]">
            <div className="font-bold text-slate-800 uppercase tracking-wide text-[10.5px]">
              Unfilled Consultation Sheet · Daily Summary
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] text-slate-600">
              <span>Total Consults: ____</span>
              <span>New (1): ____</span>
              <span>Old (2): ____</span>
              <span>Home: ____</span>
              <span>Admitted: ____</span>
              <span>Referred: ____</span>
              <span>Follow-Up: ____</span>
              <span>Died: ____</span>
            </div>
          </div>
        </div>
      )}

      {patients.length > 0 && (
        <datalist id="consultation-book-patients-datalist">
          {patients.map((p) => (
            <option key={p.id} value={p.fullName}>
              {p.mrn} {p.sex ? `· ${p.sex}` : ''} {p.phone ? `· ${p.phone}` : ''}
            </option>
          ))}
        </datalist>
      )}

      {reportModalMode && (
        <RegisterReportsModal
          mode={reportModalMode}
          branding={branding}
          wardLabel={wardLabel || 'General Outpatient & Internal Medicine'}
          onClose={() => setReportModalMode(null)}
        />
      )}
    </div>
  );
}
