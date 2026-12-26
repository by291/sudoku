import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { RECORDS_STORE_KEY, usePreferencesStore, useRecordsStore } from '@/stores';
import { AcademyHubView } from './AcademyHubView';
import { LessonDetailView } from './LessonDetailView';
import { ACADEMY_LESSONS } from './data';

describe('AcademyHubView & LessonDetailView (two-page curriculum map + centered study)', () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().reset();
    useRecordsStore.getState().reset();
  });

  it('renders all 23 lessons across 5 tiers in the Hub and triggers lesson navigation', async () => {
    const onSelectLesson = vi.fn();
    render(<AcademyHubView onBackHome={vi.fn()} onSelectLesson={onSelectLesson} />);

    // Flush Ark UI Tabs' initial Zag.js microtask state sync cleanly inside act.
    await act(async () => {});

    expect(screen.getByRole('heading', { name: '入门基础' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '进阶必备' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '高手进阶' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '大师之路' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '变体专项' })).toBeInTheDocument();

    const motifs = document.querySelectorAll('.lesson-motif-svg g');
    expect(motifs.length).toBe(ACADEMY_LESSONS.length);

    fireEvent.click(screen.getByRole('button', { name: /XY-Chain/ }));
    expect(onSelectLesson).toHaveBeenCalledWith('xy-chain');
  });

  it('renders variant-specific board overlays (Killer cages and Diagonal axes) in LessonDetailView', async () => {
    const { rerender } = render(
      <LessonDetailView
        lessonId="killer-rule-of-45"
        onBackToHub={vi.fn()}
        onNavigateLesson={vi.fn()}
      />,
    );
    await act(async () => {});

    expect(screen.getByText('杀手数独')).toBeInTheDocument();
    expect(screen.getByTestId('killer-cage-0')).toBeInTheDocument();

    rerender(
      <LessonDetailView
        lessonId="diagonal-hidden-single"
        onBackToHub={vi.fn()}
        onNavigateLesson={vi.fn()}
      />,
    );
    await act(async () => {});

    expect(screen.getByText('对角线数独')).toBeInTheDocument();
    expect(screen.getByTestId('diagonal-axes')).toBeInTheDocument();
  });

  it('steps through lesson playback, evaluates practice drills, and supports prev/next navigation', async () => {
    const onNavigateLesson = vi.fn();
    const pointingLesson = ACADEMY_LESSONS[3];

    render(
      <LessonDetailView
        lessonId={pointingLesson.id}
        onBackToHub={vi.fn()}
        onNavigateLesson={onNavigateLesson}
      />,
    );

    expect(screen.getByText(pointingLesson.steps[0].explanation)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /下一步/ }));
    expect(screen.getByText(pointingLesson.steps[1].explanation)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '重置演示' }));
    expect(screen.getByText(pointingLesson.steps[0].explanation)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /练习/ }));
    const wrongCand = await screen.findByTestId('cand-0-1');
    fireEvent.click(wrongCand);
    expect(screen.getByText(/不是可删项/)).toBeInTheDocument();

    const target = pointingLesson.drill.targets[0];
    fireEvent.click(screen.getByTestId(`cand-${target.cell}-${target.digit}`));
    expect(screen.getByText(pointingLesson.drill.successExplanation)).toBeInTheDocument();
    expect(useRecordsStore.getState().completedLessons).toContain(pointingLesson.id);
    expect(localStorage.getItem(RECORDS_STORE_KEY)).toContain(pointingLesson.id);

    fireEvent.click(screen.getByRole('button', { name: ACADEMY_LESSONS[4].name }));
    expect(onNavigateLesson).toHaveBeenCalledWith(ACADEMY_LESSONS[4].id);
  });
});
