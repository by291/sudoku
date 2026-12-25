/**
 * 做题主工作区（PlayView）：
 * - 集成 Web Worker 异步出题与空闲预生成；
 * - 集成实时同步冲突检测、两段式提示、快捷键导航、计时与本地自动存档。
 */

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Pause, Play, Trophy } from 'lucide-react';
import { SudokuBoard } from '../components/SudokuBoard';
import { computeConflicts } from '../engine/conflicts';
import { sharedEngineClient, type EngineClient } from '../engine/engineClient';
import { DIFFICULTY_META, VARIANT_LIST, type Difficulty, type VariantKind } from '../engine/types';
import { ControlPanel } from './ControlPanel';
import { computeDailySeed, todayDateString } from './dailySeed';
import { createInitialGameState, gameReducer } from './gameState';
import {
  clearSavedGame,
  loadSavedGame,
  loadStats,
  recordCompletion,
  saveGameSession,
  type StatsMap,
} from './storage';
import { formatClock, VariantSelector } from './VariantSelector';

interface PlayViewProps {
  /** 当前标签页是否处于可见状态（切去技巧学院时自动暂停计时，切回自动继续）。 */
  isActiveTab: boolean;
  engine?: EngineClient;
}

export function PlayView({ isActiveTab, engine = sharedEngineClient }: PlayViewProps) {
  const [variant, setVariant] = useState<VariantKind>('Classic');
  const [difficulty, setDifficulty] = useState<Difficulty>('Easy');
  const [state, dispatch] = useReducer(gameReducer, undefined, createInitialGameState);
  const [loading, setLoading] = useState(true);
  const [hintLoading, setHintLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stats, setStats] = useState<StatsMap>(() => loadStats());

  const reqSeqRef = useRef(0);
  const recordedWinSeedRef = useRef<string | null>(null);

  // 核心出题加载器：所有生成均走 Web Worker，并在成功后顺带预生成同档下一局。
  const startNewGame = useCallback(
    async (
      targetVariant: VariantKind,
      targetDifficulty: Difficulty,
      opts?: { seed?: number; isDaily?: boolean },
    ) => {
      const seq = ++reqSeqRef.current;
      setLoading(true);
      setErrorMsg(null);

      try {
        const puzzle = await engine.generatePuzzle(targetVariant, targetDifficulty, opts?.seed);
        if (reqSeqRef.current !== seq) {
          return;
        }

        dispatch({ type: 'LOAD_PUZZLE', puzzle, isDaily: opts?.isDaily });
        setLoading(false);

        // 后台空闲预生成同变体同难度的下一局，让下次点击“开一局新题”实现 0ms 秒开。
        setTimeout(() => {
          engine.prefetch(targetVariant, targetDifficulty);
        }, 120);
      } catch (err) {
        if (reqSeqRef.current !== seq) {
          return;
        }
        const message = err instanceof Error ? err.message : String(err);
        if (!/cancelled/i.test(message)) {
          setErrorMsg(`题目生成失败：${message}`);
          setLoading(false);
        }
      }
    },
    [engine],
  );

  // 首次进入或切换变体时：优先恢复本地未完成存档，否则生成新题。
  const loadOrStartVariant = useCallback(
    (targetVariant: VariantKind, targetDifficulty: Difficulty, forceNew = false) => {
      if (!forceNew) {
        const saved = loadSavedGame(targetVariant);
        if (saved && saved.puzzle.difficulty === targetDifficulty) {
          dispatch({
            type: 'RESTORE_SESSION',
            puzzle: saved.puzzle,
            values: saved.values,
            notes: saved.notes,
            elapsedSeconds: saved.elapsedSeconds,
            mistakes: saved.mistakes,
            hintsUsed: saved.hintsUsed,
            isDaily: saved.isDaily,
          });
          setLoading(false);
          engine.prefetch(targetVariant, targetDifficulty);
          return;
        }
      }

      void startNewGame(targetVariant, targetDifficulty);
    },
    [engine, startNewGame],
  );

  useEffect(() => {
    loadOrStartVariant('Classic', 'Easy', false);
  }, [loadOrStartVariant]);

  // 计时器：仅在进行中、未暂停且当前处于“开始做题”标签页时每秒递增。
  useEffect(() => {
    if (!isActiveTab || state.status !== 'playing' || state.paused || loading) {
      return;
    }
    const timer = window.setInterval(() => {
      dispatch({ type: 'TICK' });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isActiveTab, state.status, state.paused, loading]);

  // 自动保存进行中的对局；通关时记录战绩并清除未完成存档。
  useEffect(() => {
    if (!state.puzzle) {
      return;
    }

    if (state.status === 'playing') {
      saveGameSession({
        version: 1,
        puzzle: state.puzzle,
        values: state.values,
        notes: state.notes,
        elapsedSeconds: state.elapsedSeconds,
        mistakes: state.mistakes,
        hintsUsed: state.hintsUsed,
        isDaily: state.isDaily,
      });
    } else if (state.status === 'won') {
      const winKey = `${state.puzzle.variant}:${state.puzzle.difficulty}:${state.puzzle.seed}`;
      if (recordedWinSeedRef.current !== winKey) {
        recordedWinSeedRef.current = winKey;
        clearSavedGame(state.puzzle.variant);
        setStats(recordCompletion(state.puzzle.variant, state.puzzle.difficulty, state.elapsedSeconds));
      }
    }
  }, [state.puzzle, state.values, state.notes, state.elapsedSeconds, state.mistakes, state.hintsUsed, state.status, state.isDaily]);

  // 请求两段式智能提示（走 Rust/WASM Worker）。
  const handleRequestHint = useCallback(async () => {
    if (!state.puzzle || state.status !== 'playing' || hintLoading) {
      return;
    }

    setHintLoading(true);
    try {
      const hint = await engine.getHint(state.puzzle, state.values);
      dispatch({ type: 'SET_HINT', detail: hint.detail });
    } catch {
      // 忽略取消类错误。
    } finally {
      setHintLoading(false);
    }
  }, [engine, state.puzzle, state.status, state.values, hintLoading]);

  // 键盘快捷键支持（仅在“开始做题”页且焦点不在输入框时生效）。
  useEffect(() => {
    if (!isActiveTab) {
      return;
    }

    const onKeyDown = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        return;
      }

      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        dispatch({ type: ev.shiftKey ? 'REDO' : 'UNDO' });
        return;
      }

      if (ev.key >= '1' && ev.key <= '9') {
        ev.preventDefault();
        dispatch({
          type: 'INPUT_DIGIT',
          digit: Number(ev.key),
          asNote: ev.shiftKey ? true : undefined,
        });
        return;
      }

      const lower = ev.key.toLowerCase();
      if (lower === 'n') {
        ev.preventDefault();
        dispatch({ type: 'TOGGLE_NOTES_MODE' });
        return;
      }
      if (lower === 'h') {
        ev.preventDefault();
        void handleRequestHint();
        return;
      }
      if (ev.key === 'Backspace' || ev.key === 'Delete' || ev.key === '0') {
        ev.preventDefault();
        dispatch({ type: 'ERASE_CELL' });
        return;
      }

      // 方向键 / WASD 格间导航。
      const cur = state.selectedCell ?? 0;
      let r = Math.floor(cur / 9);
      let c = cur % 9;
      let moved = false;

      if (ev.key === 'ArrowUp' || lower === 'w') {
        r = (r + 8) % 9;
        moved = true;
      } else if (ev.key === 'ArrowDown' || lower === 's') {
        r = (r + 1) % 9;
        moved = true;
      } else if (ev.key === 'ArrowLeft' || lower === 'a') {
        c = (c + 8) % 9;
        moved = true;
      } else if (ev.key === 'ArrowRight' || lower === 'd') {
        c = (c + 1) % 9;
        moved = true;
      }

      if (moved) {
        ev.preventDefault();
        dispatch({ type: 'SELECT_CELL', cell: r * 9 + c });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActiveTab, state.selectedCell, handleRequestHint]);

  // 实时同步计算冲突格 + 提示高亮集合。
  const conflicts = useMemo(() => {
    if (!state.puzzle) {
      return new Set<number>();
    }
    const base = computeConflicts(state.puzzle, state.values);
    if (state.activeHint?.detail.kind === 'MistakeFound') {
      for (const wc of state.activeHint.detail.wrong_cells) {
        base.add(wc);
      }
    }
    return base;
  }, [state.puzzle, state.values, state.activeHint]);

  const { hintFocusCells, hintTargetCell } = useMemo(() => {
    const focus = new Set<number>();
    let target: number | null = null;
    const detail = state.activeHint?.detail;

    if (detail?.kind === 'LogicalPlacement') {
      for (const c of detail.focus_cells) {
        focus.add(c);
      }
      target = detail.target_cell;
    } else if (detail?.kind === 'RevealCell') {
      target = detail.target_cell;
    }

    return { hintFocusCells: focus, hintTargetCell: target };
  }, [state.activeHint]);

  const handleSelectVariant = (nextVariant: VariantKind) => {
    setVariant(nextVariant);
    loadOrStartVariant(nextVariant, difficulty, false);
  };

  const handleSelectDifficulty = (nextDiff: Difficulty) => {
    setDifficulty(nextDiff);
    loadOrStartVariant(variant, nextDiff, true);
  };

  const handleStartDaily = () => {
    const dailySeed = computeDailySeed(todayDateString(), variant, difficulty);
    void startNewGame(variant, difficulty, { seed: dailySeed, isDaily: true });
  };

  const activeVariantMeta = VARIANT_LIST.find((v) => v.kind === variant) ?? VARIANT_LIST[0];

  return (
    <div className="play-layout">
      <div className="board-column">
        {/* 顶部局内状态栏 */}
        <div className="status-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="status-pill">{activeVariantMeta.name}</span>
            <span className="status-pill">
              {DIFFICULTY_META[difficulty].label} · {DIFFICULTY_META[difficulty].badge}
            </span>
            {state.isDaily && <span className="status-pill">今日挑战</span>}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ color: 'var(--ink-secondary)' }}>失误 {state.mistakes}</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
              {formatClock(state.elapsedSeconds)}
            </span>
            <button
              type="button"
              className="secondary-btn"
              style={{ padding: '4px 8px', display: 'inline-flex', alignItems: 'center' }}
              onClick={() => dispatch({ type: 'SET_PAUSED', paused: !state.paused })}
              title={state.paused ? '继续计时' : '暂停计时'}
            >
              {state.paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          </div>
        </div>

        {/* 主棋盘舞台 */}
        <div className="board-stage">
          <SudokuBoard
            variant={state.puzzle?.variant ?? variant}
            givens={state.puzzle?.givens ?? new Array(81).fill(0)}
            values={state.paused ? new Array(81).fill(0) : state.values}
            notes={state.paused ? new Array(81).fill(0) : state.notes}
            regions={state.puzzle?.regions ?? null}
            cages={state.puzzle?.cages ?? []}
            selectedCell={state.paused ? null : state.selectedCell}
            conflicts={state.paused ? new Set() : conflicts}
            hintFocusCells={hintFocusCells}
            hintTargetCell={hintTargetCell}
            onSelectCell={(cell) => dispatch({ type: 'SELECT_CELL', cell })}
          />

          {loading && (
            <div className="board-loading-veil" role="status">
              <span>Rust 引擎正在生成唯一解{activeVariantMeta.name}...</span>
            </div>
          )}

          {!loading && state.paused && state.status === 'playing' && (
            <div className="board-loading-veil">
              <span>对局已暂停</span>
              <button
                type="button"
                className="primary-btn"
                onClick={() => dispatch({ type: 'SET_PAUSED', paused: false })}
              >
                继续做题
              </button>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="hint-banner is-mistake" style={{ width: '100%', maxWidth: 540 }}>
            {errorMsg}
          </div>
        )}

        {state.status === 'won' && state.puzzle && (
          <div className="win-banner" style={{ width: '100%', maxWidth: 540 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 700 }}>
              <Trophy size={20} color="var(--accent-gold)" />
              恭喜通关！{activeVariantMeta.name}（{DIFFICULTY_META[state.puzzle.difficulty].label}）
            </div>
            <div style={{ fontSize: 13.5, color: 'var(--ink-secondary)' }}>
              用时 <strong>{formatClock(state.elapsedSeconds)}</strong> · 失误{' '}
              <strong>{state.mistakes}</strong> 次 · 提示 <strong>{state.hintsUsed}</strong> 次 ·
              逻辑评分 <strong>{state.puzzle.report.score}</strong>
            </div>
            <div>
              <button
                type="button"
                className="primary-btn"
                onClick={() => void startNewGame(variant, difficulty)}
              >
                再来一局
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="side-column">
        <ControlPanel
          values={state.values}
          notesMode={state.notesMode}
          autoCleanNotes={state.autoCleanNotes}
          canUndo={state.history.length > 0}
          canRedo={state.future.length > 0}
          disabled={loading || state.paused || state.status !== 'playing'}
          hintLoading={hintLoading}
          activeHint={state.activeHint}
          onInputDigit={(digit) => dispatch({ type: 'INPUT_DIGIT', digit })}
          onErase={() => dispatch({ type: 'ERASE_CELL' })}
          onUndo={() => dispatch({ type: 'UNDO' })}
          onRedo={() => dispatch({ type: 'REDO' })}
          onToggleNotes={() => dispatch({ type: 'TOGGLE_NOTES_MODE' })}
          onToggleAutoClean={() => dispatch({ type: 'TOGGLE_AUTO_CLEAN_NOTES' })}
          onAutoFillNotes={() => dispatch({ type: 'AUTO_FILL_NOTES' })}
          onRequestHint={() => void handleRequestHint()}
          onRevealHint={() => dispatch({ type: 'REVEAL_HINT' })}
          onClearHint={() => dispatch({ type: 'CLEAR_HINT' })}
        />

        <VariantSelector
          variant={variant}
          difficulty={difficulty}
          currentSeed={state.puzzle?.seed ?? null}
          isDaily={state.isDaily}
          stats={stats}
          loading={loading}
          onSelectVariant={handleSelectVariant}
          onSelectDifficulty={handleSelectDifficulty}
          onNewGame={() => void startNewGame(variant, difficulty)}
          onStartDaily={handleStartDaily}
          onLoadCustomSeed={(seed) => void startNewGame(variant, difficulty, { seed })}
        />
      </div>
    </div>
  );
}
