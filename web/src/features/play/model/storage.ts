/**
 * Zod-validated `localStorage` persistence for active Play sessions, 5×4 best-time statistics,
 * completed Daily Challenge dates, and recent completed match history.
 */

import { VARIANT_LIST } from '@/lib/variants';
import type { Difficulty, Puzzle, VariantKind } from '@/lib/types';
import { computeDailySeed, getDailyFeaturedVariant, todayDateString } from './dailySeed';
import {
  BookmarkedPuzzleSchema,
  DateStringSchema,
  MatchRecordSchema,
  SavedSessionSchema,
  StatBucketSchema,
  StatsEnvelopeSchema,
} from './schemas';

const SESSION_PREFIX = 'moge_sudoku_session_';
const DAILY_SESSION_KEY = 'ninegrid_daily_session';
const STATS_KEY = 'moge_sudoku_stats';
const HISTORY_KEY = 'ninegrid_match_history';
const BOOKMARKS_KEY = 'ninegrid_bookmarks';
const DAILY_DATES_KEY = 'ninegrid_daily_dates';
const MAX_RECENT_HISTORY = 100;
const MAX_BOOKMARK_NOTE_LENGTH = 80;

export interface SavedSession {
  version: 1;
  puzzle: Puzzle;
  values: number[];
  notes: number[];
  elapsedSeconds: number;
  mistakes: number;
  hintsUsed: number;
  isDaily: boolean;
  savedAt?: number;
}

export interface StatBucket {
  completedCount: number;
  bestSeconds: number | null;
}

export type StatsMap = Record<string, StatBucket>;

export type MatchOutcome = 'won' | 'abandoned';

export interface MatchRecord {
  id: string;
  date: string;
  finishedAt?: number;
  variant: VariantKind;
  difficulty: Difficulty;
  seed?: number;
  outcome: MatchOutcome;
  seconds: number;
  mistakes: number;
  hintsUsed: number;
  progressPct?: number;
  isDaily: boolean;
}

export interface BookmarkedPuzzle {
  key: string;
  variant: VariantKind;
  difficulty: Difficulty;
  seed: number;
  note: string;
  createdAt: number;
  bestSeconds: number | null;
}

export interface BookmarkTarget {
  variant: VariantKind;
  difficulty: Difficulty;
  seed: number;
}

export interface CompletionOptions {
  seed?: number;
  mistakes?: number;
  hintsUsed?: number;
  isDaily?: boolean;
  dateStr?: string;
}

export interface AbandonedOptions {
  seed: number;
  seconds: number;
  mistakes: number;
  hintsUsed: number;
  givens: readonly number[];
  values: readonly number[];
  notes: readonly number[];
  isDaily?: boolean;
  dateStr?: string;
}

export function statKey(variant: VariantKind, difficulty: Difficulty): string {
  return `${variant}:${difficulty}`;
}

/** Builds the canonical deduplication key for a bookmarked `(variant, difficulty, seed)` puzzle. */
export function bookmarkKey(variant: VariantKind, difficulty: Difficulty, seed: number): string {
  return `${variant}:${difficulty}:${seed}`;
}

/** Returns true when a session contains at least one player-entered digit or pencil mark. */
export function hasSessionProgress(
  givens: readonly number[],
  values: readonly number[],
  notes: readonly number[],
): boolean {
  for (let i = 0; i < 81; i++) {
    if ((givens[i] === 0 && (values[i] ?? 0) !== 0) || (notes[i] ?? 0) !== 0) {
      return true;
    }
  }
  return false;
}

/** Computes rounded completion percentage (`0`–`100`) of player-filled empty cells. */
export function computeProgressPct(givens: readonly number[], values: readonly number[]): number {
  let emptyTotal = 0;
  let filledCount = 0;

  for (let i = 0; i < 81; i++) {
    if (givens[i] === 0) {
      emptyTotal++;
      if ((values[i] ?? 0) !== 0) {
        filledCount++;
      }
    }
  }

  if (emptyTotal === 0) {
    return 100;
  }

  return Math.min(100, Math.max(0, Math.round((filledCount / emptyTotal) * 100)));
}

/**
 * Saves an in-progress session.
 *
 * Daily Challenges use a dedicated storage slot (`DAILY_SESSION_KEY`) so they never overwrite
 * or collide with a player's normal per-variant game session.
 */
export function saveGameSession(session: SavedSession): void {
  try {
    const key = session.isDaily ? DAILY_SESSION_KEY : `${SESSION_PREFIX}${session.puzzle.variant}`;
    const payload: SavedSession = {
      ...session,
      savedAt: session.savedAt ?? Date.now(),
    };
    localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Ignore quota or privacy-mode storage errors.
  }
}

