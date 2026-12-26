/**
 * Pure reducer managing Play Mode board values, pencil notes, bounded undo/redo history,
 * two-stage smart hints, timer ticks, and victory detection.
 */

import { getPeerCells } from '@/lib/conflicts';
import type { HintKind, Puzzle } from '@/lib/types';

const MAX_HISTORY = 200;

export interface BoardSnapshot {
  values: number[];
  notes: number[];
}

export interface ActiveHint {
  detail: HintKind;
  stage: 'direction' | 'revealed';
}

export interface GameState {
  puzzle: Puzzle | null;
  values: number[];
  notes: number[];
  selectedCell: number | null;
  notesMode: boolean;
  history: BoardSnapshot[];
  future: BoardSnapshot[];
  elapsedSeconds: number;
  paused: boolean;
  status: 'idle' | 'playing' | 'won';
  mistakes: number;
  hintsUsed: number;
  activeHint: ActiveHint | null;
  isDaily: boolean;
}

export type GameAction =
  | { type: 'LOAD_PUZZLE'; puzzle: Puzzle; isDaily?: boolean }
  | {
      type: 'RESTORE_SESSION';
      puzzle: Puzzle;
      values: number[];
      notes: number[];
      elapsedSeconds: number;
      mistakes: number;
      hintsUsed: number;
      isDaily: boolean;
    }
  | { type: 'SELECT_CELL'; cell: number | null }
  | { type: 'INPUT_DIGIT'; digit: number; asNote?: boolean }
  | { type: 'ERASE_CELL' }
  | { type: 'TOGGLE_NOTES_MODE' }
  | { type: 'AUTO_FILL_NOTES' }
  | { type: 'TOGGLE_ALL_NOTES' }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'SET_HINT'; detail: HintKind }
  | { type: 'REVEAL_HINT' }
  | { type: 'CLEAR_HINT' }
  | { type: 'TICK' }
  | { type: 'SET_PAUSED'; paused: boolean };

/** Creates a clean initial Play state before the first puzzle finishes loading. */
export function createInitialGameState(): GameState {
  return {
    puzzle: null,
    values: Array.from({ length: 81 }, () => 0),
    notes: Array.from({ length: 81 }, () => 0),
    selectedCell: null,
    notesMode: false,
    history: [],
    future: [],
    elapsedSeconds: 0,
    paused: false,
    status: 'idle',
    mistakes: 0,
    hintsUsed: 0,
    activeHint: null,
    isDaily: false,
  };
}

