/**
 * Unit tests for pure local date utilities (`date.ts`) and display formatters (`format.ts`).
 */

import { describe, expect, it } from 'vitest';
import { formatLocalDate, formatShortDate, recentDateStrings } from './date';
import { formatClock } from './format';

describe('date and clock format utilities', () => {
  it('formats local dates, compact short dates, and ordered trailing date windows', () => {
    const anchor = new Date(2026, 11, 26); // 2026-12-26 local calendar date

    expect(formatLocalDate(anchor)).toBe('2026-12-26');
    expect(formatShortDate('2026-12-26')).toBe('12.26');
    expect(formatShortDate('invalid')).toBe('invalid');
    expect(recentDateStrings(3, anchor)).toEqual(['2026-12-24', '2026-12-25', '2026-12-26']);
  });

  it('formats elapsed seconds as zero-padded MM:SS and clamps negative/fractional values', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(-5)).toBe('00:00');
    expect(formatClock(65.9)).toBe('01:05');
    expect(formatClock(3661)).toBe('61:01');
  });
});
