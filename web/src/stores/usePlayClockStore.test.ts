/**
 * Deterministic unit tests for `usePlayClockStore` wall-clock delta math, pause folding,
 * background-tab jump resilience, and subscriber no-op suppression.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePlayClockStore } from './usePlayClockStore';

describe('usePlayClockStore (wall-clock delta timer)', () => {
  beforeEach(() => {
    usePlayClockStore.getState().reset(0);
  });

  it('resets and clamps negative or fractional initial seconds', () => {
    usePlayClockStore.getState().reset(45.9);
    expect(usePlayClockStore.getState()).toMatchObject({
      baseMs: 45_000,
      startedAtMs: null,
      displaySeconds: 45,
    });

    usePlayClockStore.getState().reset(-12);
    expect(usePlayClockStore.getState()).toMatchObject({
      baseMs: 0,
      startedAtMs: null,
      displaySeconds: 0,
    });
  });

  it('computes exact wall-clock deltas across throttled jumps and ignores duplicate start calls', () => {
    const store = usePlayClockStore.getState();

    store.reset(45);
    store.start(1_000);
    // Calling start() while already running must NOT reset `startedAtMs`.
    store.start(9_000);

    expect(store.syncNow(13_500)).toBe(57);
    expect(usePlayClockStore.getState().displaySeconds).toBe(57);

    // Pausing folds the 12.5s segment into `baseMs` (57.5s -> 57s) and freezes future syncs.
    expect(store.pause(13_500)).toBe(57);
    expect(usePlayClockStore.getState()).toMatchObject({
      baseMs: 57_500,
      startedAtMs: null,
      displaySeconds: 57,
    });

    expect(store.syncNow(99_000)).toBe(57);
    expect(usePlayClockStore.getState().displaySeconds).toBe(57);
  });

  it('accumulates across multiple start/pause cycles and suppresses redundant notifications', () => {
    const store = usePlayClockStore.getState();
    const listener = vi.fn();
    const unsubscribe = usePlayClockStore.subscribe(listener);

    store.start(1_000);
    listener.mockClear();

    // Same integer second (0.4s elapsed) must NOT notify React subscribers.
    expect(store.syncNow(1_400)).toBe(0);
    expect(listener).not.toHaveBeenCalled();

    // Crossing 1.0s boundary notifies once; repeating inside the same second stays silent.
    expect(store.syncNow(2_100)).toBe(1);
    expect(listener).toHaveBeenCalledTimes(1);

    expect(store.syncNow(2_900)).toBe(1);
    expect(listener).toHaveBeenCalledTimes(1);

    // Pause at 3.2s (+2.2s) then resume later for +4.1s -> total 6.3s -> 6s.
    expect(store.pause(3_200)).toBe(2);
    store.start(10_000);
    expect(store.pause(14_100)).toBe(6);

    unsubscribe();
  });

  it('preserves sub-second milliseconds across rapid pause/resume cycles without dropping time', () => {
    const store = usePlayClockStore.getState();

    // Five consecutive 800ms active segments must accumulate to 4.0s (not 0s).
    for (let i = 0; i < 5; i++) {
      const startAt = i * 2_000;
      store.start(startAt);
      store.pause(startAt + 800);
    }

    expect(usePlayClockStore.getState().displaySeconds).toBe(4);
    expect(store.syncNow(20_000)).toBe(4);
  });
});
