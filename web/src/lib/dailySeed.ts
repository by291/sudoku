/**
 * Deterministic Daily Challenge variant rotation and 50-bit seed helpers.
 *
 * Hashes `ninegrid:YYYY-MM-DD:variant:difficulty` via FNV-1a 64-bit and folds into a 50-bit
 * positive safe integer so Web and Android clients compute identical seeds to Rust
 * `sudoku_core::compute_daily_info` (verified by `wasmContract.test.ts`).
 */

import type { Difficulty, VariantKind } from '@/lib/types';
import { VARIANT_LIST, type VariantMeta } from '@/lib/variants';

/** Deterministically rotates the featured Daily Challenge variant by calendar date. */
export function getDailyFeaturedVariant(dateStr: string): {
  variant: VariantMeta;
  difficulty: Difficulty;
} {
  let hash = 0;

  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) >>> 0;
  }

  const variant = VARIANT_LIST[hash % VARIANT_LIST.length];

  return { variant, difficulty: 'Medium' };
}

/** Computes a deterministic 50-bit positive safe-integer seed for a daily puzzle slot. */
export function computeDailySeed(
  dateStr: string,
  variant: VariantKind,
  difficulty: Difficulty,
): number {
  const input = `ninegrid:${dateStr}:${variant}:${difficulty}`;

  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;

  for (let i = 0; i < input.length; i++) {
    hash ^= BigInt(input.charCodeAt(i));
    hash = BigInt.asUintN(64, hash * prime);
  }

  const safe50 = Number(hash & ((1n << 50n) - 1n));

  return safe50 === 0 ? 1 : safe50;
}
