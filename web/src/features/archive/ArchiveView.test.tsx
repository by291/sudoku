/**
 * Component tests for the Match Archive (`ArchiveView`) Bookmarks & History screen.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { usePreferencesStore, useRecordsStore } from '@/stores';
import { ArchiveView } from './ArchiveView';

describe('ArchiveView (bookmarks, inline notes, filters, and seed replay)', () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().reset();
    useRecordsStore.getState().reset();
  });

  it('edits bookmark notes inline, launches bookmarked seeds, and removes bookmarks', async () => {
    const records = useRecordsStore.getState();
    records.recordCompletion('Classic', 'Hard', 225, {
      seed: 8888,
      mistakes: 0,
      hintsUsed: 0,
      dateStr: '2026-12-26',
    });
    records.toggleBookmark({ variant: 'Classic', difficulty: 'Hard', seed: 8888 });

    const onLaunchPlay = vi.fn();
    render(<ArchiveView onBackHome={vi.fn()} onLaunchPlay={onLaunchPlay} />);
    await act(async () => {});

    expect(screen.getByRole('heading', { name: '对局档案' })).toBeInTheDocument();
    expect(screen.getByText('#8888')).toBeInTheDocument();
    expect(screen.getByText('最佳 03:45')).toBeInTheDocument();

    // Edit note inline and commit with Enter.
    fireEvent.click(screen.getByRole('button', { name: /添加一句话备注/ }));
    const noteInput = screen.getByLabelText('编辑题目备注');
    fireEvent.change(noteInput, { target: { value: '经典的剑鱼破局' } });
    fireEvent.keyDown(noteInput, { key: 'Enter' });

    expect(screen.getByText('经典的剑鱼破局')).toBeInTheDocument();
    expect(useRecordsStore.getState().bookmarks[0]?.note).toBe('经典的剑鱼破局');

    // Replay bookmarked seed.
    fireEvent.click(screen.getByRole('button', { name: /开始挑战/ }));
    expect(onLaunchPlay).toHaveBeenCalledWith({
      variant: 'Classic',
      difficulty: 'Hard',
      seed: 8888,
      resumeSaved: false,
    });

    // Remove bookmark and verify empty state renders.
    fireEvent.click(screen.getByRole('button', { name: '取消收藏 #8888' }));
    expect(screen.getByText('还没有收藏的题目')).toBeInTheDocument();
  });

  it('filters history by variant and outcome, toggles bookmarks in-place, and replays seeds', async () => {
    const records = useRecordsStore.getState();
    records.recordCompletion('Killer', 'Medium', 410, {
      seed: 2026,
      mistakes: 1,
      hintsUsed: 2,
      isDaily: true,
      dateStr: '2026-12-26',
    });

    const givens: number[] = Array.from({ length: 81 }, (_, i) => (i < 41 ? 1 : 0));
    const progressed = [...givens];
    progressed[41] = 3;
    progressed[42] = 4;

    records.recordAbandonedGame('Classic', 'Expert', {
      seed: 9999,
      seconds: 88,
      mistakes: 0,
      hintsUsed: 0,
      givens,
      values: progressed,
      notes: Array.from({ length: 81 }, () => 0),
      dateStr: '2026-12-26',
    });

    const onLaunchPlay = vi.fn();
    render(<ArchiveView onBackHome={vi.fn()} onLaunchPlay={onLaunchPlay} initialTab="history" />);
    await act(async () => {});

    expect(screen.getByText('#2026')).toBeInTheDocument();
    expect(screen.getByText('#9999')).toBeInTheDocument();
    expect(screen.getByText('未完成 5%')).toBeInTheDocument();

    // Filter to abandoned runs only via Ark UI RadioGroup.
    fireEvent.click(screen.getByText('未完成'));
    await waitFor(() => {
      expect(screen.queryByText('#2026')).not.toBeInTheDocument();
    });
    expect(screen.getByText('#9999')).toBeInTheDocument();

    // Star the abandoned run directly from History and replay it.
    fireEvent.click(screen.getByRole('button', { name: '收藏此题' }));
    expect(useRecordsStore.getState().bookmarks).toHaveLength(1);
    expect(useRecordsStore.getState().bookmarks[0]?.seed).toBe(9999);

    fireEvent.click(screen.getByRole('button', { name: /重玩/ }));
    expect(onLaunchPlay).toHaveBeenCalledWith({
      variant: 'Classic',
      difficulty: 'Expert',
      seed: 9999,
      resumeSaved: false,
    });
  });
});
