import { beforeEach, describe, expect, it } from 'vitest';
import type { Puzzle } from '@/shared/types/sudoku';
import { computeDailySeed } from './dailySeed';
import { createInitialGameState, gameReducer } from './gameState';
import { loadSavedGame, loadStats } from './storage';

const SAMPLE_GIVENS = [
  5, 3, 0, 0, 7, 0, 0, 0, 0, 6, 0, 0, 1, 9, 5, 0, 0, 0, 0, 9, 8, 0, 0, 0, 0, 6, 0, 8, 0, 0, 0, 6, 0,
  0, 0, 3, 4, 0, 0, 8, 0, 3, 0, 0, 1, 7, 0, 0, 0, 2, 0, 0, 0, 6, 0, 6, 0, 0, 0, 0, 2, 8, 0, 0, 0, 0,
  4, 1, 9, 0, 0, 5, 0, 0, 0, 0, 8, 0, 0, 7, 9,
];

const SAMPLE_SOLUTION = [
  5, 3, 4, 6, 7, 8, 9, 1, 2, 6, 7, 2, 1, 9, 5, 3, 4, 8, 1, 9, 8, 3, 4, 2, 5, 6, 7, 8, 5, 9, 7, 6, 1,
  4, 2, 3, 4, 2, 6, 8, 5, 3, 7, 9, 1, 7, 1, 3, 9, 2, 4, 8, 5, 6, 9, 6, 1, 5, 3, 7, 2, 8, 4, 2, 8, 7,
  4, 1, 9, 6, 3, 5, 3, 4, 5, 2, 8, 6, 7, 1, 9,
];

function makeSamplePuzzle(): Puzzle {
  return {
    variant: 'Classic',
    difficulty: 'Easy',
    seed: 1001,
    givens: [...SAMPLE_GIVENS],
    solution: [...SAMPLE_SOLUTION],
    regions: null,
    cages: [],
    report: {
      tier: 'Easy',
      score: 40,
      max_logic_tier: 1,
      requires_search: false,
      backtracks: 0,
      search_nodes: 0,
    },
  };
}

