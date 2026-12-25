/**
 * Deterministic Daily Challenge seed, date formatting, and rotation helpers.
 *
 * Hashes `YYYY-MM-DD + variant + difficulty` via FNV-1a 64-bit and folds into a 50-bit
 * positive safe integer so Web and future Android builds generate identical daily puzzles.
 */

import { VARIANT_LIST, type VariantMeta } from '@/shared/constants/variants';
import type { Difficulty, VariantKind } from '@/shared/types/sudoku';

/** Formats a local `Date` instance as `YYYY-MM-DD`. */
export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Returns today's local calendar date formatted as `YYYY-MM-DD`. */
export function todayDateString(): string {
  return formatLocalDate(new Date());
}

/** Formats `YYYY-MM-DD` as compact `MM.DD` for UI badges. */
export function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  return parts.length === 3 ? `${parts[1]}.${parts[2]}` : dateStr;
}

/** Returns an ordered array of the last `days` calendar date strings ending with today. */
export function recentDateStrings(days: number, anchorDate = new Date()): string[] {
  const out: string[] = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    const d = new Date(anchorDate);
    d.setDate(anchorDate.getDate() - offset);
    out.push(formatLocalDate(d));
  }
  return out;
}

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
