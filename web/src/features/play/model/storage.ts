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

const VALID_VARIANTS = new Set<VariantKind>(['Classic', 'Diagonal', 'Killer', 'Jigsaw', 'AntiKnight']);
const VALID_DIFFICULTIES = new Set<Difficulty>(['Easy', 'Medium', 'Hard', 'Expert']);

function isFiniteNonNegInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

function isIntArrayOfLen(arr: unknown, len: number, min: number, max: number): arr is number[] {
  return (
    Array.isArray(arr) &&
    arr.length === len &&
    arr.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max)
  );
}

/** Strict runtime type guard validating every field required by PlayView, Board, and WASM hints. */
function isValidSession(raw: unknown, expectedVariant: VariantKind): raw is SavedSession {
  if (!raw || typeof raw !== 'object') {
    return false;
  }

  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) {
    return false;
  }
  if (!isIntArrayOfLen(obj.values, 81, 0, 9) || !isIntArrayOfLen(obj.notes, 81, 0, 511)) {
    return false;
  }
  if (
    !isFiniteNonNegInt(obj.elapsedSeconds) ||
    !isFiniteNonNegInt(obj.mistakes) ||
    !isFiniteNonNegInt(obj.hintsUsed) ||
    typeof obj.isDaily !== 'boolean'
  ) {
    return false;
  }

  if (!obj.puzzle || typeof obj.puzzle !== 'object') {
    return false;
  }

  const p = obj.puzzle as Record<string, unknown>;
  if (
    !VALID_VARIANTS.has(p.variant as VariantKind) ||
    p.variant !== expectedVariant ||
    !VALID_DIFFICULTIES.has(p.difficulty as Difficulty) ||
    !isFiniteNonNegInt(p.seed)
  ) {
    return false;
  }

  if (!isIntArrayOfLen(p.givens, 81, 0, 9) || !isIntArrayOfLen(p.solution, 81, 1, 9)) {
    return false;
  }

  // Validate Jigsaw `regions` and Killer `cages` schemas.
  if (p.variant === 'Jigsaw') {
    if (!isIntArrayOfLen(p.regions, 81, 0, 8)) {
      return false;
    }
  } else if (p.regions !== null) {
    return false;
  }

  if (!Array.isArray(p.cages)) {
    return false;
  }
  for (const cage of p.cages) {
    if (
      !cage ||
      typeof cage !== 'object' ||
      !Array.isArray((cage as Record<string, unknown>).cells) ||
      (cage as { cells: unknown[] }).cells.length === 0 ||
      !(cage as { cells: unknown[] }).cells.every(
        (c) => typeof c === 'number' && Number.isInteger(c) && c >= 0 && c < 81,
      ) ||
      !isFiniteNonNegInt((cage as Record<string, unknown>).sum)
    ) {
      return false;
    }
  }

  if (!p.report || typeof p.report !== 'object') {
    return false;
  }
  const rep = p.report as Record<string, unknown>;
  return (
    VALID_DIFFICULTIES.has(rep.tier as Difficulty) &&
    isFiniteNonNegInt(rep.score) &&
    isFiniteNonNegInt(rep.max_logic_tier) &&
    typeof rep.requires_search === 'boolean' &&
    isFiniteNonNegInt(rep.backtracks) &&
    isFiniteNonNegInt(rep.search_nodes)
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
    return isValidSession(parsed, variant) ? parsed : null;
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
      if (v && isFiniteNonNegInt(v.completedCount)) {
        const bestValid = v.bestSeconds === null || isFiniteNonNegInt(v.bestSeconds);
        if (bestValid) {
          cleaned[k] = {
            completedCount: v.completedCount,
            bestSeconds: v.bestSeconds,
          };
        }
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
