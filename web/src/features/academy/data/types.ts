/**
 * Data types and standard candidate utilities for the standalone Techniques Academy feature.
 */

import { computeCandidateMasks } from '@/lib/conflicts';
import type { CandidateHighlight, ChainLink } from '@/ui/SudokuBoard';

export type LessonTier = 'beginner' | 'intermediate' | 'advanced' | 'master';

export const LESSON_TIER_ORDER: LessonTier[] = ['beginner', 'intermediate', 'advanced', 'master'];

export const LESSON_TIER_META: Record<
  LessonTier,
  { label: string; shortLabel: string; subtitle: string }
> = {
  beginner: { label: '入门基础', shortLabel: '入门', subtitle: '直接落子与排除' },
  intermediate: { label: '进阶必备', shortLabel: '进阶', subtitle: '区块与数对' },
  advanced: { label: '高手进阶', shortLabel: '高手', subtitle: '鱼型、翼型与唯一矩形' },
  master: { label: '大师之路', shortLabel: '大师', subtitle: '单数字链与双值格链' },
};

/** Single playback step inside an interactive lesson walkthrough. */
export interface LessonStep {
  title: string;
  explanation: string;
  highlightCells?: Record<number, 'primary' | 'secondary' | 'target' | 'focus'>;
  highlightCandidates?: CandidateHighlight[];
  links?: ChainLink[];
  /** Concrete placement verified against the unique solution in automated tests. */
  placement?: { cell: number; digit: number };
  /** Eliminated candidates verified to never remove the true solution in automated tests. */
  eliminations?: Array<{ cell: number; digit: number }>;
}

/** Single-step interactive practice drill attached to each technique lesson. */
export interface PracticeDrillSpec {
  /** 81-character board string (`0` or `.` for empty), verified unique via `sudoku_wasm.wasm`. */
  board: string;
  /** Optional subset override for candidates when demonstrating pre-narrowed states. */
  candidateOverrides?: Record<number, number[]>;
  prompt: string;
  mode: 'eliminate' | 'place';
  highlightCells?: Record<number, 'primary' | 'secondary' | 'target' | 'focus'>;
  highlightCandidates?: CandidateHighlight[];
  links?: ChainLink[];
  targets: Array<{ cell: number; digit: number }>;
  successExplanation: string;
}

/** Complete curriculum entry for one Sudoku solving technique. */
export interface TechniqueLesson {
  id: string;
  order: number;
  tier: LessonTier;
  name: string;
  englishName: string;
  coreIdea: string;
  whenToUse: string;
  mnemonic: string;
  demoBoard: string;
  demoCandidateOverrides?: Record<number, number[]>;
  steps: LessonStep[];
  drill: PracticeDrillSpec;
}

/** Parses an 81-character Sudoku string into a numeric array (`0` for empty cells). */
export function parseBoardString(raw: string): number[] {
  const digits: number[] = [];
  for (const ch of raw) {
    if (ch >= '1' && ch <= '9') {
      digits.push(Number(ch));
    } else if (ch === '0' || ch === '.') {
      digits.push(0);
    }
  }

  if (digits.length !== 81) {
    throw new Error(`Expected 81 cells, got ${digits.length}`);
  }
  return digits;
}

const CLASSIC_GEOMETRY = { variant: 'Classic' as const, regions: null, cages: [] };

/** Computes standard peer-derived 9-bit candidate masks for a classic 9×9 Academy grid. */
export function computeStandardCandidateMasks(
  board: readonly number[],
  overrides?: Readonly<Record<number, readonly number[]>>,
): number[] {
  return computeCandidateMasks(CLASSIC_GEOMETRY, board, overrides);
}

/** Helper building a uniform cell-tone highlight map for a region, row, or column. */
export function mapCellTone(
  cells: number[],
  tone: 'primary' | 'secondary' | 'target' | 'focus',
): Record<number, 'primary' | 'secondary' | 'target' | 'focus'> {
  const out: Record<number, 'primary' | 'secondary' | 'target' | 'focus'> = {};
  for (const c of cells) {
    out[c] = tone;
  }
  return out;
}
