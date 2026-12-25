import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AcademyHubView } from './AcademyHubView';
import { LessonDetailView } from './LessonDetailView';
import { ACADEMY_LESSONS } from './data';

describe('AcademyHubView & LessonDetailView (two-page curriculum map + focused study)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders all 14 lessons across 4 tiers in the Hub and triggers lesson navigation', () => {
    const onSelectLesson = vi.fn();
    render(<AcademyHubView onBackHome={vi.fn()} onSelectLesson={onSelectLesson} />);

    expect(screen.getByRole('heading', { name: '一、入门基础' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '二、进阶必备' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '三、高手进阶' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '四、大师之路' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /XY-Chain/ }));
    expect(onSelectLesson).toHaveBeenCalledWith('xy-chain');
  });

  it('steps through lesson playback, evaluates practice drills, and supports prev/next navigation', () => {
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
    fireEvent.click(screen.getByRole('button', { name: /重置演示/ }));
    expect(screen.getByText(pointingLesson.steps[0].explanation)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /趁热打铁/ }));
    fireEvent.click(screen.getByTestId('cand-0-1'));
    expect(screen.getByText(/并不是本技巧锁定的可删项/)).toBeInTheDocument();

    const target = pointingLesson.drill.targets[0];
    fireEvent.click(screen.getByTestId(`cand-${target.cell}-${target.digit}`));
    expect(screen.getByText(pointingLesson.drill.successExplanation)).toBeInTheDocument();
    expect(localStorage.getItem('moge_sudoku_academy_done')).toContain(pointingLesson.id);

    fireEvent.click(screen.getByRole('button', { name: /下一课：/ }));
    expect(onNavigateLesson).toHaveBeenCalledWith(ACADEMY_LESSONS[4].id);
  });
});
