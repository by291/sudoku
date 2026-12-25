/**
 * Minimal NineGrid top navigation bar.
 *
 * Keeps chrome ultra-light so each page owns its focused contextual controls:
 * - Left: NineGrid geometric brand logo (returns to Home Lobby `#/`);
 * - Right: Techniques Academy shortcut + Light/Dark theme toggle.
 */

import { BookOpen, Moon, Sun } from 'lucide-react';
import { BrandLogo } from '@/shared/components/BrandLogo';
import type { AppRoute } from './router';

export type ThemeMode = 'light' | 'dark';

interface TopNavProps {
  route: AppRoute;
  theme: ThemeMode;
  onNavigate: (route: AppRoute) => void;
  onToggleTheme: () => void;
}

export function TopNav({ route, theme, onNavigate, onToggleTheme }: TopNavProps) {
  const isAcademy = route.page === 'academy' || route.page === 'lesson';

  return (
    <header className="top-nav">
      <div className="top-nav-inner">
        <div className="top-nav-left">
          <BrandLogo onClick={() => onNavigate({ page: 'home' })} />
        </div>

        <div className="top-nav-right">
          <button
            type="button"
            className={`nav-tab ${isAcademy ? 'is-active' : ''}`}
            onClick={() => onNavigate({ page: 'academy' })}
          >
            <BookOpen size={15} />
            技巧学院
          </button>

          <button
            type="button"
            className="icon-btn"
            aria-label={theme === 'light' ? '切换深色主题' : '切换浅色主题'}
            title={theme === 'light' ? '切换深色主题' : '切换浅色主题'}
            onClick={onToggleTheme}
          >
            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        </div>
      </div>
    </header>
  );
}
