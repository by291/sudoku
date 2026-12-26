import { describe, expect, it } from 'vitest';
import type { Puzzle } from '@/lib/types';
import { computeCandidateMasks, computeConflicts, getPeerCells } from './conflicts';

function emptyBoard(): number[] {
  return Array.from({ length: 81 }, () => 0);
}

describe('computeConflicts (all 5 variants)', () => {
  it('flags Classic row, column, and 3x3 box duplicates', () => {
    const puzzle: Pick<Puzzle, 'variant' | 'regions' | 'cages'> = {
      variant: 'Classic',
      regions: null,
      cages: [],
    };
    const board = emptyBoard();
    board[0] = 5;
    board[4] = 5; // Same row
    board[10] = 7;
    board[20] = 7; // Same 3x3 box
    board[27] = 3;
    board[72] = 3; // Same column

    const conflicts = computeConflicts(puzzle, board);
    expect([...conflicts].toSorted((a, b) => a - b)).toEqual([0, 4, 10, 20, 27, 72]);
  });

  it('flags Diagonal main and anti-diagonal duplicates', () => {
    const puzzle: Pick<Puzzle, 'variant' | 'regions' | 'cages'> = {
      variant: 'Diagonal',
      regions: null,
      cages: [],
    };
    const board = emptyBoard();
    board[0] = 9;
    board[40] = 9; // Main diagonal
    board[8] = 4;
    board[72] = 4; // Anti-diagonal

    const conflicts = computeConflicts(puzzle, board);
    expect(conflicts.has(0)).toBe(true);
    expect(conflicts.has(40)).toBe(true);
    expect(conflicts.has(8)).toBe(true);
    expect(conflicts.has(72)).toBe(true);
  });

  it('flags Jigsaw duplicates inside custom irregular regions', () => {
    const regions = Array.from({ length: 81 }, (_, i) => Math.floor(i / 9));
    regions[1 * 9 + 4] = 0;

    const puzzle: Pick<Puzzle, 'variant' | 'regions' | 'cages'> = {
      variant: 'Jigsaw',
      regions,
      cages: [],
    };
    const board = emptyBoard();
    board[0] = 6;
    board[13] = 6;

    const conflicts = computeConflicts(puzzle, board);
    expect(conflicts.has(0)).toBe(true);
    expect(conflicts.has(13)).toBe(true);
  });

  it('flags Anti-Knight knight-move duplicates and exposes knight peers', () => {
    const puzzle: Pick<Puzzle, 'variant' | 'regions' | 'cages'> = {
      variant: 'AntiKnight',
      regions: null,
      cages: [],
    };
    const peers = getPeerCells(puzzle, 40);
    expect(peers.length).toBe(28);
    expect(peers).toContain(21);

    const board = emptyBoard();
    board[40] = 2;
    board[21] = 2;

    const conflicts = computeConflicts(puzzle, board);
    expect(conflicts.has(40)).toBe(true);
    expect(conflicts.has(21)).toBe(true);
  });

  it('flags Killer cage duplicate, partial sum overflow, and full-cage sum mismatch', () => {
    const puzzle: Pick<Puzzle, 'variant' | 'regions' | 'cages'> = {
      variant: 'Killer',
      regions: null,
      cages: [
        { cells: [0, 1, 2], sum: 12 },
        { cells: [18, 19], sum: 9 },
        { cells: [30, 39], sum: 10 },
      ],
    };

    const board = emptyBoard();
    board[0] = 8;
    board[1] = 7; // Partial sum 15 > 12
    board[18] = 3;
    board[19] = 4; // Completed cage 7 != 9
    board[30] = 5;
    board[39] = 5; // Duplicate digit in cage

    const conflicts = computeConflicts(puzzle, board);
    expect(conflicts.has(0)).toBe(true);
    expect(conflicts.has(1)).toBe(true);
    expect(conflicts.has(18)).toBe(true);
    expect(conflicts.has(19)).toBe(true);
    expect(conflicts.has(30)).toBe(true);
    expect(conflicts.has(39)).toBe(true);
  });

  it('computes peer-derived candidate masks across variants and intersects overrides safely', () => {
    const puzzle: Pick<Puzzle, 'variant' | 'regions' | 'cages'> = {
      variant: 'AntiKnight',
      regions: null,
      cages: [],
    };
    const board = emptyBoard();
    board[40] = 7;

    // Cell 21 is a knight move away from center cell 40, so digit 7 must be excluded.
    const masks = computeCandidateMasks(puzzle, board, { 21: [1, 7, 9] });
    expect(masks[40]).toBe(0);
    expect(masks[21]).toBe((1 << 0) | (1 << 8));
  });

  it('reuses WeakMap-cached peer tables when called with identical immutable Jigsaw/Killer geometry', () => {
    const regions = Array.from({ length: 81 }, (_, i) => Math.floor(i / 9));
    const cages = [{ cells: [0, 1, 2], sum: 12 }];

    const jigsawFirst = getPeerCells({ variant: 'Jigsaw', regions, cages: [] }, 0);
    const jigsawSecond = getPeerCells({ variant: 'Jigsaw', regions, cages: [] }, 0);
    expect(jigsawSecond).toBe(jigsawFirst);

    const killerFirst = getPeerCells({ variant: 'Killer', regions: null, cages }, 0);
    const killerSecond = getPeerCells({ variant: 'Killer', regions: null, cages }, 0);
    expect(killerSecond).toBe(killerFirst);
  });
});
