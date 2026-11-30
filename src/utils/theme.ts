import type { ResolvedTheme, ThemePreference } from '../types/rover';

export const THEME_STORAGE_KEY = 'buscam_theme_pref';

const THEME_CYCLE: Record<ThemePreference, ThemePreference> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
};

const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'Otomatis',
  light: 'Siang',
  dark: 'Malam',
};

export function parseThemePreference(raw: string | null | undefined): ThemePreference {
  if (raw === 'light' || raw === 'dark' || raw === 'system') {
    return raw;
  }
  return 'system';
}

export function resolveTheme(pref: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (pref === 'system') {
    return systemPrefersDark ? 'dark' : 'light';
  }
  return pref;
}

export function cycleThemePreference(current: ThemePreference): ThemePreference {
  return THEME_CYCLE[current];
}

export function getThemeLabel(pref: ThemePreference): string {
  return THEME_LABELS[pref];
}
