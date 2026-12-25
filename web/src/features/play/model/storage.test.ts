import { beforeEach, describe, expect, it } from 'vitest';
import {
  loadDailyCompletedDates,
  loadRecentMatches,
  loadStats,
  recordCompletion,
  statKey,
} from './storage';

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

  it('gracefully ignores corrupted match history and daily date storage payloads', () => {
    localStorage.setItem('ninegrid_match_history', JSON.stringify([{ bad: true }, 'nope']));
    localStorage.setItem('ninegrid_daily_dates', JSON.stringify(['invalid-date', '2026-12-25']));

    expect(loadRecentMatches()).toEqual([]);
    expect(Array.from(loadDailyCompletedDates())).toEqual(['2026-12-25']);
  });
});
