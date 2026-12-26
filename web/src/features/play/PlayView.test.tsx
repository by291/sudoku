/**
 * End-to-end component tests for `PlayView` powered by `usePlayStore`, `usePlayClockStore`,
 * `usePlayLifecycle`, and URL search-param routing (`buildPlayRoute`).
 */

import { lazy, StrictMode, type ComponentType } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { buildPlayRoute, ROUTES } from '@/app/routes';
import { todayDateString } from '@/lib/date';
import type { Hint, PlayLaunchIntent, Puzzle } from '@/lib/types';
import type { EnginePort } from '@/services/engine';
import {
  usePlayClockStore,
  usePlayStore,
  usePreferencesStore,
  useRecordsStore,
  useSessionStore,
} from '@/stores';
import type { VictoryDialogProps } from './components/VictoryDialog';
import { PlayView } from './PlayView';

function makePuzzle(
  variant: Puzzle['variant'],
  seed: number,
  firstGiven: number,
  difficulty: Puzzle['difficulty'] = 'Easy',
): Puzzle {
  const givens = Array.from({ length: 81 }, () => 0);
  givens[0] = firstGiven;
  const solution = Array.from({ length: 81 }, () => firstGiven);

  return {
    variant,
    difficulty,
    seed,
    givens,
    solution,
    regions: null,
    cages: variant === 'Killer' ? [{ cells: [0], sum: firstGiven }] : [],
    report: {
      tier: difficulty,
      score: 30,
      maxLogicTier: 1,
      requiresSearch: false,
      backtracks: 0,
      searchNodes: 0,
    },
  };
}

function makeEngineStub(overrides: Partial<EnginePort> = {}): EnginePort {
  return {
    warmup: vi.fn(),
    generatePuzzle: vi.fn(),
    getHint: vi.fn(),
    prefetch: vi.fn(),
    cancelPendingGeneration: vi.fn(),
    dispose: vi.fn(),
    ...overrides,
  };
}

function LocationSearchProbe() {
  const location = useLocation();
  return <div data-testid="location-probe">{`${location.pathname}${location.search}`}</div>;
}

function renderPlayRoute(
  initialEntry: string,
  engine: EnginePort,
  opts?: { strictMode?: boolean; victoryDialog?: ComponentType<VictoryDialogProps> },
) {
  const tree = (
    <MemoryRouter initialEntries={[initialEntry]}>
      <LocationSearchProbe />
      <Routes>
        <Route path={ROUTES.home} element={<div>HOME_ROUTE</div>} />
        <Route
          path={ROUTES.play}
          element={<PlayView engine={engine} VictoryDialogComponent={opts?.victoryDialog} />}
        />
      </Routes>
    </MemoryRouter>
  );

  return render(opts?.strictMode ? <StrictMode>{tree}</StrictMode> : tree);
}

