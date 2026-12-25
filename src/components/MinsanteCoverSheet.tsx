import type {HospitalBranding} from '../shared/types.ts';
import type {FormLanguageCode} from '../shared/form-languages.ts';
import {translateUiPair, type UiKey} from '../shared/i18n/index.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';

interface MinsanteCoverSheetProps {
  formData: Record<string, unknown>;
  branding?: HospitalBranding;
  isBlank: boolean;
  readOnly: boolean;
  onFieldChange: (key: string, value: unknown) => void;
  primaryLang?: FormLanguageCode;
  secondaryLang?: FormLanguageCode | null;
}

const FACILITY_CATEGORIES = [
  'CSI / IHC',
  'CMA / MAC',
  'Autre / Other',
  'CD / DC',
  'CM / MO',
  'CSMS / HCC',
] as const;

const FACILITY_STATUSES = [
  'Public / Public',
  'Para-public / Para-public',
  'Privé laïc / Lay private',
  'Privé confessionnel / Confessional private',
] as const;

export function MinsanteCoverSheet({
  formData,
  branding,
  isBlank,
  readOnly,
  onFieldChange,
  primaryLang: propPrimaryLang,
  secondaryLang: propSecondaryLang,
}: MinsanteCoverSheetProps) {
  const ctx = useLanguage();
  const primaryLang = propPrimaryLang ?? ctx.primaryLang;
  const secondaryLang =
    propSecondaryLang !== undefined ? propSecondaryLang : ctx.secondaryLang;
  const hasSecondary = Boolean(secondaryLang && secondaryLang !== primaryLang);

  const tp = (key: UiKey) => translateUiPair(key, primaryLang, hasSecondary ? secondaryLang : null);
  const labelText = (key: UiKey) => {
    const pair = tp(key);
    return pair.secondary ? `${pair.primary} / ${pair.secondary}` : pair.primary;
  };

  const brandingFallbacks: Record<string, string> = {
    regional_delegation: branding?.regionalDelegation ?? '',
    health_district: branding?.healthDistrict ?? '',
    health_area: branding?.healthArea ?? '',
    health_unit_name: branding?.hospitalName ?? '',
    facility_category: branding?.facilityCategory ?? '',
    facility_status: branding?.facilityStatus ?? '',
  };
  const val = (key: string) =>
    isBlank ? '' : String(formData[key] ?? '') || brandingFallbacks[key] || '';

  const renderBarRow = (
    key: string,
    labelKey: UiKey,
    placeholder: string,
    leftWidthClass = 'w-[58%] sm:w-[54%]',
  ) => {
    const pair = tp(labelKey);
    return (
      <div className="flex flex-col sm:flex-row border border-slate-700 bg-white">
        <div
          className={`${leftWidthClass} bg-[#2B3544] text-white px-3 py-2 flex items-center text-[10.5px] sm:text-[11px] font-bold tracking-wide leading-tight`}
        >
          <span>
            {pair.primary}
            {pair.secondary ? (
              <>
                {' / '}
                <span className="font-semibold text-slate-200">{pair.secondary}</span>
              </>
            ) : null}{' '}
            :
          </span>
        </div>
        <div className="flex-1 bg-white px-3 py-1.5 flex items-center min-h-[34px]">
          {isBlank ? (
            <div className="w-full h-5 border-b border-dotted border-slate-300" />
          ) : (
            <input
              type="text"
              value={val(key)}
              disabled={readOnly}
              onChange={(e) => onFieldChange(key, e.target.value)}
              placeholder={placeholder}
              className="w-full bg-transparent text-[12.5px] font-semibold text-slate-900 placeholder:text-slate-300 focus:outline-none"
            />
          )}
        </div>
      </div>
    );
  };

  const selectedCat = val('facility_category');
  const selectedStatus = val('facility_status');
  const admTitlePair = tp('cov.admTitle');

  return (
    <div className="border-[3px] border-[#0F2942] p-1 bg-white">
      <div className="border border-slate-500 p-4 sm:p-6 bg-slate-50/40 space-y-4">
        {/* Official Republic of Cameroon / MINSANTE Header */}
        <div className={`grid grid-cols-1 ${hasSecondary ? 'sm:grid-cols-3' : 'sm:grid-cols-3'} items-start gap-3 pb-2 border-b border-slate-300`}>
          <div className="text-center text-[10.5px] leading-snug text-slate-900">
            <div className="font-bold uppercase">{tp('cov.republic').primary}</div>
            <div className="italic text-[9.5px] text-slate-700">{tp('cov.motto').primary}</div>
            <div className="text-[9px] text-slate-400 tracking-widest">------------</div>
            <div className="font-semibold">{tp('cov.ministry').primary}</div>
          </div>

          <div className="text-center py-1">
            <div className="text-lg sm:text-[22px] font-extrabold tracking-wide text-[#0F2942] leading-tight uppercase">
              {admTitlePair.primary}
            </div>
            {admTitlePair.secondary && (
              <div className="text-base sm:text-lg font-bold tracking-wide text-slate-700 leading-tight uppercase mt-0.5">
                {admTitlePair.secondary}
              </div>
            )}
            <div className="mt-1 font-mono text-[9.5px] uppercase tracking-widest text-slate-500">
              {tp('cov.admSub').primary}
            </div>
          </div>

          <div className="text-center text-[10.5px] leading-snug text-slate-900">
            <div className="font-bold uppercase">{hasSecondary ? tp('cov.republic').secondary : tp('cov.republic').primary}</div>
            <div className="italic text-[9.5px] text-slate-700">{hasSecondary ? tp('cov.motto').secondary : tp('cov.motto').primary}</div>
            <div className="text-[9px] text-slate-400 tracking-widest">------------</div>
            <div className="font-semibold">{hasSecondary ? tp('cov.ministry').secondary : tp('cov.ministry').primary}</div>
          </div>
        </div>

        {/* 4 Official Dark-Label Identification Bars */}
        <div className="space-y-2.5">
          {renderBarRow(
            'regional_delegation',
            'cov.regDel',
            branding?.regionalDelegation || '',
          )}
          {renderBarRow(
            'health_district',
            'cov.district',
            branding?.healthDistrict || '',
            'w-[42%] sm:w-[36%]',
          )}
          {renderBarRow(
            'health_area',
            'cov.area',
            branding?.healthArea || '',
            'w-[42%] sm:w-[36%]',
          )}
          {renderBarRow(
            'health_unit_name',
            'cov.unit',
            branding?.hospitalName || '',
            'w-[48%] sm:w-[44%]',
          )}
        </div>

        {/* Category / Type + Status Matrix + Period of Use */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
          <div className="lg:col-span-7 space-y-1.5">
            <div className="border border-slate-700 bg-white text-[11px]">
              {/* Category / Type */}
              <div className="grid grid-cols-12 border-b border-slate-600">
                <div className="col-span-3 bg-slate-200 px-2.5 py-2 font-bold text-slate-900 border-e border-slate-600 flex items-center">
                  {labelText('cov.category')}
                </div>
                <div className="col-span-9 p-2 grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 bg-slate-50/50">
                  {FACILITY_CATEGORIES.map((opt) => {
                    const checked = !isBlank && selectedCat === opt;
                    return (
                      <label key={opt} className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-slate-900">
                        {isBlank ? (
                          <span className="inline-block w-3.5 h-3.5 border border-slate-700 bg-white shrink-0" />
                        ) : (
                          <input
                            type="radio"
                            name="cover_facility_category"
                            checked={checked}
                            disabled={readOnly}
                            onChange={() => onFieldChange('facility_category', opt)}
                            className="w-3.5 h-3.5 accent-[#0F2942] shrink-0"
                          />
                        )}
                        <span className="font-medium">{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Status */}
              <div className="grid grid-cols-12">
                <div className="col-span-3 bg-slate-200 px-2.5 py-2 font-bold text-slate-900 border-e border-slate-600 flex items-center">
                  {labelText('cov.status')}
                </div>
                <div className="col-span-9 p-2 grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5 bg-slate-50/50">
                  {FACILITY_STATUSES.map((opt) => {
                    const checked = !isBlank && selectedStatus === opt;
                    return (
                      <label key={opt} className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-slate-900">
                        {isBlank ? (
                          <span className="inline-block w-3.5 h-3.5 border border-slate-700 bg-white shrink-0" />
                        ) : (
                          <input
                            type="radio"
                            name="cover_facility_status"
                            checked={checked}
                            disabled={readOnly}
                            onChange={() => onFieldChange('facility_status', opt)}
                            className="w-3.5 h-3.5 accent-[#0F2942] shrink-0"
                          />
                        )}
                        <span className="font-medium">{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Official Abbreviation Legend Underneath */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[8.5px] leading-tight text-slate-600 px-0.5" dir="ltr">
              <div>
                <strong>CSI:</strong> Centre de santé intégré<br />
                <strong>IHC:</strong> Integrated health center
              </div>
              <div>
                <strong>CMA:</strong> Centre médical d&apos;arr.<br />
                <strong>MAC:</strong> Medical health center
              </div>
              <div>
                <strong>CD:</strong> Cabinet dentaire<br />
                <strong>DC:</strong> Dental Clinic
              </div>
              <div>
                <strong>CM:</strong> Cabinet médical<br />
                <strong>MO:</strong> Medical office
              </div>
              <div>
                <strong>CSMS:</strong> Centre de soins médico-sanitaires<br />
                <strong>HCC:</strong> Health care clinic
              </div>
            </div>
          </div>

          {/* Right Side: Period of Use + Ward + Register Volume */}
          <div className="lg:col-span-5 border border-slate-700 bg-white p-3 space-y-2.5">
            <div className="text-[11px] font-bold text-[#0F2942] uppercase tracking-wide border-b border-slate-200 pb-1">
              {labelText('cov.period')}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-semibold text-slate-700">
                  {labelText('cov.openDate')}
                </label>
                {isBlank ? (
                  <div className="mt-2 h-5 border-b border-slate-500" />
                ) : (
                  <input
                    type="date"
                    value={val('opening_date')}
                    disabled={readOnly}
                    onChange={(e) => onFieldChange('opening_date', e.target.value)}
                    className="mt-1 w-full rounded-sm border border-slate-300 px-2 py-1 text-[11.5px] font-mono text-slate-900"
                    dir="ltr"
                  />
                )}
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-700">
                  {labelText('cov.closeDate')}
                </label>
                {isBlank ? (
                  <div className="mt-2 h-5 border-b border-slate-500" />
                ) : (
                  <input
                    type="date"
                    value={val('closing_date')}
                    disabled={readOnly}
                    onChange={(e) => onFieldChange('closing_date', e.target.value)}
                    className="mt-1 w-full rounded-sm border border-slate-300 px-2 py-1 text-[11.5px] font-mono text-slate-900"
                    dir="ltr"
                  />
                )}
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-700">
                  {labelText('cov.ward')}
                </label>
                {isBlank ? (
                  <div className="mt-2 h-5 border-b border-slate-500" />
                ) : (
                  <input
                    type="text"
                    value={val('ward_service')}
                    disabled={readOnly}
                    onChange={(e) => onFieldChange('ward_service', e.target.value)}
                    placeholder={tp('cov.ward').primary}
                    className="mt-1 w-full rounded-sm border border-slate-300 px-2 py-1 text-[11.5px] text-slate-900"
                  />
                )}
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-700">
                  {labelText('cov.volume')}
                </label>
                {isBlank ? (
                  <div className="mt-2 h-5 border-b border-slate-500" />
                ) : (
                  <input
                    type="text"
                    value={val('register_volume')}
                    disabled={readOnly}
                    onChange={(e) => onFieldChange('register_volume', e.target.value)}
                    placeholder="2026-01"
                    className="mt-1 w-full rounded-sm border border-slate-300 px-2 py-1 text-[11.5px] font-mono text-slate-900"
                    dir="ltr"
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
