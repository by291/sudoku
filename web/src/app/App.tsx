/**
 * Root NineGrid application coordinating multi-page navigation:
 * - `#/`                  -> Home Lobby (Daily Challenge, Resume, 5-Variant SVG Gallery, Academy Banner)
 * - `#/play`              -> Distraction-free Zen Play Screen
 * - `#/academy`           -> Techniques Academy Curriculum Hub
 * - `#/academy/:lessonId` -> Focused Single-Lesson Study & Drill Page
 */

import { useCallback, useEffect, useState } from 'react';
import { AcademyHubView, LessonDetailView } from '@/features/academy';
import { HomeView, type PlayLaunchIntent } from '@/features/home';
import { PlayView } from '@/features/play';
import type { EngineClient } from '@/services/engine';
import { useHashRoute } from './router';
import { TopNav, type ThemeMode } from './TopNav';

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
      <TopNav
        route={route}
        theme={theme}
        onNavigate={navigate}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
      />

      <main className="app-main">
        {route.page === 'home' && (
          <HomeView
            onLaunchPlay={handleLaunchPlay}
            onOpenAcademy={() => navigate({ page: 'academy' })}
          />
        )}

        {/* Keep PlayView mounted once entered so bouncing to Academy preserves live board edits & pauses timer */}
        {playMounted && (
          <div className={`tab-panel ${route.page === 'play' ? '' : 'is-hidden'}`}>
            <PlayView
              launchIntent={launchIntent}
              launchNonce={launchNonce}
              isActive={route.page === 'play'}
              onBackHome={() => navigate({ page: 'home' })}
              engine={engine}
            />
          </div>
        )}

        {route.page === 'academy' && (
          <AcademyHubView
            onBackHome={() => navigate({ page: 'home' })}
            onSelectLesson={(lessonId) => navigate({ page: 'lesson', lessonId })}
          />
        )}

        {route.page === 'lesson' && (
          <LessonDetailView
            lessonId={route.lessonId}
            onBackToHub={() => navigate({ page: 'academy' })}
            onNavigateLesson={(lessonId) => navigate({ page: 'lesson', lessonId })}
          />
        )}
      </main>
    </div>
  );
}
