/**
 * Reactive Zustand v3 store managing active in-progress Sudoku game sessions (`ninegrid_sessions_v3`).
 *
 * Separates normal per-variant auto-saves (`byVariant`) from today's Daily Challenge (`daily`).
 * Each Daily Challenge session stores its explicit local calendar date (`YYYY-MM-DD`) so date
 * cutovers work directly by date comparison without recomputing deterministic hashes.
 */

import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { todayDateString } from '@/lib/date';
import {
  DailySavedSessionSchema,
  SavedBoardSessionSchema,
  VariantKindSchema,
  type DailySavedSession,
  type SavedBoardSession,
  type VariantKind,
} from '@/lib/schemas';
import { createValidatedStorage } from './zodStorage';

export const SESSION_STORE_KEY = 'ninegrid_sessions_v3';

const SESSION_STORE_VERSION = 3;

const PersistedSessionsStateSchema = z
  .object({
    byVariant: z.partialRecord(VariantKindSchema, SavedBoardSessionSchema),
    daily: DailySavedSessionSchema.nullable(),
  })
  .refine(
    (state) =>
      Object.entries(state.byVariant).every(
        ([variant, session]) => session === undefined || session.puzzle.variant === variant,
      ),
    { message: 'Each byVariant slot must store a puzzle matching its variant key' },
  );

export type PersistedSessionsState = z.infer<typeof PersistedSessionsStateSchema>;

export type SaveBoardSessionInput = Omit<SavedBoardSession, 'savedAt'> & {
  savedAt?: number;
};

/** Discriminated union identifying the most recent unfinished session for Home's primary CTA. */
export type PrimarySession =
  | { isDaily: false; session: SavedBoardSession }
  | { isDaily: true; session: DailySavedSession };

interface SessionStoreState extends PersistedSessionsState {
  saveNormalSession: (input: SaveBoardSessionInput) => void;
  saveDailySession: (date: string, input: SaveBoardSessionInput) => void;
  clearVariantSession: (variant: VariantKind) => void;
  clearDailySession: () => void;
  reset: () => void;
}

const INITIAL_SESSION_STATE: PersistedSessionsState = {
  byVariant: {},
  daily: null,
};

/**
 * Returns the active Daily Challenge session strictly when its saved calendar `date`
 * matches `today` (defaults to the current local calendar date).
 */
export function selectDailySession(
  daily: DailySavedSession | null,
  today = todayDateString(),
): DailySavedSession | null {
  if (!daily || daily.date !== today) {
    return null;
  }

  return daily;
}

/**
 * Selects the most recently saved unfinished session across all 5 normal variant slots and
 * today's uncompleted Daily Challenge, ranked strictly by `savedAt`.
 */
export function selectPrimarySession(
  sessions: PersistedSessionsState,
  dailyCompletedDates: readonly string[],
  today = todayDateString(),
): PrimarySession | null {
  let best: PrimarySession | null = null;

  for (const session of Object.values(sessions.byVariant)) {
    if (session && (!best || session.savedAt > best.session.savedAt)) {
      best = { isDaily: false, session };
    }
  }

  if (!dailyCompletedDates.includes(today)) {
    const dailySaved = selectDailySession(sessions.daily, today);
    if (dailySaved && (!best || dailySaved.savedAt > best.session.savedAt)) {
      best = { isDaily: true, session: dailySaved };
    }
  }

  return best;
}

export const useSessionStore = create<SessionStoreState>()(
  persist(
    (set) => ({
      ...INITIAL_SESSION_STATE,

      saveNormalSession: (input) => {
        const session: SavedBoardSession = {
          ...input,
          savedAt: input.savedAt ?? Date.now(),
        };

        set((state) => ({
          byVariant: {
            ...state.byVariant,
            [session.puzzle.variant]: session,
          },
        }));
      },

      saveDailySession: (date, input) => {
        const session: DailySavedSession = {
          ...input,
          date,
          savedAt: input.savedAt ?? Date.now(),
        };

        set({ daily: session });
      },

      clearVariantSession: (variant) => {
        set((state) => {
          if (!(variant in state.byVariant)) {
            return state;
          }

          const nextByVariant = { ...state.byVariant };
          delete nextByVariant[variant];

          return { byVariant: nextByVariant };
        });
      },

      clearDailySession: () => set({ daily: null }),

      reset: () => set(INITIAL_SESSION_STATE),
    }),
    {
      name: SESSION_STORE_KEY,
      version: SESSION_STORE_VERSION,
      storage: createValidatedStorage(PersistedSessionsStateSchema, SESSION_STORE_VERSION),
      partialize: (state): PersistedSessionsState => ({
        byVariant: state.byVariant,
        daily: state.daily,
      }),
    },
  ),
);
