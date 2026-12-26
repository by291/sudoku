import { beforeEach, describe, expect, it } from 'vitest';
import {
  bookmarkKey,
  clearSavedDailyGame,
  computeProgressPct,
  hasSessionProgress,
  isPuzzleBookmarked,
  loadBookmarks,
  loadDailyCompletedDates,
  loadPrimarySavedGame,
  loadRecentMatches,
  loadSavedDailyGame,
  loadSavedGame,
  loadStats,
  recordAbandonedGame,
  recordCompletion,
  removeBookmark,
  saveGameSession,
  statKey,
  toggleBookmark,
  updateBookmarkNote,
} from './storage';
import { computeDailySeed, getDailyFeaturedVariant, todayDateString } from './dailySeed';

describe('storage (stats, daily challenge stamps, and recent match history)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('persists 5x4 best times, daily challenge dates, and newest-first match history', () => {
    recordCompletion('Classic', 'Easy', 240, {
      mistakes: 1,
      isDaily: false,
      dateStr: '2026-12-24',
    });
    recordCompletion('Classic', 'Easy', 198, { mistakes: 0, isDaily: true, dateStr: '2026-12-25' });
    recordCompletion('Killer', 'Medium', 574, {
      mistakes: 2,
      isDaily: false,
      dateStr: '2026-12-25',
    });

    const stats = loadStats();
    expect(stats[statKey('Classic', 'Easy')]).toEqual({ completedCount: 2, bestSeconds: 198 });
    expect(stats[statKey('Killer', 'Medium')]).toEqual({ completedCount: 1, bestSeconds: 574 });

    const recent = loadRecentMatches();
    expect(recent).toHaveLength(3);
    expect(recent[0]).toMatchObject({
      date: '2026-12-25',
      variant: 'Killer',
      difficulty: 'Medium',
      outcome: 'won',
      seconds: 574,
      mistakes: 2,
      hintsUsed: 0,
      isDaily: false,
    });
    expect(recent[1].isDaily).toBe(true);

    const dailyDates = loadDailyCompletedDates();
    expect(dailyDates.has('2026-12-25')).toBe(true);
    expect(dailyDates.has('2026-12-24')).toBe(false);
  });

  it('stores Daily Challenge in a dedicated slot without clobbering normal variant sessions', () => {
    const today = todayDateString();
    const dailyFeature = getDailyFeaturedVariant(today);
    const dailySeed = computeDailySeed(today, dailyFeature.variant.kind, dailyFeature.difficulty);
    const blankGrid = Array.from({ length: 81 }, () => 0);
    const solvedGrid = Array.from({ length: 81 }, () => 1);
    const regions =
      dailyFeature.variant.kind === 'Jigsaw' ? Array.from({ length: 81 }, (_, i) => i % 9) : null;
    const cages = dailyFeature.variant.kind === 'Killer' ? [{ cells: [0], sum: 1 }] : [];

    // Save a normal game of the same variant first.
    saveGameSession({
      version: 1,
      puzzle: {
        variant: dailyFeature.variant.kind,
        difficulty: 'Easy',
        seed: 12345,
        givens: blankGrid,
        solution: solvedGrid,
        regions,
        cages,
        report: {
          tier: 'Easy',
          score: 20,
          max_logic_tier: 1,
          requires_search: false,
          backtracks: 0,
          search_nodes: 0,
        },
      },
      values: blankGrid,
      notes: blankGrid,
      elapsedSeconds: 90,
      mistakes: 0,
      hintsUsed: 0,
      isDaily: false,
      savedAt: 1000,
    });

    // Save today's Daily Challenge afterwards.
    saveGameSession({
      version: 1,
      puzzle: {
        variant: dailyFeature.variant.kind,
        difficulty: dailyFeature.difficulty,
        seed: dailySeed,
        givens: blankGrid,
        solution: solvedGrid,
        regions,
        cages,
        report: {
          tier: dailyFeature.difficulty,
          score: 50,
          max_logic_tier: 2,
          requires_search: false,
          backtracks: 0,
          search_nodes: 0,
        },
      },
      values: blankGrid,
      notes: blankGrid,
      elapsedSeconds: 15,
      mistakes: 0,
      hintsUsed: 0,
      isDaily: true,
      savedAt: 2000,
    });

    // Both sessions coexist independently and primary saved game surfaces the newer Daily Challenge.
    expect(loadSavedGame(dailyFeature.variant.kind)?.puzzle.seed).toBe(12345);
    expect(loadSavedDailyGame(dailySeed)?.puzzle.seed).toBe(dailySeed);
    expect(loadPrimarySavedGame(dailySeed)?.isDaily).toBe(true);

    clearSavedDailyGame();
    expect(loadSavedDailyGame(dailySeed)).toBeNull();
    expect(loadPrimarySavedGame(dailySeed)?.puzzle.seed).toBe(12345);
  });

  it('gracefully ignores corrupted match history and daily date storage payloads', () => {
    localStorage.setItem('ninegrid_match_history', JSON.stringify([{ bad: true }, 'nope']));
    localStorage.setItem('ninegrid_daily_dates', JSON.stringify(['invalid-date', '2026-12-25']));

    expect(loadRecentMatches()).toEqual([]);
    expect(Array.from(loadDailyCompletedDates())).toEqual(['2026-12-25']);
  });

  it('loads legacy match history rows without seed/outcome/hintsUsed defaults intact', () => {
    localStorage.setItem(
      'ninegrid_match_history',
      JSON.stringify([
        {
          date: '2026-12-20',
          variant: 'Diagonal',
          difficulty: 'Hard',
          seconds: 310,
          mistakes: 1,
          isDaily: false,
        },
      ]),
    );

    const rows = loadRecentMatches();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      date: '2026-12-20',
      variant: 'Diagonal',
      difficulty: 'Hard',
      outcome: 'won',
      hintsUsed: 0,
      seconds: 310,
    });
    expect(rows[0].seed).toBeUndefined();
    expect(rows[0].id.length).toBeGreaterThan(0);
  });

  it('manages bookmarks with deduplication, inline notes, and automatic bestSeconds syncing', () => {
    recordCompletion('Classic', 'Hard', 280, {
      seed: 4242,
      mistakes: 0,
      hintsUsed: 1,
      dateStr: '2026-12-25',
    });

    // Starring a previously solved seed pre-fills its bestSeconds from match history.
    expect(toggleBookmark({ variant: 'Classic', difficulty: 'Hard', seed: 4242 })).toBe(true);
    expect(isPuzzleBookmarked('Classic', 'Hard', 4242)).toBe(true);

    const key = bookmarkKey('Classic', 'Hard', 4242);
    expect(loadBookmarks()[0]?.bestSeconds).toBe(280);

    // Updating a note trims whitespace and clamps length to 80 characters.
    const longNote = `  ${'很棒的XY翼题目'.repeat(20)}  `;
    const updated = updateBookmarkNote(key, longNote);
    expect(updated[0]?.note.length).toBeLessThanOrEqual(80);

    // Solving the same seed faster tightens the bookmark's bestSeconds automatically.
    recordCompletion('Classic', 'Hard', 195, {
      seed: 4242,
      mistakes: 0,
      hintsUsed: 0,
      dateStr: '2026-12-26',
    });
    expect(loadBookmarks()[0]?.bestSeconds).toBe(195);

    // Removing deletes the bookmark cleanly.
    removeBookmark(key);
    expect(isPuzzleBookmarked('Classic', 'Hard', 4242)).toBe(false);
    expect(loadBookmarks()).toHaveLength(0);
  });

  it('logs abandoned games only when the player has made real progress and computes progressPct', () => {
    const givens: number[] = Array.from({ length: 81 }, (_, i) => (i < 41 ? 1 : 0)); // 40 empty cells
    const untouchedValues = [...givens];
    const emptyNotes = Array.from({ length: 81 }, () => 0);

    expect(hasSessionProgress(givens, untouchedValues, emptyNotes)).toBe(false);
    expect(
      recordAbandonedGame('Classic', 'Medium', {
        seed: 1001,
        seconds: 12,
        mistakes: 0,
        hintsUsed: 0,
        givens,
        values: untouchedValues,
        notes: emptyNotes,
      }),
    ).toBeNull();
    expect(loadRecentMatches()).toHaveLength(0);

    // Fill 10 of the 40 empty cells (25% progress).
    const progressedValues = [...givens];
    for (let i = 41; i < 51; i++) {
      progressedValues[i] = 2;
    }

    expect(computeProgressPct(givens, progressedValues)).toBe(25);
    const abandoned = recordAbandonedGame('Classic', 'Medium', {
      seed: 1002,
      seconds: 95,
      mistakes: 2,
      hintsUsed: 1,
      givens,
      values: progressedValues,
      notes: emptyNotes,
      dateStr: '2026-12-26',
    });

    expect(abandoned).toMatchObject({
      variant: 'Classic',
      difficulty: 'Medium',
      seed: 1002,
      outcome: 'abandoned',
      progressPct: 25,
      seconds: 95,
      mistakes: 2,
      hintsUsed: 1,
    });
    expect(loadRecentMatches()[0]?.outcome).toBe('abandoned');
  });
});
