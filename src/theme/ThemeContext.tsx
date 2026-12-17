/**
 * OptiCore theme: premium dark interface with blue/purple accents,
 * plus a full light theme. The choice persists via the native SQLite
 * settings store and supports "system" following the OS appearance.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';
import { db } from '../native/OptiCore';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  textFaint: string;
  border: string;
  accent: string;
  accentSoft: string;
  accentAlt: string;
  accentAltSoft: string;
  success: string;
  warning: string;
  danger: string;
  dangerSoft: string;
  tabBar: string;
  onAccent: string;
}

export const darkColors: ThemeColors = {
  background: '#0B0E1A',
  surface: '#141929',
  surfaceAlt: '#1C2338',
  text: '#F2F5FF',
  textMuted: '#9AA3BC',
  textFaint: '#5D6680',
  border: '#232B44',
  accent: '#4C8DFF',
  accentSoft: '#1B2C52',
  accentAlt: '#9B6DFF',
  accentAltSoft: '#2A2050',
  success: '#3DDC97',
  warning: '#FFB454',
  danger: '#FF6B6B',
  dangerSoft: '#3A1D2A',
  tabBar: '#10142299',
  onAccent: '#FFFFFF',
};

export const lightColors: ThemeColors = {
  background: '#F4F6FC',
  surface: '#FFFFFF',
  surfaceAlt: '#EDF0FA',
  text: '#131722',
  textMuted: '#5A6378',
  textFaint: '#98A0B5',
  border: '#DFE4F0',
  accent: '#2F6BEB',
  accentSoft: '#DCE8FF',
  accentAlt: '#7C4DFF',
  accentAltSoft: '#E9E1FF',
  success: '#12A672',
  warning: '#C77800',
  danger: '#D64545',
  dangerSoft: '#FBE3E3',
  tabBar: '#FFFFFFEE',
  onAccent: '#FFFFFF',
};

export type ThemeMode = 'system' | 'light' | 'dark';

interface ThemeContextValue {
  colors: ThemeColors;
  isDark: boolean;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  colors: darkColors,
  isDark: true,
  mode: 'system',
  setMode: () => {},
});

const SETTINGS_KEY = 'theme_mode';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    let cancelled = false;
    db.getSetting(SETTINGS_KEY)
      .then((saved) => {
        if (!cancelled && saved === 'light') setModeState('light');
        else if (!cancelled && saved === 'dark') setModeState('dark');
        else if (!cancelled && saved === 'system') setModeState('system');
      })
      .catch(() => {
        /* native store unavailable; stay on system */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    db.setSetting(SETTINGS_KEY, next).catch(() => {});
  }, []);

  const isDark =
    mode === 'dark' || (mode === 'system' && systemScheme !== 'light');

  const value = useMemo<ThemeContextValue>(
    () => ({
      colors: isDark ? darkColors : lightColors,
      isDark,
      mode,
      setMode,
    }),
    [isDark, mode, setMode]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
