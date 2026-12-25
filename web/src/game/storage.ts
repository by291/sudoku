/**
 * 本地持久化层（`localStorage`）：自动保存各变体进行中对局与战绩统计。
 *
 * 严格遵循防御式反序列化原则：遇到损坏 JSON 或版本号不匹配时静默回退到干净默认值，
 * 绝不因为本地脏缓存导致页面崩溃。
 */

import type { Difficulty, Puzzle, VariantKind } from '../engine/types';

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

/** 运行时结构校验：确认读取的会话对象具备完整的 81 格数组与合法题目结构。 */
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
  return Array.isArray(p.givens) && p.givens.length === 81 && Array.isArray(p.solution) && p.solution.length === 81;
}

/** 按变体持久化当前进行中的对局。 */
export function saveGameSession(session: SavedSession): void {
  try {
    localStorage.setItem(`${SESSION_PREFIX}${session.puzzle.variant}`, JSON.stringify(session));
  } catch {
    // 隐私模式或存储配额不足时静默忽略，不影响正常游玩。
  }
}

/** 读取指定变体的存档；若数据缺失或损坏则安全返回 `null`。 */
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

/** 通关或主动重开后清除指定变体的未完成存档。 */
export function clearSavedGame(variant: VariantKind): void {
  try {
    localStorage.removeItem(`${SESSION_PREFIX}${variant}`);
  } catch {
    // 忽略存储异常。
  }
}

/** 读取各变体×难度的通关次数与最佳用时；数据损坏时回退为空表。 */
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

/** 记录一次通关成绩并返回更新后的全量战绩表。 */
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
    // 忽略存储异常。
  }

  return stats;
}
