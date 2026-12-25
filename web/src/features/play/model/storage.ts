/**
 * Defensive `localStorage` persistence for active Play sessions and completion statistics.
 *
 * Every read validates schema version and array bounds, silently falling back to clean defaults
 * if storage is corrupted, outdated, or unavailable (e.g. private browsing quota errors).
 */

import type { Difficulty, Puzzle, VariantKind } from '@/shared/types/sudoku';

const SESSION_PREFIX = 'moge_sudoku_session_';
const STATS_KEY = 'moge_sudoku_stats';

export interface SavedSession {
  version: 1;
  puzzle: Puzzle;
  values: number[];
  notes: number[];
  elapsedSeconds: number;
  mistakes: number;
  hintsUsed: number;
  isDaily: boolean;
}

export interface StatBucket {
  completedCount: number;
  bestSeconds: number | null;
}

export type StatsMap = Record<string, StatBucket>;

interface StoredStatsEnvelope {
  version: 1;
  stats: StatsMap;
}

export function statKey(variant: VariantKind, difficulty: Difficulty): string {
  return `${variant}:${difficulty}`;
}

/** Runtime type guard verifying version and 81-cell board lengths. */
function isValidSession(raw: unknown): raw is SavedSession {
  if (!raw || typeof raw !== 'object') {
    return false;
  }

  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) {
    return false;
  }
  if (!Array.isArray(obj.values) || obj.values.length !== 81) {
    return false;
  }
  if (!Array.isArray(obj.notes) || obj.notes.length !== 81) {
    return false;
  }
  if (!obj.puzzle || typeof obj.puzzle !== 'object') {
    return false;
  }

  const p = obj.puzzle as Record<string, unknown>;
  return (
    Array.isArray(p.givens) &&
    p.givens.length === 81 &&
    Array.isArray(p.solution) &&
    p.solution.length === 81
  );
}

/** Saves an in-progress session keyed by variant. */
export function saveGameSession(session: SavedSession): void {
  try {
    localStorage.setItem(`${SESSION_PREFIX}${session.puzzle.variant}`, JSON.stringify(session));
  } catch {
    // Ignore quota or privacy-mode storage errors.
  }
}

/** Loads a saved session for `variant`, returning `null` if missing or malformed. */
export function loadSavedGame(variant: VariantKind): SavedSession | null {
  try {
    const raw = localStorage.getItem(`${SESSION_PREFIX}${variant}`);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return isValidSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Removes the saved in-progress session for `variant`. */
export function clearSavedGame(variant: VariantKind): void {
  try {
    localStorage.removeItem(`${SESSION_PREFIX}${variant}`);
  } catch {
    // Ignore storage errors.
  }
}

/** Loads completion statistics across all `(variant, difficulty)` slots. */
export function loadStats(): StatsMap {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) {
      return {};
    }

    const parsed = JSON.parse(raw) as Partial<StoredStatsEnvelope> | null;
    if (!parsed || parsed.version !== 1 || !parsed.stats || typeof parsed.stats !== 'object') {
      return {};
    }

    const cleaned: StatsMap = {};
    for (const [k, v] of Object.entries(parsed.stats)) {
      if (v && typeof v.completedCount === 'number') {
        cleaned[k] = {
          completedCount: v.completedCount,
          bestSeconds: typeof v.bestSeconds === 'number' ? v.bestSeconds : null,
        };
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

/** Records a completed game and returns the updated statistics map. */
export function recordCompletion(
  variant: VariantKind,
  difficulty: Difficulty,
  seconds: number,
): StatsMap {
  const stats = loadStats();
  const key = statKey(variant, difficulty);
  const prev = stats[key] ?? { completedCount: 0, bestSeconds: null };

  stats[key] = {
    completedCount: prev.completedCount + 1,
    bestSeconds: prev.bestSeconds === null ? seconds : Math.min(prev.bestSeconds, seconds),
  };

  try {
    const payload: StoredStatsEnvelope = { version: 1, stats };
    localStorage.setItem(STATS_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors.
  }

  return stats;
}
