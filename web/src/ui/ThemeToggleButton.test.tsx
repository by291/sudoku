/**
 * Regression tests for `ThemeToggleButton`'s View Transitions API circular reveal lifecycle.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeToggleButton, type ThemeMode } from './ThemeToggleButton';

describe('ThemeToggleButton View Transition cleanup', () => {
  const originalStartViewTransition = document.startViewTransition;
  const originalAnimate = document.documentElement.animate;

  afterEach(() => {
    document.startViewTransition = originalStartViewTransition;
    document.documentElement.animate = originalAnimate;
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.themeSwitching;
    delete document.documentElement.dataset.themeTransition;
  });

  it('cancels finished fill-both clipPath animations so repeated dark transitions keep their boundary', async () => {
    const cancelSpies: Array<ReturnType<typeof vi.fn>> = [];
    const finishResolvers: Array<() => void> = [];

    document.documentElement.animate = vi.fn(() => {
      const cancel = vi.fn();
      cancelSpies.push(cancel);
      return { cancel } as unknown as Animation;
    });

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

    let currentTheme: ThemeMode = 'light';
    const onToggle = vi.fn(() => {
      currentTheme = currentTheme === 'light' ? 'dark' : 'light';
    });

    const { rerender } = render(<ThemeToggleButton theme={currentTheme} onToggle={onToggle} />);

    // 1st click: Light -> Dark (expand on `::view-transition-new(root)`).
    fireEvent.click(screen.getByRole('button', { name: '切换深色主题' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(document.documentElement.dataset.themeTransition).toBe('expand');
    expect(cancelSpies).toHaveLength(1);

    await act(async () => {
      finishResolvers[0]();
      await Promise.resolve();
    });
    expect(cancelSpies[0]).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();

    // 2nd click: Dark -> Light (collapse on `::view-transition-old(root)`).
    rerender(<ThemeToggleButton theme={currentTheme} onToggle={onToggle} />);
    fireEvent.click(screen.getByRole('button', { name: '切换浅色主题' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(document.documentElement.dataset.themeTransition).toBe('shrink');
    expect(cancelSpies).toHaveLength(2);

    await act(async () => {
      finishResolvers[1]();
      await Promise.resolve();
    });

    // The collapsed `circle(0px)` animation on `::view-transition-old(root)` must be cancelled.
    expect(cancelSpies[1]).toHaveBeenCalledTimes(1);

    // 3rd click: Light -> Dark again (expand must run cleanly without a stale old-layer clip).
    rerender(<ThemeToggleButton theme={currentTheme} onToggle={onToggle} />);
    fireEvent.click(screen.getByRole('button', { name: '切换深色主题' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(document.documentElement.dataset.themeTransition).toBe('expand');
    expect(cancelSpies).toHaveLength(3);

    await act(async () => {
      finishResolvers[2]();
      await Promise.resolve();
    });
    expect(cancelSpies[2]).toHaveBeenCalledTimes(1);
  });
});