describe('PlayView (URL-driven routing, Zustand/zundo store, and lifecycle guards)', () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().reset();
    useRecordsStore.getState().reset();
    useSessionStore.getState().reset();
    usePlayStore.getState().reset();
    usePlayClockStore.getState().reset(0);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('deduplicates React StrictMode double-mount generation and strips query params via replace', async () => {
    const hardPuzzle = makePuzzle('Classic', 701, 5, 'Hard');
    const engine = makeEngineStub({
      generatePuzzle: vi.fn().mockResolvedValue(hardPuzzle),
    });

    const route = buildPlayRoute({
      variant: 'Classic',
      difficulty: 'Hard',
      resumeSaved: false,
    });

    renderPlayRoute(route, engine, { strictMode: true });

    await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('5'));
    expect(engine.generatePuzzle).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('location-probe')).toHaveTextContent(/^\/play$/);
  });

  it('restores a saved Hard session on direct #/play refresh without overwriting it with Classic Easy', async () => {
    const hardPuzzle = makePuzzle('Classic', 808, 6, 'Hard');
    const savedValues = [...hardPuzzle.givens];
    savedValues[2] = 4;

    useSessionStore.getState().saveNormalSession({
      puzzle: hardPuzzle,
      values: savedValues,
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 124,
      mistakes: 1,
      hintsUsed: 0,
    });

    const engine = makeEngineStub();
    renderPlayRoute(ROUTES.play, engine);

    expect(engine.generatePuzzle).not.toHaveBeenCalled();
    expect(screen.getByTestId('cell-0')).toHaveTextContent('6');
    expect(screen.getByTestId('cell-2')).toHaveTextContent('4');
    expect(screen.getByText('02:04')).toBeInTheDocument();
    expect(useRecordsStore.getState().history).toHaveLength(0);
  });

  it('blocks keyboard shortcuts while paused, ignores stale hints, and syncs bookmarks reactively', async () => {
    const classicPuzzle = makePuzzle('Classic', 303, 5);
    let resolveHint!: (h: Hint) => void;

    const engine = makeEngineStub({
      generatePuzzle: vi.fn().mockResolvedValue(classicPuzzle),
      getHint: vi.fn(
        () =>
          new Promise<Hint>((resolve) => {
            resolveHint = resolve;
          }),
      ),
    });

    renderPlayRoute(
      buildPlayRoute({ variant: 'Classic', difficulty: 'Easy', resumeSaved: false }),
      engine,
    );

    await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('5'));

    // Enter digit 3, pause, and verify Cmd+Z does not undo underneath the pause veil.
    fireEvent.click(screen.getByTestId('cell-1'));
    fireEvent.keyDown(document, { key: '3', code: 'Digit3' });
    expect(screen.getByTestId('cell-1')).toHaveTextContent('3');

    fireEvent.click(screen.getByRole('button', { name: '暂停计时' }));
    fireEvent.keyDown(document, { key: 'z', code: 'KeyZ', metaKey: true });
    fireEvent.click(screen.getByRole('button', { name: '继续做题' }));
    expect(screen.getByTestId('cell-1')).toHaveTextContent('3');

    // Request a hint, edit board before reply arrives, then resolve stale hint.
    fireEvent.click(screen.getByRole('button', { name: /提示/ }));
    fireEvent.click(screen.getByTestId('cell-2'));
    fireEvent.keyDown(document, { key: '6', code: 'Digit6' });

    await act(async () => {
      resolveHint({
        detail: {
          kind: 'LogicalPlacement',
          primaryTechnique: 'NakedSingle',
          prerequisiteTechniques: [],
          focusCells: [1],
          targetCell: 1,
          value: 5,
          eliminations: [],
          links: [],
        },
      });
    });

    expect(screen.queryByText(/唯一余数法/)).not.toBeInTheDocument();

    // Direct top-bar actions: seed copy chip, bookmark star, rules popover, and new game.
    expect(screen.getByRole('button', { name: '复制种子码' })).toHaveTextContent('#303');
    expect(screen.getByRole('button', { name: '新开一局' })).toBeInTheDocument();

    // Toggling the header star persists to Zustand and external removals reflect immediately.
    fireEvent.click(screen.getByRole('button', { name: '收藏此题' }));
    expect(screen.getByRole('button', { name: '取消收藏此题' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(useRecordsStore.getState().bookmarks).toHaveLength(1);

    act(() => {
      useRecordsStore
        .getState()
        .removeBookmark({ variant: 'Classic', difficulty: 'Easy', seed: 303 });
    });
    expect(screen.getByRole('button', { name: '收藏此题' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    // Keyboard shortcuts render on the footer, while `?` popover shows variant rules.
    expect(screen.getByLabelText('快捷键提示')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '查看规则说明' }));
    expect(await screen.findByText(/标准 9×9 数独规则/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '查看规则说明' }));
    await waitFor(() => {
      expect(screen.queryByText(/标准 9×9 数独规则/)).not.toBeInTheDocument();
    });

    // Candidate toggle fills empty cells on first click and clears them back off on second click.
    fireEvent.click(screen.getByRole('button', { name: '填入候选数' }));
    expect(screen.getByRole('button', { name: '清空候选数' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('cell-notes-3').textContent?.length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: '清空候选数' }));
    expect(screen.getByRole('button', { name: '填入候选数' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByTestId('cell-notes-3').textContent).toBe('');
  });

  it('does not write localStorage on routine 1-second timer ticks and flushes on pause, pagehide, and unmount', async () => {
    vi.useFakeTimers();
    const classicPuzzle = makePuzzle('Classic', 350, 5);
    const engine = makeEngineStub({
      generatePuzzle: vi.fn().mockResolvedValue(classicPuzzle),
    });

    const { unmount } = renderPlayRoute(
      buildPlayRoute({ variant: 'Classic', difficulty: 'Easy', resumeSaved: false }),
      engine,
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId('cell-0')).toHaveTextContent('5');

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem');
    setItemSpy.mockClear();
    getItemSpy.mockClear();

    // Advance 5 seconds of active gameplay; neither writes nor reads should fire per tick.
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('00:05')).toBeInTheDocument();
    expect(setItemSpy).not.toHaveBeenCalled();
    expect(getItemSpy).not.toHaveBeenCalled();

    // Pausing flushes the exact elapsed time immediately.
    fireEvent.click(screen.getByRole('button', { name: '暂停计时' }));
    expect(useSessionStore.getState().byVariant.Classic?.elapsedSeconds).toBe(5);
    fireEvent.click(screen.getByRole('button', { name: '继续做题' }));

    // Advancing 3 more seconds then dispatching `pagehide` flushes elapsed time (8s).
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    fireEvent(window, new Event('pagehide'));
    expect(useSessionStore.getState().byVariant.Classic?.elapsedSeconds).toBe(8);

    // Navigating away (unmounting PlayView) pauses the clock and flushes the latest elapsed time (10s).
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    unmount();
    expect(useSessionStore.getState().byVariant.Classic?.elapsedSeconds).toBe(10);
  });

  it('shows 继续同玩法 after winning a Daily Challenge and archives any existing normal save on click', async () => {
    const normalClassic = makePuzzle('Classic', 100, 3);
    const normalValues = [...normalClassic.givens];
    normalValues[2] = 7;

    useSessionStore.getState().saveNormalSession({
      puzzle: normalClassic,
      values: normalValues,
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 55,
      mistakes: 0,
      hintsUsed: 0,
    });

    const dailyClassic = makePuzzle('Classic', 515, 5);
    dailyClassic.givens = [...dailyClassic.solution];
    dailyClassic.givens[80] = 0;

    const freshNormal = makePuzzle('Classic', 516, 9);
    const engine = makeEngineStub({
      generatePuzzle: vi
        .fn()
        .mockResolvedValueOnce(dailyClassic)
        .mockResolvedValueOnce(freshNormal),
    });

    const dailyIntent: PlayLaunchIntent = {
      variant: 'Classic',
      difficulty: 'Easy',
      seed: 515,
      isDaily: true,
      resumeSaved: true,
    };

    renderPlayRoute(buildPlayRoute(dailyIntent), engine);

    await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('5'));
    fireEvent.click(screen.getByTestId('cell-80'));
    fireEvent.keyDown(document, { key: '5', code: 'Digit5' });

    await screen.findByRole('dialog', { name: /通关/ });
    const continueBtn = screen.getByRole('button', { name: '继续同玩法' });
    fireEvent.click(continueBtn);

    await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('9'));
    expect(useRecordsStore.getState().history[0]).toMatchObject({
      variant: 'Classic',
      difficulty: 'Easy',
      seed: 100,
      outcome: 'abandoned',
    });
  });

  it('formats structured logical hints in Chinese and renders elimination & chain overlays on the board', async () => {
    const classicPuzzle = makePuzzle('Classic', 404, 5, 'Hard');
    const engine = makeEngineStub({
      generatePuzzle: vi.fn().mockResolvedValue(classicPuzzle),
      getHint: vi.fn().mockResolvedValue({
        detail: {
          kind: 'LogicalPlacement',
          primaryTechnique: 'NakedSingle',
          prerequisiteTechniques: ['XYWing'],
          focusCells: [10, 12, 28, 30],
          targetCell: 30,
          value: 5,
          eliminations: [{ cell: 20, digit: 3 }],
          links: [{ fromCell: 10, fromDigit: 2, toCell: 12, toDigit: 2, strong: false }],
        },
      } satisfies Hint),
    });

    renderPlayRoute(
      buildPlayRoute({ variant: 'Classic', difficulty: 'Hard', resumeSaved: false }),
      engine,
    );

    await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('5'));

    fireEvent.click(screen.getByRole('button', { name: /提示/ }));

    expect(
      await screen.findByText(/先结合「XY-Wing 翼型排除」删去 1 处候选数/),
    ).toBeInTheDocument();
    expect(screen.getByTestId('cand-20-3')).toHaveAttribute('data-tone', 'eliminate');
    expect(screen.getByTestId('academy-link-0')).toBeInTheDocument();

    // Clicking Hint a second time dismisses the active hint HUD without re-invoking the engine.
    fireEvent.click(screen.getByRole('button', { name: '提示' }));
    expect(screen.queryByText(/先结合「XY-Wing 翼型排除」删去 1 处候选数/)).not.toBeInTheDocument();
    expect(engine.getHint).toHaveBeenCalledTimes(1);
  });

  it('navigates cleanly back to Home from the VictoryDialog and closes the dialog on unmount', async () => {
    const almostSolved = makePuzzle('Classic', 505, 5);
    almostSolved.givens = [...almostSolved.solution];
    almostSolved.givens[80] = 0;

    const engine = makeEngineStub({
      generatePuzzle: vi.fn().mockResolvedValue(almostSolved),
    });

    renderPlayRoute(
      buildPlayRoute({ variant: 'Classic', difficulty: 'Easy', resumeSaved: false }),
      engine,
    );

    await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('5'));

    fireEvent.click(screen.getByTestId('cell-80'));
    fireEvent.keyDown(document, { key: '5', code: 'Digit5' });

    expect(await screen.findByRole('dialog', { name: /通关/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '返回' }));
    expect(await screen.findByText('HOME_ROUTE')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /通关/ })).not.toBeInTheDocument();
  });

  it('asks for confirmation before discarding an active game on 新开一局', async () => {
    const firstPuzzle = makePuzzle('Classic', 606, 4);
    const secondPuzzle = makePuzzle('Classic', 707, 9);

    const engine = makeEngineStub({
      generatePuzzle: vi
        .fn()
        .mockResolvedValueOnce(firstPuzzle)
        .mockResolvedValueOnce(secondPuzzle),
    });

    renderPlayRoute(
      buildPlayRoute({ variant: 'Classic', difficulty: 'Easy', resumeSaved: false }),
      engine,
    );

    await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('4'));
    expect(engine.generatePuzzle).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '新开一局' }));
    expect(await screen.findByText('放弃当前进度，新开一局？')).toBeInTheDocument();
    expect(engine.generatePuzzle).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => {
      expect(screen.queryByText('放弃当前进度，新开一局？')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('cell-0')).toHaveTextContent('4');

    fireEvent.click(screen.getByTestId('cell-1'));
    fireEvent.keyDown(document, { key: '3', code: 'Digit3' });
    fireEvent.click(screen.getByRole('button', { name: '新开一局' }));
    fireEvent.click(await screen.findByRole('button', { name: '确定' }));

    await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('9'));
    expect(engine.generatePuzzle).toHaveBeenCalledTimes(2);
    expect(useRecordsStore.getState().history[0]).toMatchObject({
      variant: 'Classic',
      difficulty: 'Easy',
      seed: 606,
      outcome: 'abandoned',
    });
  });

  it('resumes an in-progress Daily Challenge instead of regenerating it and hides 新开一局', async () => {
    const dailyPuzzle = makePuzzle('Classic', 9090, 7);
    const savedValues = [...dailyPuzzle.givens];
    savedValues[1] = 2;

    useSessionStore.getState().saveDailySession(todayDateString(), {
      puzzle: dailyPuzzle,
      values: savedValues,
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 45,
      mistakes: 1,
      hintsUsed: 0,
    });

    const engine = makeEngineStub();

    renderPlayRoute(
      buildPlayRoute({
        variant: 'Classic',
        difficulty: 'Easy',
        seed: 9090,
        isDaily: true,
        resumeSaved: true,
      }),
      engine,
    );

    expect(engine.generatePuzzle).not.toHaveBeenCalled();
    expect(screen.getByTestId('cell-0')).toHaveTextContent('7');
    expect(screen.getByTestId('cell-1')).toHaveTextContent('2');
    expect(screen.getByText('今日挑战')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '新开一局' })).not.toBeInTheDocument();
  });

  it('recovers with an inline victory fallback instead of crashing if the lazy VictoryDialog chunk fails to load', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const BrokenLazyVictory = lazy(() => Promise.reject(new Error('offline chunk failure')));

    const almostSolved = makePuzzle('Classic', 818, 5);
    almostSolved.givens = [...almostSolved.solution];
    almostSolved.givens[80] = 0;

    const freshNext = makePuzzle('Classic', 819, 9);
    const engine = makeEngineStub({
      generatePuzzle: vi.fn().mockResolvedValueOnce(almostSolved).mockResolvedValueOnce(freshNext),
    });

    try {
      renderPlayRoute(
        buildPlayRoute({ variant: 'Classic', difficulty: 'Easy', resumeSaved: false }),
        engine,
        { victoryDialog: BrokenLazyVictory },
      );

      await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('5'));
      fireEvent.click(screen.getByTestId('cell-80'));
      fireEvent.keyDown(document, { key: '5', code: 'Digit5' });

      // Instead of unmounting the app, PlayView renders an inline recovery bar with rematch & home actions.
      const fallback = await screen.findByRole('status');
      expect(fallback).toHaveTextContent(/恭喜通关/);

      fireEvent.click(screen.getByRole('button', { name: '再来一局' }));
      await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('9'));
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});
