package dev.ninegrid.sudoku.core.data.repository

import dev.ninegrid.sudoku.core.data.db.ActiveSessionEntity
import dev.ninegrid.sudoku.core.data.db.DailyCompletionDao
import dev.ninegrid.sudoku.core.data.db.SessionDao
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.VariantKind
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/**
 * Repository managing active unfinished Sudoku sessions with isolated slots:
 * - `"daily"` holds today's Daily Challenge progress;
 * - `"variant:<VariantKind>"` holds each variant's independent normal-mode progress.
 */
@Singleton
class SessionRepository @Inject constructor(
    private val sessionDao: SessionDao,
    private val dailyCompletionDao: DailyCompletionDao,
) {

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    /** Observes all unfinished per-variant normal sessions keyed by [VariantKind]. */
    fun observeByVariant(): Flow<Map<VariantKind, SavedSession>> {
        return sessionDao.observeAll().map { entities ->
            buildMap {
                for (entity in entities) {
                    if (entity.isDaily) continue
                    val decoded = entity.toModelOrNull() ?: continue
                    put(decoded.puzzle.variant, decoded)
                }
            }
        }
    }

    /**
     * Observes the single most recently saved unfinished session across all 5 variants and
     * today's uncompleted Daily Challenge (ranked strictly by [SavedSession.savedAt]).
     */
    fun observePrimarySession(todayDate: String): Flow<SavedSession?> {
        val todayInfo = DailySeed.dailyInfo(todayDate)

        return combine(
            sessionDao.observeAll(),
            dailyCompletionDao.observeDates(),
        ) { entities, completedDates ->
            val dailyCompleted = todayDate in completedDates
            val candidates = ArrayList<SavedSession>()

            for (entity in entities) {
                val session = entity.toModelOrNull() ?: continue
                if (session.isDaily) {
                    if (!dailyCompleted && session.puzzle.seed == todayInfo.seed) {
                        candidates.add(session)
                    }
                } else {
                    candidates.add(session)
                }
            }

            candidates.maxByOrNull { it.savedAt }
        }
    }

    /**
     * Observes today's isolated Daily Challenge save independently of [observePrimarySession],
     * returning `null` once today's daily is completed or if the stored daily seed is stale.
     */
    fun observeTodayDailySession(todayDate: String): Flow<SavedSession?> {
        val todayInfo = DailySeed.dailyInfo(todayDate)

        return combine(
            sessionDao.observeAll(),
            dailyCompletionDao.observeDates(),
        ) { entities, completedDates ->
            if (todayDate in completedDates) return@combine null
            entities.firstOrNull { it.slotKey == SavedSession.DAILY_SLOT_KEY }
                ?.toModelOrNull()
                ?.takeIf { it.isDaily && it.puzzle.seed == todayInfo.seed }
        }
    }

    /** Loads the saved normal-mode session for [variant], if any. */
    suspend fun getVariantSession(variant: VariantKind): SavedSession? {
        return sessionDao.getBySlot(SavedSession.variantSlotKey(variant))?.toModelOrNull()
    }

    /** Loads today's Daily Challenge session only when its seed matches [expectedSeed]. */
    suspend fun getDailySession(expectedSeed: Long? = null): SavedSession? {
        val session = sessionDao.getBySlot(SavedSession.DAILY_SLOT_KEY)?.toModelOrNull() ?: return null
        if (!session.isDaily) return null
        if (expectedSeed != null && session.puzzle.seed != expectedSeed) return null
        return session
    }

    /** Persists or replaces an active session in its designated daily or per-variant slot. */
    suspend fun saveSession(session: SavedSession) {
        val slotKey = if (session.isDaily) {
            SavedSession.DAILY_SLOT_KEY
        } else {
            SavedSession.variantSlotKey(session.puzzle.variant)
        }

        val entity = ActiveSessionEntity(
            slotKey = slotKey,
            puzzleJson = json.encodeToString(session.puzzle),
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
        sessionDao.deleteBySlot(SavedSession.variantSlotKey(variant))
    }

    /** Deletes the isolated Daily Challenge saved slot. */
    suspend fun clearDailySession() {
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
