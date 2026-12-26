package dev.ninegrid.sudoku.feature.play

import dev.ninegrid.sudoku.core.data.di.ApplicationScope
import dev.ninegrid.sudoku.core.data.repository.RecordsRepository
import dev.ninegrid.sudoku.core.data.repository.SessionRepository
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.VariantKind
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * Application-scoped coordinator that serializes all active-session Room writes, clears,
 * abandoned-match archives, and victory settlements behind a single [Mutex] and per-slot
 * monotonic write epochs.
 *
 * Guarantees that:
 * - A debounced edit or in-flight [flushNow] can NEVER overtake [settleVictory] or
 *   [archiveAndClearSession] and resurrect a solved/abandoned puzzle on Home;
 * - Rapid Back -> re-enter transitions across successive `PlayViewModel` instances serialize
 *   cleanly through [awaitIdle] and the shared [ioMutex];
 * - Fire-and-forget and archive-and-clear commits execute atomically on [persistenceScope]
 *   (`@ApplicationScope`) so Predictive Back or ViewModel teardown never splits SQLite mutations.
 */
@Singleton
class SessionPersistenceCoordinator @Inject constructor(
    private val sessionRepository: SessionRepository,
    private val recordsRepository: RecordsRepository,
    @param:ApplicationScope private val persistenceScope: CoroutineScope
) {
    private val ioMutex = Mutex()
    private val slotEpochs = ConcurrentHashMap<String, AtomicLong>()
    private val debounceJobs = ConcurrentHashMap<String, Job>()
    private val debounceLock = Any()

    /**
     * Suspends until all previously queued persistence operations have finished releasing
     * [ioMutex], ensuring a newly entered `PlayViewModel` reads post-flush / post-settlement state.
     */
    suspend fun awaitIdle() {
        ioMutex.withLock { }
    }

    /**
     * Coalesces rapid digit/note edits for a slot before hitting JSON encoding and Room WAL fsync.
     *
     * Any subsequent [flushNow], [settleVictory], or archive operation for the same slot advances
     * its epoch, cancelling or invalidating this pending write without disturbing other slots.
     */
    fun scheduleDebouncedSave(
        snapshot: SavedSession,
        delayMs: Long = DEFAULT_DEBOUNCE_MS
    ) {
        val slotKey = slotKeyFor(snapshot.puzzle.variant, snapshot.isDaily)
        val epochCounter = epochFor(slotKey)

        synchronized(debounceLock) {
            debounceJobs.remove(slotKey)?.cancel()
            val epoch = epochCounter.incrementAndGet()
            debounceJobs[slotKey] =
                persistenceScope.launch {
                    delay(delayMs)
                    ioMutex.withLock {
                        if (epochCounter.get() == epoch) {
                            sessionRepository.saveSession(snapshot)
                        }
                    }
                }
        }
    }

    /**
     * Immediately persists an immutable [snapshot] on [persistenceScope] without waiting for the
     * debounce window, serialized against all other slot mutations.
     */
    fun flushNow(snapshot: SavedSession) {
        val slotKey = slotKeyFor(snapshot.puzzle.variant, snapshot.isDaily)
        val epochCounter = epochFor(slotKey)
        val epoch =
            synchronized(debounceLock) {
                debounceJobs.remove(slotKey)?.cancel()
                epochCounter.incrementAndGet()
            }

        persistenceScope.launch {
            ioMutex.withLock {
                if (epochCounter.get() == epoch) {
                    sessionRepository.saveSession(snapshot)
                }
            }
        }
    }

    /**
     * Atomically settles a won match on [persistenceScope], invalidating any pending save for the
     * same slot and evicting its cached encoded puzzle JSON after the SQLite transaction completes.
     */
    fun settleVictory(
        variant: VariantKind,
        difficulty: Difficulty,
        seconds: Int,
        seed: Long,
        mistakes: Int,
        hintsUsed: Int,
        isDaily: Boolean,
        dateStr: String,
        nowMillis: Long
    ) {
        val slotKey = slotKeyFor(variant, isDaily)
        synchronized(debounceLock) {
            debounceJobs.remove(slotKey)?.cancel()
            epochFor(slotKey).incrementAndGet()
        }

        persistenceScope.launch {
            ioMutex.withLock {
                recordsRepository.recordCompletion(
                    variant = variant,
                    difficulty = difficulty,
                    seconds = seconds,
                    seed = seed,
                    mistakes = mistakes,
                    hintsUsed = hintsUsed,
                    isDaily = isDaily,
                    dateStr = dateStr,
                    nowMillis = nowMillis
                )
                sessionRepository.evictEncodedPuzzleCache(slotKey)
            }
        }
    }

    /**
     * Atomically archives an abandoned [session] (when progressed) and clears its active slot —
     * including `"daily"` when abandoning a Daily Challenge.
     *
     * Runs the Room mutation inside [persistenceScope] so caller cancellation (e.g. Back during
     * suspension) can never leave an archived match with an uncleared active slot.
     */
    suspend fun archiveAndClearSession(
        session: SavedSession,
        dateStr: String,
        nowMillis: Long
    ) {
        val slotKey = slotKeyFor(session.puzzle.variant, session.isDaily)
        synchronized(debounceLock) {
            debounceJobs.remove(slotKey)?.cancel()
            epochFor(slotKey).incrementAndGet()
        }

        persistenceScope.async {
            ioMutex.withLock {
                recordsRepository.recordAbandonedGame(
                    variant = session.puzzle.variant,
                    difficulty = session.puzzle.difficulty,
                    seed = session.puzzle.seed,
                    seconds = session.elapsedSeconds,
                    mistakes = session.mistakes,
                    hintsUsed = session.hintsUsed,
                    givens = session.puzzle.givens,
                    values = session.values,
                    notes = session.notes,
                    isDaily = session.isDaily,
                    dateStr = dateStr,
                    nowMillis = nowMillis
                )

                if (session.isDaily) {
                    sessionRepository.clearDailySession()
                } else {
                    sessionRepository.clearVariantSession(session.puzzle.variant)
                }
            }
        }.await()
    }

    /**
     * Atomically archives and clears any prior normal-mode session for [variant] right before
     * replacing it with a freshly generated puzzle, serialized under [ioMutex].
     *
     * [shouldProceed] is re-checked inside [ioMutex] so a launch superseded while waiting for the
     * lock never archives or deletes the active slot.
     */
    suspend fun archiveOverwrittenNormalVariant(
        variant: VariantKind,
        nowMillis: Long,
        shouldProceed: () -> Boolean = { true }
    ) {
        val slotKey = SavedSession.variantSlotKey(variant)
        if (!shouldProceed()) return

        persistenceScope.async {
            ioMutex.withLock {
                if (!shouldProceed()) return@withLock
                synchronized(debounceLock) {
                    debounceJobs.remove(slotKey)?.cancel()
                    epochFor(slotKey).incrementAndGet()
                }

                val overwritten = sessionRepository.getVariantSession(variant) ?: return@withLock
                recordsRepository.recordAbandonedGame(
                    variant = overwritten.puzzle.variant,
                    difficulty = overwritten.puzzle.difficulty,
                    seed = overwritten.puzzle.seed,
                    seconds = overwritten.elapsedSeconds,
                    mistakes = overwritten.mistakes,
                    hintsUsed = overwritten.hintsUsed,
                    givens = overwritten.puzzle.givens,
                    values = overwritten.values,
                    notes = overwritten.notes,
                    isDaily = false,
                    nowMillis = nowMillis
                )
                sessionRepository.clearVariantSession(variant)
            }
        }.await()
    }

    /**
     * Cancels un-fired debounced saves without disturbing already-queued flushes or settlements.
     * When [slotKey] is provided, only that slot's debounce job is cancelled.
     */
    fun cancelPendingDebounce(slotKey: String? = null) {
        synchronized(debounceLock) {
            if (slotKey != null) {
                debounceJobs.remove(slotKey)?.cancel()
            } else {
                debounceJobs.values.forEach { it.cancel() }
                debounceJobs.clear()
            }
        }
    }

    private fun slotKeyFor(
        variant: VariantKind,
        isDaily: Boolean
    ): String = if (isDaily) SavedSession.DAILY_SLOT_KEY else SavedSession.variantSlotKey(variant)

    private fun epochFor(slotKey: String): AtomicLong = slotEpochs.computeIfAbsent(slotKey) { AtomicLong(0L) }

    companion object {
        const val DEFAULT_DEBOUNCE_MS = 350L
    }
}
