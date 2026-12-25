import { describe, expect, it } from 'vitest';
import { computeConflicts, getPeerCells } from './conflicts';
import type { Puzzle } from './types';

function emptyBoard(): number[] {
  return new Array(81).fill(0);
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
    board[4] = 5; // 同行冲突
    board[10] = 7;
    board[20] = 7; // 同宫冲突
    board[27] = 3;
    board[72] = 3; // 同列冲突

    const conflicts = computeConflicts(puzzle, board);
    expect([...conflicts].sort((a, b) => a - b)).toEqual([0, 4, 10, 20, 27, 72]);
  });

  it('flags Diagonal main and anti-diagonal duplicates', () => {
    const puzzle: Pick<Puzzle, 'variant' | 'regions' | 'cages'> = {
      variant: 'Diagonal',
      regions: null,
      cages: [],
    };
    const board = emptyBoard();
    board[0] = 9;
    board[40] = 9; // 主对角线冲突 (0,0) 与 (4,4)
    board[8] = 4;
    board[72] = 4; // 副对角线冲突 (0,8) 与 (8,0)

    const conflicts = computeConflicts(puzzle, board);
    expect(conflicts.has(0)).toBe(true);
    expect(conflicts.has(40)).toBe(true);
    expect(conflicts.has(8)).toBe(true);
    expect(conflicts.has(72)).toBe(true);
  });

  it('flags Jigsaw duplicates inside custom irregular regions', () => {
    // 构造一个把 (0,0) 和 (1,4) 放进同一区 0 的自定义映射（两格不同行、不同列、不同标准宫）。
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
    expect(peers).toContain(21); // (2,3) 距 (4,4) 为日字格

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
        // 3 格笼目标和 12：只填 2 格 [8, 7] 就已超和（15 > 12），必须立刻标红。
        { cells: [0, 1, 2], sum: 12 },
        // 2 格笼目标和 9：填满 [3, 4] 和为 7 != 9，必须标红。
        { cells: [18, 19], sum: 9 },
        // 2 格笼目标和 10：同笼重复 [5, 5]（虽不同行但同笼，且同列/同宫）必须标红。
        { cells: [30, 39], sum: 10 },
      ],
    };

    const board = emptyBoard();
    board[0] = 8;
    board[1] = 7; // 部分和 15 > 12
    board[18] = 3;
    board[19] = 4; // 满笼和 7 != 9
    board[30] = 5;
    board[39] = 5; // 笼内重复

    const conflicts = computeConflicts(puzzle, board);
    expect(conflicts.has(0)).toBe(true);
    expect(conflicts.has(1)).toBe(true);
    expect(conflicts.has(18)).toBe(true);
    expect(conflicts.has(19)).toBe(true);
    expect(conflicts.has(30)).toBe(true);
    expect(conflicts.has(39)).toBe(true);
  });
});
