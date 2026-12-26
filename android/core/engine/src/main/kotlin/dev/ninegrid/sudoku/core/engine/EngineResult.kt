package dev.ninegrid.sudoku.core.engine

/**
 * Structured outcome returned by [SudokuEngine] calls so callers distinguish real failures
 * from cleanly superseded/cancelled requests without catching exceptions.
 */
sealed interface EngineResult<out T> {
    data class Success<T>(
        val value: T,
    ) : EngineResult<T>

    data class Error(
        val message: String,
    ) : EngineResult<Nothing>

    data object Cancelled : EngineResult<Nothing>
}
