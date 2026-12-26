/**
 * Isolated wall-clock delta timer store for Play Mode.
 *
 * Kept separate from `usePlayStore` so 1-second display updates re-render ONLY tiny clock
 * consumers (`<PlayClock />` and `<VictoryDialog />`) without touching the 9×9 board or
 * toolbar. Using wall-clock deltas (`Date.now() - startedAtMs`) instead of counter ticks
 * ensures accuracy across background-tab throttling and rapid pause/resume toggles.
 */

import { create } from 'zustand';

export interface PlayClockState {
  /** Accumulated whole seconds from all completed running segments prior to `startedAtMs`. */
  baseSeconds: number;
  /** Wall-clock timestamp (`ms`) when the active running segment began, or `null` when paused. */
  startedAtMs: number | null;
  /** Reactive whole seconds rendered in `<PlayClock />` and `<VictoryDialog />`. */
  displaySeconds: number;
  reset: (seconds?: number) => void;
  start: (nowMs?: number) => void;
  pause: (nowMs?: number) => number;
  syncNow: (nowMs?: number) => number;
}

function clampSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) {
    return 0;
  }

  return Math.max(0, Math.floor(seconds));
}

function computeElapsed(baseSeconds: number, startedAtMs: number | null, nowMs: number): number {
  if (startedAtMs === null) {
    return baseSeconds;
  }

  const deltaSeconds = Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));

  return baseSeconds + deltaSeconds;
}

export const usePlayClockStore = create<PlayClockState>((set, get) => ({
  baseSeconds: 0,
  startedAtMs: null,
  displaySeconds: 0,

  reset: (seconds = 0) => {
    const clean = clampSeconds(seconds);

    set({
      baseSeconds: clean,
      startedAtMs: null,
      displaySeconds: clean,
    });
  },

  start: (nowMs = Date.now()) => {
    if (get().startedAtMs !== null) {
      return;
    }

    set({ startedAtMs: nowMs });
  },

  pause: (nowMs = Date.now()) => {
    const { baseSeconds, startedAtMs } = get();
    if (startedAtMs === null) {
      return baseSeconds;
    }

    const total = computeElapsed(baseSeconds, startedAtMs, nowMs);

    set({
      baseSeconds: total,
      startedAtMs: null,
      displaySeconds: total,
    });

    return total;
  },

  syncNow: (nowMs = Date.now()) => {
    const { baseSeconds, startedAtMs, displaySeconds } = get();
    const total = computeElapsed(baseSeconds, startedAtMs, nowMs);

    // Avoid notifying React subscribers when the displayed whole second has not changed.
    if (total !== displaySeconds) {
      set({ displaySeconds: total });
    }

    return total;
  },
}));
