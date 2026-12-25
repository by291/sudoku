/**
 * Distraction-free Zen Play screen (`PlayView`).
 *
 * Keeps the 9×9 board and tactile 3×3 keypad front and center while tucking secondary tools
 * (difficulty switching, auto-fill candidates, settings, and seed sharing) into clean modals.
 */

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  ArrowLeft,
  HelpCircle,
  MoreHorizontal,
  Pause,
  Play,
  Trophy,
  X,
} from 'lucide-react';
import type { PlayLaunchIntent } from '@/features/home';
import { VariantArtwork } from '@/features/home/components/VariantArtwork';
import { sharedEngineClient, type EngineClient } from '@/services/engine';
import { SudokuBoard } from '@/shared/components/SudokuBoard';
import { ThemeToggleButton, type ThemeMode } from '@/shared/components/ThemeToggleButton';
import { DIFFICULTY_META, VARIANT_LIST } from '@/shared/constants/variants';
import { computeConflicts } from '@/shared/rules/conflicts';
import type { Difficulty, VariantKind } from '@/shared/types/sudoku';
import { ControlPanel } from './components/ControlPanel';
import { GameMenuModal } from './components/GameMenuModal';
import { formatClock, todayDateString } from './model/dailySeed';
import { createInitialGameState, gameReducer } from './model/gameState';
import {
  clearSavedGame,
  loadSavedGame,
  recordCompletion,
  saveGameSession,
} from './model/storage';
import './PlayView.css';

interface PlayViewProps {
  /** Launch intent passed from the Home Lobby (or defaults to Classic Easy on direct URL open). */
  launchIntent: PlayLaunchIntent | null;
  /** Monotonic token incremented whenever the user explicitly launches a new game from Home. */
  launchNonce: number;
  /** Whether the Play screen is currently active (auto-pauses timer when navigating away). */
  isActive: boolean;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onBackHome: () => void;
  engine?: EngineClient;
}

