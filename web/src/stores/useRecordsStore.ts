/**
 * Reactive Zustand store managing all long-term player records:
 * - 5×4 `(variant, difficulty)` completion counts and personal best times;
 * - 100-entry completed & abandoned match history;
 * - Curated puzzle bookmarks with optional notes and synced personal best times;
 * - Completed Daily Challenge calendar dates.
 */

import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { todayDateString } from '@/lib/dailySeed';
import {
  BookmarkedPuzzleSchema,
  DateStringSchema,
  MatchRecordSchema,
  StatsMapSchema,
  type BookmarkedPuzzle,
  type Difficulty,
  type MatchRecord,
  type StatsMap,
  type VariantKind,
} from '@/lib/schemas';
import { createValidatedStorage } from './zodStorage';

export const RECORDS_STORE_KEY = 'ninegrid_records_v2';

const MAX_RECENT_HISTORY = 100;
const MAX_BOOKMARK_NOTE_LENGTH = 80;

const PersistedRecordsStateSchema = z.object({
  stats: StatsMapSchema,
  history: z.array(MatchRecordSchema),
  bookmarks: z.array(BookmarkedPuzzleSchema),
  dailyCompletedDates: z.array(DateStringSchema),
});

type PersistedRecordsState = z.infer<typeof PersistedRecordsStateSchema>;

export interface BookmarkTarget {
  variant: VariantKind;
  difficulty: Difficulty;
  seed: number;
}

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
  toggleBookmark: (target: BookmarkTarget) => boolean;
  updateBookmarkNote: (key: string, note: string) => void;
  removeBookmark: (key: string) => void;
  reset: () => void;
}

const INITIAL_RECORDS_STATE: PersistedRecordsState = {
  stats: {},
  history: [],
  bookmarks: [],
  dailyCompletedDates: [],
};

/** Builds the canonical statistics bucket key for a `(variant, difficulty)` slot. */
export function statKey(variant: VariantKind, difficulty: Difficulty): string {
  return `${variant}:${difficulty}`;
}

/** Builds the canonical deduplication key for a bookmarked `(variant, difficulty, seed)` puzzle. */
export function bookmarkKey(variant: VariantKind, difficulty: Difficulty, seed: number): string {
  return `${variant}:${difficulty}:${seed}`;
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
          // 1. Update aggregate 5×4 slot stats.
          const key = statKey(variant, difficulty);
          const prev = state.stats[key] ?? { completedCount: 0, bestSeconds: null };
          const nextStats: StatsMap = {
            ...state.stats,
            [key]: {
              completedCount: prev.completedCount + 1,
              bestSeconds:
                prev.bestSeconds === null
                  ? cleanSeconds
                  : Math.min(prev.bestSeconds, cleanSeconds),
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
          const bmKey = bookmarkKey(variant, difficulty, options.seed);
          const nextBookmarks = state.bookmarks.map((item) => {
            if (item.key !== bmKey) {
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

      toggleBookmark: (target) => {
        const key = bookmarkKey(target.variant, target.difficulty, target.seed);
        const state = get();
        const exists = state.bookmarks.some((item) => item.key === key);

        if (exists) {
          set({
            bookmarks: state.bookmarks.filter((item) => item.key !== key),
          });
          return false;
        }

        // Seed personal best time from any prior completed win on this exact puzzle seed.
        let bestSeconds: number | null = null;
        for (const match of state.history) {
          if (
            match.outcome === 'won' &&
            match.variant === target.variant &&
            match.difficulty === target.difficulty &&
            match.seed === target.seed
          ) {
            bestSeconds =
              bestSeconds === null ? match.seconds : Math.min(bestSeconds, match.seconds);
          }
        }

        const created: BookmarkedPuzzle = {
          key,
          variant: target.variant,
          difficulty: target.difficulty,
          seed: target.seed,
          note: '',
          createdAt: Date.now(),
          bestSeconds,
        };

        set({
          bookmarks: [created, ...state.bookmarks],
        });
        return true;
      },

      updateBookmarkNote: (key, note) => {
        const cleaned = note.trim().slice(0, MAX_BOOKMARK_NOTE_LENGTH);
        set((state) => ({
          bookmarks: state.bookmarks.map((item) =>
            item.key === key ? { ...item, note: cleaned } : item,
          ),
        }));
      },

      removeBookmark: (key) => {
        set((state) => ({
          bookmarks: state.bookmarks.filter((item) => item.key !== key),
        }));
      },

      reset: () => set(INITIAL_RECORDS_STATE),
    }),
    {
      name: RECORDS_STORE_KEY,
      storage: createValidatedStorage(PersistedRecordsStateSchema),
      partialize: (state): PersistedRecordsState => ({
        stats: state.stats,
        history: state.history,
        bookmarks: state.bookmarks,
        dailyCompletedDates: state.dailyCompletedDates,
      }),
    },
  ),
);
