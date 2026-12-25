import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { HomeView } from './HomeView';

describe('HomeView (minimal NineGrid lobby & difficulty picker modal)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders compact Daily Challenge strip, 5 variant cards, and opens DifficultyModal on click', () => {
    const onLaunchPlay = vi.fn();

    render(<HomeView onLaunchPlay={onLaunchPlay} />);

    expect(screen.getByText(/今日挑战/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '经典数独' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '对角线数独' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '杀手数独' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '锯齿数独' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '无马步数独' })).toBeInTheDocument();

    // Clicking Killer card opens the Difficulty Picker modal; picking Hard launches Killer Hard.
    fireEvent.click(screen.getByRole('button', { name: '杀手数独' }));
    expect(screen.getByRole('dialog', { name: /选择杀手数独难度/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /困难/ }));
    expect(onLaunchPlay).toHaveBeenCalledWith({
      variant: 'Killer',
      difficulty: 'Hard',
      seed: undefined,
      resumeSaved: false,
    });
  });
});
