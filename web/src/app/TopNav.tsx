/**
 * Top sticky navigation bar housing brand mark, Play / Academy tab switcher, and theme toggle.
 */

import { BookOpen, Grid3x3, Moon, Sun } from 'lucide-react';

export type AppTab = 'play' | 'academy';
export type ThemeMode = 'light' | 'dark';

interface TopNavProps {
  activeTab: AppTab;
  theme: ThemeMode;
  onSelectTab: (tab: AppTab) => void;
  onToggleTheme: () => void;
}

export function TopNav({ activeTab, theme, onSelectTab, onToggleTheme }: TopNavProps) {
  return (
    <header className="top-nav">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          墨
        </div>
        <div>
          <div className="brand-title">墨格数独</div>
          <div className="brand-sub">Rust WASM 多变体引擎 · 技巧学院</div>
        </div>
      </div>

      <nav className="nav-tabs" role="tablist" aria-label="主功能导航">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'play'}
          className={`nav-tab ${activeTab === 'play' ? 'is-active' : ''}`}
          onClick={() => onSelectTab('play')}
        >
          <Grid3x3 size={16} />
          开始做题
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'academy'}
          className={`nav-tab ${activeTab === 'academy' ? 'is-active' : ''}`}
          onClick={() => onSelectTab('academy')}
        >
          <BookOpen size={16} />
          技巧学院
        </button>
      </nav>

      <button
        type="button"
        className="icon-btn"
        aria-label={theme === 'light' ? '切换深色主题' : '切换浅色主题'}
        onClick={onToggleTheme}
      >
        {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
        <span>{theme === 'light' ? '护眼深色' : '暖纸浅色'}</span>
      </button>
    </header>
  );
}
