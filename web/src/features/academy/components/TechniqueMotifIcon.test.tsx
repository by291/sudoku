/**
 * Exhaustive rendering tests for `TechniqueMotifIcon` verifying that every canonical `LessonId`
 * maps to a valid geometric SVG motif group.
 */

import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { LESSON_IDS } from '../data/catalog';
import { TechniqueMotifIcon } from './TechniqueMotifIcon';

describe('TechniqueMotifIcon (exhaustive 23-lesson motif registry)', () => {
  it('renders a non-empty SVG motif group with geometric primitives for every canonical LessonId', () => {
    for (const lessonId of LESSON_IDS) {
      const { container, unmount } = render(<TechniqueMotifIcon lessonId={lessonId} />);

      const svg = container.querySelector('svg.lesson-motif-svg');
      expect(svg, `Missing SVG wrapper for ${lessonId}`).not.toBeNull();
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      expect(svg).toHaveAttribute('data-motif-id', lessonId);

      const group = svg?.querySelector('g');
      expect(group, `Missing <g> motif group for ${lessonId}`).not.toBeNull();
      expect(
        group?.querySelectorAll('rect, circle, line, polyline, path, text').length,
        `Empty SVG motif geometry for ${lessonId}`,
      ).toBeGreaterThan(0);

      unmount();
    }
  });
});