describe('Play workspace state, daily seed, and storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('cleans peer notes automatically on digit placement and restores them on undo', () => {
    let state = createInitialGameState();
    state = gameReducer(state, { type: 'LOAD_PUZZLE', puzzle: makeSamplePuzzle() });

    state = gameReducer(state, { type: 'SELECT_CELL', cell: 3 });
    state = gameReducer(state, { type: 'INPUT_DIGIT', digit: 4, asNote: true });
    state = gameReducer(state, { type: 'INPUT_DIGIT', digit: 6, asNote: true });
    expect(state.notes[3] & (1 << 3)).not.toBe(0);

    state = gameReducer(state, { type: 'SELECT_CELL', cell: 2 });
    state = gameReducer(state, { type: 'INPUT_DIGIT', digit: 4 });
    expect(state.values[2]).toBe(4);
    expect(state.notes[3] & (1 << 3)).toBe(0);
    expect(state.notes[3] & (1 << 5)).not.toBe(0);

    state = gameReducer(state, { type: 'UNDO' });
    expect(state.values[2]).toBe(0);
    expect(state.notes[3] & (1 << 3)).not.toBe(0);
  });

  it('supports undo and redo stacks and clears redo on new edit', () => {
    let state = createInitialGameState();
    state = gameReducer(state, { type: 'LOAD_PUZZLE', puzzle: makeSamplePuzzle() });
    state = gameReducer(state, { type: 'SELECT_CELL', cell: 2 });
    state = gameReducer(state, { type: 'INPUT_DIGIT', digit: 4 });
    state = gameReducer(state, { type: 'ERASE_CELL' });

    state = gameReducer(state, { type: 'UNDO' });
    expect(state.values[2]).toBe(4);

    state = gameReducer(state, { type: 'UNDO' });
    expect(state.values[2]).toBe(0);

    state = gameReducer(state, { type: 'REDO' });
    expect(state.values[2]).toBe(4);

    state = gameReducer(state, { type: 'SELECT_CELL', cell: 3 });
    state = gameReducer(state, { type: 'INPUT_DIGIT', digit: 6 });
    expect(state.future.length).toBe(0);
  });

  it('handles two-stage hint flow (direction -> reveal) and mistake feedback', () => {
    let state = createInitialGameState();
    state = gameReducer(state, { type: 'LOAD_PUZZLE', puzzle: makeSamplePuzzle() });

    state = gameReducer(state, {
      type: 'SET_HINT',
      detail: {
        kind: 'LogicalPlacement',
        primary_technique: 'HiddenSingle',
        prerequisite_techniques: [],
        focus_cells: [0, 1, 2],
        target_cell: 2,
        value: 4,
        eliminations: [],
        links: [],
      },
    });

    expect(state.activeHint?.stage).toBe('direction');
    expect(state.values[2]).toBe(0);

    state = gameReducer(state, { type: 'REVEAL_HINT' });
    expect(state.values[2]).toBe(4);
    expect(state.activeHint).toBeNull();

    state = gameReducer(state, {
      type: 'SET_HINT',
      detail: { kind: 'MistakeFound', wrong_cells: [3] },
    });
    expect(state.activeHint?.detail.kind).toBe('MistakeFound');
  });

  it('detects victory when final missing digit matches solution', () => {
    const almostSolved = [...SAMPLE_SOLUTION];
    almostSolved[2] = 0;

    let state = createInitialGameState();
    state = gameReducer(state, {
      type: 'RESTORE_SESSION',
      puzzle: makeSamplePuzzle(),
      values: almostSolved,
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 95,
      mistakes: 0,
      hintsUsed: 0,
      isDaily: false,
    });

    state = gameReducer(state, { type: 'SELECT_CELL', cell: 2 });
    state = gameReducer(state, { type: 'INPUT_DIGIT', digit: 4 });
    expect(state.status).toBe('won');

    state = gameReducer(state, { type: 'TICK' });
    expect(state.elapsedSeconds).toBe(95);
  });

  it('computes deterministic daily seeds across date, variant, and difficulty', () => {
    const a = computeDailySeed('2026-12-25', 'Killer', 'Hard');
    const b = computeDailySeed('2026-12-25', 'Killer', 'Hard');
    const c = computeDailySeed('2026-12-26', 'Killer', 'Hard');
    const d = computeDailySeed('2026-12-25', 'Classic', 'Hard');

    expect(a).toBe(b);
    expect(a).toBeGreaterThan(0);
    expect(Number.isSafeInteger(a)).toBe(true);
    expect(a).not.toBe(c);
    expect(a).not.toBe(d);
  });

  it('recovers cleanly from corrupted or mismatched localStorage payloads', () => {
    localStorage.setItem('moge_sudoku_session_Classic', '{not-valid-json');
    localStorage.setItem('moge_sudoku_stats', JSON.stringify({ version: 999, broken: true }));

    expect(() => loadSavedGame('Classic')).not.toThrow();
    expect(loadSavedGame('Classic')).toBeNull();

    expect(() => loadStats()).not.toThrow();
    expect(loadStats()).toEqual({});

    // Schema-drifted version 1 payload missing puzzle.cages / puzzle.report / finite numbers must be rejected.
    localStorage.setItem(
      'moge_sudoku_session_Killer',
      JSON.stringify({
        version: 1,
        values: Array.from({ length: 81 }, () => 0),
        notes: Array.from({ length: 81 }, () => 0),
        elapsedSeconds: 'not-a-number',
        puzzle: {
          variant: 'Classic', // Mismatched variant stored under Killer key
          givens: Array.from({ length: 81 }, () => 0),
          solution: Array.from({ length: 81 }, () => 1),
        },
      }),
    );
    expect(loadSavedGame('Killer')).toBeNull();

    // Stats containing NaN or negative counts must be discarded.
    localStorage.setItem(
      'moge_sudoku_stats',
      JSON.stringify({
        version: 1,
        stats: {
          'Classic:Easy': { completedCount: -3, bestSeconds: -5 },
          'Killer:Hard': { completedCount: 2, bestSeconds: 180 },
        },
      }),
    );
    expect(loadStats()).toEqual({
      'Killer:Hard': { completedCount: 2, bestSeconds: 180 },
    });
  });
});
