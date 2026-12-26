package dev.ninegrid.sudoku.core.data.repository

import dev.ninegrid.sudoku.core.data.db.ActiveSessionEntity
import dev.ninegrid.sudoku.core.data.db.DailyCompletionDao
import dev.ninegrid.sudoku.core.data.db.SessionDao
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.VariantKind
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Coalesced snapshot of all active unfinished sessions plus today's Daily Challenge seal.
 *
 * Emitted from a single combined Room query so consumers like `HomeViewModel` decode each
 * `ActiveSessionEntity` at most once off the Main thread.
 */
data class SessionOverview(
    val primarySession: SavedSession? = null,
    val sessionsByVariant: Map<VariantKind, SavedSession> = emptyMap(),
    val todayDailySession: SavedSession? = null,
    val dailyCompleted: Boolean = false,
)

/**
 * Repository managing active unfinished Sudoku sessions with isolated slots:
 * - `"daily"` holds today's Daily Challenge progress;
 * - `"variant:<VariantKind>"` holds each variant's independent normal-mode progress.
 *
 * All JSON serialization/deserialization runs off the Main thread (`Dispatchers.Default`),
 * and the immutable `Puzzle` payload JSON is cached per slot to avoid re-encoding on every edit.
 */
@Singleton
class SessionRepository
    @Inject
    constructor(
        private val sessionDao: SessionDao,
        private val dailyCompletionDao: DailyCompletionDao,
    ) {
        private val json =
            Json {
                ignoreUnknownKeys = true
                encodeDefaults = true
            }

        /** Per-slot cache of `(Puzzle identity -> encoded puzzleJson)` avoiding repeated Puzzle serialization. */
        private val encodedPuzzleCache = ConcurrentHashMap<String, Pair<Puzzle, String>>()

        /**
         * Observes the unified session overview (primary session, per-variant map, today's daily save,
         * and daily completion flag) from a single combined Room observation decoded on `Dispatchers.Default`.
         */
        fun observeSessionOverview(todayDate: String): Flow<SessionOverview> {
            val todayInfo = DailySeed.dailyInfo(todayDate)

            return combine(
                sessionDao.observeAll(),
                dailyCompletionDao.observeDates(),
            ) { entities, completedDates ->
                val dailyCompleted = todayDate in completedDates
                val byVariant = LinkedHashMap<VariantKind, SavedSession>(entities.size)
                var todayDaily: SavedSession? = null
                var primary: SavedSession? = null

                for (entity in entities) {
                    val session = entity.toModelOrNull() ?: continue
                    if (session.isDaily) {
                        if (!dailyCompleted &&
                            entity.slotKey == SavedSession.DAILY_SLOT_KEY &&
                            session.puzzle.seed == todayInfo.seed
                        ) {
                            todayDaily = session
                            if (primary == null || session.savedAt > primary.savedAt) {
                                primary = session
                            }
                        }
                    } else {
                        byVariant[session.puzzle.variant] = session
                        if (primary == null || session.savedAt > primary.savedAt) {
                            primary = session
                        }
                    }
                }

                SessionOverview(
                    primarySession = primary,
                    sessionsByVariant = byVariant,
                    todayDailySession = todayDaily,
                    dailyCompleted = dailyCompleted,
                )
            }.flowOn(Dispatchers.Default)
        }

        /** Observes all unfinished per-variant normal sessions keyed by [VariantKind]. */
        fun observeByVariant(): Flow<Map<VariantKind, SavedSession>> =
            sessionDao
                .observeAll()
                .map { entities ->
                    buildMap {
                        for (entity in entities) {
                            if (entity.isDaily) continue
                            val decoded = entity.toModelOrNull() ?: continue
                            put(decoded.puzzle.variant, decoded)
                        }
                    }
                }.flowOn(Dispatchers.Default)

        /**
         * Observes the single most recently saved unfinished session across all 5 variants and
         * today's uncompleted Daily Challenge (ranked strictly by [SavedSession.savedAt]).
         */
        fun observePrimarySession(todayDate: String): Flow<SavedSession?> = observeSessionOverview(todayDate).map { it.primarySession }

        /**
         * Observes today's isolated Daily Challenge save independently of [observePrimarySession],
         * returning `null` once today's daily is completed or if the stored daily seed is stale.
         */
        fun observeTodayDailySession(todayDate: String): Flow<SavedSession?> = observeSessionOverview(todayDate).map { it.todayDailySession }

        /** Loads the saved normal-mode session for [variant], decoding JSON off the Main thread. */
        suspend fun getVariantSession(variant: VariantKind): SavedSession? {
            val entity = sessionDao.getBySlot(SavedSession.variantSlotKey(variant)) ?: return null
            return withContext(Dispatchers.Default) { entity.toModelOrNull() }
        }

        /** Loads today's Daily Challenge session only when its seed matches [expectedSeed]. */
        suspend fun getDailySession(expectedSeed: Long? = null): SavedSession? {
            val entity = sessionDao.getBySlot(SavedSession.DAILY_SLOT_KEY) ?: return null
            val session = withContext(Dispatchers.Default) { entity.toModelOrNull() } ?: return null
            if (!session.isDaily) return null
            if (expectedSeed != null && session.puzzle.seed != expectedSeed) return null
            return session
        }

        /**
         * Persists or replaces an active session in its designated daily or per-variant slot.
         *
         * Caches the immutable `puzzleJson` per slot so repeated saves only encode `values` and `notes`.
         * Callers run on `ApplicationScope` (`Dispatchers.IO`), avoiding extra thread hops here.
         */
        suspend fun saveSession(session: SavedSession) {
            val slotKey =
                if (session.isDaily) {
                    SavedSession.DAILY_SLOT_KEY
                } else {
                    SavedSession.variantSlotKey(session.puzzle.variant)
                }

            val cached = encodedPuzzleCache[slotKey]
            val puzzleJson =
                if (cached != null && cached.first === session.puzzle) {
                    cached.second
                } else {
                    val encoded = json.encodeToString(session.puzzle)
                    encodedPuzzleCache[slotKey] = session.puzzle to encoded
                    encoded
                }

            val entity =
                ActiveSessionEntity(
                    slotKey = slotKey,
                    puzzleJson = puzzleJson,
                    valuesJson = json.encodeToString(session.values),
                    notesJson = json.encodeToString(session.notes),
                    elapsedSeconds = session.elapsedSeconds.coerceAtLeast(0),
                    mistakes = session.mistakes.coerceAtLeast(0),
                    hintsUsed = session.hintsUsed.coerceAtLeast(0),
                    isDaily = session.isDaily,
                    savedAt = session.savedAt,
                )

            sessionDao.upsert(entity)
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

        private fun ActiveSessionEntity.toModelOrNull(): SavedSession? {
            return try {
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
                    savedAt = savedAt,
                )
            } catch (_: Throwable) {
                null
            }
        }
    }
