import type {HospitalBranding} from '../shared/types.ts';
import type {FormLanguageCode} from '../shared/form-languages.ts';
import {translateUiPair, type UiKey} from '../shared/i18n/index.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';

interface ConsultationCoverSheetProps {
  formData: Record<string, unknown>;
  branding?: HospitalBranding;
  isBlank: boolean;
  readOnly: boolean;
  onFieldChange: (key: string, value: unknown) => void;
  primaryLang?: FormLanguageCode;
  secondaryLang?: FormLanguageCode | null;
}

export function ConsultationCoverSheet({
  formData,
  branding,
  isBlank,
  readOnly,
  onFieldChange,
  primaryLang: propPrimaryLang,
  secondaryLang: propSecondaryLang,
}: ConsultationCoverSheetProps) {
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

  const val = (key: string, fallback = '') =>
    isBlank ? '' : String(formData[key] ?? '') || fallback;

  const renderBar = (
    key: string,
    labelKey: UiKey,
    placeholder: string,
    fallback = '',
    leftWidthClass = 'w-[48%] sm:w-[42%]',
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
              value={val(key, fallback)}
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

  const conTitlePair = tp('cov.conTitle');

  return (
    <div className="border-[3px] border-[#0F2942] p-1 bg-white">
      <div className="border border-slate-500 p-4 sm:p-6 bg-slate-50/40 space-y-4">
        {/* Institutional Header */}
        <div className="grid grid-cols-1 sm:grid-cols-3 items-start gap-3 pb-2 border-b border-slate-300">
          <div className="text-center text-[10.5px] leading-snug text-slate-900">
            <div className="font-bold uppercase">{tp('cov.republic').primary}</div>
            <div className="italic text-[9.5px] text-slate-700">{tp('cov.motto').primary}</div>
            <div className="text-[9px] text-slate-400 tracking-widest">------------</div>
            <div className="font-semibold">{tp('cov.ministry').primary}</div>
          </div>

          <div className="text-center py-1">
            <div className="text-lg sm:text-[22px] font-extrabold tracking-wide text-[#0F2942] leading-tight uppercase">
              {conTitlePair.primary}
            </div>
            {conTitlePair.secondary && (
              <div className="text-sm sm:text-base font-bold tracking-wide text-slate-700 leading-tight uppercase mt-0.5">
                {conTitlePair.secondary}
              </div>
            )}
            <div className="mt-1 font-mono text-[9.5px] uppercase tracking-widest text-slate-500">
              {tp('cov.conSub').primary}
            </div>
          </div>

          <div className="text-center text-[10.5px] leading-snug text-slate-900">
            <div className="font-bold uppercase">{hasSecondary ? tp('cov.republic').secondary : tp('cov.republic').primary}</div>
            <div className="italic text-[9.5px] text-slate-700">{hasSecondary ? tp('cov.motto').secondary : tp('cov.motto').primary}</div>
            <div className="text-[9px] text-slate-400 tracking-widest">------------</div>
            <div className="font-semibold">{hasSecondary ? tp('cov.ministry').secondary : tp('cov.ministry').primary}</div>
          </div>
        </div>

        {/* Facility Identification Bars (Auto-filled from Hospital Branding) */}
        <div className="space-y-2">
          {renderBar(
            'regional_delegation',
            'cov.regDel',
            branding?.regionalDelegation || '',
            branding?.regionalDelegation ?? '',
            'w-[54%] sm:w-[46%]',
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {renderBar(
              'health_district',
              'cov.district',
              branding?.healthDistrict || '',
              branding?.healthDistrict ?? '',
              'w-[46%]',
            )}
            {renderBar(
              'health_area',
              'cov.area',
              branding?.healthArea || '',
              branding?.healthArea ?? '',
              'w-[46%]',
            )}
          </div>
          {renderBar(
            'health_unit_name',
            'cov.unit',
            branding?.hospitalName || '',
            branding?.hospitalName ?? '',
            'w-[44%] sm:w-[36%]',
          )}
        </div>

        {/* Consultation Desk Metadata Matrix */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="border border-slate-700 bg-white p-2.5">
            <label className="block text-[10px] font-bold uppercase tracking-wide text-[#0F2942]">
              {labelText('cov.clinic')}
            </label>
            {isBlank ? (
              <div className="mt-3 h-4 border-b border-dotted border-slate-400" />
            ) : (
              <input
                type="text"
                value={val('clinic_service')}
                disabled={readOnly}
                onChange={(e) => onFieldChange('clinic_service', e.target.value)}
                placeholder={tp('cov.clinic').primary}
                className="mt-1 w-full text-[12px] font-semibold text-slate-900 focus:outline-none"
              />
            )}
          </div>
          <div className="border border-slate-700 bg-white p-2.5">
            <label className="block text-[10px] font-bold uppercase tracking-wide text-[#0F2942]">
              {labelText('cov.room')}
            </label>
            {isBlank ? (
              <div className="mt-3 h-4 border-b border-dotted border-slate-400" />
            ) : (
              <input
                type="text"
                value={val('consultation_room')}
                disabled={readOnly}
                onChange={(e) => onFieldChange('consultation_room', e.target.value)}
                placeholder="02"
                className="mt-1 w-full text-[12px] font-semibold text-slate-900 focus:outline-none"
                dir="ltr"
              />
            )}
          </div>
          <div className="border border-slate-700 bg-white p-2.5">
            <label className="block text-[10px] font-bold uppercase tracking-wide text-[#0F2942]">
              {labelText('cov.leadMd')}
            </label>
            {isBlank ? (
              <div className="mt-3 h-4 border-b border-dotted border-slate-400" />
            ) : (
              <input
                type="text"
                value={val('attending_doctor')}
                disabled={readOnly}
                onChange={(e) => onFieldChange('attending_doctor', e.target.value)}
                placeholder={tp('cov.leadMd').primary}
                className="mt-1 w-full text-[12px] font-semibold text-slate-900 focus:outline-none"
              />
            )}
          </div>
          <div className="border border-slate-700 bg-white p-2.5">
            <label className="block text-[10px] font-bold uppercase tracking-wide text-[#0F2942]">
              {labelText('cov.bookVol')}
            </label>
            {isBlank ? (
              <div className="mt-3 h-4 border-b border-dotted border-slate-400" />
            ) : (
              <input
                type="text"
                value={val('book_volume')}
                disabled={readOnly}
                onChange={(e) => onFieldChange('book_volume', e.target.value)}
                placeholder="2026-Q4"
                className="mt-1 w-full text-[12px] font-mono font-semibold text-slate-900 focus:outline-none"
                dir="ltr"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
