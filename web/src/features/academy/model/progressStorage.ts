/**
 * Resilient `localStorage` persistence for Techniques Academy drill mastery progress.
 */

const DONE_STORAGE_KEY = 'moge_sudoku_academy_done';

/** Loads the set of completed lesson IDs, falling back to an empty set on malformed data. */
export function loadCompletedLessons(): Set<string> {
  try {
    const raw = localStorage.getItem(DONE_STORAGE_KEY);
    if (!raw) {
      return new Set();
    }

    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((x): x is string => typeof x === 'string'));
    }
    return new Set();
  } catch {
    return new Set();
  }
}

/** Persists the set of completed lesson IDs to `localStorage`. */
export function saveCompletedLessons(ids: Set<string>): void {
  try {
    localStorage.setItem(DONE_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore quota or privacy-mode storage errors.
  }
}
