/**
 * Integration tests for NineGrid's three cohesive v3 persisted Zustand stores:
 * - `usePreferencesStore` (`ninegrid_prefs_v3`)
 * - `useSessionStore` (`ninegrid_sessions_v3`)
 * - `useRecordsStore` (`ninegrid_records_v3`)
 */

import { beforeEach, describe, expect, it } from 'vitest';
import type { Puzzle, PuzzleRef, VariantKind } from '@/lib/types';
import {
  PREFERENCES_STORE_KEY,
  RECORDS_STORE_KEY,
  SESSION_STORE_KEY,
  getStatBucket,
  isBookmarkedRef,
  selectDailySession,
  selectPrimarySession,
  usePreferencesStore,
  useRecordsStore,
  useSessionStore,
} from './index';

function makePuzzle(
  variant: VariantKind,
  seed: number,
  difficulty: Puzzle['difficulty'] = 'Medium',
): Puzzle {
  const givens = Array.from({ length: 81 }, (_, i) => (i < 35 ? (i % 9) + 1 : 0));
  const solution = Array.from({ length: 81 }, (_, i) => (i % 9) + 1);

  return {
    variant,
    difficulty,
    seed,
    givens,
    solution,
    regions: variant === 'Jigsaw' ? Array.from({ length: 81 }, (_, i) => Math.floor(i / 9)) : null,
    cages: variant === 'Killer' ? [{ cells: [0, 1], sum: 3 }] : [],
    report: {
      tier: difficulty,
      score: 42,
      maxLogicTier: 2,
      requiresSearch: false,
      backtracks: 0,
      searchNodes: 0,
    },
  };
}

