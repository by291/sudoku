/**
 * User-facing metadata and Chinese display labels for Sudoku variants and difficulty tiers.
 */

import type { Difficulty, VariantKind } from '@/shared/types/sudoku';

export interface VariantMeta {
  kind: VariantKind;
  name: string;
  shortRule: string;
  fullRule: string;
}

export const VARIANT_LIST: VariantMeta[] = [
  {
    kind: 'Classic',
    name: '经典数独',
    shortRule: '每行、每列、每个 3×3 宫填满 1–9 不重复',
    fullRule: '标准 9×9 数独规则：每一行、每一列以及每一个粗线 3×3 宫内，数字 1 到 9 各出现恰好一次。',
  },
  {
    kind: 'Diagonal',
    name: '对角线数独',
    shortRule: '经典规则 + 两条主对角线也不重复 1–9',
    fullRule: '在经典数独基础上，两条贯穿棋盘的主对角线（左上到右下、右上到左下）也必须包含 1 到 9 且互不重复。',
  },
  {
    kind: 'Killer',
    name: '杀手数独',
    shortRule: '虚线笼内数字不重复，且之和等于左上角数字',
    fullRule: '满足经典数独规则，同时每个虚线笼子内所填数字互不重复，且所有数字之和必须等于笼子左上角标注的总和。',
  },
  {
    kind: 'Jigsaw',
    name: '锯齿数独',
    shortRule: '9 个不规则彩色连通宫替代标准 3×3 宫',
    fullRule: '每行、每列以及每一个粗线围成的 9 格不规则区域内，数字 1 到 9 各出现恰好一次。',
  },
  {
    kind: 'AntiKnight',
    name: '无马步数独',
    shortRule: '国际象棋“日字格”位置不能填相同数字',
    fullRule: '在经典数独基础上，任意两格若相差一步国际象棋骑士走法（横 2 竖 1 或横 1 竖 2），则不能填入相同数字。',
  },
];

export const DIFFICULTY_LIST: Difficulty[] = ['Easy', 'Medium', 'Hard', 'Expert'];

export const DIFFICULTY_META: Record<Difficulty, { label: string; badge: string }> = {
  Easy: { label: '入门', badge: 'L1 基础' },
  Medium: { label: '进阶', badge: 'L2 逻辑' },
  Hard: { label: '困难', badge: 'L3 组合' },
  Expert: { label: '专家', badge: '大师联动' },
};
