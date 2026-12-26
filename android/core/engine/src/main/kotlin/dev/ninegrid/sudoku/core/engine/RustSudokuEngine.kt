package dev.ninegrid.sudoku.core.engine

import dev.ninegrid.sudoku.core.model.Cage
import dev.ninegrid.sudoku.core.model.DailyChallengeInfo
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.Hint
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.SeedCodec
import dev.ninegrid.sudoku.core.model.SolveResult
import dev.ninegrid.sudoku.core.model.VariantKind
import java.time.LocalDate
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong
import kotlin.random.Random
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/**
 * Production [SudokuEngine] backed by `crates/sudoku-ffi` via Mozilla UniFFI binary `RustBuffer`
 * bindings (zero JSON serialization across the FFI boundary).
 *
 * Concurrency architecture:
 * - Foreground puzzle generation runs on a dedicated `limitedParallelism(2)` lane;
 * - Fast hint & solver queries run on a separate `limitedParallelism(1)` priority lane;
 * - Background prefetch runs on its own `limitedParallelism(1)` lane guarded by [prefetchSeq]
 *   so obsolete prefetches can never overwrite newer cache slots or starve user-initiated loads.
 */
class RustSudokuEngine(
    private val gateway: SudokuNativeGateway,
    private val generationDispatcher: CoroutineDispatcher,
    private val hintDispatcher: CoroutineDispatcher,
    private val prefetchScope: CoroutineScope,
    private val prefetchDispatcher: CoroutineDispatcher = generationDispatcher
) : SudokuEngine {
    private val generationSeq = AtomicLong(0L)
    private val ownerGenerationSeqs = ConcurrentHashMap<Any, AtomicLong>()
    private val prefetchSeq = AtomicLong(0L)
    private val prefetchMutex = Mutex()
    private val prefetchControlLock = Any()
    private var cachedSlot: PrefetchKey? = null
    private var cachedPuzzle: Puzzle? = null
    private var prefetchJob: Job? = null
    private var prefetchOwner: Any? = null

    private data class PrefetchKey(
        val variant: VariantKind,
        val difficulty: Difficulty
    )

    override suspend fun generatePuzzle(
        variant: VariantKind,
        difficulty: Difficulty,
        seed: Long?,
        ownerToken: Any?
    ): EngineResult<Puzzle> {
        val globalSeq = generationSeq.incrementAndGet()
        val ownerCounter = ownerToken?.let { ownerGenerationSeqs.computeIfAbsent(it) { AtomicLong(0L) } }
        val ownerSeq = ownerCounter?.incrementAndGet()

        fun isStillValid(): Boolean = if (ownerCounter != null) {
            ownerCounter.get() == ownerSeq
        } else {
            generationSeq.get() == globalSeq
        }

        // Serve instant cached puzzle when no explicit seed was requested.
        if (seed == null) {
            val cached = consumePrefetched(variant, difficulty)
            if (cached != null) {
                return if (isStillValid()) {
                    EngineResult.Success(cached)
                } else {
                    EngineResult.Cancelled
                }
            }
        }

        val resolvedSeed = seed ?: randomSafeSeed()
        val result =
            withContext(generationDispatcher) {
                gateway.generatePuzzle(variant, difficulty, resolvedSeed)
            }

        if (!isStillValid()) {
            return EngineResult.Cancelled
        }

        return result
    }

    override suspend fun getHint(
        puzzle: Puzzle,
        currentBoard: List<Int>
    ): EngineResult<Hint> = withContext(hintDispatcher) {
        gateway.getHint(puzzle, currentBoard)
    }

    override suspend fun solvePuzzle(
        variant: VariantKind,
        board: List<Int>,
        regions: List<Int>?,
        cages: List<Cage>
    ): EngineResult<SolveResult> = withContext(hintDispatcher) {
        gateway.solvePuzzle(variant, board, regions, cages)
    }

    override suspend fun getDailyChallengeInfo(date: LocalDate): DailyChallengeInfo {
        val dateStr = DailySeed.formatDate(date)

        val result =
            withContext(hintDispatcher) {
                gateway.computeDailyInfo(dateStr)
            }

        return when (result) {
            is EngineResult.Success -> result.value
            else -> DailySeed.dailyInfo(dateStr)
        }
    }

    override fun prefetch(
        variant: VariantKind,
        difficulty: Difficulty,
        ownerToken: Any?
    ) {
        val key = PrefetchKey(variant, difficulty)
        synchronized(prefetchControlLock) {
            val seq = prefetchSeq.incrementAndGet()
            prefetchJob?.cancel()
            prefetchOwner = ownerToken

            prefetchJob =
                prefetchScope.launch(prefetchDispatcher) {
                    if (prefetchSeq.get() != seq) return@launch

                    val alreadyCached =
                        prefetchMutex.withLock {
                            cachedSlot == key && cachedPuzzle != null
                        }
                    if (alreadyCached || prefetchSeq.get() != seq) return@launch

                    val result = gateway.generatePuzzle(variant, difficulty, randomSafeSeed())

                    // Guard against a superseded blocking native call overwriting a newer cache slot.
                    if (result is EngineResult.Success && prefetchSeq.get() == seq) {
                        prefetchMutex.withLock {
                            if (prefetchSeq.get() == seq) {
                                cachedSlot = key
                                cachedPuzzle = result.value
                            }
                        }
                    }
                }
        }
    }

    override fun cancelPendingGeneration(ownerToken: Any?) {
        if (ownerToken != null) {
            // Remove and bump so in-flight calls holding this counter observe cancellation without
            // leaking owner entries or disturbing concurrent ViewModels.
            ownerGenerationSeqs.remove(ownerToken)?.incrementAndGet()
            return
        }

        generationSeq.incrementAndGet()
        ownerGenerationSeqs.values.forEach { it.incrementAndGet() }
    }

    override fun cancelPrefetch(ownerToken: Any?) {
        synchronized(prefetchControlLock) {
            if (ownerToken != null && prefetchOwner !== ownerToken) return
            prefetchSeq.incrementAndGet()
            prefetchJob?.cancel()
            prefetchJob = null
            prefetchOwner = null
        }
    }

    private suspend fun consumePrefetched(
        variant: VariantKind,
        difficulty: Difficulty
    ): Puzzle? {
        val key = PrefetchKey(variant, difficulty)
        return prefetchMutex.withLock {
            if (cachedSlot == key && cachedPuzzle != null) {
                val found = cachedPuzzle
                cachedSlot = null
                cachedPuzzle = null
                found
            } else {
                null
            }
        }
    }

    private fun randomSafeSeed(): Long = Random.nextLong(1L, SeedCodec.MAX_SAFE_SEED + 1L)
}
