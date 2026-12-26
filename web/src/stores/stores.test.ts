import { beforeEach, describe, expect, it } from 'vitest';
import { todayDateString } from '@/lib/dailySeed';
import type { Puzzle, VariantKind } from '@/lib/types';
import {
  APP_STORE_KEY,
  RECORDS_STORE_KEY,
  SESSION_STORE_KEY,
  bookmarkKey,
  selectDailySession,
  selectPrimarySession,
  statKey,
  useAppStore,
  useRecordsStore,
  useSessionStore,
} from './index';

function makePuzzle(variant: VariantKind, seed: number): Puzzle {
  const givens = Array.from({ length: 81 }, (_, i) => (i < 35 ? (i % 9) + 1 : 0));
  const solution = Array.from({ length: 81 }, (_, i) => (i % 9) + 1);

  return {
    variant,
    difficulty: 'Medium',
    seed,
    givens,
    solution,
    regions: variant === 'Jigsaw' ? Array.from({ length: 81 }, (_, i) => Math.floor(i / 9)) : null,
    cages: variant === 'Killer' ? [{ cells: [0, 1], sum: 3 }] : [],
    report: {
      tier: 'Medium',
      score: 42,
      maxLogicTier: 2,
      requiresSearch: false,
      backtracks: 0,
      searchNodes: 0,
    },
  };
}

describe('Zustand persisted stores', () => {
  beforeEach(() => {
    localStorage.clear();
    useAppStore.getState().reset();
    useRecordsStore.getState().reset();
    useSessionStore.getState().reset();
  });

  it('recovers cleanly from malformed or schema-invalid localStorage payloads', async () => {
    localStorage.setItem(APP_STORE_KEY, '{broken-json');
    localStorage.setItem(
      RECORDS_STORE_KEY,
      JSON.stringify({ state: { stats: 'invalid', history: [123] }, version: 0 }),
    );
    localStorage.setItem(
      SESSION_STORE_KEY,
      JSON.stringify({ state: { byVariant: { Classic: { version: 1 } }, daily: null } }),
    );

    await useAppStore.persist.rehydrate();
    await useRecordsStore.persist.rehydrate();
    await useSessionStore.persist.rehydrate();

    expect(useAppStore.getState().theme).toBe('light');
    expect(useRecordsStore.getState().history).toEqual([]);
    expect(useSessionStore.getState().byVariant).toEqual({});
  });

  it('records wins, caps history at 100 entries, and tightens bookmarked bestSeconds', () => {
    const store = useRecordsStore.getState();

    // Seed an initial win, then bookmark it so bestSeconds is pre-populated.
    store.recordCompletion('Classic', 'Medium', 240, {
      seed: 1001,
      mistakes: 1,
      hintsUsed: 2,
      dateStr: '2026-12-26',
    });

    const added = store.toggleBookmark({ variant: 'Classic', difficulty: 'Medium', seed: 1001 });
    expect(added).toBe(true);
    expect(useRecordsStore.getState().bookmarks[0]?.bestSeconds).toBe(240);

    // Faster win on the same seed must tighten the bookmark's best time automatically.
    store.recordCompletion('Classic', 'Medium', 180, {
      seed: 1001,
      mistakes: 0,
      hintsUsed: 0,
      dateStr: '2026-12-26',
    });
    expect(useRecordsStore.getState().bookmarks[0]?.bestSeconds).toBe(180);
    expect(useRecordsStore.getState().stats[statKey('Classic', 'Medium')]).toEqual({
      completedCount: 2,
      bestSeconds: 180,
    });

    // Updating a note trims whitespace and clamps to 80 characters.
    const key = bookmarkKey('Classic', 'Medium', 1001);
    store.updateBookmarkNote(key, `  ${'a'.repeat(100)}  `);
    expect(useRecordsStore.getState().bookmarks[0]?.note).toHaveLength(80);

    // Verify 100-entry history cap.
    for (let i = 0; i < 105; i++) {
      store.recordCompletion('Diagonal', 'Easy', 60 + i, { seed: 2000 + i });
    }
    expect(useRecordsStore.getState().history).toHaveLength(100);
    expect(useRecordsStore.getState().history[0]?.seed).toBe(2104);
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

  it('isolates daily sessions from per-variant slots and picks most recent savedAt', async () => {
    const classic = makePuzzle('Classic', 111);
    const daily = makePuzzle('Diagonal', 999);
    const notes = Array.from({ length: 81 }, () => 0);

    useSessionStore.getState().saveSession({
      puzzle: classic,
      values: [...classic.givens],
      notes,
      elapsedSeconds: 50,
      mistakes: 0,
      hintsUsed: 0,
      isDaily: false,
      savedAt: 1_000,
    });

    useSessionStore.getState().saveSession({
      puzzle: daily,
      values: [...daily.givens],
      notes,
      elapsedSeconds: 20,
      mistakes: 0,
      hintsUsed: 0,
      isDaily: true,
      savedAt: 2_000,
    });

    const state = useSessionStore.getState();
    expect(selectDailySession(state.daily, 999)?.puzzle.seed).toBe(999);
    expect(selectDailySession(state.daily, 888)).toBeNull();

    // Daily session has newer `savedAt` -> selected as primary when today is uncompleted.
    const primary = selectPrimarySession(state, [], 999);
    expect(primary?.isDaily).toBe(true);
    expect(primary?.puzzle.seed).toBe(999);

    // Once today's daily is completed, primary falls back to the normal Classic session.
    const fallback = selectPrimarySession(state, [todayDateString()], 999);
    expect(fallback?.isDaily).toBe(false);
    expect(fallback?.puzzle.variant).toBe('Classic');

    // Rehydrating a partial `byVariant` map (missing the other 4 variants) succeeds cleanly.
    useSessionStore.getState().reset();
    expect(useSessionStore.getState().byVariant).toEqual({});
    localStorage.setItem(
      SESSION_STORE_KEY,
      JSON.stringify({
        state: {
          byVariant: {
            Classic: {
              version: 2,
              puzzle: classic,
              values: [...classic.givens],
              notes,
              elapsedSeconds: 50,
              mistakes: 0,
              hintsUsed: 0,
              isDaily: false,
              savedAt: 1_000,
            },
          },
          daily: null,
        },
        version: 0,
      }),
    );
    await useSessionStore.persist.rehydrate();
    expect(useSessionStore.getState().byVariant.Classic?.puzzle.seed).toBe(111);
  });
});
