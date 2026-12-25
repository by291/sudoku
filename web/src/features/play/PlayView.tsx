/**
 * Distraction-free Zen Play screen (`PlayView`).
 *
 * Uses `react-hotkeys-hook` for declarative keyboard shortcuts and `@ark-ui/react/dialog`
 * (via `ModalDialog`) for accessible Game Menu, Rules, and Victory dialogs.
 */

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import { ArrowLeft, HelpCircle, MoreHorizontal, Pause, Play, Trophy } from 'lucide-react';
import type { PlayLaunchIntent } from '@/features/home';
import { VariantArtwork } from '@/features/home/components/VariantArtwork';
import { sharedEngineClient, type EngineClient } from '@/services/engine';
import { ModalDialog } from '@/shared/components/ModalDialog';
import { SudokuBoard } from '@/shared/components/SudokuBoard';
import { ThemeToggleButton, type ThemeMode } from '@/shared/components/ThemeToggleButton';
import { DIFFICULTY_META, VARIANT_LIST } from '@/shared/constants/variants';
import { computeConflicts } from '@/shared/rules/conflicts';
import type { Difficulty, VariantKind } from '@/shared/types/sudoku';
import { ControlPanel } from './components/ControlPanel';
import { GameMenuModal } from './components/GameMenuModal';
import { formatClock, todayDateString } from './model/dailySeed';
import { createInitialGameState, gameReducer } from './model/gameState';
import { clearSavedGame, loadSavedGame, recordCompletion, saveGameSession } from './model/storage';
import styles from './PlayView.module.css';

const EMPTY_GRID: number[] = Array.from({ length: 81 }, () => 0);

interface PlayViewProps {
  launchIntent: PlayLaunchIntent | null;
  launchNonce: number;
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

