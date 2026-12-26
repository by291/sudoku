package dev.ninegrid.sudoku.feature.play.model

import dev.ninegrid.sudoku.core.model.HintKind
import dev.ninegrid.sudoku.core.model.Puzzle

/** Lifecycle phase of an active Play board. */
enum class GameStatus {
    Idle,
    Playing,
    Won,
}

/** Immutable board snapshot stored inside the bounded undo/redo stacks. */
data class BoardSnapshot(
    val values: List<Int>,
    val notes: List<Int>,
)

/**
 * Complete pure in-memory state for Zen Play mode.
 *
 * Mirrors `web/src/features/play/model/gameState.ts` while adding Android's thumb-ergonomic
 * [lockedDigit] rapid-entry mode (activated by long-pressing a numpad digit).
 */
data class GameState(
    val puzzle: Puzzle? = null,
    val values: List<Int> = List(81) { 0 },
    val notes: List<Int> = List(81) { 0 },
    val selectedCell: Int? = null,
    val notesMode: Boolean = false,
    val lockedDigit: Int? = null,
    val history: List<BoardSnapshot> = emptyList(),
    val future: List<BoardSnapshot> = emptyList(),
    val elapsedSeconds: Int = 0,
    val paused: Boolean = false,
    val status: GameStatus = GameStatus.Idle,
    val mistakes: Int = 0,
    val hintsUsed: Int = 0,
    val activeHint: HintKind? = null,
    val isDaily: Boolean = false,
) {
    companion object {
        fun initial(): GameState = GameState()
    }
}

/** Pure state-transition actions handled synchronously by [GameReducer]. */
sealed interface GameAction {
    data class LoadPuzzle(
        val puzzle: Puzzle,
        val isDaily: Boolean = false,
    ) : GameAction

    data class RestoreSession(
        val puzzle: Puzzle,
        val values: List<Int>,
        val notes: List<Int>,
        val elapsedSeconds: Int,
        val mistakes: Int,
        val hintsUsed: Int,
        val isDaily: Boolean,
    ) : GameAction

    data class SelectCell(
        val cell: Int?,
    ) : GameAction

    data class TapCellWithLock(
        val cell: Int,
    ) : GameAction

    data class InputDigit(
        val digit: Int,
        val asNote: Boolean? = null,
    ) : GameAction

    data class ToggleDigitLock(
        val digit: Int?,
    ) : GameAction

    data object EraseCell : GameAction

    data object ToggleNotesMode : GameAction

    data object ToggleAllNotes : GameAction

    data object Undo : GameAction

    data object Redo : GameAction

    data class SetHint(
        val detail: HintKind,
    ) : GameAction

    data object ApplyHint : GameAction

    data object ClearHint : GameAction

    data object Tick : GameAction

    data class SetPaused(
        val paused: Boolean,
    ) : GameAction
}
