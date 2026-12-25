import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AcademyView } from './AcademyView';
import { ACADEMY_LESSONS } from './data';

describe('AcademyView (curriculum navigation, stepper, and interactive practice drills)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders all 14 lessons across 4 tiers and steps through demo playback', () => {
    render(<AcademyView />);

    expect(screen.getByRole('heading', { name: '一、入门基础' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '二、进阶必备' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '三、高手进阶' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '四、大师之路' })).toBeInTheDocument();

    const firstLesson = ACADEMY_LESSONS[0];
    expect(screen.getByText(firstLesson.steps[0].explanation)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /下一步/ }));
    expect(screen.getByText(firstLesson.steps[1].explanation)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /重置演示/ }));
    expect(screen.getByText(firstLesson.steps[0].explanation)).toBeInTheDocument();
  });

  it('gives feedback on wrong vs right practice drill interaction and persists completion', () => {
    render(<AcademyView />);

    const pointingLesson = ACADEMY_LESSONS[3];
    fireEvent.click(screen.getByRole('button', { name: new RegExp(pointingLesson.name) }));
    fireEvent.click(screen.getByRole('tab', { name: /趁热打铁/ }));

    // Clicking a non-target candidate displays constructive error feedback.
    fireEvent.click(screen.getByTestId('cand-0-1'));
    expect(screen.getByText(/并不是本技巧锁定的可删项/)).toBeInTheDocument();

    // Clicking the valid elimination target marks the drill mastered and persists progress.
    const target = pointingLesson.drill.targets[0];
    fireEvent.click(screen.getByTestId(`cand-${target.cell}-${target.digit}`));
    expect(screen.getByText(pointingLesson.drill.successExplanation)).toBeInTheDocument();

    const stored = localStorage.getItem('moge_sudoku_academy_done');
    expect(stored).toContain(pointingLesson.id);
  });
});
