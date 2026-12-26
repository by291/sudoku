import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { parsePlaySearchParams, ROUTES } from '@/app/routes';
import { usePreferencesStore, useRecordsStore, useSessionStore } from '@/stores';
import { ModesView } from './ModesView';

function PlayTargetProbe() {
  const location = useLocation();
  return <div data-testid="play-target">{location.search}</div>;
}

function renderModesWithRouter() {
  return render(
    <MemoryRouter initialEntries={[ROUTES.modes]}>
      <Routes>
        <Route path={ROUTES.home} element={<div>HOME_ROUTE</div>} />
        <Route path={ROUTES.modes} element={<ModesView />} />
        <Route path={ROUTES.play} element={<PlayTargetProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ModesView (dedicated 5-variant & difficulty selector)', () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().reset();
    useRecordsStore.getState().reset();
    useSessionStore.getState().reset();
  });

  it('switches variants and difficulties and routes to Play with the selected URL params', async () => {
    renderModesWithRouter();

    fireEvent.click(screen.getByText('杀手数独'));
    fireEvent.click(screen.getByText('困难'));
    const startBtn = await screen.findByRole('button', { name: /开始 · 困难/ });
    fireEvent.click(startBtn);

    expect(parsePlaySearchParams(screen.getByTestId('play-target').textContent ?? '')).toEqual({
      variant: 'Killer',
      difficulty: 'Hard',
      resumeSaved: false,
    });
  });

  it('supports inline seed entry unified with the primary start button and Escape cancel', async () => {
    const r1 = renderModesWithRouter();

    // Flush Ark UI RadioGroup's initial Zag.js microtask state sync cleanly inside act.
    await act(async () => {});

    fireEvent.click(screen.getByRole('button', { name: /指定种子/ }));
    const input = screen.getByLabelText('自定义种子码');

    fireEvent.change(input, { target: { value: 'abc20261225!' } });
    expect(input).toHaveValue('20261225');

    // Escape cancels inline seed entry cleanly without navigating.
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByLabelText('自定义种子码')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '开始 · 进阶' })).toBeInTheDocument();

    // Re-open seed entry and launch directly with custom seed.
    fireEvent.click(screen.getByRole('button', { name: /指定种子/ }));
    const reopened = screen.getByLabelText('自定义种子码');
    fireEvent.change(reopened, { target: { value: '20261225' } });
    fireEvent.click(screen.getByRole('button', { name: /开始 · 进阶 · #20261225/ }));

    expect(parsePlaySearchParams(screen.getByTestId('play-target').textContent ?? '')).toEqual({
      variant: 'Classic',
      difficulty: 'Medium',
      seed: 20261225,
      resumeSaved: false,
    });
    r1.unmount();
  });
});
