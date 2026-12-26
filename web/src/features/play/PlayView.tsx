/**
 * Distraction-free Zen Play screen (`PlayView`).
 *
 * Exposes direct one-click header actions (seed copy chip, auto-fill candidates, new game)
 * alongside `react-hotkeys-hook` shortcuts and `@ark-ui/react/dialog` Rules & Victory dialogs.
 */

import { useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import { Popover } from '@ark-ui/react/popover';
import { Portal } from '@ark-ui/react/portal';
import { useHotkeys } from 'react-hotkeys-hook';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  HelpCircle,
  Lightbulb,
  Pause,
  Play,
  Shuffle,
  Sparkles,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import type { PlayLaunchIntent } from '@/features/home';
import { VariantArtwork } from '@/ui/VariantArtwork';
import { sharedEngineClient, type EngineClient } from '@/services/engine';
import { ModalDialog } from './components/ModalDialog';
import { SudokuBoard } from '@/ui/SudokuBoard';
import { ThemeToggleButton, type ThemeMode } from '@/ui/ThemeToggleButton';
import { DIFFICULTY_META, VARIANT_LIST } from '@/lib/variants';
import { computeConflicts } from '@/lib/conflicts';
import type { Difficulty, VariantKind } from '@/lib/types';
import { ControlPanel } from './components/ControlPanel';
import { formatClock, todayDateString } from './model/dailySeed';
import { createInitialGameState, gameReducer } from './model/gameState';
import { buildHintOverlay, formatCellCoord, formatLogicalHintSummary } from './model/hintFormatter';
import {
  clearSavedDailyGame,
  clearSavedGame,
  isPuzzleBookmarked,
  loadSavedDailyGame,
  loadSavedGame,
  recordAbandonedGame,
  recordCompletion,
  saveGameSession,
  toggleBookmark,
} from './model/storage';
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
  const [rulesOpen, setRulesOpen] = useState(false);
  const [confirmNewGameOpen, setConfirmNewGameOpen] = useState(false);
  const [seedCopied, setSeedCopied] = useState(false);
  const [bookmarkRevision, setBookmarkRevision] = useState(0);

  const reqSeqRef = useRef(0);
  const hintSeqRef = useRef(0);
  const prefetchTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const recordedWinSeedRef = useRef<string | null>(null);
  const lastLaunchNonceRef = useRef(-1);

  const clearPrefetchTimer = () => {
    if (prefetchTimerRef.current !== null) {
      window.clearTimeout(prefetchTimerRef.current);
      prefetchTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (prefetchTimerRef.current !== null) {
        window.clearTimeout(prefetchTimerRef.current);
        prefetchTimerRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const startNewGame = async (
    targetVariant: VariantKind,
    targetDifficulty: Difficulty,
    opts?: { seed?: number; isDaily?: boolean },
  ) => {
    clearPrefetchTimer();
    const seq = ++reqSeqRef.current;
    hintSeqRef.current++;
    setRulesOpen(false);
    setConfirmNewGameOpen(false);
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
  };

  const loadOrStartVariant = (
    targetVariant: VariantKind,
    targetDifficulty: Difficulty,
    opts?: { forceNew?: boolean; seed?: number; isDaily?: boolean },
  ) => {
    clearPrefetchTimer();
    setRulesOpen(false);
    setConfirmNewGameOpen(false);
    setVariant(targetVariant);
    setDifficulty(targetDifficulty);

    if (!opts?.forceNew) {
      // Restore today's Daily Challenge from its dedicated slot, or the normal per-variant save.
      const saved = opts?.isDaily
        ? loadSavedDailyGame(opts.seed)
        : opts?.seed === undefined
          ? loadSavedGame(targetVariant)
          : null;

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

    // Archive any progressed normal session being overwritten by a brand-new or seeded launch.
    if (!opts?.isDaily) {
      const overwritten = loadSavedGame(targetVariant);
      if (overwritten) {
        recordAbandonedGame(overwritten.puzzle.variant, overwritten.puzzle.difficulty, {
          seed: overwritten.puzzle.seed,
          seconds: overwritten.elapsedSeconds,
          mistakes: overwritten.mistakes,
          hintsUsed: overwritten.hintsUsed,
          givens: overwritten.puzzle.givens,
          values: overwritten.values,
          notes: overwritten.notes,
          isDaily: false,
        });
        clearSavedGame(targetVariant);
      }
    }

    void startNewGame(targetVariant, targetDifficulty, {
      seed: opts?.seed,
      isDaily: opts?.isDaily,
    });
  };

  const handleLaunchIntent = useEffectEvent((intent: PlayLaunchIntent | null) => {
    const targetVariant = intent?.variant ?? 'Classic';
    const targetDifficulty = intent?.difficulty ?? 'Easy';
    const forceNew = intent ? !intent.resumeSaved : false;

    loadOrStartVariant(targetVariant, targetDifficulty, {
      forceNew,
      seed: intent?.seed,
      isDaily: intent?.isDaily,
    });
  });

  useEffect(() => {
    if (lastLaunchNonceRef.current === launchNonce) {
      return;
    }
    lastLaunchNonceRef.current = launchNonce;
    handleLaunchIntent(launchIntent);
  }, [launchIntent, launchNonce]);

  useEffect(() => {
    if (
      !isActive ||
      state.status !== 'playing' ||
      state.paused ||
      loading ||
      rulesOpen ||
      confirmNewGameOpen
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      dispatch({ type: 'TICK' });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isActive, state.status, state.paused, loading, rulesOpen, confirmNewGameOpen]);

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
        if (state.isDaily) {
          clearSavedDailyGame();
        } else {
          clearSavedGame(state.puzzle.variant);
        }
        recordCompletion(state.puzzle.variant, state.puzzle.difficulty, state.elapsedSeconds, {
          seed: state.puzzle.seed,
          mistakes: state.mistakes,
          hintsUsed: state.hintsUsed,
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

  const handleRequestHint = async () => {
    if (!state.puzzle || state.status !== 'playing' || loading || state.paused || hintLoading) {
      return;
    }

    // Clicking Hint (or pressing H) again while a hint is visible dismisses it cleanly.
    if (state.activeHint) {
      dispatch({ type: 'CLEAR_HINT' });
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
  };

  // Declarative keyboard shortcuts via `react-hotkeys-hook` (automatically disabled inside inputs & modals).
  const hotkeysEnabled =
    isActive &&
    !loading &&
    !state.paused &&
    state.status === 'playing' &&
    !rulesOpen &&
    !confirmNewGameOpen;
  const hotkeyOpts = { enabled: hotkeysEnabled, preventDefault: true, enableOnFormTags: false };

  const moveSelection = (dr: number, dc: number) => {
    const cur = state.selectedCell ?? 0;
    const r = (Math.floor(cur / 9) + dr + 9) % 9;
    const c = ((cur % 9) + dc + 9) % 9;
    dispatch({ type: 'SELECT_CELL', cell: r * 9 + c });
  };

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

  const conflicts = (() => {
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
  })();

  const hintFocusCells = new Set<number>();
  let hintTargetCell: number | null = null;
  const hintDetail = state.activeHint?.detail;

  if (hintDetail?.kind === 'LogicalPlacement') {
    for (const c of hintDetail.focus_cells) {
      hintFocusCells.add(c);
    }
    hintTargetCell = hintDetail.target_cell;
  } else if (hintDetail?.kind === 'RevealCell') {
    hintTargetCell = hintDetail.target_cell;
  }

  const hintOverlay = buildHintOverlay(hintDetail);
  const displayedVariant = state.puzzle?.variant ?? variant;
  const displayedDifficulty = state.puzzle?.difficulty ?? difficulty;
  const activeVariantMeta =
    VARIANT_LIST.find((v) => v.kind === displayedVariant) ?? VARIANT_LIST[0];
  const currentSeed = state.puzzle?.seed ?? null;
  const isBookmarked =
    state.puzzle !== null &&
    bookmarkRevision >= 0 &&
    isPuzzleBookmarked(state.puzzle.variant, state.puzzle.difficulty, state.puzzle.seed);
  const allNotesFilled =
    state.puzzle !== null &&
    state.values.some((v) => v === 0) &&
    state.values.every((v, idx) => v !== 0 || (state.notes[idx] ?? 0) !== 0);

  const handleToggleBookmark = () => {
    if (!state.puzzle) return;
    toggleBookmark({
      variant: state.puzzle.variant,
      difficulty: state.puzzle.difficulty,
      seed: state.puzzle.seed,
    });
    setBookmarkRevision((n) => n + 1);
  };

  const handleConfirmNewGame = () => {
    setConfirmNewGameOpen(false);
    if (state.puzzle && state.status === 'playing') {
      recordAbandonedGame(state.puzzle.variant, state.puzzle.difficulty, {
        seed: state.puzzle.seed,
        seconds: state.elapsedSeconds,
        mistakes: state.mistakes,
        hintsUsed: state.hintsUsed,
        givens: state.puzzle.givens,
        values: state.values,
        notes: state.notes,
        isDaily: state.isDaily,
      });
      if (!state.isDaily) {
        clearSavedGame(state.puzzle.variant);
      }
    }
    void startNewGame(displayedVariant, displayedDifficulty);
  };

  const handleCopySeed = () => {
    if (currentSeed === null) return;
    navigator.clipboard?.writeText(String(currentSeed)).catch(() => {});
    setSeedCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setSeedCopied(false);
    }, 1500);
  };

  return (
    <div className="subpage-shell">
      <header className="subpage-header">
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

          <Popover.Root
            open={isActive && rulesOpen}
            lazyMount
            unmountOnExit
            positioning={{ placement: 'bottom-start', gutter: 10 }}
            onOpenChange={(details) => setRulesOpen(details.open)}
          >
            <Popover.Trigger asChild>
              <button
                type="button"
                className={`round-icon-btn ${styles.compactRound}`}
                aria-label="查看规则说明"
                title="查看玩法规则"
              >
                <HelpCircle size={15} />
              </button>
            </Popover.Trigger>

            <Portal>
              <Popover.Positioner className={styles.headerPopoverPositioner}>
                <Popover.Content className={styles.rulesPopover} aria-label="玩法规则">
                  <Popover.Arrow className={styles.headerPopoverArrow}>
                    <Popover.ArrowTip className={styles.headerPopoverArrowTip} />
                  </Popover.Arrow>

                  <div className={styles.rulesPopoverHead}>
                    <div className={styles.artworkMini}>
                      <VariantArtwork variant={activeVariantMeta.kind} />
                    </div>
                    <div className={styles.rulesPopoverCopy}>
                      <Popover.Title className={styles.rulesPopoverTitle}>
                        {activeVariantMeta.name}
                      </Popover.Title>
                      <Popover.Description className={styles.rulesPopoverDesc}>
                        {activeVariantMeta.fullRule}
                      </Popover.Description>
                    </div>
                  </div>
                </Popover.Content>
              </Popover.Positioner>
            </Portal>
          </Popover.Root>

          {currentSeed !== null && (
            <>
              <button
                type="button"
                className={`${styles.seedChip} ${seedCopied ? styles.seedChipCopied : ''}`}
                aria-label="复制种子码"
                title="点击复制当前种子码"
                onClick={handleCopySeed}
              >
                {seedCopied ? <Check size={12} /> : <Copy size={12} />}
                <span>{seedCopied ? '已复制' : `#${currentSeed}`}</span>
              </button>

              <button
                type="button"
                className={`round-icon-btn ${styles.compactRound} ${
                  isBookmarked ? styles.bookmarkBtnActive : ''
                }`}
                aria-label={isBookmarked ? '取消收藏此题' : '收藏此题'}
                aria-pressed={isBookmarked}
                title={isBookmarked ? '已收藏，点击取消' : '收藏这道题到对局档案'}
                onClick={handleToggleBookmark}
              >
                <Star size={14} fill={isBookmarked ? 'currentColor' : 'none'} />
              </button>
            </>
          )}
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
            className={`round-icon-btn ${styles.compactRound} ${
              allNotesFilled ? styles.compactRoundActive : ''
            }`}
            disabled={loading || state.paused || state.status !== 'playing'}
            aria-label={allNotesFilled ? '清空候选数' : '填入候选数'}
            aria-pressed={allNotesFilled}
            title={allNotesFilled ? '清空全部候选数' : '一键填入合法候选数'}
            onClick={() => dispatch({ type: 'TOGGLE_ALL_NOTES' })}
          >
            <Sparkles size={15} />
          </button>

          {!state.isDaily && (
            <Popover.Root
              open={isActive && confirmNewGameOpen}
              lazyMount
              unmountOnExit
              positioning={{ placement: 'bottom-end', gutter: 10 }}
              onOpenChange={(details) => {
                // Skip confirmation when the puzzle is already finished; guard active games only.
                if (details.open && state.status !== 'playing') {
                  void startNewGame(displayedVariant, displayedDifficulty);
                  return;
                }
                setConfirmNewGameOpen(details.open);
              }}
            >
              <Popover.Trigger asChild>
                <button
                  type="button"
                  className={`round-icon-btn ${styles.compactRound}`}
                  disabled={loading}
                  aria-label="新开一局"
                  title="同玩法同难度新开一局"
                >
                  <Shuffle size={14} />
                </button>
              </Popover.Trigger>

              <Portal>
                <Popover.Positioner className={styles.headerPopoverPositioner}>
                  <Popover.Content className={styles.confirmPopover} aria-label="确认新开一局">
                    <Popover.Arrow className={styles.headerPopoverArrow}>
                      <Popover.ArrowTip className={styles.headerPopoverArrowTip} />
                    </Popover.Arrow>

                    <Popover.Description className={styles.confirmPopoverText}>
                      放弃当前进度，新开一局？
                    </Popover.Description>

                    <div className={styles.confirmPopoverActions}>
                      <button
                        type="button"
                        className={styles.confirmCancelBtn}
                        onClick={() => setConfirmNewGameOpen(false)}
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        className={styles.confirmOkBtn}
                        onClick={handleConfirmNewGame}
                      >
                        确定
                      </button>
                    </div>
                  </Popover.Content>
                </Popover.Positioner>
              </Portal>
            </Popover.Root>
          )}

          {onToggleTheme && <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />}
        </div>
      </header>

      <main className="subpage-main subpage-main--centered">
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
              overlay={state.paused ? undefined : hintOverlay}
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
            hintActive={Boolean(state.activeHint)}
            onInputDigit={(digit) => dispatch({ type: 'INPUT_DIGIT', digit })}
            onErase={() => dispatch({ type: 'ERASE_CELL' })}
            onUndo={() => dispatch({ type: 'UNDO' })}
            onRedo={() => dispatch({ type: 'REDO' })}
            onToggleNotes={() => dispatch({ type: 'TOGGLE_NOTES_MODE' })}
            onRequestHint={() => void handleRequestHint()}
          />

          {isActive && !state.paused && state.activeHint && (
            <output
              className={`${styles.hintHud} ${
                state.activeHint.detail.kind === 'MistakeFound' ? styles.hintHudMistake : ''
              }`}
            >
              <span className={styles.hintHudIcon} aria-hidden="true">
                {state.activeHint.detail.kind === 'MistakeFound' ? (
                  <AlertCircle size={16} />
                ) : state.activeHint.detail.kind === 'AlreadySolved' ? (
                  <CheckCircle2 size={16} />
                ) : (
                  <Lightbulb size={16} />
                )}
              </span>

              <span className={styles.hintHudText}>
                {state.activeHint.detail.kind === 'MistakeFound' && (
                  <>
                    <strong>{state.activeHint.detail.wrong_cells.length} 处错格</strong>已标红
                  </>
                )}
                {state.activeHint.detail.kind === 'AlreadySolved' && '盘面已完成'}
                {state.activeHint.detail.kind === 'LogicalPlacement' &&
                  formatLogicalHintSummary(state.activeHint.detail)}
                {state.activeHint.detail.kind === 'RevealCell' &&
                  `${formatCellCoord(state.activeHint.detail.target_cell)}可突破`}
              </span>

              <div className={styles.hintHudActions}>
                {(state.activeHint.detail.kind === 'LogicalPlacement' ||
                  state.activeHint.detail.kind === 'RevealCell') && (
                  <button
                    type="button"
                    className={styles.hintApplyBtn}
                    onClick={() => dispatch({ type: 'REVEAL_HINT' })}
                  >
                    填入
                  </button>
                )}
                <button
                  type="button"
                  className={styles.hintCloseBtn}
                  aria-label="关闭提示"
                  title="关闭提示"
                  onClick={() => dispatch({ type: 'CLEAR_HINT' })}
                >
                  <X size={14} />
                </button>
              </div>
            </output>
          )}
        </div>

        {errorMsg && (
          <div className={`${styles.errorBanner} ${styles.bannerWidth}`}>{errorMsg}</div>
        )}
      </main>

      <footer className={styles.shortcutFooter} aria-label="快捷键提示">
        <span className={styles.shortcutItem}>
          <kbd className={styles.shortcutKey}>↑↓←→ / WASD</kbd>
          移动
        </span>
        <span className={styles.shortcutItem}>
          <kbd className={styles.shortcutKey}>1–9</kbd>
          填数
        </span>
        <span className={styles.shortcutItem}>
          <kbd className={styles.shortcutKey}>N</kbd>
          笔记
        </span>
        <span className={styles.shortcutItem}>
          <kbd className={styles.shortcutKey}>Backspace</kbd>
          擦除
        </span>
        <span className={styles.shortcutItem}>
          <kbd className={styles.shortcutKey}>⌘/Ctrl+Z</kbd>
          撤销
        </span>
        <span className={styles.shortcutItem}>
          <kbd className={styles.shortcutKey}>H</kbd>
          提示
        </span>
      </footer>

      <ModalDialog
        open={isActive && state.status === 'won' && Boolean(state.puzzle)}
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

        <button
          type="button"
          className={`${styles.winBookmarkBtn} ${isBookmarked ? styles.winBookmarkBtnActive : ''}`}
          aria-pressed={isBookmarked}
          onClick={handleToggleBookmark}
        >
          <Star size={14} fill={isBookmarked ? 'currentColor' : 'none'} />
          <span>{isBookmarked ? '已收藏到对局档案' : '收藏这道题'}</span>
        </button>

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
