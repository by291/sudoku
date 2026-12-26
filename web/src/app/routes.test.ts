/**
 * Unit tests for typed URL search-param builders and parsers driving `#/play` launches.
 */

import { describe, expect, it } from 'vitest';
import type { PlayLaunchIntent } from '@/lib/types';
import { buildPlayRoute, parsePlaySearchParams } from './routes';

describe('Play route search-param serialization and validation', () => {
  it('round-trips normal, resume, seeded, and daily Play launch intents losslessly', () => {
    const cases: PlayLaunchIntent[] = [
      { variant: 'Killer', difficulty: 'Hard', resumeSaved: false },
      { variant: 'Jigsaw', difficulty: 'Medium', resumeSaved: true },
      { variant: 'Classic', difficulty: 'Expert', seed: 9090, resumeSaved: false },
      {
        variant: 'Diagonal',
        difficulty: 'Medium',
        seed: 123456,
        isDaily: true,
        resumeSaved: true,
      },
    ];

    for (const intent of cases) {
      const route = buildPlayRoute(intent);
      expect(route.startsWith('/play?')).toBe(true);

      const search = route.slice('/play'.length);
      expect(parsePlaySearchParams(search)).toEqual({
        variant: intent.variant,
        difficulty: intent.difficulty,
        resumeSaved: Boolean(intent.resumeSaved),
        ...(intent.seed !== undefined ? { seed: intent.seed } : {}),
        ...(intent.isDaily ? { isDaily: true } : {}),
      });
    }
  });

  it('returns null for empty or malformed variant/difficulty query strings', () => {
    expect(parsePlaySearchParams('')).toBeNull();
    expect(parsePlaySearchParams('?')).toBeNull();
    expect(parsePlaySearchParams('?variant=Invalid&difficulty=Easy')).toBeNull();
    expect(parsePlaySearchParams('?variant=Classic&difficulty=Impossible')).toBeNull();
    expect(parsePlaySearchParams('?mode=new')).toBeNull();
  });

  it('strips invalid, non-positive, or unsafe integer seeds while keeping valid variant/difficulty', () => {
    for (const badSeed of ['abc', '0', '-5', '12.5', '999999999999999999']) {
      const parsed = parsePlaySearchParams(
        `?variant=Classic&difficulty=Easy&mode=new&seed=${badSeed}`,
      );

      expect(parsed).toEqual({
        variant: 'Classic',
        difficulty: 'Easy',
        resumeSaved: false,
      });
    }
  });
});
