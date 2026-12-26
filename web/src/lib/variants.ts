/**
 * User-facing metadata, display labels, O(1) lookup helpers, and canonical static sample boards
 * shared across Home, Modes, Play, Archive, and Records.
 */

import type { Cage, Difficulty, VariantKind } from '@/lib/types';

export interface VariantMeta {
  kind: VariantKind;
  name: string;
  /** Concise label for compact filter pills across Archive and mobile layouts. */
  shortName: string;
  shortRule: string;
  fullRule: string;
}

export const VARIANT_LIST: readonly VariantMeta[] = [
  {
    kind: 'Classic',
    name: '经典数独',
    shortName: '经典',
    shortRule: '每行、每列、每个 3×3 宫填满 1–9 不重复',
    fullRule:
      '标准 9×9 数独规则：每一行、每一列以及每一个粗线 3×3 宫内，数字 1 到 9 各出现恰好一次。',
  },
  {
    kind: 'Diagonal',
    name: '对角线数独',
    shortName: '对角线',
    shortRule: '经典规则 + 两条主对角线也不重复 1–9',
    fullRule:
      '在经典数独基础上，两条贯穿棋盘的主对角线（左上到右下、右上到左下）也必须包含 1 到 9 且互不重复。',
  },
  {
    kind: 'Killer',
    name: '杀手数独',
    shortName: '杀手',
    shortRule: '虚线笼内数字不重复，且之和等于左上角数字',
    fullRule:
      '满足经典数独规则，同时每个虚线笼子内所填数字互不重复，且所有数字之和必须等于笼子左上角标注的总和。',
  },
  {
    kind: 'Jigsaw',
    name: '锯齿数独',
    shortName: '锯齿',
    shortRule: '9 个不规则彩色连通宫替代标准 3×3 宫',
    fullRule: '每行、每列以及每一个粗线围成的 9 格不规则区域内，数字 1 到 9 各出现恰好一次。',
  },
  {
    kind: 'AntiKnight',
    name: '无马步数独',
    shortName: '无马步',
    shortRule: '国际象棋“日字格”位置不能填相同数字',
    fullRule:
      '在经典数独基础上，任意两格若相差一步国际象棋骑士走法（横 2 竖 1 或横 1 竖 2），则不能填入相同数字。',
  },
];

export const VARIANT_MAP: Readonly<Record<VariantKind, VariantMeta>> = Object.fromEntries(
  VARIANT_LIST.map((meta) => [meta.kind, meta]),
) as Record<VariantKind, VariantMeta>;

/** Returns display metadata for a Sudoku variant in O(1) time. */
export function getVariantMeta(kind: VariantKind): VariantMeta {
  return VARIANT_MAP[kind];
}

export const DIFFICULTY_LIST: readonly Difficulty[] = ['Easy', 'Medium', 'Hard', 'Expert'];

export const DIFFICULTY_META: Readonly<Record<Difficulty, { label: string }>> = {
  Easy: { label: '入门' },
  Medium: { label: '进阶' },
  Hard: { label: '困难' },
  Expert: { label: '专家' },
};

/* ── Canonical static sample geometry shared by Home hero and Mode preview boards ── */

export const SAMPLE_CLASSIC_BOARD: readonly number[] = [
  5, 3, 4, 0, 7, 0, 0, 0, 0,
  6, 0, 2, 1, 9, 5, 0, 0, 0,
  0, 9, 8, 0, 0, 0, 0, 6, 0,
  8, 0, 0, 0, 6, 0, 0, 0, 3,
  4, 0, 0, 8, 5, 3, 0, 0, 1,
  7, 0, 0, 0, 2, 0, 0, 0, 6,
  0, 6, 1, 0, 0, 0, 2, 8, 0,
  0, 0, 0, 4, 1, 9, 0, 0, 5,
  0, 0, 0, 0, 8, 0, 0, 7, 9,
];

/** Valid 9×9 irregular connected Jigsaw partition used in Mode Selector previews. */
export const PREVIEW_JIGSAW_REGIONS: readonly number[] = [
  0, 0, 0, 0, 1, 1, 1, 2, 2,
  0, 0, 3, 0, 1, 1, 2, 2, 2,
  0, 3, 3, 0, 1, 1, 1, 2, 2,
  3, 3, 3, 4, 4, 1, 5, 2, 2,
  3, 3, 4, 4, 4, 5, 5, 5, 6,
  7, 3, 4, 4, 5, 5, 5, 6, 6,
  7, 7, 4, 4, 8, 5, 5, 6, 6,
  7, 7, 7, 8, 8, 8, 6, 6, 6,
  7, 7, 7, 8, 8, 8, 8, 8, 6,
];

/** Representative Killer Sudoku cages illustrating dashed outlines and top-left sum badges. */
export const PREVIEW_KILLER_CAGES: readonly Cage[] = [
  { sum: 14, cells: [0, 1, 9] },
  { sum: 9, cells: [2, 3] },
  { sum: 17, cells: [4, 5, 14] },
  { sum: 13, cells: [6, 7] },
  { sum: 11, cells: [8, 17] },
  { sum: 16, cells: [10, 11, 19] },
  { sum: 12, cells: [12, 13] },
  { sum: 20, cells: [15, 16, 25] },
  { sum: 22, cells: [20, 21, 22] },
  { sum: 18, cells: [28, 29, 37] },
  { sum: 19, cells: [31, 32, 40] },
  { sum: 21, cells: [41, 42, 51] },
  { sum: 16, cells: [48, 49, 57] },
  { sum: 23, cells: [58, 67, 68] },
  { sum: 15, cells: [69, 70] },
];
