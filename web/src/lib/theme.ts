/**
 * Centralized DOM theme synchronization and GPU-composited View Transition controller.
 *
 * Single owner of `document.documentElement.dataset.theme`, `data-theme-switching`, and
 * `data-theme-transition` so `App.tsx`, `ThemeToggleButton`, and `usePreferencesStore` never
 * fight over competing DOM mutations.
 */

import { flushSync } from 'react-dom';
import type { ThemeMode } from '@/lib/types';
import { usePreferencesStore } from '@/stores';

// Track active View Transition and queued target theme so rapid double-clicks before an
// asynchronous `startViewTransition` callback runs never desynchronize store and DOM state.
let activeTransition: ViewTransition | null = null;
let pendingTheme: ThemeMode | null = null;
let pendingFrameId: number | null = null;
let isApplyingViaTransition = false;

/**
 * Applies `theme` atomically to `document.documentElement` while freezing CSS hover
 * transitions for one frame so surfaces and text flip in lockstep.
 */
export function applyThemeInstant(theme: ThemeMode): void {
  const root = document.documentElement;
  if (root.dataset.theme === theme) {
    return;
  }

  if (pendingFrameId !== null) {
    window.cancelAnimationFrame(pendingFrameId);
    pendingFrameId = null;
  }

  root.dataset.themeSwitching = '';
  root.dataset.theme = theme;
  void window.getComputedStyle(root).backgroundColor;

  pendingFrameId = window.requestAnimationFrame(() => {
    pendingFrameId = null;
    delete root.dataset.themeSwitching;
  });
}

/**
 * Synchronizes the initial persisted theme to `<html>` immediately and subscribes to
 * `usePreferencesStore` for external/programmatic theme changes.
 */
export function initThemeSync(): () => void {
  const initialTheme = usePreferencesStore.getState().theme;
  document.documentElement.dataset.theme = initialTheme;

  return usePreferencesStore.subscribe((state, prevState) => {
    if (state.theme === prevState.theme || isApplyingViaTransition) {
      return;
    }

    applyThemeInstant(state.theme);
  });
}

/**
 * Toggles Light/Dark theme with a circular View Transition radiating from `originEl`
 * (or viewport center if omitted), gracefully falling back to an instant atomic swap when
 * `startViewTransition` is unavailable or `prefers-reduced-motion: reduce` is active.
 */
export function toggleThemeWithTransition(originEl: HTMLElement | null): void {
  const store = usePreferencesStore.getState();
  const baseTheme: ThemeMode = pendingTheme ?? store.theme;
  const nextTheme: ThemeMode = baseTheme === 'light' ? 'dark' : 'light';
  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const startViewTransition = document.startViewTransition?.bind(document);

  if (!startViewTransition || prefersReducedMotion) {
    pendingTheme = null;
    isApplyingViaTransition = true;
    try {
      store.setTheme(nextTheme);
    } finally {
      isApplyingViaTransition = false;
    }
    applyThemeInstant(nextTheme);
    return;
  }

  pendingTheme = nextTheme;

  const rect = originEl?.getBoundingClientRect();
  const originX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const originY = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
  const endRadius = Math.hypot(
    Math.max(originX, window.innerWidth - originX),
    Math.max(originY, window.innerHeight - originY),
  );

  const root = document.documentElement;
  const isExpandingToDark = nextTheme === 'dark';

  // Freeze hover transitions while capturing snapshots so every pixel flips in lockstep.
  root.dataset.themeSwitching = '';
  root.dataset.themeTransition = isExpandingToDark ? 'expand' : 'shrink';

  const transition = startViewTransition(() => {
    isApplyingViaTransition = true;
    try {
      flushSync(() => {
        store.setTheme(nextTheme);
      });
    } finally {
      isApplyingViaTransition = false;
    }
    root.dataset.theme = nextTheme;
  });

  activeTransition = transition;
  let anim: Animation | null = null;

  void transition.ready
    .then(() => {
      if (activeTransition !== transition) {
        return;
      }

      const clipPath = [
        `circle(0px at ${originX}px ${originY}px)`,
        `circle(${endRadius}px at ${originX}px ${originY}px)`,
      ];

      anim = root.animate(
        {
          clipPath: isExpandingToDark ? clipPath : [...clipPath].toReversed(),
        },
        {
          duration: 420,
          fill: 'both',
          easing: isExpandingToDark
            ? 'cubic-bezier(0.22, 1, 0.36, 1)'
            : 'cubic-bezier(0.4, 0, 0.2, 1)',
          pseudoElement: isExpandingToDark
            ? '::view-transition-new(root)'
            : '::view-transition-old(root)',
        },
      );
    })
    .catch(() => {
      // Ignore aborted transitions when rapidly toggling theme.
    });

  void transition.finished.finally(() => {
    // Cancel the `fill: 'both'` animation after teardown so a collapsed `circle(0px)` frame on
    // `::view-transition-old(root)` cannot clip the light snapshot during the next dark switch.
    anim?.cancel();

    if (activeTransition === transition) {
      activeTransition = null;
      pendingTheme = null;
      delete root.dataset.themeSwitching;
      delete root.dataset.themeTransition;
    }
  });
}
