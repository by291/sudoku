/**
 * Compact geometric motif icons representing each Sudoku solving technique family
 * on Academy Hub curriculum cards.
 *
 * Uses a compile-time-exhaustive `Record<LessonId, MotifRenderer>` map composed from
 * `CLASSIC_MOTIFS` and `VARIANT_MOTIFS` so adding a new lesson to `LESSON_IDS` without
 * registering its motif fails TypeScript compilation immediately.
 */

import type { LessonId } from '../data/catalog';
import { CLASSIC_MOTIFS, type ClassicLessonId, type MotifRenderer } from './motifs/classicMotifs';
import { VARIANT_MOTIFS, type VariantLessonId } from './motifs/variantMotifs';

// Compile-time exact-key assertion catching both missing canonical IDs and extra/stale motif keys.
type AssertTrue<T extends true> = T;
export type MotifKeysExact = AssertTrue<
  Exclude<ClassicLessonId | VariantLessonId, LessonId> extends never
    ? Exclude<LessonId, ClassicLessonId | VariantLessonId> extends never
      ? true
      : never
    : never
>;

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
