/**
 * Lightweight metadata catalog for the 23 Techniques Academy lessons.
 *
 * Kept strictly free of 81-cell board strings, step scripts, and geometry fixtures so Home,
 * Records, Persistence Schemas, and Academy Hub can validate lesson IDs and render summary
 * cards without pulling heavy lesson payloads into their bundle chunks.
 */

import type { VariantKind } from '@/lib/types';
import type { LessonTier } from './types';

/** Ordered canonical list of all 23 Techniques Academy lesson identifiers. */
export const LESSON_IDS = [
  'hidden-single-box',
  'hidden-single-line',
  'naked-single',
  'pointing',
  'claiming',
  'naked-pair',
  'hidden-pair',
  'naked-triple',
  'x-wing',
  'xy-wing',
  'swordfish',
  'unique-rectangle',
  'skyscraper',
  'xy-chain',
  'diagonal-hidden-single',
  'diagonal-locked',
  'killer-cage-combos',
  'killer-rule-of-45',
  'killer-virtual-cage',
  'jigsaw-locked',
  'jigsaw-law-of-leftovers',
  'antiknight-exclusion',
  'antiknight-xy-wing',
] as const;

export type LessonId = (typeof LESSON_IDS)[number];

/** Summary metadata rendered on Academy Hub cards and Lesson navigation controls. */
export interface LessonSummary {
  readonly id: LessonId;
  readonly order: number;
  readonly tier: LessonTier;
  readonly variant: VariantKind;
  readonly name: string;
  readonly englishName: string;
}

