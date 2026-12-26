/**
 * Central route paths, lazy view chunk preloaders, typed Play URL search-param codecs,
 * and zero-flicker `startTransition` navigation hooks.
 */

import { startTransition } from 'react';
import { useNavigate } from 'react-router';
import { DifficultySchema, VariantKindSchema } from '@/lib/schemas';
import type { PlayLaunchIntent } from '@/lib/types';

export const ROUTES = {
  home: '/',
  modes: '/modes',
  play: '/play',
  academy: '/academy',
  archive: '/archive',
  records: '/records',
  lesson: (lessonId: string) => `/academy/${encodeURIComponent(lessonId)}`,
} as const;

export const preloadModesView = () => import('@/features/modes/ModesView');
export const preloadPlayView = () => import('@/features/play/PlayView');
export const preloadAcademyHubView = () => import('@/features/academy/AcademyHubView');
export const preloadLessonDetailView = () => import('@/features/academy/LessonDetailView');
export const preloadArchiveView = () => import('@/features/archive/ArchiveView');
export const preloadRecordsView = () => import('@/features/records/RecordsView');

export function preloadAcademyViews(): void {
  void preloadAcademyHubView();
  void preloadLessonDetailView();
}

/**
 * Serializes a `PlayLaunchIntent` into a canonical `/play?...` route string so Play
 * launches flow through React Router instead of prop-drilled state on `AppShell`.
 */
export function buildPlayRoute(intent: PlayLaunchIntent): string {
  const params = new URLSearchParams();
  params.set('variant', intent.variant);
  params.set('difficulty', intent.difficulty);
  params.set('mode', intent.resumeSaved ? 'resume' : 'new');

  if (intent.seed !== undefined && Number.isSafeInteger(intent.seed) && intent.seed > 0) {
    params.set('seed', String(intent.seed));
  }

  if (intent.isDaily) {
    params.set('daily', '1');
  }

  return `${ROUTES.play}?${params.toString()}`;
}

/**
 * Parses and strictly validates `/play` URL search parameters into a `PlayLaunchIntent`.
 *
 * Returns `null` for empty or malformed variant/difficulty query strings so direct `#/play`
 * refreshes and invalid links fall back safely to restoring the active session.
 */
export function parsePlaySearchParams(search: string): PlayLaunchIntent | null {
  if (!search || search === '?') {
    return null;
  }

  const params = new URLSearchParams(search);
  const variantResult = VariantKindSchema.safeParse(params.get('variant'));
  const difficultyResult = DifficultySchema.safeParse(params.get('difficulty'));

  if (!variantResult.success || !difficultyResult.success) {
    return null;
  }

  const rawSeed = params.get('seed');
  let validSeed: number | undefined;

  if (rawSeed !== null && /^\d+$/.test(rawSeed)) {
    const parsedSeed = Number(rawSeed);
    if (Number.isSafeInteger(parsedSeed) && parsedSeed > 0) {
      validSeed = parsedSeed;
    }
  }

  const isDaily = params.get('daily') === '1';
  const resumeSaved = params.get('mode') === 'resume';

  return {
    variant: variantResult.data,
    difficulty: difficultyResult.data,
    resumeSaved,
    ...(validSeed !== undefined ? { seed: validSeed } : {}),
    ...(isDaily ? { isDaily: true } : {}),
  };
}

/**
 * Returns a navigation callback wrapped in React 19 `startTransition` so lazy route chunks
 * resolve while the previous screen stays painted (zero blank-screen flicker).
 */
export function useSmoothNavigate(): (to: string) => void {
  const navigate = useNavigate();

  return (to: string) => {
    startTransition(() => {
      void navigate(to);
    });
  };
}

/**
 * Returns a navigation callback that preloads the Play chunk and routes to `/play?...`
 * with the serialized launch intent.
 */
export function useLaunchPlay(): (intent: PlayLaunchIntent) => void {
  const navigateSmooth = useSmoothNavigate();

  return (intent: PlayLaunchIntent) => {
    void preloadPlayView();
    navigateSmooth(buildPlayRoute(intent));
  };
}
