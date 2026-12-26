package dev.ninegrid.sudoku.core.data.repository

import dev.ninegrid.sudoku.core.data.db.ActiveSessionEntity
import dev.ninegrid.sudoku.core.data.db.ActiveSessionSummaryRow
import dev.ninegrid.sudoku.core.data.db.DailyCompletionDao
import dev.ninegrid.sudoku.core.data.db.SessionDao
import dev.ninegrid.sudoku.core.model.BoardGeometry
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.SavedSessionSummary
import dev.ninegrid.sudoku.core.model.VariantKind
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerializationException
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/**
 * Coalesced lightweight snapshot of all active unfinished sessions plus today's Daily Challenge seal.
 *
 * Projected directly from SQLite metadata columns via [SessionDao.observeSummaries] so Home and
 * Launch Config never deserialize full 81-cell `Puzzle` JSON blobs on every Play move.
 */
data class SessionOverview(
    val primarySession: SavedSessionSummary? = null,
    val sessionsByVariant: Map<VariantKind, SavedSessionSummary> = emptyMap(),
    val todayDailySession: SavedSessionSummary? = null,
    val dailyCompleted: Boolean = false
)

/**
 * Repository managing active unfinished Sudoku sessions with isolated slots:
 * - `"daily"` holds today's Daily Challenge progress;
 * - `"variant:<VariantKind>"` holds each variant's independent normal-mode progress.
 *
 * Overview streams read pure SQLite metadata columns with zero JSON parsing. Full `Puzzle` JSON
 * serialization/deserialization runs off the Main thread only when saving or resuming a session,
 * and the immutable `Puzzle` JSON is cached per slot to avoid re-encoding on every edit.
 */
