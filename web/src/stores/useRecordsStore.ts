/**
 * Reactive Zustand v3 store consolidating all long-term player achievements and records
 * (`ninegrid_records_v3`):
 * - Strongly-typed nested 5×4 `(variant, difficulty)` completion counts and personal best times;
 * - Validated Techniques Academy mastery progress (`completedLessons: LessonId[]`);
 * - Bounded 100-entry completed & abandoned match history;
 * - Curated puzzle bookmarks keyed cleanly by `PuzzleRef` (`{ variant, difficulty, seed }`);
 * - Deduplicated, sorted Daily Challenge completion calendar dates.
 */

import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { todayDateString } from '@/lib/date';
import {
  BookmarkedPuzzleSchema,
  DateStringSchema,
  LessonIdSchema,
  MatchRecordSchema,
  VariantStatsMapSchema,
  type BookmarkedPuzzle,
  type Difficulty,
  type LessonId,
  type MatchRecord,
  type PuzzleRef,
  type StatBucket,
  type VariantKind,
  type VariantStatsMap,
} from '@/lib/schemas';
import { createValidatedStorage } from './zodStorage';

export const RECORDS_STORE_KEY = 'ninegrid_records_v3';

const RECORDS_STORE_VERSION = 3;
const MAX_RECENT_HISTORY = 100;
const MAX_BOOKMARK_NOTE_LENGTH = 80;

const PersistedRecordsStateSchema = z.object({
  stats: VariantStatsMapSchema,
  completedLessons: z.array(LessonIdSchema),
  history: z.array(MatchRecordSchema),
  bookmarks: z.array(BookmarkedPuzzleSchema),
  dailyCompletedDates: z.array(DateStringSchema),
});

type PersistedRecordsState = z.infer<typeof PersistedRecordsStateSchema>;

export interface CompletionOptions {
  seed: number;
  mistakes?: number;
  hintsUsed?: number;
  isDaily?: boolean;
  dateStr?: string;
}

export interface AbandonedOptions {
  seed: number;
  seconds: number;
  mistakes: number;
  hintsUsed: number;
  givens: readonly number[];
  values: readonly number[];
  notes: readonly number[];
  isDaily?: boolean;
  dateStr?: string;
}

interface RecordsStoreState extends PersistedRecordsState {
  recordCompletion: (
    variant: VariantKind,
    difficulty: Difficulty,
    seconds: number,
    options: CompletionOptions,
  ) => void;
  recordAbandonedGame: (
    variant: VariantKind,
    difficulty: Difficulty,
    options: AbandonedOptions,
  ) => MatchRecord | null;
  markLessonCompleted: (lessonId: LessonId) => void;
  toggleBookmark: (ref: PuzzleRef) => boolean;
  updateBookmarkNote: (ref: PuzzleRef, note: string) => void;
  removeBookmark: (ref: PuzzleRef) => void;
  reset: () => void;
}

const INITIAL_RECORDS_STATE: PersistedRecordsState = {
  stats: {},
  completedLessons: [],
  history: [],
  bookmarks: [],
  dailyCompletedDates: [],
};

/** Looks up the aggregate statistics bucket for a `(variant, difficulty)` slot in O(1) time. */
export function getStatBucket(
  stats: VariantStatsMap,
  variant: VariantKind,
  difficulty: Difficulty,
): StatBucket | undefined {
  return stats[variant]?.[difficulty];
}

/** Returns true when two puzzle references identify the exact same `(variant, difficulty, seed)`. */
export function isSamePuzzleRef(a: PuzzleRef, b: PuzzleRef): boolean {
  return a.variant === b.variant && a.difficulty === b.difficulty && a.seed === b.seed;
}

/** Returns true when `ref` is currently saved in the player's bookmarks list. */
export function isBookmarkedRef(bookmarks: readonly BookmarkedPuzzle[], ref: PuzzleRef): boolean {
  return bookmarks.some((item) => isSamePuzzleRef(item, ref));
}

/** Returns true when a session contains at least one player-entered digit or pencil mark. */
export function hasSessionProgress(
  givens: readonly number[],
  values: readonly number[],
  notes: readonly number[],
): boolean {
  for (let i = 0; i < 81; i++) {
    if ((givens[i] === 0 && (values[i] ?? 0) !== 0) || (notes[i] ?? 0) !== 0) {
      return true;
    }
  }

  return false;
}

/** Computes rounded completion percentage (`0`–`100`) of player-filled empty cells. */
export function computeProgressPct(givens: readonly number[], values: readonly number[]): number {
  let emptyTotal = 0;
  let filledCount = 0;

  for (let i = 0; i < 81; i++) {
    if (givens[i] === 0) {
      emptyTotal++;
      if ((values[i] ?? 0) !== 0) {
        filledCount++;
      }
    }
  }

  if (emptyTotal === 0) {
    return 100;
  }

  return Math.min(100, Math.max(0, Math.round((filledCount / emptyTotal) * 100)));
}

