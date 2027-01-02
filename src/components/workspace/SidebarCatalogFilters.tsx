/**
 * @module components/workspace/SidebarCatalogFilters
 *
 * Click-to-open Document Types & Departments drill-in picker that lives inside
 * the existing left sidebar (desktop & mobile drawer), eliminating double-sidebars
 * while keeping main navigation clean and compact.
 */
import {useMemo, useState} from 'react';
import {
  ArrowLeft,
  Building2,
  ChevronRight,
  FolderKanban,
  RotateCcw,
  Search,
  Star,
  X,
} from 'lucide-react';
import {
  getDepartmentIcon,
  getDepartmentIconColor,
} from '../../shared/department-icons.ts';
import {
  AllTypesIcon,
  DocumentTypeIcon,
  getDocumentTypeIconColor,
} from '../DocumentTypeIcon.tsx';
import {
  translateDepartmentName,
  translateDocType,
  translateUiText,
  type FormLanguageCode,
} from '../../shared/form-languages.ts';
import {
  DOCUMENT_TYPE_LABELS,
  type Department,
  type DocumentTypeCode,
} from '../../shared/types.ts';

export type SidebarFilterPanel = null | 'types' | 'departments';

export interface CatalogFilterProps {
  /** Active sidebar drill-in panel ('types' | 'departments' | null). */
  panel: SidebarFilterPanel;
  onChangePanel: (panel: SidebarFilterPanel) => void;
  /** Visible departments for the current workspace mode. */
  departments: Department[];
  allDocTypes: readonly DocumentTypeCode[];
  selectedDept: string;
  selectedType: string;
  favoritesOnly: boolean;
  favoriteCount: number;
  lang: FormLanguageCode;
  onSelectDept: (deptCode: string) => void;
  onSelectType: (docType: string) => void;
  onToggleFavorites: () => void;
  onResetFilters: () => void;
}

/**
 * Compact click-to-open trigger rows placed inside the main navigation menu.
 * Takes only 2 sleek rows until clicked so Tools/Admin navigation stays visible.
 */