@Singleton
class SessionRepository(
    private val sessionDao: SessionDao,
    private val dailyCompletionDao: DailyCompletionDao,
    private val defaultDispatcher: CoroutineDispatcher = Dispatchers.Default
) {
    @Inject
    constructor(
        sessionDao: SessionDao,
        dailyCompletionDao: DailyCompletionDao
    ) : this(sessionDao, dailyCompletionDao, Dispatchers.Default)
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    /** Per-slot cache of `(Puzzle identity -> encoded puzzleJson)` avoiding repeated Puzzle serialization. */
    private val encodedPuzzleCache = ConcurrentHashMap<String, Pair<Puzzle, String>>()

    /**
     * Observes the unified session overview reactively across active session edits, daily
     * completions, and calendar day changes emitted by [todayDateFlow].
     */
    fun observeSessionOverview(todayDateFlow: Flow<String>): Flow<SessionOverview> = combine(
        sessionDao.observeSummaries(),
        dailyCompletionDao.observeDates(),
        todayDateFlow
    ) { rows, completedDates, todayDate ->
        val todayInfo = DailySeed.dailyInfo(todayDate)
        val dailyCompleted = todayDate in completedDates
        val byVariant = LinkedHashMap<VariantKind, SavedSessionSummary>(rows.size)
        var todayDaily: SavedSessionSummary? = null
        var primary: SavedSessionSummary? = null

        for (row in rows) {
            val summary = row.toSummary()
            if (summary.isDaily) {
                val matchesToday =
                    row.slotKey == SavedSession.DAILY_SLOT_KEY &&
                        summary.seed == todayInfo.seed &&
                        (summary.dailyDate == null || summary.dailyDate == todayDate)

                if (!dailyCompleted && matchesToday) {
                    todayDaily = summary
                    if (primary == null || summary.savedAt > primary.savedAt) {
                        primary = summary
                    }
                }
            } else {
                byVariant[summary.variant] = summary
                if (primary == null || summary.savedAt > primary.savedAt) {
                    primary = summary
                }
            }
        }

        SessionOverview(
            primarySession = primary,
            sessionsByVariant = byVariant,
            todayDailySession = todayDaily,
            dailyCompleted = dailyCompleted
        )
    }.flowOn(defaultDispatcher)

    /** Convenience overload observing a single fixed [todayDate]. */
    fun observeSessionOverview(todayDate: String): Flow<SessionOverview> = observeSessionOverview(flowOf(todayDate))

    /**
     * Observes the single most recently saved unfinished session summary across all 5 variants and
     * today's uncompleted Daily Challenge (ranked strictly by [SavedSessionSummary.savedAt]).
     */
    fun observePrimarySession(todayDateFlow: Flow<String>): Flow<SavedSessionSummary?> = observeSessionOverview(todayDateFlow).map { it.primarySession }

    /**
     * Observes today's isolated Daily Challenge summary independently of [observePrimarySession],
     * returning `null` once today's daily is completed or if the stored daily seed is stale.
     */
    fun observeTodayDailySession(todayDateFlow: Flow<String>): Flow<SavedSessionSummary?> = observeSessionOverview(todayDateFlow).map { it.todayDailySession }

    /** Loads the saved normal-mode session for [variant], decoding JSON off the Main thread. */
    suspend fun getVariantSession(variant: VariantKind): SavedSession? {
        val entity = sessionDao.getBySlot(SavedSession.variantSlotKey(variant)) ?: return null
        return withContext(defaultDispatcher) { entity.toModelOrNull() }
    }

    /** Loads the saved Daily Challenge session, optionally enforcing [expectedSeed]. */
    suspend fun getDailySession(expectedSeed: Long? = null): SavedSession? {
        val entity = sessionDao.getBySlot(SavedSession.DAILY_SLOT_KEY) ?: return null
        val session = withContext(defaultDispatcher) { entity.toModelOrNull() } ?: return null
        if (!session.isDaily) return null
        if (expectedSeed != null && session.puzzle.seed != expectedSeed) return null
        return session
    }

    /**
     * Persists or replaces an active session in its designated daily or per-variant slot.
     *
     * Caches the immutable `puzzleJson` per slot and stores precomputed `progressPct` plus variant
     * metadata columns so overview queries never parse JSON.
     */
    suspend fun saveSession(session: SavedSession) {
        val slotKey = if (session.isDaily) {
            SavedSession.DAILY_SLOT_KEY
        } else {
            SavedSession.variantSlotKey(session.puzzle.variant)
        }

        val cached = encodedPuzzleCache[slotKey]
        val puzzleJson = if (cached != null && cached.first === session.puzzle) {
            cached.second
        } else {
            val encoded = json.encodeToString(session.puzzle)
            encodedPuzzleCache[slotKey] = session.puzzle to encoded
            encoded
        }

        val entity = ActiveSessionEntity(
            slotKey = slotKey,
            variant = session.puzzle.variant,
            difficulty = session.puzzle.difficulty,
            seed = session.puzzle.seed,
            progressPct = BoardGeometry.computeProgressPct(session.puzzle.givens, session.values),
            puzzleJson = puzzleJson,
            valuesJson = json.encodeToString(session.values),
            notesJson = json.encodeToString(session.notes),
            elapsedSeconds = session.elapsedSeconds.coerceAtLeast(0),
            mistakes = session.mistakes.coerceAtLeast(0),
            hintsUsed = session.hintsUsed.coerceAtLeast(0),
            isDaily = session.isDaily,
            dailyDate = if (session.isDaily) session.dailyDate else null,
            savedAt = session.savedAt
        )

        sessionDao.upsert(entity)
    }

    /** Evicts the cached encoded puzzle JSON for [slotKey] after external slot deletion (e.g. victory settlement). */
    fun evictEncodedPuzzleCache(slotKey: String) {
        encodedPuzzleCache.remove(slotKey)
    }

    /** Deletes the normal-mode saved slot for [variant]. */
    suspend fun clearVariantSession(variant: VariantKind) {
        val key = SavedSession.variantSlotKey(variant)
        encodedPuzzleCache.remove(key)
        sessionDao.deleteBySlot(key)
    }

    /** Deletes the isolated Daily Challenge saved slot. */
    suspend fun clearDailySession() {
        encodedPuzzleCache.remove(SavedSession.DAILY_SLOT_KEY)
        sessionDao.deleteBySlot(SavedSession.DAILY_SLOT_KEY)
    }

    private fun ActiveSessionSummaryRow.toSummary(): SavedSessionSummary = SavedSessionSummary(
        variant = variant,
        difficulty = difficulty,
        seed = seed,
        progressPct = progressPct,
        elapsedSeconds = elapsedSeconds,
        mistakes = mistakes,
        hintsUsed = hintsUsed,
        isDaily = isDaily,
        dailyDate = dailyDate,
        savedAt = savedAt
    )

    private fun ActiveSessionEntity.toModelOrNull(): SavedSession? = try {
        val puzzle = json.decodeFromString<Puzzle>(puzzleJson)
        val values = json.decodeFromString<List<Int>>(valuesJson)
        val notes = json.decodeFromString<List<Int>>(notesJson)
        if (values.size != 81 || notes.size != 81) return null

        SavedSession(
            puzzle = puzzle,
            values = values,
            notes = notes,
            elapsedSeconds = elapsedSeconds,
            mistakes = mistakes,
            hintsUsed = hintsUsed,
            isDaily = isDaily,
            dailyDate = dailyDate,
            savedAt = savedAt
        )
    } catch (_: SerializationException) {
        null
    } catch (_: IllegalArgumentException) {
        null
    }
}
