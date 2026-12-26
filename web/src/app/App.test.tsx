import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Puzzle } from '@/lib/types';
import type { EnginePort } from '@/services/engine';
import {
  PREFERENCES_STORE_KEY,
  usePlayClockStore,
  usePlayStore,
  usePreferencesStore,
  useRecordsStore,
  useSessionStore,
} from '@/stores';
import { App } from './App';

const SAMPLE_PUZZLE: Puzzle = {
  variant: 'Classic',
  difficulty: 'Easy',
  seed: 42,
  givens: [
    5, 3, 0, 0, 7, 0, 0, 0, 0, 6, 0, 0, 1, 9, 5, 0, 0, 0, 0, 9, 8, 0, 0, 0, 0, 6, 0, 8, 0, 0, 0, 6,
    0, 0, 0, 3, 4, 0, 0, 8, 0, 3, 0, 0, 1, 7, 0, 0, 0, 2, 0, 0, 0, 6, 0, 6, 0, 0, 0, 0, 2, 8, 0, 0,
    0, 0, 4, 1, 9, 0, 0, 5, 0, 0, 0, 0, 8, 0, 0, 7, 9,
  ],
  solution: [
    5, 3, 4, 6, 7, 8, 9, 1, 2, 6, 7, 2, 1, 9, 5, 3, 4, 8, 1, 9, 8, 3, 4, 2, 5, 6, 7, 8, 5, 9, 7, 6,
    1, 4, 2, 3, 4, 2, 6, 8, 5, 3, 7, 9, 1, 7, 1, 3, 9, 2, 4, 8, 5, 6, 9, 6, 1, 5, 3, 7, 2, 8, 4, 2,
    8, 7, 4, 1, 9, 6, 3, 5, 3, 4, 5, 2, 8, 6, 7, 1, 9,
  ],
  regions: null,
  cages: [],
  report: {
    tier: 'Easy',
    score: 40,
    maxLogicTier: 1,
    requiresSearch: false,
    backtracks: 0,
    searchNodes: 0,
  },
};

function makeStubEngine(): EnginePort {
  return {
    warmup: vi.fn(),
    generatePuzzle: vi.fn().mockResolvedValue(SAMPLE_PUZZLE),
    getHint: vi.fn(),
    prefetch: vi.fn(),
    cancelPendingGeneration: vi.fn(),
    dispose: vi.fn(),
  };
}

describe('NineGrid App 7-screen product flow', () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().reset();
    useRecordsStore.getState().reset();
    useSessionStore.getState().reset();
    usePlayStore.getState().reset();
    usePlayClockStore.getState().reset(0);
    window.location.hash = '#/';
    delete document.documentElement.dataset.theme;
  });

  it('navigates Home -> Modes -> Play (Bookmark) -> Home -> Archive -> Academy -> Records and toggles theme', async () => {
    const engine = makeStubEngine();
    render(<App engine={engine} />);

    // 1. Lands on full-bleed NineGrid Home Main Menu.
    expect(screen.getByRole('heading', { name: 'NineGrid' })).toBeInTheDocument();

    // 2. Open Mode Selector, pick Easy, launch Play, and enter a digit.
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    expect(await screen.findByRole('heading', { name: '新游戏' })).toBeInTheDocument();

    fireEvent.click(screen.getByText('入门'));
    const startEasyBtn = await screen.findByRole('button', { name: /开始 · 入门/ });
    fireEvent.click(startEasyBtn);
    await waitFor(() => expect(screen.getByTestId('cell-0')).toHaveTextContent('5'));

    fireEvent.click(screen.getByTestId('cell-2'));
    fireEvent.click(screen.getByRole('button', { name: /^4/ }));
    expect(screen.getByTestId('cell-2')).toHaveTextContent('4');

    // Star the puzzle from the Play header before returning Home.
    fireEvent.click(screen.getByRole('button', { name: '收藏此题' }));

    // 3. Return to Home and verify Resume Game + New Game + Archive bookmark badge appear.
    fireEvent.click(screen.getByRole('button', { name: /首页/ }));
    expect(await screen.findByRole('button', { name: /继续游戏/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /新游戏/ })).toBeInTheDocument();

    // 4. Open Match Archive, confirm starred seed #42 is listed, then return Home.
    fireEvent.click(screen.getByRole('button', { name: /对局档案.*1 收藏/ }));
    expect(await screen.findByRole('heading', { name: '对局档案' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '取消收藏 #42' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /首页/ }));

    // 5. Open Academy Hub -> enter Lesson 14 (XY-Chain) -> return to Home.
    fireEvent.click(await screen.findByRole('button', { name: /技巧学院/ }));
    expect(await screen.findByRole('heading', { name: '技巧学院' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /XY-Chain/ }));
    expect(await screen.findByRole('heading', { name: /XY-Chain/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /目录/ }));
    expect(await screen.findByRole('heading', { name: '技巧学院' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /首页/ }));

    // 6. Open Personal Records and verify theme toggle persists.
    fireEvent.click(await screen.findByRole('button', { name: /我的纪录/ }));
    expect(await screen.findByRole('heading', { name: '我的纪录' })).toBeInTheDocument();

    const themeButtons = screen.getAllByRole('button', { name: /切换.*主题/ });
    fireEvent.click(themeButtons[themeButtons.length - 1]);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem(PREFERENCES_STORE_KEY)).toContain('"theme":"dark"');
  });
});
