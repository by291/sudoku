/**
 * `sudoku-core` / `sudoku-wasm` 对应的前端核心领域类型定义。
 *
 * 字段命名与 Rust Serde 输出保持严格一一对应，确保跨 WASM 边界零转换损耗。
 */

/** 首版支持的 5 种 9×9 数独变体。 */
export type VariantKind = 'Classic' | 'Diagonal' | 'Killer' | 'Jigsaw' | 'AntiKnight';

/** 4 档校准难度。 */
export type Difficulty = 'Easy' | 'Medium' | 'Hard' | 'Expert';

/** 杀手数独单个算术笼子。 */
export interface Cage {
  /** 笼内格子索引（0..81，已按升序排列，首元素即左上角总和角标所在格）。 */
  cells: number[];
  /** 笼内数字之和的目标值。 */
  sum: number;
}

/** 双轨混合难度分级报告。 */
export interface DifficultyReport {
  tier: Difficulty;
  score: number;
  max_logic_tier: number;
  requires_search: boolean;
  backtracks: number;
  search_nodes: number;
}

/** 一道已验证唯一解的完整数独题目。 */
export interface Puzzle {
  variant: VariantKind;
  difficulty: Difficulty;
  seed: number;
  /** 长度为 81 的初始提示盘面，0 表示空格。 */
  givens: number[];
  /** 长度为 81 的唯一终盘答案。 */
  solution: number[];
  /** 锯齿数独专用的 81 格分区编号（0..8），其余变体为 null。 */
  regions: number[] | null;
  /** 杀手数独专用的笼子数组，其余变体为空数组。 */
  cages: Cage[];
  report: DifficultyReport;
}

/** Rust 逻辑推演器使用的技巧标识。 */
export type TechniqueId =
  | 'NakedSingle'
  | 'HiddenSingle'
  | 'KillerCageSingle'
  | 'KillerCagePruning'
  | 'PointingClaiming'
  | 'NakedPair'
  | 'HiddenPair'
  | 'KillerRuleOf45'
  | 'NakedTriple'
  | 'HiddenTriple'
  | 'XWing'
  | 'XYWing';

/** 无状态、落子导向的两段式提示详情。 */
export type HintKind =
  | { kind: 'MistakeFound'; wrong_cells: number[] }
  | { kind: 'AlreadySolved' }
  | {
      kind: 'LogicalPlacement';
      primary_technique: TechniqueId;
      prerequisite_techniques: TechniqueId[];
      summary: string;
      focus_cells: number[];
      target_cell: number;
      value: number;
    }
  | { kind: 'RevealCell'; target_cell: number; value: number };

/** 提示返回包装。 */
export interface Hint {
  detail: HintKind;
}

/** 精确求解与唯一解校验响应（供技巧学院自动化测试使用）。 */
export interface SolveResult {
  solution: number[] | null;
  solutionCount: number;
}

/** 变体元信息：中文名称、简短规则与完整说明。 */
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

export const DIFFICULTY_META: Record<Difficulty, { label: string; badge: string }> = {
  Easy: { label: '入门', badge: 'L1 基础' },
  Medium: { label: '进阶', badge: 'L2 逻辑' },
  Hard: { label: '困难', badge: 'L3 组合' },
  Expert: { label: '专家', badge: '大师联动' },
};
