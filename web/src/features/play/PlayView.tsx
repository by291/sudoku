/**
 * Play Mode workspace orchestrating off-thread WASM puzzle generation, idle prefetching,
 * zero-latency conflict highlights, keyboard navigation, two-stage hints, and local persistence.
 */

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Pause, Play, Trophy } from 'lucide-react';
import { sharedEngineClient, type EngineClient } from '@/services/engine';
import { SudokuBoard } from '@/shared/components/SudokuBoard';
import { DIFFICULTY_META, VARIANT_LIST } from '@/shared/constants/variants';
import { computeConflicts } from '@/shared/rules/conflicts';
import type { Difficulty, VariantKind } from '@/shared/types/sudoku';
import { ControlPanel } from './components/ControlPanel';
import { VariantSelector } from './components/VariantSelector';
import { computeDailySeed, formatClock, todayDateString } from './model/dailySeed';
import { createInitialGameState, gameReducer } from './model/gameState';
import {
  clearSavedGame,
  loadSavedGame,
  loadStats,
  recordCompletion,
  saveGameSession,
  type StatsMap,
} from './model/storage';
import './PlayView.css';

interface PlayViewProps {
  /** Whether the Play tab is currently active (auto-pauses timer while browsing Academy). */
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
  const hintSeqRef = useRef(0);
  const prefetchTimerRef = useRef<number | null>(null);
  const recordedWinSeedRef = useRef<string | null>(null);

  const clearPrefetchTimer = useCallback(() => {
    if (prefetchTimerRef.current !== null) {
      window.clearTimeout(prefetchTimerRef.current);
      prefetchTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearPrefetchTimer, [clearPrefetchTimer]);

  const startNewGame = useCallback(
    async (
      targetVariant: VariantKind,
      targetDifficulty: Difficulty,
      opts?: { seed?: number; isDaily?: boolean },
    ) => {
      clearPrefetchTimer();
      const seq = ++reqSeqRef.current;
      hintSeqRef.current++;
      setLoading(true);
      setHintLoading(false);
      setErrorMsg(null);

      try {
        const puzzle = await engine.generatePuzzle(targetVariant, targetDifficulty, opts?.seed);
        if (reqSeqRef.current !== seq) {
          return;
        }

        dispatch({ type: 'LOAD_PUZZLE', puzzle, isDaily: opts?.isDaily });
        setLoading(false);

        // Warm the idle prefetch cache for the active slot so subsequent "New Game" clicks feel instant.
        prefetchTimerRef.current = window.setTimeout(() => {
          prefetchTimerRef.current = null;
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
    [engine, clearPrefetchTimer],
  );

  const loadOrStartVariant = useCallback(
    (targetVariant: VariantKind, targetDifficulty: Difficulty, forceNew = false) => {
      clearPrefetchTimer();
      if (!forceNew) {
        const saved = loadSavedGame(targetVariant);
        if (saved && saved.puzzle.difficulty === targetDifficulty) {
          // Advance sequence and cancel any in-flight generation so stale responses cannot overwrite the restored board.
          reqSeqRef.current++;
          hintSeqRef.current++;
          engine.cancelPendingGeneration();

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
          setHintLoading(false);
          setErrorMsg(null);
          engine.prefetch(targetVariant, targetDifficulty);
          return;
        }
      }

      void startNewGame(targetVariant, targetDifficulty);
    },
    [engine, startNewGame, clearPrefetchTimer],
  );

  useEffect(() => {
    loadOrStartVariant('Classic', 'Easy', false);
  }, [loadOrStartVariant]);

  // Increment elapsed clock once per second only while active, playing, and unpaused.
  useEffect(() => {
    if (!isActiveTab || state.status !== 'playing' || state.paused || loading) {
      return;
    }

    const timer = window.setInterval(() => {
      dispatch({ type: 'TICK' });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isActiveTab, state.status, state.paused, loading]);

  // Auto-save active sessions and record stats once upon victory.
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
  }, [
    state.puzzle,
    state.values,
    state.notes,
    state.elapsedSeconds,
    state.mistakes,
    state.hintsUsed,
    state.status,
    state.isDaily,
  ]);

  // Invalidate any in-flight hint whenever the board values change.
  const valuesKeyRef = useRef('');
  const currentValuesKey = state.values.join('');
  valuesKeyRef.current = currentValuesKey;

  const handleRequestHint = useCallback(async () => {
    if (!state.puzzle || state.status !== 'playing' || loading || state.paused || hintLoading) {
      return;
    }

    const hintSeq = ++hintSeqRef.current;
    const reqSeq = reqSeqRef.current;
    const expectedValuesKey = state.values.join('');

    setHintLoading(true);
    try {
      const hint = await engine.getHint(state.puzzle, state.values);
      // Discard stale hint if puzzle changed, another hint fired, or player edited the board.
      if (
        hintSeqRef.current !== hintSeq ||
        reqSeqRef.current !== reqSeq ||
        valuesKeyRef.current !== expectedValuesKey
      ) {
        return;
      }
      dispatch({ type: 'SET_HINT', detail: hint.detail });
    } catch {
      // Ignore superseded or cancelled hint calls.
    } finally {
      if (hintSeqRef.current === hintSeq) {
        setHintLoading(false);
      }
    }
  }, [engine, state.puzzle, state.status, state.values, loading, state.paused, hintLoading]);

  // Global keyboard shortcuts active only when unpaused, loaded, and on the Play tab.
  useEffect(() => {
    if (!isActiveTab || loading || state.paused || state.status !== 'playing') {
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
  }, [isActiveTab, loading, state.paused, state.status, state.selectedCell, handleRequestHint]);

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

  const displayedVariant = state.puzzle?.variant ?? variant;
  const displayedDifficulty = state.puzzle?.difficulty ?? difficulty;
  const activeVariantMeta =
    VARIANT_LIST.find((v) => v.kind === displayedVariant) ?? VARIANT_LIST[0];

  return (
    <div className="play-layout">
      <div className="board-column">
        <div className="status-bar">
          <div className="status-group">
            <span className="status-pill">{activeVariantMeta.name}</span>
            <span className="status-pill">
              {DIFFICULTY_META[displayedDifficulty].label} ·{' '}
              {DIFFICULTY_META[displayedDifficulty].badge}
            </span>
            {state.isDaily && <span className="status-pill">今日挑战</span>}
          </div>

          <div className="status-metrics">
            <span className="status-mistakes">失误 {state.mistakes}</span>
            <span className="status-clock">{formatClock(state.elapsedSeconds)}</span>
            <button
              type="button"
              className="secondary-btn pause-btn"
              onClick={() => dispatch({ type: 'SET_PAUSED', paused: !state.paused })}
              title={state.paused ? '继续计时' : '暂停计时'}
            >
              {state.paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          </div>
        </div>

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

        {errorMsg && <div className="hint-banner is-mistake play-banner-width">{errorMsg}</div>}

        {state.status === 'won' && state.puzzle && (
          <div className="win-banner play-banner-width">
            <div className="win-banner-title">
              <Trophy size={20} color="var(--accent-gold)" />
              恭喜通关！{activeVariantMeta.name}（{DIFFICULTY_META[state.puzzle.difficulty].label}）
            </div>
            <div className="win-banner-summary">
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
