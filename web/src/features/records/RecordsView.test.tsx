import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { recordCompletion } from '@/features/play/model/storage';
import { todayDateString } from '@/features/play/model/dailySeed';
import { RecordsView } from './RecordsView';

describe('RecordsView (visual rings, daily stamps, conquest tiles, and pace bars)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders visual stats, conquest tiles, and recent matches from persisted storage', () => {
    const today = todayDateString();
    recordCompletion('Classic', 'Easy', 198, { mistakes: 0, isDaily: true, dateStr: today });
    recordCompletion('Killer', 'Medium', 574, { mistakes: 1, isDaily: false, dateStr: today });

    const onOpenAcademy = vi.fn();
    render(
      <RecordsView
        theme="light"
        onToggleTheme={vi.fn()}
        onBackHome={vi.fn()}
        onOpenAcademy={onOpenAcademy}
      />,
    );

    expect(screen.getByRole('heading', { name: '我的纪录' })).toBeInTheDocument();
    expect(screen.getByLabelText('经典数独 入门 最佳 03:18')).toBeInTheDocument();
    expect(screen.getByLabelText('杀手数独 进阶 最佳 09:34')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /技巧掌握/ }));
    expect(onOpenAcademy).toHaveBeenCalledTimes(1);
  });
});