describe('Zustand v3 persisted stores', () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().reset();
    useRecordsStore.getState().reset();
    useSessionStore.getState().reset();
  });

  it('recovers cleanly from malformed JSON, stale version envelopes, and invalid lesson IDs', async () => {
    localStorage.setItem(PREFERENCES_STORE_KEY, '{broken-json');
    localStorage.setItem(
      RECORDS_STORE_KEY,
      JSON.stringify({
        state: {
          stats: {},
          completedLessons: ['xy-chain', 'deleted-lesson'],
          history: [],
          bookmarks: [],
          dailyCompletedDates: [],
        },
        version: 3,
      }),
    );
    localStorage.setItem(
      SESSION_STORE_KEY,
      JSON.stringify({
        state: { byVariant: { Classic: { version: 2 } }, daily: null },
        version: 2,
      }),
    );

    await usePreferencesStore.persist.rehydrate();
    await useRecordsStore.persist.rehydrate();
    await useSessionStore.persist.rehydrate();

    expect(usePreferencesStore.getState().theme).toBe('light');
    expect(useRecordsStore.getState().completedLessons).toEqual([]);
    expect(useRecordsStore.getState().history).toEqual([]);
    expect(useSessionStore.getState().byVariant).toEqual({});
  });

  it('records nested stats, idempotent lesson completions, 100-entry history cap, and bookmark bestSeconds', () => {
    const store = useRecordsStore.getState();
    const ref: PuzzleRef = { variant: 'Classic', difficulty: 'Medium', seed: 1001 };

    // Seed an initial win, then bookmark it so bestSeconds is pre-populated.
    store.recordCompletion('Classic', 'Medium', 240, {
      seed: 1001,
      mistakes: 1,
      hintsUsed: 2,
      dateStr: '2026-12-26',
    });

    expect(store.toggleBookmark(ref)).toBe(true);
    expect(isBookmarkedRef(useRecordsStore.getState().bookmarks, ref)).toBe(true);
    expect(useRecordsStore.getState().bookmarks[0]?.bestSeconds).toBe(240);

    // Faster win on the same puzzle tightens both nested stats and bookmark bestSeconds.
    store.recordCompletion('Classic', 'Medium', 180, {
      seed: 1001,
      mistakes: 0,
      hintsUsed: 0,
      dateStr: '2026-12-26',
    });
    expect(useRecordsStore.getState().bookmarks[0]?.bestSeconds).toBe(180);
    expect(getStatBucket(useRecordsStore.getState().stats, 'Classic', 'Medium')).toEqual({
      completedCount: 2,
      bestSeconds: 180,
    });

    // Updating a note trims whitespace and clamps to 80 characters.
    store.updateBookmarkNote(ref, `  ${'a'.repeat(100)}  `);
    expect(useRecordsStore.getState().bookmarks[0]?.note).toHaveLength(80);

    // Lesson mastery is deduplicated and strictly typed to canonical LessonId.
    store.markLessonCompleted('xy-chain');
    store.markLessonCompleted('xy-chain');
    expect(useRecordsStore.getState().completedLessons).toEqual(['xy-chain']);

    // Verify 100-entry history cap.
    for (let i = 0; i < 105; i++) {
      store.recordCompletion('Diagonal', 'Easy', 60 + i, { seed: 2000 + i });
    }
    expect(useRecordsStore.getState().history).toHaveLength(100);
    expect(useRecordsStore.getState().history[0]?.seed).toBe(2104);
  });

  it('keeps same-seed bookmarks across different variants/difficulties strictly isolated', () => {
    const store = useRecordsStore.getState();
    const classicRef: PuzzleRef = { variant: 'Classic', difficulty: 'Easy', seed: 42 };
    const killerRef: PuzzleRef = { variant: 'Killer', difficulty: 'Easy', seed: 42 };

    store.toggleBookmark(classicRef);
    store.toggleBookmark(killerRef);
    store.updateBookmarkNote(classicRef, '经典好题');
    store.updateBookmarkNote(killerRef, '杀手好题');

    store.recordCompletion('Classic', 'Easy', 90, { seed: 42, dateStr: '2026-12-26' });

    const afterWin = useRecordsStore.getState().bookmarks;
    const classicBm = afterWin.find((b) => b.variant === 'Classic');
    const killerBm = afterWin.find((b) => b.variant === 'Killer');

    expect(classicBm).toMatchObject({ note: '经典好题', bestSeconds: 90 });
    expect(killerBm).toMatchObject({ note: '杀手好题', bestSeconds: null });

    store.removeBookmark(classicRef);
    expect(isBookmarkedRef(useRecordsStore.getState().bookmarks, classicRef)).toBe(false);
    expect(isBookmarkedRef(useRecordsStore.getState().bookmarks, killerRef)).toBe(true);
  });

  it('logs abandoned games only when the player made real board or note progress', () => {
    const puzzle = makePuzzle('Killer', 555);
    const emptyNotes = Array.from({ length: 81 }, () => 0);

    const untouched = useRecordsStore.getState().recordAbandonedGame('Killer', 'Medium', {
      seed: puzzle.seed,
      seconds: 30,
      mistakes: 0,
      hintsUsed: 0,
      givens: puzzle.givens,
      values: [...puzzle.givens],
      notes: emptyNotes,
    });
    expect(untouched).toBeNull();
    expect(useRecordsStore.getState().history).toHaveLength(0);

    const progressedValues = [...puzzle.givens];
    progressedValues[40] = puzzle.solution[40];

    const logged = useRecordsStore.getState().recordAbandonedGame('Killer', 'Medium', {
      seed: puzzle.seed,
      seconds: 95,
      mistakes: 1,
      hintsUsed: 1,
      givens: puzzle.givens,
      values: progressedValues,
      notes: emptyNotes,
    });
    expect(logged?.outcome).toBe('abandoned');
    if (logged?.outcome === 'abandoned') {
      expect(logged.progressPct).toBeGreaterThan(0);
    }
    expect(useRecordsStore.getState().history).toHaveLength(1);
  });

  it('matches daily sessions by explicit date, ignores yesterday, and rehydrates v3 envelopes', async () => {
    const classic = makePuzzle('Classic', 111);
    const daily = makePuzzle('Diagonal', 999);
    const notes = Array.from({ length: 81 }, () => 0);

    useSessionStore.getState().saveNormalSession({
      puzzle: classic,
      values: [...classic.givens],
      notes,
      elapsedSeconds: 50,
      mistakes: 0,
      hintsUsed: 0,
      savedAt: 1_000,
    });

    // Save yesterday's daily session and verify today ignores it cleanly.
    useSessionStore.getState().saveDailySession('2026-12-25', {
      puzzle: daily,
      values: [...daily.givens],
      notes,
      elapsedSeconds: 20,
      mistakes: 0,
      hintsUsed: 0,
      savedAt: 2_000,
    });

    expect(selectDailySession(useSessionStore.getState().daily, '2026-12-26')).toBeNull();
    const primaryOnNextDay = selectPrimarySession(useSessionStore.getState(), [], '2026-12-26');
    expect(primaryOnNextDay?.isDaily).toBe(false);
    expect(primaryOnNextDay?.session.puzzle.variant).toBe('Classic');

    // Save today's daily session with newer `savedAt` -> becomes primary until completed.
    useSessionStore.getState().saveDailySession('2026-12-26', {
      puzzle: daily,
      values: [...daily.givens],
      notes,
      elapsedSeconds: 25,
      mistakes: 0,
      hintsUsed: 0,
      savedAt: 3_000,
    });

    const todayDaily = selectDailySession(useSessionStore.getState().daily, '2026-12-26');
    expect(todayDaily?.date).toBe('2026-12-26');
    expect(todayDaily?.puzzle.seed).toBe(999);

    const primaryToday = selectPrimarySession(useSessionStore.getState(), [], '2026-12-26');
    expect(primaryToday?.isDaily).toBe(true);
    expect(primaryToday?.session.puzzle.seed).toBe(999);

    // Once today is in `dailyCompletedDates`, primary falls back to normal Classic session.
    const fallbackAfterWin = selectPrimarySession(
      useSessionStore.getState(),
      ['2026-12-26'],
      '2026-12-26',
    );
    expect(fallbackAfterWin?.isDaily).toBe(false);
    expect(fallbackAfterWin?.session.puzzle.variant).toBe('Classic');

    // Rehydrating a partial v3 `byVariant` map succeeds cleanly.
    useSessionStore.getState().reset();
    localStorage.setItem(
      SESSION_STORE_KEY,
      JSON.stringify({
        state: {
          byVariant: {
            Classic: {
              puzzle: classic,
              values: [...classic.givens],
              notes,
              elapsedSeconds: 50,
              mistakes: 0,
              hintsUsed: 0,
              savedAt: 1_000,
            },
          },
          daily: null,
        },
        version: 3,
      }),
    );

    await useSessionStore.persist.rehydrate();
    expect(useSessionStore.getState().byVariant.Classic?.puzzle.seed).toBe(111);

    // Hand-edited payload storing a Killer puzzle under `byVariant.Classic` must be rejected.
    useSessionStore.getState().reset();
    localStorage.setItem(
      SESSION_STORE_KEY,
      JSON.stringify({
        state: {
          byVariant: {
            Classic: {
              puzzle: makePuzzle('Killer', 333),
              values: [...classic.givens],
              notes,
              elapsedSeconds: 10,
              mistakes: 0,
              hintsUsed: 0,
              savedAt: 1_000,
            },
          },
          daily: null,
        },
        version: 3,
      }),
    );

    await useSessionStore.persist.rehydrate();
    expect(useSessionStore.getState().byVariant).toEqual({});
  });
});
