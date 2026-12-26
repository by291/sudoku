/**
 * Concurrency, input-guard, and modal tests for the Zen `PlayView`.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { EngineClient } from '@/services/engine';
import type { Hint, Puzzle } from '@/lib/types';
import { isPuzzleBookmarked, loadRecentMatches, saveGameSession } from './model/storage';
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
      max_logic_tier: 1,
      requires_search: false,
      backtracks: 0,
      search_nodes: 0,
    },
  };
}

describe('PlayView (zen screen concurrency, input guards, and game menu)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('cancels stale in-flight generation when switching back to a restored saved session', async () => {
    const classicPuzzle = makePuzzle('Classic', 101, 5);
    const killerPuzzle = makePuzzle('Killer', 202, 8);

    saveGameSession({
      version: 1,
      puzzle: classicPuzzle,
      values: [...classicPuzzle.givens],
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 12,
      mistakes: 0,
      hintsUsed: 0,
      isDaily: false,
    });

    let resolveSlowKiller!: (p: Puzzle) => void;
    const cancelSpy = vi.fn();
    const engine = {
      generatePuzzle: vi.fn(
        () =>
          new Promise<Puzzle>((resolve) => {
            resolveSlowKiller = resolve;
          }),
      ),
      getHint: vi.fn(),
      solvePuzzle: vi.fn(),
      prefetch: vi.fn(),
      cancelPendingGeneration: cancelSpy,
      dispose: vi.fn(),
    } as unknown as EngineClient;

    const { rerender } = render(
      <PlayView
        launchIntent={{ variant: 'Killer', difficulty: 'Easy', resumeSaved: false }}
        launchNonce={1}
        isActive
        onBackHome={vi.fn()}
        engine={engine}
      />,
    );

    // Immediately switch launchIntent back to saved Classic session while Killer is still generating.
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

    // Late resolution of superseded Killer generation must not overwrite Classic.
    await act(async () => {
      resolveSlowKiller(killerPuzzle);
    });

    expect(screen.getByTestId('cell-0')).toHaveTextContent('5');
  });

  it('blocks keyboard shortcuts while paused, ignores stale hints, and exposes direct header actions', async () => {
    const classicPuzzle = makePuzzle('Classic', 303, 5);
    let resolveHint!: (h: Hint) => void;

    const engine = {
      generatePuzzle: vi.fn().mockResolvedValue(classicPuzzle),
      getHint: vi.fn(
        () =>
          new Promise<Hint>((resolve) => {
            resolveHint = resolve;
          }),
      ),
      solvePuzzle: vi.fn(),
      prefetch: vi.fn(),
      cancelPendingGeneration: vi.fn(),
      dispose: vi.fn(),
    } as unknown as EngineClient;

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
          primary_technique: 'NakedSingle',
          prerequisite_techniques: [],
          focus_cells: [1],
          target_cell: 1,
          value: 5,
          eliminations: [],
          links: [],
        },
      });
    });

    expect(screen.queryByText(/唯一余数法/)).not.toBeInTheDocument();

    // Direct icon-only top-bar actions after Pause: seed copy chip, bookmark star, rules popover, and new game.
    expect(screen.getByRole('button', { name: '复制种子码' })).toHaveTextContent('#303');
    expect(screen.getByRole('button', { name: '新开一局' })).toBeInTheDocument();

    // Toggling the header star persists the puzzle into bookmarks immediately.
    const starBtn = screen.getByRole('button', { name: '收藏此题' });
    fireEvent.click(starBtn);
    expect(screen.getByRole('button', { name: '取消收藏此题' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(isPuzzleBookmarked('Classic', 'Easy', 303)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '取消收藏此题' }));
    expect(isPuzzleBookmarked('Classic', 'Easy', 303)).toBe(false);

    // Keyboard shortcuts render directly on the page footer, while `?` popover shows variant rules.
    expect(screen.getByLabelText('快捷键提示')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '查看规则说明' }));
    expect(await screen.findByText(/标准 9×9 数独规则/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '查看规则说明' }));
    await waitFor(() => {
      expect(screen.queryByText(/标准 9×9 数独规则/)).not.toBeInTheDocument();
    });

    // Candidate toggle fills empty cells on first click and clears them back off on second click.
    const fillBtn = screen.getByRole('button', { name: '填入候选数' });
    fireEvent.click(fillBtn);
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

  it('formats structured logical hints in Chinese and renders elimination & chain overlays on the board', async () => {
    const classicPuzzle = makePuzzle('Classic', 404, 5);
    const engine = {
      generatePuzzle: vi.fn().mockResolvedValue(classicPuzzle),
      getHint: vi.fn().mockResolvedValue({
        detail: {
          kind: 'LogicalPlacement',
          primary_technique: 'NakedSingle',
          prerequisite_techniques: ['XYWing'],
          focus_cells: [10, 12, 28, 30],
          target_cell: 30,
          value: 5,
          eliminations: [{ cell: 20, digit: 3 }],
          links: [{ from_cell: 10, from_digit: 2, to_cell: 12, to_digit: 2, strong: false }],
        },
      } satisfies Hint),
      solvePuzzle: vi.fn(),
      prefetch: vi.fn(),
      cancelPendingGeneration: vi.fn(),
      dispose: vi.fn(),
    } as unknown as EngineClient;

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
    const engine = {
      generatePuzzle: vi.fn().mockResolvedValue(almostSolved),
      getHint: vi.fn(),
      solvePuzzle: vi.fn(),
      prefetch: vi.fn(),
      cancelPendingGeneration: vi.fn(),
      dispose: vi.fn(),
    } as unknown as EngineClient;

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

    // Fill the final empty cell to trigger the portaled Victory modal.
    fireEvent.click(screen.getByTestId('cell-80'));
    fireEvent.keyDown(document, { key: '5', code: 'Digit5' });

    expect(await screen.findByRole('dialog', { name: /通关/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '返回' }));
    expect(onBackHome).toHaveBeenCalledTimes(1);

    // Simulate App keeping PlayView mounted while switching routes (`isActive = false`).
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

    const engine = {
      generatePuzzle: vi
        .fn()
        .mockResolvedValueOnce(firstPuzzle)
        .mockResolvedValueOnce(secondPuzzle),
      getHint: vi.fn(),
      solvePuzzle: vi.fn(),
      prefetch: vi.fn(),
      cancelPendingGeneration: vi.fn(),
      dispose: vi.fn(),
    } as unknown as EngineClient;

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

    // Clicking 新开一局 during an active game opens the anchored confirmation popover instead of wiping the board.
    fireEvent.click(screen.getByRole('button', { name: '新开一局' }));
    expect(await screen.findByText('放弃当前进度，新开一局？')).toBeInTheDocument();
    expect(engine.generatePuzzle).toHaveBeenCalledTimes(1);

    // Cancelling closes the popover and keeps the current puzzle untouched.
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => {
      expect(screen.queryByText('放弃当前进度，新开一局？')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('cell-0')).toHaveTextContent('4');

    // Confirming after entering a digit logs the abandoned run and starts a fresh puzzle.
    fireEvent.click(screen.getByTestId('cell-1'));
    fireEvent.keyDown(document, { key: '3', code: 'Digit3' });
    fireEvent.click(screen.getByRole('button', { name: '新开一局' }));
    fireEvent.click(await screen.findByRole('button', { name: '确定' }));

    await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('9'));
    expect(engine.generatePuzzle).toHaveBeenCalledTimes(2);
    expect(loadRecentMatches()[0]).toMatchObject({
      variant: 'Classic',
      difficulty: 'Easy',
      seed: 606,
      outcome: 'abandoned',
    });
    await waitFor(() => {
      expect(screen.queryByText('放弃当前进度，新开一局？')).not.toBeInTheDocument();
    });
  });

  it('resumes an in-progress Daily Challenge instead of regenerating it and hides 新开一局', async () => {
    const dailyPuzzle = makePuzzle('Classic', 9090, 7);
    const savedValues = [...dailyPuzzle.givens];
    savedValues[1] = 2;

    saveGameSession({
      version: 1,
      puzzle: dailyPuzzle,
      values: savedValues,
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 45,
      mistakes: 1,
      hintsUsed: 0,
      isDaily: true,
    });

    const engine = {
      generatePuzzle: vi.fn(),
      getHint: vi.fn(),
      solvePuzzle: vi.fn(),
      prefetch: vi.fn(),
      cancelPendingGeneration: vi.fn(),
      dispose: vi.fn(),
    } as unknown as EngineClient;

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
});
