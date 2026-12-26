/**
 * Persisted UI preferences store (`ninegrid_prefs_v3`).
 *
 * Intentionally isolated from game sessions and achievement records so the tiny JSON payload
 * (~40 bytes) can be read synchronously by the `index.html` pre-hydration script to prevent
 * dark-mode Flash of Unstyled Content (FOUC) without touching game data.
 */

import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ThemeModeSchema, type ThemeMode } from '@/lib/schemas';
import { createValidatedStorage } from './zodStorage';

export const PREFERENCES_STORE_KEY = 'ninegrid_prefs_v3';

const PREFERENCES_STORE_VERSION = 3;

const PersistedPreferencesSchema = z.object({
  theme: ThemeModeSchema,
});

type PersistedPreferencesState = z.infer<typeof PersistedPreferencesSchema>;

interface PreferencesStoreState extends PersistedPreferencesState {
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  reset: () => void;
}

const INITIAL_PREFERENCES_STATE: PersistedPreferencesState = {
  theme: 'light',
};

export const usePreferencesStore = create<PreferencesStoreState>()(
  persist(
    (set) => ({
      ...INITIAL_PREFERENCES_STATE,

      toggleTheme: () =>
        set((state) => ({
          theme: state.theme === 'light' ? 'dark' : 'light',
        })),

      setTheme: (theme) => set({ theme }),

      reset: () => set(INITIAL_PREFERENCES_STATE),
    }),
    {
      name: PREFERENCES_STORE_KEY,
      version: PREFERENCES_STORE_VERSION,
      storage: createValidatedStorage(PersistedPreferencesSchema, PREFERENCES_STORE_VERSION),
      partialize: (state): PersistedPreferencesState => ({
        theme: state.theme,
      }),
    },
  ),
);
