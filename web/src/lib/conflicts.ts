/**
 * Zero-latency synchronous rule conflict detector and candidate calculator (< 0.1ms)
 * covering all five Sudoku variants.
 *
 * Precomputes and caches 81-entry exclusion peer tables (module-level constants for
 * Classic/Diagonal/AntiKnight and WeakMap-cached tables for Jigsaw/Killer) so cell selection,
 * conflict checks, and candidate masks avoid repeated Set/Array churn on every keystroke.
 */

import type { Cage, VariantKind } from '@/lib/types';

export interface PuzzleGeometry {
  readonly variant: VariantKind;
  readonly regions: readonly number[] | null;
  readonly cages: readonly Cage[];
}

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

type PeerTable = ReadonlyArray<readonly number[]>;

/** Precomputed chess knight-move neighbor table for all 81 cells. */
const KNIGHT_PEER_TABLE: PeerTable = Array.from({ length: 81 }, (_, cell) => {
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
});

function buildPeerTable(
  variant: VariantKind,
  regions: readonly number[] | null,
  cages: readonly Cage[],
): PeerTable {
  // Pre-bucket Jigsaw cells by region id once in O(81) instead of scanning 81 cells per cell.
  let jigsawBuckets: number[][] | null = null;
  if (variant === 'Jigsaw' && regions && regions.length === 81) {
    jigsawBuckets = Array.from({ length: 9 }, () => []);
    for (let i = 0; i < 81; i++) {
      const rid = regions[i];
      if (rid >= 0 && rid < 9) {
        jigsawBuckets[rid].push(i);
      }
    }
  }

  // Pre-index Killer cage lookup by cell once in O(81) instead of linear cage scans per cell.
  let killerCageByCell: Array<readonly number[] | null> | null = null;
  if (variant === 'Killer' && cages.length > 0) {
    killerCageByCell = Array.from({ length: 81 }, () => null);
    for (const cage of cages) {
      for (const idx of cage.cells) {
        if (idx >= 0 && idx < 81) {
          killerCageByCell[idx] = cage.cells;
        }
      }
    }
  }

  return Array.from({ length: 81 }, (_, cell) => {
    const peers = new Set<number>();
    const r = Math.floor(cell / 9);
    const c = cell % 9;

    // 1. Row and column peers.
    for (let i = 0; i < 9; i++) {
      peers.add(r * 9 + i);
      peers.add(i * 9 + c);
    }

    // 2. Region peers: irregular partition for Jigsaw, standard 3×3 box otherwise.
    if (jigsawBuckets && regions) {
      const bucket = jigsawBuckets[regions[cell]];
      if (bucket) {
        for (const member of bucket) {
          peers.add(member);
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
    if (variant === 'Diagonal') {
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
    if (variant === 'AntiKnight') {
      for (const kp of KNIGHT_PEER_TABLE[cell]) {
        peers.add(kp);
      }
    }

    // 5. Intra-cage uniqueness peers for Killer Sudoku.
    if (killerCageByCell) {
      const cageCells = killerCageByCell[cell];
      if (cageCells) {
        for (const other of cageCells) {
          peers.add(other);
        }
      }
    }

    peers.delete(cell);
    return Array.from(peers);
  });
}

const CLASSIC_PEER_TABLE = buildPeerTable('Classic', null, []);
const DIAGONAL_PEER_TABLE = buildPeerTable('Diagonal', null, []);
const ANTIKNIGHT_PEER_TABLE = buildPeerTable('AntiKnight', null, []);

const jigsawPeerCache = new WeakMap<readonly number[], PeerTable>();
const killerPeerCache = new WeakMap<readonly Cage[], PeerTable>();

function getPeerTable(puzzle: PuzzleGeometry): PeerTable {
  if (puzzle.variant === 'Classic') {
    return CLASSIC_PEER_TABLE;
  }

  if (puzzle.variant === 'Diagonal') {
    return DIAGONAL_PEER_TABLE;
  }

  if (puzzle.variant === 'AntiKnight') {
    return ANTIKNIGHT_PEER_TABLE;
  }

  if (puzzle.variant === 'Jigsaw') {
    if (!puzzle.regions || puzzle.regions.length !== 81) {
      return CLASSIC_PEER_TABLE;
    }
    const cached = jigsawPeerCache.get(puzzle.regions);
    if (cached) {
      return cached;
    }
    const built = buildPeerTable('Jigsaw', puzzle.regions, []);
    jigsawPeerCache.set(puzzle.regions, built);
    return built;
  }

  if (puzzle.cages.length === 0) {
    return CLASSIC_PEER_TABLE;
  }
  const cached = killerPeerCache.get(puzzle.cages);
  if (cached) {
    return cached;
  }
  const built = buildPeerTable('Killer', null, puzzle.cages);
  killerPeerCache.set(puzzle.cages, built);
  return built;
}

/** Returns all in-bounds chess knight-move neighbor indices for `cell`. */
export function getKnightPeers(cell: number): readonly number[] {
  return KNIGHT_PEER_TABLE[cell] ?? [];
}

/** Returns all direct exclusion peers of `cell` under the active variant rules (excluding self). */
export function getPeerCells(puzzle: PuzzleGeometry, cell: number): readonly number[] {
  return getPeerTable(puzzle)[cell] ?? [];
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
  const table = getPeerTable(puzzle);
  const masks = Array.from({ length: 81 }, () => 0);

  for (let cell = 0; cell < 81; cell++) {
    if ((board[cell] ?? 0) !== 0) {
      continue;
    }

    let blocked = 0;
    const peers = table[cell];
    for (let i = 0; i < peers.length; i++) {
      const peerVal = board[peers[i]] ?? 0;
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
  const table = getPeerTable(puzzle);

  // 1. Pairwise peer duplicate detection using the cached 81-entry peer table (check forward edges only).
  for (let cell = 0; cell < 81; cell++) {
    const val = board[cell];
    if (val === 0) {
      continue;
    }

    const peers = table[cell];
    for (let i = 0; i < peers.length; i++) {
      const peer = peers[i];
      if (peer > cell && board[peer] === val) {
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
