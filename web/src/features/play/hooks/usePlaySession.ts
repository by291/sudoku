/**
 * Core Play session lifecycle hook coordinating puzzle generation, request cancellation,
 * debounced Zustand session persistence, an isolated 1-second timer channel, reactive bookmarks,
 * and logical hints.
 *
 * Performance & persistence discipline:
 * - No `try/finally` blocks so `babel-plugin-react-compiler` compiles this hook cleanly;
 * - Keeps the 1-second ticking clock in a lightweight external store (`clock`) subscribed only
 *   by the tiny `<PlayClock>` leaf, so ticks never re-render `PlayView`, `ControlPanel`, or popovers;
 * - Saves immediately on new puzzle load, pause, victory, route exit, and `pagehide` /
 *   `visibilitychange`, while debouncing rapid board edits (`450ms`) to avoid synchronous
 *   `localStorage` `JSON.stringify` stalls on every keystroke.
 */

import { useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import { todayDateString } from '@/lib/date';
import type { Difficulty, PlayLaunchIntent, VariantKind } from '@/lib/types';
import { sharedEngineClient, type EnginePort } from '@/services/engine';
import { isBookmarkedRef, selectDailySession, useRecordsStore, useSessionStore } from '@/stores';
import { createInitialGameState, gameReducer } from '../model/gameState';

/** Lightweight external clock store subscribed exclusively by `<PlayClock>` to isolate 1s ticks. */
export interface PlayClockStore {
  getSeconds: () => number;
  subscribe: (listener: () => void) => () => void;
}

interface MutablePlayClock extends PlayClockStore {
  setSeconds: (next: number) => void;
  tick: () => void;
}

function createPlayClock(): MutablePlayClock {
  let seconds = 0;
  const listeners = new Set<() => void>();

  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  return {
    getSeconds: () => seconds,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setSeconds: (next) => {
      const clamped = Math.max(0, Math.floor(next));
      if (seconds !== clamped) {
        seconds = clamped;
        notify();
      }
    },
    tick: () => {
      seconds += 1;
      notify();
    },
  };
}

interface UsePlaySessionOptions {
  launchIntent: PlayLaunchIntent | null;
  launchNonce: number;
  isActive: boolean;
  timerBlocked: boolean;
  onBeforeResetPopovers: () => void;
  engine?: EnginePort;
}

export function usePlaySession({
  launchIntent,
  launchNonce,
  isActive,
  timerBlocked,
  onBeforeResetPopovers,
  engine = sharedEngineClient,
}: UsePlaySessionOptions) {
  const [variant, setVariant] = useState<VariantKind>(launchIntent?.variant ?? 'Classic');
  const [difficulty, setDifficulty] = useState<Difficulty>(launchIntent?.difficulty ?? 'Easy');
  const [state, dispatch] = useReducer(gameReducer, undefined, createInitialGameState);
  const [loading, setLoading] = useState(true);
  const [hintLoading, setHintLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [clock] = useState<MutablePlayClock>(createPlayClock);

  const reqSeqRef = useRef(0);
  const hintSeqRef = useRef(0);
  const prefetchTimerRef = useRef<number | null>(null);
  const saveDebounceTimerRef = useRef<number | null>(null);
  const skipNextEditSaveRef = useRef(false);
  const saveImmediatelyNextRef = useRef(false);
  const recordedWinKeyRef = useRef<string | null>(null);
  const dailyDateRef = useRef<string | null>(null);
  const lastLaunchNonceRef = useRef(-1);
  const wasActiveRef = useRef(isActive);

  // Keep ref to the latest state so async hint guards and blur/pagehide flushes never read stale values.
  const latestStateRef = useRef(state);

  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  const clearSaveTimer = () => {
    if (saveDebounceTimerRef.current !== null) {
      window.clearTimeout(saveDebounceTimerRef.current);
      saveDebounceTimerRef.current = null;
    }
  };

  const clearPrefetchTimer = () => {
    if (prefetchTimerRef.current !== null) {
      window.clearTimeout(prefetchTimerRef.current);
      prefetchTimerRef.current = null;
    }
  };

  const persistSessionSnapshot = (
    cur: Pick<typeof state, 'puzzle' | 'values' | 'notes' | 'mistakes' | 'hintsUsed' | 'isDaily'>,
  ) => {
    if (!cur.puzzle) {
      return;
    }

    const payload = {
      puzzle: cur.puzzle,
      values: cur.values,
      notes: cur.notes,
      elapsedSeconds: clock.getSeconds(),
      mistakes: cur.mistakes,
      hintsUsed: cur.hintsUsed,
    };

    const sessionStore = useSessionStore.getState();
    if (cur.isDaily) {
      sessionStore.saveDailySession(dailyDateRef.current ?? todayDateString(), payload);
    } else {
      sessionStore.saveNormalSession(payload);
    }
  };

  const flushActiveSession = useEffectEvent(() => {
    clearSaveTimer();
    const cur = latestStateRef.current;
    if (!cur.puzzle || cur.status !== 'playing') {
      return;
    }

    persistSessionSnapshot(cur);
  });

  useEffect(() => {
    return () => {
      if (prefetchTimerRef.current !== null) {
        window.clearTimeout(prefetchTimerRef.current);
        prefetchTimerRef.current = null;
      }
      if (saveDebounceTimerRef.current !== null) {
        window.clearTimeout(saveDebounceTimerRef.current);
        saveDebounceTimerRef.current = null;
      }
    };
  }, []);

  const schedulePrefetch = (
    targetVariant: VariantKind,
    targetDifficulty: Difficulty,
    delayMs: number,
  ) => {
    clearPrefetchTimer();
    prefetchTimerRef.current = window.setTimeout(() => {
      prefetchTimerRef.current = null;
      engine.prefetch(targetVariant, targetDifficulty);
    }, delayMs);
  };

  const startNewGame = async (
    targetVariant: VariantKind,
    targetDifficulty: Difficulty,
    opts?: { seed?: number; isDaily?: boolean },
  ) => {
    clearPrefetchTimer();
    clearSaveTimer();
    onBeforeResetPopovers();

    const seq = ++reqSeqRef.current;
    hintSeqRef.current++;
    recordedWinKeyRef.current = null;
    // Pin the originating calendar date at launch so midnight rollover never re-dates a daily run.
    dailyDateRef.current = opts?.isDaily ? todayDateString() : null;
    setLoading(true);
    setHintLoading(false);
    setErrorMsg(null);

    try {
      const puzzle = await engine.generatePuzzle(targetVariant, targetDifficulty, opts?.seed);
      if (reqSeqRef.current !== seq) {
        return;
      }

      clock.setSeconds(0);
      skipNextEditSaveRef.current = false;
      saveImmediatelyNextRef.current = true;
      dispatch({ type: 'LOAD_PUZZLE', puzzle, isDaily: opts?.isDaily });
      setLoading(false);

      if (!opts?.isDaily && opts?.seed === undefined) {
        schedulePrefetch(targetVariant, targetDifficulty, 600);
      }
    } catch (err) {
      if (reqSeqRef.current !== seq) {
        return;
      }

      const message = err instanceof Error ? err.message : String(err);
      if (!/cancelled/i.test(message)) {
        setErrorMsg(`题目生成失败：${message}`);
        setLoading(false);
      }
    }
  };

  const loadOrStartVariant = (
    targetVariant: VariantKind,
    targetDifficulty: Difficulty,
    opts?: { forceNew?: boolean; seed?: number; isDaily?: boolean },
  ) => {
    clearPrefetchTimer();
    clearSaveTimer();
    onBeforeResetPopovers();
    setVariant(targetVariant);
    setDifficulty(targetDifficulty);

    const sessionStore = useSessionStore.getState();

    if (!opts?.forceNew) {
      const savedDaily = opts?.isDaily
        ? selectDailySession(sessionStore.daily, todayDateString())
        : null;
      const saved = opts?.isDaily
        ? savedDaily
        : opts?.seed === undefined
          ? (sessionStore.byVariant[targetVariant] ?? null)
          : null;

      const matchesLaunchTarget =
        saved !== null &&
        saved.puzzle.variant === targetVariant &&
        saved.puzzle.difficulty === targetDifficulty &&
        (opts?.seed === undefined || saved.puzzle.seed === opts.seed);

      if (matchesLaunchTarget) {
        reqSeqRef.current++;
        hintSeqRef.current++;
        recordedWinKeyRef.current = null;
        dailyDateRef.current = savedDaily ? savedDaily.date : null;
        engine.cancelPendingGeneration();

        clock.setSeconds(saved.elapsedSeconds);
        // Avoid redundant synchronous localStorage rewrite immediately after restoring the exact saved board.
        skipNextEditSaveRef.current = true;
        saveImmediatelyNextRef.current = false;

        dispatch({
          type: 'RESTORE_SESSION',
          puzzle: saved.puzzle,
          values: saved.values,
          notes: saved.notes,
          mistakes: saved.mistakes,
          hintsUsed: saved.hintsUsed,
          isDaily: Boolean(opts?.isDaily),
        });
        setLoading(false);
        setHintLoading(false);
        setErrorMsg(null);

        if (!opts?.isDaily) {
          schedulePrefetch(targetVariant, targetDifficulty, 800);
        }
        return;
      }
    }

    // Archive any progressed normal session being overwritten by a brand-new or seeded launch.
    if (!opts?.isDaily) {
      const overwritten = sessionStore.byVariant[targetVariant];
      if (overwritten) {
        useRecordsStore
          .getState()
          .recordAbandonedGame(overwritten.puzzle.variant, overwritten.puzzle.difficulty, {
            seed: overwritten.puzzle.seed,
            seconds: overwritten.elapsedSeconds,
            mistakes: overwritten.mistakes,
            hintsUsed: overwritten.hintsUsed,
            givens: overwritten.puzzle.givens,
            values: overwritten.values,
            notes: overwritten.notes,
            isDaily: false,
          });
        sessionStore.clearVariantSession(targetVariant);
      }
    }

    void startNewGame(targetVariant, targetDifficulty, {
      seed: opts?.seed,
      isDaily: opts?.isDaily,
    });
  };

  const handleLaunchIntent = useEffectEvent((intent: PlayLaunchIntent | null) => {
    const targetVariant = intent?.variant ?? 'Classic';
    const targetDifficulty = intent?.difficulty ?? 'Easy';
    const forceNew = intent ? !intent.resumeSaved : false;

    loadOrStartVariant(targetVariant, targetDifficulty, {
      forceNew,
      seed: intent?.seed,
      isDaily: intent?.isDaily,
    });
  });

  useEffect(() => {
    if (lastLaunchNonceRef.current === launchNonce) {
      return;
    }

    lastLaunchNonceRef.current = launchNonce;
    handleLaunchIntent(launchIntent);
  }, [launchIntent, launchNonce]);

  // Isolated 1-second game clock: notifies only `<PlayClock>` without re-rendering PlayView.
  useEffect(() => {
    if (!isActive || state.status !== 'playing' || state.paused || loading || timerBlocked) {
      return;
    }

    const timer = window.setInterval(() => {
      clock.tick();
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isActive, state.status, state.paused, loading, timerBlocked, clock]);

  // Persist session on meaningful board/game edits (debounced) and handle victory settlement immediately.
  useEffect(() => {
    if (!state.puzzle) {
      return;
    }

    if (state.status === 'playing') {
      if (skipNextEditSaveRef.current) {
        skipNextEditSaveRef.current = false;
        return;
      }

      if (saveImmediatelyNextRef.current) {
        saveImmediatelyNextRef.current = false;
        if (saveDebounceTimerRef.current !== null) {
          window.clearTimeout(saveDebounceTimerRef.current);
          saveDebounceTimerRef.current = null;
        }
        const payload = {
          puzzle: state.puzzle,
          values: state.values,
          notes: state.notes,
          elapsedSeconds: clock.getSeconds(),
          mistakes: state.mistakes,
          hintsUsed: state.hintsUsed,
        };
        const sessionStore = useSessionStore.getState();
        if (state.isDaily) {
          sessionStore.saveDailySession(dailyDateRef.current ?? todayDateString(), payload);
        } else {
          sessionStore.saveNormalSession(payload);
        }
        return;
      }

      if (saveDebounceTimerRef.current !== null) {
        window.clearTimeout(saveDebounceTimerRef.current);
        saveDebounceTimerRef.current = null;
      }
      saveDebounceTimerRef.current = window.setTimeout(() => {
        saveDebounceTimerRef.current = null;
        const cur = latestStateRef.current;
        if (!cur.puzzle || cur.status !== 'playing') {
          return;
        }

        const payload = {
          puzzle: cur.puzzle,
          values: cur.values,
          notes: cur.notes,
          elapsedSeconds: clock.getSeconds(),
          mistakes: cur.mistakes,
          hintsUsed: cur.hintsUsed,
        };
        const sessionStore = useSessionStore.getState();
        if (cur.isDaily) {
          sessionStore.saveDailySession(dailyDateRef.current ?? todayDateString(), payload);
        } else {
          sessionStore.saveNormalSession(payload);
        }
      }, 450);
    } else if (state.status === 'won') {
      if (saveDebounceTimerRef.current !== null) {
        window.clearTimeout(saveDebounceTimerRef.current);
        saveDebounceTimerRef.current = null;
      }
      const winKey = `${state.puzzle.variant}:${state.puzzle.difficulty}:${state.puzzle.seed}`;
      if (recordedWinKeyRef.current !== winKey) {
        recordedWinKeyRef.current = winKey;

        const sessionStore = useSessionStore.getState();
        if (state.isDaily) {
          sessionStore.clearDailySession();
        } else {
          sessionStore.clearVariantSession(state.puzzle.variant);
        }

        useRecordsStore
          .getState()
          .recordCompletion(state.puzzle.variant, state.puzzle.difficulty, clock.getSeconds(), {
            seed: state.puzzle.seed,
            mistakes: state.mistakes,
            hintsUsed: state.hintsUsed,
            isDaily: state.isDaily,
            dateStr: state.isDaily
              ? (dailyDateRef.current ?? todayDateString())
              : todayDateString(),
          });
      }
    }
  }, [
    state.puzzle,
    state.values,
    state.notes,
    state.mistakes,
    state.hintsUsed,
    state.status,
    state.isDaily,
    clock,
  ]);

  // Flush the latest elapsed time whenever pausing, leaving PlayView, or hiding/closing the tab.
  useEffect(() => {
    if (state.paused) {
      flushActiveSession();
    }
  }, [state.paused]);

  useEffect(() => {
    if (wasActiveRef.current && !isActive) {
      flushActiveSession();
    }
    wasActiveRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushActiveSession();
      }
    };
    const handlePageHide = () => {
      flushActiveSession();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

  const requestHint = async () => {
    if (!state.puzzle || state.status !== 'playing' || loading || state.paused || hintLoading) {
      return;
    }

    // Clicking Hint (or pressing H) again while a hint is visible dismisses it cleanly.
    if (state.activeHint) {
      dispatch({ type: 'CLEAR_HINT' });
      return;
    }

    const hintSeq = ++hintSeqRef.current;
    const reqSeq = reqSeqRef.current;
    const expectedValues = state.values;

    setHintLoading(true);

    // Avoid `try/finally` so React Compiler compiles this hook without bailing out.
    try {
      const hint = await engine.getHint(state.puzzle, expectedValues);
      if (
        hintSeqRef.current === hintSeq &&
        reqSeqRef.current === reqSeq &&
        latestStateRef.current.values === expectedValues
      ) {
        dispatch({ type: 'SET_HINT', detail: hint.detail });
      }
    } catch {
      // Ignore superseded or cancelled hint calls.
    }

    if (hintSeqRef.current === hintSeq) {
      setHintLoading(false);
    }
  };

  const confirmNewGame = () => {
    const displayedVariant = state.puzzle?.variant ?? variant;
    const displayedDifficulty = state.puzzle?.difficulty ?? difficulty;

    if (state.puzzle && state.status === 'playing') {
      useRecordsStore
        .getState()
        .recordAbandonedGame(state.puzzle.variant, state.puzzle.difficulty, {
          seed: state.puzzle.seed,
          seconds: clock.getSeconds(),
          mistakes: state.mistakes,
          hintsUsed: state.hintsUsed,
          givens: state.puzzle.givens,
          values: state.values,
          notes: state.notes,
          isDaily: state.isDaily,
        });

      if (!state.isDaily) {
        useSessionStore.getState().clearVariantSession(state.puzzle.variant);
      }
    }

    void startNewGame(displayedVariant, displayedDifficulty);
  };

  // Subscribe reactively to bookmark status so edits in ArchiveView sync instantaneously.
  const activePuzzleRef = state.puzzle
    ? {
        variant: state.puzzle.variant,
        difficulty: state.puzzle.difficulty,
        seed: state.puzzle.seed,
      }
    : null;
  const isBookmarked = useRecordsStore((s) =>
    activePuzzleRef ? isBookmarkedRef(s.bookmarks, activePuzzleRef) : false,
  );

  const toggleBookmark = () => {
    if (!state.puzzle) {
      return;
    }

    useRecordsStore.getState().toggleBookmark({
      variant: state.puzzle.variant,
      difficulty: state.puzzle.difficulty,
      seed: state.puzzle.seed,
    });
  };

  return {
    variant,
    difficulty,
    state,
    clock,
    dispatch,
    loading,
    hintLoading,
    errorMsg,
    isBookmarked,
    toggleBookmark,
    startNewGame,
    confirmNewGame,
    requestHint,
  };
}
