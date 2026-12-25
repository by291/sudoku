/**
 * Non-blocking RPC client over the dedicated Comlink + `wasm-bindgen` Web Worker.
 *
 * Guarantees responsive UI:
 * 1. All WASM compute runs off the main thread via Comlink proxy calls;
 * 2. Rapid variant/difficulty switches immediately terminate any obsolete in-flight Worker
 *    and respawn a fresh instance so heavy Expert generations never queue up;
 * 3. Idle prefetching pre-computes upcoming puzzles into a bounded 8-slot in-memory cache.
 */

import * as Comlink from 'comlink';
import type { Difficulty, Hint, Puzzle, SolveResult, VariantKind } from '@/shared/types/sudoku';
import type { EngineWorkerApi } from './engine.worker';

export interface EngineChannel {
  api: EngineWorkerApi;
  terminate(): void;
}

/** Generates a 50-bit safe positive integer seed lossless between JS `number` and Rust `u64`. */
function randomSafeSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(2);
    crypto.getRandomValues(buf);
    const high = buf[0] & 0x3ffff;
    const low = buf[1];
    return high * 0x1_0000_0000 + low + 1;
  }
  return Math.floor(Math.random() * 1e14) + 1;
}

function cacheKey(variant: VariantKind, difficulty: Difficulty): string {
  return `${variant}:${difficulty}`;
}

function createDefaultChannel(): EngineChannel {
  const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), {
    type: 'module',
  });
  const api = Comlink.wrap<EngineWorkerApi>(worker);

  return {
    api: {
      generate: (variant, difficulty, seed) => api.generate(variant, difficulty, seed),
      hint: (puzzle, currentBoard) => api.hint(puzzle, currentBoard),
      solve: (variant, board, regions, cages) => api.solve(variant, board, regions, cages),
    },
    terminate: () => {
      api[Comlink.releaseProxy]();
      worker.terminate();
    },
  };
}

export class EngineClient {
  private readonly createChannel: () => EngineChannel;
  private channel: EngineChannel | null = null;
  private generationToken = 0;
  private activeGeneration = false;
  private pendingRejectors = new Set<(err: Error) => void>();
  private prefetchCache = new Map<string, Puzzle>();
  private prefetchInFlight = new Set<string>();
  private disposed = false;

  constructor(createChannel?: () => EngineChannel) {
    this.createChannel = createChannel ?? createDefaultChannel;
  }

  private ensureChannel(): EngineChannel {
    if (!this.channel) {
      this.channel = this.createChannel();
    }
    return this.channel;
  }

  /** Terminates the active Worker channel and rejects all in-flight calls with `reason`. */
  private resetChannel(reason: Error): void {
    this.generationToken++;
    if (this.channel) {
      this.channel.terminate();
      this.channel = null;
    }

    const rejectors = Array.from(this.pendingRejectors);
    this.pendingRejectors.clear();
    this.activeGeneration = false;
    this.prefetchInFlight.clear();

    for (const reject of rejectors) {
      reject(reason);
    }
  }

  /** Races a Comlink RPC promise against channel termination so cancellations settle immediately. */
  private trackCall<T>(call: (api: EngineWorkerApi) => Promise<T>): Promise<T> {
    if (this.disposed) {
      return Promise.reject(new Error('EngineClient disposed'));
    }

    const ch = this.ensureChannel();
    const token = this.generationToken;

    return new Promise<T>((resolve, reject) => {
      const onCancel = (err: Error) => {
        this.pendingRejectors.delete(onCancel);
        reject(err);
      };
      this.pendingRejectors.add(onCancel);

      call(ch.api).then(
        (value) => {
          this.pendingRejectors.delete(onCancel);
          if (this.generationToken !== token) {
            reject(new Error('Generation cancelled'));
            return;
          }
          resolve(value);
        },
        (err) => {
          this.pendingRejectors.delete(onCancel);
          reject(err instanceof Error ? err : new Error(String(err)));
        },
      );
    });
  }

  /**
   * Generates a unique-solution puzzle off the main thread.
   *
   * Serves immediately from the idle prefetch cache when no explicit `seed` is requested,
   * and terminates any obsolete in-flight generation Worker when superseded.
   */
  async generatePuzzle(
    variant: VariantKind,
    difficulty: Difficulty,
    seed?: number,
  ): Promise<Puzzle> {
    const key = cacheKey(variant, difficulty);

    if (seed === undefined && this.prefetchCache.has(key)) {
      const cached = this.prefetchCache.get(key)!;
      this.prefetchCache.delete(key);

      if (this.activeGeneration) {
        this.resetChannel(new Error('Generation cancelled by cached puzzle switch'));
      }
      return cached;
    }

    if (this.activeGeneration || this.prefetchInFlight.size > 0) {
      this.resetChannel(new Error('Generation cancelled by newer request'));
    }

    const actualSeed = seed ?? randomSafeSeed();
    this.activeGeneration = true;

    try {
      return await this.trackCall((api) => api.generate(variant, difficulty, actualSeed));
    } finally {
      this.activeGeneration = false;
    }
  }

  /** Requests a stateless two-stage hint from the Rust logical solver. */
  async getHint(puzzle: Puzzle, currentBoard: number[]): Promise<Hint> {
    return this.trackCall((api) => api.hint(puzzle, currentBoard));
  }

  /** Solves a board and checks uniqueness (`solutionCount` in `{0, 1, 2}`). */
  async solvePuzzle(
    puzzle: Pick<Puzzle, 'variant' | 'regions' | 'cages'>,
    board: number[],
  ): Promise<SolveResult> {
    return this.trackCall((api) => api.solve(puzzle.variant, board, puzzle.regions, puzzle.cages));
  }

  /** Pre-computes one upcoming puzzle during Worker idle time (capped at 8 cached slots). */
  prefetch(variant: VariantKind, difficulty: Difficulty): void {
    if (this.disposed) {
      return;
    }

    const key = cacheKey(variant, difficulty);
    if (
      this.prefetchCache.has(key) ||
      this.prefetchInFlight.has(key) ||
      this.activeGeneration
    ) {
      return;
    }

    this.prefetchInFlight.add(key);
    const seed = randomSafeSeed();

    this.trackCall((api) => api.generate(variant, difficulty, seed))
      .then((puzzle) => {
        this.prefetchInFlight.delete(key);
        if (this.prefetchCache.size >= 8) {
          const oldest = this.prefetchCache.keys().next().value;
          if (oldest) {
            this.prefetchCache.delete(oldest);
          }
        }
        this.prefetchCache.set(key, puzzle);
      })
      .catch(() => {
        this.prefetchInFlight.delete(key);
      });
  }

  /** Cancels any currently running generation request. */
  cancelPendingGeneration(): void {
    if (this.activeGeneration) {
      this.resetChannel(new Error('Generation cancelled'));
    }
  }

  /** Disposes the client and terminates its background Worker. */
  dispose(): void {
    this.disposed = true;
    this.prefetchCache.clear();
    this.resetChannel(new Error('EngineClient disposed'));
  }
}

/** Shared application-level client instance preserving the Worker & prefetch pool across views. */
export const sharedEngineClient = new EngineClient();
