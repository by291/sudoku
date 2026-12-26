/**
 * Minimal circular Light/Dark Paper & Ink theme toggle button shared across all NineGrid screens.
 *
 * Uses the native View Transitions API to radiate a smooth GPU-composited circular reveal from
 * the button's center across the viewport, falling back to an instant atomic theme swap when
 * `startViewTransition` is unavailable or `prefers-reduced-motion: reduce` is active.
 */

import { flushSync } from 'react-dom';
import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '@/app/store';

export type { ThemeMode };

// Track the latest View Transition across mounted button instances so finished `fill: 'both'`
// animations are cancelled cleanly and rapid clicks never clobber an active transition's state.
let transitionSeq = 0;
let activeThemeAnimation: Animation | null = null;

interface ThemeToggleButtonProps {
  theme: ThemeMode;
  onToggle: () => void;
}

export function ThemeToggleButton({ theme, onToggle }: ThemeToggleButtonProps) {
  const label = theme === 'light' ? '切换深色主题' : '切换浅色主题';

  const handleClick = (ev: React.MouseEvent<HTMLButtonElement>) => {
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const startViewTransition = document.startViewTransition?.bind(document);

    if (!startViewTransition || prefersReducedMotion) {
      onToggle();
      return;
    }

    const rect = ev.currentTarget.getBoundingClientRect();
    const originX = rect.left + rect.width / 2;
    const originY = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(originX, window.innerWidth - originX),
      Math.max(originY, window.innerHeight - originY),
    );

    const root = document.documentElement;
    const nextTheme: ThemeMode = theme === 'light' ? 'dark' : 'light';
    const isExpandingToDark = nextTheme === 'dark';
    const seq = ++transitionSeq;

    // Clear any lingering `fill: 'both'` animation from a prior transition before capturing snapshots.
    activeThemeAnimation?.cancel();
    activeThemeAnimation = null;

    // Freeze hover transitions while capturing the snapshot so every pixel transitions in lockstep.
    root.dataset.themeSwitching = '';
    root.dataset.themeTransition = isExpandingToDark ? 'expand' : 'shrink';

    const transition = startViewTransition(() => {
      flushSync(() => {
        onToggle();
      });
      root.dataset.theme = nextTheme;
    });

    void transition.ready
      .then(() => {
        if (transitionSeq !== seq) {
          return;
        }

        const clipPath = [
          `circle(0px at ${originX}px ${originY}px)`,
          `circle(${endRadius}px at ${originX}px ${originY}px)`,
        ];

        activeThemeAnimation = root.animate(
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
      if (transitionSeq !== seq) {
        return;
      }

      // Cancel the `fill: 'both'` animation after teardown so a collapsed `circle(0px)` frame on
      // `::view-transition-old(root)` cannot clip the light snapshot during the next dark switch.
      activeThemeAnimation?.cancel();
      activeThemeAnimation = null;
      delete root.dataset.themeSwitching;
      delete root.dataset.themeTransition;
    });
  };

  return (
    <button
      type="button"
      className="round-icon-btn"
      aria-label={label}
      title={label}
      onClick={handleClick}
    >
      {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
    </button>
  );
}
