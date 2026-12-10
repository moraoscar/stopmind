import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';
import {
  AppColors,
  getColorsForTheme,
  ResolvedTheme,
  ThemePreference,
} from '../theme/tokens';
import {
  loadSavedThemePreference,
  saveThemePreferenceLocal,
} from '../utils/playerStorage';

interface ThemeContextValue {
  themePreference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  isDark: boolean;
  colors: AppColors;
  setThemePreference: (pref: ThemePreference) => void;
  cycleThemePreference: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const CYCLE_ORDER: ThemePreference[] = ['system', 'light', 'dark'];

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(
    () => loadSavedThemePreference()
  );

  const setThemePreference = useCallback((pref: ThemePreference) => {
    setThemePreferenceState(pref);
    saveThemePreferenceLocal(pref);
  }, []);

  const cycleThemePreference = useCallback(() => {
    setThemePreferenceState((prev) => {
      const next =
        CYCLE_ORDER[(CYCLE_ORDER.indexOf(prev) + 1) % CYCLE_ORDER.length];
      saveThemePreferenceLocal(next);
      return next;
    });
  }, []);

  const resolvedTheme: ResolvedTheme =
    themePreference === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : themePreference;

  const isDark = resolvedTheme === 'dark';
  const colors = useMemo(() => getColorsForTheme(resolvedTheme), [resolvedTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      themePreference,
      resolvedTheme,
      isDark,
      colors,
      setThemePreference,
      cycleThemePreference,
    }),
    [
      themePreference,
      resolvedTheme,
      isDark,
      colors,
      setThemePreference,
      cycleThemePreference,
    ]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme debe usarse dentro de ThemeProvider');
  }
  return ctx;
}
