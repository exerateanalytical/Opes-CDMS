import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {useColorScheme} from 'react-native';
import {loadMobilePreferences, saveMobilePreferences} from './lib/offlineCache';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface ThemePalette {
  navy: string;
  navyHover: string;
  teal: string;
  white: string;
  surface: string;
  card: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  dangerBg: string;
  dangerBorder: string;
  dangerText: string;
  warningBg: string;
  warningBorder: string;
  warningText: string;
  successBg: string;
  successBorder: string;
  successText: string;
  primaryBtnBg: string;
  primaryBtnText: string;
  isDark: boolean;
}

export const LIGHT_COLORS: ThemePalette = {
  navy: '#0F2942',
  navyHover: '#163859',
  teal: '#0F6B66',
  white: '#FFFFFF',
  surface: '#F8FAFC',
  card: '#FFFFFF',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  textPrimary: '#0F2942',
  textSecondary: '#475569',
  textMuted: '#64748B',
  dangerBg: '#FEF2F2',
  dangerBorder: '#FCA5A5',
  dangerText: '#991B1B',
  warningBg: '#FFFBEB',
  warningBorder: '#F59E0B',
  warningText: '#92400E',
  successBg: '#ECFDF5',
  successBorder: '#6EE7B7',
  successText: '#065F46',
  primaryBtnBg: '#0F2942',
  primaryBtnText: '#FFFFFF',
  isDark: false,
};

export const DARK_COLORS: ThemePalette = {
  navy: '#E2ECF5',
  navyHover: '#CBD8E6',
  teal: '#2DD4BF',
  white: '#111C2E',
  surface: '#0B1220',
  card: '#132033',
  border: '#1E3148',
  borderStrong: '#304763',
  textPrimary: '#F1F5F9',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  dangerBg: '#2C151A',
  dangerBorder: '#7F1D1D',
  dangerText: '#FCA5A5',
  warningBg: '#2A1F0B',
  warningBorder: '#92400E',
  warningText: '#FCD34D',
  successBg: '#0D2923',
  successBorder: '#065F46',
  successText: '#6EE7B7',
  primaryBtnBg: '#0F6B66',
  primaryBtnText: '#FFFFFF',
  isDark: true,
};

// Backwards-compatible static reference for StyleSheet definitions
export const COLORS = {
  navy: '#0F2942',
  navyHover: '#163859',
  teal: '#0F6B66',
  white: '#FFFFFF',
  surface: '#F8FAFC',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  textPrimary: '#0F2942',
  textSecondary: '#475569',
  textMuted: '#64748B',
} as const;

interface ThemeContextValue {
  mode: ThemeMode;
  resolvedDark: boolean;
  colors: ThemePalette;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'light',
  resolvedDark: false,
  colors: LIGHT_COLORS,
  setThemeMode: async () => {},
});

export function MobileThemeProvider({children}: {children: ReactNode}) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('light');

  useEffect(() => {
    void loadMobilePreferences().then((prefs) => {
      if (prefs.themeMode === 'dark' || prefs.themeMode === 'light' || prefs.themeMode === 'system') {
        setModeState(prefs.themeMode);
      }
    });
  }, []);

  const setThemeMode = useCallback(async (nextMode: ThemeMode) => {
    setModeState(nextMode);
    const prefs = await loadMobilePreferences();
    await saveMobilePreferences({...prefs, themeMode: nextMode});
  }, []);

  const resolvedDark = mode === 'dark' || (mode === 'system' && systemScheme === 'dark');
  const colors = resolvedDark ? DARK_COLORS : LIGHT_COLORS;

  const value = useMemo(
    () => ({mode, resolvedDark, colors, setThemeMode}),
    [mode, resolvedDark, colors, setThemeMode],
  );

  return createElement(ThemeContext.Provider, {value}, children);
}

export function useMobileTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
