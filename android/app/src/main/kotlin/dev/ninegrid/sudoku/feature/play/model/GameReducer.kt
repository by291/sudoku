package dev.ninegrid.sudoku.feature.play.model

import dev.ninegrid.sudoku.core.model.BoardGeometry
import dev.ninegrid.sudoku.core.model.HintKind
import dev.ninegrid.sudoku.core.model.Puzzle

/**
 * Pure reducer governing all Zen Play board transitions:
 * - Cell-first and long-press digit-lock rapid entry;
 * - Automatic peer pencil-mark pruning across all 5 variant geometries;
 * - Bounded 200-step undo/redo history;
 * - Two-stage logical hints, mistake counting, and victory detection.
 */
object GameReducer {
    const val MAX_HISTORY = 200

    fun reduce(
        state: GameState,
        action: GameAction
    ): GameState = when (action) {
        is GameAction.LoadPuzzle -> {
            val firstEmpty =
                action.puzzle.givens
                    .indexOfFirst { it == 0 }
                    .let { if (it >= 0) it else 0 }
            GameState(
                puzzle = action.puzzle,
                values = action.puzzle.givens.toList(),
                notes = List(81) { 0 },
                selectedCell = firstEmpty,
                status = GameStatus.Playing,
                isDaily = action.isDaily
            )
        }

        is GameAction.RestoreSession -> {
            val firstEmpty = action.values.indexOfFirst { it == 0 }.let { if (it >= 0) it else 0 }
            val solved = isSolved(action.puzzle, action.values)
            GameState(
                puzzle = action.puzzle,
                values = action.values.toList(),
                notes = action.notes.toList(),
                selectedCell = firstEmpty,
                elapsedSeconds = action.elapsedSeconds.coerceAtLeast(0),
                mistakes = action.mistakes.coerceAtLeast(0),
                hintsUsed = action.hintsUsed.coerceAtLeast(0),
                status = if (solved) GameStatus.Won else GameStatus.Playing,
                isDaily = action.isDaily
            )
        }

        is GameAction.SelectCell -> {
            if (state.selectedCell == action.cell) state else state.copy(selectedCell = action.cell)
        }

        is GameAction.ToggleNotesMode -> {
            state.copy(notesMode = !state.notesMode)
        }

        is GameAction.ToggleDigitLock -> {
            val next = if (action.digit == null || state.lockedDigit == action.digit) null else action.digit
            state.copy(lockedDigit = next)
        }

        is GameAction.TapCellWithLock -> {
            val locked = state.lockedDigit
            val isGiven = state.puzzle?.givens?.getOrNull(action.cell)?.let { it != 0 } ?: false
            val selectedState = if (state.selectedCell == action.cell) state else state.copy(selectedCell = action.cell)
            if (locked == null || isGiven || state.status != GameStatus.Playing || state.paused) {
                selectedState
            } else {
                applyInputDigit(selectedState, digit = locked, asNoteOverride = null)
            }
        }

        is GameAction.InputDigit -> {
            applyInputDigit(state, digit = action.digit, asNoteOverride = action.asNote)
        }

        GameAction.EraseCell -> {
            applyErase(state)
        }

        GameAction.ToggleAllNotes -> {
            applyToggleAllNotes(state)
        }

        GameAction.Undo -> {
            applyUndo(state)
        }

        GameAction.Redo -> {
            applyRedo(state)
        }

        is GameAction.SetHint -> {
            // Do not charge hintsUsed for an already-solved board or a repeated identical hint.
            val shouldCount =
                action.detail !is HintKind.AlreadySolved &&
                    action.detail != state.activeHint
            state.copy(
                hintsUsed = if (shouldCount) state.hintsUsed + 1 else state.hintsUsed,
                activeHint = action.detail
            )
        }

        GameAction.ApplyHint -> {
            applyActiveHint(state)
        }

        GameAction.ClearHint -> {
            state.copy(activeHint = null)
        }

        is GameAction.SetPaused -> {
            state.copy(paused = action.paused)
        }
    }

    private fun applyInputDigit(
        state: GameState,
        digit: Int,
        asNoteOverride: Boolean?
    ): GameState {
        val puzzle = state.puzzle ?: return state
        val cell = state.selectedCell ?: return state
        if (state.status != GameStatus.Playing || state.paused || digit !in 1..9) return state
        if (puzzle.givens[cell] != 0) return state

        val useNote = asNoteOverride ?: state.notesMode
        val bit = 1 shl (digit - 1)

        if (useNote) {
            if (state.values[cell] != 0) return state
            val nextNotes = state.notes.toMutableList()
            nextNotes[cell] = nextNotes[cell] xor bit
            return state.copy(
                notes = nextNotes,
                history = pushHistory(state),
                future = emptyList()
            )
        }

        // Pressing the same digit already placed in the cell toggles it off cleanly.
        if (state.values[cell] == digit) {
            val nextValues = state.values.toMutableList()
            nextValues[cell] = 0
            return state.copy(
                values = nextValues,
                history = pushHistory(state),
                future = emptyList(),
                activeHint = null
            )
        }

        val (nextValues, nextNotes) = placeDigitAndPrunePeers(puzzle, state.values, state.notes, cell, digit)
        val isWrong = digit != puzzle.solution[cell]
        val won = isSolved(puzzle, nextValues)

        return state.copy(
            values = nextValues,
            notes = nextNotes,
            history = pushHistory(state),
            future = emptyList(),
            mistakes = if (isWrong) state.mistakes + 1 else state.mistakes,
            status = if (won) GameStatus.Won else GameStatus.Playing,
            lockedDigit = if (won) null else state.lockedDigit,
            activeHint = null
        )
    }

