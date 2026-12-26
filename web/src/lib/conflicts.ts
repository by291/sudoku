/**
 * Zero-latency synchronous rule conflict detector and candidate calculator (< 0.1ms)
 * covering all five Sudoku variants.
 *
 * Mirrors the exact exclusion semantics of Rust `sudoku_core::model::ConstraintSet` so
 * keystroke conflict feedback and candidate generation never wait on a Web Worker round-trip:
 * - Row, column, and standard 3×3 box (or Jigsaw irregular region) duplicates;
 * - Main and anti-diagonal duplicates for Diagonal Sudoku;
 * - Chess knight-move duplicates for Anti-Knight Sudoku;
 * - Intra-cage duplicates, partial sum overflows, and completed sum mismatches for Killer Sudoku.
 */

import type { Puzzle } from '@/lib/types';

type PuzzleGeometry = Pick<Puzzle, 'variant' | 'regions' | 'cages'>;

const ALL_DIGITS_MASK = 0b1_1111_1111;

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

/** Returns all in-bounds chess knight-move neighbor indices for `cell`. */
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

/** Returns all direct exclusion peers of `cell` under the active variant rules (excluding self). */
export function getPeerCells(puzzle: PuzzleGeometry, cell: number): number[] {
  const peers = new Set<number>();
  const r = Math.floor(cell / 9);
  const c = cell % 9;

  // 1. Row and column peers.
  for (let i = 0; i < 9; i++) {
    peers.add(r * 9 + i);
    peers.add(i * 9 + c);
  }

  // 2. Region peers: irregular partition for Jigsaw, standard 3×3 box otherwise.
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

  // 3. Main and anti-diagonal peers for Diagonal Sudoku.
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

  // 4. Knight-move peers for Anti-Knight Sudoku.
  if (puzzle.variant === 'AntiKnight') {
    for (const kp of getKnightPeers(cell)) {
      peers.add(kp);
    }
  }

  // 5. Intra-cage uniqueness peers for Killer Sudoku.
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

/**
 * Computes peer-derived 9-bit candidate masks for every empty cell under the active variant rules.
 *
 * Optional `overrides` restrict specific cells to a subset of digits (intersected with peer-legal
 * candidates so overrides can never inject an illegal digit into Academy demonstrations).
 */
export function computeCandidateMasks(
  puzzle: PuzzleGeometry,
  board: readonly number[],
  overrides?: Readonly<Record<number, readonly number[]>>,
): number[] {
  const masks = Array.from({ length: 81 }, () => 0);

  for (let cell = 0; cell < 81; cell++) {
    if ((board[cell] ?? 0) !== 0) {
      continue;
    }

    let blocked = 0;
    for (const peer of getPeerCells(puzzle, cell)) {
      const peerVal = board[peer] ?? 0;
      if (peerVal !== 0) {
        blocked |= 1 << (peerVal - 1);
      }
    }

    let mask = ALL_DIGITS_MASK & ~blocked;

    if (overrides && overrides[cell]) {
      let overrideMask = 0;
      for (const digit of overrides[cell]) {
        overrideMask |= 1 << (digit - 1);
      }
      mask &= overrideMask;
    }

    masks[cell] = mask;
  }

  return masks;
}

/** Computes the set of all cells currently violating any active variant rule. */
export function computeConflicts(puzzle: PuzzleGeometry, board: readonly number[]): Set<number> {
  const conflicts = new Set<number>();

  // 1. Pairwise peer duplicate detection across all active variant constraints.
  for (let cell = 0; cell < 81; cell++) {
    const val = board[cell];
    if (val === 0) {
      continue;
    }

    for (const peer of getPeerCells(puzzle, cell)) {
      if (board[peer] === val) {
        conflicts.add(cell);
        conflicts.add(peer);
      }
    }
  }

  // 2. Killer arithmetic validation: flag partial sum overflows and full-cage sum mismatches.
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
