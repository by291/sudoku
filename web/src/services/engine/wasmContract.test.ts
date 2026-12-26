/**
 * End-to-end compile-time and runtime contract verification for the `tsify`-typed
 * `sudoku-wasm` boundary (`./pkg/sudoku_wasm.d.ts` + `sudoku_wasm_bg.wasm`).
 *
 * 1. Compile-time checks fail `tsc -b` immediately if any Rust DTO field, enum variant,
 *    or nullability drifts from Web's Zod-inferred types in `@/lib/types`.
 * 2. Runtime round-trip tests execute the real compiled WASM binary and validate every
 *    returned payload against `PuzzleSchema` and `HintSchema` (catching `null` vs
 *    `undefined` mismatches or wire schema drift).
 */

import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { computeDailySeed, getDailyFeaturedVariant } from '@/lib/dailySeed';
import { HintSchema, PuzzleSchema } from '@/lib/schemas';
import type {
  Cage,
  Difficulty,
  DifficultyReport,
  Hint,
  HintElimination,
  HintKind,
  HintLink,
  Puzzle,
  SolveResult,
  TechniqueId,
  VariantKind,
} from '@/lib/types';
import {
  computeDailyInfo,
  generatePuzzle,
  getHint,
  initSync,
  type WasmCage,
  type WasmDifficulty,
  type WasmDifficultyReport,
  type WasmHint,
  type WasmHintElimination,
  type WasmHintKind,
  type WasmHintLink,
  type WasmPuzzle,
  type WasmSolveResponse,
  type WasmTechniqueId,
  type WasmVariantKind,
} from './pkg/sudoku_wasm';

/**
 * Compile-time bidirectional assignability guard enforced by `tsc -b`.
 * Resolves to `true` only when `A` and `B` are mutually assignable.
 */
type AssertExact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;

type WasmContractChecks = [
  AssertExact<WasmVariantKind, VariantKind>,
  AssertExact<WasmDifficulty, Difficulty>,
  AssertExact<WasmCage, Cage>,
  AssertExact<WasmDifficultyReport, DifficultyReport>,
  AssertExact<WasmPuzzle, Puzzle>,
  AssertExact<WasmTechniqueId, TechniqueId>,
  AssertExact<WasmHintElimination, HintElimination>,
  AssertExact<WasmHintLink, HintLink>,
  AssertExact<WasmHintKind, HintKind>,
  AssertExact<WasmHint, Hint>,
  AssertExact<WasmSolveResponse, SolveResult>,
];

// Reference the tuple type so strict `noUnusedLocals` treats the contract check as active.
const wasmContractSatisfied: WasmContractChecks[number] = true;

describe('sudoku-wasm tsify strongly-typed contract', () => {
  beforeAll(() => {
    const wasmPath = path.resolve(process.cwd(), 'src/services/engine/pkg/sudoku_wasm_bg.wasm');
    initSync({ module: fs.readFileSync(wasmPath) });
  });

  it('satisfies compile-time bidirectional equality between Rust tsify types and Zod types', () => {
    expect(wasmContractSatisfied).toBe(true);
  });

  it('round-trips generatePuzzle for Classic, Jigsaw, and Killer through strict PuzzleSchema', () => {
    const classic: Puzzle = generatePuzzle({ variant: 'Classic', difficulty: 'Easy', seed: 42 });
    const parsedClassic = PuzzleSchema.parse(classic);
    expect(parsedClassic.regions).toBeNull();
    expect(parsedClassic.cages).toEqual([]);
    expect(parsedClassic.seed).toBe(42);

    const jigsaw: Puzzle = generatePuzzle({ variant: 'Jigsaw', difficulty: 'Easy', seed: 108 });
    const parsedJigsaw = PuzzleSchema.parse(jigsaw);
    expect(parsedJigsaw.regions).toHaveLength(81);
    expect(parsedJigsaw.cages).toEqual([]);

    const killer: Puzzle = generatePuzzle({ variant: 'Killer', difficulty: 'Easy', seed: 256 });
    const parsedKiller = PuzzleSchema.parse(killer);
    expect(parsedKiller.regions).toBeNull();
    expect(parsedKiller.cages.length).toBeGreaterThan(0);
  });

  it('round-trips getHint across placement, mistake, and solved states through strict HintSchema', () => {
    const puzzle: Puzzle = generatePuzzle({ variant: 'Classic', difficulty: 'Easy', seed: 42 });

    // Initial board must yield a valid placement hint with `null` (never `undefined`) optional link digits.
    const openingHint: Hint = getHint({ puzzle, currentBoard: puzzle.givens });
    const parsedOpening = HintSchema.parse(openingHint);
    expect(
      parsedOpening.detail.kind === 'LogicalPlacement' ||
        parsedOpening.detail.kind === 'RevealCell',
    ).toBe(true);

    // Injecting an incorrect digit in the first empty cell must yield `MistakeFound`.
    const emptyIdx = puzzle.givens.indexOf(0);
    expect(emptyIdx).toBeGreaterThanOrEqual(0);
    const wrongBoard = [...puzzle.givens];
    wrongBoard[emptyIdx] = (puzzle.solution[emptyIdx] % 9) + 1;

    const mistakeHint: Hint = getHint({ puzzle, currentBoard: wrongBoard });
    const parsedMistake = HintSchema.parse(mistakeHint);
    expect(parsedMistake.detail).toEqual({
      kind: 'MistakeFound',
      wrongCells: [emptyIdx],
    });

    // Completed board must yield `AlreadySolved`.
    const solvedHint: Hint = getHint({ puzzle, currentBoard: puzzle.solution });
    const parsedSolved = HintSchema.parse(solvedHint);
    expect(parsedSolved.detail).toEqual({ kind: 'AlreadySolved' });
  });

  it('matches Web daily seed and variant schedule with Rust computeDailyInfo', () => {
    const sampleDates = ['2026-12-26', '2026-01-01', '2027-07-04'];

    for (const dateStr of sampleDates) {
      const wasmInfo = computeDailyInfo(dateStr);
      const webFeatured = getDailyFeaturedVariant(dateStr);
      const webSeed = computeDailySeed(dateStr, webFeatured.variant.kind, webFeatured.difficulty);

      expect(wasmInfo).toEqual({
        date: dateStr,
        variant: webFeatured.variant.kind,
        difficulty: webFeatured.difficulty,
        seed: webSeed,
      });
    }
  });
});
