import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import type { ResolvedTheme, ThemePreference } from '../types/rover';
import { getThemeLabel } from '../utils/theme';

export interface ThemeToggleProps {
  readonly preference: ThemePreference;
  readonly resolvedTheme: ResolvedTheme;
  readonly onCycle: () => void;
  readonly compact?: boolean;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  preference,
  resolvedTheme,
  onCycle,
  compact = false,
}) => {
  const label = getThemeLabel(preference);

  const renderIcon = (): React.ReactNode => {
    if (preference === 'system') {
      return <Monitor className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />;
    }
    if (resolvedTheme === 'dark') {
      return <Moon className="w-3.5 h-3.5 text-[var(--text-primary)] shrink-0" />;
    }
    return <Sun className="w-3.5 h-3.5 text-[#D97706] shrink-0" />;
  };

  return (
    <button
      type="button"
      onClick={onCycle}
      title={`Tema: ${label}`}
      aria-label={`Ubah tema tampilan, saat ini ${label}`}
      className="min-h-[36px] px-3 py-1.5 rounded-md bg-[var(--btn-secondary-bg)] hover:bg-[var(--bg-surface-hover)] border border-[var(--btn-secondary-border)] text-[var(--btn-secondary-text)] font-mono text-xs tracking-[0.02em] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
    >
      {renderIcon()}
      <span className={compact ? 'hidden sm:inline' : ''}>{label}</span>
    </button>
  );
};
