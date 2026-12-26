/**
 * Root NineGrid application powered by `react-router` (`HashRouter`) and Zustand (`useAppStore`).
 *
 * Route-level code splitting strategy (zero-flicker):
 * - `HomeView` is bundled eagerly so initial landing on `#/` renders immediately with zero suspense.
 * - Secondary screens (`Modes`, `Play`, `AcademyHub`, `LessonDetail`, `Records`) are lazy-loaded
 *   and warmed on menu hover/focus.
 * - Route transitions run inside React 19 `startTransition`, keeping the current screen painted
 *   until the destination chunk resolves so users never see a blank flash or loading flicker.
 */

import { lazy, startTransition, Suspense, useEffect, useState } from 'react';
import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router';
import { HomeView, type PlayLaunchIntent } from '@/features/home';
import type { EngineClient } from '@/services/engine';
import { useAppStore } from './store';

const preloadModesView = () => import('@/features/modes/ModesView');
const preloadPlayView = () => import('@/features/play/PlayView');
const preloadAcademyHubView = () => import('@/features/academy/AcademyHubView');
const preloadLessonDetailView = () => import('@/features/academy/LessonDetailView');
const preloadArchiveView = () => import('@/features/archive/ArchiveView');
const preloadRecordsView = () => import('@/features/records/RecordsView');

const ModesView = lazy(() => preloadModesView().then((m) => ({ default: m.ModesView })));
const PlayView = lazy(() => preloadPlayView().then((m) => ({ default: m.PlayView })));
const AcademyHubView = lazy(() =>
  preloadAcademyHubView().then((m) => ({ default: m.AcademyHubView })),
);
const LessonDetailView = lazy(() =>
  preloadLessonDetailView().then((m) => ({ default: m.LessonDetailView })),
);
const ArchiveView = lazy(() => preloadArchiveView().then((m) => ({ default: m.ArchiveView })));
const RecordsView = lazy(() => preloadRecordsView().then((m) => ({ default: m.RecordsView })));

export interface AppProps {
  engine?: EngineClient;
}

function LessonRouteWrapper() {
  const { lessonId = '' } = useParams();
  const navigate = useNavigate();
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);

  const navigateSmooth = (to: string) => {
    startTransition(() => {
      void navigate(to);
    });
  };

  return (
    <LessonDetailView
      key={lessonId}
      lessonId={lessonId}
      theme={theme}
      onToggleTheme={toggleTheme}
      onBackToHub={() => navigateSmooth('/academy')}
      onNavigateLesson={(id) => navigateSmooth(`/academy/${encodeURIComponent(id)}`)}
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
    const root = document.documentElement;
    if (root.dataset.theme === theme) {
      return;
    }

    // Freeze hover transitions for one frame so buttons and surfaces flip light/dark in lockstep.
    root.dataset.themeSwitching = '';
    root.dataset.theme = theme;
    void window.getComputedStyle(root).backgroundColor;

    const rafId = window.requestAnimationFrame(() => {
      delete root.dataset.themeSwitching;
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      delete root.dataset.themeSwitching;
    };
  }, [theme]);

  useEffect(() => {
    if (location.pathname) {
      window.scrollTo?.(0, 0);
    }
  }, [location.pathname]);

  const navigateSmooth = (to: string) => {
    startTransition(() => {
      void navigate(to);
    });
  };

  const handleLaunchPlay = (intent: PlayLaunchIntent) => {
    void preloadPlayView();
    startTransition(() => {
      setLaunchIntent(intent);
      setLaunchNonce((n) => n + 1);
      setPlayMounted(true);
      void navigate('/play');
    });
  };

  return (
    <div className="app-shell">
      <Suspense fallback={null}>
        <Routes>
          <Route
            path="/"
            element={
              <HomeView
                theme={theme}
                onToggleTheme={toggleTheme}
                onLaunchPlay={handleLaunchPlay}
                onOpenModes={() => navigateSmooth('/modes')}
                onOpenAcademy={() => navigateSmooth('/academy')}
                onOpenArchive={() => navigateSmooth('/archive')}
                onOpenRecords={() => navigateSmooth('/records')}
                onPrefetchModes={() => void preloadModesView()}
                onPrefetchPlay={() => void preloadPlayView()}
                onPrefetchAcademy={() => {
                  void preloadAcademyHubView();
                  void preloadLessonDetailView();
                }}
                onPrefetchArchive={() => void preloadArchiveView()}
                onPrefetchRecords={() => void preloadRecordsView()}
              />
            }
          />

          <Route
            path="/modes"
            element={
              <ModesView
                theme={theme}
                onToggleTheme={toggleTheme}
                onBackHome={() => navigateSmooth('/')}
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
                onBackHome={() => navigateSmooth('/')}
                onSelectLesson={(lessonId) =>
                  navigateSmooth(`/academy/${encodeURIComponent(lessonId)}`)
                }
              />
            }
          />

          <Route path="/academy/:lessonId" element={<LessonRouteWrapper />} />

          <Route
            path="/archive"
            element={
              <ArchiveView
                theme={theme}
                onToggleTheme={toggleTheme}
                onBackHome={() => navigateSmooth('/')}
                onLaunchPlay={handleLaunchPlay}
              />
            }
          />

          <Route
            path="/records"
            element={
              <RecordsView
                theme={theme}
                onToggleTheme={toggleTheme}
                onBackHome={() => navigateSmooth('/')}
                onOpenAcademy={() => navigateSmooth('/academy')}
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
              onBackHome={() => navigateSmooth('/')}
              engine={engine}
            />
          </div>
        )}
      </Suspense>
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
