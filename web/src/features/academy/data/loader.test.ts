/**
 * Unit tests for Academy catalog lookup helpers (`findLessonSummary`, `getAdjacentLessonSummaries`)
 * and per-tier lazy lesson loading (`loadLessonById`, `getCachedLesson`, promise deduplication,
 * and rejection eviction for retries).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACADEMY_CATALOG,
  findLessonSummary,
  getAdjacentLessonSummaries,
  type LessonId,
} from './catalog';
import {
  getCachedLesson,
  loadLessonById,
  resetLessonLoaderCache,
  type TierImporterMap,
} from './loader';
import type { TechniqueLesson } from './types';

function makeStubLesson(id: LessonId): TechniqueLesson {
  const summary = findLessonSummary(id);
  if (!summary) {
    throw new Error(`Unknown stub lesson id: ${id}`);
  }

  return {
    id: summary.id,
    order: summary.order,
    tier: summary.tier,
    variant: summary.variant,
    showAllCandidates: false,
    name: summary.name,
    englishName: summary.englishName,
    coreIdea: '核心思路',
    whenToUse: '适用时机',
    mnemonic: '记忆口诀',
    demoBoard: '0'.repeat(81),
    steps: [{ title: '步骤 1', explanation: '说明 1' }],
    drill: {
      board: '0'.repeat(81),
      prompt: '练习提示',
      mode: 'place',
      targets: [{ cell: 0, digit: 1 }],
      successExplanation: '答对了',
    },
  };
}

describe('Academy catalog helpers & per-tier lazy loader', () => {
  beforeEach(() => {
    resetLessonLoaderCache();
  });

  it('resolves lesson summaries and adjacent prev/next entries in O(1)', () => {
    expect(findLessonSummary('xy-chain')).toMatchObject({
      id: 'xy-chain',
      order: 14,
      tier: 'master',
      name: 'XY-Chain（双值链）',
    });
    expect(findLessonSummary('non-existent-lesson')).toBeNull();

    const first = ACADEMY_CATALOG[0];
    const second = ACADEMY_CATALOG[1];
    const last = ACADEMY_CATALOG[ACADEMY_CATALOG.length - 1];
    const penultimate = ACADEMY_CATALOG[ACADEMY_CATALOG.length - 2];

    expect(getAdjacentLessonSummaries(first.id)).toEqual({ prev: null, next: second });
    expect(getAdjacentLessonSummaries(last.id)).toEqual({ prev: penultimate, next: null });
    expect(getAdjacentLessonSummaries(second.id)).toEqual({
      prev: first,
      next: ACADEMY_CATALOG[2],
    });
  });

  it('loads only the requested tier, deduplicates concurrent requests, and hydrates synchronous cache', async () => {
    const skyscraper = makeStubLesson('skyscraper');
    const xyChain = makeStubLesson('xy-chain');

    const importers: TierImporterMap = {
      beginner: vi.fn(),
      intermediate: vi.fn(),
      advanced: vi.fn(),
      master: vi.fn().mockResolvedValue([skyscraper, xyChain]),
      variant: vi.fn(),
    };

    expect(getCachedLesson('skyscraper')).toBeNull();
    expect(getCachedLesson('xy-chain')).toBeNull();

    // Concurrent lookups in the same tier must share one in-flight dynamic import.
    const [loadedA, loadedB] = await Promise.all([
      loadLessonById('skyscraper', importers),
      loadLessonById('xy-chain', importers),
    ]);

    expect(loadedA).toEqual(skyscraper);
    expect(loadedB).toEqual(xyChain);
    expect(importers.master).toHaveBeenCalledTimes(1);
    expect(importers.beginner).not.toHaveBeenCalled();
    expect(importers.intermediate).not.toHaveBeenCalled();
    expect(importers.advanced).not.toHaveBeenCalled();
    expect(importers.variant).not.toHaveBeenCalled();

    // Synchronous cache is now populated for both lessons in the loaded tier.
    expect(getCachedLesson('skyscraper')).toEqual(skyscraper);
    expect(getCachedLesson('xy-chain')).toEqual(xyChain);
  });

  it('returns null for unknown lesson IDs without triggering any tier import', async () => {
    const importers: TierImporterMap = {
      beginner: vi.fn(),
      intermediate: vi.fn(),
      advanced: vi.fn(),
      master: vi.fn(),
      variant: vi.fn(),
    };

    expect(await loadLessonById('does-not-exist', importers)).toBeNull();
    for (const loaderFn of Object.values(importers)) {
      expect(loaderFn).not.toHaveBeenCalled();
    }
  });

  it('evicts rejected tier promises so subsequent retries recover cleanly', async () => {
    const pointing = makeStubLesson('pointing');
    const intermediateImporter = vi
      .fn()
      .mockRejectedValueOnce(new Error('network blip'))
      .mockResolvedValueOnce([pointing]);

    const importers: TierImporterMap = {
      beginner: vi.fn(),
      intermediate: intermediateImporter,
      advanced: vi.fn(),
      master: vi.fn(),
      variant: vi.fn(),
    };

    await expect(loadLessonById('pointing', importers)).rejects.toThrow('network blip');
    expect(getCachedLesson('pointing')).toBeNull();

    // A second attempt must re-invoke the importer instead of reusing the failed promise.
    const retried = await loadLessonById('pointing', importers);
    expect(retried).toEqual(pointing);
    expect(intermediateImporter).toHaveBeenCalledTimes(2);
    expect(getCachedLesson('pointing')).toEqual(pointing);
  });

  it('ignores stale tier settlements that complete after resetLessonLoaderCache', async () => {
    const stalePointing = makeStubLesson('pointing');
    let resolveStale!: (lessons: readonly TechniqueLesson[]) => void;

    const staleImporters: TierImporterMap = {
      beginner: vi.fn(),
      intermediate: vi.fn(
        () =>
          new Promise<readonly TechniqueLesson[]>((resolve) => {
            resolveStale = resolve;
          }),
      ),
      advanced: vi.fn(),
      master: vi.fn(),
      variant: vi.fn(),
    };

    const inFlight = loadLessonById('pointing', staleImporters);
    resetLessonLoaderCache();

    resolveStale([stalePointing]);
    await inFlight;

    // Settlement from before the reset must not pollute the fresh post-reset cache.
    expect(getCachedLesson('pointing')).toBeNull();
  });

  it('loads real solver-verified lessons dynamically from all 5 curriculum tiers', async () => {
    const sampleIds: readonly LessonId[] = [
      'hidden-single-box',
      'pointing',
      'x-wing',
      'skyscraper',
      'killer-rule-of-45',
    ];

    for (const id of sampleIds) {
      const lesson = await loadLessonById(id);
      expect(lesson).not.toBeNull();
      expect(lesson?.id).toBe(id);
      expect(lesson?.steps.length).toBeGreaterThanOrEqual(3);
      expect(lesson?.drill.targets.length).toBeGreaterThan(0);
    }
  });
});
