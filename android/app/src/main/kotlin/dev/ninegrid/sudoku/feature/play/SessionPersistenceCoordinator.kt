package dev.ninegrid.sudoku.feature.play

import dev.ninegrid.sudoku.core.data.di.ApplicationScope
import dev.ninegrid.sudoku.core.data.repository.RecordsRepository
import dev.ninegrid.sudoku.core.data.repository.SessionRepository
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.VariantKind
import java.util.concurrent.atomic.AtomicLong
import javax.inject.Inject
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * Serializes all active-session Room writes, clears, abandoned-match archives, and victory
 * settlements behind a single [Mutex] and monotonic [writeEpoch].
 *
 * Guarantees that:
 * - A debounced edit or in-flight [flushNow] can NEVER overtake [settleVictory] or
 *   [archiveAndClearSession] and resurrect a solved/abandoned puzzle on Home;
 * - Fire-and-forget commits execute on [persistenceScope] (`@ApplicationScope`) so Predictive Back
 *   or ViewModel teardown never cancels SQLite persistence mid-flight.
 */
class SessionPersistenceCoordinator @Inject constructor(
    private val sessionRepository: SessionRepository,
    private val recordsRepository: RecordsRepository,
    @param:ApplicationScope private val persistenceScope: CoroutineScope
) {
    private val ioMutex = Mutex()
    private val writeEpoch = AtomicLong(0L)
    private var debounceJob: Job? = null

    /**
     * Coalesces rapid digit/note edits before hitting JSON encoding and Room WAL fsync.
     *
     * Any subsequent [flushNow], [settleVictory], or archive operation advances [writeEpoch],
     * cancelling or invalidating this pending write cleanly.
     */
    fun scheduleDebouncedSave(
        snapshot: SavedSession,
        delayMs: Long = DEFAULT_DEBOUNCE_MS
    ) {
        debounceJob?.cancel()
        val epoch = writeEpoch.incrementAndGet()
        debounceJob = persistenceScope.launch {
            delay(delayMs)
            ioMutex.withLock {
                if (writeEpoch.get() == epoch) {
                    sessionRepository.saveSession(snapshot)
                }
            }
        }
    }

    /**
     * Immediately persists an immutable [snapshot] on [persistenceScope] without waiting for the
     * debounce window, serialized against all other slot mutations.
     */
    fun flushNow(snapshot: SavedSession) {
        debounceJob?.cancel()
        debounceJob = null
        val epoch = writeEpoch.incrementAndGet()

        persistenceScope.launch {
            ioMutex.withLock {
                if (writeEpoch.get() == epoch) {
                    sessionRepository.saveSession(snapshot)
                }
            }
        }
    }

    /**
     * Atomically settles a won match on [persistenceScope], invalidating any pending save and
     * evicting the slot's cached encoded puzzle JSON after the SQLite transaction completes.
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
        debounceJob?.cancel()
        debounceJob = null
        writeEpoch.incrementAndGet()

        val slotKey = if (isDaily) {
            SavedSession.DAILY_SLOT_KEY
        } else {
            SavedSession.variantSlotKey(variant)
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
     * Archives an abandoned [session] (when progressed) and clears its active slot — including
     * `"daily"` when abandoning a Daily Challenge so Home no longer reports it as in-progress.
     */
    suspend fun archiveAndClearSession(
        session: SavedSession,
        dateStr: String,
        nowMillis: Long
    ) {
        debounceJob?.cancel()
        debounceJob = null
        writeEpoch.incrementAndGet()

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
    }

    /**
     * Archives and clears any prior normal-mode session for [variant] right before replacing it
     * with a freshly generated puzzle, serialized under [ioMutex].
     */
    suspend fun archiveOverwrittenNormalVariant(
        variant: VariantKind,
        nowMillis: Long
    ) {
        debounceJob?.cancel()
        debounceJob = null
        writeEpoch.incrementAndGet()

        ioMutex.withLock {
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
    }

    /** Cancels any un-fired debounced save without disturbing already-queued flushes or settlements. */
    fun cancelPendingDebounce() {
        debounceJob?.cancel()
        debounceJob = null
    }

    companion object {
        const val DEFAULT_DEBOUNCE_MS = 350L
    }
}
