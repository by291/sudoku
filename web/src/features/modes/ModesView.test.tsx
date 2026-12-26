import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ModesView } from './ModesView';

describe('ModesView (dedicated 5-variant & difficulty selector)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('switches variants and difficulties and launches Play with the selected configuration', async () => {
    const onLaunchPlay = vi.fn();
    render(
      <ModesView
        theme="light"
        onToggleTheme={vi.fn()}
        onBackHome={vi.fn()}
        onLaunchPlay={onLaunchPlay}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '杀手数独' }));
    fireEvent.click(screen.getByText('困难'));
    const startBtn = await screen.findByRole('button', { name: /开始 · 困难/ });
    fireEvent.click(startBtn);

    expect(onLaunchPlay).toHaveBeenCalledWith({
      variant: 'Killer',
      difficulty: 'Hard',
      resumeSaved: false,
    });
  });

  it('supports inline seed entry unified with the primary start button and Escape cancel', async () => {
    const onLaunchPlay = vi.fn();
    render(
      <ModesView
        theme="light"
        onToggleTheme={vi.fn()}
        onBackHome={vi.fn()}
        onLaunchPlay={onLaunchPlay}
      />,
    );

    // Flush Ark UI RadioGroup's initial Zag.js microtask state sync cleanly inside act.
    await act(async () => {});

    fireEvent.click(screen.getByRole('button', { name: /指定种子/ }));
    const input = screen.getByLabelText('自定义种子码');

    // Non-numeric characters are stripped automatically and reflected on the single primary button.
    fireEvent.change(input, { target: { value: 'abc20261225!' } });
    expect(input).toHaveValue('20261225');

    const startWithSeedBtn = screen.getByRole('button', { name: /开始 · 进阶 · #20261225/ });
    fireEvent.click(startWithSeedBtn);

    expect(onLaunchPlay).toHaveBeenCalledWith({
      variant: 'Classic',
      difficulty: 'Medium',
      seed: 20261225,
      resumeSaved: false,
    });

    // Pressing Escape closes the inline seed bar and clears the seed tag from the primary button.
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByLabelText('自定义种子码')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '开始 · 进阶' })).toBeInTheDocument();
  });
});