    private fun applyErase(state: GameState): GameState {
        val puzzle = state.puzzle ?: return state
        val cell = state.selectedCell ?: return state
        if (state.status != GameStatus.Playing || state.paused) return state
        if (puzzle.givens[cell] != 0) return state
        if (state.values[cell] == 0 && state.notes[cell] == 0) return state

        val nextValues = state.values.toMutableList().apply { this[cell] = 0 }
        val nextNotes = state.notes.toMutableList().apply { this[cell] = 0 }

        return state.copy(
            values = nextValues,
            notes = nextNotes,
            history = pushHistory(state),
            future = emptyList(),
            activeHint = null
        )
    }

    private fun applyToggleAllNotes(state: GameState): GameState {
        val puzzle = state.puzzle ?: return state
        if (state.status != GameStatus.Playing || state.paused) return state

        val hasEmpty = state.values.any { it == 0 }
        val allEmptyHaveNotes =
            hasEmpty &&
                state.values.indices.all { idx ->
                    state.values[idx] != 0 || state.notes[idx] != 0
                }

        val nextNotes =
            if (allEmptyHaveNotes) {
                List(81) { 0 }
            } else {
                BoardGeometry.computeCandidateMasks(puzzle, state.values)
            }

        // Avoid pushing a duplicate undo frame or wiping redo history when masks did not change.
        if (nextNotes == state.notes) return state

        return state.copy(
            notes = nextNotes,
            history = pushHistory(state),
            future = emptyList()
        )
    }

    private fun applyUndo(state: GameState): GameState {
        if (state.history.isEmpty() || state.status != GameStatus.Playing || state.paused) return state

        val prev = state.history.last()
        val current = BoardSnapshot(values = state.values, notes = state.notes)
        val nextFuture = (listOf(current) + state.future).take(MAX_HISTORY)

        return state.copy(
            values = prev.values,
            notes = prev.notes,
            history = state.history.dropLast(1),
            future = nextFuture,
            activeHint = null
        )
    }

    private fun applyRedo(state: GameState): GameState {
        if (state.future.isEmpty() || state.status != GameStatus.Playing || state.paused) return state

        val next = state.future.first()
        return state.copy(
            values = next.values,
            notes = next.notes,
            history = pushHistory(state),
            future = state.future.drop(1),
            activeHint = null
        )
    }

    private fun applyActiveHint(state: GameState): GameState {
        val puzzle = state.puzzle ?: return state
        val detail = state.activeHint ?: return state
        if (state.status != GameStatus.Playing || state.paused) return state

        val (targetCell, digit) =
            when (detail) {
                is HintKind.LogicalPlacement -> detail.targetCell to detail.value
                is HintKind.RevealCell -> detail.targetCell to detail.value
                else -> return state.copy(activeHint = null)
            }

        val (nextValues, nextNotes) = placeDigitAndPrunePeers(puzzle, state.values, state.notes, targetCell, digit)
        val won = isSolved(puzzle, nextValues)

        return state.copy(
            values = nextValues,
            notes = nextNotes,
            selectedCell = targetCell,
            history = pushHistory(state),
            future = emptyList(),
            status = if (won) GameStatus.Won else GameStatus.Playing,
            lockedDigit = if (won) null else state.lockedDigit,
            activeHint = null
        )
    }

    private fun placeDigitAndPrunePeers(
        puzzle: Puzzle,
        values: List<Int>,
        notes: List<Int>,
        cell: Int,
        digit: Int
    ): Pair<List<Int>, List<Int>> {
        val nextValues = values.toMutableList()
        val nextNotes = notes.toMutableList()

        nextValues[cell] = digit
        nextNotes[cell] = 0

        // Prune placed digit from every variant-constrained peer cell's pencil notes.
        val bit = 1 shl (digit - 1)
        for (peer in BoardGeometry.getPeerCells(puzzle, cell)) {
            nextNotes[peer] = nextNotes[peer] and bit.inv()
        }

        return nextValues to nextNotes
    }

    private fun pushHistory(state: GameState): List<BoardSnapshot> {
        val snapshot = BoardSnapshot(values = state.values, notes = state.notes)
        val combined = state.history + snapshot
        return if (combined.size > MAX_HISTORY) {
            combined.takeLast(MAX_HISTORY)
        } else {
            combined
        }
    }

    private fun isSolved(
        puzzle: Puzzle,
        values: List<Int>
    ): Boolean {
        for (i in 0 until 81) {
            if (values[i] != puzzle.solution[i]) return false
        }
        return true
    }
}
