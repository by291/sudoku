/**
 * Unit tests for `createValidatedStorage` version-envelope enforcement and v3 `zod/v4-mini`
 * persistence schemas (`LessonIdSchema`, `SavedBoardSessionSchema`, `DailySavedSessionSchema`).
 */

import { z } from 'zod';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DailySavedSessionSchema,
  LessonIdSchema,
  SavedBoardSessionSchema,
  type Puzzle,
} from '@/lib/schemas';
import { createValidatedStorage } from './zodStorage';

function makeClassicPuzzle(): Puzzle {
  return {
    variant: 'Classic',
    difficulty: 'Easy',
    seed: 42,
    givens: Array.from({ length: 81 }, (_, i) => (i === 0 ? 5 : 0)),
    solution: Array.from({ length: 81 }, (_, i) => (i % 9) + 1),
    regions: null,
    cages: [],
    report: {
      tier: 'Easy',
      score: 25,
      maxLogicTier: 1,
      requiresSearch: false,
      backtracks: 0,
      searchNodes: 0,
    },
  };
}

describe('createValidatedStorage & v3 zod/v4-mini schemas', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('hydrates matching version envelopes and rejects mismatched, missing, or malformed payloads', () => {
    const schema = z.object({ count: z.number().int() });
    const storage = createValidatedStorage(schema, 3);

    // 1. Valid version 3 envelope hydrates cleanly.
    localStorage.setItem('test_v3', JSON.stringify({ state: { count: 7 }, version: 3 }));
    expect(storage.getItem('test_v3')).toEqual({ state: { count: 7 }, version: 3 });

    // 2. Legacy version 2 envelope or missing version is rejected cleanly.
    localStorage.setItem('test_v2', JSON.stringify({ state: { count: 7 }, version: 2 }));
    expect(storage.getItem('test_v2')).toBeNull();

    localStorage.setItem('test_no_ver', JSON.stringify({ state: { count: 7 } }));
    expect(storage.getItem('test_no_ver')).toBeNull();

    // 3. Corrupted JSON never throws during hydration.
    localStorage.setItem('test_corrupt', '{not-valid-json');
    expect(storage.getItem('test_corrupt')).toBeNull();
  });

  it('rejects unknown or deleted lesson IDs via LessonIdSchema', () => {
    const schema = z.object({ completedLessons: z.array(LessonIdSchema) });
    const storage = createValidatedStorage(schema, 3);

    localStorage.setItem(
      'lessons_bad',
      JSON.stringify({ state: { completedLessons: ['xy-chain', 'deleted-lesson'] }, version: 3 }),
    );
    expect(storage.getItem('lessons_bad')).toBeNull();

    localStorage.setItem(
      'lessons_ok',
      JSON.stringify({
        state: { completedLessons: ['xy-chain', 'killer-rule-of-45'] },
        version: 3,
      }),
    );
    expect(storage.getItem('lessons_ok')).toEqual({
      state: { completedLessons: ['xy-chain', 'killer-rule-of-45'] },
      version: 3,
    });
  });

  it('validates clean v3 board sessions without inner version/isDaily and requires YYYY-MM-DD on daily sessions', () => {
    const baseSession = {
      puzzle: makeClassicPuzzle(),
      values: Array.from({ length: 81 }, () => 0),
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 120,
      mistakes: 1,
      hintsUsed: 0,
      savedAt: 1_700_000_000_000,
    };

    expect(SavedBoardSessionSchema.safeParse(baseSession).success).toBe(true);
    expect(
      SavedBoardSessionSchema.safeParse({
        ...baseSession,
        values: [0, 0, 0],
      }).success,
    ).toBe(false);

    expect(DailySavedSessionSchema.safeParse(baseSession).success).toBe(false);
    expect(
      DailySavedSessionSchema.safeParse({
        ...baseSession,
        date: '2026/12/26',
      }).success,
    ).toBe(false);
    expect(
      DailySavedSessionSchema.safeParse({
        ...baseSession,
        date: '2026-12-26',
      }).success,
    ).toBe(true);
  });
});