/** Loads a Zod-validated normal saved session for `variant`, returning `null` if missing or malformed. */
export function loadSavedGame(variant: VariantKind): SavedSession | null {
  try {
    const raw = localStorage.getItem(`${SESSION_PREFIX}${variant}`);
    if (!raw) {
      return null;
    }

    const parsed = SavedSessionSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.puzzle.variant !== variant || parsed.data.isDaily) {
      return null;
    }
    return parsed.data as SavedSession;
  } catch {
    return null;
  }
}

/**
 * Loads the Zod-validated in-progress Daily Challenge session.
 *
 * When `expectedSeed` is supplied, stale sessions from earlier calendar days are ignored.
 */
export function loadSavedDailyGame(expectedSeed?: number): SavedSession | null {
  try {
    const raw = localStorage.getItem(DAILY_SESSION_KEY);
    if (!raw) {
      return null;
    }

    const parsed = SavedSessionSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || !parsed.data.isDaily) {
      return null;
    }

    if (expectedSeed !== undefined && parsed.data.puzzle.seed !== expectedSeed) {
      return null;
    }

    return parsed.data as SavedSession;
  } catch {
    return null;
  }
}

/** Removes the saved in-progress Daily Challenge session. */
export function clearSavedDailyGame(): void {
  try {
    localStorage.removeItem(DAILY_SESSION_KEY);
  } catch {
    // Ignore storage errors.
  }
}

/** Loads all valid normal saved sessions keyed by variant. */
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

/**
 * Returns the most recently active unfinished session across all 5 variants and today's
 * Daily Challenge (falling back to highest `elapsedSeconds` for legacy saves without `savedAt`).
 */
export function loadPrimarySavedGame(todayDailySeed?: number): SavedSession | null {
  const candidates: SavedSession[] = Array.from(loadAllSavedGames().values());

  const today = todayDateString();
  const dailyFeature = getDailyFeaturedVariant(today);
  const expectedDailySeed =
    todayDailySeed ?? computeDailySeed(today, dailyFeature.variant.kind, dailyFeature.difficulty);

  if (!loadDailyCompletedDates().has(today)) {
    const dailySaved = loadSavedDailyGame(expectedDailySeed);
    if (dailySaved) {
      candidates.push(dailySaved);
    }
  }

  let best: SavedSession | null = null;
  for (const session of candidates) {
    if (!best) {
      best = session;
      continue;
    }

    const bestTs = best.savedAt ?? 0;
    const curTs = session.savedAt ?? 0;
    if (curTs !== bestTs ? curTs > bestTs : session.elapsedSeconds > best.elapsedSeconds) {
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

/** Loads up to `MAX_RECENT_HISTORY` Zod-validated match history entries, newest first. */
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
    for (let idx = 0; idx < parsed.length; idx++) {
      const result = MatchRecordSchema.safeParse(parsed[idx]);
      if (result.success) {
        const row = result.data;
        valid.push({
          ...row,
          id:
            row.id ??
            `legacy-${row.date}-${row.variant}-${row.difficulty}-${row.seconds}-${String(idx)}`,
        });
      }
    }
    return valid.slice(0, MAX_RECENT_HISTORY);
  } catch {
    return [];
  }
}

/** Persists the bookmark array safely to `localStorage`. */
function persistBookmarks(bookmarks: BookmarkedPuzzle[]): void {
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks));
  } catch {
    // Ignore quota or privacy-mode storage errors.
  }
}

/** Loads all Zod-validated bookmarked puzzles, newest first. */
export function loadBookmarks(): BookmarkedPuzzle[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    const valid: BookmarkedPuzzle[] = [];
    const seenKeys = new Set<string>();

    for (const item of parsed) {
      const result = BookmarkedPuzzleSchema.safeParse(item);
      if (result.success && !seenKeys.has(result.data.key)) {
        seenKeys.add(result.data.key);
        valid.push(result.data);
      }
    }
    return valid;
  } catch {
    return [];
  }
}

/** Returns true if `(variant, difficulty, seed)` is currently starred in the bookmark collection. */
export function isPuzzleBookmarked(
  variant: VariantKind,
  difficulty: Difficulty,
  seed: number,
): boolean {
  const targetKey = bookmarkKey(variant, difficulty, seed);
  return loadBookmarks().some((item) => item.key === targetKey);
}

/**
 * Toggles bookmark status for a puzzle seed and returns its new bookmarked state.
 *
 * When starring a puzzle, scans match history for any prior win on that exact seed to
 * pre-populate `bestSeconds`.
 */
export function toggleBookmark(target: BookmarkTarget): boolean {
  const key = bookmarkKey(target.variant, target.difficulty, target.seed);
  const existing = loadBookmarks();
  const idx = existing.findIndex((item) => item.key === key);

  if (idx !== -1) {
    const next = existing.filter((item) => item.key !== key);
    persistBookmarks(next);
    return false;
  }

  let bestSeconds: number | null = null;
  for (const match of loadRecentMatches()) {
    if (
      match.outcome === 'won' &&
      match.variant === target.variant &&
      match.difficulty === target.difficulty &&
      match.seed === target.seed
    ) {
      bestSeconds = bestSeconds === null ? match.seconds : Math.min(bestSeconds, match.seconds);
    }
  }

  const next: BookmarkedPuzzle[] = [
    {
      key,
      variant: target.variant,
      difficulty: target.difficulty,
      seed: target.seed,
      note: '',
      createdAt: Date.now(),
      bestSeconds,
    },
    ...existing,
  ];
  persistBookmarks(next);
  return true;
}

