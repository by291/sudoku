/**
 * Runtime Play session store backed by Zustand + `zundo` temporal middleware.
 *
 * Centralizes all active Sudoku gameplay state, bounded 200-step Undo/Redo history over
 * `{ values, notes }`, request concurrency tokens, debounced session persistence, abandoned
 * game archival, and victory settlement. Keeping live board state in a module-level store
 * allows `PlayView` to unmount cleanly on route navigation while preserving in-memory edits
 * and undo history when bouncing to Home, Academy, or Archive.
 */

import { temporal } from 'zundo';
import { create, useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import {
  computeToggledAllNotes,
  createEmptyGrid,
  findFirstEmptyCell,
  isBoardSolved,
  placeDigitWithPeerNoteCleanup,
} from '@/lib/boardOperations';
import { todayDateString } from '@/lib/date';
import type { Difficulty, HintKind, PlayLaunchIntent, Puzzle, VariantKind } from '@/lib/types';
import type { EnginePort } from '@/services/engine';
import { usePlayClockStore } from './usePlayClockStore';
import { useRecordsStore } from './useRecordsStore';
import {
  selectDailySession,
  selectPrimarySession,
  useSessionStore,
  type SaveBoardSessionInput,
} from './useSessionStore';
import type { SavedBoardSession } from '@/lib/types';

const MAX_UNDO_HISTORY = 200;
const SAVE_DEBOUNCE_MS = 450;

interface PlayBoardHistorySlice {
  values: number[];
  notes: number[];
}

export interface PlayStoreData {
  puzzle: Puzzle | null;
  values: number[];
  notes: number[];
  selectedCell: number | null;
  notesMode: boolean;
  paused: boolean;
  status: 'idle' | 'playing' | 'won';
  mistakes: number;
  hintsUsed: number;
  activeHint: HintKind | null;
  isDaily: boolean;
  /** Originating local calendar date (`YYYY-MM-DD`) pinned at daily launch/restore. */
  dailyDate: string | null;
  variant: VariantKind;
  difficulty: Difficulty;
  loading: boolean;
  hintLoading: boolean;
  errorMsg: string | null;
}

export interface PlayStoreActions {
  selectCell: (cell: number | null) => void;
  moveSelection: (dr: number, dc: number) => void;
  inputDigit: (digit: number, asNote?: boolean) => void;
  eraseCell: () => void;
  toggleNotesMode: () => void;
  toggleAllNotes: () => void;
  undo: () => void;
  redo: () => void;
  revealHint: () => void;
  clearHint: () => void;
  setPaused: (paused: boolean) => void;
  consumeRouteLaunch: (
    locationKey: string,
    intent: PlayLaunchIntent | null,
    engine: EnginePort,
  ) => boolean;
  launchFromIntent: (intent: PlayLaunchIntent | null, engine: EnginePort) => Promise<void>;
  startNewGame: (
    variant: VariantKind,
    difficulty: Difficulty,
    opts: { seed?: number; isDaily?: boolean } | undefined,
    engine: EnginePort,
  ) => Promise<void>;
  confirmAbandonAndStartNew: (engine: EnginePort) => Promise<void>;
  requestHint: (engine: EnginePort) => Promise<void>;
  flushSession: () => void;
  reset: () => void;
}

export type PlayStoreState = PlayStoreData & PlayStoreActions;

function createInitialPlayData(): PlayStoreData {
  return {
    puzzle: null,
    values: createEmptyGrid(),
    notes: createEmptyGrid(),
    selectedCell: null,
    notesMode: false,
    paused: false,
    status: 'idle',
    mistakes: 0,
    hintsUsed: 0,
    activeHint: null,
    isDaily: false,
    dailyDate: null,
    variant: 'Classic',
    difficulty: 'Easy',
    loading: false,
    hintLoading: false,
    errorMsg: null,
  };
}

function areNumberArraysEqual(a: readonly number[], b: readonly number[]): boolean {
  if (a === b) {
    return true;
  }
  if (a.length !== b.length) {
    return false;
  }

  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return false;
    }
  }

  return true;
}

/* ── Module-scoped async concurrency & timer controller (zero React refs) ── */

let reqSeq = 0;
let hintSeq = 0;
let recordedWinKey: string | null = null;
let lastConsumedRouteKey: string | null = null;
let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let prefetchTimer: ReturnType<typeof setTimeout> | null = null;

function clearSaveTimer(): void {
  if (saveDebounceTimer !== null) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
}

