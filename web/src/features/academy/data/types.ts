/**
 * Data types and multi-variant candidate utilities for the Techniques Academy feature.
 */

import { computeCandidateMasks } from '@/lib/conflicts';
import type { Cage, VariantKind } from '@/lib/types';
import type { CandidateHighlight, ChainLink } from '@/ui/SudokuBoard';

export type LessonTier = 'beginner' | 'intermediate' | 'advanced' | 'master' | 'variant';

export const LESSON_TIER_ORDER: LessonTier[] = [
  'beginner',
  'intermediate',
  'advanced',
  'master',
  'variant',
];

export const LESSON_TIER_META: Record<
  LessonTier,
  { label: string; shortLabel: string; subtitle: string }
> = {
  beginner: { label: '入门基础', shortLabel: '入门', subtitle: '直接落子与排除' },
  intermediate: { label: '进阶必备', shortLabel: '进阶', subtitle: '区块与数对' },
  advanced: { label: '高手进阶', shortLabel: '高手', subtitle: '鱼型、翼型与唯一矩形' },
  master: { label: '大师之路', shortLabel: '大师', subtitle: '单数字链与双值格链' },
  variant: { label: '变体专项', shortLabel: '变体', subtitle: '四变体专属核心与高阶杀招' },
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
  /** Optional irregular region partition (`0..8`) for Jigsaw drills. */
  regions?: readonly number[];
  /** Optional arithmetic cages for Killer drills. */
  cages?: readonly Cage[];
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
  /** Target Sudoku variant (defaults to `'Classic'` when omitted). */
  variant?: VariantKind;
  /** Controls whether the demo player renders full candidate pencil marks by default. */
  showAllCandidates?: boolean;
  name: string;
  englishName: string;
  coreIdea: string;
  whenToUse: string;
  mnemonic: string;
  demoBoard: string;
  /** Optional irregular region partition (`0..8`) for Jigsaw demo boards. */
  demoRegions?: readonly number[];
  /** Optional arithmetic cages for Killer demo boards. */
  demoCages?: readonly Cage[];
  demoCandidateOverrides?: Record<number, number[]>;
  steps: LessonStep[];
  drill: PracticeDrillSpec;
}

export interface LessonBoardGeometry {
  variant: VariantKind;
  regions?: readonly number[] | null;
  cages?: readonly Cage[];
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

/** Computes peer-derived 9-bit candidate masks under any variant geometry for Academy boards. */
export function computeLessonCandidateMasks(
  geometry: LessonBoardGeometry,
  board: readonly number[],
  overrides?: Readonly<Record<number, readonly number[]>>,
): number[] {
  return computeCandidateMasks(
    {
      variant: geometry.variant,
      regions: geometry.regions ? [...geometry.regions] : null,
      cages: geometry.cages ? geometry.cages.map((c) => ({ cells: [...c.cells], sum: c.sum })) : [],
    },
    board,
    overrides,
  );
}

/** Helper building a uniform cell-tone highlight map for a region, row, or column. */
export function mapCellTone(
  cells: readonly number[],
  tone: 'primary' | 'secondary' | 'target' | 'focus',
): Record<number, 'primary' | 'secondary' | 'target' | 'focus'> {
  const out: Record<number, 'primary' | 'secondary' | 'target' | 'focus'> = {};
  for (const c of cells) {
    out[c] = tone;
  }
  return out;
}
