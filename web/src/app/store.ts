/**
 * Global reactive application store backed by Zustand (`persist` middleware).
 *
 * Manages persisted theme preferences and Techniques Academy drill mastery progress,
 * replacing scattered manual `localStorage` plumbing across feature views.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ThemeMode } from '@/shared/components/ThemeToggleButton';

export const APP_STORE_KEY = 'ninegrid_app_store';

interface AppStoreState {
  theme: ThemeMode;
  completedLessons: string[];
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  markLessonCompleted: (lessonId: string) => void;
}

export const useAppStore = create<AppStoreState>()(
  persist(
    (set) => ({
      theme: 'light',
      completedLessons: [],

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
    }),
    {
      name: APP_STORE_KEY,
      partialize: (state) => ({
        theme: state.theme,
        completedLessons: state.completedLessons,
      }),
    },
  ),
);
