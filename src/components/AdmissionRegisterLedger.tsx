import {useEffect, useState} from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Columns,
  Download,
  FileSpreadsheet,
  LayoutList,
  Maximize2,
  Minimize2,
  Plus,
  RotateCw,
  Search,
  Wand2,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  ADMISSION_LEFT_COLUMNS,
  ADMISSION_OUTCOME_OPTIONS,
  ADMISSION_REGISTER_COLUMNS,
  ADMISSION_RIGHT_COLUMNS,
  REGISTER_ROWS_PER_PAGE,
  buildAdmissionRegisterCsv,
  buildAdmissionRowFromPatient,
  computeHospitalisationDays,
  computeMinsanteAgeFromDob,
  computeNextMonthlyOrderNumber,
  computeRegisterSummary,
  createEmptyAdmissionRow,
  formatTodayDdMmYyyy,
  generateMinsantePatientCode,
  isAdmissionRowEmpty,
  validateAdmissionRow,
  type AdmissionRegisterRow,
  type RegisterColumnSpec,
} from '../shared/admission-register.ts';
import {
  PAPER_SIZE_SPECS,
  type DocumentInstance,
  type HospitalBranding,
  type PaperSize,
  type PatientRecord,
} from '../shared/types.ts';
import {authFetch} from '../lib/firebase.ts';
import {MinsanteInstructionsSheets} from './MinsanteInstructionsSheets.tsx';
import {RegisterReportsModal} from './RegisterReportsModal.tsx';

interface AdmissionRegisterLedgerProps {
  value: unknown;
  isBlank: boolean;
  readOnly: boolean;
  paperSize?: PaperSize;
  branding?: HospitalBranding;
  wardLabel?: string;
  patients?: PatientRecord[];
  documents?: DocumentInstance[];
  onChange: (rows: AdmissionRegisterRow[]) => void;
  onFocusField?: () => void;
  onBlurField?: () => void;
}

type ViewMode = 'continuous' | 'facing' | 'card';
type TableDisplayMode = 'both' | 'filled' | 'blank';

function normalizeRows(raw: unknown, isBlank: boolean): AdmissionRegisterRow[] {
  if (Array.isArray(raw) && raw.length > 0) {
    return raw.map((item) => {
      const base = createEmptyAdmissionRow();
      if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        for (const col of ADMISSION_REGISTER_COLUMNS) {
          const val = rec[col.key];
          if (val !== undefined && val !== null) {
            base[col.key] = String(val);
          }
        }
      }
      return base;
    });
  }
  const defaultCount = isBlank ? REGISTER_ROWS_PER_PAGE : 3;
  return Array.from({length: defaultCount}, (_, idx) =>
    isBlank
      ? createEmptyAdmissionRow()
      : createEmptyAdmissionRow(idx + 1, idx === 0 ? formatTodayDdMmYyyy() : ''),
  );
}

const TOTAL_24_WEIGHT = ADMISSION_REGISTER_COLUMNS.reduce((acc, c) => acc + c.pdfWeight, 0);
const TOTAL_24_WIDE_PX = ADMISSION_REGISTER_COLUMNS.reduce((acc, c) => acc + c.minWidthPx, 0) + 64;
const PART1_WEIGHT = ADMISSION_LEFT_COLUMNS.reduce((acc, c) => acc + c.pdfWeight, 0);
const PART2_WEIGHT = ADMISSION_RIGHT_COLUMNS.reduce((acc, c) => acc + c.pdfWeight, 0);

const VERTICAL_TEXT_STYLE = {
  writingMode: 'vertical-rl' as const,
  transform: 'rotate(180deg)',
};

