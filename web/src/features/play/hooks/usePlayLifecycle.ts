/**
 * Thin lifecycle coordinator binding `PlayView` mount/unmount, URL launch params,
 * wall-clock timer ticking, and browser tab hide/unload flushes to `usePlayStore`.
 */

import { useEffect, useEffectEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { parsePlaySearchParams, ROUTES } from '@/app/routes';
import type { EnginePort } from '@/services/engine';
import { usePlayClockStore, usePlayStore } from '@/stores';

interface UsePlayLifecycleOptions {
  engine: EnginePort;
  timerBlocked: boolean;
  onBeforeResetPopovers: () => void;
}

export function usePlayLifecycle({
  engine,
  timerBlocked,
  onBeforeResetPopovers,
}: UsePlayLifecycleOptions): void {
  const location = useLocation();
  const navigate = useNavigate();

  const status = usePlayStore((s) => s.status);
  const paused = usePlayStore((s) => s.paused);
  const loading = usePlayStore((s) => s.loading);

  const resetPopovers = useEffectEvent(onBeforeResetPopovers);

  // Consume URL search-param launch intents once per navigation (StrictMode-safe via location.key),
  // then strip query parameters via `replace: true` so refreshing `#/play` resumes cleanly.
  useEffect(() => {
    const intent = parsePlaySearchParams(location.search);
    const consumedExplicit = usePlayStore
      .getState()
      .consumeRouteLaunch(location.key, intent, engine);

    if (consumedExplicit) {
      resetPopovers();
    }

    if (location.search !== '') {
      void navigate(ROUTES.play, { replace: true });
    }
  }, [location.key, location.search, engine, navigate]);

  // Drive the wall-clock delta timer strictly while actively playing and unobstructed.
  useEffect(() => {
    const clock = usePlayClockStore.getState();

    if (status !== 'playing' || paused || loading || timerBlocked) {
      clock.pause();
      return;
    }

    clock.start();
    const timer = window.setInterval(() => {
      usePlayClockStore.getState().syncNow();
    }, 1000);

    return () => {
      window.clearInterval(timer);
      usePlayClockStore.getState().pause();
    };
  }, [status, paused, loading, timerBlocked]);

  // Flush the active session on tab hide/close and when PlayView unmounts on route leave.
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        usePlayStore.getState().flushSession();
      }
    };

    const handlePageHide = () => {
      usePlayStore.getState().flushSession();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      usePlayClockStore.getState().pause();
      usePlayStore.getState().flushSession();
    };
  }, []);
}
