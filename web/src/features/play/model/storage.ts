/**
 * Defensive `localStorage` persistence for active Play sessions, 5×4 best-time statistics,
 * completed Daily Challenge dates, and recent completed match history.
 *
 * Every read validates schema version and value bounds, silently falling back to clean defaults
 * if storage is corrupted, outdated, or unavailable (e.g. private browsing quota errors).
 */

import { VARIANT_LIST } from '@/shared/constants/variants';
import type { Difficulty, Puzzle, VariantKind } from '@/shared/types/sudoku';
import { todayDateString } from './dailySeed';

const SESSION_PREFIX = 'moge_sudoku_session_';
const STATS_KEY = 'moge_sudoku_stats';
const HISTORY_KEY = 'ninegrid_match_history';
const DAILY_DATES_KEY = 'ninegrid_daily_dates';
const MAX_RECENT_HISTORY = 20;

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

export interface MatchRecord {
  date: string;
  variant: VariantKind;
  difficulty: Difficulty;
  seconds: number;
  mistakes: number;
  isDaily: boolean;
}

export interface CompletionOptions {
  mistakes?: number;
  isDaily?: boolean;
  dateStr?: string;
}

interface StoredStatsEnvelope {
  version: 1;
  stats: StatsMap;
}

export function statKey(variant: VariantKind, difficulty: Difficulty): string {
  return `${variant}:${difficulty}`;
}

const VALID_VARIANTS = new Set<VariantKind>(['Classic', 'Diagonal', 'Killer', 'Jigsaw', 'AntiKnight']);
const VALID_DIFFICULTIES = new Set<Difficulty>(['Easy', 'Medium', 'Hard', 'Expert']);
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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

/** Loads all valid saved sessions keyed by variant. */
export function loadAllSavedGames(): Map<VariantKind, SavedSession> {
  const map = new Map<VariantKind, SavedSession>();
  for (const v of VARIANT_LIST) {
    const saved = loadSavedGame(v.kind);
    if (saved) {
      map.set(v.kind, saved);
    }
  }
  return map;
}

/** Returns the most progressed active session across all 5 variants, or `null` if none exists. */
export function loadPrimarySavedGame(): SavedSession | null {
  const all = loadAllSavedGames();
  let best: SavedSession | null = null;
  for (const session of all.values()) {
    if (!best || session.elapsedSeconds > best.elapsedSeconds) {
      best = session;
    }
  }
  return best;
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

/** Loads up to `MAX_RECENT_HISTORY` recent completed matches, newest first. */
export function loadRecentMatches(): MatchRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    const valid: MatchRecord[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      if (
        typeof r.date === 'string' &&
        DATE_PATTERN.test(r.date) &&
        VALID_VARIANTS.has(r.variant as VariantKind) &&
        VALID_DIFFICULTIES.has(r.difficulty as Difficulty) &&
        isFiniteNonNegInt(r.seconds) &&
        isFiniteNonNegInt(r.mistakes) &&
        typeof r.isDaily === 'boolean'
      ) {
        valid.push({
          date: r.date,
          variant: r.variant as VariantKind,
          difficulty: r.difficulty as Difficulty,
          seconds: r.seconds,
          mistakes: r.mistakes,
          isDaily: r.isDaily,
        });
      }
    }
    return valid.slice(0, MAX_RECENT_HISTORY);
  } catch {
    return [];
  }
}

/** Loads the set of `YYYY-MM-DD` calendar dates on which the user completed a Daily Challenge. */
export function loadDailyCompletedDates(): Set<string> {
  try {
    const raw = localStorage.getItem(DAILY_DATES_KEY);
    if (!raw) {
      return new Set();
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return new Set();
    }
    return new Set(parsed.filter((d): d is string => typeof d === 'string' && DATE_PATTERN.test(d)));
  } catch {
    return new Set();
  }
}

/** Records a completed game into stats, recent match history, and daily challenge calendar. */
export function recordCompletion(
  variant: VariantKind,
  difficulty: Difficulty,
  seconds: number,
  options?: CompletionOptions,
): StatsMap {
  const stats = loadStats();
  const key = statKey(variant, difficulty);
  const prev = stats[key] ?? { completedCount: 0, bestSeconds: null };

  stats[key] = {
    completedCount: prev.completedCount + 1,
    bestSeconds: prev.bestSeconds === null ? seconds : Math.min(prev.bestSeconds, seconds),
  };

  const date = options?.dateStr && DATE_PATTERN.test(options.dateStr)
    ? options.dateStr
    : todayDateString();
  const mistakes = Math.max(0, Math.floor(options?.mistakes ?? 0));
  const isDaily = Boolean(options?.isDaily);

  const history = loadRecentMatches();
  const nextHistory: MatchRecord[] = [
    { date, variant, difficulty, seconds, mistakes, isDaily },
    ...history,
  ].slice(0, MAX_RECENT_HISTORY);

  try {
    const payload: StoredStatsEnvelope = { version: 1, stats };
    localStorage.setItem(STATS_KEY, JSON.stringify(payload));
    localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));

    if (isDaily) {
      const dailyDates = loadDailyCompletedDates();
      dailyDates.add(date);
      localStorage.setItem(DAILY_DATES_KEY, JSON.stringify(Array.from(dailyDates).sort()));
    }
  } catch {
    // Ignore storage errors.
  }

  return stats;
}
