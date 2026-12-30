/**
 * @module components/AppSplashScreen
 *
 * Serene, porcelain-white launch screen for OPES CDMS (Web, PWA & Desktop).
 * Lets the navy, gold, and teal shield emblem breathe cleanly without dark
 * boxes, divider rules, or fake loading stages. Fast (0.95s), click/Esc
 * dismissible, and respects prefers-reduced-motion.
 */
import {useCallback, useEffect, useState} from 'react';
import {OpesLogoMark} from './OpesBrandMark.tsx';

const SPLASH_SESSION_KEY = 'opes_cdms_splash_seen_v3';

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
  subtitle = 'Clinical Documentation',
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

    const fadeTimer = window.setTimeout(() => setFading(true), 780);
    const hideTimer = window.setTimeout(() => {
      setVisible(false);
      onComplete?.();
    }, 1020);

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
  }, [visible, onComplete, dismiss]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Launching OPES CDMS"
      onClick={dismiss}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-between bg-white text-navy px-6 py-9 safe-pt safe-pb select-none cursor-pointer transition-opacity duration-250 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        backgroundImage: 'radial-gradient(circle at 50% 44%, #f8fafc 0%, #ffffff 62%)',
      }}
    >
      <div aria-hidden="true" className="h-4" />

      <div className="flex flex-col items-center text-center splash-reveal">
        <OpesLogoMark size={86} ariaLabel="OPES CDMS" />
        <h1 className="mt-5 font-display text-[28px] sm:text-[32px] font-extrabold tracking-[-0.02em] text-[#0B2239] leading-none">
          OPES <span className="font-semibold text-slate-500">CDMS</span>
        </h1>
        <p className="mt-2 text-xs font-medium tracking-[0.06em] uppercase text-slate-400">
          {subtitle}
        </p>

        <div className="mt-7 w-28 h-[2px] rounded-full bg-slate-200/90 overflow-hidden">
          <div className="h-full w-full bg-[#0D7A6E] splash-progress-fill" />
        </div>
      </div>

      <p className="text-[11px] font-medium tracking-[0.02em] text-slate-400">
        Powered by <span className="text-slate-600">OPES Health Systems</span>
      </p>
    </div>
  );
}
