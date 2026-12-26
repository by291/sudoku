/**
 * Compact geometric motif icons representing each Sudoku solving technique family
 * on Academy Hub curriculum cards.
 *
 * Uses a compile-time-exhaustive `Record<LessonId, MotifRenderer>` map composed from
 * `CLASSIC_MOTIFS` and `VARIANT_MOTIFS` so adding a new lesson to `LESSON_IDS` without
 * registering its motif fails TypeScript compilation immediately.
 */

import type { LessonId } from '../data/catalog';
import { CLASSIC_MOTIFS, type MotifRenderer } from './motifs/classicMotifs';
import { VARIANT_MOTIFS } from './motifs/variantMotifs';

const MOTIF_RENDERERS: Record<LessonId, MotifRenderer> = {
  ...CLASSIC_MOTIFS,
  ...VARIANT_MOTIFS,
};

interface TechniqueMotifIconProps {
  lessonId: LessonId;
}

export function TechniqueMotifIcon({ lessonId }: TechniqueMotifIconProps) {
  return (
    <svg
      className="lesson-motif-svg"
      data-motif-id={lessonId}
      viewBox="0 0 52 52"
      width={44}
      height={44}
      aria-hidden="true"
    >
      <rect
        x={3}
        y={3}
        width={46}
        height={46}
        rx={7}
        fill="var(--bg-board)"
        stroke="var(--border-subtle)"
        strokeWidth={1.3}
      />

      {MOTIF_RENDERERS[lessonId]()}
    </svg>
  );
}
