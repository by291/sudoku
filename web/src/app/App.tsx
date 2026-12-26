/**
 * Root NineGrid application powered by `react-router` (`HashRouter`) and Zustand stores.
 *
 * Route-level code splitting strategy (zero-flicker):
 * - `HomeView` is bundled eagerly so initial landing on `#/` renders immediately with zero suspense.
 * - Secondary screens (`Modes`, `Play`, `AcademyHub`, `LessonDetail`, `Archive`, `Records`) are
 *   lazy-loaded and warmed on menu hover/focus.
 * - `PlayView` stays mounted once entered so bouncing to Home/Academy/Archive preserves live
 *   edits and flushes elapsed time cleanly without losing board state.
 */

import { lazy, startTransition, Suspense, useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router';
import { clsx } from 'clsx';
import { HomeView } from '@/features/home';
import type { PlayLaunchIntent } from '@/lib/types';
import type { EnginePort } from '@/services/engine';
import { usePreferencesStore } from '@/stores';
import {
  ROUTES,
  preloadAcademyHubView,
  preloadArchiveView,
  preloadLessonDetailView,
  preloadModesView,
  preloadPlayView,
  preloadRecordsView,
  useSmoothNavigate,
} from './routes';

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
  engine?: EnginePort;
}

function LessonRouteWrapper() {
  const { lessonId = '' } = useParams();
  const navigateSmooth = useSmoothNavigate();

  return (
    <LessonDetailView
      key={lessonId}
      lessonId={lessonId}
      onBackToHub={() => navigateSmooth(ROUTES.academy)}
      onNavigateLesson={(id) => navigateSmooth(ROUTES.lesson(id))}
    />
  );
}

function AppShell({ engine }: AppProps) {
  const location = useLocation();
  const navigateSmooth = useSmoothNavigate();
  const theme = usePreferencesStore((s) => s.theme);

  const isPlayRoute = location.pathname === ROUTES.play;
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

  const handleLaunchPlay = (intent: PlayLaunchIntent) => {
    void preloadPlayView();
    startTransition(() => {
      setLaunchIntent(intent);
      setLaunchNonce((n) => n + 1);
      setPlayMounted(true);
      navigateSmooth(ROUTES.play);
    });
  };

  return (
    <div className="app-shell">
      <Suspense fallback={null}>
        <Routes>
          <Route path={ROUTES.home} element={<HomeView onLaunchPlay={handleLaunchPlay} />} />

          <Route
            path={ROUTES.modes}
            element={
              <ModesView
                onBackHome={() => navigateSmooth(ROUTES.home)}
                onLaunchPlay={handleLaunchPlay}
              />
            }
          />

          <Route path={ROUTES.play} element={null} />

          <Route
            path={ROUTES.academy}
            element={
              <AcademyHubView
                onBackHome={() => navigateSmooth(ROUTES.home)}
                onSelectLesson={(lessonId) => navigateSmooth(ROUTES.lesson(lessonId))}
              />
            }
          />

          <Route path="/academy/:lessonId" element={<LessonRouteWrapper />} />

          <Route
            path={ROUTES.archive}
            element={
              <ArchiveView
                onBackHome={() => navigateSmooth(ROUTES.home)}
                onLaunchPlay={handleLaunchPlay}
              />
            }
          />

          <Route
            path={ROUTES.records}
            element={
              <RecordsView
                onBackHome={() => navigateSmooth(ROUTES.home)}
                onOpenAcademy={() => navigateSmooth(ROUTES.academy)}
              />
            }
          />

          <Route path="*" element={<Navigate to={ROUTES.home} replace />} />
        </Routes>

        {/* Keep PlayView mounted once entered so bouncing to other routes preserves live edits */}
        {playMounted && (
          <div className={clsx('tab-panel', !isPlayRoute && 'is-hidden')} hidden={!isPlayRoute}>
            <PlayView
              launchIntent={launchIntent}
              launchNonce={launchNonce}
              isActive={isPlayRoute}
              onBackHome={() => navigateSmooth(ROUTES.home)}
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
