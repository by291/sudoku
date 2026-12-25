/**
 * Root NineGrid application powered by `react-router` (`HashRouter`) and Zustand (`useAppStore`).
 *
 * Routes:
 * - `/`                  -> Full-bleed Home Main Menu
 * - `/modes`             -> Dedicated 5-Variant & Difficulty Selector
 * - `/play`              -> Distraction-free Zen Play Screen (kept mounted once entered)
 * - `/academy`           -> Illustrated Techniques Academy Hub
 * - `/academy/:lessonId` -> Centered Single-Lesson Walkthrough & Drill
 * - `/records`           -> Visual Personal Records & Mastery Ledger
 */

import { useCallback, useEffect, useState } from 'react';
import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router';
import { AcademyHubView, LessonDetailView } from '@/features/academy';
import { HomeView, type PlayLaunchIntent } from '@/features/home';
import { ModesView } from '@/features/modes';
import { PlayView } from '@/features/play';
import { RecordsView } from '@/features/records';
import type { EngineClient } from '@/services/engine';
import { useAppStore } from './store';

export interface AppProps {
  engine?: EngineClient;
}

function LessonRouteWrapper() {
  const { lessonId = '' } = useParams();
  const navigate = useNavigate();
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);

  return (
    <LessonDetailView
      key={lessonId}
      lessonId={lessonId}
      theme={theme}
      onToggleTheme={toggleTheme}
      onBackToHub={() => navigate('/academy')}
      onNavigateLesson={(id) => navigate(`/academy/${encodeURIComponent(id)}`)}
    />
  );
}

function AppShell({ engine }: AppProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);

  const isPlayRoute = location.pathname === '/play';
  const [playMounted, setPlayMounted] = useState(isPlayRoute);
  const [launchIntent, setLaunchIntent] = useState<PlayLaunchIntent | null>(null);
  const [launchNonce, setLaunchNonce] = useState(0);

  // Keep PlayView mounted once visited even when entered via direct hash navigation.
  if (isPlayRoute && !playMounted) {
    setPlayMounted(true);
  }

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (location.pathname) {
      window.scrollTo?.(0, 0);
    }
  }, [location.pathname]);

  const handleLaunchPlay = useCallback(
    (intent: PlayLaunchIntent) => {
      setLaunchIntent(intent);
      setLaunchNonce((n) => n + 1);
      setPlayMounted(true);
      navigate('/play');
    },
    [navigate],
  );

  return (
    <div className="app-shell">
      <Routes>
        <Route
          path="/"
          element={
            <HomeView
              theme={theme}
              onToggleTheme={toggleTheme}
              onLaunchPlay={handleLaunchPlay}
              onOpenModes={() => navigate('/modes')}
              onOpenAcademy={() => navigate('/academy')}
              onOpenRecords={() => navigate('/records')}
            />
          }
        />

        <Route
          path="/modes"
          element={
            <ModesView
              theme={theme}
              onToggleTheme={toggleTheme}
              onBackHome={() => navigate('/')}
              onLaunchPlay={handleLaunchPlay}
            />
          }
        />

        <Route path="/play" element={null} />

        <Route
          path="/academy"
          element={
            <AcademyHubView
              theme={theme}
              onToggleTheme={toggleTheme}
              onBackHome={() => navigate('/')}
              onSelectLesson={(lessonId) => navigate(`/academy/${encodeURIComponent(lessonId)}`)}
            />
          }
        />

        <Route path="/academy/:lessonId" element={<LessonRouteWrapper />} />

        <Route
          path="/records"
          element={
            <RecordsView
              theme={theme}
              onToggleTheme={toggleTheme}
              onBackHome={() => navigate('/')}
              onOpenAcademy={() => navigate('/academy')}
            />
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {/* Keep PlayView mounted once entered so bouncing to Home/Academy preserves live edits & pauses timer */}
      {playMounted && (
        <div className={`tab-panel ${isPlayRoute ? '' : 'is-hidden'}`} hidden={!isPlayRoute}>
          <PlayView
            launchIntent={launchIntent}
            launchNonce={launchNonce}
            isActive={isPlayRoute}
            theme={theme}
            onToggleTheme={toggleTheme}
            onBackHome={() => navigate('/')}
            engine={engine}
          />
        </div>
      )}
    </div>
  );
}

export function App({ engine }: AppProps) {
  return (
    <HashRouter>
      <AppShell engine={engine} />
    </HashRouter>
  );
}
