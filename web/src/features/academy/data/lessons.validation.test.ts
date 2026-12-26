/**
 * Automated mathematical correctness and cross-platform parity verification for all
 * 23 Techniques Academy lessons (46 board snapshots).
 *
 * Synchronously initializes the compiled `wasm-bindgen` module in Node (`initSync`) and proves:
 * 1. Exact curriculum structure (23 lessons across [3, 5, 4, 2, 9] tiers) and 1:1 `ACADEMY_CATALOG` parity;
 * 2. Every lesson explicitly declares `variant` and `showAllCandidates` (no implicit fallbacks);
 * 3. Every demo and drill board has strictly one unique 9×9 solution (`solutionCount === 1`)
 *    under its true `(variant, regions, cages)` geometry;
 * 4. Every placement target equals the true unique solution digit, and every elimination target
 *    is a legal candidate that NEVER removes the true solution digit;
 * 5. `shared/academy/lessons.json` matches `ACADEMY_LESSONS` verbatim for Android parity.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeCandidateMasks } from '@/lib/conflicts';
import { initSync, solvePuzzle } from '@/services/engine/pkg/sudoku_wasm';
import { ACADEMY_CATALOG, ACADEMY_LESSON_COUNT, LESSON_IDS } from './catalog';
import { ACADEMY_LESSONS } from './index';
import { parseBoardString } from './types';

describe('Techniques Academy mathematical validation (real wasm-bindgen Rust solver)', () => {
  it('validates all 23 lessons, catalog parity, explicit flags, and 46 boards against sudoku_wasm_bg.wasm', () => {
    expect(ACADEMY_LESSONS.length).toBe(ACADEMY_LESSON_COUNT);
    expect(LESSON_IDS).toEqual(ACADEMY_LESSONS.map((lesson) => lesson.id));
    expect(ACADEMY_CATALOG).toEqual(
      ACADEMY_LESSONS.map(({ id, order, tier, variant, name, englishName }) => ({
        id,
        order,
        tier,
        variant,
        name,
        englishName,
      })),
    );

    const tierCounts = {
      beginner: ACADEMY_LESSONS.filter((l) => l.tier === 'beginner').length,
      intermediate: ACADEMY_LESSONS.filter((l) => l.tier === 'intermediate').length,
      advanced: ACADEMY_LESSONS.filter((l) => l.tier === 'advanced').length,
      master: ACADEMY_LESSONS.filter((l) => l.tier === 'master').length,
      variant: ACADEMY_LESSONS.filter((l) => l.tier === 'variant').length,
    };

    expect(tierCounts).toEqual({
      beginner: 3,
      intermediate: 5,
      advanced: 4,
      master: 2,
      variant: 9,
    });

    const wasmPath = path.resolve(process.cwd(), 'src/services/engine/pkg/sudoku_wasm_bg.wasm');
    initSync({ module: fs.readFileSync(wasmPath) });

    for (const lesson of ACADEMY_LESSONS) {
      expect(lesson.steps.length).toBeGreaterThanOrEqual(3);
      expect(lesson.steps.length).toBeLessThanOrEqual(5);
      expect(lesson.coreIdea.trim().length).toBeGreaterThan(0);
      expect(lesson.whenToUse.trim().length).toBeGreaterThan(0);
      expect(lesson.mnemonic.trim().length).toBeGreaterThan(0);
      expect(typeof lesson.showAllCandidates).toBe('boolean');

      // Classic curriculum defaults must be explicit so Web and Android never drift apart.
      if (lesson.tier === 'beginner') {
        expect(lesson.variant).toBe('Classic');
        expect(lesson.showAllCandidates).toBe(false);
      } else if (
        lesson.tier === 'intermediate' ||
        lesson.tier === 'advanced' ||
        lesson.tier === 'master'
      ) {
        expect(lesson.variant).toBe('Classic');
        expect(lesson.showAllCandidates).toBe(true);
      }

      // 1. Validate demo board uniqueness and every playback step's placements/eliminations.
      const demoRegions = lesson.demoRegions ?? null;
      const demoCages = lesson.demoCages ?? [];
      const demoBoard = parseBoardString(lesson.demoBoard);
      const demoSolve = solvePuzzle({
        variant: lesson.variant,
        board: demoBoard,
        regions: demoRegions ? [...demoRegions] : null,
        cages: demoCages.map((c) => ({ cells: [...c.cells], sum: c.sum })),
      });

      expect(demoSolve.solutionCount, `Lesson ${lesson.id} demo board must be unique`).toBe(1);
      const demoSol = demoSolve.solution!;
      const demoCands = computeCandidateMasks(
        { variant: lesson.variant, regions: demoRegions, cages: demoCages },
        demoBoard,
        lesson.demoCandidateOverrides,
      );

      for (const [stepIdx, step] of lesson.steps.entries()) {
        if (step.placement) {
          const { cell, digit } = step.placement;
          expect(demoBoard[cell]).toBe(0);
          expect(digit, `Lesson ${lesson.id} step ${stepIdx} placement mismatch`).toBe(
            demoSol[cell],
          );
        }

        if (step.eliminations) {
          for (const { cell, digit } of step.eliminations) {
            expect(demoBoard[cell]).toBe(0);
            expect(demoCands[cell] & (1 << (digit - 1))).not.toBe(0);
            expect(
              digit,
              `Lesson ${lesson.id} step ${stepIdx} must never eliminate true solution`,
            ).not.toBe(demoSol[cell]);
          }
        }
      }

      // 2. Validate interactive practice drill board uniqueness and answer targets.
      const drillRegions = lesson.drill.regions ?? null;
      const drillCages = lesson.drill.cages ?? [];
      const drillBoard = parseBoardString(lesson.drill.board);
      const drillSolve = solvePuzzle({
        variant: lesson.variant,
        board: drillBoard,
        regions: drillRegions ? [...drillRegions] : null,
        cages: drillCages.map((c) => ({ cells: [...c.cells], sum: c.sum })),
      });

      expect(drillSolve.solutionCount, `Lesson ${lesson.id} drill board must be unique`).toBe(1);
      const drillSol = drillSolve.solution!;
      const drillCands = computeCandidateMasks(
        { variant: lesson.variant, regions: drillRegions, cages: drillCages },
        drillBoard,
        lesson.drill.candidateOverrides,
      );
      expect(lesson.drill.targets.length).toBeGreaterThan(0);

      for (const target of lesson.drill.targets) {
        expect(drillBoard[target.cell]).toBe(0);
        expect(drillCands[target.cell] & (1 << (target.digit - 1))).not.toBe(0);

        if (lesson.drill.mode === 'place') {
          expect(target.digit).toBe(drillSol[target.cell]);
        } else {
          expect(target.digit).not.toBe(drillSol[target.cell]);
        }
      }
    }
  });

  it('keeps shared/academy/lessons.json synchronized verbatim with ACADEMY_LESSONS for Android parity', () => {
    const sharedPath = path.resolve(process.cwd(), '../shared/academy/lessons.json');
    expect(fs.existsSync(sharedPath), 'Run `pnpm export:academy` to generate shared JSON').toBe(
      true,
    );

    const parsed = JSON.parse(fs.readFileSync(sharedPath, 'utf8'));
    expect(parsed).toEqual(ACADEMY_LESSONS);
  });
});
