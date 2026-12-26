/**
 * Core Play session lifecycle hook coordinating puzzle generation, request cancellation,
 * event-driven Zustand session persistence, 1-second timer ticks, reactive bookmarks, and hints.
 *
 * Persistence discipline:
 * - Saves immediately on meaningful board/game edits (`puzzle`, `values`, `notes`, `mistakes`,
 *   `hintsUsed`, `paused`), when navigating away (`isActive` -> `false`), and on `pagehide` /
 *   `visibilitychange` (hidden), flushing the exact latest `elapsedSeconds` via ref.
 * - Never touches `localStorage` on routine 1-second `TICK` updates.
 */

import { useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import { todayDateString } from '@/lib/dailySeed';
import type { Difficulty, PlayLaunchIntent, VariantKind } from '@/lib/types';
import { sharedEngineClient, type EngineClient } from '@/services/engine';
import { bookmarkKey, selectDailySession, useRecordsStore, useSessionStore } from '@/stores';
import { createInitialGameState, gameReducer } from '../model/gameState';

interface UsePlaySessionOptions {
  launchIntent: PlayLaunchIntent | null;
  launchNonce: number;
  isActive: boolean;
  timerBlocked: boolean;
  onBeforeResetPopovers: () => void;
  engine?: EngineClient;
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

  const reqSeqRef = useRef(0);
  const hintSeqRef = useRef(0);
  const prefetchTimerRef = useRef<number | null>(null);
  const recordedWinKeyRef = useRef<string | null>(null);
  const lastLaunchNonceRef = useRef(-1);
  const wasActiveRef = useRef(isActive);

  // Keep refs to the latest state so async hint guards and blur/pagehide flushes never read stale values.
  const latestStateRef = useRef(state);
  const valuesKeyRef = useRef('');

  useEffect(() => {
    latestStateRef.current = state;
    valuesKeyRef.current = state.values.join('');
  }, [state]);

  const flushActiveSession = useEffectEvent(() => {
    const cur = latestStateRef.current;
    if (!cur.puzzle || cur.status !== 'playing') {
      return;
    }

    useSessionStore.getState().saveSession({
      puzzle: cur.puzzle,
      values: cur.values,
      notes: cur.notes,
      elapsedSeconds: cur.elapsedSeconds,
      mistakes: cur.mistakes,
      hintsUsed: cur.hintsUsed,
      isDaily: cur.isDaily,
    });
  });

  const clearPrefetchTimer = () => {
    if (prefetchTimerRef.current !== null) {
      window.clearTimeout(prefetchTimerRef.current);
      prefetchTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (prefetchTimerRef.current !== null) {
        window.clearTimeout(prefetchTimerRef.current);
        prefetchTimerRef.current = null;
      }
    };
  }, []);

  const startNewGame = async (
    targetVariant: VariantKind,
    targetDifficulty: Difficulty,
    opts?: { seed?: number; isDaily?: boolean },
  ) => {
    clearPrefetchTimer();
    onBeforeResetPopovers();

    const seq = ++reqSeqRef.current;
    hintSeqRef.current++;
    recordedWinKeyRef.current = null;
    setLoading(true);
    setHintLoading(false);
    setErrorMsg(null);

    try {
      const puzzle = await engine.generatePuzzle(targetVariant, targetDifficulty, opts?.seed);
      if (reqSeqRef.current !== seq) {
        return;
      }

      dispatch({ type: 'LOAD_PUZZLE', puzzle, isDaily: opts?.isDaily });
      setLoading(false);

      prefetchTimerRef.current = window.setTimeout(() => {
        prefetchTimerRef.current = null;
        engine.prefetch(targetVariant, targetDifficulty);
      }, 120);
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
    onBeforeResetPopovers();
    setVariant(targetVariant);
    setDifficulty(targetDifficulty);

    const sessionStore = useSessionStore.getState();

    if (!opts?.forceNew) {
      const saved = opts?.isDaily
        ? selectDailySession(sessionStore.daily, opts.seed)
        : opts?.seed === undefined
          ? (sessionStore.byVariant[targetVariant] ?? null)
          : null;

      if (saved && saved.puzzle.difficulty === targetDifficulty) {
        reqSeqRef.current++;
        hintSeqRef.current++;
        recordedWinKeyRef.current = null;
        engine.cancelPendingGeneration();

        dispatch({
          type: 'RESTORE_SESSION',
          puzzle: saved.puzzle,
          values: saved.values,
          notes: saved.notes,
          elapsedSeconds: saved.elapsedSeconds,
          mistakes: saved.mistakes,
          hintsUsed: saved.hintsUsed,
          isDaily: saved.isDaily,
        });
        setLoading(false);
        setHintLoading(false);
        setErrorMsg(null);
        engine.prefetch(targetVariant, targetDifficulty);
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

  // 1-second game clock (pure in-memory state update; zero localStorage I/O).
  useEffect(() => {
    if (!isActive || state.status !== 'playing' || state.paused || loading || timerBlocked) {
      return;
    }

    const timer = window.setInterval(() => {
      dispatch({ type: 'TICK' });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isActive, state.status, state.paused, loading, timerBlocked]);

  // Persist session on meaningful board/game edits and handle victory settlement (never on 1s TICK).
  useEffect(() => {
    if (!state.puzzle) {
      return;
    }

    if (state.status === 'playing') {
      useSessionStore.getState().saveSession({
        puzzle: state.puzzle,
        values: state.values,
        notes: state.notes,
        elapsedSeconds: latestStateRef.current.elapsedSeconds,
        mistakes: state.mistakes,
        hintsUsed: state.hintsUsed,
        isDaily: state.isDaily,
      });
    } else if (state.status === 'won') {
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
          .recordCompletion(
            state.puzzle.variant,
            state.puzzle.difficulty,
            latestStateRef.current.elapsedSeconds,
            {
              seed: state.puzzle.seed,
              mistakes: state.mistakes,
              hintsUsed: state.hintsUsed,
              isDaily: state.isDaily,
              dateStr: todayDateString(),
            },
          );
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
    const expectedValuesKey = state.values.join('');

    setHintLoading(true);
    try {
      const hint = await engine.getHint(state.puzzle, state.values);
      if (
        hintSeqRef.current !== hintSeq ||
        reqSeqRef.current !== reqSeq ||
        valuesKeyRef.current !== expectedValuesKey
      ) {
        return;
      }

      dispatch({ type: 'SET_HINT', detail: hint.detail });
    } catch {
      // Ignore superseded or cancelled hint calls.
    } finally {
      if (hintSeqRef.current === hintSeq) {
        setHintLoading(false);
      }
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
          seconds: state.elapsedSeconds,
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
  const activeBookmarkKey = state.puzzle
    ? bookmarkKey(state.puzzle.variant, state.puzzle.difficulty, state.puzzle.seed)
    : null;
  const isBookmarked = useRecordsStore((s) =>
    activeBookmarkKey ? s.bookmarks.some((item) => item.key === activeBookmarkKey) : false,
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
