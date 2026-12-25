/**
 * 每日一题确定性种子生成器。
 *
 * 将 `YYYY-MM-DD + variant + difficulty` 通过 FNV-1a 64 位哈希折叠为 50 位安全正整数，
 * 确保同一天所有玩家、以及未来的 Android 端都会生成字节级完全相同的每日挑战题目。
 */

import type { Difficulty, VariantKind } from '../engine/types';

/** 返回本地时区的 `YYYY-MM-DD` 日期字符串。 */
export function todayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 计算确定性每日挑战种子（50 位以内正整数，JS 与 Rust `u64` 间无损往返）。 */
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

  // 折叠到 50 位安全正整数区间 [1, 2^50]。
  const safe50 = Number(hash & ((1n << 50n) - 1n));
  return safe50 === 0 ? 1 : safe50;
}
