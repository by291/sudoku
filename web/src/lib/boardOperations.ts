/**
 * Pure 81-cell Sudoku board domain operations shared by `usePlayStore` and tests.
 *
 * Lives in `lib/` alongside `conflicts.ts` so stores and features share deterministic grid
 * rules without upward dependencies from `stores/` into `features/`.
 */

import { computeCandidateMasks, getPeerCells } from '@/lib/conflicts';
import type { Puzzle } from '@/lib/types';

/** Allocates a fresh 81-cell zero-filled board or pencil-note bitmask array. */
export function createEmptyGrid(): number[] {
  return Array.from({ length: 81 }, () => 0);
}

/** Returns the index of the first empty (`0`) cell, falling back to `0` if full. */
export function findFirstEmptyCell(values: readonly number[]): number {
  const idx = values.findIndex((v) => v === 0);

  return idx >= 0 ? idx : 0;
}

/** Returns true strictly when every cell matches the puzzle's unique solution. */
export function isBoardSolved(puzzle: Puzzle, values: readonly number[]): boolean {
  for (let i = 0; i < 81; i++) {
    if (values[i] !== puzzle.solution[i]) {
      return false;
    }
  }

  return true;
}

/**
 * Places `digit` into `cell`, clears that cell's pencil marks, and removes `digit`'s bit
 * from all direct exclusion peers under the active variant geometry.
 */
export function placeDigitWithPeerNoteCleanup(
  puzzle: Puzzle,
  values: readonly number[],
  notes: readonly number[],
  cell: number,
  digit: number,
): { values: number[]; notes: number[] } {
  const nextValues = [...values];
  const nextNotes = [...notes];

  nextValues[cell] = digit;
  nextNotes[cell] = 0;

  const bit = 1 << (digit - 1);
  for (const peer of getPeerCells(puzzle, cell)) {
    nextNotes[peer] &= ~bit;
  }

  return { values: nextValues, notes: nextNotes };
}

/** Returns true when at least one empty cell exists and every empty cell has a non-zero note mask. */
export function areAllEmptyCellsNoted(
  values: readonly number[],
  notes: readonly number[],
): boolean {
  let hasEmpty = false;

  for (let i = 0; i < 81; i++) {
    if (values[i] === 0) {
      hasEmpty = true;
      if ((notes[i] ?? 0) === 0) {
        return false;
      }
    }
  }

  return hasEmpty;
}

/**
 * Toggles board-wide legal candidate pencil marks: clears all notes when every empty cell
 * already carries notes, otherwise computes peer-legal candidate masks for all empty cells.
 */
export function computeToggledAllNotes(
  puzzle: Puzzle,
  values: readonly number[],
  notes: readonly number[],
): number[] {
  if (areAllEmptyCellsNoted(values, notes)) {
    return createEmptyGrid();
  }

  return computeCandidateMasks(puzzle, values);
}