function clearPrefetchTimer(): void {
  if (prefetchTimer !== null) {
    clearTimeout(prefetchTimer);
    prefetchTimer = null;
  }
}

function schedulePrefetch(
  variant: VariantKind,
  difficulty: Difficulty,
  delayMs: number,
  engine: EnginePort,
): void {
  clearPrefetchTimer();

  prefetchTimer = setTimeout(() => {
    prefetchTimer = null;
    engine.prefetch(variant, difficulty);
  }, delayMs);
}

/**
 * Archives and clears any existing progressed normal session in `byVariant[variant]`
 * before a fresh normal puzzle overwrites that slot.
 */
function archiveOverwrittenNormalSession(variant: VariantKind): void {
  const sessionStore = useSessionStore.getState();
  const overwritten = sessionStore.byVariant[variant];
  if (!overwritten) {
    return;
  }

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

  sessionStore.clearVariantSession(variant);
}

function persistPlayingSnapshot(state: PlayStoreData): void {
  if (!state.puzzle || state.status !== 'playing' || state.loading) {
    return;
  }

  const payload: SaveBoardSessionInput = {
    puzzle: state.puzzle,
    values: state.values,
    notes: state.notes,
    elapsedSeconds: usePlayClockStore.getState().syncNow(),
    mistakes: state.mistakes,
    hintsUsed: state.hintsUsed,
  };

  const sessionStore = useSessionStore.getState();
  if (state.isDaily) {
    sessionStore.saveDailySession(state.dailyDate ?? todayDateString(), payload);
  } else {
    sessionStore.saveNormalSession(payload);
  }
}

function settleVictory(state: PlayStoreData): void {
  clearSaveTimer();

  if (!state.puzzle) {
    return;
  }

  const winKey = `${state.puzzle.variant}:${state.puzzle.difficulty}:${state.puzzle.seed}`;
  if (recordedWinKey === winKey) {
    return;
  }

  recordedWinKey = winKey;
  const elapsedSeconds = usePlayClockStore.getState().pause();

  const sessionStore = useSessionStore.getState();
  if (state.isDaily) {
    sessionStore.clearDailySession();
  } else {
    sessionStore.clearVariantSession(state.puzzle.variant);
  }

  useRecordsStore
    .getState()
    .recordCompletion(state.puzzle.variant, state.puzzle.difficulty, elapsedSeconds, {
      seed: state.puzzle.seed,
      mistakes: state.mistakes,
      hintsUsed: state.hintsUsed,
      isDaily: state.isDaily,
      dateStr: state.isDaily ? (state.dailyDate ?? todayDateString()) : todayDateString(),
    });
}

function scheduleDebouncedSave(getState: () => PlayStoreState): void {
  clearSaveTimer();

  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null;
    persistPlayingSnapshot(getState());
  }, SAVE_DEBOUNCE_MS);
}

/**
 * Replaces board state without emitting a transient `pastStates` push in `zundo`.
 */
function replaceStateWithoutHistory(
  set: (partial: Partial<PlayStoreData>) => void,
  nextState: PlayStoreData,
): void {
  const temporalStore = usePlayStore.temporal.getState();
  temporalStore.pause();
  try {
    set(nextState);
    temporalStore.clear();
  } finally {
    temporalStore.resume();
  }
}

/**
 * Restores a persisted normal or daily session into `usePlayStore` atomically,
 * cancelling any pending engine work and priming idle prefetch for normal runs.
 */
function restoreSessionIntoStore(
  set: (partial: Partial<PlayStoreData>) => void,
  session: SavedBoardSession,
  opts: { isDaily: boolean; dailyDate: string | null },
  engine: EnginePort,
): void {
  clearPrefetchTimer();
  clearSaveTimer();
  reqSeq++;
  hintSeq++;
  recordedWinKey = null;
  engine.cancelPendingGeneration();

  usePlayClockStore.getState().reset(session.elapsedSeconds);
  const restoredValues = [...session.values];
  const restoredNotes = [...session.notes];

  replaceStateWithoutHistory(set, {
    ...createInitialPlayData(),
    puzzle: session.puzzle,
    variant: session.puzzle.variant,
    difficulty: session.puzzle.difficulty,
    values: restoredValues,
    notes: restoredNotes,
    selectedCell: findFirstEmptyCell(restoredValues),
    mistakes: session.mistakes,
    hintsUsed: session.hintsUsed,
    status: isBoardSolved(session.puzzle, restoredValues) ? 'won' : 'playing',
    isDaily: opts.isDaily,
    dailyDate: opts.dailyDate,
    loading: false,
  });

  if (!opts.isDaily) {
    schedulePrefetch(session.puzzle.variant, session.puzzle.difficulty, 800, engine);
  }
}

