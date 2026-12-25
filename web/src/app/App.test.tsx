import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { EngineClient } from '@/services/engine';
import type { Puzzle } from '@/shared/types/sudoku';
import { App } from './App';

const SAMPLE_PUZZLE: Puzzle = {
  variant: 'Classic',
  difficulty: 'Easy',
  seed: 42,
  givens: [
    5, 3, 0, 0, 7, 0, 0, 0, 0,
    6, 0, 0, 1, 9, 5, 0, 0, 0,
    0, 9, 8, 0, 0, 0, 0, 6, 0,
    8, 0, 0, 0, 6, 0, 0, 0, 3,
    4, 0, 0, 8, 0, 3, 0, 0, 1,
    7, 0, 0, 0, 2, 0, 0, 0, 6,
    0, 6, 0, 0, 0, 0, 2, 8, 0,
    0, 0, 0, 4, 1, 9, 0, 0, 5,
    0, 0, 0, 0, 8, 0, 0, 7, 9,
  ],
  solution: [
    5, 3, 4, 6, 7, 8, 9, 1, 2,
    6, 7, 2, 1, 9, 5, 3, 4, 8,
    1, 9, 8, 3, 4, 2, 5, 6, 7,
    8, 5, 9, 7, 6, 1, 4, 2, 3,
    4, 2, 6, 8, 5, 3, 7, 9, 1,
    7, 1, 3, 9, 2, 4, 8, 5, 6,
    9, 6, 1, 5, 3, 7, 2, 8, 4,
    2, 8, 7, 4, 1, 9, 6, 3, 5,
    3, 4, 5, 2, 8, 6, 7, 1, 9,
  ],
  regions: null,
  cages: [],
  report: {
    tier: 'Easy',
    score: 40,
    max_logic_tier: 1,
    requires_search: false,
    backtracks: 0,
    search_nodes: 0,
  },
};

function makeStubEngine(): EngineClient {
  return {
    generatePuzzle: vi.fn().mockResolvedValue(SAMPLE_PUZZLE),
    getHint: vi.fn(),
    solvePuzzle: vi.fn(),
    prefetch: vi.fn(),
    cancelPendingGeneration: vi.fn(),
    dispose: vi.fn(),
  } as unknown as EngineClient;
}

describe('App shell (Play/Academy tab persistence and theme toggle)', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it('switches between Play and Academy without losing active Play board edits and persists theme', async () => {
    const engine = makeStubEngine();
    render(<App engine={engine} />);

    // Wait for initial puzzle load and enter digit 4 into empty cell 2.
    await waitFor(() => {
      expect(screen.getByTestId('cell-0')).toHaveTextContent('5');
    });

    fireEvent.click(screen.getByTestId('cell-2'));
    fireEvent.click(screen.getByRole('button', { name: /^4/ }));
    expect(screen.getByTestId('cell-2')).toHaveTextContent('4');

    // Navigate to Techniques Academy and verify curriculum mounts.
    fireEvent.click(screen.getByRole('tab', { name: /技巧学院/ }));
    expect(screen.getByRole('heading', { name: '一、入门基础' })).toBeInTheDocument();

    // Return to Play and verify the in-progress digit 4 is still intact.
    fireEvent.click(screen.getByRole('tab', { name: /开始做题/ }));
    expect(screen.getByTestId('cell-2')).toHaveTextContent('4');

    // Toggle theme and verify DOM attribute + localStorage persistence.
    fireEvent.click(screen.getByRole('button', { name: /切换.*主题/ }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('moge_sudoku_theme')).toBe('dark');
  });
});
