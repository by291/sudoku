/**
 * Dedicated background Web Worker exposing `sudoku-wasm` (`wasm-bindgen`) via Comlink.
 *
 * Keeps all puzzle generation, grading, and logical hint solving off the UI thread with
 * zero manual `postMessage` / request-ID protocol plumbing.
 */

import * as Comlink from 'comlink';
import type { Difficulty, Hint, Puzzle, SolveResult, VariantKind } from '@/shared/types/sudoku';
import initWasm, {
  generate_puzzle,
  get_hint,
  solve_puzzle,
} from './pkg/sudoku_wasm';

let initPromise: Promise<unknown> | null = null;

function ensureInitialized(): Promise<unknown> {
  if (!initPromise) {
    initPromise = initWasm().catch((err) => {
      // Clear cached rejection so subsequent RPC calls recover cleanly after transient load errors.
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export interface EngineWorkerApi {
  generate(variant: VariantKind, difficulty: Difficulty, seed: number): Promise<Puzzle>;
  hint(puzzle: Puzzle, currentBoard: number[]): Promise<Hint>;
  solve(
    variant: VariantKind,
    board: number[],
    regions: number[] | null,
    cages: Puzzle['cages'],
  ): Promise<SolveResult>;
}

const workerApi: EngineWorkerApi = {
  async generate(variant, difficulty, seed) {
    await ensureInitialized();
    return generate_puzzle({ variant, difficulty, seed }) as Puzzle;
  },

  async hint(puzzle, currentBoard) {
    await ensureInitialized();
    return get_hint({ puzzle, current_board: currentBoard }) as Hint;
  },

  async solve(variant, board, regions, cages) {
    await ensureInitialized();
    return solve_puzzle({ variant, board, regions, cages }) as SolveResult;
  },
};

Comlink.expose(workerApi);
