package dev.ninegrid.sudoku.core.engine

import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.DifficultyReport
import dev.ninegrid.sudoku.core.model.HintKind
import dev.ninegrid.sudoku.core.model.Puzzle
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
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class RustSudokuEngineTest {

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private fun samplePuzzle(
        variant: VariantKind = VariantKind.Classic,
        difficulty: Difficulty = Difficulty.Easy,
        seed: Long = 101L,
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
            report = DifficultyReport(
                tier = difficulty,
                score = 120,
                maxLogicTier = 1,
                requiresSearch = false,
                backtracks = 0,
                searchNodes = 0,
            ),
        )
    }

    @Test
    fun `decodes ok and err JNI envelopes cleanly`() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val expectedPuzzle = samplePuzzle(VariantKind.Diagonal, Difficulty.Hard, 777L)

        val invoker = object : NativeSudokuInvoker {
            override fun generatePuzzleJson(requestJson: String): String {
                return """{"ok":${json.encodeToString(expectedPuzzle)}}"""
            }

            override fun getHintJson(requestJson: String): String {
                return """{"err":"invalid board payload"}"""
            }

            override fun solvePuzzleJson(requestJson: String): String {
                return """{"ok":{"solution":${json.encodeToString(expectedPuzzle.solution)},"solutionCount":1}}"""
            }

            override fun computeDailyInfoJson(dateStr: String): String {
                return """{"ok":{"date":"$dateStr","variant":"AntiKnight","difficulty":"Medium","seed":448607352125436}}"""
            }
        }

        val engine = RustSudokuEngine(
            invoker = invoker,
            generationDispatcher = dispatcher,
            hintDispatcher = dispatcher,
            prefetchScope = this,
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

        val invoker = object : NativeSudokuInvoker {
            override fun generatePuzzleJson(requestJson: String): String {
                val n = callCount.incrementAndGet()
                return """{"ok":${json.encodeToString(samplePuzzle(seed = n.toLong()))}}"""
            }

            override fun getHintJson(requestJson: String): String = """{"err":"unused"}"""
            override fun solvePuzzleJson(requestJson: String): String = """{"err":"unused"}"""
            override fun computeDailyInfoJson(dateStr: String): String = """{"err":"unused"}"""
        }

        val engine = RustSudokuEngine(
            invoker = invoker,
            generationDispatcher = dispatcher,
            hintDispatcher = dispatcher,
            prefetchScope = this,
        )

        engine.prefetch(VariantKind.Classic, Difficulty.Easy)
        advanceUntilIdle()
        assertEquals(1, callCount.get())

        // Consumes cached puzzle without invoking JNI again.
        val cached = engine.generatePuzzle(VariantKind.Classic, Difficulty.Easy, seed = null)
        assertTrue(cached is EngineResult.Success)
        assertEquals(1L, (cached as EngineResult.Success).value.seed)
        assertEquals(1, callCount.get())

        // Cache is single-use: next unseeded request triggers a fresh JNI call.
        val fresh = engine.generatePuzzle(VariantKind.Classic, Difficulty.Easy, seed = null)
        assertTrue(fresh is EngineResult.Success)
        assertEquals(2L, (fresh as EngineResult.Success).value.seed)
        assertEquals(2, callCount.get())
    }

    @Test
    fun `cancelPendingGeneration marks in-flight older generation as Cancelled`() = runTest {
        val started = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()

        val invoker = object : NativeSudokuInvoker {
            override fun generatePuzzleJson(requestJson: String): String {
                started.complete(Unit)
                while (!release.isCompleted) {
                    Thread.sleep(5)
                }
                return """{"ok":${json.encodeToString(samplePuzzle(seed = 99L))}}"""
            }

            override fun getHintJson(requestJson: String): String {
                return """{"ok":{"detail":{"kind":"LogicalPlacement","primaryTechnique":"NakedSingle","prerequisiteTechniques":[],"focusCells":[0],"targetCell":0,"value":1,"eliminations":[],"links":[]}}}"""
            }

            override fun solvePuzzleJson(requestJson: String): String = """{"err":"unused"}"""
            override fun computeDailyInfoJson(dateStr: String): String = """{"err":"unused"}"""
        }

        val engine = RustSudokuEngine(
            invoker = invoker,
            generationDispatcher = Dispatchers.Default.limitedParallelism(2),
            hintDispatcher = Dispatchers.Default.limitedParallelism(1),
            prefetchScope = backgroundScope,
        )

        val slowJob = async {
            engine.generatePuzzle(VariantKind.Killer, Difficulty.Expert, seed = 99L)
        }
        started.await()

        // Hint executes immediately on its isolated lane even while generation is running.
        val hintResult = engine.getHint(samplePuzzle(), samplePuzzle().givens)
        assertTrue(hintResult is EngineResult.Success)
        val detail = (hintResult as EngineResult.Success).value.detail as HintKind.LogicalPlacement
        assertEquals(TechniqueId.NakedSingle, detail.primaryTechnique)

        // Cancelling supersedes the slow generation before it finishes.
        engine.cancelPendingGeneration()
        release.complete(Unit)

        val result = slowJob.await()
        assertTrue(result is EngineResult.Cancelled)
    }

    @Test
    fun `stale superseded prefetch cannot overwrite newer cached slot`() = runTest {
        val slowStarted = CompletableDeferred<Unit>()
        val releaseSlow = CompletableDeferred<Unit>()

        val invoker = object : NativeSudokuInvoker {
            override fun generatePuzzleJson(requestJson: String): String {
                return if (requestJson.contains("Classic")) {
                    slowStarted.complete(Unit)
                    while (!releaseSlow.isCompleted) {
                        Thread.sleep(5)
                    }
                    """{"ok":${json.encodeToString(samplePuzzle(VariantKind.Classic, Difficulty.Easy, seed = 111L))}}"""
                } else {
                    """{"ok":${json.encodeToString(samplePuzzle(VariantKind.Killer, Difficulty.Hard, seed = 222L))}}"""
                }
            }

            override fun getHintJson(requestJson: String): String = """{"err":"unused"}"""
            override fun solvePuzzleJson(requestJson: String): String = """{"err":"unused"}"""
            override fun computeDailyInfoJson(dateStr: String): String = """{"err":"unused"}"""
        }

        val engine = RustSudokuEngine(
            invoker = invoker,
            generationDispatcher = Dispatchers.Default.limitedParallelism(2),
            hintDispatcher = Dispatchers.Default.limitedParallelism(1),
            prefetchScope = backgroundScope,
            prefetchDispatcher = Dispatchers.Default.limitedParallelism(2),
        )

        // Launch slow Classic prefetch, wait until it's inside JNI, then supersede with Killer prefetch.
        engine.prefetch(VariantKind.Classic, Difficulty.Easy)
        slowStarted.await()
        engine.prefetch(VariantKind.Killer, Difficulty.Hard)

        // Allow slow Classic prefetch to finish AFTER Killer prefetch completes.
        Thread.sleep(40)
        releaseSlow.complete(Unit)
        Thread.sleep(40)

        // Cache must still serve Killer (222), not overwritten Classic (111).
        val killer = engine.generatePuzzle(VariantKind.Killer, Difficulty.Hard, seed = null)
        assertTrue(killer is EngineResult.Success)
        assertEquals(222L, (killer as EngineResult.Success).value.seed)
    }
}
