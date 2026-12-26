/**
 * Narrow async port interface for the Sudoku puzzle/hint engine.
 *
 * Components, stores, and tests depend on `EnginePort` rather than the concrete Worker-backed
 * `EngineClient` class so unit tests can pass strictly-typed stubs without unsafe type casts.
 */

import type { Difficulty, Hint, Puzzle, VariantKind } from '@/lib/types';

export interface EnginePort {
  /** Pre-warms the compiled WASM module and background Worker before entering Play. */
  warmup(): void;

  /** Generates a uniquely solvable puzzle matching the requested variant, difficulty, and optional seed. */
  generatePuzzle(variant: VariantKind, difficulty: Difficulty, seed?: number): Promise<Puzzle>;

  /** Computes a stateless logical hint for the current 81-cell board state. */
  getHint(puzzle: Puzzle, currentBoard: number[]): Promise<Hint>;

  /** Pre-computes one upcoming puzzle during Worker idle time. */
  prefetch(variant: VariantKind, difficulty: Difficulty): void;

  /** Cancels any currently running puzzle generation request. */
  cancelPendingGeneration(): void;

  /** Disposes underlying Worker resources and rejects pending calls. */
  dispose(): void;
}
