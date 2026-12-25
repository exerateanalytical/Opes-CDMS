import {useState} from 'react';
import {Check, Copy, ExternalLink, Mail, MessageCircle, Send, X} from 'lucide-react';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import {apiFetch} from '../lib/api.ts';

interface DocumentDeliveryModalProps {
  documentId: number;
  documentUid: string;
  documentTitle: string;
  verificationCode: string;
  defaultPatientName?: string;
  defaultPhone?: string;
  onClose: () => void;
}

export function DocumentDeliveryModal({
  documentId,
  documentUid,
  documentTitle,
  verificationCode,
  defaultPatientName = '',
  defaultPhone = '',
  onClose,
}: DocumentDeliveryModalProps) {
  const {t, dir} = useLanguage();
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientPhone, setRecipientPhone] = useState(defaultPhone);
  const [customMessage, setCustomMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    verifyUrl: string;
    whatsappUrl: string | null;
    emailResult: {delivered: boolean; provider: string} | null;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleDeliver = async (channel: 'EMAIL' | 'WHATSAPP' | 'BOTH') => {
    setSending(true);
    setError(null);
    try {
      if ((channel === 'EMAIL' || channel === 'BOTH') && !recipientEmail.trim()) {
        throw new Error(t('deliv.emailRequired'));
      }
      const res = await apiFetch<{
        verifyUrl: string;
        whatsappUrl: string | null;
        emailResult: {delivered: boolean; provider: string} | null;
      }>(`/api/v1/documents/${documentId}/deliver`, {
        method: 'POST',
        body: JSON.stringify({
          channel,
          recipientEmail: recipientEmail.trim(),
          recipientPhone: recipientPhone.trim(),
          customMessage: customMessage.trim(),
        }),
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('copy.sendError'));
    } finally {
      setSending(false);
    }
  };

  const copyVerifyLink = async () => {
    const url = result?.verifyUrl || `${window.location.origin}/verify?code=${encodeURIComponent(verificationCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div dir={dir} className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-md max-w-lg w-full p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#0F2942]">{t('deliv.title')}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {documentTitle} · <span className="font-mono" dir="ltr">{documentUid}</span>
              {defaultPatientName ? ` · ${defaultPatientName}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label={t('deliv.closeAria')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <div className="text-slate-500">{t('deliv.qrCode')}</div>
            <div className="font-mono font-bold text-[#0F2942] truncate" dir="ltr">{verificationCode}</div>
          </div>
          <button
            type="button"
            onClick={() => void copyVerifyLink()}
            className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white text-xs font-semibold text-[#0F2942] hover:bg-slate-50 cursor-pointer shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? t('deliv.copied') : t('deliv.copyQrLink')}</span>
          </button>
        </div>

        {error && (
          <div className="border border-red-200 bg-red-50 text-red-800 rounded-md px-3 py-2 text-xs">{error}</div>
        )}

        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">{t('deliv.emailLabel')}</span>
            <input
              type="email"
              dir="ltr"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder={t('deliv.emailPlaceholder')}
              className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">{t('deliv.whatsappLabel')}</span>
            <input
              type="tel"
              dir="ltr"
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              placeholder="+237670000000"
              className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">{t('deliv.noteLabel')}</span>
            <textarea
              rows={2}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder={t('deliv.notePlaceholder')}
              className="w-full rounded-md border border-slate-300 p-2.5 text-xs"
            />
          </label>
        </div>

        {result && (
          <div className="border border-emerald-200 bg-emerald-50 rounded-md p-3 space-y-2 text-xs text-emerald-900">
            {result.emailResult && (
              <div>
                {result.emailResult.provider === 'SMTP' ? t('deliv.emailLoggedSmtp') : t('deliv.emailLoggedAudit')}
              </div>
            )}
            {result.whatsappUrl && (
              <a
                href={result.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-700 text-white font-semibold hover:bg-emerald-800"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t('deliv.openWhatsapp')}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={sending}
            onClick={() => void handleDeliver('WHATSAPP')}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-emerald-300 bg-white text-emerald-800 text-xs font-semibold hover:bg-emerald-50 cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>{t('deliv.prepareWhatsapp')}</span>
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() => void handleDeliver('EMAIL')}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-[#0F2942] text-xs font-semibold hover:bg-slate-50 cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>{t('deliv.sendEmail')}</span>
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() => void handleDeliver('BOTH')}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#163a5f] cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sending ? t('deliv.sending') : t('deliv.sendBoth')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
