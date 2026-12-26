package dev.ninegrid.sudoku.core.engine

import dev.ninegrid.sudoku.core.model.Cage
import dev.ninegrid.sudoku.core.model.DailyChallengeInfo
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.DifficultyReport
import dev.ninegrid.sudoku.core.model.Hint
import dev.ninegrid.sudoku.core.model.HintKind
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.SolveResult
import dev.ninegrid.sudoku.core.model.TechniqueId
import dev.ninegrid.sudoku.core.model.VariantKind
import java.time.LocalDate
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class RustSudokuEngineTest {
    private fun samplePuzzle(
        variant: VariantKind = VariantKind.Classic,
        difficulty: Difficulty = Difficulty.Easy,
        seed: Long = 101L
    ): Puzzle {
        val solved = List(81) { (it % 9) + 1 }
        return Puzzle(
            variant = variant,
            difficulty = difficulty,
            seed = seed,
            givens = List(81) { if (it == 0) 0 else solved[it] },
            solution = solved,
            regions = null,
            cages = emptyList(),
            report =
                DifficultyReport(
                    tier = difficulty,
                    score = 120,
                    maxLogicTier = 1,
                    requiresSearch = false,
                    backtracks = 0,
                    searchNodes = 0
                )
        )
    }

    @Test
    fun `forwards strongly-typed success and error responses from native gateway`() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val expectedPuzzle = samplePuzzle(VariantKind.Diagonal, Difficulty.Hard, 777L)

        val gateway =
            object : SudokuNativeGateway {
                override fun generatePuzzle(
                    variant: VariantKind,
                    difficulty: Difficulty,
                    seed: Long
                ) = EngineResult.Success(expectedPuzzle)

                override fun getHint(
                    puzzle: Puzzle,
                    currentBoard: List<Int>
                ) = EngineResult.Error("invalid board payload")

                override fun solvePuzzle(
                    variant: VariantKind,
                    board: List<Int>,
                    regions: List<Int>?,
                    cages: List<Cage>
                ) = EngineResult.Success(SolveResult(expectedPuzzle.solution, 1))

                override fun computeDailyInfo(dateStr: String) = EngineResult.Success(DailyChallengeInfo(dateStr, VariantKind.AntiKnight, Difficulty.Medium, 448_607_352_125_436L))
            }

        val engine =
            RustSudokuEngine(
                gateway = gateway,
                generationDispatcher = dispatcher,
                hintDispatcher = dispatcher,
                prefetchScope = this
            )

        val genResult = engine.generatePuzzle(VariantKind.Diagonal, Difficulty.Hard, seed = 777L)
        assertTrue(genResult is EngineResult.Success)
        assertEquals(expectedPuzzle, (genResult as EngineResult.Success).value)

        val hintResult = engine.getHint(expectedPuzzle, expectedPuzzle.givens)
        assertTrue(hintResult is EngineResult.Error)
        assertEquals("invalid board payload", (hintResult as EngineResult.Error).message)

        val daily = engine.getDailyChallengeInfo(LocalDate.of(2026, 12, 26))
        assertEquals(VariantKind.AntiKnight, daily.variant)
        assertEquals(448_607_352_125_436L, daily.seed)
    }

    @Test
    fun `prefetch caches one puzzle and serves subsequent unseeded generation immediately`() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val callCount = AtomicInteger(0)

        val gateway =
            object : SudokuNativeGateway {
                override fun generatePuzzle(
                    variant: VariantKind,
                    difficulty: Difficulty,
                    seed: Long
                ): EngineResult<Puzzle> {
                    val n = callCount.incrementAndGet()
                    return EngineResult.Success(samplePuzzle(variant, difficulty, seed = n.toLong()))
                }

                override fun getHint(
                    puzzle: Puzzle,
                    currentBoard: List<Int>
                ) = EngineResult.Error("unused")

                override fun solvePuzzle(
                    variant: VariantKind,
                    board: List<Int>,
                    regions: List<Int>?,
                    cages: List<Cage>
                ) = EngineResult.Error("unused")

                override fun computeDailyInfo(dateStr: String) = EngineResult.Error("unused")
            }

        val engine =
            RustSudokuEngine(
                gateway = gateway,
                generationDispatcher = dispatcher,
                hintDispatcher = dispatcher,
                prefetchScope = this
            )

        engine.prefetch(VariantKind.Classic, Difficulty.Easy)
        advanceUntilIdle()
        assertEquals(1, callCount.get())

        val cached = engine.generatePuzzle(VariantKind.Classic, Difficulty.Easy, seed = null)
        assertTrue(cached is EngineResult.Success)
        assertEquals(1L, (cached as EngineResult.Success).value.seed)
        assertEquals(1, callCount.get())

        val fresh = engine.generatePuzzle(VariantKind.Classic, Difficulty.Easy, seed = null)
        assertTrue(fresh is EngineResult.Success)
        assertEquals(2L, (fresh as EngineResult.Success).value.seed)
        assertEquals(2, callCount.get())
    }

    @Test
    fun `owner-scoped cancelPendingGeneration does not cancel another owner's in-flight generation`() = runTest {
        val owner2Started = CompletableDeferred<Unit>()
        val releaseOwner2 = CompletableDeferred<Unit>()
        val owner1 = Any()
        val owner2 = Any()

        val gateway =
            object : SudokuNativeGateway {
                override fun generatePuzzle(
                    variant: VariantKind,
                    difficulty: Difficulty,
                    seed: Long
                ): EngineResult<Puzzle> {
                    if (seed == 202L) {
                        owner2Started.complete(Unit)
                        while (!releaseOwner2.isCompleted) {
                            Thread.sleep(5)
                        }
                    }
                    return EngineResult.Success(samplePuzzle(variant, difficulty, seed = seed))
                }

                override fun getHint(
                    puzzle: Puzzle,
                    currentBoard: List<Int>
                ) = EngineResult.Error("unused")

                override fun solvePuzzle(
                    variant: VariantKind,
                    board: List<Int>,
                    regions: List<Int>?,
                    cages: List<Cage>
                ) = EngineResult.Error("unused")

                override fun computeDailyInfo(dateStr: String) = EngineResult.Error("unused")
            }

        val engine =
            RustSudokuEngine(
                gateway = gateway,
                generationDispatcher = Dispatchers.Default.limitedParallelism(2),
                hintDispatcher = Dispatchers.Default.limitedParallelism(1),
                prefetchScope = backgroundScope
            )

        val owner2Job =
            async {
                engine.generatePuzzle(VariantKind.Killer, Difficulty.Hard, seed = 202L, ownerToken = owner2)
            }
        owner2Started.await()

        // Owner 1 tearing down (e.g. previous PlayViewModel.onCleared) must NOT cancel Owner 2.
        engine.cancelPendingGeneration(ownerToken = owner1)
        releaseOwner2.complete(Unit)

        val owner2Result = owner2Job.await()
        assertTrue(owner2Result is EngineResult.Success)
        assertEquals(202L, (owner2Result as EngineResult.Success).value.seed)
    }

    @Test
    fun `cancelPendingGeneration marks in-flight older generation as Cancelled`() = runTest {
        val started = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()

        val gateway =
            object : SudokuNativeGateway {
                override fun generatePuzzle(
                    variant: VariantKind,
                    difficulty: Difficulty,
                    seed: Long
                ): EngineResult<Puzzle> {
                    started.complete(Unit)
                    while (!release.isCompleted) {
                        Thread.sleep(5)
                    }
                    return EngineResult.Success(samplePuzzle(variant, difficulty, seed = 99L))
                }

                override fun getHint(
                    puzzle: Puzzle,
                    currentBoard: List<Int>
                ) = EngineResult.Success(
                    Hint(
                        HintKind.LogicalPlacement(
                            primaryTechnique = TechniqueId.NakedSingle,
                            targetCell = 0,
                            value = 1
                        )
                    )
                )

                override fun solvePuzzle(
                    variant: VariantKind,
                    board: List<Int>,
                    regions: List<Int>?,
                    cages: List<Cage>
                ) = EngineResult.Error("unused")

                override fun computeDailyInfo(dateStr: String) = EngineResult.Error("unused")
            }

        val engine =
            RustSudokuEngine(
                gateway = gateway,
                generationDispatcher = Dispatchers.Default.limitedParallelism(2),
                hintDispatcher = Dispatchers.Default.limitedParallelism(1),
                prefetchScope = backgroundScope
            )

        val slowJob =
            async {
                engine.generatePuzzle(VariantKind.Killer, Difficulty.Expert, seed = 99L)
            }
        started.await()

        val hintResult = engine.getHint(samplePuzzle(), samplePuzzle().givens)
        assertTrue(hintResult is EngineResult.Success)
        val detail = (hintResult as EngineResult.Success).value.detail as HintKind.LogicalPlacement
        assertEquals(TechniqueId.NakedSingle, detail.primaryTechnique)

        engine.cancelPendingGeneration()
        release.complete(Unit)

        val result = slowJob.await()
        assertTrue(result is EngineResult.Cancelled)
    }

    @Test
    fun `stale superseded prefetch cannot overwrite newer cached slot`() = runTest {
        val slowStarted = CompletableDeferred<Unit>()
        val releaseSlow = CompletableDeferred<Unit>()

        val gateway =
            object : SudokuNativeGateway {
                override fun generatePuzzle(
                    variant: VariantKind,
                    difficulty: Difficulty,
                    seed: Long
                ): EngineResult<Puzzle> = if (variant == VariantKind.Classic) {
                    slowStarted.complete(Unit)
                    while (!releaseSlow.isCompleted) {
                        Thread.sleep(5)
                    }
                    EngineResult.Success(samplePuzzle(VariantKind.Classic, Difficulty.Easy, seed = 111L))
                } else {
                    EngineResult.Success(samplePuzzle(VariantKind.Killer, Difficulty.Hard, seed = 222L))
                }

                override fun getHint(
                    puzzle: Puzzle,
                    currentBoard: List<Int>
                ) = EngineResult.Error("unused")

                override fun solvePuzzle(
                    variant: VariantKind,
                    board: List<Int>,
                    regions: List<Int>?,
                    cages: List<Cage>
                ) = EngineResult.Error("unused")

                override fun computeDailyInfo(dateStr: String) = EngineResult.Error("unused")
            }

        val engine =
            RustSudokuEngine(
                gateway = gateway,
                generationDispatcher = Dispatchers.Default.limitedParallelism(2),
                hintDispatcher = Dispatchers.Default.limitedParallelism(1),
                prefetchScope = backgroundScope,
                prefetchDispatcher = Dispatchers.Default.limitedParallelism(2)
            )

        engine.prefetch(VariantKind.Classic, Difficulty.Easy)
        slowStarted.await()
        engine.prefetch(VariantKind.Killer, Difficulty.Hard)

        Thread.sleep(40)
        releaseSlow.complete(Unit)
        Thread.sleep(40)

        val killer = engine.generatePuzzle(VariantKind.Killer, Difficulty.Hard, seed = null)
        assertTrue(killer is EngineResult.Success)
        assertEquals(222L, (killer as EngineResult.Success).value.seed)
    }
}
