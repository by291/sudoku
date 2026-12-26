/**
 * Persisted global application preferences and Techniques Academy mastery store.
 */

import * as z from 'zod/v4-mini';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ThemeModeSchema, type ThemeMode } from '@/lib/schemas';
import { createValidatedStorage } from './zodStorage';

export const APP_STORE_KEY = 'ninegrid_app_v2';

const PersistedAppStateSchema = z.object({
  theme: ThemeModeSchema,
  completedLessons: z.array(z.string().check(z.minLength(1))),
});

type PersistedAppState = z.infer<typeof PersistedAppStateSchema>;

interface AppStoreState extends PersistedAppState {
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  markLessonCompleted: (lessonId: string) => void;
  reset: () => void;
}

const INITIAL_APP_STATE: PersistedAppState = {
  theme: 'light',
  completedLessons: [],
};

export const useAppStore = create<AppStoreState>()(
  persist(
    (set) => ({
      ...INITIAL_APP_STATE,

      toggleTheme: () =>
        set((state) => ({
          theme: state.theme === 'light' ? 'dark' : 'light',
        })),

      setTheme: (theme) => set({ theme }),

      markLessonCompleted: (lessonId) =>
        set((state) =>
          state.completedLessons.includes(lessonId)
            ? state
            : { completedLessons: [...state.completedLessons, lessonId] },
        ),

      reset: () => set(INITIAL_APP_STATE),
    }),
    {
      name: APP_STORE_KEY,
      storage: createValidatedStorage(PersistedAppStateSchema),
      partialize: (state): PersistedAppState => ({
        theme: state.theme,
        completedLessons: state.completedLessons,
      }),
    },
  ),
);
