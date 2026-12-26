/**
 * Shared TypeScript types for NineGrid.
 *
 * Re-exports all Zod-derived wire and persistence types from `./schemas` alongside pure
 * in-memory navigation and solver utility types so every feature imports from `@/lib/types`.
 */

import type { Difficulty, VariantKind } from './schemas';

export type {
  BookmarkedPuzzle,
  Cage,
  DailySavedSession,
  Difficulty,
  DifficultyReport,
  DifficultyStatsMap,
  Hint,
  HintElimination,
  HintKind,
  HintLink,
  LessonId,
  MatchOutcome,
  MatchRecord,
  Puzzle,
  PuzzleRef,
  SavedBoardSession,
  SavedSession,
  StatBucket,
  StatsMap,
  TechniqueId,
  ThemeMode,
  VariantKind,
  VariantStatsMap,
} from './schemas';

/** Parameters describing how a screen intends to launch or resume a Play session. */
export interface PlayLaunchIntent {
  variant: VariantKind;
  difficulty: Difficulty;
  seed?: number;
  isDaily?: boolean;
  resumeSaved?: boolean;
}

/** Exact solver and uniqueness verification response returned by WASM `solvePuzzle`. */
export interface SolveResult {
  solution: number[] | null;
  solutionCount: number;
}
