/**
 * Central route paths, lazy view chunk preloaders, and zero-flicker `startTransition` navigation.
 */

import { startTransition } from 'react';
import { useNavigate } from 'react-router';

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