/** Updates the optional one-line note on a bookmarked puzzle, trimming and clamping to 80 chars. */
export function updateBookmarkNote(key: string, note: string): BookmarkedPuzzle[] {
  const cleaned = note.trim().slice(0, MAX_BOOKMARK_NOTE_LENGTH);
  const next = loadBookmarks().map((item) =>
    item.key === key ? { ...item, note: cleaned } : item,
  );
  persistBookmarks(next);
  return next;
}

/** Removes a bookmarked puzzle by its canonical key and returns the remaining list. */
export function removeBookmark(key: string): BookmarkedPuzzle[] {
  const next = loadBookmarks().filter((item) => item.key !== key);
  persistBookmarks(next);
  return next;
}

/** Tightens `bestSeconds` on a bookmarked puzzle if it matches the solved `(variant, difficulty, seed)`. */
function syncBookmarkBestTime(
  variant: VariantKind,
  difficulty: Difficulty,
  seed: number,
  seconds: number,
): void {
  const key = bookmarkKey(variant, difficulty, seed);
  const bookmarks = loadBookmarks();
  let changed = false;

  const next = bookmarks.map((item) => {
    if (item.key !== key) {
      return item;
    }

    const updatedBest = item.bestSeconds === null ? seconds : Math.min(item.bestSeconds, seconds);
    if (updatedBest !== item.bestSeconds) {
      changed = true;
      return { ...item, bestSeconds: updatedBest };
    }
    return item;
  });

  if (changed) {
    persistBookmarks(next);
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

    return new Set(parsed.filter((d): d is string => DateStringSchema.safeParse(d).success));
  } catch {
    return new Set();
  }
}

/** Records a completed game into stats, match history, daily challenge calendar, and bookmarks. */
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
  const finishedAt = Date.now();
  const mistakes = Math.max(0, Math.floor(options?.mistakes ?? 0));
  const hintsUsed = Math.max(0, Math.floor(options?.hintsUsed ?? 0));
  const isDaily = Boolean(options?.isDaily);
  const seed = options?.seed;

  const entry: MatchRecord = {
    id: `${String(finishedAt)}-${String(seed ?? 'noseed')}-won`,
    date,
    finishedAt,
    variant,
    difficulty,
    ...(seed !== undefined ? { seed } : {}),
    outcome: 'won',
    seconds: Math.max(0, Math.floor(seconds)),
    mistakes,
    hintsUsed,
    isDaily,
  };

  const nextHistory: MatchRecord[] = [entry, ...loadRecentMatches()].slice(0, MAX_RECENT_HISTORY);

  try {
    localStorage.setItem(STATS_KEY, JSON.stringify({ version: 1, stats }));
    localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));

    if (isDaily) {
      const dailyDates = loadDailyCompletedDates();
      dailyDates.add(date);
      localStorage.setItem(DAILY_DATES_KEY, JSON.stringify(Array.from(dailyDates).toSorted()));
    }
  } catch {
    // Ignore storage errors.
  }

  if (seed !== undefined) {
    syncBookmarkBestTime(variant, difficulty, seed, Math.max(0, Math.floor(seconds)));
  }

  return stats;
}

/**
 * Logs an abandoned game into match history if and only if the player made real progress
 * (at least one filled non-given cell or candidate note). Untouched boards are ignored.
 */
export function recordAbandonedGame(
  variant: VariantKind,
  difficulty: Difficulty,
  options: AbandonedOptions,
): MatchRecord | null {
  if (!hasSessionProgress(options.givens, options.values, options.notes)) {
    return null;
  }

  const date =
    options.dateStr && DateStringSchema.safeParse(options.dateStr).success
      ? options.dateStr
      : todayDateString();
  const finishedAt = Date.now();

  const entry: MatchRecord = {
    id: `${String(finishedAt)}-${String(options.seed)}-abandoned`,
    date,
    finishedAt,
    variant,
    difficulty,
    seed: options.seed,
    outcome: 'abandoned',
    seconds: Math.max(0, Math.floor(options.seconds)),
    mistakes: Math.max(0, Math.floor(options.mistakes)),
    hintsUsed: Math.max(0, Math.floor(options.hintsUsed)),
    progressPct: computeProgressPct(options.givens, options.values),
    isDaily: Boolean(options.isDaily),
  };

  const nextHistory: MatchRecord[] = [entry, ...loadRecentMatches()].slice(0, MAX_RECENT_HISTORY);

  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
  } catch {
    // Ignore storage errors.
  }

  return entry;
}
