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

    // Freeze hover transitions while capturing the new-theme snapshot so every pixel transitions in lockstep.
    root.dataset.themeSwitching = '';

    const transition = startViewTransition(() => {
      flushSync(() => {
        onToggle();
      });
      root.dataset.theme = nextTheme;
    });

    void transition.ready
      .then(() => {
        root.animate(
          {
            clipPath: [
              `circle(0px at ${originX}px ${originY}px)`,
              `circle(${endRadius}px at ${originX}px ${originY}px)`,
            ],
          },
          {
            duration: 420,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        );
      })
      .catch(() => {
        // Ignore aborted transitions when rapidly toggling theme.
      });

    void transition.finished.finally(() => {
      delete root.dataset.themeSwitching;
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
