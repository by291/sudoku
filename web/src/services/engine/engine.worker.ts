/**
 * Dedicated background Web Worker exposing `sudoku-wasm` (`wasm-bindgen` + `tsify`) via Comlink.
 *
 * Accepts an optional pre-compiled `WebAssembly.Module` cached on the main thread so respawning
 * a Worker after cancelling a heavy generation skips network fetch and WASM compilation (<1ms).
 */

import * as Comlink from 'comlink';
import type { Difficulty, Hint, Puzzle, VariantKind } from '@/lib/types';
import initWasm, { generatePuzzle, getHint } from './pkg/sudoku_wasm';

let initPromise: Promise<unknown> | null = null;

function ensureInitialized(compiledModule?: WebAssembly.Module): Promise<unknown> {
  if (!initPromise) {
    initPromise = (
      compiledModule ? initWasm({ module_or_path: compiledModule }) : initWasm()
    ).catch((err) => {
      // Clear cached rejection so subsequent RPC calls recover cleanly after transient load errors.
      initPromise = null;
      throw err;
    });
  }

  return initPromise;
}

export interface EngineWorkerApi {
  warmup(compiledModule?: WebAssembly.Module): Promise<void>;
  generate(
    variant: VariantKind,
    difficulty: Difficulty,
    seed: number,
    compiledModule?: WebAssembly.Module,
  ): Promise<Puzzle>;
  hint(puzzle: Puzzle, currentBoard: number[], compiledModule?: WebAssembly.Module): Promise<Hint>;
}

const workerApi: EngineWorkerApi = {
  async warmup(compiledModule) {
    await ensureInitialized(compiledModule);
  },

  async generate(variant, difficulty, seed, compiledModule) {
    await ensureInitialized(compiledModule);
    return generatePuzzle({ variant, difficulty, seed });
  },

  async hint(puzzle, currentBoard, compiledModule) {
    await ensureInitialized(compiledModule);
    return getHint({ puzzle, currentBoard });
  },
};

Comlink.expose(workerApi);
