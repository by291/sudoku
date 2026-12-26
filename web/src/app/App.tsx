/**
 * Root NineGrid application powered by `react-router` (`HashRouter`) and Zustand stores.
 *
 * Route-level code splitting strategy (zero-flicker):
 * - `HomeView` is bundled eagerly so initial landing on `#/` renders immediately with zero suspense.
 * - Secondary screens (`Modes`, `Play`, `AcademyHub`, `LessonDetail`, `Archive`, `Records`) are
 *   lazy-loaded and warmed on menu hover/focus.
 * - `PlayView` mounts and unmounts as a normal route because live board state and `zundo`
 *   undo/redo history persist inside `usePlayStore`.
 */

import { lazy, Suspense, useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router';
import { HomeView } from '@/features/home';
import type { EnginePort } from '@/services/engine';
import {
  ROUTES,
  preloadAcademyHubView,
  preloadArchiveView,
  preloadLessonDetailView,
  preloadModesView,
  preloadPlayView,
  preloadRecordsView,
  useLaunchPlay,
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
  const launchPlay = useLaunchPlay();

  useEffect(() => {
    if (location.pathname) {
      window.scrollTo?.(0, 0);
    }
  }, [location.pathname]);

  return (
    <div className="app-shell">
      <Suspense fallback={null}>
        <Routes>
          <Route path={ROUTES.home} element={<HomeView onLaunchPlay={launchPlay} />} />

          <Route
            path={ROUTES.modes}
            element={
              <ModesView onBackHome={() => navigateSmooth(ROUTES.home)} onLaunchPlay={launchPlay} />
            }
          />

          <Route path={ROUTES.play} element={<PlayView engine={engine} />} />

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
                onLaunchPlay={launchPlay}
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
