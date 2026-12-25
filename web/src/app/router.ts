/**
 * Minimal hash-based router for NineGrid's multi-screen product flow.
 *
 * Routes:
 * - `#/`                  -> Full-screen Brand Home Main Menu
 * - `#/modes`             -> Dedicated 5-Variant & Difficulty Selector
 * - `#/play`              -> Distraction-free Zen Play Screen
 * - `#/academy`           -> Techniques Academy Curriculum Hub
 * - `#/academy/:lessonId` -> Vertically Centered Lesson Walkthrough & Drill
 * - `#/records`           -> Visual Personal Records & Mastery Ledger
 */

import { useCallback, useEffect, useState } from 'react';

export type AppRoute =
  | { page: 'home' }
  | { page: 'modes' }
  | { page: 'play' }
  | { page: 'academy' }
  | { page: 'lesson'; lessonId: string }
  | { page: 'records' };

/** Parses `window.location.hash` into a typed `AppRoute`. */
export function parseHashRoute(hash: string): AppRoute {
  const cleaned = hash.replace(/^#/, '') || '/';

  if (cleaned === '/modes' || cleaned.startsWith('/modes?')) {
    return { page: 'modes' };
  }
  if (cleaned === '/play' || cleaned.startsWith('/play?')) {
    return { page: 'play' };
  }
  if (cleaned === '/records' || cleaned.startsWith('/records?')) {
    return { page: 'records' };
  }
  if (cleaned === '/academy') {
    return { page: 'academy' };
  }
  if (cleaned.startsWith('/academy/')) {
    const lessonId = decodeURIComponent(cleaned.slice('/academy/'.length));
    if (lessonId) {
      return { page: 'lesson', lessonId };
    }
    return { page: 'academy' };
  }

  return { page: 'home' };
}

/** Formats an `AppRoute` into its canonical hash fragment. */
export function formatHashRoute(route: AppRoute): string {
  switch (route.page) {
    case 'home':
      return '#/';
    case 'modes':
      return '#/modes';
    case 'play':
      return '#/play';
    case 'records':
      return '#/records';
    case 'academy':
      return '#/academy';
    case 'lesson':
      return `#/academy/${encodeURIComponent(route.lessonId)}`;
  }
}

/** React hook keeping route state synchronized with `window.location.hash`. */
export function useHashRoute(): { route: AppRoute; navigate: (next: AppRoute) => void } {
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute(window.location.hash));

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
    };

    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    const targetHash = formatHashRoute(next);
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    setRoute(next);
    window.scrollTo?.(0, 0);
  }, []);

  return { route, navigate };
}
