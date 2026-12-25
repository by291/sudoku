import { describe, expect, it } from 'vitest';
import type { Difficulty, Puzzle, VariantKind } from '@/shared/types/sudoku';
import { EngineClient, type EngineChannel } from './engineClient';
import type { EngineWorkerApi } from './engine.worker';

function fakePuzzle(variant: VariantKind, difficulty: Difficulty, seed: number): Puzzle {
  return {
    variant,
    difficulty,
    seed,
    givens: Array.from({ length: 81 }, () => 0),
    solution: Array.from({ length: 81 }, () => 1),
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

class MockChannel implements EngineChannel {
  terminated = false;
  calls: Array<{
    variant: VariantKind;
    difficulty: Difficulty;
    seed: number;
    resolve: (p: Puzzle) => void;
  }> = [];

  api: EngineWorkerApi = {
    generate: (variant, difficulty, seed) =>
      new Promise<Puzzle>((resolve) => {
        this.calls.push({ variant, difficulty, seed, resolve });
      }),
    hint: async () => {
      throw new Error('unused');
    },
    solve: async () => {
      throw new Error('unused');
    },
  };

  terminate(): void {
    this.terminated = true;
  }
}

describe('EngineClient (Comlink worker cancellation & prefetch pool)', () => {
  it('terminates in-flight channel on rapid variant switch and ignores stale responses', async () => {
    const channels: MockChannel[] = [];
    const client = new EngineClient(() => {
      const ch = new MockChannel();
      channels.push(ch);
      return ch;
    });

    const slowReq = client.generatePuzzle('Killer', 'Expert', 100);
    expect(channels.length).toBe(1);
    const firstChannel = channels[0];

    const fastReq = client.generatePuzzle('Classic', 'Easy', 200);
    expect(firstChannel.terminated).toBe(true);
    expect(channels.length).toBe(2);

    await expect(slowReq).rejects.toThrow(/cancelled/i);

    const expected = fakePuzzle('Classic', 'Easy', 200);
    channels[1].calls[0].resolve(expected);

    expect(await fastReq).toEqual(expected);
    client.dispose();
  });

  it('serves prefetched puzzle immediately without spawning a new generation call', async () => {
    const channels: MockChannel[] = [];
    const client = new EngineClient(() => {
      const ch = new MockChannel();
      channels.push(ch);
      return ch;
    });

    client.prefetch('Classic', 'Medium');
    expect(channels.length).toBe(1);
    const ch = channels[0];
    expect(ch.calls.length).toBe(1);

    const prefetched = fakePuzzle('Classic', 'Medium', ch.calls[0].seed);
    ch.calls[0].resolve(prefetched);
    await Promise.resolve();
    await Promise.resolve();

    const hit = await client.generatePuzzle('Classic', 'Medium');
    expect(hit).toEqual(prefetched);
    expect(ch.calls.length).toBe(1);

    const customPromise = client.generatePuzzle('Classic', 'Medium', 99999);
    expect(ch.calls.length).toBe(2);
    const customPuzzle = fakePuzzle('Classic', 'Medium', 99999);
    ch.calls[1].resolve(customPuzzle);
    expect(await customPromise).toEqual(customPuzzle);

    client.dispose();
  });

  it('cancels an active in-flight generation when serving a different slot from prefetch cache', async () => {
    const channels: MockChannel[] = [];
    const client = new EngineClient(() => {
      const ch = new MockChannel();
      channels.push(ch);
      return ch;
    });

    client.prefetch('Classic', 'Easy');
    const ch0 = channels[0];
    const cachedClassic = fakePuzzle('Classic', 'Easy', ch0.calls[0].seed);
    ch0.calls[0].resolve(cachedClassic);
    await Promise.resolve();
    await Promise.resolve();

    const slowKiller = client.generatePuzzle('Killer', 'Expert', 777);

    const hit = await client.generatePuzzle('Classic', 'Easy');
    expect(hit).toEqual(cachedClassic);
    expect(ch0.terminated).toBe(true);
    await expect(slowKiller).rejects.toThrow(/cancelled/i);

    client.dispose();
  });
});
