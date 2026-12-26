/**
 * Distraction-free Zen Play screen (`PlayView`).
 *
 * Thin orchestration shell composing `SubpageLayout`, `usePlaySession`, `usePlayHotkeys`,
 * `PlayHeader`, `SudokuBoard`, `ControlPanel`, `HintHud`, and `VictoryDialog`.
 */

import { useState } from 'react';
import { computeConflicts } from '@/lib/conflicts';
import type { Cage, PlayLaunchIntent } from '@/lib/types';
import { getVariantMeta } from '@/lib/variants';
import type { EngineClient } from '@/services/engine';
import { SubpageLayout } from '@/ui/SubpageLayout';
import { SudokuBoard } from '@/ui/SudokuBoard';
import { ControlPanel } from './components/ControlPanel';
import { HintHud } from './components/HintHud';
import { PlayHeaderLeft, PlayHeaderRight } from './components/PlayHeader';
import { VictoryDialog } from './components/VictoryDialog';
import { usePlayHotkeys } from './hooks/usePlayHotkeys';
import { usePlaySession } from './hooks/usePlaySession';
import { buildHintOverlay } from './model/hintFormatter';
import styles from './PlayView.module.css';

const EMPTY_GRID: readonly number[] = Array.from({ length: 81 }, () => 0);
const EMPTY_CAGES: readonly Cage[] = [];
const EMPTY_SET: Set<number> = new Set();

const SHORTCUT_LEGEND: ReadonlyArray<{ key: string; label: string }> = [
  { key: '↑↓←→ / WASD', label: '移动' },
  { key: '1–9', label: '填数' },
  { key: 'N', label: '笔记' },
  { key: 'Backspace', label: '擦除' },
  { key: '⌘/Ctrl+Z', label: '撤销' },
  { key: 'H', label: '提示' },
];

export interface PlayViewProps {
  launchIntent: PlayLaunchIntent | null;
  launchNonce: number;
  isActive: boolean;
  onBackHome: () => void;
  engine?: EngineClient;
}

