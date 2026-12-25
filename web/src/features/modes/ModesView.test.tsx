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

  it('supports launching a custom numeric seed', async () => {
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

    fireEvent.click(screen.getByRole('button', { name: /种子开局/ }));
    fireEvent.change(screen.getByPlaceholderText(/正整数种子码/), {
      target: { value: '20261225' },
    });
    fireEvent.click(screen.getByRole('button', { name: '开局' }));

    expect(onLaunchPlay).toHaveBeenCalledWith({
      variant: 'Classic',
      difficulty: 'Medium',
      seed: 20261225,
      resumeSaved: false,
    });
  });
});
