import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearSavedDailyGame,
  loadDailyCompletedDates,
  loadPrimarySavedGame,
  loadRecentMatches,
  loadSavedDailyGame,
  loadSavedGame,
  loadStats,
  recordCompletion,
  saveGameSession,
  statKey,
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
    expect(recent[0]).toEqual({
      date: '2026-12-25',
      variant: 'Killer',
      difficulty: 'Medium',
      seconds: 574,
      mistakes: 2,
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
});
