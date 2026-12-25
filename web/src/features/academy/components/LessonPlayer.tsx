/**
 * Interactive step-by-step lesson walkthrough player (`LessonPlayer`).
 */

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { SudokuBoard, type BoardOverlaySpec } from '@/shared/components/SudokuBoard';
import {
  computeStandardCandidateMasks,
  parseBoardString,
  type TechniqueLesson,
} from '../data/types';

interface LessonPlayerProps {
  lesson: TechniqueLesson;
}

export function LessonPlayer({ lesson }: LessonPlayerProps) {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    setStepIdx(0);
  }, [lesson.id]);

  const baseBoard = useMemo(() => parseBoardString(lesson.demoBoard), [lesson.demoBoard]);
  const baseNotes = useMemo(
    () => computeStandardCandidateMasks(baseBoard, lesson.demoCandidateOverrides),
    [baseBoard, lesson.demoCandidateOverrides],
  );

  const step = lesson.steps[stepIdx] ?? lesson.steps[0];

  const displayValues = useMemo(() => {
    const next = [...baseBoard];
    if (step.placement) {
      next[step.placement.cell] = step.placement.digit;
    }
    return next;
  }, [baseBoard, step]);

  const overlay: BoardOverlaySpec = useMemo(
    () => ({
      highlightCells: step.highlightCells,
      highlightCandidates: step.highlightCandidates,
      links: step.links,
    }),
    [step],
  );

  // Keep beginner demos uncluttered by showing only step-focused candidates; show full candidates from Tier 2+.
  const showAllCandidates = lesson.tier !== 'beginner';
  const displayNotes = useMemo(() => {
    if (showAllCandidates) {
      return baseNotes;
    }

    const empty = new Array(81).fill(0);
    if (step.highlightCandidates) {
      for (const hc of step.highlightCandidates) {
        empty[hc.cell] |= 1 << (hc.digit - 1);
      }
    }
    return empty;
  }, [showAllCandidates, baseNotes, step]);

  const hasLinks = Boolean(step.links && step.links.length > 0);

  return (
    <div className="lesson-workspace">
      <SudokuBoard
        variant="Classic"
        givens={baseBoard}
        values={displayValues}
        notes={displayNotes}
        selectedCell={null}
        overlay={overlay}
      />

      <div className="lesson-step-panel">
        <div className="lesson-step-meta">
          <div className="lesson-step-dots">
            {lesson.steps.map((_, idx) => (
              <button
                key={idx}
                type="button"
                className={`lesson-step-dot ${idx === stepIdx ? 'is-active' : ''}`}
                aria-label={`第 ${idx + 1} 步`}
                onClick={() => setStepIdx(idx)}
              />
            ))}
            <span className="lesson-step-counter">
              {stepIdx + 1} / {lesson.steps.length}
            </span>
          </div>

          {hasLinks && <span className="lesson-legend">── 强链 · - - 弱链</span>}
        </div>

        <h3 className="lesson-step-title">{step.title}</h3>

        <div className="step-caption">{step.explanation}</div>

        <div className="stepper-controls">
          <button
            type="button"
            className="secondary-btn"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
          >
            <ChevronLeft size={15} />
            上一步
          </button>

          <button
            type="button"
            className="primary-btn"
            disabled={stepIdx >= lesson.steps.length - 1}
            onClick={() => setStepIdx((i) => Math.min(lesson.steps.length - 1, i + 1))}
          >
            下一步
            <ChevronRight size={15} />
          </button>

          <button
            type="button"
            className="icon-btn"
            aria-label="重置演示"
            title="重置演示"
            onClick={() => setStepIdx(0)}
          >
            <RotateCcw size={14} />
          </button>
        </div>

        <details className="lesson-notes-inline">
          <summary className="lesson-notes-summary">要点与口诀</summary>
          <div className="lesson-notes-body">
            <div>
              <strong>核心：</strong>
              {lesson.coreIdea}
            </div>
            <div>
              <strong>时机：</strong>
              {lesson.whenToUse}
            </div>
            <div>
              <strong>口诀：</strong>
              {lesson.mnemonic}
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