/** Ordered summary catalog matching `ACADEMY_LESSONS` 1:1 (enforced by `lessons.validation.test.ts`). */
export const ACADEMY_CATALOG: readonly LessonSummary[] = [
  {
    id: 'hidden-single-box',
    order: 1,
    tier: 'beginner',
    variant: 'Classic',
    name: '宫内排除法',
    englishName: 'Hidden Single in Box',
  },
  {
    id: 'hidden-single-line',
    order: 2,
    tier: 'beginner',
    variant: 'Classic',
    name: '行列排除法',
    englishName: 'Hidden Single in Row / Col',
  },
  {
    id: 'naked-single',
    order: 3,
    tier: 'beginner',
    variant: 'Classic',
    name: '唯一余数法',
    englishName: 'Naked Single',
  },
  {
    id: 'pointing',
    order: 4,
    tier: 'intermediate',
    variant: 'Classic',
    name: '区块摒除（宫指行列）',
    englishName: 'Pointing Pair / Triple',
  },
  {
    id: 'claiming',
    order: 5,
    tier: 'intermediate',
    variant: 'Classic',
    name: '区块摒除（行列锁宫）',
    englishName: 'Box-Line Reduction / Claiming',
  },
  {
    id: 'naked-pair',
    order: 6,
    tier: 'intermediate',
    variant: 'Classic',
    name: '显性数对',
    englishName: 'Naked Pair',
  },
  {
    id: 'hidden-pair',
    order: 7,
    tier: 'intermediate',
    variant: 'Classic',
    name: '隐性数对',
    englishName: 'Hidden Pair',
  },
  {
    id: 'naked-triple',
    order: 8,
    tier: 'intermediate',
    variant: 'Classic',
    name: '显性三数组',
    englishName: 'Naked Triple',
  },
  {
    id: 'x-wing',
    order: 9,
    tier: 'advanced',
    variant: 'Classic',
    name: 'X-Wing（矩形排除）',
    englishName: 'X-Wing',
  },
  {
    id: 'xy-wing',
    order: 10,
    tier: 'advanced',
    variant: 'Classic',
    name: 'XY-Wing（翼型排除）',
    englishName: 'XY-Wing / Y-Wing',
  },
  {
    id: 'swordfish',
    order: 11,
    tier: 'advanced',
    variant: 'Classic',
    name: 'Swordfish（三链列）',
    englishName: 'Swordfish',
  },
  {
    id: 'unique-rectangle',
    order: 12,
    tier: 'advanced',
    variant: 'Classic',
    name: '唯一矩形（Type 1）',
    englishName: 'Unique Rectangle Type 1',
  },
  {
    id: 'skyscraper',
    order: 13,
    tier: 'master',
    variant: 'Classic',
    name: '摩天楼（单数链）',
    englishName: 'Skyscraper',
  },
  {
    id: 'xy-chain',
    order: 14,
    tier: 'master',
    variant: 'Classic',
    name: 'XY-Chain（双值链）',
    englishName: 'XY-Chain',
  },
  {
    id: 'diagonal-hidden-single',
    order: 15,
    tier: 'variant',
    variant: 'Diagonal',
    name: '对角线排除法',
    englishName: 'Diagonal Hidden Single',
  },
  {
    id: 'diagonal-locked',
    order: 16,
    tier: 'variant',
    variant: 'Diagonal',
    name: '对角线区块摒除',
    englishName: 'Diagonal Box-Line Reduction',
  },
  {
    id: 'killer-cage-combos',
    order: 17,
    tier: 'variant',
    variant: 'Killer',
    name: '杀手笼唯一组合',
    englishName: 'Killer Cage Combinations',
  },
  {
    id: 'killer-rule-of-45',
    order: 18,
    tier: 'variant',
    variant: 'Killer',
    name: '杀手 45 法则',
    englishName: 'Killer Rule of 45',
  },
  {
    id: 'killer-virtual-cage',
    order: 19,
    tier: 'variant',
    variant: 'Killer',
    name: '多格 45 与虚拟笼',
    englishName: 'Multi-Cell 45 & Virtual Cage',
  },
  {
    id: 'jigsaw-locked',
    order: 20,
    tier: 'variant',
    variant: 'Jigsaw',
    name: '锯齿不规则区块',
    englishName: 'Jigsaw Locked Candidates',
  },
  {
    id: 'jigsaw-law-of-leftovers',
    order: 21,
    tier: 'variant',
    variant: 'Jigsaw',
    name: '余数等价法则',
    englishName: 'Law of Leftovers',
  },
  {
    id: 'antiknight-exclusion',
    order: 22,
    tier: 'variant',
    variant: 'AntiKnight',
    name: '马步联动排除',
    englishName: 'Anti-Knight Exclusion',
  },
  {
    id: 'antiknight-xy-wing',
    order: 23,
    tier: 'variant',
    variant: 'AntiKnight',
    name: '马步 XY-Wing',
    englishName: 'Anti-Knight XY-Wing',
  },
];

/** Single source of truth for total Academy lesson count across Home, Records, and validation tests. */
export const ACADEMY_LESSON_COUNT = ACADEMY_CATALOG.length;

// Pre-indexed map enabling O(1) summary and prev/next resolution from URL `:lessonId` params.
const CATALOG_INDEX_BY_ID = new Map<string, number>(
  ACADEMY_CATALOG.map((summary, idx) => [summary.id, idx]),
);

/** Resolves a lightweight `LessonSummary` by URL identifier, or `null` when unknown. */
export function findLessonSummary(id: string): LessonSummary | null {
  const idx = CATALOG_INDEX_BY_ID.get(id);
  return idx !== undefined ? ACADEMY_CATALOG[idx] : null;
}

/** Returns the previous and next lesson summaries in curriculum order for lesson navigation. */
export function getAdjacentLessonSummaries(id: LessonId): {
  prev: LessonSummary | null;
  next: LessonSummary | null;
} {
  const idx = CATALOG_INDEX_BY_ID.get(id);
  if (idx === undefined) {
    return { prev: null, next: null };
  }

  return {
    prev: idx > 0 ? ACADEMY_CATALOG[idx - 1] : null,
    next: idx < ACADEMY_CATALOG.length - 1 ? ACADEMY_CATALOG[idx + 1] : null,
  };
}
