/**
 * Unit tests for pure 81-cell Sudoku board domain operations (`boardOperations.ts`).
 */

import { describe, expect, it } from 'vitest';
import type { Puzzle } from '@/lib/types';
import {
  areAllEmptyCellsNoted,
  computeToggledAllNotes,
  createEmptyGrid,
  findFirstEmptyCell,
  isBoardSolved,
  placeDigitWithPeerNoteCleanup,
} from './boardOperations';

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

function makePuzzle(variant: Puzzle['variant'] = 'Classic'): Puzzle {
  return {
    variant,
    difficulty: 'Easy',
    seed: 1001,
    givens: [...SAMPLE_GIVENS],
    solution: [...SAMPLE_SOLUTION],
    regions: null,
    cages: [],
    report: {
      tier: 'Easy',
      score: 40,
      maxLogicTier: 1,
      requiresSearch: false,
      backtracks: 0,
      searchNodes: 0,
    },
  };
}

describe('pure boardOperations', () => {
  it('finds the first empty cell and detects exact victory against puzzle solution', () => {
    const puzzle = makePuzzle();

    expect(findFirstEmptyCell(puzzle.givens)).toBe(2);
    expect(findFirstEmptyCell(puzzle.solution)).toBe(0);

    expect(isBoardSolved(puzzle, puzzle.givens)).toBe(false);
    expect(isBoardSolved(puzzle, puzzle.solution)).toBe(true);
  });

  it('places a digit, clears target notes, and strips that digit from peer notes only', () => {
    const puzzle = makePuzzle();
    const notes = createEmptyGrid();

    // Cell 2 (r0c2) target carries notes {4, 6}; row peer cell 3 (r0c3) carries {4, 6};
    // non-peer cell 40 (r4c4) also carries {4, 6}.
    const mask46 = (1 << 3) | (1 << 5);
    notes[2] = mask46;
    notes[3] = mask46;
    notes[40] = mask46;

    const result = placeDigitWithPeerNoteCleanup(puzzle, puzzle.givens, notes, 2, 4);

    expect(result.values[2]).toBe(4);
    expect(result.notes[2]).toBe(0);
    // Row peer loses bit 4 while keeping bit 6.
    expect(result.notes[3]).toBe(1 << 5);
    // Non-peer keeps both bits untouched.
    expect(result.notes[40]).toBe(mask46);
  });

  it('fills legal candidates when empty cells lack notes and clears all notes once every empty cell is noted', () => {
    const puzzle = makePuzzle();
    const emptyNotes = createEmptyGrid();

    expect(areAllEmptyCellsNoted(puzzle.givens, emptyNotes)).toBe(false);

    const filled = computeToggledAllNotes(puzzle, puzzle.givens, emptyNotes);
    expect(areAllEmptyCellsNoted(puzzle.givens, filled)).toBe(true);
    // Cell 2 (r0c2) must include its true solution digit 4 in legal candidates.
    expect(filled[2] & (1 << 3)).not.toBe(0);

    const cleared = computeToggledAllNotes(puzzle, puzzle.givens, filled);
    expect(areAllEmptyCellsNoted(puzzle.givens, cleared)).toBe(false);
    expect(cleared.every((mask) => mask === 0)).toBe(true);
  });
});
