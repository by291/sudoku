/**
 * 前端零延迟同步规则冲突检测器（< 0.1ms），覆盖全部 5 种数独变体。
 *
 * 与 Rust `ConstraintSet` 保持严格一致的规则语义：
 * - 行 / 列 / 标准宫（或锯齿不规则宫）重复；
 * - 对角线变体的两条主对角线重复；
 * - 无马步变体的国际象棋日字格重复；
 * - 杀手变体的笼内数字重复、部分和已超目标和、以及满笼和值不匹配。
 */

import type { Puzzle } from './types';

const KNIGHT_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

/** 返回给定格子的所有国际象棋马步（日字格）合法邻居索引。 */
export function getKnightPeers(cell: number): number[] {
  const r = Math.floor(cell / 9);
  const c = cell % 9;
  const out: number[] = [];

  for (const [dr, dc] of KNIGHT_OFFSETS) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) {
      out.push(nr * 9 + nc);
    }
  }

  return out;
}

/** 返回给定格子在当前变体规则下的所有直接互斥邻居索引（不含自身）。 */
export function getPeerCells(
  puzzle: Pick<Puzzle, 'variant' | 'regions' | 'cages'>,
  cell: number,
): number[] {
  const peers = new Set<number>();
  const r = Math.floor(cell / 9);
  const c = cell % 9;

  // 1. 同行与同列。
  for (let i = 0; i < 9; i++) {
    peers.add(r * 9 + i);
    peers.add(i * 9 + c);
  }

  // 2. 同宫（锯齿变体按 `regions` 分组，其余变体按标准 3×3 宫）。
  if (puzzle.variant === 'Jigsaw' && puzzle.regions) {
    const targetRegion = puzzle.regions[cell];
    for (let i = 0; i < 81; i++) {
      if (puzzle.regions[i] === targetRegion) {
        peers.add(i);
      }
    }
  } else {
    const br = Math.floor(r / 3) * 3;
    const bc = Math.floor(c / 3) * 3;
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        peers.add((br + dr) * 9 + (bc + dc));
      }
    }
  }

  // 3. 对角线变体：若落在主/副对角线上，则整条对角线均为邻居。
  if (puzzle.variant === 'Diagonal') {
    if (r === c) {
      for (let i = 0; i < 9; i++) {
        peers.add(i * 9 + i);
      }
    }
    if (r + c === 8) {
      for (let i = 0; i < 9; i++) {
        peers.add(i * 9 + (8 - i));
      }
    }
  }

  // 4. 无马步变体：并入全部合法日字格邻居。
  if (puzzle.variant === 'AntiKnight') {
    for (const kp of getKnightPeers(cell)) {
      peers.add(kp);
    }
  }

  // 5. 杀手变体：同笼内的其它格子也不能重复。
  if (puzzle.variant === 'Killer') {
    for (const cage of puzzle.cages) {
      if (cage.cells.includes(cell)) {
        for (const other of cage.cells) {
          peers.add(other);
        }
        break;
      }
    }
  }

  peers.delete(cell);
  return Array.from(peers);
}

/** 同步计算当前盘面中所有违反规则的冲突格子集合（用于实时标红反馈）。 */
export function computeConflicts(
  puzzle: Pick<Puzzle, 'variant' | 'regions' | 'cages'>,
  board: number[],
): Set<number> {
  const conflicts = new Set<number>();

  // 1. 直接互斥邻居重复检测（覆盖行、列、宫/锯齿区、对角线、马步及同笼重复）。
  for (let cell = 0; cell < 81; cell++) {
    const val = board[cell];
    if (val === 0) {
      continue;
    }

    const peers = getPeerCells(puzzle, cell);
    for (const peer of peers) {
      if (board[peer] === val) {
        conflicts.add(cell);
        conflicts.add(peer);
      }
    }
  }

  // 2. 杀手数独算术和值检测：部分和超标或满笼总和不匹配时立即标红已填格。
  if (puzzle.variant === 'Killer') {
    for (const cage of puzzle.cages) {
      let sum = 0;
      let filledCount = 0;

      for (const cell of cage.cells) {
        const val = board[cell];
        if (val !== 0) {
          sum += val;
          filledCount++;
        }
      }

      const isFull = filledCount === cage.cells.length;
      const partialOverflow = !isFull && sum >= cage.sum && filledCount > 0;
      const fullMismatch = isFull && sum !== cage.sum;

      if (partialOverflow || fullMismatch) {
        for (const cell of cage.cells) {
          if (board[cell] !== 0) {
            conflicts.add(cell);
          }
        }
      }
    }
  }

  return conflicts;
}
