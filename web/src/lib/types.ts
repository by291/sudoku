/**
 * Pure domain DTOs mirroring `sudoku-core` Serde schemas.
 *
 * Kept strictly free of UI copy or browser-specific types so the domain contract
 * stays aligned with both the WASM JSON ABI and any future Android/Kotlin client.
 */

/** Supported 9×9 Sudoku variants. */
export type VariantKind = 'Classic' | 'Diagonal' | 'Killer' | 'Jigsaw' | 'AntiKnight';

/** Four calibrated difficulty tiers supported across all variants. */
export type Difficulty = 'Easy' | 'Medium' | 'Hard' | 'Expert';

/** Single Killer Sudoku arithmetic cage constraint. */
export interface Cage {
  /** Sorted cell indices (`0..81`); `cells[0]` anchors the top-left sum badge. */
  cells: number[];
  /** Target sum of all distinct digits in this cage. */
  sum: number;
}

/** Diagnostic report emitted by the Rust hybrid difficulty grader. */
export interface DifficultyReport {
  tier: Difficulty;
  score: number;
  max_logic_tier: number;
  requires_search: boolean;
  backtracks: number;
  search_nodes: number;
}

/** Complete, uniqueness-verified Sudoku puzzle payload. */
export interface Puzzle {
  variant: VariantKind;
  difficulty: Difficulty;
  seed: number;
  /** 81-element initial clue grid where `0` denotes an empty cell. */
  givens: number[];
  /** 81-element unique solution grid. */
  solution: number[];
  /** 81-element region map (`0..8`) for Jigsaw Sudoku; `null` for all other variants. */
  regions: number[] | null;
  /** Arithmetic cages for Killer Sudoku; empty array for all other variants. */
  cages: Cage[];
  report: DifficultyReport;
}

/** Logical rule identifiers recognized by the Rust L1–L3 solver. */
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
  | 'XYWing'
  | 'Swordfish'
  | 'Skyscraper'
  | 'UniqueRectangle'
  | 'XYChain';

/** Single candidate elimination `(cell, digit)` emitted by a prerequisite logical deduction. */
export interface HintElimination {
  cell: number;
  digit: number;
}

/** Visual strong/weak inference link emitted by fish, wing, or chain deductions. */
export interface HintLink {
  from_cell: number;
  from_digit: number | null;
  to_cell: number;
  to_digit: number | null;
  strong: boolean;
}

/** Stateless, language-neutral placement hint payload for two-stage UI display. */
export type HintKind =
  | { kind: 'MistakeFound'; wrong_cells: number[] }
  | { kind: 'AlreadySolved' }
  | {
      kind: 'LogicalPlacement';
      primary_technique: TechniqueId;
      prerequisite_techniques: TechniqueId[];
      focus_cells: number[];
      target_cell: number;
      value: number;
      eliminations: HintElimination[];
      links: HintLink[];
    }
  | { kind: 'RevealCell'; target_cell: number; value: number };

/** Top-level hint envelope returned by `wasm_get_hint`. */
export interface Hint {
  detail: HintKind;
}

/** Exact solver and uniqueness verification response (`solutionCount` in `{0, 1, 2}`). */
export interface SolveResult {
  solution: number[] | null;
  solutionCount: number;
}