export const usePlayStore = create<PlayStoreState>()(
  temporal(
    (set, get) => ({
      ...createInitialPlayData(),

      selectCell: (cell) => {
        set({ selectedCell: cell });
      },

      moveSelection: (dr, dc) => {
        const cur = get().selectedCell ?? 0;
        const r = (Math.floor(cur / 9) + dr + 9) % 9;
        const c = ((cur % 9) + dc + 9) % 9;

        set({ selectedCell: r * 9 + c });
      },

      inputDigit: (digit, asNote) => {
        const state = get();
        if (
          !state.puzzle ||
          state.status !== 'playing' ||
          state.paused ||
          state.selectedCell === null
        ) {
          return;
        }

        const cell = state.selectedCell;
        if (state.puzzle.givens[cell] !== 0) {
          return;
        }

        const useNote = asNote ?? state.notesMode;
        const bit = 1 << (digit - 1);

        if (useNote) {
          if (state.values[cell] !== 0) {
            return;
          }

          const nextNotes = [...state.notes];
          nextNotes[cell] ^= bit;

          set({ notes: nextNotes });
          scheduleDebouncedSave(get);
          return;
        }

        // Pressing the same digit already placed in the cell toggles it off cleanly.
        if (state.values[cell] === digit) {
          const nextValues = [...state.values];
          nextValues[cell] = 0;

          set({ values: nextValues, activeHint: null });
          scheduleDebouncedSave(get);
          return;
        }

        const placed = placeDigitWithPeerNoteCleanup(
          state.puzzle,
          state.values,
          state.notes,
          cell,
          digit,
        );
        const isWrong = digit !== state.puzzle.solution[cell];
        const won = isBoardSolved(state.puzzle, placed.values);

        set({
          values: placed.values,
          notes: placed.notes,
          mistakes: isWrong ? state.mistakes + 1 : state.mistakes,
          status: won ? 'won' : 'playing',
          activeHint: null,
        });

        if (won) {
          settleVictory(get());
        } else {
          scheduleDebouncedSave(get);
        }
      },

      eraseCell: () => {
        const state = get();
        if (
          !state.puzzle ||
          state.status !== 'playing' ||
          state.paused ||
          state.selectedCell === null
        ) {
          return;
        }

        const cell = state.selectedCell;
        if (state.puzzle.givens[cell] !== 0) {
          return;
        }
        if (state.values[cell] === 0 && state.notes[cell] === 0) {
          return;
        }

        const nextValues = [...state.values];
        const nextNotes = [...state.notes];
        nextValues[cell] = 0;
        nextNotes[cell] = 0;

        set({
          values: nextValues,
          notes: nextNotes,
          activeHint: null,
        });
        scheduleDebouncedSave(get);
      },

      toggleNotesMode: () => {
        set((state) => ({ notesMode: !state.notesMode }));
      },

      toggleAllNotes: () => {
        const state = get();
        if (!state.puzzle || state.status !== 'playing' || state.paused) {
          return;
        }

        const nextNotes = computeToggledAllNotes(state.puzzle, state.values, state.notes);
        if (areNumberArraysEqual(nextNotes, state.notes)) {
          return;
        }

        set({ notes: nextNotes });
        scheduleDebouncedSave(get);
      },

      undo: () => {
        const state = get();
        if (state.status !== 'playing' || state.paused) {
          return;
        }

        const temporalStore = usePlayStore.temporal.getState();
        if (temporalStore.pastStates.length === 0) {
          return;
        }

        temporalStore.undo();
        if (state.activeHint !== null) {
          set({ activeHint: null });
        }
        scheduleDebouncedSave(get);
      },

      redo: () => {
        const state = get();
        if (state.status !== 'playing' || state.paused) {
          return;
        }

        const temporalStore = usePlayStore.temporal.getState();
        if (temporalStore.futureStates.length === 0) {
          return;
        }

        temporalStore.redo();
        if (state.activeHint !== null) {
          set({ activeHint: null });
        }
        scheduleDebouncedSave(get);
      },

      revealHint: () => {
        const state = get();
        if (!state.puzzle || !state.activeHint || state.status !== 'playing' || state.paused) {
          return;
        }

        const detail = state.activeHint;
        if (detail.kind !== 'LogicalPlacement' && detail.kind !== 'RevealCell') {
          set({ activeHint: null });
          return;
        }

        const placed = placeDigitWithPeerNoteCleanup(
          state.puzzle,
          state.values,
          state.notes,
          detail.targetCell,
          detail.value,
        );
        const won = isBoardSolved(state.puzzle, placed.values);

        set({
          values: placed.values,
          notes: placed.notes,
          selectedCell: detail.targetCell,
          status: won ? 'won' : 'playing',
          activeHint: null,
        });

        if (won) {
          settleVictory(get());
        } else {
          scheduleDebouncedSave(get);
        }
      },

      clearHint: () => {
        set({ activeHint: null });
      },

      setPaused: (paused) => {
        set({ paused });

        if (paused) {
          usePlayClockStore.getState().pause();
          get().flushSession();
        }
      },

      consumeRouteLaunch: (locationKey, intent, engine) => {
        if (lastConsumedRouteKey === locationKey) {
          return false;
        }

        lastConsumedRouteKey = locationKey;
        void get().launchFromIntent(intent, engine);

        return intent !== null;
      },

      launchFromIntent: async (intent, engine) => {
        // Direct `#/play` visit or browser refresh (no explicit launch query parameters).
        if (intent === null) {
          const cur = get();
          if (
            cur.loading ||
            cur.errorMsg !== null ||
            (cur.puzzle !== null && cur.status === 'playing')
          ) {
            return;
          }

          const primary = selectPrimarySession(
            useSessionStore.getState(),
            useRecordsStore.getState().dailyCompletedDates,
            todayDateString(),
          );

          if (primary) {
            restoreSessionIntoStore(
              set,
              primary.session,
              {
                isDaily: primary.isDaily,
                dailyDate: primary.isDaily ? primary.session.date : null,
              },
              engine,
            );
            return;
          }

          await get().startNewGame('Classic', 'Easy', undefined, engine);
          return;
        }

        const targetVariant = intent.variant;
        const targetDifficulty = intent.difficulty;
        const forceNew = !intent.resumeSaved;

        clearPrefetchTimer();
        clearSaveTimer();
        set({ variant: targetVariant, difficulty: targetDifficulty });

        // If resuming and the active in-memory session already matches, keep undo history intact.
        if (!forceNew) {
          const cur = get();
          const inMemoryMatches =
            !cur.loading &&
            cur.puzzle !== null &&
            cur.status === 'playing' &&
            cur.isDaily === Boolean(intent.isDaily) &&
            cur.puzzle.variant === targetVariant &&
            cur.puzzle.difficulty === targetDifficulty &&
            (intent.seed === undefined || cur.puzzle.seed === intent.seed);

          if (inMemoryMatches) {
            return;
          }

          const sessionStore = useSessionStore.getState();
          const savedDaily = intent.isDaily
            ? selectDailySession(sessionStore.daily, todayDateString())
            : null;
          const saved = intent.isDaily
            ? savedDaily
            : intent.seed === undefined
              ? (sessionStore.byVariant[targetVariant] ?? null)
              : null;

          const savedMatches =
            saved !== null &&
            saved.puzzle.variant === targetVariant &&
            saved.puzzle.difficulty === targetDifficulty &&
            (intent.seed === undefined || saved.puzzle.seed === intent.seed);

          if (savedMatches) {
            restoreSessionIntoStore(
              set,
              saved,
              {
                isDaily: Boolean(intent.isDaily),
                dailyDate: savedDaily ? savedDaily.date : null,
              },
              engine,
            );
            return;
          }
        }

        await get().startNewGame(
          targetVariant,
          targetDifficulty,
          { seed: intent.seed, isDaily: intent.isDaily },
          engine,
        );
      },

      startNewGame: async (targetVariant, targetDifficulty, opts, engine) => {
        clearPrefetchTimer();
        clearSaveTimer();

        const seq = ++reqSeq;
        hintSeq++;
        recordedWinKey = null;

        const isDaily = Boolean(opts?.isDaily);
        const launchDailyDate = isDaily ? todayDateString() : null;

        usePlayClockStore.getState().reset(0);
        replaceStateWithoutHistory(set, {
          ...createInitialPlayData(),
          variant: targetVariant,
          difficulty: targetDifficulty,
          isDaily,
          dailyDate: launchDailyDate,
          loading: true,
        });

        try {
          const puzzle = await engine.generatePuzzle(targetVariant, targetDifficulty, opts?.seed);
          if (reqSeq !== seq) {
            return;
          }

          // Archive any overwritten normal save only after the replacement puzzle succeeds,
          // so a failed or cancelled generation never destroys the player's prior progress.
          if (!isDaily) {
            archiveOverwrittenNormalSession(puzzle.variant);
          }

          usePlayClockStore.getState().reset(0);
          const initialValues = [...puzzle.givens];

          replaceStateWithoutHistory(set, {
            ...createInitialPlayData(),
            puzzle,
            variant: puzzle.variant,
            difficulty: puzzle.difficulty,
            values: initialValues,
            notes: createEmptyGrid(),
            selectedCell: findFirstEmptyCell(initialValues),
            status: 'playing',
            isDaily,
            dailyDate: launchDailyDate,
            loading: false,
          });

          // Flush the fresh session immediately so returning Home shows the active game.
          persistPlayingSnapshot(get());

          if (!isDaily && opts?.seed === undefined) {
            schedulePrefetch(targetVariant, targetDifficulty, 600, engine);
          }
        } catch (err) {
          if (reqSeq !== seq) {
            return;
          }

          const message = err instanceof Error ? err.message : String(err);
          set({
            loading: false,
            ...(!/cancelled/i.test(message) ? { errorMsg: `题目生成失败：${message}` } : {}),
          });
        }
      },

      confirmAbandonAndStartNew: async (engine) => {
        const state = get();
        const targetVariant = state.puzzle?.variant ?? state.variant;
        const targetDifficulty = state.puzzle?.difficulty ?? state.difficulty;

        if (state.puzzle && state.status === 'playing') {
          clearSaveTimer();
          const elapsed = usePlayClockStore.getState().pause();

          useRecordsStore
            .getState()
            .recordAbandonedGame(state.puzzle.variant, state.puzzle.difficulty, {
              seed: state.puzzle.seed,
              seconds: elapsed,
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

        await get().startNewGame(targetVariant, targetDifficulty, { isDaily: false }, engine);
      },

      requestHint: async (engine) => {
        const state = get();
        if (
          !state.puzzle ||
          state.status !== 'playing' ||
          state.loading ||
          state.paused ||
          state.hintLoading
        ) {
          return;
        }

        // Pressing Hint again while a hint is visible dismisses it without calling the engine.
        if (state.activeHint) {
          set({ activeHint: null });
          return;
        }

        const myHintSeq = ++hintSeq;
        const myReqSeq = reqSeq;
        const expectedValues = state.values;

        set({ hintLoading: true });

        try {
          const hint = await engine.getHint(state.puzzle, expectedValues);
          const latest = get();

          if (hintSeq === myHintSeq && reqSeq === myReqSeq && latest.values === expectedValues) {
            set({
              hintsUsed: latest.hintsUsed + 1,
              activeHint: hint.detail,
            });
            scheduleDebouncedSave(get);
          }
        } catch {
          // Ignore superseded or cancelled hint calls cleanly.
        } finally {
          if (hintSeq === myHintSeq) {
            set({ hintLoading: false });
          }
        }
      },

      flushSession: () => {
        clearSaveTimer();
        persistPlayingSnapshot(get());
      },

      reset: () => {
        clearSaveTimer();
        clearPrefetchTimer();
        reqSeq++;
        hintSeq++;
        recordedWinKey = null;
        lastConsumedRouteKey = null;

        usePlayClockStore.getState().reset(0);
        replaceStateWithoutHistory(set, createInitialPlayData());
      },
    }),
    {
      partialize: (state): PlayBoardHistorySlice => ({
        values: state.values,
        notes: state.notes,
      }),
      limit: MAX_UNDO_HISTORY,
      equality: (past, current) =>
        areNumberArraysEqual(past.values, current.values) &&
        areNumberArraysEqual(past.notes, current.notes),
    },
  ),
);

/** Reactive hook exposing Undo/Redo availability from `usePlayStore`'s `zundo` temporal store. */
export function usePlayHistory(): { canUndo: boolean; canRedo: boolean } {
  return useStore(
    usePlayStore.temporal,
    useShallow((state) => ({
      canUndo: state.pastStates.length > 0,
      canRedo: state.futureStates.length > 0,
    })),
  );
}
