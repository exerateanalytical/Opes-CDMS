import {useEffect, useRef, useState} from 'react';
import {Mic, MicOff, Tablet} from 'lucide-react';
import {useLanguage} from '../contexts/LanguageContext.tsx';
import type {FormLanguageCode} from '../shared/form-languages.ts';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: {transcript: string};
    };
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: {error?: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const BCP47_MAP: Record<FormLanguageCode, string> = {
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
  ar: 'ar-SA',
  zh: 'zh-CN',
  hi: 'hi-IN',
  bn: 'bn-BD',
  pt: 'pt-BR',
  id: 'id-ID',
  ur: 'ur-PK',
  ru: 'ru-RU',
  de: 'de-DE',
  ja: 'ja-JP',
  pcm: 'en-NG',
  arz: 'ar-EG',
  mr: 'mr-IN',
  vi: 'vi-VN',
  te: 'te-IN',
  sw: 'sw-KE',
  ha: 'ha-NG',
};

interface BedsideVoiceBarProps {
  primaryLang: FormLanguageCode;
  bedsideMode: boolean;
  onToggleBedsideMode: () => void;
  onTranscriptCommit: (text: string) => void;
  disabled?: boolean;
}

export function BedsideVoiceBar({
  primaryLang,
  bedsideMode,
  onToggleBedsideMode,
  onTranscriptCommit,
  disabled = false,
}: BedsideVoiceBarProps) {
  const {t, dir} = useLanguage();
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const toggleDictation = () => {
    if (disabled) return;
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      setInterim('');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setStatusMsg(t('voice.unsupported'));
      return;
    }

    setStatusMsg(null);
    const recognition = new SpeechCtor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = BCP47_MAP[primaryLang] || 'en-US';

    recognition.onresult = (event) => {
      let interimBuf = '';
      let finalBuf = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i]?.[0]?.transcript ?? '';
        if (event.results[i]?.isFinal) {
          finalBuf += chunk + ' ';
        } else {
          interimBuf += chunk;
        }
      }
      setInterim(interimBuf);
      if (finalBuf.trim()) {
        onTranscriptCommit(finalBuf.trim());
      }
    };

    recognition.onerror = (ev) => {
      setStatusMsg(ev.error === 'not-allowed' ? t('voice.blocked') : t('voice.paused'));
      setListening(false);
      setInterim('');
    };

    recognition.onend = () => {
      setListening(false);
      setInterim('');
    };

    recRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setStatusMsg(t('voice.startError'));
    }
  };

  return (
    <div dir={dir} className="no-print flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-md px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleBedsideMode}
          className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap ${
            bedsideMode
              ? 'border-[#0F2942] bg-[#0F2942] text-white'
              : 'border-slate-300 bg-white text-[#0F2942] hover:bg-slate-50'
          }`}
        >
          <Tablet className="w-3.5 h-3.5 shrink-0" />
          <span>{bedsideMode ? t('voice.bedsideOn') : t('voice.bedsideOff')}</span>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={toggleDictation}
          className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50 ${
            listening
              ? 'border-red-300 bg-red-50 text-red-800'
              : 'border-slate-300 bg-white text-[#0F2942] hover:bg-slate-50'
          }`}
        >
          {listening ? <MicOff className="w-3.5 h-3.5 text-red-600 shrink-0" /> : <Mic className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
          <span>{listening ? t('voice.stopDictation') : t('voice.startDictation', {lang: primaryLang.toUpperCase()})}</span>
        </button>
      </div>

      <div className="text-xs text-slate-500 truncate max-w-full sm:max-w-md">
        {listening
          ? interim || t('voice.listening')
          : statusMsg || t('voice.hint')}
      </div>
    </div>
  );
}
