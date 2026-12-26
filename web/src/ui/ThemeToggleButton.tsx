/**
 * Minimal circular Light/Dark Paper & Ink theme toggle button shared across all NineGrid screens.
 *
 * Reads the current theme from `usePreferencesStore` and delegates DOM + View Transition
 * orchestration to `toggleThemeWithTransition` in `@/lib/theme`.
 */

import { Moon, Sun } from 'lucide-react';
import { toggleThemeWithTransition } from '@/lib/theme';
import { usePreferencesStore } from '@/stores';
import { IconButton } from './IconButton';

export function ThemeToggleButton() {
  const theme = usePreferencesStore((s) => s.theme);
  const label = theme === 'light' ? '切换深色主题' : '切换浅色主题';

  return (
    <IconButton
      shape="round"
      size="md"
      tone="neutral"
      aria-label={label}
      title={label}
      onClick={(ev) => toggleThemeWithTransition(ev.currentTarget)}
    >
      {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
    </IconButton>
  );
}
