import { describe, expect, it } from 'vitest';
import type { Difficulty, Puzzle, VariantKind } from '@/shared/types/sudoku';
import { EngineClient, type WorkerLike } from './engineClient';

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

    const slowReq = client.generatePuzzle('Killer', 'Expert', 100);
    expect(workers.length).toBe(1);
    const firstWorker = workers[0];

    const fastReq = client.generatePuzzle('Classic', 'Easy', 200);
    expect(firstWorker.terminated).toBe(true);
    expect(workers.length).toBe(2);

    await expect(slowReq).rejects.toThrow(/cancelled/i);

    const secondWorker = workers[1];
    const reqId = secondWorker.posted[0].id;
    const expected = fakePuzzle('Classic', 'Easy', 200);
    secondWorker.emitResult(reqId, expected);

    expect(await fastReq).toEqual(expected);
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
    await Promise.resolve();

    const hit = await client.generatePuzzle('Classic', 'Medium');
    expect(hit).toEqual(prefetched);
    expect(worker.posted.length).toBe(1);

    const customPromise = client.generatePuzzle('Classic', 'Medium', 99999);
    expect(worker.posted.length).toBe(2);
    const customPuzzle = fakePuzzle('Classic', 'Medium', 99999);
    worker.emitResult(worker.posted[1].id, customPuzzle);
    expect(await customPromise).toEqual(customPuzzle);

    client.dispose();
  });

  it('cancels an active in-flight generation when serving a different slot from prefetch cache', async () => {
    const workers: MockWorker[] = [];
    const client = new EngineClient(() => {
      const w = new MockWorker();
      workers.push(w);
      return w;
    });

    // 1. Prefetch Classic Easy into cache.
    client.prefetch('Classic', 'Easy');
    const w0 = workers[0];
    const cachedClassic = fakePuzzle('Classic', 'Easy', w0.posted[0].payload.seed);
    w0.emitResult(w0.posted[0].id, cachedClassic);
    await Promise.resolve();

    // 2. Start a slow Killer Expert generation.
    const slowKiller = client.generatePuzzle('Killer', 'Expert', 777);

    // 3. Switch back to Classic Easy (served from cache): old Killer worker must be terminated.
    const hit = await client.generatePuzzle('Classic', 'Easy');
    expect(hit).toEqual(cachedClassic);
    expect(w0.terminated).toBe(true);
    await expect(slowKiller).rejects.toThrow(/cancelled/i);

    client.dispose();
  });
});
