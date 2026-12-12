import { createContext, useCallback, useContext, useEffect, useState } from 'react';

// Light, dark, or follow the device. The choice is remembered on this device only.
// index.html applies the saved theme before the page draws, so there's no white flash.
const STORAGE_KEY = 'nestmate-theme';
const ThemeContext = createContext({ preference: 'system', theme: 'light', setPreference: () => {}, toggle: () => {} });

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

function readPreference() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return ['light', 'dark', 'system'].includes(saved) ? saved : 'system';
  } catch {
    return 'system';
  }
}

function applyTheme(theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme; // native date pickers, selects and scrollbars follow too
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b111c' : '#18233A');
}

export function ThemeProvider({ children }) {
  const [preference, setPreferenceState] = useState(readPreference);
  const [systemDark, setSystemDark] = useState(() => darkQuery().matches);
  const theme = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;

  // Follow the device when it switches between light and dark (e.g. at sunset)
  useEffect(() => {
    const query = darkQuery();
    const onChange = (e) => setSystemDark(e.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => applyTheme(theme), [theme]);

  const setPreference = useCallback((value) => {
    setPreferenceState(value);
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      // Storage can be blocked (private mode); the theme still applies for this visit
    }
  }, []);

  const toggle = useCallback(() => setPreference(theme === 'dark' ? 'light' : 'dark'), [theme, setPreference]);

  return <ThemeContext.Provider value={{ preference, theme, setPreference, toggle }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
