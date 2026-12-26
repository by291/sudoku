/**
 * Single source of truth for NineGrid runtime validation schemas and TypeScript data types.
 *
 * Built on `zod/v4-mini` to keep the initial browser bundle lean (zero full-Zod locale overhead).
 * Every wire DTO emitted by `sudoku-core` / `sudoku-wasm` and every persisted Zustand slice
 * is declared here in strict `camelCase`, with static TypeScript types derived directly via
 * `z.infer` so runtime validation and compile-time WASM contracts can never drift apart.
 */

import * as z from 'zod/v4-mini';
import { LESSON_IDS } from '@/features/academy/data/catalog';

/* ── Shared primitive range schemas ── */

const NonNegativeIntSchema = z.int().check(z.minimum(0));
const CellIndexSchema = z.int().check(z.minimum(0), z.maximum(80));
const DigitSchema = z.int().check(z.minimum(1), z.maximum(9));
const CellValueSchema = z.int().check(z.minimum(0), z.maximum(9));
const RegionIdSchema = z.int().check(z.minimum(0), z.maximum(8));
const NoteMaskSchema = z.int().check(z.minimum(0), z.maximum(511));
const NonEmptyStringSchema = z.string().check(z.minLength(1));

/* ── Core puzzle & solver wire schemas (matching Rust `#[serde(rename_all = "camelCase")]`) ── */

export const VariantKindSchema = z.enum(['Classic', 'Diagonal', 'Killer', 'Jigsaw', 'AntiKnight']);

export const DifficultySchema = z.enum(['Easy', 'Medium', 'Hard', 'Expert']);

export const CageSchema = z.object({
  /** Sorted cell indices (`0..81`); `cells[0]` anchors the top-left sum badge. */
  cells: z.array(CellIndexSchema).check(z.minLength(1)),
  /** Target sum of all distinct digits in this cage. */
  sum: z.int().check(z.minimum(1), z.maximum(45)),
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
    givens: z.array(CellValueSchema).check(z.length(81)),
    /** 81-element unique solution grid. */
    solution: z.array(DigitSchema).check(z.length(81)),
    /** 81-element region map (`0..8`) for Jigsaw Sudoku; `null` for all other variants. */
    regions: z.nullable(z.array(RegionIdSchema).check(z.length(81))),
    /** Arithmetic cages for Killer Sudoku; empty array for all other variants. */
    cages: z.array(CageSchema),
    report: DifficultyReportSchema,
  })
  .check(
    z.refine(
      (puzzle) => (puzzle.variant === 'Jigsaw' ? puzzle.regions !== null : puzzle.regions === null),
      {
        message: 'Jigsaw requires 81-cell regions; other variants require null regions',
      },
    ),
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
  fromDigit: z.nullable(DigitSchema),
  toCell: CellIndexSchema,
  toDigit: z.nullable(DigitSchema),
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

export const DateStringSchema = z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/));

export const ThemeModeSchema = z.enum(['light', 'dark']);

/** Validates persisted Academy mastery entries strictly against the 23 canonical lesson IDs. */
export const LessonIdSchema = z.enum(LESSON_IDS);

/** Canonical identity tuple identifying any deterministic puzzle across variants and difficulties. */
export const PuzzleRefSchema = z.object({
  variant: VariantKindSchema,
  difficulty: DifficultySchema,
  seed: NonNegativeIntSchema,
});

const SavedBoardSessionFields = {
  puzzle: PuzzleSchema,
  values: z.array(CellValueSchema).check(z.length(81)),
  notes: z.array(NoteMaskSchema).check(z.length(81)),
  elapsedSeconds: NonNegativeIntSchema,
  mistakes: NonNegativeIntSchema,
  hintsUsed: NonNegativeIntSchema,
  savedAt: NonNegativeIntSchema,
};

/** Clean v3 in-progress board session stored per variant (no redundant inner version or isDaily). */
export const SavedBoardSessionSchema = z.object(SavedBoardSessionFields);

/** Clean v3 Daily Challenge session carrying its explicit local calendar date (`YYYY-MM-DD`). */
export const DailySavedSessionSchema = z.object({
  ...SavedBoardSessionFields,
  date: DateStringSchema,
});

export const StatBucketSchema = z.object({
  completedCount: NonNegativeIntSchema,
  bestSeconds: z.nullable(NonNegativeIntSchema),
});

export const DifficultyStatsMapSchema = z.partialRecord(DifficultySchema, StatBucketSchema);

/** Strongly-typed nested statistics map (`VariantKind -> Difficulty -> StatBucket`). */
export const VariantStatsMapSchema = z.partialRecord(VariantKindSchema, DifficultyStatsMapSchema);

const BaseMatchRecordFields = {
  id: NonEmptyStringSchema,
  date: DateStringSchema,
  finishedAt: NonNegativeIntSchema,
  variant: VariantKindSchema,
  difficulty: DifficultySchema,
  seed: NonNegativeIntSchema,
  seconds: NonNegativeIntSchema,
  mistakes: NonNegativeIntSchema,
  hintsUsed: NonNegativeIntSchema,
  isDaily: z.boolean(),
};

export const MatchRecordSchema = z.discriminatedUnion('outcome', [
  z.object({
    ...BaseMatchRecordFields,
    outcome: z.literal('won'),
  }),
  z.object({
    ...BaseMatchRecordFields,
    outcome: z.literal('abandoned'),
    progressPct: z.int().check(z.minimum(0), z.maximum(100)),
  }),
]);

export const BookmarkedPuzzleSchema = z.object({
  key: NonEmptyStringSchema,
  variant: VariantKindSchema,
  difficulty: DifficultySchema,
  seed: NonNegativeIntSchema,
  note: z.string().check(z.maxLength(80)),
  createdAt: NonNegativeIntSchema,
  bestSeconds: z.nullable(NonNegativeIntSchema),
});

/* ── Transitional v2 schemas (removed immediately in the v3 store migration commit) ── */

export const SavedSessionSchema = z.object({
  version: z.literal(2),
  ...SavedBoardSessionFields,
  isDaily: z.boolean(),
});

export const StatsMapSchema = z.record(z.string(), StatBucketSchema);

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

export type SavedSession = z.infer<typeof SavedSessionSchema>;
export type StatsMap = z.infer<typeof StatsMapSchema>;
