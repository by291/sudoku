/**
 * Isolated wall-clock delta timer store for Play Mode.
 *
 * Kept separate from `usePlayStore` so 1-second display updates re-render ONLY tiny clock
 * consumers (`<PlayClock />` and `<VictoryDialog />`) without touching the 9×9 board or
 * toolbar. Accumulates exact elapsed milliseconds (`baseMs`) so rapid pause/resume toggles
 * and temporary header popovers never drop sub-second time.
 */

import { create } from 'zustand';

export interface PlayClockState {
  /** Accumulated elapsed milliseconds from all completed running segments prior to `startedAtMs`. */
  baseMs: number;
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

function computeElapsedMs(baseMs: number, startedAtMs: number | null, nowMs: number): number {
  if (startedAtMs === null) {
    return baseMs;
  }

  return baseMs + Math.max(0, nowMs - startedAtMs);
}

export const usePlayClockStore = create<PlayClockState>((set, get) => ({
  baseMs: 0,
  startedAtMs: null,
  displaySeconds: 0,

  reset: (seconds = 0) => {
    const cleanSeconds = clampSeconds(seconds);

    set({
      baseMs: cleanSeconds * 1000,
      startedAtMs: null,
      displaySeconds: cleanSeconds,
    });
  },

  start: (nowMs = Date.now()) => {
    if (get().startedAtMs !== null) {
      return;
    }

    set({ startedAtMs: nowMs });
  },

  pause: (nowMs = Date.now()) => {
    const { baseMs, startedAtMs } = get();
    if (startedAtMs === null) {
      return Math.floor(baseMs / 1000);
    }

    const totalMs = computeElapsedMs(baseMs, startedAtMs, nowMs);
    const totalSeconds = Math.floor(totalMs / 1000);

    set({
      baseMs: totalMs,
      startedAtMs: null,
      displaySeconds: totalSeconds,
    });

    return totalSeconds;
  },

  syncNow: (nowMs = Date.now()) => {
    const { baseMs, startedAtMs, displaySeconds } = get();
    const totalSeconds = Math.floor(computeElapsedMs(baseMs, startedAtMs, nowMs) / 1000);

    // Avoid notifying React subscribers when the displayed whole second has not changed.
    if (totalSeconds !== displaySeconds) {
      set({ displaySeconds: totalSeconds });
    }

    return totalSeconds;
  },
}));
