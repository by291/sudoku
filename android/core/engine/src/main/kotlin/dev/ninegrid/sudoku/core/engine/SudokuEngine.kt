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
     */
    suspend fun generatePuzzle(
        variant: VariantKind,
        difficulty: Difficulty,
        seed: Long? = null,
    ): EngineResult<Puzzle>

    /** Computes a stateless logical hint for [currentBoard] against [puzzle]. */
    suspend fun getHint(
        puzzle: Puzzle,
        currentBoard: List<Int>,
    ): EngineResult<Hint>

    /** Solves [board] under `(variant, regions, cages)` and reports `solutionCount` in `{0, 1, 2}`. */
    suspend fun solvePuzzle(
        variant: VariantKind,
        board: List<Int>,
        regions: List<Int>? = null,
        cages: List<Cage> = emptyList(),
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
    )

    /**
     * Invalidates any currently in-flight [generatePuzzle] request so its result is discarded
     * as [EngineResult.Cancelled] once the synchronous Rust call returns.
     */
    fun cancelPendingGeneration()

    /** Cancels any background prefetch job so foreground generation gets full CPU priority. */
    fun cancelPrefetch() = Unit
}