export function SidebarCatalogTriggers({
  catalog,
  collapsed = false,
  dark = false,
  onExpandAndOpen,
}: {
  catalog: CatalogFilterProps;
  collapsed?: boolean;
  dark?: boolean;
  onExpandAndOpen: (panel: 'types' | 'departments') => void;
}) {
  const ui = (s: string) => translateUiText(s, catalog.lang);

  const activeTypeLabel = catalog.favoritesOnly
    ? ui('Pinned')
    : catalog.selectedType !== 'ALL'
      ? translateDocType(
          catalog.selectedType,
          catalog.lang,
          DOCUMENT_TYPE_LABELS[catalog.selectedType as DocumentTypeCode] ?? catalog.selectedType,
        )
      : null;

  const activeDeptRecord =
    catalog.selectedDept !== 'ALL'
      ? catalog.departments.find((d) => d.code === catalog.selectedDept)
      : null;
  const activeDeptLabel = activeDeptRecord
    ? translateDepartmentName(activeDeptRecord.name, catalog.lang)
    : catalog.selectedDept !== 'ALL'
      ? catalog.selectedDept
      : null;

  if (collapsed) {
    return (
      <div className={`space-y-0.5 pt-2 border-t ${dark ? 'border-white/[0.07]' : 'border-slate-100'}`}>
        <button
          type="button"
          onClick={() => onExpandAndOpen('types')}
          title={ui('Document Type')}
          aria-label={ui('Document Type')}
          className={`relative w-full flex items-center justify-center p-2.5 rounded-md transition-colors cursor-pointer ${
            activeTypeLabel
              ? dark
                ? 'bg-[#1E3449] text-white'
                : 'bg-navy text-white'
              : dark
                ? 'text-[#B6C5D6] hover:bg-white/[0.06] hover:text-white'
                : 'text-slate-700 hover:bg-slate-100 hover:text-navy'
          }`}
        >
          <FolderKanban
            strokeWidth={1.65}
            className={`w-[18px] h-[18px] shrink-0 ${
              activeTypeLabel ? 'text-white' : dark ? 'text-[#8FA5BC]' : 'text-navy'
            }`}
          />
          {activeTypeLabel && (
            <span className={`absolute top-1.5 end-1.5 w-2 h-2 rounded-full ${dark ? 'bg-white' : 'bg-navy'}`} />
          )}
        </button>
        <button
          type="button"
          onClick={() => onExpandAndOpen('departments')}
          title={ui('Department')}
          aria-label={ui('Department')}
          className={`relative w-full flex items-center justify-center p-2.5 rounded-md transition-colors cursor-pointer ${
            activeDeptLabel
              ? dark
                ? 'bg-[#1E3449] text-white'
                : 'bg-navy text-white'
              : dark
                ? 'text-[#B6C5D6] hover:bg-white/[0.06] hover:text-white'
                : 'text-slate-700 hover:bg-slate-100 hover:text-navy'
          }`}
        >
          <Building2
            strokeWidth={1.65}
            className={`w-[18px] h-[18px] shrink-0 ${
              activeDeptLabel ? 'text-white' : dark ? 'text-[#8FA5BC]' : 'text-navy'
            }`}
          />
          {activeDeptLabel && (
            <span className={`absolute top-1.5 end-1.5 w-2 h-2 rounded-full ${dark ? 'bg-white' : 'bg-navy'}`} />
          )}
        </button>
      </div>
    );
  }

  return (
    <div className={`space-y-0.5 pt-3 border-t ${dark ? 'border-white/[0.07]' : 'border-slate-100'}`}>
      <div className={`px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] ${dark ? 'text-[#6B849F]' : 'text-slate-500'}`}>
        {ui('Browse Library')}
      </div>
      <button
        type="button"
        onClick={() => onExpandAndOpen('types')}
        className={`w-full flex items-center gap-3 px-3 min-h-[40px] rounded-md text-[14px] font-medium transition-colors cursor-pointer ${
          activeTypeLabel
            ? dark
              ? 'bg-[#1E3449] text-white border border-white/[0.12]'
              : 'bg-navy/5 text-navy border border-navy/15'
            : dark
              ? 'text-[#B6C5D6] hover:bg-white/[0.06] hover:text-white border border-transparent'
              : 'text-slate-700 hover:bg-slate-100 hover:text-navy'
        }`}
      >
        <FolderKanban
          strokeWidth={1.65}
          className={`w-[18px] h-[18px] shrink-0 ${activeTypeLabel ? (dark ? 'text-white' : 'text-navy') : dark ? 'text-[#8FA5BC]' : 'text-navy'}`}
        />
        <div className="flex-1 min-w-0 text-start">
          <div className="truncate">{ui('Document Type')}</div>
          {activeTypeLabel && (
            <div className={`text-[11px] font-semibold truncate ${dark ? 'text-[#DCE6F1]' : 'text-navy'}`}>
              {activeTypeLabel}
            </div>
          )}
        </div>
        <ChevronRight className={`w-4 h-4 shrink-0 rtl:rotate-180 ${dark ? 'text-[#8FA5BC]' : 'text-slate-400'}`} />
      </button>

      <button
        type="button"
        onClick={() => onExpandAndOpen('departments')}
        className={`w-full flex items-center gap-3 px-3 min-h-[40px] rounded-md text-[14px] font-medium transition-colors cursor-pointer ${
          activeDeptLabel
            ? dark
              ? 'bg-[#1E3449] text-white border border-white/[0.12]'
              : 'bg-slate-100 text-navy border border-slate-200'
            : dark
              ? 'text-[#B6C5D6] hover:bg-white/[0.06] hover:text-white border border-transparent'
              : 'text-slate-700 hover:bg-slate-100 hover:text-navy'
        }`}
      >
        <Building2
          strokeWidth={1.65}
          className={`w-[18px] h-[18px] shrink-0 ${activeDeptLabel ? (dark ? 'text-white' : 'text-navy') : dark ? 'text-[#8FA5BC]' : 'text-navy'}`}
        />
        <div className="flex-1 min-w-0 text-start">
          <div className="truncate">{ui('Department')}</div>
          {activeDeptLabel ? (
            <div className={`text-[11px] font-semibold truncate ${dark ? 'text-[#DCE6F1]' : 'text-navy'}`}>
              {activeDeptLabel}
            </div>
          ) : null}
        </div>
        <span className={`text-[11.5px] tabular-nums shrink-0 px-1.5 py-0.5 rounded ${dark ? 'bg-white/[0.07] text-[#93ABC3]' : 'font-mono text-slate-400'}`}>
          {catalog.departments.length}
        </span>
        <ChevronRight className={`w-4 h-4 shrink-0 rtl:rotate-180 ${dark ? 'text-[#8FA5BC]' : 'text-slate-400'}`} />
      </button>
    </div>
  );
}

/**
 * Full-height scrollable drill-in panel rendered inside the left sidebar when
 * the user clicks Document Types or Departments.
 */