export function PlayView({
  launchIntent,
  launchNonce,
  isActive,
  theme = 'light',
  onToggleTheme,
  onBackHome,
  engine = sharedEngineClient,
}: PlayViewProps) {
  const [variant, setVariant] = useState<VariantKind>(launchIntent?.variant ?? 'Classic');
  const [difficulty, setDifficulty] = useState<Difficulty>(launchIntent?.difficulty ?? 'Easy');
  const [state, dispatch] = useReducer(gameReducer, undefined, createInitialGameState);
  const [loading, setLoading] = useState(true);
  const [hintLoading, setHintLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  const reqSeqRef = useRef(0);
  const hintSeqRef = useRef(0);
  const prefetchTimerRef = useRef<number | null>(null);
  const recordedWinSeedRef = useRef<string | null>(null);
  const lastLaunchNonceRef = useRef(-1);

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
    (
      targetVariant: VariantKind,
      targetDifficulty: Difficulty,
      opts?: { forceNew?: boolean; seed?: number; isDaily?: boolean },
    ) => {
      clearPrefetchTimer();
      setVariant(targetVariant);
      setDifficulty(targetDifficulty);

      if (!opts?.forceNew && opts?.seed === undefined) {
        const saved = loadSavedGame(targetVariant);
        if (saved && saved.puzzle.difficulty === targetDifficulty) {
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

      void startNewGame(targetVariant, targetDifficulty, {
        seed: opts?.seed,
        isDaily: opts?.isDaily,
      });
    },
    [engine, startNewGame, clearPrefetchTimer],
  );

  // Trigger initial load or react to a new launch intent dispatched from the Home Lobby.
  useEffect(() => {
    if (lastLaunchNonceRef.current === launchNonce) {
      return;
    }
    lastLaunchNonceRef.current = launchNonce;

    const targetVariant = launchIntent?.variant ?? 'Classic';
    const targetDifficulty = launchIntent?.difficulty ?? 'Easy';
    const forceNew = launchIntent ? !launchIntent.resumeSaved : false;

    loadOrStartVariant(targetVariant, targetDifficulty, {
      forceNew,
      seed: launchIntent?.seed,
      isDaily: launchIntent?.isDaily,
    });
  }, [launchIntent, launchNonce, loadOrStartVariant]);

  // Timer ticks only when the Play screen is active, playing, unpaused, and no modal is open.
  useEffect(() => {
    if (!isActive || state.status !== 'playing' || state.paused || loading || menuOpen || rulesOpen) {
      return;
    }

    const timer = window.setInterval(() => {
      dispatch({ type: 'TICK' });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isActive, state.status, state.paused, loading, menuOpen, rulesOpen]);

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
        recordCompletion(state.puzzle.variant, state.puzzle.difficulty, state.elapsedSeconds, {
          mistakes: state.mistakes,
          isDaily: state.isDaily,
          dateStr: todayDateString(),
        });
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

  const valuesKeyRef = useRef('');
  valuesKeyRef.current = state.values.join('');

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

  // Keyboard shortcuts active only while focused on the live Play board.
  useEffect(() => {
    if (!isActive || loading || state.paused || state.status !== 'playing' || menuOpen || rulesOpen) {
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
  }, [isActive, loading, state.paused, state.status, menuOpen, rulesOpen, state.selectedCell, handleRequestHint]);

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

  const displayedVariant = state.puzzle?.variant ?? variant;
  const displayedDifficulty = state.puzzle?.difficulty ?? difficulty;
  const activeVariantMeta =
    VARIANT_LIST.find((v) => v.kind === displayedVariant) ?? VARIANT_LIST[0];

  return (
    <div className="subpage-shell">
      {/* Slim contextual top bar */}
      <header className="subpage-header subpage-header--play">
        <div className="subpage-header-left">
          <button type="button" className="icon-btn" onClick={onBackHome}>
            <ArrowLeft size={15} />
            首页
          </button>

          <div className="play-mode-title">
            <span>{activeVariantMeta.name}</span>
            <span className="play-diff-badge">{DIFFICULTY_META[displayedDifficulty].label}</span>
            {state.isDaily && <span className="play-daily-badge">今日挑战</span>}
          </div>

          <button
            type="button"
            className="round-icon-btn play-compact-round"
            aria-label="查看规则说明"
            title="查看规则与快捷键"
            onClick={() => setRulesOpen(true)}
          >
            <HelpCircle size={15} />
          </button>
        </div>

        <div className="subpage-header-right">
          <div className="play-metrics">
            <span className="play-mistakes">失误 {state.mistakes}</span>
            <span className="play-clock">{formatClock(state.elapsedSeconds)}</span>
          </div>

          <button
            type="button"
            className="round-icon-btn play-compact-round"
            title={state.paused ? '继续计时' : '暂停计时'}
            aria-label={state.paused ? '继续计时' : '暂停计时'}
            onClick={() => dispatch({ type: 'SET_PAUSED', paused: !state.paused })}
          >
            {state.paused ? <Play size={14} /> : <Pause size={14} />}
          </button>

          <button
            type="button"
            className="round-icon-btn play-compact-round"
            title="更多操作与设置"
            aria-label="打开对局菜单"
            onClick={() => setMenuOpen(true)}
          >
            <MoreHorizontal size={16} />
          </button>

          {onToggleTheme && <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />}
        </div>
      </header>

      {/* Centered Zen Stage */}
      <main className="subpage-main subpage-main--play subpage-main--centered">
        <div className="play-zen-stage">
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
            hintFocusCells={state.paused ? new Set() : hintFocusCells}
            hintTargetCell={state.paused ? null : hintTargetCell}
            onSelectCell={(cell) => dispatch({ type: 'SELECT_CELL', cell })}
          />

          {loading && (
            <div className="board-loading-veil" role="status">
              <span>生成中...</span>
            </div>
          )}

          {!loading && state.paused && state.status === 'playing' && (
            <div className="board-loading-veil">
              <span>已暂停</span>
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

        <ControlPanel
          values={state.values}
          notesMode={state.notesMode}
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
          onRequestHint={() => void handleRequestHint()}
          onRevealHint={() => dispatch({ type: 'REVEAL_HINT' })}
          onClearHint={() => dispatch({ type: 'CLEAR_HINT' })}
        />
        </div>

        {errorMsg && <div className="hint-banner is-mistake play-banner-width">{errorMsg}</div>}
      </main>

      {/* Secondary Game Menu Modal */}
      {menuOpen && (
        <GameMenuModal
          difficulty={displayedDifficulty}
          currentSeed={state.puzzle?.seed ?? null}
          autoCleanNotes={state.autoCleanNotes}
          disabled={loading || state.paused || state.status !== 'playing'}
          onClose={() => setMenuOpen(false)}
          onNewGame={() => void startNewGame(displayedVariant, displayedDifficulty)}
          onSelectDifficulty={(nextDiff) =>
            loadOrStartVariant(displayedVariant, nextDiff, { forceNew: true })
          }
          onAutoFillNotes={() => dispatch({ type: 'AUTO_FILL_NOTES' })}
          onToggleAutoClean={() => dispatch({ type: 'TOGGLE_AUTO_CLEAN_NOTES' })}
          onLoadCustomSeed={(seed) =>
            void startNewGame(displayedVariant, displayedDifficulty, { seed })
          }
        />
      )}

      {/* Rules & Shortcuts Modal */}
      {rulesOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="玩法规则" onClick={() => setRulesOpen(false)}>
          <div className="modal-card" onClick={(ev) => ev.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-variant-title">
                <div className="modal-artwork-mini">
                  <VariantArtwork variant={activeVariantMeta.kind} />
                </div>
                <div>
                  <h2 className="modal-title">{activeVariantMeta.name}</h2>
                  <p className="modal-subtitle">{activeVariantMeta.fullRule}</p>
                </div>
              </div>
              <button type="button" className="icon-btn modal-close-btn" aria-label="关闭" onClick={() => setRulesOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="rules-shortcuts">
              方向键 / WASD 移动 · 1–9 填数 · N 笔记 · Backspace 擦除 · ⌘/Ctrl+Z 撤销 · H 提示
            </div>
          </div>
        </div>
      )}

      {/* Victory Celebration Modal */}
      {state.status === 'won' && state.puzzle && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="恭喜通关">
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Trophy size={20} color="var(--accent-gold)" />
                  通关
                </h2>
                <p className="modal-subtitle">
                  {activeVariantMeta.name} · {DIFFICULTY_META[state.puzzle.difficulty].label}
                </p>
              </div>
            </div>

            <div className="win-modal-stats">
              <div className="win-stat-tile">
                <div className="win-stat-value">{formatClock(state.elapsedSeconds)}</div>
                <div className="win-stat-label">总用时</div>
              </div>
              <div className="win-stat-tile">
                <div className="win-stat-value">{state.mistakes}</div>
                <div className="win-stat-label">失误次数</div>
              </div>
              <div className="win-stat-tile">
                <div className="win-stat-value">{state.hintsUsed}</div>
                <div className="win-stat-label">使用提示</div>
              </div>
            </div>

            <div className="menu-action-grid">
              <button
                type="button"
                className="primary-btn"
                onClick={() => void startNewGame(displayedVariant, displayedDifficulty)}
              >
                再来一局
              </button>
              <button type="button" className="secondary-btn" onClick={onBackHome}>
                返回
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
