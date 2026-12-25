/**
 * Minimal circular Light/Dark Paper & Ink theme toggle button shared across all NineGrid screens.
 */

import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '@/app/store';

export type { ThemeMode };

interface ThemeToggleButtonProps {
  theme: ThemeMode;
  onToggle: () => void;
}

export function ThemeToggleButton({ theme, onToggle }: ThemeToggleButtonProps) {
  const label = theme === 'light' ? '切换深色主题' : '切换浅色主题';

  return (
    <button
      type="button"
      className="round-icon-btn"
      aria-label={label}
      title={label}
      onClick={onToggle}
    >
      {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
    </button>
  );
}
