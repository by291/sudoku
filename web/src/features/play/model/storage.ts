/**
 * Zod-validated `localStorage` persistence for active Play sessions, 5×4 best-time statistics,
 * completed Daily Challenge dates, and recent completed match history.
 */

import { VARIANT_LIST } from '@/shared/constants/variants';
import type { Difficulty, Puzzle, VariantKind } from '@/shared/types/sudoku';
import { todayDateString } from './dailySeed';
import {
  DateStringSchema,
  MatchRecordSchema,
  SavedSessionSchema,
  StatBucketSchema,
  StatsEnvelopeSchema,
} from './schemas';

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

export function statKey(variant: VariantKind, difficulty: Difficulty): string {
  return `${variant}:${difficulty}`;
}

/** Saves an in-progress session keyed by variant. */
export function saveGameSession(session: SavedSession): void {
  try {
    localStorage.setItem(`${SESSION_PREFIX}${session.puzzle.variant}`, JSON.stringify(session));
  } catch {
    // Ignore quota or privacy-mode storage errors.
  }
}

/** Loads a Zod-validated saved session for `variant`, returning `null` if missing or malformed. */
export function loadSavedGame(variant: VariantKind): SavedSession | null {
  try {
    const raw = localStorage.getItem(`${SESSION_PREFIX}${variant}`);
    if (!raw) {
      return null;
    }

    const parsed = SavedSessionSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.puzzle.variant !== variant) {
      return null;
    }
    return parsed.data as SavedSession;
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
  let best: SavedSession | null = null;
  for (const session of loadAllSavedGames().values()) {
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

/** Loads Zod-validated completion statistics across all `(variant, difficulty)` slots. */
export function loadStats(): StatsMap {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) {
      return {};
    }

    const envelope = StatsEnvelopeSchema.safeParse(JSON.parse(raw));
    if (!envelope.success) {
      return {};
    }

    const cleaned: StatsMap = {};
    for (const [k, v] of Object.entries(envelope.data.stats)) {
      const bucket = StatBucketSchema.safeParse(v);
      if (bucket.success) {
        cleaned[k] = bucket.data;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

/** Loads up to `MAX_RECENT_HISTORY` Zod-validated recent completed matches, newest first. */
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
      const result = MatchRecordSchema.safeParse(item);
      if (result.success) {
        valid.push(result.data);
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

    return new Set(
      parsed.filter((d): d is string => DateStringSchema.safeParse(d).success),
    );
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

  const date =
    options?.dateStr && DateStringSchema.safeParse(options.dateStr).success
      ? options.dateStr
      : todayDateString();
  const mistakes = Math.max(0, Math.floor(options?.mistakes ?? 0));
  const isDaily = Boolean(options?.isDaily);

  const nextHistory: MatchRecord[] = [
    { date, variant, difficulty, seconds, mistakes, isDaily },
    ...loadRecentMatches(),
  ].slice(0, MAX_RECENT_HISTORY);

  try {
    localStorage.setItem(STATS_KEY, JSON.stringify({ version: 1, stats }));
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
