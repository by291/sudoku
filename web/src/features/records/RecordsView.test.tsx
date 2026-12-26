import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { todayDateString } from '@/lib/date';
import { usePreferencesStore, useRecordsStore } from '@/stores';
import { RecordsView } from './RecordsView';

describe('RecordsView (visual rings, daily stamps, and conquest tiles)', () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().reset();
    useRecordsStore.getState().reset();
  });

  it('renders visual stats and conquest tiles reactively from Zustand stores', () => {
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

    const onOpenAcademy = vi.fn();
    render(<RecordsView onBackHome={vi.fn()} onOpenAcademy={onOpenAcademy} />);

    expect(screen.getByRole('heading', { name: '我的纪录' })).toBeInTheDocument();
    expect(screen.getByLabelText('经典数独 入门 最佳 03:18')).toBeInTheDocument();
    expect(screen.getByLabelText('杀手数独 进阶 最佳 09:34')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /技巧掌握/ }));
    expect(onOpenAcademy).toHaveBeenCalledTimes(1);
  });
});
