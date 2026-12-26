/**
 * Unit tests for centralized DOM theme synchronization (`lib/theme.ts`), reduced-motion
 * fallback, and View Transitions API concurrency cleanup.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePreferencesStore } from '@/stores';
import { initThemeSync, toggleThemeWithTransition } from './theme';

describe('theme DOM synchronization and View Transition controller', () => {
  const originalStartViewTransition = document.startViewTransition;
  const originalAnimate = document.documentElement.animate;
  const originalMatchMedia = window.matchMedia;
  const originalRaf = window.requestAnimationFrame;

  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().reset();
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.themeSwitching;
    delete document.documentElement.dataset.themeTransition;
  });

  afterEach(() => {
    document.startViewTransition = originalStartViewTransition;
    document.documentElement.animate = originalAnimate;
    window.matchMedia = originalMatchMedia;
    window.requestAnimationFrame = originalRaf;
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.themeSwitching;
    delete document.documentElement.dataset.themeTransition;
  });

  it('hydrates document theme immediately and reacts to external preference updates', () => {
    usePreferencesStore.getState().setTheme('dark');

    const unsubscribe = initThemeSync();
    expect(document.documentElement.dataset.theme).toBe('dark');

    usePreferencesStore.getState().setTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');

    unsubscribe();
  });

  it('skips View Transitions under prefers-reduced-motion and cleans up switching attributes', () => {
    const startViewTransitionSpy = vi.fn();
    document.startViewTransition = startViewTransitionSpy;

    const pendingFrames: FrameRequestCallback[] = [];
    window.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      pendingFrames.push(cb);
      return pendingFrames.length;
    });

    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as typeof window.matchMedia;

    const btn = document.createElement('button');
    toggleThemeWithTransition(btn);

    expect(startViewTransitionSpy).not.toHaveBeenCalled();
    expect(usePreferencesStore.getState().theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();

    // Flush the single-frame transition freeze and verify no attribute remains stuck.
    for (const frame of pendingFrames) {
      frame(0);
    }
    expect(document.documentElement.dataset.themeSwitching).toBeUndefined();
  });

  it('prevents an aborted earlier transition from clearing attributes owned by a newer click', async () => {
    const finishResolvers: Array<() => void> = [];

    document.documentElement.animate = vi.fn(() => ({ cancel: vi.fn() }) as unknown as Animation);
    document.startViewTransition = vi.fn((cb?: () => void) => {
      cb?.();
      let resolveFinished!: () => void;
      const finished = new Promise<void>((resolve) => {
        resolveFinished = resolve;
      });
      finishResolvers.push(resolveFinished);

      return {
        ready: Promise.resolve(),
        finished,
        updateCallbackDone: Promise.resolve(),
        skipTransition: vi.fn(),
        types: new Set<string>(),
      } as unknown as ViewTransition;
    });

    const btn = document.createElement('button');

    // Trigger Light -> Dark, then immediately supersede with Dark -> Light.
    toggleThemeWithTransition(btn);
    expect(document.documentElement.dataset.themeTransition).toBe('expand');

    toggleThemeWithTransition(btn);
    expect(document.documentElement.dataset.themeTransition).toBe('shrink');

    // Settling the first (aborted) transition must NOT clear the second transition's attributes.
    finishResolvers[0]();
    await Promise.resolve();
    expect(document.documentElement.dataset.themeTransition).toBe('shrink');

    // Settling the second (active) transition clears all transition attributes cleanly.
    finishResolvers[1]();
    await Promise.resolve();
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();
    expect(document.documentElement.dataset.themeSwitching).toBeUndefined();
  });

  it('keeps store and DOM data-theme synchronized when startViewTransition invokes callbacks asynchronously on rapid double-click', async () => {
    const queuedCallbacks: Array<() => void> = [];
    const finishResolvers: Array<() => void> = [];

    document.documentElement.animate = vi.fn(() => ({ cancel: vi.fn() }) as unknown as Animation);
    document.startViewTransition = vi.fn((cb?: () => void) => {
      if (cb) {
        queuedCallbacks.push(cb);
      }

      let resolveFinished!: () => void;
      const finished = new Promise<void>((resolve) => {
        resolveFinished = resolve;
      });
      finishResolvers.push(resolveFinished);

      return {
        ready: Promise.resolve(),
        finished,
        updateCallbackDone: Promise.resolve(),
        skipTransition: vi.fn(),
        types: new Set<string>(),
      } as unknown as ViewTransition;
    });

    const btn = document.createElement('button');

    // Rapidly double-click BEFORE the browser executes the first async update callback.
    toggleThemeWithTransition(btn);
    toggleThemeWithTransition(btn);

    expect(queuedCallbacks).toHaveLength(2);
    queuedCallbacks[0]();
    queuedCallbacks[1]();

    expect(usePreferencesStore.getState().theme).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');

    finishResolvers[0]();
    finishResolvers[1]();
    await Promise.resolve();
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();
    expect(document.documentElement.dataset.themeSwitching).toBeUndefined();
  });
});
