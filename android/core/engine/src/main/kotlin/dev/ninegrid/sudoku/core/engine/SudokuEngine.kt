package dev.ninegrid.sudoku.core.engine

import dev.ninegrid.sudoku.core.model.Cage
import dev.ninegrid.sudoku.core.model.DailyChallengeInfo
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.Hint
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.SolveResult
import dev.ninegrid.sudoku.core.model.VariantKind
import java.time.LocalDate

/**
 * Asynchronous coroutine facade over the native Rust `sudoku-core` engine.
 */
interface SudokuEngine {
    /**
     * Generates a uniquely solvable puzzle for `(variant, difficulty)`.
     *
     * When [seed] is `null`, consumes a pre-generated puzzle from the background prefetch cache
     * if available, or draws a random 50-bit positive seed otherwise.
     * Passing an [ownerToken] scopes [cancelPendingGeneration] to this caller so a tearing-down
     * ViewModel can never cancel a freshly opened screen's generation.
     */
    suspend fun generatePuzzle(
        variant: VariantKind,
        difficulty: Difficulty,
        seed: Long? = null,
        ownerToken: Any? = null
    ): EngineResult<Puzzle>

    /** Computes a stateless logical hint for [currentBoard] against [puzzle]. */
    suspend fun getHint(
        puzzle: Puzzle,
        currentBoard: List<Int>
    ): EngineResult<Hint>

    /** Solves [board] under `(variant, regions, cages)` and reports `solutionCount` in `{0, 1, 2}`. */
    suspend fun solvePuzzle(
        variant: VariantKind,
        board: List<Int>,
        regions: List<Int>? = null,
        cages: List<Cage> = emptyList()
    ): EngineResult<SolveResult>

    /** Returns deterministic Daily Challenge metadata (`variant`, `difficulty`, `seed`) for [date]. */
    suspend fun getDailyChallengeInfo(date: LocalDate = LocalDate.now()): DailyChallengeInfo

    /**
     * Schedules a low-priority background pre-generation for `(variant, difficulty)` so the
     * player's next unseeded game starts with zero perceived wait.
     */
    fun prefetch(
        variant: VariantKind,
        difficulty: Difficulty,
        ownerToken: Any? = null
    )

    /**
     * Invalidates in-flight [generatePuzzle] requests so their results are discarded as
     * [EngineResult.Cancelled] once the synchronous Rust call returns. When [ownerToken] is
     * non-null, only requests owned by that token are invalidated.
     */
    fun cancelPendingGeneration(ownerToken: Any? = null)

    /**
     * Cancels background prefetch work so foreground generation gets full CPU priority.
     * When [ownerToken] is non-null, only a prefetch scheduled by that token is cancelled.
     */
    fun cancelPrefetch(ownerToken: Any? = null) = Unit
}
