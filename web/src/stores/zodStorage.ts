/**
 * Reusable Zustand `PersistStorage` adapter backed by `localStorage` and `zod/v4-mini`
 * runtime validation with strict storage-envelope version checking.
 *
 * Guarantees that missing, corrupted, version-mismatched, or schema-invalid payloads in
 * `localStorage` never crash hydration — invalid entries silently return `null` so the store
 * falls back cleanly to its initial state.
 */

import type * as z from 'zod/v4-mini';
import type { PersistStorage, StorageValue } from 'zustand/middleware';

/**
 * Creates a Zod-validated `PersistStorage` adapter for a persisted Zustand state slice.
 *
 * When `expectedVersion` is provided, envelopes with a missing or different `version` field
 * are rejected cleanly so stale storage schemas are dropped without legacy migration shims.
 */
export function createValidatedStorage<T>(
  stateSchema: z.ZodMiniType<T>,
  expectedVersion?: number,
): PersistStorage<T> {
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
        const envelopeVersion = typeof envelope.version === 'number' ? envelope.version : null;

        if (expectedVersion !== undefined && envelopeVersion !== expectedVersion) {
          return null;
        }

        const validated = stateSchema.safeParse(envelope.state);
        if (!validated.success) {
          return null;
        }

        return {
          state: validated.data,
          version: envelopeVersion ?? 0,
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
