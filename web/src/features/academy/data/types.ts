/**
 * Data types and standard candidate utilities for the standalone Techniques Academy feature.
 */

import type { CandidateHighlight, ChainLink } from '@/shared/components/SudokuBoard';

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

/** Computes standard peer-derived 9-bit candidate masks for a classic 9×9 grid. */
export function computeStandardCandidateMasks(
  board: number[],
  overrides?: Record<number, number[]>,
): number[] {
  const masks = Array.from({ length: 81 }, () => 0);

  for (let cell = 0; cell < 81; cell++) {
    if (board[cell] !== 0) {
      continue;
    }

    const r = Math.floor(cell / 9);
    const c = cell % 9;
    const br = Math.floor(r / 3) * 3;
    const bc = Math.floor(c / 3) * 3;
    let blocked = 0;

    for (let i = 0; i < 9; i++) {
      const rv = board[r * 9 + i];
      const cv = board[i * 9 + c];
      if (rv !== 0) blocked |= 1 << (rv - 1);
      if (cv !== 0) blocked |= 1 << (cv - 1);
    }

    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        const bv = board[(br + dr) * 9 + (bc + dc)];
        if (bv !== 0) blocked |= 1 << (bv - 1);
      }
    }

    let mask = 0b1_1111_1111 & ~blocked;

    if (overrides && overrides[cell]) {
      let overrideMask = 0;
      for (const d of overrides[cell]) {
        overrideMask |= 1 << (d - 1);
      }
      // Intersect with peer-legal candidates so overrides can never inject illegal digits.
      mask &= overrideMask;
    }

    masks[cell] = mask;
  }

  return masks;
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
