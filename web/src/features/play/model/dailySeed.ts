/**
 * Deterministic Daily Challenge seed computation.
 *
 * Hashes `YYYY-MM-DD + variant + difficulty` via FNV-1a 64-bit and folds into a 50-bit
 * positive safe integer so Web and future Android builds generate identical daily puzzles.
 */

import type { Difficulty, VariantKind } from '@/shared/types/sudoku';

/** Returns the local calendar date formatted as `YYYY-MM-DD`. */
export function todayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Computes a deterministic 50-bit positive seed for a daily puzzle slot. */
export function computeDailySeed(
  dateStr: string,
  variant: VariantKind,
  difficulty: Difficulty,
): number {
  const input = `moge-sudoku:${dateStr}:${variant}:${difficulty}`;

  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;

  for (let i = 0; i < input.length; i++) {
    hash ^= BigInt(input.charCodeAt(i));
    hash = BigInt.asUintN(64, hash * prime);
  }

  const safe50 = Number(hash & ((1n << 50n) - 1n));
  return safe50 === 0 ? 1 : safe50;
}

/** Formats elapsed seconds as `MM:SS`. */
export function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
