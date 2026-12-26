/**
 * Single source of truth for NineGrid runtime validation schemas and TypeScript data types.
 *
 * Every wire DTO emitted by `sudoku-core` / `sudoku-wasm` and every persisted Zustand slice
 * is declared here in strict `camelCase`. Static TypeScript types are derived directly via
 * `z.infer` so runtime validation and compile-time contracts can never drift apart.
 */

import { z } from 'zod';

/* ── Core puzzle & solver wire schemas (matching Rust `#[serde(rename_all = "camelCase")]`) ── */

export const VariantKindSchema = z.enum(['Classic', 'Diagonal', 'Killer', 'Jigsaw', 'AntiKnight']);

export const DifficultySchema = z.enum(['Easy', 'Medium', 'Hard', 'Expert']);

export const CageSchema = z.object({
  /** Sorted cell indices (`0..81`); `cells[0]` anchors the top-left sum badge. */
  cells: z.array(z.number().int().min(0).max(80)).min(1),
  /** Target sum of all distinct digits in this cage. */
  sum: z.number().int().min(1).max(45),
});

export const DifficultyReportSchema = z.object({
  tier: DifficultySchema,
  score: z.number().int().min(0),
  maxLogicTier: z.number().int().min(0),
  requiresSearch: z.boolean(),
  backtracks: z.number().int().min(0),
  searchNodes: z.number().int().min(0),
});

export const PuzzleSchema = z
  .object({
    variant: VariantKindSchema,
    difficulty: DifficultySchema,
    seed: z.number().int().min(0),
    /** 81-element initial clue grid where `0` denotes an empty cell. */
    givens: z.array(z.number().int().min(0).max(9)).length(81),
    /** 81-element unique solution grid. */
    solution: z.array(z.number().int().min(1).max(9)).length(81),
    /** 81-element region map (`0..8`) for Jigsaw Sudoku; `null` for all other variants. */
    regions: z.array(z.number().int().min(0).max(8)).length(81).nullable(),
    /** Arithmetic cages for Killer Sudoku; empty array for all other variants. */
    cages: z.array(CageSchema),
    report: DifficultyReportSchema,
  })
  .refine(
    (puzzle) => (puzzle.variant === 'Jigsaw' ? puzzle.regions !== null : puzzle.regions === null),
    {
      message: 'Jigsaw requires 81-cell regions; other variants require null regions',
    },
  );

export const TechniqueIdSchema = z.enum([
  'NakedSingle',
  'HiddenSingle',
  'KillerCageSingle',
  'KillerCagePruning',
  'PointingClaiming',
  'NakedPair',
  'HiddenPair',
  'KillerRuleOf45',
  'NakedTriple',
  'HiddenTriple',
  'XWing',
  'XYWing',
  'Swordfish',
  'Skyscraper',
  'UniqueRectangle',
  'XYChain',
]);

export const HintEliminationSchema = z.object({
  cell: z.number().int().min(0).max(80),
  digit: z.number().int().min(1).max(9),
});

export const HintLinkSchema = z.object({
  fromCell: z.number().int().min(0).max(80),
  fromDigit: z.number().int().min(1).max(9).nullable(),
  toCell: z.number().int().min(0).max(80),
  toDigit: z.number().int().min(1).max(9).nullable(),
  strong: z.boolean(),
});

export const HintKindSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('MistakeFound'),
    wrongCells: z.array(z.number().int().min(0).max(80)),
  }),
  z.object({
    kind: z.literal('AlreadySolved'),
  }),
  z.object({
    kind: z.literal('LogicalPlacement'),
    primaryTechnique: TechniqueIdSchema,
    prerequisiteTechniques: z.array(TechniqueIdSchema),
    focusCells: z.array(z.number().int().min(0).max(80)),
    targetCell: z.number().int().min(0).max(80),
    value: z.number().int().min(1).max(9),
    eliminations: z.array(HintEliminationSchema),
    links: z.array(HintLinkSchema),
  }),
  z.object({
    kind: z.literal('RevealCell'),
    targetCell: z.number().int().min(0).max(80),
    value: z.number().int().min(1).max(9),
  }),
]);

export const HintSchema = z.object({
  detail: HintKindSchema,
});

/* ── Strict v2 persistence schemas (zero legacy compatibility shims) ── */

export const DateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const ThemeModeSchema = z.enum(['light', 'dark']);

export const SavedSessionSchema = z.object({
  version: z.literal(2),
  puzzle: PuzzleSchema,
  values: z.array(z.number().int().min(0).max(9)).length(81),
  notes: z.array(z.number().int().min(0).max(511)).length(81),
  elapsedSeconds: z.number().int().min(0),
  mistakes: z.number().int().min(0),
  hintsUsed: z.number().int().min(0),
  isDaily: z.boolean(),
  savedAt: z.number().int().min(0),
});

export const StatBucketSchema = z.object({
  completedCount: z.number().int().min(0),
  bestSeconds: z.number().int().min(0).nullable(),
});

export const StatsMapSchema = z.record(z.string(), StatBucketSchema);

const BaseMatchRecordSchema = z.object({
  id: z.string().min(1),
  date: DateStringSchema,
  finishedAt: z.number().int().min(0),
  variant: VariantKindSchema,
  difficulty: DifficultySchema,
  seed: z.number().int().min(0),
  seconds: z.number().int().min(0),
  mistakes: z.number().int().min(0),
  hintsUsed: z.number().int().min(0),
  isDaily: z.boolean(),
});

export const MatchRecordSchema = z.discriminatedUnion('outcome', [
  BaseMatchRecordSchema.extend({
    outcome: z.literal('won'),
  }),
  BaseMatchRecordSchema.extend({
    outcome: z.literal('abandoned'),
    progressPct: z.number().int().min(0).max(100),
  }),
]);

export const BookmarkedPuzzleSchema = z.object({
  key: z.string().min(1),
  variant: VariantKindSchema,
  difficulty: DifficultySchema,
  seed: z.number().int().min(0),
  note: z.string().max(80),
  createdAt: z.number().int().min(0),
  bestSeconds: z.number().int().min(0).nullable(),
});

/* ── Derived static TypeScript types ── */

export type VariantKind = z.infer<typeof VariantKindSchema>;
export type Difficulty = z.infer<typeof DifficultySchema>;
export type Cage = z.infer<typeof CageSchema>;
export type DifficultyReport = z.infer<typeof DifficultyReportSchema>;
export type Puzzle = z.infer<typeof PuzzleSchema>;
export type TechniqueId = z.infer<typeof TechniqueIdSchema>;
export type HintElimination = z.infer<typeof HintEliminationSchema>;
export type HintLink = z.infer<typeof HintLinkSchema>;
export type HintKind = z.infer<typeof HintKindSchema>;
export type Hint = z.infer<typeof HintSchema>;

export type ThemeMode = z.infer<typeof ThemeModeSchema>;
export type SavedSession = z.infer<typeof SavedSessionSchema>;
export type StatBucket = z.infer<typeof StatBucketSchema>;
export type StatsMap = z.infer<typeof StatsMapSchema>;
export type MatchRecord = z.infer<typeof MatchRecordSchema>;
export type MatchOutcome = MatchRecord['outcome'];
export type BookmarkedPuzzle = z.infer<typeof BookmarkedPuzzleSchema>;
