/**
 * Dedicated background Web Worker exposing `sudoku-wasm` (`wasm-bindgen`) via Comlink.
 *
 * Keeps all puzzle generation, grading, and logical hint solving off the UI thread using
 * strict `camelCase` WASM exports and request payloads.
 */

import * as Comlink from 'comlink';
import type { Difficulty, Hint, Puzzle, VariantKind } from '@/lib/types';
import initWasm, { generatePuzzle, getHint } from './pkg/sudoku_wasm';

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
}

const workerApi: EngineWorkerApi = {
  async generate(variant, difficulty, seed) {
    await ensureInitialized();
    return generatePuzzle({ variant, difficulty, seed }) as Puzzle;
  },

  async hint(puzzle, currentBoard) {
    await ensureInitialized();
    return getHint({ puzzle, currentBoard }) as Hint;
  },
};

Comlink.expose(workerApi);
