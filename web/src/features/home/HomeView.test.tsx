import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { HomeView } from './HomeView';

describe('HomeView (NineGrid lobby & difficulty picker modal)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders Daily Challenge, 5 variant cards, and opens DifficultyModal on variant click', () => {
    const onLaunchPlay = vi.fn();
    const onOpenAcademy = vi.fn();

    render(<HomeView onLaunchPlay={onLaunchPlay} onOpenAcademy={onOpenAcademy} />);

    expect(screen.getByText(/今日挑战/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /经典数独/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /杀手数独/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /锯齿数独/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /无马步数独/ })).toBeInTheDocument();

    // Clicking Killer card opens the Difficulty Picker modal; picking Hard launches Killer Hard.
    fireEvent.click(screen.getByRole('button', { name: /杀手数独/ }));
    expect(screen.getByRole('dialog', { name: /选择杀手数独难度/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /困难/ }));
    expect(onLaunchPlay).toHaveBeenCalledWith({
      variant: 'Killer',
      difficulty: 'Hard',
      seed: undefined,
      resumeSaved: false,
    });

    // Clicking the Academy banner navigates into the Academy hub.
    fireEvent.click(screen.getByRole('button', { name: /进入技巧学院/ }));
    expect(onOpenAcademy).toHaveBeenCalledTimes(1);
  });
});
