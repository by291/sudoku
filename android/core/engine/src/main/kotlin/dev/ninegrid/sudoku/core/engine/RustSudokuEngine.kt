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
import java.util.concurrent.atomic.AtomicLong
import kotlin.random.Random
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement

/**
 * Production [SudokuEngine] backed by `crates/sudoku-jni`.
 *
 * Concurrency architecture (per design spec §6.1):
 * - Heavy puzzle generation runs on a dedicated `limitedParallelism(2)` lane so rapid variant
 *   switches can never starve `Dispatchers.Default`.
 * - Fast hint & solver queries run on a separate `limitedParallelism(1)` priority lane so hints
 *   never queue behind an abandoned Expert Killer/Jigsaw generation.
 * - A monotonic [generationSeq] guard drops superseded generation responses cleanly as
 *   [EngineResult.Cancelled] while keeping `sudoku-core` purely stateless and deterministic.
 */
class RustSudokuEngine(
    private val invoker: NativeSudokuInvoker,
    private val generationDispatcher: CoroutineDispatcher,
    private val hintDispatcher: CoroutineDispatcher,
    private val prefetchScope: CoroutineScope,
    private val prefetchDispatcher: CoroutineDispatcher = generationDispatcher,
) : SudokuEngine {

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val generationSeq = AtomicLong(0L)
    private val prefetchSeq = AtomicLong(0L)
    private val prefetchMutex = Mutex()
    private var cachedSlot: PrefetchKey? = null
    private var cachedPuzzle: Puzzle? = null
    private var prefetchJob: Job? = null

    @Serializable
    private data class GeneratePayload(
        val variant: VariantKind,
        val difficulty: Difficulty,
        val seed: Long,
    )

    @Serializable
    private data class HintPayload(
        val puzzle: Puzzle,
        val currentBoard: List<Int>,
    )

    @Serializable
    private data class SolvePayload(
        val variant: VariantKind,
        val board: List<Int>,
        val regions: List<Int>? = null,
        val cages: List<Cage> = emptyList(),
    )

    private data class PrefetchKey(
        val variant: VariantKind,
        val difficulty: Difficulty,
    )

    override suspend fun generatePuzzle(
        variant: VariantKind,
        difficulty: Difficulty,
        seed: Long?,
    ): EngineResult<Puzzle> {
        val seq = generationSeq.incrementAndGet()

        // Serve instant cached puzzle when no explicit seed was requested.
        if (seed == null) {
            val cached = consumePrefetched(variant, difficulty)
            if (cached != null) {
                return if (generationSeq.get() == seq) {
                    EngineResult.Success(cached)
                } else {
                    EngineResult.Cancelled
                }
            }
        }

        val resolvedSeed = seed ?: randomSafeSeed()
        val requestJson = json.encodeToString(
            GeneratePayload(variant = variant, difficulty = difficulty, seed = resolvedSeed),
        )

        val decoded = withContext(generationDispatcher) {
            decodeEnvelope<Puzzle>(invoker.generatePuzzleJson(requestJson))
        }

        if (generationSeq.get() != seq) {
            return EngineResult.Cancelled
        }

        return decoded
    }

    override suspend fun getHint(puzzle: Puzzle, currentBoard: List<Int>): EngineResult<Hint> {
        val requestJson = json.encodeToString(
            HintPayload(puzzle = puzzle, currentBoard = currentBoard),
        )

        return withContext(hintDispatcher) {
            decodeEnvelope<Hint>(invoker.getHintJson(requestJson))
        }
    }

    override suspend fun solvePuzzle(
        variant: VariantKind,
        board: List<Int>,
        regions: List<Int>?,
        cages: List<Cage>,
    ): EngineResult<SolveResult> {
        val requestJson = json.encodeToString(
            SolvePayload(variant = variant, board = board, regions = regions, cages = cages),
        )

        return withContext(hintDispatcher) {
            decodeEnvelope<SolveResult>(invoker.solvePuzzleJson(requestJson))
        }
    }

    override suspend fun getDailyChallengeInfo(date: LocalDate): DailyChallengeInfo {
        val dateStr = DailySeed.formatDate(date)

        val result = withContext(hintDispatcher) {
            decodeEnvelope<DailyChallengeInfo>(invoker.computeDailyInfoJson(dateStr))
        }

        return when (result) {
            is EngineResult.Success -> result.value
            else -> DailySeed.dailyInfo(dateStr)
        }
    }

    override fun prefetch(variant: VariantKind, difficulty: Difficulty) {
        val key = PrefetchKey(variant, difficulty)
        val seq = prefetchSeq.incrementAndGet()
        prefetchJob?.cancel()

        prefetchJob = prefetchScope.launch(prefetchDispatcher) {
            if (prefetchSeq.get() != seq) return@launch

            val alreadyCached = prefetchMutex.withLock {
                cachedSlot == key && cachedPuzzle != null
            }
            if (alreadyCached || prefetchSeq.get() != seq) return@launch

            val requestJson = json.encodeToString(
                GeneratePayload(
                    variant = variant,
                    difficulty = difficulty,
                    seed = randomSafeSeed(),
                ),
            )

            val result = decodeEnvelope<Puzzle>(invoker.generatePuzzleJson(requestJson))
            // Guard against a superseded blocking JNI call overwriting a newer cache slot.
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

    override fun cancelPendingGeneration() {
        generationSeq.incrementAndGet()
    }

    private suspend fun consumePrefetched(variant: VariantKind, difficulty: Difficulty): Puzzle? {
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

    private inline fun <reified T> decodeEnvelope(rawJson: String): EngineResult<T> {
        return try {
            val root = json.parseToJsonElement(rawJson)
            if (root !is JsonObject) {
                return EngineResult.Error("Malformed native engine response")
            }

            val errElement: JsonElement? = root["err"]
            if (errElement != null) {
                val message = (errElement as? JsonPrimitive)?.content ?: errElement.toString()
                return EngineResult.Error(message)
            }

            val okElement = root["ok"]
                ?: return EngineResult.Error("Missing 'ok' field in native engine response")

            EngineResult.Success(json.decodeFromJsonElement<T>(okElement))
        } catch (t: Throwable) {
            EngineResult.Error(t.message ?: "Failed to decode native engine payload")
        }
    }

    private fun randomSafeSeed(): Long {
        return Random.nextLong(1L, SeedCodec.MAX_SAFE_SEED + 1L)
    }
}
