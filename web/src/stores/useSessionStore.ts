/**
 * Reactive Zustand store managing active in-progress Sudoku game sessions.
 *
 * Isolates today's Daily Challenge in its own `daily` slot so starting a daily puzzle never
 * overwrites a player's normal per-variant auto-save slot (`byVariant`).
 */

import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { computeDailySeed, getDailyFeaturedVariant, todayDateString } from '@/lib/dailySeed';
import {
  SavedSessionSchema,
  VariantKindSchema,
  type SavedSession,
  type VariantKind,
} from '@/lib/schemas';
import { createValidatedStorage } from './zodStorage';

export const SESSION_STORE_KEY = 'ninegrid_sessions_v2';

const PersistedSessionsStateSchema = z.object({
  byVariant: z.record(VariantKindSchema, SavedSessionSchema.optional()),
  daily: SavedSessionSchema.nullable(),
});

export interface PersistedSessionsState {
  byVariant: Partial<Record<VariantKind, SavedSession>>;
  daily: SavedSession | null;
}

export type SaveSessionInput = Omit<SavedSession, 'version' | 'savedAt'> & {
  savedAt?: number;
};

interface SessionStoreState extends PersistedSessionsState {
  saveSession: (input: SaveSessionInput) => void;
  clearVariantSession: (variant: VariantKind) => void;
  clearDailySession: () => void;
  reset: () => void;
}

const INITIAL_SESSION_STATE: PersistedSessionsState = {
  byVariant: {},
  daily: null,
};

/** Returns the active Daily Challenge session only when its seed matches `expectedSeed` (if supplied). */
export function selectDailySession(
  daily: SavedSession | null,
  expectedSeed?: number,
): SavedSession | null {
  if (!daily || !daily.isDaily) {
    return null;
  }

  if (expectedSeed !== undefined && daily.puzzle.seed !== expectedSeed) {
    return null;
  }

  return daily;
}

/**
 * Selects the most recently saved unfinished session across all 5 variants and today's
 * uncompleted Daily Challenge, ranked strictly by `savedAt`.
 */
export function selectPrimarySession(
  sessions: PersistedSessionsState,
  dailyCompletedDates: readonly string[],
  todayDailySeed?: number,
): SavedSession | null {
  const candidates: SavedSession[] = [];

  for (const session of Object.values(sessions.byVariant)) {
    if (session && !session.isDaily) {
      candidates.push(session);
    }
  }

  const today = todayDateString();
  const dailyFeature = getDailyFeaturedVariant(today);
  const expectedDailySeed =
    todayDailySeed ?? computeDailySeed(today, dailyFeature.variant.kind, dailyFeature.difficulty);

  if (!dailyCompletedDates.includes(today)) {
    const dailySaved = selectDailySession(sessions.daily, expectedDailySeed);
    if (dailySaved) {
      candidates.push(dailySaved);
    }
  }

  let best: SavedSession | null = null;
  for (const session of candidates) {
    if (!best || session.savedAt > best.savedAt) {
      best = session;
    }
  }

  return best;
}

export const useSessionStore = create<SessionStoreState>()(
  persist(
    (set) => ({
      ...INITIAL_SESSION_STATE,

      saveSession: (input) => {
        const session: SavedSession = {
          ...input,
          version: 2,
          savedAt: input.savedAt ?? Date.now(),
        };

        if (session.isDaily) {
          set({ daily: session });
          return;
        }

        set((state) => ({
          byVariant: {
            ...state.byVariant,
            [session.puzzle.variant]: session,
          },
        }));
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
      storage: createValidatedStorage(
        PersistedSessionsStateSchema as z.ZodType<PersistedSessionsState>,
      ),
      partialize: (state): PersistedSessionsState => ({
        byVariant: state.byVariant,
        daily: state.daily,
      }),
    },
  ),
);
