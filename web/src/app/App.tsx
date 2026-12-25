/**
 * Root NineGrid application coordinating the 6-screen Paper & Ink product flow:
 * - `#/`                  -> Full-bleed Home Main Menu (Left Menu + Right 2D-Rotated Board)
 * - `#/modes`             -> Dedicated 5-Variant & Difficulty Selector
 * - `#/play`              -> Distraction-free Zen Play Screen
 * - `#/academy`           -> Illustrated Techniques Academy Hub
 * - `#/academy/:lessonId` -> Centered Single-Lesson Walkthrough & Drill
 * - `#/records`           -> Visual Personal Records & Mastery Ledger
 */

import { useCallback, useEffect, useState } from 'react';
import { AcademyHubView, LessonDetailView } from '@/features/academy';
import { HomeView, type PlayLaunchIntent } from '@/features/home';
import { ModesView } from '@/features/modes';
import { PlayView } from '@/features/play';
import { RecordsView } from '@/features/records';
import type { EngineClient } from '@/services/engine';
import type { ThemeMode } from '@/shared/components/ThemeToggleButton';
import { useHashRoute } from './router';

const THEME_STORAGE_KEY = 'ninegrid_theme';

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
  const { route, navigate } = useHashRoute();
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [playMounted, setPlayMounted] = useState(route.page === 'play');
  const [launchIntent, setLaunchIntent] = useState<PlayLaunchIntent | null>(null);
  const [launchNonce, setLaunchNonce] = useState(0);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors.
    }
  }, [theme]);

  useEffect(() => {
    if (route.page === 'play' && !playMounted) {
      setPlayMounted(true);
    }
  }, [route.page, playMounted]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const handleLaunchPlay = useCallback(
    (intent: PlayLaunchIntent) => {
      setLaunchIntent(intent);
      setLaunchNonce((n) => n + 1);
      setPlayMounted(true);
      navigate({ page: 'play' });
    },
    [navigate],
  );

  return (
    <div className="app-shell">
      {route.page === 'home' && (
        <HomeView
          theme={theme}
          onToggleTheme={toggleTheme}
          onLaunchPlay={handleLaunchPlay}
          onOpenModes={() => navigate({ page: 'modes' })}
          onOpenAcademy={() => navigate({ page: 'academy' })}
          onOpenRecords={() => navigate({ page: 'records' })}
        />
      )}

      {route.page === 'modes' && (
        <ModesView
          theme={theme}
          onToggleTheme={toggleTheme}
          onBackHome={() => navigate({ page: 'home' })}
          onLaunchPlay={handleLaunchPlay}
        />
      )}

      {/* Keep PlayView mounted once entered so bouncing to Home/Academy preserves live edits & pauses timer */}
      {playMounted && (
        <div
          className={`tab-panel ${route.page === 'play' ? '' : 'is-hidden'}`}
          hidden={route.page !== 'play'}
        >
          <PlayView
            launchIntent={launchIntent}
            launchNonce={launchNonce}
            isActive={route.page === 'play'}
            theme={theme}
            onToggleTheme={toggleTheme}
            onBackHome={() => navigate({ page: 'home' })}
            engine={engine}
          />
        </div>
      )}

      {route.page === 'academy' && (
        <AcademyHubView
          theme={theme}
          onToggleTheme={toggleTheme}
          onBackHome={() => navigate({ page: 'home' })}
          onSelectLesson={(lessonId) => navigate({ page: 'lesson', lessonId })}
        />
      )}

      {route.page === 'lesson' && (
        <LessonDetailView
          lessonId={route.lessonId}
          theme={theme}
          onToggleTheme={toggleTheme}
          onBackToHub={() => navigate({ page: 'academy' })}
          onNavigateLesson={(lessonId) => navigate({ page: 'lesson', lessonId })}
        />
      )}

      {route.page === 'records' && (
        <RecordsView
          theme={theme}
          onToggleTheme={toggleTheme}
          onBackHome={() => navigate({ page: 'home' })}
          onOpenAcademy={() => navigate({ page: 'academy' })}
        />
      )}
    </div>
  );
}
