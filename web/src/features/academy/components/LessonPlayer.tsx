/**
 * Interactive step-by-step lesson walkthrough player (`LessonPlayer`).
 *
 * Supports all 5 Sudoku variants (passing immutable variant geometry straight into `SudokuBoard`
 * and `computeCandidateMasks`) and uses `@ark-ui/react/collapsible` for reference notes.
 */

import { useMemo, useState } from 'react';
import { Collapsible } from '@ark-ui/react/collapsible';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { computeCandidateMasks } from '@/lib/conflicts';
import type { Cage } from '@/lib/types';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { SudokuBoard, type BoardOverlaySpec } from '@/ui/SudokuBoard';
import { parseBoardString, type TechniqueLesson } from '../data/types';
import styles from '../AcademyView.module.css';

const EMPTY_CAGES: readonly Cage[] = [];

interface LessonPlayerProps {
  lesson: TechniqueLesson;
}

export function LessonPlayer({ lesson }: LessonPlayerProps) {
  const [stepIdx, setStepIdx] = useState(0);

  const variant = lesson.variant;
  const regions = lesson.demoRegions ?? null;
  const cages = lesson.demoCages ?? EMPTY_CAGES;

  // Pass immutable `regions`/`cages` references directly so `conflicts.ts` WeakMap caches hit.
  const { baseBoard, baseNotes } = useMemo(() => {
    const parsed = parseBoardString(lesson.demoBoard);
    const masks = computeCandidateMasks(
      { variant, regions, cages },
      parsed,
      lesson.demoCandidateOverrides,
    );

    return { baseBoard: parsed, baseNotes: masks };
  }, [variant, regions, cages, lesson.demoBoard, lesson.demoCandidateOverrides]);

  const step = lesson.steps[stepIdx] ?? lesson.steps[0];

  const displayValues = [...baseBoard];
  if (step.placement) {
    displayValues[step.placement.cell] = step.placement.digit;
  }

  const overlay: BoardOverlaySpec = {
    highlightCells: step.highlightCells,
    highlightCandidates: step.highlightCandidates,
    links: step.links,
  };

  const displayNotes = (() => {
    if (lesson.showAllCandidates) {
      return baseNotes;
    }

    const empty = Array.from({ length: 81 }, () => 0);
    if (step.highlightCandidates) {
      for (const hc of step.highlightCandidates) {
        empty[hc.cell] |= 1 << (hc.digit - 1);
      }
    }
    return empty;
  })();

  const hasLinks = Boolean(step.links && step.links.length > 0);

  return (
    <div className={styles.workspace}>
      <SudokuBoard
        variant={variant}
        givens={baseBoard}
        values={displayValues}
        notes={displayNotes}
        regions={regions}
        cages={cages}
        selectedCell={null}
        overlay={overlay}
      />

      <div className={styles.stepPanel}>
        <div className={styles.stepMeta}>
          <div className={styles.stepDots}>
            {lesson.steps.map((_, idx) => (
              <button
                key={idx}
                type="button"
                className={`${styles.stepDot} ${idx === stepIdx ? styles.stepDotActive : ''}`}
                aria-label={`第 ${idx + 1} 步`}
                onClick={() => setStepIdx(idx)}
              />
            ))}
            <span className={styles.stepCounter}>
              {stepIdx + 1} / {lesson.steps.length}
            </span>
          </div>

          {hasLinks && <span className={styles.legend}>── 强链 · - - 弱链</span>}
        </div>

        <h3 className={styles.stepTitle}>{step.title}</h3>

        <div className={styles.stepCaption}>{step.explanation}</div>

        <div className={styles.stepperControls}>
          <Button
            variant="secondary"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
          >
            <ChevronLeft size={15} />
            上一步
          </Button>

          <Button
            variant="primary"
            disabled={stepIdx >= lesson.steps.length - 1}
            onClick={() => setStepIdx((i) => Math.min(lesson.steps.length - 1, i + 1))}
          >
            下一步
            <ChevronRight size={15} />
          </Button>

          <IconButton
            shape="square"
            size="md"
            tone="neutral"
            aria-label="重置演示"
            title="重置演示"
            onClick={() => setStepIdx(0)}
          >
            <RotateCcw size={14} />
          </IconButton>
        </div>

        <Collapsible.Root className={styles.notesCollapsible}>
          <Collapsible.Trigger className={styles.notesTrigger}>
            <ChevronRight size={13} className={styles.notesChevron} />
            要点与口诀
          </Collapsible.Trigger>
          <Collapsible.Content className={styles.notesBody}>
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
          </Collapsible.Content>
        </Collapsible.Root>
      </div>
    </div>
  );
}