function createRecordId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const useRecordsStore = create<RecordsStoreState>()(
  persist(
    (set, get) => ({
      ...INITIAL_RECORDS_STATE,

      recordCompletion: (variant, difficulty, seconds, options) => {
        const cleanSeconds = Math.max(0, Math.floor(seconds));
        const date =
          options.dateStr && DateStringSchema.safeParse(options.dateStr).success
            ? options.dateStr
            : todayDateString();
        const isDaily = Boolean(options.isDaily);
        const completedRef: PuzzleRef = { variant, difficulty, seed: options.seed };

        const entry: MatchRecord = {
          id: createRecordId(),
          date,
          finishedAt: Date.now(),
          variant,
          difficulty,
          seed: options.seed,
          outcome: 'won',
          seconds: cleanSeconds,
          mistakes: Math.max(0, Math.floor(options.mistakes ?? 0)),
          hintsUsed: Math.max(0, Math.floor(options.hintsUsed ?? 0)),
          isDaily,
        };

        set((state) => {
          // 1. Update strongly-typed nested 5×4 slot statistics.
          const variantBuckets = state.stats[variant] ?? {};
          const prev = variantBuckets[difficulty] ?? { completedCount: 0, bestSeconds: null };
          const nextStats: VariantStatsMap = {
            ...state.stats,
            [variant]: {
              ...variantBuckets,
              [difficulty]: {
                completedCount: prev.completedCount + 1,
                bestSeconds:
                  prev.bestSeconds === null
                    ? cleanSeconds
                    : Math.min(prev.bestSeconds, cleanSeconds),
              },
            },
          };

          // 2. Prepend to bounded 100-entry match history.
          const nextHistory = [entry, ...state.history].slice(0, MAX_RECENT_HISTORY);

          // 3. Record today's date in sorted daily completion dates when applicable.
          const nextDailyDates =
            isDaily && !state.dailyCompletedDates.includes(date)
              ? [...state.dailyCompletedDates, date].toSorted()
              : state.dailyCompletedDates;

          // 4. Tighten personal best time on any matching bookmarked puzzle.
          const nextBookmarks = state.bookmarks.map((item) => {
            if (!isSamePuzzleRef(item, completedRef)) {
              return item;
            }

            const nextBest =
              item.bestSeconds === null ? cleanSeconds : Math.min(item.bestSeconds, cleanSeconds);

            return nextBest === item.bestSeconds ? item : { ...item, bestSeconds: nextBest };
          });

          return {
            stats: nextStats,
            history: nextHistory,
            dailyCompletedDates: nextDailyDates,
            bookmarks: nextBookmarks,
          };
        });
      },

      recordAbandonedGame: (variant, difficulty, options) => {
        if (!hasSessionProgress(options.givens, options.values, options.notes)) {
          return null;
        }

        const date =
          options.dateStr && DateStringSchema.safeParse(options.dateStr).success
            ? options.dateStr
            : todayDateString();

        const entry: MatchRecord = {
          id: createRecordId(),
          date,
          finishedAt: Date.now(),
          variant,
          difficulty,
          seed: options.seed,
          outcome: 'abandoned',
          seconds: Math.max(0, Math.floor(options.seconds)),
          mistakes: Math.max(0, Math.floor(options.mistakes)),
          hintsUsed: Math.max(0, Math.floor(options.hintsUsed)),
          progressPct: computeProgressPct(options.givens, options.values),
          isDaily: Boolean(options.isDaily),
        };

        set((state) => ({
          history: [entry, ...state.history].slice(0, MAX_RECENT_HISTORY),
        }));

        return entry;
      },

      markLessonCompleted: (lessonId) =>
        set((state) =>
          state.completedLessons.includes(lessonId)
            ? state
            : { completedLessons: [...state.completedLessons, lessonId] },
        ),

      toggleBookmark: (ref) => {
        const state = get();
        const exists = isBookmarkedRef(state.bookmarks, ref);

        if (exists) {
          set({
            bookmarks: state.bookmarks.filter((item) => !isSamePuzzleRef(item, ref)),
          });

          return false;
        }

        // Seed personal best time from any prior completed win on this exact puzzle ref.
        let bestSeconds: number | null = null;
        for (const match of state.history) {
          if (match.outcome === 'won' && isSamePuzzleRef(match, ref)) {
            bestSeconds =
              bestSeconds === null ? match.seconds : Math.min(bestSeconds, match.seconds);
          }
        }

        const created: BookmarkedPuzzle = {
          variant: ref.variant,
          difficulty: ref.difficulty,
          seed: ref.seed,
          note: '',
          createdAt: Date.now(),
          bestSeconds,
        };

        set({
          bookmarks: [created, ...state.bookmarks],
        });

        return true;
      },

      updateBookmarkNote: (ref, note) => {
        const cleaned = note.trim().slice(0, MAX_BOOKMARK_NOTE_LENGTH);

        set((state) => ({
          bookmarks: state.bookmarks.map((item) =>
            isSamePuzzleRef(item, ref) ? { ...item, note: cleaned } : item,
          ),
        }));
      },

      removeBookmark: (ref) => {
        set((state) => ({
          bookmarks: state.bookmarks.filter((item) => !isSamePuzzleRef(item, ref)),
        }));
      },

      reset: () => set(INITIAL_RECORDS_STATE),
    }),
    {
      name: RECORDS_STORE_KEY,
      version: RECORDS_STORE_VERSION,
      storage: createValidatedStorage(PersistedRecordsStateSchema, RECORDS_STORE_VERSION),
      partialize: (state): PersistedRecordsState => ({
        stats: state.stats,
        completedLessons: state.completedLessons,
        history: state.history,
        bookmarks: state.bookmarks,
        dailyCompletedDates: state.dailyCompletedDates,
      }),
    },
  ),
);
