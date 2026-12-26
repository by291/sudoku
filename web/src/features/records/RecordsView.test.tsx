import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { fireEvent, render, screen } from '@testing-library/react';
import { ROUTES } from '@/app/routes';
import { todayDateString } from '@/lib/date';
import { usePreferencesStore, useRecordsStore } from '@/stores';
import { RecordsView } from './RecordsView';

describe('RecordsView (visual rings, daily stamps, and conquest tiles)', () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().reset();
    useRecordsStore.getState().reset();
  });

  it('renders visual stats and conquest tiles reactively and routes directly to Academy', () => {
    const today = todayDateString();
    const records = useRecordsStore.getState();

    records.recordCompletion('Classic', 'Easy', 198, {
      seed: 101,
      mistakes: 0,
      isDaily: true,
      dateStr: today,
    });
    records.recordCompletion('Killer', 'Medium', 574, {
      seed: 202,
      mistakes: 1,
      isDaily: false,
      dateStr: today,
    });

    render(
      <MemoryRouter initialEntries={[ROUTES.records]}>
        <Routes>
          <Route path={ROUTES.home} element={<div>HOME_ROUTE</div>} />
          <Route path={ROUTES.records} element={<RecordsView />} />
          <Route path={ROUTES.academy} element={<div>ACADEMY_ROUTE</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: '我的纪录' })).toBeInTheDocument();
    expect(screen.getByLabelText('经典数独 入门 最佳 03:18')).toBeInTheDocument();
    expect(screen.getByLabelText('杀手数独 进阶 最佳 09:34')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /技巧掌握/ }));
    expect(screen.getByText('ACADEMY_ROUTE')).toBeInTheDocument();
  });
});
