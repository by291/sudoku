import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  computeDailySeed,
  getDailyFeaturedVariant,
  todayDateString,
} from '@/features/play/model/dailySeed';
import { recordCompletion, saveGameSession, toggleBookmark } from '@/features/play/model/storage';
import { HomeView } from './HomeView';

describe('HomeView (full-screen main menu & 2D-rotated board)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('shows Start Game on fresh launch and routes cleanly to Modes, Daily, Academy, Archive, and Records', () => {
    const onLaunchPlay = vi.fn();
    const onOpenModes = vi.fn();
    const onOpenAcademy = vi.fn();
    const onOpenArchive = vi.fn();
    const onOpenRecords = vi.fn();

    toggleBookmark({ variant: 'Classic', difficulty: 'Hard', seed: 777 });

    render(
      <HomeView
        theme="light"
        onToggleTheme={vi.fn()}
        onLaunchPlay={onLaunchPlay}
        onOpenModes={onOpenModes}
        onOpenAcademy={onOpenAcademy}
        onOpenArchive={onOpenArchive}
        onOpenRecords={onOpenRecords}
      />,
    );

    expect(screen.getByRole('heading', { name: 'NineGrid' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    expect(onOpenModes).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /今日挑战/ }));
    expect(onLaunchPlay).toHaveBeenCalledWith(expect.objectContaining({ isDaily: true }));

    fireEvent.click(screen.getByRole('button', { name: /技巧学院/ }));
    expect(onOpenAcademy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /对局档案.*1 收藏/ }));
    expect(onOpenArchive).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /我的纪录/ }));
    expect(onOpenRecords).toHaveBeenCalledTimes(1);
  });

  it('surfaces Resume Game + New Game when an unfinished saved session exists', () => {
    const onLaunchPlay = vi.fn();
    const onOpenModes = vi.fn();

    saveGameSession({
      version: 1,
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
          max_logic_tier: 2,
          requires_search: false,
          backtracks: 0,
          search_nodes: 0,
        },
      },
      values: Array.from({ length: 81 }, () => 0),
      notes: Array.from({ length: 81 }, () => 0),
      elapsedSeconds: 258,
      mistakes: 0,
      hintsUsed: 0,
      isDaily: false,
    });

    render(
      <HomeView
        theme="light"
        onToggleTheme={vi.fn()}
        onLaunchPlay={onLaunchPlay}
        onOpenModes={onOpenModes}
        onOpenAcademy={vi.fn()}
        onOpenArchive={vi.fn()}
        onOpenRecords={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /继续游戏/ }));
    expect(onLaunchPlay).toHaveBeenCalledWith({
      variant: 'Killer',
      difficulty: 'Medium',
      resumeSaved: true,
    });

    fireEvent.click(screen.getByRole('button', { name: /新游戏/ }));
    expect(onOpenModes).toHaveBeenCalledTimes(1);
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

    saveGameSession({
      version: 1,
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
          max_logic_tier: 2,
          requires_search: false,
          backtracks: 0,
          search_nodes: 0,
        },
      },
      values: blankGrid,
      notes: blankGrid,
      elapsedSeconds: 75,
      mistakes: 0,
      hintsUsed: 0,
      isDaily: true,
    });

    const onLaunchPlay = vi.fn();
    const { unmount } = render(
      <HomeView
        theme="light"
        onToggleTheme={vi.fn()}
        onLaunchPlay={onLaunchPlay}
        onOpenModes={vi.fn()}
        onOpenAcademy={vi.fn()}
        onOpenArchive={vi.fn()}
        onOpenRecords={vi.fn()}
      />,
    );

    // Primary Resume CTA surfaces the unfinished Daily Challenge.
    expect(screen.getByRole('button', { name: /继续游戏/ })).toHaveTextContent(/今日挑战/);
    fireEvent.click(screen.getByRole('button', { name: /继续游戏/ }));
    expect(onLaunchPlay).toHaveBeenLastCalledWith({
      variant: dailyFeature.variant.kind,
      difficulty: dailyFeature.difficulty,
      seed: dailySeed,
      isDaily: true,
      resumeSaved: true,
    });

    // Clicking the 今日挑战 menu row also resumes the in-progress Daily Challenge.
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

    // Once today's Daily Challenge is completed, the entry displays 已完成 and is disabled.
    recordCompletion(dailyFeature.variant.kind, dailyFeature.difficulty, 120, {
      isDaily: true,
      dateStr: today,
    });

    render(
      <HomeView
        theme="light"
        onToggleTheme={vi.fn()}
        onLaunchPlay={onLaunchPlay}
        onOpenModes={vi.fn()}
        onOpenAcademy={vi.fn()}
        onOpenArchive={vi.fn()}
        onOpenRecords={vi.fn()}
      />,
    );

    const completedDailyRow = screen.getByRole('button', { name: /今日挑战.*已完成/ });
    expect(completedDailyRow).toBeDisabled();
  });
});
