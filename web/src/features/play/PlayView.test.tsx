/**
 * Concurrency, input-guard, and modal tests for the Zen `PlayView`.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { EngineClient } from '@/services/engine';
import type { Hint, Puzzle } from '@/shared/types/sudoku';
import { saveGameSession } from './model/storage';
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
    resolveSlowKiller(killerPuzzle);
    await Promise.resolve();
    await Promise.resolve();

    expect(screen.getByTestId('cell-0')).toHaveTextContent('5');
  });

  it('blocks keyboard shortcuts while paused, ignores stale hints, and opens GameMenuModal cleanly', async () => {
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

    resolveHint({
      detail: {
        kind: 'LogicalPlacement',
        primary_technique: 'NakedSingle',
        prerequisite_techniques: [],
        summary: '过期提示',
        focus_cells: [1],
        target_cell: 1,
        value: 5,
      },
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(screen.queryByText(/过期提示/)).not.toBeInTheDocument();

    // Secondary actions (auto-fill candidates, seed input) live cleanly inside the `···` modal.
    expect(screen.queryByPlaceholderText(/输入种子码/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '打开对局菜单' }));
    expect(await screen.findByRole('dialog', { name: '对局菜单' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/输入种子码/)).toBeInTheDocument();
  });
});