function pushHistory(state: GameState): BoardSnapshot[] {
  const snapshot: BoardSnapshot = {
    values: [...state.values],
    notes: [...state.notes],
  };
  const next = [...state.history, snapshot];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

function isSolved(puzzle: Puzzle, values: number[]): boolean {
  for (let i = 0; i < 81; i++) {
    if (values[i] !== puzzle.solution[i]) {
      return false;
    }
  }
  return true;
}

function applyDigitPlacement(
  puzzle: Puzzle,
  values: number[],
  notes: number[],
  cell: number,
  digit: number,
): { nextValues: number[]; nextNotes: number[] } {
  const nextValues = [...values];
  const nextNotes = [...notes];

  nextValues[cell] = digit;
  nextNotes[cell] = 0;

  // Always clear the placed digit from all peer pencil-mark notes across rows, cols, regions, and variant peers.
  const bit = 1 << (digit - 1);
  for (const peer of getPeerCells(puzzle, cell)) {
    nextNotes[peer] &= ~bit;
  }

  return { nextValues, nextNotes };
}

/** Pure state transition function for Play Mode. */
export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'LOAD_PUZZLE': {
      const firstEmpty = action.puzzle.givens.findIndex((v) => v === 0);
      return {
        ...createInitialGameState(),
        puzzle: action.puzzle,
        values: [...action.puzzle.givens],
        notes: Array.from({ length: 81 }, () => 0),
        selectedCell: firstEmpty >= 0 ? firstEmpty : 0,
        status: 'playing',
        isDaily: Boolean(action.isDaily),
      };
    }

    case 'RESTORE_SESSION': {
      const firstEmpty = action.values.findIndex((v) => v === 0);
      return {
        ...createInitialGameState(),
        puzzle: action.puzzle,
        values: [...action.values],
        notes: [...action.notes],
        selectedCell: firstEmpty >= 0 ? firstEmpty : 0,
        elapsedSeconds: action.elapsedSeconds,
        mistakes: action.mistakes,
        hintsUsed: action.hintsUsed,
        status: isSolved(action.puzzle, action.values) ? 'won' : 'playing',
        isDaily: action.isDaily,
      };
    }

    case 'SELECT_CELL':
      return { ...state, selectedCell: action.cell };

    case 'TOGGLE_NOTES_MODE':
      return { ...state, notesMode: !state.notesMode };

    case 'INPUT_DIGIT': {
      if (
        !state.puzzle ||
        state.status !== 'playing' ||
        state.paused ||
        state.selectedCell === null
      ) {
        return state;
      }

      const cell = state.selectedCell;
      if (state.puzzle.givens[cell] !== 0) {
        return state;
      }

      const useNote = action.asNote ?? state.notesMode;
      const bit = 1 << (action.digit - 1);

      if (useNote) {
        if (state.values[cell] !== 0) {
          return state;
        }
        const nextNotes = [...state.notes];
        nextNotes[cell] ^= bit;
        return {
          ...state,
          notes: nextNotes,
          history: pushHistory(state),
          future: [],
        };
      }

      // Pressing the same digit already in the cell toggles it off cleanly.
      if (state.values[cell] === action.digit) {
        const nextValues = [...state.values];
        nextValues[cell] = 0;
        return {
          ...state,
          values: nextValues,
          history: pushHistory(state),
          future: [],
          activeHint: null,
        };
      }

      const { nextValues, nextNotes } = applyDigitPlacement(
        state.puzzle,
        state.values,
        state.notes,
        cell,
        action.digit,
      );

      const isWrong = action.digit !== state.puzzle.solution[cell];
      const won = isSolved(state.puzzle, nextValues);

      return {
        ...state,
        values: nextValues,
        notes: nextNotes,
        history: pushHistory(state),
        future: [],
        mistakes: isWrong ? state.mistakes + 1 : state.mistakes,
        status: won ? 'won' : 'playing',
        activeHint: null,
      };
    }

    case 'ERASE_CELL': {
      if (
        !state.puzzle ||
        state.status !== 'playing' ||
        state.paused ||
        state.selectedCell === null
      ) {
        return state;
      }

      const cell = state.selectedCell;
      if (state.puzzle.givens[cell] !== 0) {
        return state;
      }
      if (state.values[cell] === 0 && state.notes[cell] === 0) {
        return state;
      }

      const nextValues = [...state.values];
      const nextNotes = [...state.notes];
      nextValues[cell] = 0;
      nextNotes[cell] = 0;

      return {
        ...state,
        values: nextValues,
        notes: nextNotes,
        history: pushHistory(state),
        future: [],
        activeHint: null,
      };
    }

    case 'AUTO_FILL_NOTES':
    case 'TOGGLE_ALL_NOTES': {
      if (!state.puzzle || state.status !== 'playing' || state.paused) {
        return state;
      }

      const hasEmpty = state.values.some((v) => v === 0);
      const allEmptyHaveNotes =
        hasEmpty && state.values.every((v, idx) => v !== 0 || state.notes[idx] !== 0);

      // When toggling and every empty cell already carries notes, clear all notes cleanly.
      if (action.type === 'TOGGLE_ALL_NOTES' && allEmptyHaveNotes) {
        return {
          ...state,
          notes: Array.from({ length: 81 }, () => 0),
          history: pushHistory(state),
          future: [],
        };
      }

      const nextNotes = [...state.notes];
      for (let cell = 0; cell < 81; cell++) {
        if (state.values[cell] !== 0) {
          nextNotes[cell] = 0;
          continue;
        }

        let blocked = 0;
        for (const peer of getPeerCells(state.puzzle, cell)) {
          const pv = state.values[peer];
          if (pv !== 0) {
            blocked |= 1 << (pv - 1);
          }
        }
        nextNotes[cell] = 0b1_1111_1111 & ~blocked;
      }

      return {
        ...state,
        notes: nextNotes,
        history: pushHistory(state),
        future: [],
      };
    }

    case 'UNDO': {
      if (state.history.length === 0 || state.status !== 'playing') {
        return state;
      }

      const prev = state.history[state.history.length - 1];
      const currentSnapshot: BoardSnapshot = {
        values: [...state.values],
        notes: [...state.notes],
      };

      return {
        ...state,
        values: prev.values,
        notes: prev.notes,
        history: state.history.slice(0, -1),
        future: [currentSnapshot, ...state.future].slice(0, MAX_HISTORY),
        activeHint: null,
      };
    }

    case 'REDO': {
      if (state.future.length === 0 || state.status !== 'playing') {
        return state;
      }

      const next = state.future[0];
      return {
        ...state,
        values: next.values,
        notes: next.notes,
        history: pushHistory(state),
        future: state.future.slice(1),
        activeHint: null,
      };
    }

    case 'SET_HINT':
      return {
        ...state,
        hintsUsed: state.hintsUsed + 1,
        activeHint: { detail: action.detail, stage: 'direction' },
      };

    case 'REVEAL_HINT': {
      if (!state.puzzle || !state.activeHint) {
        return state;
      }

      const { detail } = state.activeHint;
      if (detail.kind !== 'LogicalPlacement' && detail.kind !== 'RevealCell') {
        return { ...state, activeHint: null };
      }

      const { nextValues, nextNotes } = applyDigitPlacement(
        state.puzzle,
        state.values,
        state.notes,
        detail.target_cell,
        detail.value,
      );
      const won = isSolved(state.puzzle, nextValues);

      return {
        ...state,
        values: nextValues,
        notes: nextNotes,
        selectedCell: detail.target_cell,
        history: pushHistory(state),
        future: [],
        status: won ? 'won' : 'playing',
        activeHint: null,
      };
    }

    case 'CLEAR_HINT':
      return { ...state, activeHint: null };

    case 'TICK':
      if (state.status !== 'playing' || state.paused) {
        return state;
      }
      return { ...state, elapsedSeconds: state.elapsedSeconds + 1 };

    case 'SET_PAUSED':
      return { ...state, paused: action.paused };

    default:
      return state;
  }
}
