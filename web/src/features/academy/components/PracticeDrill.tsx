/**
 * Interactive single-step practice drill (`PracticeDrill`) paired with each Academy lesson.
 */

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { SudokuBoard, type BoardOverlaySpec } from '@/shared/components/SudokuBoard';
import {
  computeStandardCandidateMasks,
  parseBoardString,
  type TechniqueLesson,
} from '../data/types';
import styles from '../AcademyView.module.css';

interface PracticeDrillProps {
  lesson: TechniqueLesson;
  completed: boolean;
  onComplete: (lessonId: string) => void;
}

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function PracticeDrill({ lesson, completed, onComplete }: PracticeDrillProps) {
  const { drill } = lesson;
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );

  useEffect(() => {
    setSelectedCell(null);
    setSolved(false);
    setFeedback(null);
  }, [lesson.id]);

  const baseBoard = useMemo(() => parseBoardString(drill.board), [drill.board]);
  const baseNotes = useMemo(
    () => computeStandardCandidateMasks(baseBoard, drill.candidateOverrides),
    [baseBoard, drill.candidateOverrides],
  );

  const displayValues = useMemo(() => {
    const next = [...baseBoard];
    if (solved && drill.mode === 'place') {
      for (const t of drill.targets) {
        next[t.cell] = t.digit;
      }
    }
    return next;
  }, [baseBoard, solved, drill]);

  const overlay: BoardOverlaySpec = useMemo(() => {
    const cands = [...(drill.highlightCandidates ?? [])];
    if (solved) {
      for (const t of drill.targets) {
        cands.push({
          cell: t.cell,
          digit: t.digit,
          tone: drill.mode === 'place' ? 'answer' : 'eliminate',
        });
      }
    }

    return {
      highlightCells: drill.highlightCells,
      highlightCandidates: cands,
      links: drill.links,
    };
  }, [drill, solved]);

  const checkAttempt = (cell: number, digit: number) => {
    if (solved) {
      return;
    }

    const hit = drill.targets.some((t) => t.cell === cell && t.digit === digit);
    if (hit) {
      setSolved(true);
      setFeedback({ kind: 'success', text: drill.successExplanation });
      onComplete(lesson.id);
    } else {
      const r = Math.floor(cell / 9) + 1;
      const c = (cell % 9) + 1;
      setFeedback({
        kind: 'error',
        text:
          drill.mode === 'eliminate'
            ? `R${r}C${c} 的候选数 ${digit} 不是可删项，再顺着高亮结构看看。`
            : `R${r}C${c} 填 ${digit} 不对，再排除看看。`,
      });
    }
  };

  return (
    <div className={styles.workspace}>
      <SudokuBoard
        variant="Classic"
        givens={baseBoard}
        values={displayValues}
        notes={baseNotes}
        selectedCell={selectedCell}
        overlay={overlay}
        interactiveCandidates
        onSelectCell={(cell) => setSelectedCell(cell)}
        onCandidateClick={(cell, digit) => checkAttempt(cell, digit)}
      />

      <div className={styles.stepPanel}>
        <div className={styles.drillStatusRow}>
          <span className="status-pill">
            {drill.mode === 'eliminate' ? '划掉候选数' : '填入唯一解'}
          </span>
          {completed && (
            <span className={styles.drillMastered}>
              <CheckCircle2 size={14} />
              已掌握
            </span>
          )}
        </div>

        <div className={styles.stepCaption}>{drill.prompt}</div>

        {drill.mode === 'place' && !solved && (
          <div className={styles.drillNumpadGrid}>
            {DIGITS.map((d) => (
              <button
                key={d}
                type="button"
                className={styles.drillNumBtn}
                disabled={selectedCell === null}
                onClick={() => {
                  if (selectedCell !== null) {
                    checkAttempt(selectedCell, d);
                  }
                }}
              >
                {d}
              </button>
            ))}
          </div>
        )}

        {feedback && (
          <div
            className={`${styles.drillFeedback} ${
              feedback.kind === 'success' ? styles.drillSuccess : styles.drillError
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              setSolved(false);
              setFeedback(null);
              setSelectedCell(null);
            }}
          >
            <RotateCcw size={14} />
            重来
          </button>
        </div>
      </div>
    </div>
  );
}
