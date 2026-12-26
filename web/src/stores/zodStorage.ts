/**
 * Reusable Zustand `PersistStorage` adapter backed by `localStorage` and Zod runtime validation.
 *
 * Guarantees that missing, corrupted, or schema-mismatched payloads in `localStorage` never
 * crash hydration — invalid entries silently return `null` so the store falls back cleanly to
 * its initial state.
 */

import type { PersistStorage, StorageValue } from 'zustand/middleware';
import type { z } from 'zod';

/** Creates a Zod-validated `PersistStorage` adapter for a persisted Zustand state slice. */
export function createValidatedStorage<T>(stateSchema: z.ZodType<T>): PersistStorage<T> {
  return {
    getItem(name: string): StorageValue<T> | null {
      try {
        const raw = localStorage.getItem(name);
        if (!raw) {
          return null;
        }

        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== 'object' || parsed === null || !('state' in parsed)) {
          return null;
        }

        const envelope = parsed as { state: unknown; version?: unknown };
        const validated = stateSchema.safeParse(envelope.state);
        if (!validated.success) {
          return null;
        }

        return {
          state: validated.data,
          version: typeof envelope.version === 'number' ? envelope.version : 0,
        };
      } catch {
        return null;
      }
    },

    setItem(name: string, value: StorageValue<T>): void {
      try {
        localStorage.setItem(name, JSON.stringify(value));
      } catch {
        // Ignore storage quota or private-browsing errors cleanly.
      }
    },

    removeItem(name: string): void {
      try {
        localStorage.removeItem(name);
      } catch {
        // Ignore storage errors cleanly.
      }
    },
  };
}