export function AdmissionRegisterLedger({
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
}: AdmissionRegisterLedgerProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('continuous');
  const [tableDisplay, setTableDisplay] = useState<TableDisplayMode>('both');
  const [fitAllOnScreen, setFitAllOnScreen] = useState<boolean>(false);
  const [hardCopyHeaders, setHardCopyHeaders] = useState<boolean>(true);
  const [selectedRowIdx, setSelectedRowIdx] = useState<number>(0);
  // Default ON in Blank Print mode so the full 2-page bilingual MINSANTE instruction sheets are immediately visible & printable
  const [showInstructions, setShowInstructions] = useState<boolean>(isBlank);
  const [instLang, setInstLang] = useState<'BOTH' | 'EN' | 'FR'>('BOTH');
  const [rowSearch, setRowSearch] = useState<string>('');
  const [outcomeFilter, setOutcomeFilter] = useState<string>('ALL');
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
        return (await res.json()) as {nextMonthlyOrderNumber?: number};
      })
      .then((data) => {
        if (!cancelled && data && typeof data.nextMonthlyOrderNumber === 'number') {
          setServerNextOrder(data.nextMonthlyOrderNumber);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isBlank, documents.length]);

  // Mini MINSANTE Col 9 Patient Code Builder state (Guided Row Entry)
  const [showCodeHelper, setShowCodeHelper] = useState<boolean>(false);
  const [helperDob, setHelperDob] = useState<string>('');
  const [helperMotherInitial, setHelperMotherInitial] = useState<string>('');

  const paperSpec = PAPER_SIZE_SPECS[paperSize] ?? PAPER_SIZE_SPECS.LONG_3X;
  const wideScrollPx =
    paperSize === 'LONG_4X'
      ? Math.round(TOTAL_24_WIDE_PX * 1.48)
      : paperSize === 'LONG_3X'
        ? Math.round(TOTAL_24_WIDE_PX * 1.2)
        : TOTAL_24_WIDE_PX;
  const paperBannerLabel =
    paperSize === 'LONG_4X'
      ? '4×A4 EXTRA-LONG BOOK (1188 × 210 mm LANDSCAPE)'
      : paperSize === 'LONG_3X'
        ? '3×A4 LONG BOOK (891 × 210 mm LANDSCAPE)'
        : paperSize === 'A5'
          ? 'A5 LANDSCAPE (210 × 148 mm)'
          : 'A4 LANDSCAPE (297 × 210 mm)';

  const rows = normalizeRows(value, false);
  const blankPrintRows = Array.from({length: REGISTER_ROWS_PER_PAGE}, () =>
    createEmptyAdmissionRow(),
  );
  const activeCardIdx = Math.min(selectedRowIdx, Math.max(0, rows.length - 1));
  const summary = computeRegisterSummary(rows);
  const showFilledSection = tableDisplay === 'both' || tableDisplay === 'filled';
  const showBlankSection = tableDisplay === 'both' || tableDisplay === 'blank';

  const filteredIndexedRows = rows
    .map((row, idx) => ({row, idx}))
    .filter(({row}) => {
      if (outcomeFilter !== 'ALL' && row.col22Future !== outcomeFilter) return false;
      const q = rowSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        row.col4Name.toLowerCase().includes(q) ||
        row.col9PatientCode.toLowerCase().includes(q) ||
        row.col15EntryDiagnosis.toLowerCase().includes(q) ||
        row.col20DischargeDiagnosis.toLowerCase().includes(q) ||
        row.col11Residence.toLowerCase().includes(q) ||
        row.col1Date.toLowerCase().includes(q)
      );
    });

  const validationIssuesCount = rows.reduce((count, row) => {
    const v = validateAdmissionRow(row);
    return count + (v.dateOrderInvalid ? 1 : 0) + (v.malePregnantConflict ? 1 : 0);
  }, 0);

  const getNextMonthlyOrder = (list: AdmissionRegisterRow[]): number => {
    const localNext = computeNextMonthlyOrderNumber(documents, list, formatTodayDdMmYyyy());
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
      // Auto mode: update existing row for this patient if already in register, else first empty row, else append
      const normMrn = patient.mrn.trim().toLowerCase();
      const normName = patient.fullName.trim().toLowerCase();
      const existingMatchIdx = rows.findIndex(
        (r) =>
          (normMrn && r.col9PatientCode.trim().toLowerCase() === normMrn) ||
          (normName && r.col4Name.trim().toLowerCase() === normName),
      );
      if (existingMatchIdx >= 0) {
        destIdx = existingMatchIdx;
      } else {
        const firstEmptyIdx = rows.findIndex((r) => isAdmissionRowEmpty(r));
        if (firstEmptyIdx >= 0) {
          destIdx = firstEmptyIdx;
        } else {
          destIdx = rows.length;
          shouldAppend = true;
        }
      }
    }

    const orderNumber = shouldAppend
      ? getNextMonthlyOrder(rows)
      : parseInt(rows[destIdx]?.col2OrderMonth || '', 10) || destIdx + 1;

    const {row: filledRow, filledCount, hadPriorRecords} = buildAdmissionRowFromPatient(patient, {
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
      message: `Row #${destIdx + 1} auto-filled (${filledCount} columns) for ${patient.fullName}${
        patient.mrn ? ` (${patient.mrn})` : ''
      }${hadPriorRecords ? ' including prior hospital records' : ''} — click any cell to edit or type manually.`,
    });
  };

  const updateCell = (rowIndex: number, key: keyof AdmissionRegisterRow, nextVal: string) => {
    // If doctor selects an exact saved patient from the Col 4 autocomplete list, auto-fill their full row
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

    const nextRows = rows.map((row, idx) => {
      if (idx !== rowIndex) return row;
      const updated: AdmissionRegisterRow = {...row, [key]: nextVal};

      // Clinical safety guard: Male patient defaults to Not Pregnant (2)
      if (key === 'col5Sex' && nextVal === 'M') {
        updated.col8Pregnant = '2';
      }
      // Recalculate inclusive MINSANTE hospitalization days (Col 19)
      if (key === 'col14EntryDate' || key === 'col18DischargeDate') {
        const autoDays = computeHospitalisationDays(
          updated.col14EntryDate,
          updated.col18DischargeDate,
        );
        if (autoDays) {
          updated.col19HospDays = autoDays;
        } else if (!updated.col18DischargeDate.trim()) {
          updated.col19HospDays = '';
        }
      }
      // Mirror admission date into Col 14 if empty
      if (key === 'col1Date' && !updated.col14EntryDate.trim()) {
        updated.col14EntryDate = nextVal;
      }
      return updated;
    });
    onChange(nextRows);
  };

  const addRow = () => {
    const nextOrder = getNextMonthlyOrder(rows);
    const nextRows = [...rows, createEmptyAdmissionRow(nextOrder, formatTodayDdMmYyyy())];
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
    const csv = buildAdmissionRegisterCsv(rows);
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MINSANTE-Admission-Register-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const renderCellInput = (
    row: AdmissionRegisterRow,
    rowIndex: number,
    col: RegisterColumnSpec,
    compact = true,
  ) => {
    const cellVal = row[col.key] ?? '';
    const v = validateAdmissionRow(row);
    const hasCellError =
      (col.colNum === 18 && v.dateOrderInvalid) ||
      (col.colNum === 8 && v.malePregnantConflict);

    const baseTextCls = col.isRedDate
      ? 'text-red-700 font-semibold font-mono tabular-nums register-date-red'
      : col.inputKind === 'code' || col.isDateSlash
        ? 'font-mono tabular-nums text-slate-900'
        : 'text-slate-900';
    const errorRing = hasCellError
      ? 'border border-red-600 bg-red-50/70'
      : '';
    const aria = `Row ${rowIndex + 1} · Column ${col.colNum}: ${col.frLabel} / ${col.enLabel}`;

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
          } ${baseTextCls} ${errorRing} focus:bg-slate-50 focus:outline-none`}
        >
          <option value="">—</option>
          {col.options.map((opt) => (
            <option
              key={opt.value}
              value={opt.value}
              disabled={col.colNum === 8 && row.col5Sex === 'M' && opt.value === '1'}
            >
              {compact ? opt.value : opt.label}
            </option>
          ))}
        </select>
      );
    }

    return (
      <input
        type="text"
        aria-label={aria}
        list={col.colNum === 4 && patients.length > 0 ? 'minsante-register-patients-datalist' : undefined}
        value={cellVal}
        disabled={readOnly}
        onFocus={() => onFocusField?.()}
        onBlur={() => onBlurField?.()}
        onChange={(e) => updateCell(rowIndex, col.key, e.target.value)}
        placeholder={
          col.colNum === 4 && patients.length > 0
            ? 'Type name or pick saved patient…'
            : col.isDateSlash
              ? 'dd/mm/yyyy'
              : compact
                ? ''
                : col.example
        }
        className={`w-full rounded-[2px] ${
          compact
            ? fitAllOnScreen
              ? 'px-0.5 py-0.5 text-[9px] bg-transparent'
              : 'px-1.5 py-1 text-[11px] bg-transparent'
            : 'px-2.5 py-1.5 text-[12.5px] border border-slate-300 bg-white'
        } ${baseTextCls} ${errorRing} placeholder:text-slate-300 focus:bg-slate-50 focus:outline-none`}
      />
    );
  };

  const renderHeaderCellInner = (
    col: RegisterColumnSpec,
    compactFit: boolean,
    useHardCopy: boolean,
  ) => {
    // Flat horizontal fallback when user turns Hard-Copy Orientation OFF
    if (!useHardCopy) {
      return (
        <div className="px-1 py-1.5 text-center">
          <div
            className={`${
              compactFit ? 'text-[7px]' : 'text-[9.5px]'
            } print:text-[6px] font-bold text-slate-900 leading-tight break-words`}
          >
            {col.singleHeaderLabel ? col.frLabel : `${col.frLabel} /`}
          </div>
          {!col.singleHeaderLabel && (
            <div
              className={`${
                compactFit ? 'text-[6.5px]' : 'text-[9px]'
              } print:text-[5.5px] italic font-medium text-slate-700 leading-tight mt-0.5 break-words`}
            >
              {col.enLabel}
            </div>
          )}
        </div>
      );
    }

    const boxHeightCls = compactFit
      ? 'h-[164px] print:h-[138px]'
      : 'h-[196px] print:h-[138px]';
    const mainTxtCls = compactFit
      ? 'text-[7.2px] print:text-[6.2px]'
      : 'text-[10px] print:text-[6.2px]';
    const subTxtCls = compactFit
      ? 'text-[5.5px] print:text-[4.8px]'
      : 'text-[7.2px] print:text-[4.8px]';

    // 1. STRICTLY VERTICAL (-90deg bottom-to-top) COLUMNS — Exact match to WA0026 & WA0030
    // (Cols 2, 5, 6, 7, 8, 9, 14, 15, 16, 17, 18, 19, 20, 22)
    if (col.headerOrientation === 'vertical') {
      // Single-line vertical headers with optional upper key (Cols 2, 5, 6, 7, 8, 9, 14, 17)
      const isSingleLineVertical =
        col.colNum === 2 ||
        col.colNum === 5 ||
        col.colNum === 6 ||
        col.colNum === 7 ||
        col.colNum === 8 ||
        col.colNum === 9 ||
        col.colNum === 14 ||
        col.colNum === 17;

      // Col 22 Devenir / Future: centered bold title + 2 tiny parenthetical outcome lines vertically
      if (col.colNum === 22) {
        return (
          <div className={`w-full ${boxHeightCls} flex items-center justify-center overflow-hidden px-0.5 py-1.5 select-none`}>
            <div style={VERTICAL_TEXT_STYLE} className="text-center leading-tight">
              <div className={`${mainTxtCls} font-bold text-slate-900 whitespace-nowrap`}>
                {col.frLabel} / {col.enLabel}
              </div>
              {col.subLines?.map((line, i) => (
                <div
                  key={i}
                  className={`${subTxtCls} font-normal text-slate-700 whitespace-nowrap leading-[1.15]`}
                >
                  {line}
                </div>
              ))}
            </div>
          </div>
        );
      }

      // Cols 5, 7, 8: Vertical title near bottom + tiny vertical legend at top (exact WA0026 layout)
      if ((col.colNum === 5 || col.colNum === 7 || col.colNum === 8) && col.subLines) {
        return (
          <div className={`w-full ${boxHeightCls} flex flex-col items-center justify-between overflow-hidden px-0.5 py-1.5 select-none`}>
            <div style={VERTICAL_TEXT_STYLE} className="text-left leading-[1.12]">
              {col.subLines.map((line, i) => (
                <div
                  key={i}
                  className={`${subTxtCls} font-medium text-slate-700 whitespace-nowrap`}
                >
                  {line}
                </div>
              ))}
            </div>
            <div style={VERTICAL_TEXT_STYLE} className="text-left leading-tight">
              <span className={`${mainTxtCls} font-semibold text-slate-900 whitespace-nowrap`}>
                {col.singleHeaderLabel ? col.frLabel : `${col.frLabel}/ `}
              </span>
              {!col.singleHeaderLabel && (
                <span className={`${mainTxtCls} italic font-medium text-slate-800 whitespace-nowrap`}>
                  {col.enLabel}
                </span>
              )}
            </div>
          </div>
        );
      }

      // Col 6: Âge / Age (préciser l'unité ans/mois/specify years/months) on one vertical bottom-to-top line
      if (col.colNum === 6) {
        return (
          <div className={`w-full ${boxHeightCls} flex items-end justify-center overflow-hidden px-0.5 py-1.5 select-none`}>
            <div style={VERTICAL_TEXT_STYLE} className="text-left leading-tight whitespace-nowrap">
              <span className={`${mainTxtCls} font-semibold text-slate-900`}>
                {col.frLabel} / {col.enLabel}{' '}
              </span>
              <span className={`${subTxtCls} font-normal text-slate-700`}>
                {col.subLines?.[0]}
              </span>
            </div>
          </div>
        );
      }

      // Other single-line vertical columns (Cols 2, 9, 14, 17)
      if (isSingleLineVertical) {
        return (
          <div className={`w-full ${boxHeightCls} flex items-end justify-center overflow-hidden px-0.5 py-2 select-none`}>
            <div style={VERTICAL_TEXT_STYLE} className="text-left leading-tight whitespace-nowrap">
              <span className={`${mainTxtCls} font-semibold text-slate-900`}>
                {col.frLabel} /{' '}
              </span>
              <span className={`${mainTxtCls} italic font-medium text-slate-800`}>
                {col.enLabel}
              </span>
            </div>
          </div>
        );
      }

      // 2-line vertical columns (Cols 15, 16, 18, 19, 20 — exact WA0030 layout: FR/ + EN italic bottom-aligned)
      return (
        <div className={`w-full ${boxHeightCls} flex items-end justify-center overflow-hidden px-0.5 py-2 select-none`}>
          <div style={VERTICAL_TEXT_STYLE} className="text-left leading-[1.2]">
            <div className={`${mainTxtCls} font-semibold text-slate-900 whitespace-nowrap`}>
              {col.frLabel}/
            </div>
            <div className={`${mainTxtCls} italic font-medium text-slate-800 whitespace-nowrap`}>
              {col.enLabel}
            </div>
          </div>
        </div>
      );
    }

    // 2. HORIZONTAL TITLE + VERTICAL SUB-NOTE (Cols 3, 10, 11 — exact WA0026 layout)
    if (col.headerOrientation === 'horizontal_with_vertical_sub') {
      if (col.subPosition === 'top') {
        // Col 3: tiny vertical key (1- Nouveau/New · 2- Ancien/old) at TOP + horizontal "Cas / Case" centered below
        return (
          <div className={`w-full ${boxHeightCls} flex flex-col items-center justify-between overflow-hidden px-0.5 py-1.5 select-none`}>
            <div style={VERTICAL_TEXT_STYLE} className="text-left leading-[1.15]">
              {col.subLines?.map((line, i) => (
                <div key={i} className={`${subTxtCls} font-medium text-slate-700 whitespace-nowrap`}>
                  {line}
                </div>
              ))}
            </div>
            <div className="text-center leading-tight pb-2">
              <div className={`${mainTxtCls} font-semibold text-slate-900`}>{col.frLabel} /</div>
              <div className={`${mainTxtCls} italic font-medium text-slate-800`}>{col.enLabel}</div>
            </div>
          </div>
        );
      }

      // Cols 10 & 11: horizontal title centered in upper/middle area + tiny vertical sub-note at bottom
      return (
        <div className={`w-full ${boxHeightCls} flex flex-col items-center justify-between overflow-hidden px-1 py-2 select-none`}>
          <div className="flex-1 flex flex-col items-center justify-center text-center leading-tight">
            <div className={`${mainTxtCls} font-semibold text-slate-900 break-words`}>
              {col.colNum === 10 ? `${col.frLabel} /` : col.frLabel}
            </div>
            <div className={`${mainTxtCls} italic font-medium text-slate-800 break-words`}>
              {col.colNum === 11 ? `/ ${col.enLabel}` : col.enLabel}
            </div>
          </div>
          {col.subLines && (
            <div style={VERTICAL_TEXT_STYLE} className="text-left leading-[1.12] max-h-[68px]">
              {col.subLines.map((line, i) => (
                <div key={i} className={`${subTxtCls} font-normal text-slate-600 whitespace-nowrap`}>
                  {line}
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    // 3. STRICTLY HORIZONTAL (0deg) COLUMNS — Exact match to WA0026 & WA0030
    // (Cols 1, 4, 12, 13, 21, 23, 24)
    if (col.colNum === 4) {
      // Col 4: Single horizontal line centered across the wide Noms et Prénoms column
      return (
        <div className={`w-full ${boxHeightCls} flex items-center justify-center px-2 py-2 text-center select-none`}>
          <div className={`${mainTxtCls} font-semibold text-slate-900`}>
            {col.frLabel} / <span className="font-medium">{col.enLabel}</span>
          </div>
        </div>
      );
    }

    if (col.colNum === 23) {
      // Col 23: Stacked horizontal lines matching WA0030 (N° de reçu/ | Indigence / | Receipt | No.Indigence)
      return (
        <div className={`w-full ${boxHeightCls} flex flex-col items-center justify-center px-1 py-2 text-center leading-[1.2] select-none`}>
          <div className={`${mainTxtCls} font-semibold text-slate-900`}>N° de reçu/</div>
          <div className={`${mainTxtCls} font-semibold text-slate-900`}>Indigence /</div>
          <div className={`${mainTxtCls} italic font-medium text-slate-800`}>Receipt</div>
          <div className={`${mainTxtCls} italic font-medium text-slate-800`}>No.Indigence</div>
        </div>
      );
    }

    return (
      <div className={`w-full ${boxHeightCls} flex flex-col items-center justify-center px-1 py-2 text-center leading-tight select-none`}>
        <div className={`${mainTxtCls} font-semibold text-slate-900 break-words`}>
          {col.singleHeaderLabel ? col.frLabel : `${col.frLabel}/`}
        </div>
        {!col.singleHeaderLabel && (
          <div className={`${mainTxtCls} italic font-medium text-slate-800 break-words mt-0.5`}>
            {col.enLabel}
          </div>
        )}
      </div>
    );
  };

  /**
   * ONE UNIFIED 24-COLUMN HORIZONTAL TABLE (Columns 1 → 13 → 14 Date d'entrée → 24 Observations)
   * Used for BOTH Blank Print mode AND Continuous Digital Fill mode AND Unified Landscape Printing!
   */
  const renderUnified24ColTable = (
    sheetRows: Array<{row: AdmissionRegisterRow; idx: number}>,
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
              ? "UNFILLED / BLANK REGISTER TABLE — REGISTRE D'HOSPITALISATION (15 RULED ROWS · READY TO PRINT)"
              : "FILLED / LIVE REGISTER TABLE — REGISTRE D'HOSPITALISATION (EDITABLE · AUTO-FILL ENABLED)"}
          </span>
          <span className="font-mono text-[9.5px] text-slate-200 uppercase whitespace-nowrap">
            {paperBannerLabel} · COLS 1 → 24
          </span>
        </div>

        <table
          className="register-unified-table w-full border-collapse text-left table-fixed print:w-full print:min-w-0"
          style={tableStyle}
        >
          <thead>
            {/* Bilingual Column Titles (1 → 24 seamlessly in one table, matching exact vertical/horizontal hard-copy orientation) */}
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
              {ADMISSION_REGISTER_COLUMNS.map((col) => {
                const pctWidth = `${((col.pdfWeight / TOTAL_24_WEIGHT) * 97.5).toFixed(2)}%`;
                return (
                  <th
                    key={col.colNum}
                    title={`Col ${col.colNum}: ${col.frLabel}${col.singleHeaderLabel ? '' : ` / ${col.enLabel}`}${col.subLabel ? ` (${col.subLabel})` : ''}`}
                    style={{width: pctWidth}}
                    className={`p-0 align-bottom text-center border-r last:border-r-0 ${
                      col.colNum === 13
                        ? 'border-r-[2.5px] border-r-[#0F2942]'
                        : 'border-slate-400'
                    }`}
                  >
                    {renderHeaderCellInner(col, compactFit, hardCopyHeaders)}
                  </th>
                );
              })}
              {!blankLayout && !readOnly && (
                <th className="border-l border-slate-400 px-1 py-1.5 w-[28px] no-print" />
              )}
            </tr>

            {/* Shaded Official MINSANTE Column Number Band: 1 .. 13 | 14 .. 24 */}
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
              {ADMISSION_REGISTER_COLUMNS.map((col) => (
                <th
                  key={col.colNum}
                  className={`py-0.5 text-center border-r last:border-r-0 ${
                    compactFit ? 'text-[7.5px]' : 'text-[10px]'
                  } print:text-[6.5px] ${
                    col.colNum === 13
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
                      title="Open row in Guided Row Entry Card"
                      className="hover:underline cursor-pointer"
                    >
                      {rIdx + 1}
                    </button>
                  )}
                </td>

                {ADMISSION_REGISTER_COLUMNS.map((col) => (
                  <td
                    key={col.colNum}
                    className={`border-r last:border-r-0 align-middle ${
                      col.colNum === 13
                        ? 'border-r-[2.5px] border-r-[#0F2942]'
                        : 'border-slate-300'
                    } ${blankLayout ? 'h-[28px] px-0.5 text-center' : 'p-0.5'}`}
                  >
                    {blankLayout ? (
                      rIdx === 0 && (col.colNum === 14 || col.colNum === 18) ? (
                        <span
                          className={`font-mono ${
                            compactFit ? 'text-[6.5px]' : 'text-[9.5px]'
                          } print:text-[6px] text-slate-500 tracking-wider`}
                        >
                          --/--/--
                        </span>
                      ) : rIdx === 0 && col.colNum === 1 ? (
                        <span
                          className={`font-mono ${
                            compactFit ? 'text-[6.5px]' : 'text-[9.5px]'
                          } print:text-[6px] text-red-600 tracking-wider`}
                        >
                          --/--/--
                        </span>
                      ) : (
                        <span className="block h-5" />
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
                        aria-label={`Remove row ${rIdx + 1}`}
                        title={`Remove row ${rIdx + 1}`}
                      >
                        <Trash2 className="w-3 h-3 text-[#0F2942]" />
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}

            {!blankLayout && sheetRows.length === 0 && (
              <tr>
                <td colSpan={26} className="py-6 text-center text-xs text-slate-500">
                  No register rows match your current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="border-t border-slate-400 bg-slate-50 px-3 py-1 flex items-center justify-between text-[8.5px] font-mono uppercase tracking-widest text-slate-600">
          <span>HOSPITALIZATION REGISTER</span>
          <span>ONE UNIFIED 24-COLUMN TABLE · COLS 1–24 ({sheetRows.length} ROWS)</span>
        </div>
      </div>
    );
  };

  /**
   * Optional 2-Page Facing Spread (Cols 1–13 / Cols 14–24) for standard A4 printers
   */
  const renderFacingSheetTable = (
    cols: RegisterColumnSpec[],
    sheetRows: Array<{row: AdmissionRegisterRow; idx: number}>,
    partLabel: string,
    blankLayout: boolean,
    showPatientRefOnRight = false,
  ) => (
    <div className="border border-slate-700 bg-white overflow-x-auto print:overflow-visible">
      <div className="bg-[#0F2942] text-white px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold tracking-wide min-w-[1040px] print:min-w-0">
        <span>{partLabel}</span>
        <span className="font-mono text-[10px] text-slate-200 uppercase">
          HOSPITALIZATION REGISTER · A4 LANDSCAPE SPREAD
        </span>
      </div>
      <table className="w-full min-w-[1040px] print:min-w-0 border-collapse text-left table-fixed">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-500">
            <th className="border-r border-slate-400 px-1 py-1.5 text-center text-[9.5px] font-bold text-slate-600 w-[30px]">
              #
            </th>
            {showPatientRefOnRight && !blankLayout && (
              <th className="border-r border-slate-500 px-1.5 py-1.5 text-[9.5px] font-bold text-[#0F2942] bg-slate-100 w-[115px]">
                <div>Patient (Ref Col 4)</div>
                <div className="font-normal text-slate-500 text-[8.5px]">Linked Row</div>
              </th>
            )}
            {cols.map((col) => {
              const partTotal = col.part === 1 ? PART1_WEIGHT : PART2_WEIGHT;
              const pct = ((col.pdfWeight / partTotal) * 96).toFixed(2);
              return (
                <th
                  key={col.colNum}
                  title={`Col ${col.colNum}: ${col.frLabel}${col.singleHeaderLabel ? '' : ` / ${col.enLabel}`}${col.subLabel ? ` (${col.subLabel})` : ''}`}
                  style={{width: `${pct}%`}}
                  className="border-r border-slate-400 last:border-r-0 p-0 align-bottom text-center"
                >
                  {renderHeaderCellInner(col, false, hardCopyHeaders)}
                </th>
              );
            })}
            {!blankLayout && !readOnly && (
              <th className="border-l border-slate-400 px-1 py-1.5 w-[28px] no-print" />
            )}
          </tr>
          <tr className="bg-slate-200/90 border-b border-slate-700 text-[10px] font-mono font-bold text-slate-900">
            <th className="border-r border-slate-400 py-0.5 text-center text-[9px] text-slate-600">
              Row
            </th>
            {showPatientRefOnRight && !blankLayout && (
              <th className="border-r border-slate-500 py-0.5 text-center text-[9px] text-[#0F2942] bg-slate-200">
                ← 4
              </th>
            )}
            {cols.map((col) => (
              <th
                key={col.colNum}
                className={`border-r border-slate-400 last:border-r-0 py-0.5 text-center ${
                  col.isRedDate ? 'text-red-700' : 'text-slate-900'
                }`}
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
                displayIdx % 2 === 1 && !blankLayout ? 'bg-slate-50/40' : 'bg-white'
              }`}
            >
              <td className="border-r border-slate-500 px-1 py-1 text-center font-mono text-[10px] font-bold text-slate-800 bg-slate-200/80 align-middle">
                {rIdx + 1}
              </td>
              {showPatientRefOnRight && !blankLayout && (
                <td className="border-r border-slate-500 px-1.5 py-1 text-[10.5px] font-medium text-[#0F2942] bg-slate-50/80 truncate align-middle">
                  {row.col4Name || <span className="text-slate-400 italic">Row #{rIdx + 1}</span>}
                </td>
              )}
              {cols.map((col) => (
                <td
                  key={col.colNum}
                  className={`border-r border-slate-400 last:border-r-0 align-middle ${
                    blankLayout ? 'h-[30px] px-1 text-center' : 'p-0.5'
                  }`}
                >
                  {blankLayout ? (
                    rIdx === 0 && (col.colNum === 14 || col.colNum === 18) ? (
                      <span className="font-mono text-[10px] text-slate-500 tracking-wider">
                        --/--/--
                      </span>
                    ) : rIdx === 0 && col.colNum === 1 ? (
                      <span className="font-mono text-[10px] text-red-500 tracking-wider">
                        --/--/--
                      </span>
                    ) : (
                      <span className="block h-5" />
                    )
                  ) : (
                    renderCellInput(row, rIdx, col, true)
                  )}
                </td>
              ))}
              {!blankLayout && !readOnly && (
                <td className="border-l border-slate-400 p-1 text-center align-middle no-print">
                  {rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRow(rIdx)}
                      className="text-[#0F2942] hover:opacity-70 cursor-pointer"
                      aria-label={`Remove row ${rIdx + 1}`}
                      title={`Remove row ${rIdx + 1}`}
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
      <div className="border-t border-slate-400 bg-slate-50 px-3 py-1 flex items-center justify-between text-[9px] font-mono uppercase tracking-widest text-slate-600 min-w-[1040px] print:min-w-0">
        <span>HOSPITALIZATION REGISTER</span>
        <span>
          {cols[0]?.colNum === 1
            ? `LEFT PAGE · COLUMNS 1–13 (${sheetRows.length} ROWS)`
            : `RIGHT CONTINUATION PAGE · COLUMNS 14–24 (${sheetRows.length} ROWS)`}
        </span>
      </div>
    </div>
  );

  const activeCardRow = rows[activeCardIdx] ?? createEmptyAdmissionRow(1);
  const activeCardValidation = validateAdmissionRow(activeCardRow);
  const blankIndexedRows = blankPrintRows.map((row, idx) => ({row, idx}));

  return (
    <div className="space-y-4">
      {/* Unified Controls Toolbar (Available in BOTH Digital Fill & Blank Print — hidden when printing) */}
      <div className="no-print rounded-sm border border-slate-200 bg-slate-50 px-3 py-2 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#0F2942] mr-1">
              Table Layout:
            </span>
            <button
              type="button"
              onClick={() => setViewMode('continuous')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold cursor-pointer ${
                viewMode === 'continuous'
                  ? 'bg-[#0F2942] text-white'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <FileSpreadsheet
                className={`w-3.5 h-3.5 ${viewMode === 'continuous' ? 'text-white' : 'text-[#0F2942]'}`}
              />
              One Unified Table (Cols 1–24)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('facing')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold cursor-pointer ${
                viewMode === 'facing'
                  ? 'bg-[#0F2942] text-white'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Columns
                className={`w-3.5 h-3.5 ${viewMode === 'facing' ? 'text-white' : 'text-[#0F2942]'}`}
              />
              Split A4 Spread (1–13 / 14–24)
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
                <LayoutList
                  className={`w-3.5 h-3.5 ${viewMode === 'card' ? 'text-white' : 'text-[#0F2942]'}`}
                />
                Guided Row Entry
              </button>
            )}
            {/* Filled + Unfilled Table Display Mode (Default: BOTH always shown!) */}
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
                title={`Switch between panoramic ${paperSpec.shortLabel} scroll (${wideScrollPx}px) and fit-all-24-columns on screen`}
              >
                {fitAllOnScreen ? (
                  <Maximize2 className="w-3.5 h-3.5 text-white" />
                ) : (
                  <Minimize2 className="w-3.5 h-3.5 text-[#0F2942]" />
                )}
                {fitAllOnScreen ? `Panoramic ${paperSpec.shortLabel} (${wideScrollPx}px)` : 'Fit All 24 Cols on Screen'}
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
                title="Toggle exact MINSANTE hard-copy vertical/horizontal column header orientation vs flat horizontal headers"
              >
                <RotateCw
                  className={`w-3.5 h-3.5 ${hardCopyHeaders ? 'text-white' : 'text-[#0F2942]'}`}
                />
                {hardCopyHeaders ? 'Hard-Copy Headers: ON' : 'Hard-Copy Headers: OFF'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowInstructions((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold cursor-pointer ${
                showInstructions
                  ? 'bg-[#0F2942] text-white'
                  : 'border border-slate-300 bg-white text-[#0F2942] hover:bg-slate-100'
              }`}
            >
              <BookOpen className={`w-3.5 h-3.5 ${showInstructions ? 'text-white' : 'text-[#0F2942]'}`} />
              Official Instructions (2 Pages EN/FR)
              {showInstructions ? (
                <ChevronUp className="w-3.5 h-3.5 text-white" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[#0F2942]" />
              )}
            </button>

            {showInstructions && (
              <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-200 rounded-sm">
                {(['BOTH', 'EN', 'FR'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setInstLang(lang)}
                    className={`px-2 py-0.5 rounded-sm text-[10px] font-semibold cursor-pointer ${
                      instLang === lang ? 'bg-[#0F2942] text-white' : 'text-[#0F2942] hover:bg-slate-100'
                    }`}
                  >
                    {lang === 'BOTH' ? 'EN + FR' : lang}
                  </button>
                ))}
              </div>
            )}

            {!isBlank && (
              <>
                <button
                  type="button"
                  onClick={() => setReportModalMode('daily')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-100 cursor-pointer"
                  title="Generate printable Daily 3-Copy Collection Sheet (Director, Nursing Superintendent, Ward)"
                >
                  <ClipboardCheck className="w-3.5 h-3.5 text-[#0F2942]" />
                  Daily 3-Copy Slip
                </button>
                <button
                  type="button"
                  onClick={() => setReportModalMode('monthly')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-100 cursor-pointer"
                  title="Generate aggregated Monthly Activity Report (MAR / RMA) across all saved volumes"
                >
                  <CalendarDays className="w-3.5 h-3.5 text-[#0F2942]" />
                  Monthly MAR/RMA
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-100 cursor-pointer"
                  title="Export all 24 columns for Monthly Activity Report (MAR / RMA)"
                >
                  <Download className="w-3.5 h-3.5 text-[#0F2942]" />
                  MAR CSV
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={addRow}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-[#0F2942] text-xs font-semibold text-white hover:bg-[#173A5C] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-white" />
                    Add Patient Row
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Smart Patient Auto-Fill Bar (Fillable Mode — Select a Patient to Auto-Fill OR Type Manually in Any Cell) */}
        {!isBlank && !readOnly && (
          <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0F2942] whitespace-nowrap">
                <UserCheck className="w-3.5 h-3.5 text-[#1D6B6F]" />
                Auto-Fill Patient:
              </span>
              <select
                aria-label="Select saved patient to auto-fill register row"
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
                aria-label="Target row for patient auto-fill"
                value={targetRowChoice === 'auto' ? 'auto' : String(targetRowChoice)}
                onChange={(e) =>
                  setTargetRowChoice(e.target.value === 'auto' ? 'auto' : Number(e.target.value))
                }
                className="rounded-sm border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 focus:border-[#0F2942] focus:outline-none"
                title="Choose which register row gets populated when a patient is selected"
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
                Or click any cell below to type manually.
              </span>
            </div>
          </div>
        )}

        {autoFillNotice && !isBlank && (
          <div className="rounded-sm border border-teal-300 bg-teal-50 px-3 py-1.5 flex items-center justify-between gap-2 text-xs text-[#0F2942]">
            <span className="font-medium">{autoFillNotice.message}</span>
            <button
              type="button"
              onClick={() => setAutoFillNotice(null)}
              className="p-0.5 text-[#0F2942] hover:opacity-70 cursor-pointer shrink-0"
              aria-label="Dismiss auto-fill notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Search, Outcome Filter & Validation Alert Bar (Digital Fill mode only) */}
        {!isBlank && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
              <div className="relative flex-1 max-w-[280px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={rowSearch}
                  onChange={(e) => setRowSearch(e.target.value)}
                  placeholder="Filter rows by name, code, Dx..."
                  aria-label="Filter register rows"
                  className="w-full pl-7 pr-2 py-1 rounded-sm border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:outline-none"
                />
              </div>
              <select
                aria-label="Filter by outcome"
                value={outcomeFilter}
                onChange={(e) => setOutcomeFilter(e.target.value)}
                className="rounded-sm border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:border-[#0F2942] focus:outline-none"
              >
                <option value="ALL">All Outcomes (Devenir)</option>
                {ADMISSION_OUTCOME_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              {(rowSearch || outcomeFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setRowSearch('');
                    setOutcomeFilter('ALL');
                  }}
                  className="text-[11px] font-semibold text-[#0F2942] underline cursor-pointer"
                >
                  Reset ({filteredIndexedRows.length}/{rows.length})
                </button>
              )}
            </div>

            {validationIssuesCount > 0 && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-red-50 border border-red-200 text-[11px] font-semibold text-red-800">
                <AlertTriangle className="w-3.5 h-3.5 text-red-700 shrink-0" />
                {validationIssuesCount} data check alert{validationIssuesCount > 1 ? 's' : ''} (check discharge date or sex/pregnancy)
              </div>
            )}
          </div>
        )}
      </div>

      {/* Verbatim 2-Page Official MINSANTE Bilingual Instructions Booklet (Screen + Print) */}
      {showInstructions && <MinsanteInstructionsSheets language={instLang} />}

      {/* SECTION A — FILLED & INTERACTIVE REGISTER TABLE (Editable + Patient Auto-Fill) */}
      {showFilledSection && (
        <div className={`space-y-3 ${viewMode === 'card' ? 'print:hidden' : ''}`}>
          {tableDisplay === 'both' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border border-slate-200 rounded-sm bg-slate-50 px-3 py-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#0F2942]">
                  1. Filled &amp; Fillable Register Table ({rows.length} Active Rows)
                </div>
                <div className="text-[11px] text-slate-600">
                  Select a saved patient above to auto-fill or click any cell to type manually · Formatted for{' '}
                  <span className="font-mono font-semibold text-[#0F2942]">{paperSpec.label}</span>
                </div>
              </div>
            </div>
          )}

          {viewMode === 'continuous' && (
            <div className="print-page-break">
              {renderUnified24ColTable(filteredIndexedRows, false, fitAllOnScreen)}
            </div>
          )}

          {viewMode === 'facing' && (
            <div className="space-y-4">
              <div className="print-page-break break-inside-avoid">
                {renderFacingSheetTable(
                  ADMISSION_LEFT_COLUMNS,
                  filteredIndexedRows,
                  "FILLED REGISTRE D'HOSPITALISATION — PAGE 1 (COLUMNS 1 – 13)",
                  false,
                  false,
                )}
              </div>
              <div className="print-page-break break-inside-avoid">
                {renderFacingSheetTable(
                  ADMISSION_RIGHT_COLUMNS,
                  filteredIndexedRows,
                  "FILLED REGISTRE D'HOSPITALISATION — CONTINUATION PAGE 2 (COLUMNS 14 – 24)",
                  false,
                  true,
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <div className={viewMode === 'card' ? 'print:hidden' : ''}>
        {showFilledSection && viewMode === 'card' && !isBlank && (
          <div className="border border-slate-300 rounded-sm bg-white p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-sm bg-[#0F2942] text-white">
                  ROW #{activeCardIdx + 1} of {rows.length}
                </span>
                <span className="text-sm font-bold text-[#0F2942]">
                  {activeCardRow.col4Name || 'New Admission Entry'}
                </span>
                {activeCardRow.col1Date && (
                  <span className="font-mono text-xs font-semibold text-red-700">
                    · {activeCardRow.col1Date}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {!readOnly && patients.length > 0 && (
                  <select
                    aria-label="Auto-fill this row from saved patient"
                    defaultValue=""
                    onChange={(e) => {
                      const found = patients.find((p) => String(p.id) === e.target.value);
                      if (found) applyPatientToRow(found, activeCardIdx);
                      e.target.value = '';
                    }}
                    className="rounded-sm border border-[#0F2942]/30 bg-white px-2 py-1 text-xs text-slate-900 focus:border-[#0F2942] focus:outline-none max-w-[220px]"
                  >
                    <option value="">Auto-fill Row #{activeCardIdx + 1}…</option>
                    {patients.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.fullName} ({p.mrn})
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={activeCardIdx <= 0}
                  onClick={() => setSelectedRowIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5 text-[#0F2942]" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={activeCardIdx >= rows.length - 1}
                  onClick={() => setSelectedRowIdx((i) => Math.min(rows.length - 1, i + 1))}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] disabled:opacity-40 cursor-pointer"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5 text-[#0F2942]" />
                </button>
                {!readOnly && rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRow(activeCardIdx)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-red-200 bg-red-50 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-700" />
                    Delete Row
                  </button>
                )}
              </div>
            </div>

            {/* Row Validation Alerts */}
            {(activeCardValidation.dateOrderInvalid ||
              activeCardValidation.malePregnantConflict) && (
              <div className="rounded-sm border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 space-y-1">
                {activeCardValidation.dateOrderInvalid && (
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5 text-red-700 shrink-0" />
                    Col 18 (Discharge Date) cannot be earlier than Col 14 (Entry Date).
                  </div>
                )}
                {activeCardValidation.malePregnantConflict && (
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5 text-red-700 shrink-0" />
                    Col 8 (Pregnant) cannot be &quot;1 (Yes)&quot; when Col 5 (Sex) is &quot;M&quot;.
                  </div>
                )}
              </div>
            )}

            {/* Columns 1–13 */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0F2942]">
                  Columns 1 – 13 · Admission &amp; Patient Identification
                </span>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => setShowCodeHelper((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D6B6F] hover:underline cursor-pointer"
                  >
                    <Wand2 className="w-3 h-3 text-[#1D6B6F]" />
                    {showCodeHelper ? 'Hide Col 9 Code Builder' : 'Auto-Build Col 9 Patient Code'}
                  </button>
                )}
              </div>

              {showCodeHelper && !readOnly && (
                <div className="rounded-sm border border-teal-200 bg-teal-50/60 p-3 flex flex-wrap items-end gap-2.5 text-xs">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-700">
                      Patient DOB (dd/mm/yyyy or yyyy-mm-dd)
                    </label>
                    <input
                      type="date"
                      value={helperDob}
                      onChange={(e) => setHelperDob(e.target.value)}
                      className="mt-0.5 rounded-sm border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-700">
                      Mother&apos;s First Initial
                    </label>
                    <input
                      type="text"
                      maxLength={2}
                      value={helperMotherInitial}
                      onChange={(e) => setHelperMotherInitial(e.target.value)}
                      placeholder="e.g., M"
                      className="mt-0.5 w-24 rounded-sm border border-slate-300 bg-white px-2 py-1 text-xs font-mono uppercase"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const code = generateMinsantePatientCode(
                        helperDob,
                        activeCardRow.col4Name,
                        helperMotherInitial,
                      );
                      updateCell(activeCardIdx, 'col9PatientCode', code);
                    }}
                    className="px-3 py-1.5 rounded-sm bg-[#0F2942] text-xs font-semibold text-white hover:bg-[#173A5C] cursor-pointer"
                  >
                    Generate Col 9 Code
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {ADMISSION_LEFT_COLUMNS.map((col) => (
                  <div key={col.colNum} className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-700">
                      <span
                        className={`inline-block font-mono mr-1 px-1 rounded-[2px] text-[10px] ${
                          col.isRedDate
                            ? 'bg-red-100 text-red-700'
                            : 'bg-slate-200 text-slate-800'
                        }`}
                      >
                        {col.colNum}
                      </span>
                      {col.frLabel} / <span className="italic font-normal">{col.enLabel}</span>
                    </label>
                    {renderCellInput(activeCardRow, activeCardIdx, col, false)}
                    <div className="text-[10px] text-slate-400 leading-snug">
                      {col.enInstruction}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Columns 14–24 Continuation */}
            <div className="space-y-2.5 pt-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#1D6B6F] border-b border-teal-200 pb-1">
                Columns 14 – 24 · Clinical Course, Discharge &amp; Outcome (Continuation of Same Row)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {ADMISSION_RIGHT_COLUMNS.map((col) => (
                  <div key={col.colNum} className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-700">
                      <span className="inline-block font-mono mr-1 px-1 rounded-[2px] text-[10px] bg-teal-100 text-[#0F2942]">
                        {col.colNum}
                      </span>
                      {col.frLabel} / <span className="italic font-normal">{col.enLabel}</span>
                    </label>
                    {renderCellInput(activeCardRow, activeCardIdx, col, false)}
                    <div className="text-[10px] text-slate-400 leading-snug">
                      {col.enInstruction}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* When in Guided Row Entry card mode on screen, still print the ONE unified 24-column table */}
      {showFilledSection && viewMode === 'card' && !isBlank && (
        <div className="hidden print:block print-page-break">
          {renderUnified24ColTable(filteredIndexedRows, false, true)}
        </div>
      )}

      {/* Live Daily Exploitation Summary Bar for Filled Table */}
      {showFilledSection && (
        <div className="border border-slate-300 rounded-sm bg-slate-50/90 px-3 py-2 flex flex-wrap items-center justify-between gap-3 text-[11px]">
          <div className="font-bold text-[#0F2942] uppercase tracking-wide text-[10.5px]">
            Filled Table · Daily Exploitation Totals (Synthèse Journalière)
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-[11px]">
            <span className="text-slate-700">
              Admissions: <strong className="text-[#0F2942]">{summary.totalRows}</strong>
            </span>
            <span className="text-slate-700">
              New (1): <strong className="text-[#0F2942]">{summary.newCases}</strong>
            </span>
            <span className="text-slate-700">
              Old (2): <strong className="text-[#0F2942]">{summary.oldCases}</strong>
            </span>
            <span className="text-slate-700">
              Pregnant: <strong className="text-[#0F2942]">{summary.pregnantCount}</strong>
            </span>
            <span className="text-emerald-700">
              Cured: <strong>{summary.curedCount}</strong>
            </span>
            <span className="text-teal-700">
              Counter Ref.: <strong>{summary.counterReferredCount}</strong>
            </span>
            <span className="text-amber-700">
              Referred: <strong>{summary.referredCount}</strong>
            </span>
            <span className="text-slate-700">
              DAMA: <strong>{summary.damaCount}</strong>
            </span>
            <span className="text-slate-700">
              Run away: <strong>{summary.runAwayCount}</strong>
            </span>
            <span className="text-red-700">
              Died: <strong>{summary.diedCount}</strong>
            </span>
            {summary.avgStayDays !== null && (
              <span className="text-slate-700">
                Avg Stay: <strong className="text-[#0F2942]">{summary.avgStayDays}d</strong>
              </span>
            )}
          </div>
        </div>
      )}

      {/* SECTION B — UNFILLED / BLANK HARD-COPY PRINTABLE REGISTER TABLE (Always Shown in 'both' or 'blank' mode!) */}
      {showBlankSection && (
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-slate-200 rounded-sm bg-slate-100/80 px-3 py-2">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-800">
                {tableDisplay === 'both' ? '2. ' : ''}Unfilled / Blank Printable Register Table ({REGISTER_ROWS_PER_PAGE} Empty Ruled Rows)
              </div>
              <div className="text-[11px] text-slate-600">
                Ready for hospital book printing &amp; handwritten ward entry on{' '}
                <span className="font-mono font-semibold text-slate-800">{paperSpec.label}</span>
              </div>
            </div>
          </div>

          {viewMode === 'facing' ? (
            <div className="space-y-4">
              <div className="print-page-break break-inside-avoid">
                {renderFacingSheetTable(
                  ADMISSION_LEFT_COLUMNS,
                  blankIndexedRows,
                  "UNFILLED / BLANK REGISTRE D'HOSPITALISATION — PAGE 1 (COLUMNS 1 – 13)",
                  true,
                  false,
                )}
              </div>
              <div className="print-page-break break-inside-avoid">
                {renderFacingSheetTable(
                  ADMISSION_RIGHT_COLUMNS,
                  blankIndexedRows,
                  "UNFILLED / BLANK REGISTRE D'HOSPITALISATION — CONTINUATION PAGE 2 (COLUMNS 14 – 24)",
                  true,
                  false,
                )}
              </div>
            </div>
          ) : (
            <div className="print-page-break">
              {renderUnified24ColTable(blankIndexedRows, true, fitAllOnScreen)}
            </div>
          )}

          {/* Blank Daily Exploitation Totals Strip */}
          <div className="border border-slate-300 rounded-sm bg-slate-50/90 px-3 py-2 flex flex-wrap items-center justify-between gap-3 text-[11px]">
            <div className="font-bold text-slate-800 uppercase tracking-wide text-[10.5px]">
              Unfilled Sheet · Daily Exploitation Totals (Synthèse Journalière)
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] text-slate-600">
              <span>Total Admissions: ____</span>
              <span>New (1): ____</span>
              <span>Old (2): ____</span>
              <span>Pregnant: ____</span>
              <span>Cured/Guéri: ____</span>
              <span>Counter Ref.: ____</span>
              <span>Referred/Référé: ____</span>
              <span>DAMA: ____</span>
              <span>Run away/Évadé: ____</span>
              <span>Died/Décès: ____</span>
            </div>
          </div>
        </div>
      )}

      {/* Datalist for inline patient autocomplete in Column 4 (Noms et Prénoms) */}
      {!isBlank && patients.length > 0 && (
        <datalist id="minsante-register-patients-datalist">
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
          wardLabel={wardLabel || 'Inpatient Medical Ward'}
          onClose={() => setReportModalMode(null)}
        />
      )}
    </div>
  );
}
