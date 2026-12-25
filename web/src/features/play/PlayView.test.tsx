/**
 * Concurrency & input-guard regression tests for `PlayView`.
 *
 * Pins three real-world race conditions surfaced during whole-branch code review:
 * 1. Switching from an in-flight generation back to a variant with a saved session must cancel
 *    the stale generation so it cannot overwrite the restored board later.
 * 2. Keyboard shortcuts must not mutate the board while loading or paused.
 * 3. Stale in-flight hint responses must be discarded if the player edits the board first.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { EngineClient } from '@/services/engine';
import type { Hint, Puzzle } from '@/shared/types/sudoku';
import { saveGameSession } from './model/storage';
import { PlayView } from './PlayView';

function makePuzzle(variant: Puzzle['variant'], seed: number, firstGiven: number): Puzzle {
  const givens = new Array(81).fill(0);
  givens[0] = firstGiven;
  const solution = new Array(81).fill(firstGiven);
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

describe('PlayView concurrency and input guards', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('cancels stale in-flight generation when switching back to a restored saved session', async () => {
    const classicPuzzle = makePuzzle('Classic', 101, 5);
    const killerPuzzle = makePuzzle('Killer', 202, 8);

    // Pre-populate a saved Classic Easy session in localStorage.
    saveGameSession({
      version: 1,
      puzzle: classicPuzzle,
      values: [...classicPuzzle.givens],
      notes: new Array(81).fill(0),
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

    render(<PlayView isActiveTab engine={engine} />);
    await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('5'));

    // Switch to Killer (starts slow generation), then immediately switch back to Classic (restores saved session).
    fireEvent.click(screen.getByRole('button', { name: /杀手数独/ }));
    fireEvent.click(screen.getByRole('button', { name: /经典数独/ }));

    expect(cancelSpy).toHaveBeenCalled();

    // Even if the superseded Killer promise later resolves, it must NOT overwrite Classic!
    resolveSlowKiller(killerPuzzle);
    await Promise.resolve();
    await Promise.resolve();

    expect(screen.getByTestId('cell-0')).toHaveTextContent('5');
  });

  it('blocks keyboard shortcuts while paused and ignores stale hints after board edits', async () => {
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

    render(<PlayView isActiveTab engine={engine} />);
    await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('5'));

    // Enter a digit into cell 1, pause, then press Cmd+Z: paused board must not undo underneath veil.
    fireEvent.click(screen.getByTestId('cell-1'));
    fireEvent.keyDown(window, { key: '3' });
    expect(screen.getByTestId('cell-1')).toHaveTextContent('3');

    fireEvent.click(screen.getByTitle('暂停计时'));
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    fireEvent.click(screen.getByRole('button', { name: '继续做题' }));
    expect(screen.getByTestId('cell-1')).toHaveTextContent('3');

    // Request a hint, edit the board before the hint returns, then resolve the stale hint.
    fireEvent.click(screen.getByRole('button', { name: /智能提示/ }));
    fireEvent.click(screen.getByTestId('cell-2'));
    fireEvent.keyDown(window, { key: '6' });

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
  });
});
