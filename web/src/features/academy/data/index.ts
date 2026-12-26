/**
 * Complete ordered Techniques Academy curriculum
 * (23 solver-verified lessons: 3 Beginner, 5 Intermediate, 4 Advanced, 2 Master, 9 Variant).
 */

import { ADVANCED_LESSONS } from './advanced';
import { BEGINNER_LESSONS } from './beginner';
import { INTERMEDIATE_LESSONS } from './intermediate';
import { MASTER_LESSONS } from './master';
import type { TechniqueLesson } from './types';
import { VARIANT_LESSONS } from './variants';

export const ACADEMY_LESSONS: TechniqueLesson[] = [
  ...BEGINNER_LESSONS,
  ...INTERMEDIATE_LESSONS,
  ...ADVANCED_LESSONS,
  ...MASTER_LESSONS,
  ...VARIANT_LESSONS,
];