export function SidebarCatalogDrillPanel({
  catalog,
  dark = false,
  onAfterSelect,
}: {
  catalog: CatalogFilterProps;
  dark?: boolean;
  /** Optional callback (e.g. close mobile drawer after choosing a filter). */
  onAfterSelect?: () => void;
}) {
  const [deptSearch, setDeptSearch] = useState('');
  const ui = (s: string) => translateUiText(s, catalog.lang);

  const hasActiveFilter = Boolean(
    catalog.selectedDept !== 'ALL' ||
      catalog.selectedType !== 'ALL' ||
      catalog.favoritesOnly,
  );

  const filteredDepts = useMemo(() => {
    const q = deptSearch.trim().toLowerCase();
    if (!q) return catalog.departments;
    return catalog.departments.filter((dept) => {
      const translated = translateDepartmentName(dept.name, catalog.lang).toLowerCase();
      return (
        translated.includes(q) ||
        dept.name.toLowerCase().includes(q) ||
        dept.code.toLowerCase().includes(q)
      );
    });
  }, [catalog.departments, catalog.lang, deptSearch]);

  const panel = catalog.panel ?? 'types';

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Sticky Drill-In Header */}
      <div className={`px-3 pt-3 pb-2.5 border-b space-y-2.5 shrink-0 ${dark ? 'border-white/[0.08]' : 'border-slate-200'}`}>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => catalog.onChangePanel(null)}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${dark ? 'text-[#DCE6F1] hover:text-white' : 'text-navy hover:text-navy-hover'}`}
          >
            <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
            <span>{ui('Back to Menu')}</span>
          </button>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                catalog.onResetFilters();
              }}
              className={`inline-flex items-center gap-1 text-xs font-semibold hover:underline cursor-pointer ${dark ? 'text-[#93ABC3] hover:text-white' : 'text-teal-clinical'}`}
            >
              <RotateCcw className="w-3 h-3" />
              <span>{ui('Reset')}</span>
            </button>
          )}
        </div>

        {/* Clean 2-tab switcher between Types & Departments */}
        <div className={`grid grid-cols-2 gap-1 p-0.5 rounded-md border ${dark ? 'border-white/[0.10] bg-[#0A1D2F]' : 'border-slate-200 bg-white'}`}>
          <button
            type="button"
            onClick={() => catalog.onChangePanel('types')}
            className={`px-2 py-1.5 rounded text-xs font-semibold transition-colors truncate cursor-pointer ${
              panel === 'types'
                ? dark
                  ? 'bg-[#1E3449] text-white'
                  : 'bg-navy text-white'
                : dark
                  ? 'text-[#93ABC3] hover:text-white'
                  : 'text-slate-600 hover:text-navy hover:bg-slate-100'
            }`}
          >
            {ui('Document Type')}
          </button>
          <button
            type="button"
            onClick={() => catalog.onChangePanel('departments')}
            className={`px-2 py-1.5 rounded text-xs font-semibold transition-colors truncate cursor-pointer ${
              panel === 'departments'
                ? dark
                  ? 'bg-[#1E3449] text-white'
                  : 'bg-navy text-white'
                : dark
                  ? 'text-[#93ABC3] hover:text-white'
                  : 'text-slate-600 hover:text-navy hover:bg-slate-100'
            }`}
          >
            {ui('Department')} ({catalog.departments.length})
          </button>
        </div>

        {panel === 'departments' && (
          <div className="relative">
            <Search className={`w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${dark ? 'text-[#7E97B1]' : 'text-slate-400'}`} />
            <input
              type="search"
              value={deptSearch}
              onChange={(e) => setDeptSearch(e.target.value)}
              placeholder={ui('Filter departments…')}
              className={`w-full rounded-md border ps-8 pe-7 py-1.5 text-xs focus:outline-none ${
                dark
                  ? 'border-white/[0.14] bg-[#0A1D2F] text-white placeholder:text-[#7E97B1] focus:border-white/30'
                  : 'border-slate-300 bg-white text-slate-900 focus:border-navy'
              }`}
            />
            {deptSearch && (
              <button
                type="button"
                onClick={() => setDeptSearch('')}
                aria-label="Clear department search"
                className={`absolute end-2 top-1/2 -translate-y-1/2 cursor-pointer ${dark ? 'text-[#93ABC3] hover:text-white' : 'text-slate-400 hover:text-navy'}`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Scrollable Option List */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-0.5">
        {panel === 'types' ? (
          <>
            <button
              type="button"
              onClick={() => {
                catalog.onToggleFavorites();
                onAfterSelect?.();
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium text-start transition-colors cursor-pointer ${
                catalog.favoritesOnly
                  ? dark
                    ? 'bg-[#1E3449] text-white border border-white/[0.12]'
                    : 'bg-navy text-white'
                  : dark
                    ? 'text-[#B6C5D6] hover:bg-white/[0.06] hover:text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-navy'
              }`}
            >
              <Star
                className={`w-4 h-4 shrink-0 ${
                  catalog.favoritesOnly ? 'text-white fill-white' : 'text-amber-400'
                }`}
              />
              <span className="truncate flex-1">{ui('Pinned')}</span>
              {catalog.favoriteCount > 0 && (
                <span
                  className={`text-xs tabular-nums ${
                    catalog.favoritesOnly ? 'text-white/85' : dark ? 'text-[#93ABC3]' : 'text-slate-400'
                  }`}
                >
                  {catalog.favoriteCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                catalog.onSelectType('ALL');
                onAfterSelect?.();
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium text-start transition-colors cursor-pointer ${
                catalog.selectedType === 'ALL' && !catalog.favoritesOnly
                  ? dark
                    ? 'bg-[#1E3449] text-white border border-white/[0.12]'
                    : 'bg-navy text-white'
                  : dark
                    ? 'text-[#B6C5D6] hover:bg-white/[0.06] hover:text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-navy'
              }`}
            >
              <AllTypesIcon
                className={`w-4 h-4 shrink-0 ${
                  catalog.selectedType === 'ALL' && !catalog.favoritesOnly
                    ? 'text-white'
                    : dark
                      ? 'text-[#8FA5BC]'
                      : 'text-indigo-600'
                }`}
              />
              <span className="truncate flex-1">{ui('All Types')}</span>
            </button>

            <div className={`my-1.5 border-t ${dark ? 'border-white/[0.07]' : 'border-slate-100'}`} />

            {catalog.allDocTypes.map((typeCode) => {
              const active = catalog.selectedType === typeCode && !catalog.favoritesOnly;
              return (
                <button
                  key={typeCode}
                  type="button"
                  onClick={() => {
                    catalog.onSelectType(typeCode);
                    onAfterSelect?.();
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium text-start transition-colors cursor-pointer ${
                    active
                      ? dark
                        ? 'bg-[#1E3449] text-white border border-white/[0.12]'
                        : 'bg-navy text-white'
                      : dark
                        ? 'text-[#B6C5D6] hover:bg-white/[0.06] hover:text-white'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-navy'
                  }`}
                >
                  <DocumentTypeIcon
                    type={typeCode}
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-white' : dark ? 'text-[#8FA5BC]' : getDocumentTypeIconColor(typeCode)
                    }`}
                  />
                  <span className="truncate flex-1">
                    {translateDocType(typeCode, catalog.lang, DOCUMENT_TYPE_LABELS[typeCode])}
                  </span>
                </button>
              );
            })}
          </>
        ) : (
          <>
            {!deptSearch.trim() && (
              <button
                type="button"
                onClick={() => {
                  catalog.onSelectDept('ALL');
                  onAfterSelect?.();
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium text-start transition-colors cursor-pointer ${
                  catalog.selectedDept === 'ALL'
                    ? dark
                      ? 'bg-[#1E3449] text-white border border-white/[0.12]'
                      : 'bg-navy text-white'
                    : dark
                      ? 'text-[#B6C5D6] hover:bg-white/[0.06] hover:text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-navy'
                }`}
              >
                <Building2
                  className={`w-4 h-4 shrink-0 ${
                    catalog.selectedDept === 'ALL' ? 'text-white' : dark ? 'text-[#8FA5BC]' : 'text-slate-500'
                  }`}
                />
                <span className="truncate flex-1">{ui('All Departments')}</span>
              </button>
            )}
            {filteredDepts.length === 0 ? (
              <div className={`py-8 px-3 text-center text-xs ${dark ? 'text-[#7E97B1]' : 'text-slate-500'}`}>
                {ui('No matching departments.')}
              </div>
            ) : (
              filteredDepts.map((dept) => {
                const DeptIcon = getDepartmentIcon(dept.code);
                const active = catalog.selectedDept === dept.code;
                return (
                  <button
                    key={dept.code}
                    type="button"
                    onClick={() => {
                      catalog.onSelectDept(dept.code);
                      onAfterSelect?.();
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium text-start transition-colors cursor-pointer ${
                      active
                        ? dark
                          ? 'bg-[#1E3449] text-white border border-white/[0.12]'
                          : 'bg-navy text-white'
                        : dark
                          ? 'text-[#B6C5D6] hover:bg-white/[0.06] hover:text-white'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-navy'
                    }`}
                  >
                    <DeptIcon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-white' : dark ? 'text-[#8FA5BC]' : getDepartmentIconColor(dept.code)
                      }`}
                    />
                    <span className="truncate flex-1">
                      {translateDepartmentName(dept.name, catalog.lang)}
                    </span>
                    <span
                      className={`text-[11px] tabular-nums shrink-0 px-1.5 py-0.5 rounded ${
                        active
                          ? 'bg-white/[0.14] text-white'
                          : dark
                            ? 'bg-white/[0.07] text-[#93ABC3]'
                            : 'font-mono text-slate-400'
                      }`}
                    >
                      {dept.templateCount ?? 0}
                    </span>
                  </button>
                );
              })
            )}
          </>
        )}
      </div>
    </div>
  );
}
