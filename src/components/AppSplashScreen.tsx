/**
 * @module components/AppSplashScreen
 *
 * Clean, non-overlapping launch screen for OPES CDMS (Web, PWA & Desktop).
 * Uses Inter typography, locked 1:1 emblem geometry (zero distortion or overlap),
 * and an animating clinical ECG pulse line with zero glow. Click/Esc dismissible
 * and respects prefers-reduced-motion.
 */
import {useCallback, useEffect, useState} from 'react';
import {OpesLogoMark} from './OpesBrandMark.tsx';

const SPLASH_SESSION_KEY = 'opes_cdms_splash_seen_v4';

interface AppSplashScreenProps {
  /** When true, displays immediately regardless of session history (for live preview/replay). */
  forceVisible?: boolean;
  /** Fired once the splash screen completes or is dismissed. */
  onComplete?: () => void;
  /** Subtle subtitle rendered beneath the wordmark. */
  subtitle?: string;
}

export function AppSplashScreen({
  forceVisible = false,
  onComplete,
  subtitle = 'Clinical Document Management System',
}: AppSplashScreenProps) {
  const [visible, setVisible] = useState<boolean>(() => {
    if (forceVisible) return true;
    try {
      if (typeof window === 'undefined') return false;
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
      return !window.sessionStorage.getItem(SPLASH_SESSION_KEY);
    } catch {
      return false;
    }
  });
  const [fading, setFading] = useState(false);

  const dismiss = useCallback(() => {
    setFading(true);
    window.setTimeout(() => {
      setVisible(false);
      onComplete?.();
    }, 220);
  }, [onComplete]);

  useEffect(() => {
    if (forceVisible) {
      setVisible(true);
      setFading(false);
    }
  }, [forceVisible]);

  useEffect(() => {
    if (!visible) return;
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // Ignore restricted sessionStorage environments
    }

    const displayMs = forceVisible ? 1800 : 1250;
    const fadeTimer = window.setTimeout(() => setFading(true), displayMs);
    const hideTimer = window.setTimeout(() => {
      setVisible(false);
      onComplete?.();
    }, displayMs + 240);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        dismiss();
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [visible, forceVisible, onComplete, dismiss]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Launching OPES CDMS"
      onClick={dismiss}
      className={`fixed inset-0 z-[9999] isolate grid grid-rows-[1fr_auto_1fr] items-center justify-items-center bg-white text-[#073656] px-6 py-8 overflow-hidden safe-pt safe-pb select-none cursor-pointer transition-opacity duration-200 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div aria-hidden="true" />

      <div className="flex flex-col items-center justify-center text-center max-w-sm w-full splash-reveal">
        <div className="w-24 h-24 shrink-0 flex items-center justify-center">
          <OpesLogoMark size={96} className="w-24 h-24 aspect-square block shrink-0" ariaLabel="OPES CDMS" />
        </div>

        <h1 className="mt-5 font-sans text-[28px] font-extrabold tracking-[-0.02em] text-[#073656] leading-[1.15]">
          OPES <span className="font-semibold text-[#526174]">CDMS</span>
        </h1>

        <p className="mt-2 font-sans text-[13px] font-medium text-[#526174] leading-snug">
          {subtitle}
        </p>

        {/* Animating clinical ECG pulse line (replaces flat horizontal line, zero glow) */}
        <div className="mt-6 w-64 max-w-full h-11 shrink-0 flex items-center justify-center" aria-hidden="true">
          <svg
            viewBox="0 0 320 44"
            width="256"
            height="44"
            fill="none"
            className="w-full h-11 block overflow-visible"
          >
            <path
              d="M0 24 H92 L102 18 L110 24 H128 L135 31 L145 5 L155 39 L164 24 H186 L196 17 L206 24 H320"
              stroke="#CBD5E1"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              className="ecg-pulse-runner-compact"
              d="M0 24 H92 L102 18 L110 24 H128 L135 31 L145 5 L155 39 L164 24 H186 L196 17 L206 24 H320"
              stroke="#073656"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>
        </div>
      </div>

      <p className="self-end font-sans text-[12px] font-medium text-[#526174] leading-none">
        Powered by <span className="font-semibold text-[#073656]">OPES Health Systems</span>
      </p>
    </div>
  );
}
