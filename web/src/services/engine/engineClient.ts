/**
 * Async RPC client over the dedicated WASM Web Worker.
 *
 * Non-blocking safeguards:
 * 1. All heavy computation stays off the browser main thread;
 * 2. Monotonic request IDs discard stale replies from superseded calls;
 * 3. Rapid variant/difficulty switches immediately `terminate()` any in-flight worker and
 *    respawn a fresh instance (reusing browser WASM compilation cache) to prevent backlog;
 * 4. Idle prefetching pre-computes upcoming puzzles into a bounded in-memory pool for 0ms starts.
 */

import type { Difficulty, Hint, Puzzle, SolveResult, VariantKind } from '@/shared/types/sudoku';
import type { WasmOp } from './wasmLoader';

export interface WorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  addEventListener(type: 'message' | 'error', listener: (ev: any) => void): void;
  removeEventListener(type: 'message' | 'error', listener: (ev: any) => void): void;
}

interface PendingEntry {
  op: WasmOp;
  isPrefetch: boolean;
  resolve: (value: any) => void;
  reject: (err: Error) => void;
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

export class EngineClient {
  private readonly createWorker: () => WorkerLike;
  private worker: WorkerLike | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingEntry>();
  private activeGenerationId: number | null = null;
  private prefetchCache = new Map<string, Puzzle>();
  private prefetchInFlight = new Set<string>();
  private disposed = false;

  constructor(createWorker?: () => WorkerLike) {
    this.createWorker =
      createWorker ??
      (() =>
        new Worker(new URL('./engine.worker.ts', import.meta.url), {
          type: 'module',
        }));
  }

  /** Lazily spawns the background Worker and wires up message/error handlers. */
  private ensureWorker(): WorkerLike {
    if (this.worker) {
      return this.worker;
    }

    const w = this.createWorker();
    w.addEventListener(
      'message',
      (event: MessageEvent<{ id: number; ok: boolean; data?: any; error?: string }>) => {
        if (this.worker !== w) {
          return;
        }

        const { id, ok, data, error } = event.data;
        const entry = this.pending.get(id);
        if (!entry) {
          return;
        }

        this.pending.delete(id);
        if (this.activeGenerationId === id) {
          this.activeGenerationId = null;
        }

        if (ok) {
          entry.resolve(data);
        } else {
          entry.reject(new Error(error ?? 'Worker execution error'));
        }
      },
    );

    w.addEventListener('error', (event: any) => {
      if (this.worker !== w) {
        return;
      }
      this.resetWorker(new Error(event?.message ?? 'WASM worker crashed'));
    });

    this.worker = w;
    return w;
  }

  /** Terminates the active Worker and rejects all in-flight promises with `reason`. */
  private resetWorker(reason: Error): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }

    const entries = Array.from(this.pending.values());
    this.pending.clear();
    this.activeGenerationId = null;
    this.prefetchInFlight.clear();

    for (const entry of entries) {
      entry.reject(reason);
    }
  }

  /** Sends a single typed RPC request to the background Worker. */
  private send<T>(
    op: WasmOp,
    payload: unknown,
    isPrefetch = false,
  ): { id: number; promise: Promise<T> } {
    if (this.disposed) {
      return { id: -1, promise: Promise.reject(new Error('EngineClient disposed')) };
    }

    const w = this.ensureWorker();
    const id = this.nextId++;

    const promise = new Promise<T>((resolve, reject) => {
      this.pending.set(id, { op, isPrefetch, resolve, reject });
      w.postMessage({ id, op, payload });
    });

    return { id, promise };
  }

  /**
   * Generates a unique-solution puzzle off the main thread.
   *
   * Serves immediately from the idle prefetch cache when no explicit `seed` is requested,
   * and terminates any in-flight generation worker if superseded by a newer request.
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

      // Terminate any obsolete generation so it does not keep burning CPU or block future prefetches.
      if (this.activeGenerationId !== null) {
        this.resetWorker(new Error('Generation cancelled by cached puzzle switch'));
      }
      return cached;
    }

    if (this.activeGenerationId !== null || this.prefetchInFlight.size > 0) {
      this.resetWorker(new Error('Generation cancelled by newer request'));
    }

    const actualSeed = seed ?? randomSafeSeed();
    const { id, promise } = this.send<Puzzle>('generate', {
      variant,
      difficulty,
      seed: actualSeed,
    });
    this.activeGenerationId = id;

    return promise;
  }

  /** Requests a stateless two-stage hint from the Rust logical solver. */
  async getHint(puzzle: Puzzle, currentBoard: number[]): Promise<Hint> {
    const { promise } = this.send<Hint>('hint', {
      puzzle,
      current_board: currentBoard,
    });
    return promise;
  }

  /** Solves a board and checks uniqueness (`solutionCount` in `{0, 1, 2}`). */
  async solvePuzzle(
    puzzle: Pick<Puzzle, 'variant' | 'regions' | 'cages'>,
    board: number[],
  ): Promise<SolveResult> {
    const { promise } = this.send<SolveResult>('solve', {
      variant: puzzle.variant,
      board,
      regions: puzzle.regions,
      cages: puzzle.cages,
    });
    return promise;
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
      this.activeGenerationId !== null
    ) {
      return;
    }

    this.prefetchInFlight.add(key);
    const seed = randomSafeSeed();
    const { promise } = this.send<Puzzle>('generate', { variant, difficulty, seed }, true);

    promise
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
    if (this.activeGenerationId !== null) {
      this.resetWorker(new Error('Generation cancelled'));
    }
  }

  /** Disposes the client and terminates its background Worker. */
  dispose(): void {
    this.disposed = true;
    this.prefetchCache.clear();
    this.resetWorker(new Error('EngineClient disposed'));
  }
}

/** Shared application-level client instance preserving the Worker & prefetch pool across views. */
export const sharedEngineClient = new EngineClient();
