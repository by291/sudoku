/**
 * Distraction-free Zen Play screen (`#/play`).
 *
 * Standard unmountable route component backed by `usePlayStore` + `usePlayClockStore`,
 * `usePlayLifecycle`, and `usePlayHotkeys`. Leaving `/play` unmounts cleanly while live
 * board edits and `zundo` undo/redo history stay preserved in memory.
 */

import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { ROUTES, useSmoothNavigate } from '@/app/routes';
import { areAllEmptyCellsNoted } from '@/lib/boardOperations';
import { computeConflicts } from '@/lib/conflicts';
import type { Cage } from '@/lib/types';
import { getVariantMeta } from '@/lib/variants';
import { sharedEngineClient, type EnginePort } from '@/services/engine';
import { isBookmarkedRef, usePlayHistory, usePlayStore, useRecordsStore } from '@/stores';
import { Button } from '@/ui/Button';
import { ErrorBoundary } from '@/ui/ErrorBoundary';
import { SubpageLayout } from '@/ui/SubpageLayout';
import { SudokuBoard } from '@/ui/SudokuBoard';
import { ControlPanel } from './components/ControlPanel';
import { HintHud } from './components/HintHud';
import { PlayHeaderLeft, PlayHeaderRight } from './components/PlayHeader';
import type { VictoryDialogProps } from './components/VictoryDialog';
import { usePlayHotkeys } from './hooks/usePlayHotkeys';
import { usePlayLifecycle } from './hooks/usePlayLifecycle';
import { buildHintOverlay } from './model/hintFormatter';
import styles from './PlayView.module.css';

// Keep `@ark-ui/react/dialog` out of the initial Play chunk; preloaded lazily once gameplay settles.
const preloadVictoryDialog = () => import('./components/VictoryDialog');
const LazyVictoryDialog = lazy(() =>
  preloadVictoryDialog().then((m) => ({ default: m.VictoryDialog })),
);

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
  engine?: EnginePort;
  /** Optional VictoryDialog component override used by tests to verify lazy chunk error recovery. */
  VictoryDialogComponent?: ComponentType<VictoryDialogProps>;
}

