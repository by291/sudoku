import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { fireEvent, render, screen } from '@testing-library/react';
import { computeDailySeed, getDailyFeaturedVariant } from '@/lib/dailySeed';
import { todayDateString } from '@/lib/date';
import { useAppStore, useRecordsStore, useSessionStore } from '@/stores';
import { HomeView } from './HomeView';

function renderHomeWithRouter(onLaunchPlay = vi.fn()) {
  return {
    onLaunchPlay,
    ...render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<HomeView onLaunchPlay={onLaunchPlay} />} />
          <Route path="/modes" element={<div>MODES_ROUTE</div>} />
          <Route path="/academy" element={<div>ACADEMY_ROUTE</div>} />
          <Route path="/archive" element={<div>ARCHIVE_ROUTE</div>} />
          <Route path="/records" element={<div>RECORDS_ROUTE</div>} />
        </Routes>
      </MemoryRouter>,
    ),
  };
}

describe('HomeView (full-screen main menu & 2D-rotated board)', () => {
  beforeEach(() => {
    localStorage.clear();
    useAppStore.getState().reset();
    useRecordsStore.getState().reset();
    useSessionStore.getState().reset();
  });

  it('shows Start Game on fresh launch and routes cleanly to Modes, Daily, Academy, Archive, and Records', () => {
    useRecordsStore
      .getState()
      .toggleBookmark({ variant: 'Classic', difficulty: 'Hard', seed: 777 });

    const { onLaunchPlay, unmount } = renderHomeWithRouter();
    expect(screen.getByRole('heading', { name: 'NineGrid' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /今日挑战/ }));
    expect(onLaunchPlay).toHaveBeenCalledWith(expect.objectContaining({ isDaily: true }));

    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    expect(screen.getByText('MODES_ROUTE')).toBeInTheDocument();
    unmount();

    const r2 = renderHomeWithRouter();
    fireEvent.click(screen.getByRole('button', { name: /对局档案.*1 收藏/ }));
    expect(screen.getByText('ARCHIVE_ROUTE')).toBeInTheDocument();
    r2.unmount();

    const r3 = renderHomeWithRouter();
    fireEvent.click(screen.getByRole('button', { name: /技巧学院/ }));
    expect(screen.getByText('ACADEMY_ROUTE')).toBeInTheDocument();
    r3.unmount();

    renderHomeWithRouter();
    fireEvent.click(screen.getByRole('button', { name: /我的纪录/ }));
    expect(screen.getByText('RECORDS_ROUTE')).toBeInTheDocument();
  });

  it('surfaces Resume Game + New Game when an unfinished saved session exists', () => {
    useSessionStore.getState().saveSession({
      puzzle: {
        variant: 'Killer',
        difficulty: 'Medium',
        seed: 77,
        givens: Array.from({ length: 81 }, () => 0),
        solution: Array.from({ length: 81 }, () => 1),
        regions: null,
        cages: [{ cells: [0], sum: 1 }],
        report: {
          tier: 'Medium',
          score: 50,
          maxLogicTier: 2,
          requiresSearch: false,
          backtracks: 0,
          searchNodes: 0,
        },
      },
      values: Array.from({ length: 81 }, () => 0),
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 258,
      mistakes: 0,
      hintsUsed: 0,
      isDaily: false,
    });

    const { onLaunchPlay } = renderHomeWithRouter();

    fireEvent.click(screen.getByRole('button', { name: /继续游戏/ }));
    expect(onLaunchPlay).toHaveBeenCalledWith({
      variant: 'Killer',
      difficulty: 'Medium',
      resumeSaved: true,
    });

    fireEvent.click(screen.getByRole('button', { name: /新游戏/ }));
    expect(screen.getByText('MODES_ROUTE')).toBeInTheDocument();
  });

  it('treats an unfinished Daily Challenge as an active game and locks the entry once completed today', () => {
    const today = todayDateString();
    const dailyFeature = getDailyFeaturedVariant(today);
    const dailySeed = computeDailySeed(today, dailyFeature.variant.kind, dailyFeature.difficulty);
    const blankGrid = Array.from({ length: 81 }, () => 0);
    const solvedGrid = Array.from({ length: 81 }, () => 1);
    const regions =
      dailyFeature.variant.kind === 'Jigsaw' ? Array.from({ length: 81 }, (_, i) => i % 9) : null;
    const cages = dailyFeature.variant.kind === 'Killer' ? [{ cells: [0], sum: 1 }] : [];

    useSessionStore.getState().saveSession({
      puzzle: {
        variant: dailyFeature.variant.kind,
        difficulty: dailyFeature.difficulty,
        seed: dailySeed,
        givens: blankGrid,
        solution: solvedGrid,
        regions,
        cages,
        report: {
          tier: dailyFeature.difficulty,
          score: 50,
          maxLogicTier: 2,
          requiresSearch: false,
          backtracks: 0,
          searchNodes: 0,
        },
      },
      values: blankGrid,
      notes: blankGrid,
      elapsedSeconds: 75,
      mistakes: 0,
      hintsUsed: 0,
      isDaily: true,
    });

    const { onLaunchPlay, unmount } = renderHomeWithRouter();

    expect(screen.getByRole('button', { name: /继续游戏/ })).toHaveTextContent(/今日挑战/);
    fireEvent.click(screen.getByRole('button', { name: /继续游戏/ }));
    expect(onLaunchPlay).toHaveBeenLastCalledWith({
      variant: dailyFeature.variant.kind,
      difficulty: dailyFeature.difficulty,
      seed: dailySeed,
      isDaily: true,
      resumeSaved: true,
    });

    const dailyRow = screen.getByRole('button', { name: /今日挑战.*进行中/ });
    fireEvent.click(dailyRow);
    expect(onLaunchPlay).toHaveBeenLastCalledWith({
      variant: dailyFeature.variant.kind,
      difficulty: dailyFeature.difficulty,
      seed: dailySeed,
      isDaily: true,
      resumeSaved: true,
    });

    unmount();

    useRecordsStore
      .getState()
      .recordCompletion(dailyFeature.variant.kind, dailyFeature.difficulty, 120, {
        seed: dailySeed,
        isDaily: true,
        dateStr: today,
      });

    renderHomeWithRouter();
    const completedDailyRow = screen.getByRole('button', { name: /今日挑战.*已完成/ });
    expect(completedDailyRow).toBeDisabled();
  });
});
