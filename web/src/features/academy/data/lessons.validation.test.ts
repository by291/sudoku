/**
 * Automated mathematical correctness verification for all 23 Academy lessons (46 board snapshots).
 *
 * Synchronously initializes the compiled `wasm-bindgen` module in Node (`initSync`) and proves:
 * 1. Exact curriculum structure (23 lessons across [3, 5, 4, 2, 9] tiers);
 * 2. Every demo and drill board has strictly one unique 9×9 solution (`solutionCount === 1`)
 *    under its true `(variant, regions, cages)` geometry;
 * 3. Every placement target equals the true unique solution digit;
 * 4. Every elimination target is a legal candidate and NEVER eliminates the true solution digit.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { initSync, solvePuzzle } from '@/services/engine/pkg/sudoku_wasm';
import { ACADEMY_LESSON_COUNT } from '@/lib/constants';
import type { SolveResult } from '@/lib/types';
import { ACADEMY_LESSONS } from './index';
import { computeLessonCandidateMasks, parseBoardString } from './types';

describe('Techniques Academy mathematical validation (real wasm-bindgen Rust solver)', () => {
  it('validates all 23 lessons, 5 tier counts, and all 46 demo/drill boards against sudoku_wasm_bg.wasm', () => {
    expect(ACADEMY_LESSONS.length).toBe(ACADEMY_LESSON_COUNT);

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

      // 1. Validate demo board uniqueness and every playback step's placements/eliminations.
      const variant = lesson.variant ?? 'Classic';
      const demoRegions = lesson.demoRegions ? [...lesson.demoRegions] : null;
      const demoCages = lesson.demoCages
        ? lesson.demoCages.map((c) => ({ cells: [...c.cells], sum: c.sum }))
        : [];
      const demoBoard = parseBoardString(lesson.demoBoard);
      const demoSolve = solvePuzzle({
        variant,
        board: demoBoard,
        regions: demoRegions,
        cages: demoCages,
      }) as SolveResult;

      expect(demoSolve.solutionCount, `Lesson ${lesson.id} demo board must be unique`).toBe(1);
      const demoSol = demoSolve.solution!;
      const demoCands = computeLessonCandidateMasks(
        { variant, regions: demoRegions, cages: demoCages },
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
      const drillRegions = lesson.drill.regions ? [...lesson.drill.regions] : null;
      const drillCages = lesson.drill.cages
        ? lesson.drill.cages.map((c) => ({ cells: [...c.cells], sum: c.sum }))
        : [];
      const drillBoard = parseBoardString(lesson.drill.board);
      const drillSolve = solvePuzzle({
        variant,
        board: drillBoard,
        regions: drillRegions,
        cages: drillCages,
      }) as SolveResult;

      expect(drillSolve.solutionCount, `Lesson ${lesson.id} drill board must be unique`).toBe(1);
      const drillSol = drillSolve.solution!;
      const drillCands = computeLessonCandidateMasks(
        { variant, regions: drillRegions, cages: drillCages },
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

  it('keeps shared/academy/lessons.json synchronized with ACADEMY_LESSONS for Android parity', () => {
    const sharedPath = path.resolve(process.cwd(), '../shared/academy/lessons.json');
    expect(fs.existsSync(sharedPath), 'Run `pnpm export:academy` to generate shared JSON').toBe(
      true,
    );

    const parsed = JSON.parse(fs.readFileSync(sharedPath, 'utf8'));
    const expected = ACADEMY_LESSONS.map((lesson) => ({
      ...lesson,
      variant: lesson.variant ?? 'Classic',
      showAllCandidates: lesson.showAllCandidates ?? false,
    }));

    expect(parsed).toEqual(expected);
  });
});