  useEffect(() => {
    if (
      !isActive ||
      state.status !== 'playing' ||
      state.paused ||
      loading ||
      menuOpen ||
      rulesOpen
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      dispatch({ type: 'TICK' });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isActive, state.status, state.paused, loading, menuOpen, rulesOpen]);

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

  useEffect(() => {
    valuesKeyRef.current = state.values.join('');
  }, [state.values]);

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

  // Declarative keyboard shortcuts via `react-hotkeys-hook` (automatically disabled inside inputs & modals).
  const hotkeysEnabled =
    isActive && !loading && !state.paused && state.status === 'playing' && !menuOpen && !rulesOpen;
  const hotkeyOpts = { enabled: hotkeysEnabled, preventDefault: true, enableOnFormTags: false };

  const moveSelection = useCallback(
    (dr: number, dc: number) => {
      const cur = state.selectedCell ?? 0;
      const r = (Math.floor(cur / 9) + dr + 9) % 9;
      const c = ((cur % 9) + dc + 9) % 9;
      dispatch({ type: 'SELECT_CELL', cell: r * 9 + c });
    },
    [state.selectedCell],
  );

  useHotkeys('mod+z', () => dispatch({ type: 'UNDO' }), hotkeyOpts);
  useHotkeys('mod+shift+z', () => dispatch({ type: 'REDO' }), hotkeyOpts);
  useHotkeys(
    '1,2,3,4,5,6,7,8,9',
    (ev) => {
      const digit = Number(ev.key);
      if (digit >= 1 && digit <= 9) {
        dispatch({ type: 'INPUT_DIGIT', digit });
      }
    },
    hotkeyOpts,
  );
  useHotkeys(
    'shift+1,shift+2,shift+3,shift+4,shift+5,shift+6,shift+7,shift+8,shift+9',
    (ev) => {
      const codeDigit = Number(ev.code.replace('Digit', ''));
      if (codeDigit >= 1 && codeDigit <= 9) {
        dispatch({ type: 'INPUT_DIGIT', digit: codeDigit, asNote: true });
      }
    },
    hotkeyOpts,
  );
  useHotkeys('n', () => dispatch({ type: 'TOGGLE_NOTES_MODE' }), hotkeyOpts);
  useHotkeys('h', () => void handleRequestHint(), hotkeyOpts, [handleRequestHint]);
  useHotkeys('backspace,delete,0', () => dispatch({ type: 'ERASE_CELL' }), hotkeyOpts);
  useHotkeys('up,w', () => moveSelection(-1, 0), hotkeyOpts, [moveSelection]);
  useHotkeys('down,s', () => moveSelection(1, 0), hotkeyOpts, [moveSelection]);
  useHotkeys('left,a', () => moveSelection(0, -1), hotkeyOpts, [moveSelection]);
  useHotkeys('right,d', () => moveSelection(0, 1), hotkeyOpts, [moveSelection]);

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
      <header className="subpage-header subpage-header--play">
        <div className="subpage-header-left">
          <button type="button" className="icon-btn" onClick={onBackHome}>
            <ArrowLeft size={15} />
            首页
          </button>

          <div className={styles.modeTitle}>
            <span>{activeVariantMeta.name}</span>
            <span className={styles.diffBadge}>{DIFFICULTY_META[displayedDifficulty].label}</span>
            {state.isDaily && <span className={styles.dailyBadge}>今日挑战</span>}
          </div>

          <button
            type="button"
            className={`round-icon-btn ${styles.compactRound}`}
            aria-label="查看规则说明"
            title="查看规则与快捷键"
            onClick={() => setRulesOpen(true)}
          >
            <HelpCircle size={15} />
          </button>
        </div>

        <div className="subpage-header-right">
          <div className={styles.metrics}>
            <span className={styles.mistakes}>失误 {state.mistakes}</span>
            <span className={styles.clock}>{formatClock(state.elapsedSeconds)}</span>
          </div>

          <button
            type="button"
            className={`round-icon-btn ${styles.compactRound}`}
            title={state.paused ? '继续计时' : '暂停计时'}
            aria-label={state.paused ? '继续计时' : '暂停计时'}
            onClick={() => dispatch({ type: 'SET_PAUSED', paused: !state.paused })}
          >
            {state.paused ? <Play size={14} /> : <Pause size={14} />}
          </button>

          <button
            type="button"
            className={`round-icon-btn ${styles.compactRound}`}
            title="更多操作与设置"
            aria-label="打开对局菜单"
            onClick={() => setMenuOpen(true)}
          >
            <MoreHorizontal size={16} />
          </button>

          {onToggleTheme && <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />}
        </div>
      </header>

      <main className="subpage-main subpage-main--play subpage-main--centered">
        <div className={styles.zenStage}>
          <div className={styles.boardStage}>
            <SudokuBoard
              variant={state.puzzle?.variant ?? variant}
              givens={state.puzzle?.givens ?? EMPTY_GRID}
              values={state.paused ? EMPTY_GRID : state.values}
              notes={state.paused ? EMPTY_GRID : state.notes}
              regions={state.puzzle?.regions ?? null}
              cages={state.puzzle?.cages ?? []}
              selectedCell={state.paused ? null : state.selectedCell}
              conflicts={state.paused ? new Set() : conflicts}
              hintFocusCells={state.paused ? new Set() : hintFocusCells}
              hintTargetCell={state.paused ? null : hintTargetCell}
              onSelectCell={(cell) => dispatch({ type: 'SELECT_CELL', cell })}
            />

            {loading && (
              <output className={styles.loadingVeil}>
                <span>生成中...</span>
              </output>
            )}

            {!loading && state.paused && state.status === 'playing' && (
              <div className={styles.loadingVeil}>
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

        {errorMsg && (
          <div className={`${styles.hintBanner} ${styles.hintMistake} ${styles.bannerWidth}`}>
            {errorMsg}
          </div>
        )}
      </main>

      <GameMenuModal
        open={menuOpen}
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

      <ModalDialog
        open={rulesOpen}
        onOpenChange={setRulesOpen}
        title={activeVariantMeta.name}
        subtitle={activeVariantMeta.fullRule}
        ariaLabel="玩法规则"
        leadingVisual={
          <div className={styles.artworkMini}>
            <VariantArtwork variant={activeVariantMeta.kind} />
          </div>
        }
      >
        <div className={styles.rulesShortcuts}>
          方向键 / WASD 移动 · 1–9 填数 · N 笔记 · Backspace 擦除 · ⌘/Ctrl+Z 撤销 · H 提示
        </div>
      </ModalDialog>

      <ModalDialog
        open={state.status === 'won' && Boolean(state.puzzle)}
        onOpenChange={() => {}}
        hideCloseButton
        ariaLabel="恭喜通关"
        title={
          <>
            <Trophy size={20} color="var(--accent-gold)" />
            通关
          </>
        }
        subtitle={
          state.puzzle
            ? `${activeVariantMeta.name} · ${DIFFICULTY_META[state.puzzle.difficulty].label}`
            : undefined
        }
      >
        <div className={styles.winStats}>
          <div className={styles.winStatTile}>
            <div className={styles.winStatValue}>{formatClock(state.elapsedSeconds)}</div>
            <div className={styles.winStatLabel}>总用时</div>
          </div>
          <div className={styles.winStatTile}>
            <div className={styles.winStatValue}>{state.mistakes}</div>
            <div className={styles.winStatLabel}>失误次数</div>
          </div>
          <div className={styles.winStatTile}>
            <div className={styles.winStatValue}>{state.hintsUsed}</div>
            <div className={styles.winStatLabel}>使用提示</div>
          </div>
        </div>

        <div className={styles.menuActionGrid}>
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
      </ModalDialog>
    </div>
  );
}
