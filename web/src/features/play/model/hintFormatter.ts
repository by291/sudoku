/**
 * Client-side hint localization and visual board overlay builder.
 *
 * Keeps `sudoku-core` strictly language-neutral while turning structured Rust hint payloads
 * (`primary_technique`, `prerequisite_techniques`, `eliminations`, `links`) into concise Chinese
 * guidance and rich `SudokuBoard` elimination/chain overlays.
 */

import type { BoardOverlaySpec } from '@/shared/components/SudokuBoard';
import type { HintKind, TechniqueId } from '@/shared/types/sudoku';

const TECHNIQUE_LABELS: Record<TechniqueId, string> = {
  NakedSingle: '唯一余数法',
  HiddenSingle: '排除法',
  KillerCageSingle: '杀手笼余数法',
  KillerCagePruning: '杀手笼组合剪枝',
  PointingClaiming: '区块摒除',
  NakedPair: '显性数对',
  HiddenPair: '隐性数对',
  KillerRuleOf45: '杀手 45 法则',
  NakedTriple: '显性三数组',
  HiddenTriple: '隐性三数组',
  XWing: 'X-Wing 矩形排除',
  XYWing: 'XY-Wing 翼型排除',
  Swordfish: 'Swordfish 三链列',
  Skyscraper: '摩天楼 / 双弦风筝',
  UniqueRectangle: '唯一矩形',
  XYChain: 'XY-Chain 链式推理',
};

/** Returns the Chinese display name for a logical deduction rule. */
export function getTechniqueLabel(technique: TechniqueId): string {
  return TECHNIQUE_LABELS[technique];
}

/** Formats a 0-based cell index as a 1-based Chinese row/column coordinate. */
export function formatCellCoord(cell: number): string {
  return `第 ${Math.floor(cell / 9) + 1} 行第 ${(cell % 9) + 1} 列`;
}

/** Formats a concise user-facing Chinese summary from a structured `LogicalPlacement` hint. */
export function formatLogicalHintSummary(
  detail: Extract<HintKind, { kind: 'LogicalPlacement' }>,
): string {
  const primary = getTechniqueLabel(detail.primary_technique);
  const coord = formatCellCoord(detail.target_cell);

  if (detail.prerequisite_techniques.length === 0) {
    return `观察高亮区域，利用「${primary}」可以直接确定${coord}的数字。`;
  }

  const firstPre = getTechniqueLabel(detail.prerequisite_techniques[0]);
  if (detail.eliminations.length > 0) {
    return `先结合「${firstPre}」删去 ${detail.eliminations.length} 处候选数，再用「${primary}」即可确定${coord}的数字。`;
  }

  return `先结合「${firstPre}」收窄候选数，再用「${primary}」即可确定${coord}的数字。`;
}

/** Converts structured hint eliminations and chain links into a `SudokuBoard` SVG/candidate overlay. */
export function buildHintOverlay(detail: HintKind | undefined): BoardOverlaySpec | undefined {
  if (!detail || detail.kind !== 'LogicalPlacement') {
    return undefined;
  }

  const hasEliminations = detail.eliminations.length > 0;
  const hasLinks = detail.links.length > 0;
  if (!hasEliminations && !hasLinks) {
    return undefined;
  }

  return {
    highlightCandidates: detail.eliminations.map((e) => ({
      cell: e.cell,
      digit: e.digit,
      tone: 'eliminate' as const,
    })),
    links: detail.links.map((link) => ({
      fromCell: link.from_cell,
      fromDigit: link.from_digit ?? undefined,
      toCell: link.to_cell,
      toDigit: link.to_digit ?? undefined,
      style: link.strong ? ('strong' as const) : ('weak' as const),
    })),
  };
}
