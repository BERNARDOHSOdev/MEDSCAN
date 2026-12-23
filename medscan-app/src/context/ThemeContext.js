import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { Platform, View } from 'react-native';
import { colors as lightColors, darkColors } from '../constants/theme';
import { readSimpleView, readTheme, writeSimpleView, writeTheme } from '../utils/themeStorage';
import { largerText } from '../utils/largerText';

const ThemeContext = createContext(null);
export function ThemeProvider({ children }) {
  const [mode, updateMode] = useState(() => Platform.OS === 'web' && document.documentElement.dataset.appearance === 'dark' ? 'dark' : 'light');
  // "Visual simples": shorter Início and Prontuário, larger and darker small text.
  const [simple, updateSimple] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      readTheme().then(value => { if (active) updateMode(value === 'dark' ? 'dark' : 'light'); }).catch(() => {}),
      readSimpleView().then(value => { if (active) updateSimple(value); }).catch(() => {})
    ]).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  const setMode = useCallback(async value => {
    if (!['light', 'dark'].includes(value)) throw new Error('Tema inválido');
    await writeTheme(value);
    updateMode(value);
  }, []);
  const setSimple = useCallback(async value => { await writeSimpleView(value); updateSimple(value); }, []);
  const colors = useMemo(() => {
    const base = mode === 'dark' ? darkColors : lightColors;
    return simple ? { ...base, textMuted: mode === 'dark' ? '#C2D1CD' : '#4F635D' } : base;
  }, [mode, simple]);
  useEffect(() => {
    if (Platform.OS === 'web') {
      document.documentElement.style.colorScheme = mode;
      document.documentElement.dataset.appearance = mode;
      document.documentElement.style.setProperty('--app-background', colors.background);
      document.documentElement.style.backgroundColor = colors.background;
      document.body.style.backgroundColor = colors.background;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.background);
      document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', mode);
    }
  }, [mode, colors]);
  const value = useMemo(() => ({ mode, isDark: mode === 'dark', setMode, simple, setSimple, colors }), [mode, setMode, simple, setSimple, colors]);
  return <ThemeContext.Provider value={value}><View style={{ flex: 1, backgroundColor: colors.background }}>{ready ? children : null}</View></ThemeContext.Provider>;
}
export function useAppTheme(createStyles) {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('ThemeProvider ausente');
  const styles = useMemo(() => {
    if (!createStyles) return undefined;
    const made = createStyles(theme.colors);
    return theme.simple ? largerText(made) : made;
  }, [createStyles, theme.colors, theme.simple]);
  return { ...theme, styles };
}