export function PlayView({
  engine = sharedEngineClient,
  VictoryDialogComponent = LazyVictoryDialog,
}: PlayViewProps) {
  const navigateSmooth = useSmoothNavigate();
  const [rulesOpen, setRulesOpen] = useState(false);
  const [confirmNewGameOpen, setConfirmNewGameOpen] = useState(false);

  const puzzle = usePlayStore((s) => s.puzzle);
  const values = usePlayStore((s) => s.values);
  const notes = usePlayStore((s) => s.notes);
  const selectedCell = usePlayStore((s) => s.selectedCell);
  const notesMode = usePlayStore((s) => s.notesMode);
  const paused = usePlayStore((s) => s.paused);
  const status = usePlayStore((s) => s.status);
  const mistakes = usePlayStore((s) => s.mistakes);
  const hintsUsed = usePlayStore((s) => s.hintsUsed);
  const activeHint = usePlayStore((s) => s.activeHint);
  const isDaily = usePlayStore((s) => s.isDaily);
  const variant = usePlayStore((s) => s.variant);
  const difficulty = usePlayStore((s) => s.difficulty);
  const loading = usePlayStore((s) => s.loading);
  const hintLoading = usePlayStore((s) => s.hintLoading);
  const errorMsg = usePlayStore((s) => s.errorMsg);

  const { canUndo, canRedo } = usePlayHistory();

  const closePopovers = () => {
    setRulesOpen(false);
    setConfirmNewGameOpen(false);
  };

  usePlayLifecycle({
    engine,
    timerBlocked: rulesOpen || confirmNewGameOpen,
    onBeforeResetPopovers: closePopovers,
  });

  usePlayHotkeys({
    enabled: !loading && !paused && status === 'playing' && !rulesOpen && !confirmNewGameOpen,
    onRequestHint: () => void usePlayStore.getState().requestHint(engine),
  });

  // Speculatively warm VictoryDialog after initial Play paint settles so offline wins stay smooth.
  useEffect(() => {
    if (loading || status !== 'playing' || VictoryDialogComponent !== LazyVictoryDialog) {
      return;
    }

    const timer = window.setTimeout(() => {
      void preloadVictoryDialog().catch(() => {
        // Ignore speculative preload errors; ErrorBoundary provides inline fallback on win.
      });
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [VictoryDialogComponent, loading, status]);

  const activePuzzleRef = puzzle
    ? { variant: puzzle.variant, difficulty: puzzle.difficulty, seed: puzzle.seed }
    : null;
  const isBookmarked = useRecordsStore((s) =>
    activePuzzleRef ? isBookmarkedRef(s.bookmarks, activePuzzleRef) : false,
  );

  const handleToggleBookmark = () => {
    if (!activePuzzleRef) {
      return;
    }

    useRecordsStore.getState().toggleBookmark(activePuzzleRef);
  };

  // Compute live rule conflicts and layer mistake hints on top when active.
  const conflicts = (() => {
    if (!puzzle) {
      return EMPTY_SET;
    }

    const base = computeConflicts(puzzle, values);
    if (activeHint?.kind === 'MistakeFound') {
      for (const wc of activeHint.wrongCells) {
        base.add(wc);
      }
    }

    return base;
  })();

  const hintFocusCells = new Set<number>();
  let hintTargetCell: number | null = null;

  if (activeHint?.kind === 'LogicalPlacement') {
    for (const c of activeHint.focusCells) {
      hintFocusCells.add(c);
    }
    hintTargetCell = activeHint.targetCell;
  } else if (activeHint?.kind === 'RevealCell') {
    hintTargetCell = activeHint.targetCell;
  }

  const hintOverlay = buildHintOverlay(activeHint);
  const displayedVariant = puzzle?.variant ?? variant;
  const displayedDifficulty = puzzle?.difficulty ?? difficulty;
  const activeVariantMeta = getVariantMeta(displayedVariant);
  const currentSeed = puzzle?.seed ?? null;
  const allNotesFilled = puzzle !== null && areAllEmptyCellsNoted(values, notes);

  const handleStartNormalRematch = () => {
    closePopovers();
    void usePlayStore
      .getState()
      .startNewGame(displayedVariant, displayedDifficulty, { isDaily: false }, engine);
  };

  const handleConfirmNewGame = () => {
    closePopovers();
    void usePlayStore.getState().confirmAbandonAndStartNew(engine);
  };

  return (
    <>
      <SubpageLayout
        onBack={() => navigateSmooth(ROUTES.home)}
        centered
        headerLeft={
          <PlayHeaderLeft
            variantMeta={activeVariantMeta}
            difficulty={displayedDifficulty}
            isDaily={isDaily}
            seed={currentSeed}
            rulesOpen={rulesOpen}
            onRulesOpenChange={setRulesOpen}
          />
        }
        headerRight={
          <PlayHeaderRight
            mistakes={mistakes}
            paused={paused}
            loading={loading}
            isPlaying={status === 'playing'}
            isDaily={isDaily}
            allNotesFilled={allNotesFilled}
            seed={currentSeed}
            isBookmarked={isBookmarked}
            confirmNewGameOpen={confirmNewGameOpen}
            onTogglePause={() => usePlayStore.getState().setPaused(!paused)}
            onToggleAllNotes={() => usePlayStore.getState().toggleAllNotes()}
            onConfirmNewGameOpenChange={setConfirmNewGameOpen}
            onConfirmNewGame={handleConfirmNewGame}
            onStartImmediateNewGame={handleStartNormalRematch}
            onToggleBookmark={handleToggleBookmark}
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
              givens={puzzle?.givens ?? EMPTY_GRID}
              values={paused ? EMPTY_GRID : values}
              notes={paused ? EMPTY_GRID : notes}
              regions={puzzle?.regions ?? null}
              cages={puzzle?.cages ?? EMPTY_CAGES}
              selectedCell={paused ? null : selectedCell}
              conflicts={paused ? EMPTY_SET : conflicts}
              hintFocusCells={paused ? EMPTY_SET : hintFocusCells}
              hintTargetCell={paused ? null : hintTargetCell}
              overlay={paused ? undefined : hintOverlay}
              onSelectCell={(cell) => usePlayStore.getState().selectCell(cell)}
            />

            {loading && (
              <output className={styles.loadingVeil}>
                <span>生成中...</span>
              </output>
            )}

            {!loading && paused && status === 'playing' && (
              <div className={styles.loadingVeil}>
                <span>已暂停</span>
                <Button variant="primary" onClick={() => usePlayStore.getState().setPaused(false)}>
                  继续做题
                </Button>
              </div>
            )}
          </div>

          <ControlPanel
            values={values}
            notesMode={notesMode}
            canUndo={canUndo}
            canRedo={canRedo}
            disabled={loading || paused || status !== 'playing'}
            hintLoading={hintLoading}
            hintActive={Boolean(activeHint)}
            onInputDigit={(digit) => usePlayStore.getState().inputDigit(digit)}
            onErase={() => usePlayStore.getState().eraseCell()}
            onUndo={() => usePlayStore.getState().undo()}
            onRedo={() => usePlayStore.getState().redo()}
            onToggleNotes={() => usePlayStore.getState().toggleNotesMode()}
            onRequestHint={() => void usePlayStore.getState().requestHint(engine)}
          />

          {!paused && activeHint && (
            <HintHud
              hint={activeHint}
              onApply={() => usePlayStore.getState().revealHint()}
              onDismiss={() => usePlayStore.getState().clearHint()}
            />
          )}
        </div>

        {errorMsg && (
          <div className={`${styles.errorBanner} ${styles.bannerWidth}`}>{errorMsg}</div>
        )}
      </SubpageLayout>

      {status === 'won' && puzzle && (
        <ErrorBoundary
          resetKey={`${puzzle.variant}:${puzzle.difficulty}:${puzzle.seed}`}
          fallback={
            <output className={styles.victoryFallback}>
              <span>恭喜通关！</span>
              <div className={styles.victoryFallbackActions}>
                <Button variant="primary" size="sm" onClick={handleStartNormalRematch}>
                  {isDaily ? '继续同玩法' : '再来一局'}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => navigateSmooth(ROUTES.home)}>
                  返回
                </Button>
              </div>
            </output>
          }
        >
          <Suspense fallback={null}>
            <VictoryDialogComponent
              open
              variantName={activeVariantMeta.name}
              difficulty={puzzle.difficulty}
              isDaily={isDaily}
              mistakes={mistakes}
              hintsUsed={hintsUsed}
              isBookmarked={isBookmarked}
              onToggleBookmark={handleToggleBookmark}
              onPlayAgain={handleStartNormalRematch}
              onBackHome={() => navigateSmooth(ROUTES.home)}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </>
  );
}
