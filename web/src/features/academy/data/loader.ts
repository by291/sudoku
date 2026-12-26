/**
 * Per-tier lazy loader for the 23 Techniques Academy lesson payloads.
 *
 * Isolates dynamic `import()` boundaries out of `catalog.ts` so Home, Records, and Zod schemas
 * never pull tier chunk references, while letting `AcademyHubView` and `LessonDetailView` fetch
 * only the single tier needed (with in-flight deduplication, synchronous cache hydration for
 * flicker-free revisits, and automatic rejection eviction so retries recover cleanly).
 */

import { findLessonSummary, type LessonId } from './catalog';
import type { LessonTier, TechniqueLesson } from './types';

export type TierImporterMap = Record<LessonTier, () => Promise<readonly TechniqueLesson[]>>;

// Static dynamic-import literals allow Vite / Rolldown to emit 5 isolated lazy tier chunks.
const DEFAULT_TIER_IMPORTERS: TierImporterMap = {
  beginner: () => import('./beginner').then((m) => m.BEGINNER_LESSONS),
  intermediate: () => import('./intermediate').then((m) => m.INTERMEDIATE_LESSONS),
  advanced: () => import('./advanced').then((m) => m.ADVANCED_LESSONS),
  master: () => import('./master').then((m) => m.MASTER_LESSONS),
  variant: () => import('./variants').then((m) => m.VARIANT_LESSONS),
};

const tierPromiseCache = new Map<LessonTier, Promise<readonly TechniqueLesson[]>>();
const lessonCache = new Map<LessonId, TechniqueLesson>();
let cacheEpoch = 0;

/** Synchronously returns a previously loaded `TechniqueLesson`, or `null` on a cold cache miss. */
export function getCachedLesson(id: LessonId): TechniqueLesson | null {
  return lessonCache.get(id) ?? null;
}

/**
 * Loads all lessons belonging to a single curriculum tier, sharing any in-flight request and
 * evicting rejected promises so transient network failures can recover on retry.
 */
export function loadLessonTier(
  tier: LessonTier,
  importers: TierImporterMap = DEFAULT_TIER_IMPORTERS,
): Promise<readonly TechniqueLesson[]> {
  const existing = tierPromiseCache.get(tier);
  if (existing) {
    return existing;
  }

  const epoch = cacheEpoch;

  const pending = importers[tier]()
    .then((lessons) => {
      // Ignore settlements from before `resetLessonLoaderCache()` so stale promises never pollute fresh state.
      if (epoch === cacheEpoch) {
        for (const lesson of lessons) {
          lessonCache.set(lesson.id, lesson);
        }
      }
      return lessons;
    })
    .catch((err: unknown) => {
      // Evict only this promise if still current so subsequent retries trigger a fresh chunk fetch.
      if (epoch === cacheEpoch && tierPromiseCache.get(tier) === pending) {
        tierPromiseCache.delete(tier);
      }
      throw err;
    });

  tierPromiseCache.set(tier, pending);
  return pending;
}

/**
 * Resolves a full `TechniqueLesson` by identifier, loading only its owning tier chunk when not
 * already cached. Returns `null` for unrecognized IDs without triggering any network import.
 */
export async function loadLessonById(
  id: string,
  importers: TierImporterMap = DEFAULT_TIER_IMPORTERS,
): Promise<TechniqueLesson | null> {
  const summary = findLessonSummary(id);
  if (!summary) {
    return null;
  }

  const cached = lessonCache.get(summary.id);
  if (cached) {
    return cached;
  }

  await loadLessonTier(summary.tier, importers);
  return lessonCache.get(summary.id) ?? null;
}

/** Fire-and-forget prefetcher invoked on card and prev/next hover/focus for instant navigation. */
export function preloadLessonTier(tier: LessonTier): void {
  void loadLessonTier(tier).catch(() => {
    // Ignore speculative preload failures; explicit navigation handles error & retry UI.
  });
}

/** Clears both tier and lesson caches between unit tests for deterministic cold-start assertions. */
export function resetLessonLoaderCache(): void {
  cacheEpoch += 1;
  tierPromiseCache.clear();
  lessonCache.clear();
}
