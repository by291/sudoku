/**
 * Concurrency, input-guard, reactive store sync, and persistence-cadence tests for `PlayView`.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { todayDateString } from '@/lib/date';
import type { Hint, Puzzle } from '@/lib/types';
import type { EnginePort } from '@/services/engine';
import { usePreferencesStore, useRecordsStore, useSessionStore } from '@/stores';
import { PlayView } from './PlayView';

function makePuzzle(variant: Puzzle['variant'], seed: number, firstGiven: number): Puzzle {
  const givens = Array.from({ length: 81 }, () => 0);
  givens[0] = firstGiven;
  const solution = Array.from({ length: 81 }, () => firstGiven);

  return {
    variant,
    difficulty: 'Easy',
    seed,
    givens,
    solution,
    regions: null,
    cages: variant === 'Killer' ? [{ cells: [0], sum: firstGiven }] : [],
    report: {
      tier: 'Easy',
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

describe('PlayView (zen screen concurrency, input guards, and reactive stores)', () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().reset();
    useRecordsStore.getState().reset();
    useSessionStore.getState().reset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('cancels stale in-flight generation when switching back to a restored saved session', async () => {
    const classicPuzzle = makePuzzle('Classic', 101, 5);
    const killerPuzzle = makePuzzle('Killer', 202, 8);

    useSessionStore.getState().saveNormalSession({
      puzzle: classicPuzzle,
      values: [...classicPuzzle.givens],
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 12,
      mistakes: 0,
      hintsUsed: 0,
    });

    let resolveSlowKiller!: (p: Puzzle) => void;
    const cancelSpy = vi.fn();
    const engine = makeEngineStub({
      generatePuzzle: vi.fn(
        () =>
          new Promise<Puzzle>((resolve) => {
            resolveSlowKiller = resolve;
          }),
      ),
      cancelPendingGeneration: cancelSpy,
    });

    const { rerender } = render(
      <PlayView
        launchIntent={{ variant: 'Killer', difficulty: 'Easy', resumeSaved: false }}
        launchNonce={1}
        isActive
        onBackHome={vi.fn()}
        engine={engine}
      />,
    );

    rerender(
      <PlayView
        launchIntent={{ variant: 'Classic', difficulty: 'Easy', resumeSaved: true }}
        launchNonce={2}
        isActive
        onBackHome={vi.fn()}
        engine={engine}
      />,
    );

    expect(cancelSpy).toHaveBeenCalled();
    expect(screen.getByTestId('cell-0')).toHaveTextContent('5');

    await act(async () => {
      resolveSlowKiller(killerPuzzle);
    });

    expect(screen.getByTestId('cell-0')).toHaveTextContent('5');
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

    render(
      <PlayView
        launchIntent={{ variant: 'Classic', difficulty: 'Easy' }}
        launchNonce={1}
        isActive
        onBackHome={vi.fn()}
        engine={engine}
      />,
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
    const starBtn = screen.getByRole('button', { name: '收藏此题' });
    fireEvent.click(starBtn);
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

  it('does not write localStorage on routine 1-second timer ticks and flushes on hide', async () => {
    vi.useFakeTimers();
    const classicPuzzle = makePuzzle('Classic', 350, 5);
    const engine = makeEngineStub({
      generatePuzzle: vi.fn().mockResolvedValue(classicPuzzle),
    });

    const { rerender } = render(
      <PlayView
        launchIntent={{ variant: 'Classic', difficulty: 'Easy' }}
        launchNonce={1}
        isActive
        onBackHome={vi.fn()}
        engine={engine}
      />,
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

    // Navigating away (`isActive -> false`) also flushes the latest elapsed time.
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    rerender(
      <PlayView
        launchIntent={{ variant: 'Classic', difficulty: 'Easy' }}
        launchNonce={1}
        isActive={false}
        onBackHome={vi.fn()}
        engine={engine}
      />,
    );
    expect(useSessionStore.getState().byVariant.Classic?.elapsedSeconds).toBe(10);
  });

  it('records completion again when replaying the same seed inside a kept-alive PlayView', async () => {
    const almostSolved = makePuzzle('Classic', 515, 5);
    almostSolved.givens = [...almostSolved.solution];
    almostSolved.givens[80] = 0;

    const engine = makeEngineStub({
      generatePuzzle: vi.fn().mockResolvedValue(almostSolved),
    });

    const { rerender } = render(
      <PlayView
        launchIntent={{ variant: 'Classic', difficulty: 'Easy', seed: 515, resumeSaved: false }}
        launchNonce={1}
        isActive
        onBackHome={vi.fn()}
        engine={engine}
      />,
    );

    await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('5'));
    fireEvent.click(screen.getByTestId('cell-80'));
    fireEvent.keyDown(document, { key: '5', code: 'Digit5' });
    await screen.findByRole('dialog', { name: /通关/ });
    expect(useRecordsStore.getState().history).toHaveLength(1);

    // Replay the exact same seed via a new launchNonce and win a second time.
    rerender(
      <PlayView
        launchIntent={{ variant: 'Classic', difficulty: 'Easy', seed: 515, resumeSaved: false }}
        launchNonce={2}
        isActive
        onBackHome={vi.fn()}
        engine={engine}
      />,
    );

    await waitFor(() => expect(screen.getByTestId('cell-80')).toHaveTextContent(''));
    fireEvent.click(screen.getByTestId('cell-80'));
    fireEvent.keyDown(document, { key: '5', code: 'Digit5' });
    await screen.findByRole('dialog', { name: /通关/ });
    expect(useRecordsStore.getState().history).toHaveLength(2);
  });

  it('formats structured logical hints in Chinese and renders elimination & chain overlays on the board', async () => {
    const classicPuzzle = makePuzzle('Classic', 404, 5);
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

    render(
      <PlayView
        launchIntent={{ variant: 'Classic', difficulty: 'Hard' }}
        launchNonce={1}
        isActive
        onBackHome={vi.fn()}
        engine={engine}
      />,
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

  it('closes the portaled victory dialog when PlayView becomes inactive after clicking 返回', async () => {
    const almostSolved = makePuzzle('Classic', 505, 5);
    almostSolved.givens = [...almostSolved.solution];
    almostSolved.givens[80] = 0;

    const onBackHome = vi.fn();
    const engine = makeEngineStub({
      generatePuzzle: vi.fn().mockResolvedValue(almostSolved),
    });

    const { rerender } = render(
      <PlayView
        launchIntent={{ variant: 'Classic', difficulty: 'Easy' }}
        launchNonce={1}
        isActive
        onBackHome={onBackHome}
        engine={engine}
      />,
    );

    await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('5'));

    fireEvent.click(screen.getByTestId('cell-80'));
    fireEvent.keyDown(document, { key: '5', code: 'Digit5' });

    expect(await screen.findByRole('dialog', { name: /通关/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '返回' }));
    expect(onBackHome).toHaveBeenCalledTimes(1);

    rerender(
      <PlayView
        launchIntent={{ variant: 'Classic', difficulty: 'Easy' }}
        launchNonce={1}
        isActive={false}
        onBackHome={onBackHome}
        engine={engine}
      />,
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /通关/ })).not.toBeInTheDocument();
    });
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

    render(
      <PlayView
        launchIntent={{ variant: 'Classic', difficulty: 'Easy' }}
        launchNonce={1}
        isActive
        onBackHome={vi.fn()}
        engine={engine}
      />,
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

    render(
      <PlayView
        launchIntent={{
          variant: 'Classic',
          difficulty: 'Easy',
          seed: 9090,
          isDaily: true,
          resumeSaved: true,
        }}
        launchNonce={1}
        isActive
        onBackHome={vi.fn()}
        engine={engine}
      />,
    );

    expect(engine.generatePuzzle).not.toHaveBeenCalled();
    expect(screen.getByTestId('cell-0')).toHaveTextContent('7');
    expect(screen.getByTestId('cell-1')).toHaveTextContent('2');
    expect(screen.getByText('今日挑战')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '新开一局' })).not.toBeInTheDocument();
  });

  it('preserves originating daily date across midnight rollover and ignores mismatched daily variant/seed on restore', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 25, 23, 59, 50)); // 2026-12-25 23:59:50 local

    const yesterdayDaily = makePuzzle('Killer', 7777, 4);
    const todayDaily = makePuzzle('Diagonal', 8888, 9);
    const engine = makeEngineStub({
      generatePuzzle: vi
        .fn()
        .mockResolvedValueOnce(yesterdayDaily)
        .mockResolvedValueOnce(todayDaily),
    });

    const { rerender } = render(
      <PlayView
        launchIntent={{
          variant: 'Killer',
          difficulty: 'Easy',
          seed: 7777,
          isDaily: true,
          resumeSaved: true,
        }}
        launchNonce={1}
        isActive
        onBackHome={vi.fn()}
        engine={engine}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId('cell-0')).toHaveTextContent('4');
    expect(useSessionStore.getState().daily?.date).toBe('2026-12-25');

    // Cross midnight into 2026-12-26 and pause: must keep originating '2026-12-25' date!
    vi.setSystemTime(new Date(2026, 11, 26, 0, 1, 0));
    fireEvent.click(screen.getByRole('button', { name: '暂停计时' }));
    expect(useSessionStore.getState().daily?.date).toBe('2026-12-25');

    // Even if a same-day daily slot holds a different seed/variant, launching today's daily must generate fresh.
    useSessionStore.getState().saveDailySession('2026-12-26', {
      puzzle: yesterdayDaily,
      values: [...yesterdayDaily.givens],
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 10,
      mistakes: 0,
      hintsUsed: 0,
    });

    rerender(
      <PlayView
        launchIntent={{
          variant: 'Diagonal',
          difficulty: 'Easy',
          seed: 8888,
          isDaily: true,
          resumeSaved: true,
        }}
        launchNonce={2}
        isActive
        onBackHome={vi.fn()}
        engine={engine}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(engine.generatePuzzle).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('cell-0')).toHaveTextContent('9');
  });
});
