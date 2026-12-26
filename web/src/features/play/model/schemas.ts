/**
 * Declarative Zod runtime validation schemas for persisted NineGrid game sessions,
 * statistics buckets, recent match records, and daily challenge completion dates.
 */

import { z } from 'zod';

export const VariantKindSchema = z.enum(['Classic', 'Diagonal', 'Killer', 'Jigsaw', 'AntiKnight']);
export const DifficultySchema = z.enum(['Easy', 'Medium', 'Hard', 'Expert']);

export const CageSchema = z.object({
  cells: z.array(z.number().int().min(0).max(80)).min(1),
  sum: z.number().int().min(0),
});

export const DifficultyReportSchema = z.object({
  tier: DifficultySchema,
  score: z.number().int().min(0),
  max_logic_tier: z.number().int().min(0),
  requires_search: z.boolean(),
  backtracks: z.number().int().min(0),
  search_nodes: z.number().int().min(0),
});

export const PuzzleSchema = z
  .object({
    variant: VariantKindSchema,
    difficulty: DifficultySchema,
    seed: z.number().int().min(0),
    givens: z.array(z.number().int().min(0).max(9)).length(81),
    solution: z.array(z.number().int().min(1).max(9)).length(81),
    regions: z.array(z.number().int().min(0).max(8)).length(81).nullable(),
    cages: z.array(CageSchema),
    report: DifficultyReportSchema,
  })
  .refine((p) => (p.variant === 'Jigsaw' ? p.regions !== null : p.regions === null), {
    message: 'Jigsaw requires 81-cell regions; other variants require null regions',
  });

export const SavedSessionSchema = z.object({
  version: z.literal(1),
  puzzle: PuzzleSchema,
  values: z.array(z.number().int().min(0).max(9)).length(81),
  notes: z.array(z.number().int().min(0).max(511)).length(81),
  elapsedSeconds: z.number().int().min(0),
  mistakes: z.number().int().min(0),
  hintsUsed: z.number().int().min(0),
  isDaily: z.boolean(),
  savedAt: z.number().int().min(0).optional(),
});

export const StatBucketSchema = z.object({
  completedCount: z.number().int().min(0),
  bestSeconds: z.number().int().min(0).nullable(),
});

export const StatsEnvelopeSchema = z.object({
  version: z.literal(1),
  stats: z.record(z.string(), z.unknown()),
});

export const DateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const MatchOutcomeSchema = z.enum(['won', 'abandoned']);

/**
 * Runtime schema for match history entries.
 *
 * New fields (`id`, `seed`, `outcome`, `hintsUsed`, `progressPct`, `finishedAt`) use defaults
 * or optionality so legacy 20-entry history payloads saved prior to the Archive feature
 * continue to load cleanly without data loss.
 */
export const MatchRecordSchema = z.object({
  id: z.string().min(1).optional(),
  date: DateStringSchema,
  finishedAt: z.number().int().min(0).optional(),
  variant: VariantKindSchema,
  difficulty: DifficultySchema,
  seed: z.number().int().min(0).optional(),
  outcome: MatchOutcomeSchema.default('won'),
  seconds: z.number().int().min(0),
  mistakes: z.number().int().min(0),
  hintsUsed: z.number().int().min(0).default(0),
  progressPct: z.number().int().min(0).max(100).optional(),
  isDaily: z.boolean(),
});

/**
 * Runtime schema for starred puzzle bookmarks stored by canonical `(variant, difficulty, seed)` key.
 */
export const BookmarkedPuzzleSchema = z.object({
  key: z.string().min(1),
  variant: VariantKindSchema,
  difficulty: DifficultySchema,
  seed: z.number().int().min(0),
  note: z.string().max(80).default(''),
  createdAt: z.number().int().min(0),
  bestSeconds: z.number().int().min(0).nullable().default(null),
});
