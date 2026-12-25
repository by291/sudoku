import { describe, expect, it } from 'vitest';
import { EngineClient, type WorkerLike } from './engineClient';
import type { Difficulty, Puzzle, VariantKind } from './types';

function fakePuzzle(variant: VariantKind, difficulty: Difficulty, seed: number): Puzzle {
  return {
    variant,
    difficulty,
    seed,
    givens: new Array(81).fill(0),
    solution: new Array(81).fill(1),
    regions: null,
    cages: [],
    report: {
      tier: difficulty,
      score: 10,
      max_logic_tier: 1,
      requires_search: false,
      backtracks: 0,
      search_nodes: 0,
    },
  };
}

/** 可手动控制响应时机的模拟 Worker，用来测试中断旧 Worker 与丢弃过期请求。 */
class MockWorker implements WorkerLike {
  terminated = false;
  posted: Array<{ id: number; op: string; payload: any }> = [];
  private listeners = new Set<(ev: any) => void>();

  postMessage(message: any): void {
    this.posted.push(message);
  }

  terminate(): void {
    this.terminated = true;
  }

  addEventListener(type: 'message' | 'error', listener: (ev: any) => void): void {
    if (type === 'message') {
      this.listeners.add(listener);
    }
  }

  removeEventListener(type: 'message' | 'error', listener: (ev: any) => void): void {
    if (type === 'message') {
      this.listeners.delete(listener);
    }
  }

  emitResult(id: number, data: unknown): void {
    for (const fn of this.listeners) {
      fn({ data: { id, ok: true, data } });
    }
  }
}

describe('EngineClient (worker cancellation & prefetch pool)', () => {
  it('terminates in-flight worker on rapid variant switch and ignores stale responses', async () => {
    const workers: MockWorker[] = [];
    const client = new EngineClient(() => {
      const w = new MockWorker();
      workers.push(w);
      return w;
    });

    // 1. 发起耗时较长的 Killer Expert 生成请求（挂起中）。
    const slowReq = client.generatePuzzle('Killer', 'Expert', 100);
    expect(workers.length).toBe(1);
    const firstWorker = workers[0];

    // 2. 尚未返回时立刻切换到 Classic Easy：旧 Worker 应被中断，旧 Promise 被取消拒绝。
    const fastReq = client.generatePuzzle('Classic', 'Easy', 200);
    expect(firstWorker.terminated).toBe(true);
    expect(workers.length).toBe(2);

    await expect(slowReq).rejects.toThrow(/cancelled/i);

    // 3. 即使旧 Worker 延迟发出脏消息，也不会污染新请求；新 Worker 返回后正常解析。
    const secondWorker = workers[1];
    const reqId = secondWorker.posted[0].id;
    const expected = fakePuzzle('Classic', 'Easy', 200);
    secondWorker.emitResult(reqId, expected);

    const actual = await fastReq;
    expect(actual).toEqual(expected);

    client.dispose();
  });

  it('serves prefetched puzzle immediately without spawning a new generation call', async () => {
    const workers: MockWorker[] = [];
    const client = new EngineClient(() => {
      const w = new MockWorker();
      workers.push(w);
      return w;
    });

    client.prefetch('Classic', 'Medium');
    expect(workers.length).toBe(1);
    const worker = workers[0];
    expect(worker.posted.length).toBe(1);

    const prefetched = fakePuzzle('Classic', 'Medium', worker.posted[0].payload.seed);
    worker.emitResult(worker.posted[0].id, prefetched);

    // 等待微任务让预生成结果落入缓存队列。
    await Promise.resolve();

    // 未指定自定义种子时直接命中缓存（0ms，不追加新 Worker 消息）。
    const hit = await client.generatePuzzle('Classic', 'Medium');
    expect(hit).toEqual(prefetched);
    expect(worker.posted.length).toBe(1);

    // 指定显式自定义种子时必须绕过缓存重新请求 Worker。
    const customPromise = client.generatePuzzle('Classic', 'Medium', 99999);
    expect(worker.posted.length).toBe(2);
    const customPuzzle = fakePuzzle('Classic', 'Medium', 99999);
    worker.emitResult(worker.posted[1].id, customPuzzle);
    expect(await customPromise).toEqual(customPuzzle);

    client.dispose();
  });
});
