/**
 * Single source of truth for NineGrid runtime validation schemas and TypeScript data types.
 *
 * Every wire DTO emitted by `sudoku-core` / `sudoku-wasm` and every persisted Zustand v3 slice
 * is declared here in strict `camelCase`, with static TypeScript types derived directly via
 * `z.infer` so runtime validation and compile-time WASM contracts can never drift apart.
 */

import { z } from 'zod';
import { LESSON_IDS } from '@/features/academy/data/catalog';

/* ── Shared primitive range schemas ── */

const NonNegativeIntSchema = z.number().int().min(0);
const CellIndexSchema = z.number().int().min(0).max(80);
const DigitSchema = z.number().int().min(1).max(9);
const CellValueSchema = z.number().int().min(0).max(9);
const RegionIdSchema = z.number().int().min(0).max(8);
const NoteMaskSchema = z.number().int().min(0).max(511);

/* ── Core puzzle & solver wire schemas (matching Rust `#[serde(rename_all = "camelCase")]`) ── */

export const VariantKindSchema = z.enum(['Classic', 'Diagonal', 'Killer', 'Jigsaw', 'AntiKnight']);

export const DifficultySchema = z.enum(['Easy', 'Medium', 'Hard', 'Expert']);

export const CageSchema = z.object({
  /** Sorted cell indices (`0..81`); `cells[0]` anchors the top-left sum badge. */
  cells: z.array(CellIndexSchema).min(1),
  /** Target sum of all distinct digits in this cage. */
  sum: z.number().int().min(1).max(45),
});

export const DifficultyReportSchema = z.object({
  tier: DifficultySchema,
  score: NonNegativeIntSchema,
  maxLogicTier: NonNegativeIntSchema,
  requiresSearch: z.boolean(),
  backtracks: NonNegativeIntSchema,
  searchNodes: NonNegativeIntSchema,
});

export const PuzzleSchema = z
  .object({
    variant: VariantKindSchema,
    difficulty: DifficultySchema,
    seed: NonNegativeIntSchema,
    /** 81-element initial clue grid where `0` denotes an empty cell. */
    givens: z.array(CellValueSchema).length(81),
    /** 81-element unique solution grid. */
    solution: z.array(DigitSchema).length(81),
    /** 81-element region map (`0..8`) for Jigsaw Sudoku; `null` for all other variants. */
    regions: z.array(RegionIdSchema).length(81).nullable(),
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
  cell: CellIndexSchema,
  digit: DigitSchema,
});

export const HintLinkSchema = z.object({
  fromCell: CellIndexSchema,
  fromDigit: DigitSchema.nullable(),
  toCell: CellIndexSchema,
  toDigit: DigitSchema.nullable(),
  strong: z.boolean(),
});

export const HintKindSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('MistakeFound'),
    wrongCells: z.array(CellIndexSchema),
  }),
  z.object({
    kind: z.literal('AlreadySolved'),
  }),
  z.object({
    kind: z.literal('LogicalPlacement'),
    primaryTechnique: TechniqueIdSchema,
    prerequisiteTechniques: z.array(TechniqueIdSchema),
    focusCells: z.array(CellIndexSchema),
    targetCell: CellIndexSchema,
    value: DigitSchema,
    eliminations: z.array(HintEliminationSchema),
    links: z.array(HintLinkSchema),
  }),
  z.object({
    kind: z.literal('RevealCell'),
    targetCell: CellIndexSchema,
    value: DigitSchema,
  }),
]);

export const HintSchema = z.object({
  detail: HintKindSchema,
});

/* ── Strict v3 persistence schemas ── */

export const DateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const ThemeModeSchema = z.enum(['light', 'dark']);

/** Validates persisted Academy mastery entries strictly against the 23 canonical lesson IDs. */
export const LessonIdSchema = z.enum(LESSON_IDS);

/** Canonical identity tuple identifying any deterministic puzzle across variants and difficulties. */
export const PuzzleRefSchema = z.object({
  variant: VariantKindSchema,
  difficulty: DifficultySchema,
  seed: NonNegativeIntSchema,
});

/** Clean v3 in-progress board session stored per variant (no redundant inner version or isDaily). */
export const SavedBoardSessionSchema = z.object({
  puzzle: PuzzleSchema,
  values: z.array(CellValueSchema).length(81),
  notes: z.array(NoteMaskSchema).length(81),
  elapsedSeconds: NonNegativeIntSchema,
  mistakes: NonNegativeIntSchema,
  hintsUsed: NonNegativeIntSchema,
  savedAt: NonNegativeIntSchema,
});

/** Clean v3 Daily Challenge session carrying its explicit local calendar date (`YYYY-MM-DD`). */
export const DailySavedSessionSchema = SavedBoardSessionSchema.extend({
  date: DateStringSchema,
});

export const StatBucketSchema = z.object({
  completedCount: NonNegativeIntSchema,
  bestSeconds: NonNegativeIntSchema.nullable(),
});

export const DifficultyStatsMapSchema = z.partialRecord(DifficultySchema, StatBucketSchema);

/** Strongly-typed nested statistics map (`VariantKind -> Difficulty -> StatBucket`). */
export const VariantStatsMapSchema = z.partialRecord(VariantKindSchema, DifficultyStatsMapSchema);

const BaseMatchRecordSchema = z.object({
  id: z.string().min(1),
  date: DateStringSchema,
  finishedAt: NonNegativeIntSchema,
  variant: VariantKindSchema,
  difficulty: DifficultySchema,
  seed: NonNegativeIntSchema,
  seconds: NonNegativeIntSchema,
  mistakes: NonNegativeIntSchema,
  hintsUsed: NonNegativeIntSchema,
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
  variant: VariantKindSchema,
  difficulty: DifficultySchema,
  seed: NonNegativeIntSchema,
  note: z.string().max(80),
  createdAt: NonNegativeIntSchema,
  bestSeconds: NonNegativeIntSchema.nullable(),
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
export type LessonId = z.infer<typeof LessonIdSchema>;
export type PuzzleRef = z.infer<typeof PuzzleRefSchema>;
export type SavedBoardSession = z.infer<typeof SavedBoardSessionSchema>;
export type DailySavedSession = z.infer<typeof DailySavedSessionSchema>;
export type StatBucket = z.infer<typeof StatBucketSchema>;
export type DifficultyStatsMap = z.infer<typeof DifficultyStatsMapSchema>;
export type VariantStatsMap = z.infer<typeof VariantStatsMapSchema>;
export type MatchRecord = z.infer<typeof MatchRecordSchema>;
export type MatchOutcome = MatchRecord['outcome'];
export type BookmarkedPuzzle = z.infer<typeof BookmarkedPuzzleSchema>;
