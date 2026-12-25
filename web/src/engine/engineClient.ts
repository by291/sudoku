/**
 * Web Worker + WASM 异步客户端。
 *
 * 核心防卡顿机制：
 * 1. 所有重计算均在独立 Worker 线程执行，主线程零阻塞；
 * 2. 递增 `requestId` 防止过期响应覆盖新选择；
 * 3. 快速切换变体/难度时，若已有出题任务在途，立即 `terminate()` 旧 Worker 并拉起新实例，杜绝排队积压；
 * 4. 空闲期后台预生成常用 `(variant, difficulty)` 的下一局存入内存池，点击“新游戏”时 0ms 秒开。
 */

import type { Difficulty, Hint, Puzzle, SolveResult, VariantKind } from './types';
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

/** 生成 50 位以内正整数随机种子，确保 JS `number` 与 Rust `u64` 之间无精度损失。 */
function randomSafeSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(2);
    crypto.getRandomValues(buf);
    const high = buf[0] & 0x3ffff; // 18 位
    const low = buf[1]; // 32 位 -> 合计 50 位安全正整数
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

  /** 确保当前存在可用的后台 Worker，并绑定统一的消息与错误监听。 */
  private ensureWorker(): WorkerLike {
    if (this.worker) {
      return this.worker;
    }

    const w = this.createWorker();
    w.addEventListener('message', (event: MessageEvent<{ id: number; ok: boolean; data?: any; error?: string }>) => {
      // 忽略来自已中断旧 Worker 的延迟脏消息。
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
    });

    w.addEventListener('error', (event: any) => {
      if (this.worker !== w) {
        return;
      }
      const err = new Error(event?.message ?? 'WASM worker crashed');
      this.resetWorker(err);
    });

    this.worker = w;
    return w;
  }

  /** 中断当前 Worker 并用指定错误拒绝所有未完成请求，以便下一次调用秒级拉起新 Worker。 */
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

  /** 向后台 Worker 派发一条 RPC 指令。 */
  private send<T>(op: WasmOp, payload: unknown, isPrefetch = false): { id: number; promise: Promise<T> } {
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
   * 异步生成唯一解数独题目。
   *
   * - 未指定 `seed` 且命中预生成缓存时 0ms 直接返回；
   * - 若已有前序出题请求正在计算，立即中断旧 Worker 避免排队卡顿。
   */
  async generatePuzzle(
    variant: VariantKind,
    difficulty: Difficulty,
    seed?: number,
  ): Promise<Puzzle> {
    const key = cacheKey(variant, difficulty);

    // 未指定自定义种子时优先消费后台预生成缓存。
    if (seed === undefined && this.prefetchCache.has(key)) {
      const cached = this.prefetchCache.get(key)!;
      this.prefetchCache.delete(key);
      return cached;
    }

    // 若前序出题（含后台预生成）仍占用 Worker，直接中断旧 Worker 确保新请求立刻执行。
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

  /** 异步请求无状态、两段式落子提示。 */
  async getHint(puzzle: Puzzle, currentBoard: number[]): Promise<Hint> {
    const { promise } = this.send<Hint>('hint', {
      puzzle,
      current_board: currentBoard,
    });
    return promise;
  }

  /** 异步精确求解并校验解唯一性。 */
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

  /** 空闲预生成指定 `(variant, difficulty)` 的下一局并放入内存缓存池。 */
  prefetch(variant: VariantKind, difficulty: Difficulty): void {
    if (this.disposed) {
      return;
    }

    const key = cacheKey(variant, difficulty);
    if (this.prefetchCache.has(key) || this.prefetchInFlight.has(key) || this.activeGenerationId !== null) {
      return;
    }

    this.prefetchInFlight.add(key);
    const seed = randomSafeSeed();
    const { promise } = this.send<Puzzle>('generate', { variant, difficulty, seed }, true);

    promise
      .then((puzzle) => {
        this.prefetchInFlight.delete(key);
        // 限制缓存上限为 8 局，防止长期游玩内存膨胀。
        if (this.prefetchCache.size >= 8) {
          const oldest = this.prefetchCache.keys().next().value;
          if (oldest) {
            this.prefetchCache.delete(oldest);
          }
        }
        this.prefetchCache.set(key, puzzle);
      })
      .catch(() => {
        // 预生成被新请求中断属于正常行为，静默忽略即可。
        this.prefetchInFlight.delete(key);
      });
  }

  /** 主动取消挂起中的生成任务。 */
  cancelPendingGeneration(): void {
    if (this.activeGenerationId !== null) {
      this.resetWorker(new Error('Generation cancelled'));
    }
  }

  /** 销毁客户端与后台 Worker 线程。 */
  dispose(): void {
    this.disposed = true;
    this.prefetchCache.clear();
    this.resetWorker(new Error('EngineClient disposed'));
  }
}

/** 应用级默认单例客户端（便于 PlayView 跨标签页复用同一个 Worker 与预生成缓存）。 */
export const sharedEngineClient = new EngineClient();
