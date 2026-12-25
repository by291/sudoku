/**
 * Root application shell coordinating Play and Techniques Academy workspaces.
 *
 * Keeps `PlayView` mounted (toggling CSS visibility via `.is-hidden`) when visiting
 * `AcademyView` so active game state stays intact and the game timer automatically pauses.
 */

import { useEffect, useState } from 'react';
import { AcademyView } from '@/features/academy';
import { PlayView } from '@/features/play';
import type { EngineClient } from '@/services/engine';
import { TopNav, type AppTab, type ThemeMode } from './TopNav';

const THEME_STORAGE_KEY = 'moge_sudoku_theme';

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return 'light';
}

export interface AppProps {
  engine?: EngineClient;
}

export function App({ engine }: AppProps) {
  const [activeTab, setActiveTab] = useState<AppTab>('play');
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors.
    }
  }, [theme]);

  return (
    <div className="app-shell">
      <TopNav
        activeTab={activeTab}
        theme={theme}
        onSelectTab={setActiveTab}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
      />

      <main className="app-main">
        <div className={`tab-panel ${activeTab === 'play' ? '' : 'is-hidden'}`}>
          <PlayView isActiveTab={activeTab === 'play'} engine={engine} />
        </div>

        {activeTab === 'academy' && (
          <div className="tab-panel">
            <AcademyView />
          </div>
        )}
      </main>
    </div>
  );
}
