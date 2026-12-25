import {useEffect, useState} from 'react';
import {ArrowRight, Check, CreditCard, ShieldCheck, Smartphone, X} from 'lucide-react';
import type {HospitalBranding} from '../shared/types.ts';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {PublicChrome} from './PublicChrome.tsx';

interface PricingPlan {
  code: string;
  name: string;
  monthlyUsdCents: number;
  monthlyXaf: number;
  description: string;
  features: string[];
}

interface PublicPricingViewProps {
  branding?: HospitalBranding;
  onNavigate: (path: string) => void;
  onOpenLogin: () => void;
  onOpenVerify: () => void;
  onOpenHospitalBook: () => void;
  onOpenRoiPortal: () => void;
}

export function PublicPricingView({
  branding,
  onNavigate,
  onOpenLogin,
  onOpenVerify,
  onOpenHospitalBook,
  onOpenRoiPortal,
}: PublicPricingViewProps) {
  const {t} = useLanguage();
  const [billingEnabled, setBillingEnabled] = useState(false);
  const [freeTierNotice, setFreeTierNotice] = useState<string | null>(null);
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [currencyView, setCurrencyView] = useState<'USD' | 'XAF'>('USD');

  // Checkout Modal State (used when Admin enables paid billing)
  const [checkoutPlan, setCheckoutPlan] = useState<PricingPlan | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'PAYPAL' | 'MTN_MOMO'>('PAYPAL');
  const [hospitalName, setHospitalName] = useState('');
  const [payerEmail, setPayerEmail] = useState('');
  const [momoPhone, setMomoPhone] = useState('');
  const [momoCurrency, setMomoCurrency] = useState<'XAF' | 'XOF' | 'EUR' | 'UGX' | 'GHS' | 'RWF' | 'ZMW'>('XAF');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutMessage, setCheckoutMessage] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/v1/public/pricing')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setBillingEnabled(Boolean(data.billingEnabled));
          if (data.freeTierNotice) setFreeTierNotice(data.freeTierNotice);
          if (Array.isArray(data.plans)) setPlans(data.plans);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutPlan) return;
    setSubmitting(true);
    setCheckoutError(null);
    setCheckoutMessage(null);
    try {
      if (paymentMethod === 'PAYPAL') {
        const res = await fetch('/api/v1/public/checkout/paypal', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            planCode: checkoutPlan.code,
            currency: 'USD',
            payerEmail,
            hospitalName,
          }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || 'Unable to start PayPal checkout');
        if (body.approveUrl && /^https?:\/\//i.test(body.approveUrl)) {
          setCheckoutMessage(
            `PayPal Order ${body.orderId} created. Approve checkout at PayPal to activate your plan.`,
          );
        } else {
          setCheckoutMessage(`PayPal checkout recorded (Ref: ${body.reference || body.orderId}).`);
        }
      } else {
        const res = await fetch('/api/v1/public/checkout/mtn-momo', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            planCode: checkoutPlan.code,
            payerMsisdn: momoPhone,
            currency: momoCurrency,
            payerEmail,
            hospitalName,
          }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || 'Unable to send MTN MoMo payment prompt');
        setCheckoutMessage(
          `MTN MoMo Request-to-Pay sent to ${momoPhone} (Ref: ${body.reference}). Confirm the prompt on your handset.`,
        );
      }
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicChrome
      active="pricing"
      branding={branding}
      onNavigate={onNavigate}
      onOpenLogin={onOpenLogin}
      onOpenVerify={onOpenVerify}
      onOpenHospitalBook={onOpenHospitalBook}
      onOpenRoiPortal={onOpenRoiPortal}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-semibold text-blue-700">{t('price.eyebrow')}</div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0F2942] [text-wrap:balance]">
              {t('price.title')}
            </h1>
            <p className="text-sm sm:text-base text-slate-600">
              {freeTierNotice ?? t('price.freeNoticeDefault')}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start md:self-auto">
            <button
              type="button"
              onClick={() => setCurrencyView('USD')}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
                currencyView === 'USD' ? 'bg-white text-[#0F2942]' : 'text-slate-600 hover:text-[#0F2942]'
              }`}
            >
              USD ($)
            </button>
            <button
              type="button"
              onClick={() => setCurrencyView('XAF')}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer ${
                currencyView === 'XAF' ? 'bg-white text-[#0F2942]' : 'text-slate-600 hover:text-[#0F2942]'
              }`}
            >
              FCFA (XAF)
            </button>
          </div>
        </div>

        {!billingEnabled && (
          <div className="bg-white border border-emerald-200 rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-emerald-900">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">{t('price.freeBannerTitle')}</div>
                <div className="text-xs text-slate-600 mt-0.5">
                  {t('price.freeBannerBody')}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/get-started')}
              className="min-h-[44px] px-4 py-2 rounded-md bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#163a5f] cursor-pointer whitespace-nowrap shrink-0"
            >
              {t('price.startFreeWorkspace')}
            </button>
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-md p-8 text-sm text-slate-500">
            {t('price.loadingPlans')}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {plans.map((plan, idx) => {
              const isFreePlan = plan.monthlyUsdCents === 0;
              const priceLabel = isFreePlan
                ? '$0'
                : currencyView === 'USD'
                  ? `$${(plan.monthlyUsdCents / 100).toFixed(0)}`
                  : `${plan.monthlyXaf.toLocaleString()} XAF`;
              return (
                <div
                  key={plan.code}
                  className={`bg-white rounded-md p-6 flex flex-col justify-between gap-6 border ${
                    idx === 1 ? 'border-[#0F2942]' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <div className="text-xs font-medium text-slate-500">
                        {idx === 0
                          ? t('price.tierClinics')
                          : idx === 1
                            ? t('price.tierHospitals')
                            : t('price.tierSystems')}
                      </div>
                      <h2 className="text-lg font-bold text-[#0F2942]">{plan.name}</h2>
                    </div>

                    <div className="flex items-baseline gap-2">
                      <span dir="ltr" className="text-3xl font-bold font-mono tabular-nums text-[#0F2942]">
                        {!billingEnabled ? '$0' : priceLabel}
                      </span>
                      <span className="text-xs text-slate-500">
                        {t('price.perMonth')}
                        {!billingEnabled && !isFreePlan ? ` (${t('price.standardPrefix')} ${priceLabel})` : ''}
                      </span>
                    </div>

                    <p className="text-sm text-slate-600 leading-relaxed">{plan.description}</p>

                    <ul className="space-y-2 pt-2 border-t border-slate-100">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2 text-xs text-slate-700">
                          <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {!billingEnabled || isFreePlan ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('/get-started')}
                      className={`min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-sm font-semibold cursor-pointer ${
                        idx === 1
                          ? 'bg-[#0F2942] text-white hover:bg-[#163a5f]'
                          : 'border border-slate-300 bg-white text-[#0F2942] hover:bg-slate-50'
                      }`}
                    >
                      <span>{t('price.launchFree')}</span>
                      <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutPlan(plan);
                        setCheckoutError(null);
                        setCheckoutMessage(null);
                      }}
                      className={`min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-sm font-semibold cursor-pointer ${
                        idx === 1
                          ? 'bg-[#0F2942] text-white hover:bg-[#163a5f]'
                          : 'border border-slate-300 bg-white text-[#0F2942] hover:bg-slate-50'
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>{t('price.subscribeBtn')}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {checkoutPlan && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-md max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#0F2942]">{checkoutPlan.name}</h3>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  ${(checkoutPlan.monthlyUsdCents / 100).toFixed(2)} USD / {checkoutPlan.monthlyXaf.toLocaleString()} XAF
                  monthly
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label={t('price.closeCheckout')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('PAYPAL')}
                className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md border text-xs font-semibold cursor-pointer ${
                  paymentMethod === 'PAYPAL'
                    ? 'border-[#0F2942] bg-[#0F2942] text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>PayPal</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('MTN_MOMO')}
                className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md border text-xs font-semibold cursor-pointer ${
                  paymentMethod === 'MTN_MOMO'
                    ? 'border-[#0F2942] bg-[#0F2942] text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span>MTN MoMo</span>
              </button>
            </div>

            {checkoutError && (
              <div className="border border-red-200 bg-red-50 text-red-800 rounded-md px-3 py-2 text-xs">
                {checkoutError}
              </div>
            )}
            {checkoutMessage && (
              <div className="border border-emerald-200 bg-emerald-50 text-emerald-900 rounded-md px-3 py-2 text-xs">
                {checkoutMessage}
              </div>
            )}

            <form onSubmit={handleCheckout} className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{t('price.hospitalOrgName')} *</span>
                <input
                  type="text"
                  required
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">{t('price.billingEmail')} *</span>
                <input
                  type="email"
                  required
                  value={payerEmail}
                  onChange={(e) => setPayerEmail(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                />
              </label>

              {paymentMethod === 'MTN_MOMO' && (
                <div className="grid grid-cols-3 gap-2">
                  <label className="col-span-2 block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">{t('price.momoPhone')} *</span>
                    <input
                      type="tel"
                      dir="ltr"
                      required
                      value={momoPhone}
                      onChange={(e) => setMomoPhone(e.target.value)}
                      placeholder="237670000000"
                      className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">{t('price.currency')}</span>
                    <select
                      value={momoCurrency}
                      onChange={(e) => setMomoCurrency(e.target.value as typeof momoCurrency)}
                      className="w-full h-10 rounded-md border border-slate-300 bg-white px-2 text-sm"
                    >
                      <option value="XAF">XAF</option>
                      <option value="XOF">XOF</option>
                      <option value="EUR">EUR</option>
                      <option value="UGX">UGX</option>
                      <option value="GHS">GHS</option>
                      <option value="RWF">RWF</option>
                      <option value="ZMW">ZMW</option>
                    </select>
                  </label>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] w-full rounded-md bg-[#0F2942] text-white text-sm font-semibold hover:bg-[#163a5f] disabled:opacity-60 cursor-pointer"
              >
                {submitting
                  ? t('price.processing')
                  : paymentMethod === 'PAYPAL'
                    ? t('price.continuePaypal')
                    : t('price.sendMomo')}
              </button>
            </form>
          </div>
        </div>
      )}
    </PublicChrome>
  );
}
