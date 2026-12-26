import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { fireEvent, render, screen } from '@testing-library/react';
import { parsePlaySearchParams, ROUTES } from '@/app/routes';
import { computeDailySeed, getDailyFeaturedVariant } from '@/lib/dailySeed';
import { todayDateString } from '@/lib/date';
import { usePreferencesStore, useRecordsStore, useSessionStore } from '@/stores';
import { HomeView } from './HomeView';

function PlayTargetProbe() {
  const location = useLocation();
  return <div data-testid="play-target">{location.search}</div>;
}

function renderHomeWithRouter() {
  return render(
    <MemoryRouter initialEntries={[ROUTES.home]}>
      <Routes>
        <Route path={ROUTES.home} element={<HomeView />} />
        <Route path={ROUTES.modes} element={<div>MODES_ROUTE</div>} />
        <Route path={ROUTES.play} element={<PlayTargetProbe />} />
        <Route path={ROUTES.academy} element={<div>ACADEMY_ROUTE</div>} />
        <Route path={ROUTES.archive} element={<div>ARCHIVE_ROUTE</div>} />
        <Route path={ROUTES.records} element={<div>RECORDS_ROUTE</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('HomeView (full-screen main menu & 2D-rotated board)', () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().reset();
    useRecordsStore.getState().reset();
    useSessionStore.getState().reset();
  });

  it('shows Start Game on fresh launch and routes cleanly to Modes, Daily, Academy, Archive, and Records', () => {
    useRecordsStore
      .getState()
      .toggleBookmark({ variant: 'Classic', difficulty: 'Hard', seed: 777 });

    const r1 = renderHomeWithRouter();
    expect(screen.getByRole('heading', { name: 'NineGrid' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /今日挑战/ }));
    const dailyIntent = parsePlaySearchParams(screen.getByTestId('play-target').textContent ?? '');
    expect(dailyIntent).toMatchObject({ isDaily: true, resumeSaved: true });
    r1.unmount();

    const r2 = renderHomeWithRouter();
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    expect(screen.getByText('MODES_ROUTE')).toBeInTheDocument();
    r2.unmount();

    const r3 = renderHomeWithRouter();
    fireEvent.click(screen.getByRole('button', { name: /对局档案.*1 收藏/ }));
    expect(screen.getByText('ARCHIVE_ROUTE')).toBeInTheDocument();
    r3.unmount();

    const r4 = renderHomeWithRouter();
    fireEvent.click(screen.getByRole('button', { name: /技巧学院/ }));
    expect(screen.getByText('ACADEMY_ROUTE')).toBeInTheDocument();
    r4.unmount();

    renderHomeWithRouter();
    fireEvent.click(screen.getByRole('button', { name: /我的纪录/ }));
    expect(screen.getByText('RECORDS_ROUTE')).toBeInTheDocument();
  });

  it('surfaces Resume Game + New Game when an unfinished saved session exists', () => {
    useSessionStore.getState().saveNormalSession({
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
    });

    const r1 = renderHomeWithRouter();
    fireEvent.click(screen.getByRole('button', { name: /继续游戏/ }));
    expect(parsePlaySearchParams(screen.getByTestId('play-target').textContent ?? '')).toEqual({
      variant: 'Killer',
      difficulty: 'Medium',
      resumeSaved: true,
    });
    r1.unmount();

    renderHomeWithRouter();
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

    useSessionStore.getState().saveDailySession(today, {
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
    });

    const expectedDailyIntent = {
      variant: dailyFeature.variant.kind,
      difficulty: dailyFeature.difficulty,
      seed: dailySeed,
      isDaily: true,
      resumeSaved: true,
    };

    const r1 = renderHomeWithRouter();
    expect(screen.getByRole('button', { name: /继续游戏/ })).toHaveTextContent(/今日挑战/);
    fireEvent.click(screen.getByRole('button', { name: /继续游戏/ }));
    expect(parsePlaySearchParams(screen.getByTestId('play-target').textContent ?? '')).toEqual(
      expectedDailyIntent,
    );
    r1.unmount();

    const r2 = renderHomeWithRouter();
    fireEvent.click(screen.getByRole('button', { name: /今日挑战.*进行中/ }));
    expect(parsePlaySearchParams(screen.getByTestId('play-target').textContent ?? '')).toEqual(
      expectedDailyIntent,
    );
    r2.unmount();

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