export function PlayView({
  launchIntent,
  launchNonce,
  isActive,
  onBackHome,
  engine,
}: PlayViewProps) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const [confirmNewGameOpen, setConfirmNewGameOpen] = useState(false);

  const session = usePlaySession({
    launchIntent,
    launchNonce,
    isActive,
    timerBlocked: rulesOpen || confirmNewGameOpen,
    onBeforeResetPopovers: () => {
      setRulesOpen(false);
      setConfirmNewGameOpen(false);
    },
    engine,
  });

  const {
    variant,
    difficulty,
    state,
    clock,
    dispatch,
    loading,
    hintLoading,
    errorMsg,
    isBookmarked,
    toggleBookmark,
    startNewGame,
    confirmNewGame,
    requestHint,
  } = session;

  usePlayHotkeys({
    enabled:
      isActive &&
      !loading &&
      !state.paused &&
      state.status === 'playing' &&
      !rulesOpen &&
      !confirmNewGameOpen,
    selectedCell: state.selectedCell,
    dispatch,
    onRequestHint: () => void requestHint(),
  });

  // Compute live rule conflicts and layer mistake hints on top when active.
  const conflicts = (() => {
    if (!state.puzzle) {
      return new Set<number>();
    }

    const base = computeConflicts(state.puzzle, state.values);
    if (state.activeHint?.kind === 'MistakeFound') {
      for (const wc of state.activeHint.wrongCells) {
        base.add(wc);
      }
    }

    return base;
  })();

  const hintFocusCells = new Set<number>();
  let hintTargetCell: number | null = null;
  const activeHint = state.activeHint;

  if (activeHint?.kind === 'LogicalPlacement') {
    for (const c of activeHint.focusCells) {
      hintFocusCells.add(c);
    }
    hintTargetCell = activeHint.targetCell;
  } else if (activeHint?.kind === 'RevealCell') {
    hintTargetCell = activeHint.targetCell;
  }

  const hintOverlay = buildHintOverlay(activeHint);
  const displayedVariant = state.puzzle?.variant ?? variant;
  const displayedDifficulty = state.puzzle?.difficulty ?? difficulty;
  const activeVariantMeta = getVariantMeta(displayedVariant);
  const currentSeed = state.puzzle?.seed ?? null;

  const allNotesFilled =
    state.puzzle !== null &&
    state.values.some((v) => v === 0) &&
    state.values.every((v, idx) => v !== 0 || (state.notes[idx] ?? 0) !== 0);

  return (
    <>
      <SubpageLayout
        onBack={onBackHome}
        centered
        headerLeft={
          <PlayHeaderLeft
            variantMeta={activeVariantMeta}
            difficulty={displayedDifficulty}
            isDaily={state.isDaily}
            seed={currentSeed}
            isActive={isActive}
            rulesOpen={rulesOpen}
            onRulesOpenChange={setRulesOpen}
          />
        }
        headerRight={
          <PlayHeaderRight
            mistakes={state.mistakes}
            clock={clock}
            paused={state.paused}
            loading={loading}
            isPlaying={state.status === 'playing'}
            isDaily={state.isDaily}
            allNotesFilled={allNotesFilled}
            seed={currentSeed}
            isBookmarked={isBookmarked}
            isActive={isActive}
            confirmNewGameOpen={confirmNewGameOpen}
            onTogglePause={() => dispatch({ type: 'SET_PAUSED', paused: !state.paused })}
            onToggleAllNotes={() => dispatch({ type: 'TOGGLE_ALL_NOTES' })}
            onConfirmNewGameOpenChange={setConfirmNewGameOpen}
            onConfirmNewGame={confirmNewGame}
            onStartImmediateNewGame={() => void startNewGame(displayedVariant, displayedDifficulty)}
            onToggleBookmark={toggleBookmark}
          />
        }
        footer={
          <footer className={styles.shortcutFooter} aria-label="快捷键提示">
            {SHORTCUT_LEGEND.map((item) => (
              <span key={item.key} className={styles.shortcutItem}>
                <kbd className={styles.shortcutKey}>{item.key}</kbd>
                {item.label}
              </span>
            ))}
          </footer>
        }
      >
        <div className={styles.zenStage}>
          <div className={styles.boardStage}>
            <SudokuBoard
              variant={displayedVariant}
              givens={state.puzzle?.givens ?? EMPTY_GRID}
              values={state.paused ? EMPTY_GRID : state.values}
              notes={state.paused ? EMPTY_GRID : state.notes}
              regions={state.puzzle?.regions ?? null}
              cages={state.puzzle?.cages ?? EMPTY_CAGES}
              selectedCell={state.paused ? null : state.selectedCell}
              conflicts={state.paused ? EMPTY_SET : conflicts}
              hintFocusCells={state.paused ? EMPTY_SET : hintFocusCells}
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
            hintActive={Boolean(activeHint)}
            onInputDigit={(digit) => dispatch({ type: 'INPUT_DIGIT', digit })}
            onErase={() => dispatch({ type: 'ERASE_CELL' })}
            onUndo={() => dispatch({ type: 'UNDO' })}
            onRedo={() => dispatch({ type: 'REDO' })}
            onToggleNotes={() => dispatch({ type: 'TOGGLE_NOTES_MODE' })}
            onRequestHint={() => void requestHint()}
          />

          {isActive && !state.paused && activeHint && (
            <HintHud
              hint={activeHint}
              onApply={() => dispatch({ type: 'REVEAL_HINT' })}
              onDismiss={() => dispatch({ type: 'CLEAR_HINT' })}
            />
          )}
        </div>

        {errorMsg && (
          <div className={`${styles.errorBanner} ${styles.bannerWidth}`}>{errorMsg}</div>
        )}
      </SubpageLayout>

      <VictoryDialog
        open={isActive && state.status === 'won' && Boolean(state.puzzle)}
        variantName={activeVariantMeta.name}
        difficulty={state.puzzle?.difficulty ?? displayedDifficulty}
        elapsedSeconds={clock.getSeconds()}
        mistakes={state.mistakes}
        hintsUsed={state.hintsUsed}
        isBookmarked={isBookmarked}
        onToggleBookmark={toggleBookmark}
        onPlayAgain={() => void startNewGame(displayedVariant, displayedDifficulty)}
        onBackHome={onBackHome}
      />
    </>
  );
}
