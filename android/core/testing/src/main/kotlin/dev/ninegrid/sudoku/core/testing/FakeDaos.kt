package dev.ninegrid.sudoku.core.testing

import dev.ninegrid.sudoku.core.data.db.ActiveSessionEntity
import dev.ninegrid.sudoku.core.data.db.ActiveSessionSummaryRow
import dev.ninegrid.sudoku.core.data.db.BookmarkDao
import dev.ninegrid.sudoku.core.data.db.BookmarkEntity
import dev.ninegrid.sudoku.core.data.db.DailyCompletionDao
import dev.ninegrid.sudoku.core.data.db.DailyCompletionEntity
import dev.ninegrid.sudoku.core.data.db.LessonProgressDao
import dev.ninegrid.sudoku.core.data.db.LessonProgressEntity
import dev.ninegrid.sudoku.core.data.db.MatchRecordDao
import dev.ninegrid.sudoku.core.data.db.MatchRecordEntity
import dev.ninegrid.sudoku.core.data.db.SessionDao
import dev.ninegrid.sudoku.core.data.db.StatBucketDao
import dev.ninegrid.sudoku.core.data.db.StatBucketEntity
import dev.ninegrid.sudoku.core.data.db.TransactionRunner
import dev.ninegrid.sudoku.core.data.repository.AcademyProgressRepository
import dev.ninegrid.sudoku.core.data.repository.RecordsRepository
import dev.ninegrid.sudoku.core.data.repository.SessionRepository
import dev.ninegrid.sudoku.core.data.time.LocalDateMonitor
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.VariantKind
import java.time.Clock
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.map

/** Pass-through [TransactionRunner] executing transaction blocks inline during JVM unit tests. */
class FakeTransactionRunner : TransactionRunner {
    override suspend fun <T> runInTransaction(block: suspend () -> T): T = block()
}

/** In-memory [SessionDao] tracking write counts and supporting Room's summary projection query. */
class FakeSessionDao : SessionDao {
    private val items = MutableStateFlow<Map<String, ActiveSessionEntity>>(emptyMap())

    var upsertCount: Int = 0
        private set

    override fun observeAll(): Flow<List<ActiveSessionEntity>> = items.map { map -> map.values.sortedByDescending { it.savedAt } }

    override fun observeSummaries(): Flow<List<ActiveSessionSummaryRow>> = items.map { map ->
        map.values
            .sortedByDescending { it.savedAt }
            .map { entity ->
                ActiveSessionSummaryRow(
                    slotKey = entity.slotKey,
                    variant = entity.variant,
                    difficulty = entity.difficulty,
                    seed = entity.seed,
                    progressPct = entity.progressPct,
                    elapsedSeconds = entity.elapsedSeconds,
                    mistakes = entity.mistakes,
                    hintsUsed = entity.hintsUsed,
                    isDaily = entity.isDaily,
                    dailyDate = entity.dailyDate,
                    savedAt = entity.savedAt
                )
            }
    }

    override suspend fun getBySlot(slotKey: String): ActiveSessionEntity? = items.value[slotKey]

    override suspend fun upsert(entity: ActiveSessionEntity) {
        upsertCount += 1
        items.value = items.value + (entity.slotKey to entity)
    }

    override suspend fun deleteBySlot(slotKey: String) {
        items.value = items.value - slotKey
    }
}

/** In-memory [MatchRecordDao] matching Room's newest-first ordering, trimming, and best-time lookup. */
class FakeMatchRecordDao : MatchRecordDao {
    private val items = MutableStateFlow<List<MatchRecordEntity>>(emptyList())

    override fun observeAll(): Flow<List<MatchRecordEntity>> = items.map { list -> list.sortedByDescending { it.finishedAt } }

    override suspend fun insert(entity: MatchRecordEntity) {
        // Mirror Room's OnConflictStrategy.REPLACE by replacing any existing row with the same ID.
        items.value = listOf(entity) + items.value.filterNot { it.id == entity.id }
    }

    override suspend fun trimToLatest(limit: Int) {
        items.value = items.value.sortedByDescending { it.finishedAt }.take(limit)
    }

    override suspend fun findBestWonSeconds(
        variant: VariantKind,
        difficulty: Difficulty,
        seed: Long,
        outcome: MatchOutcome
    ): Int? = items.value
        .filter {
            it.outcome == outcome &&
                it.variant == variant &&
                it.difficulty == difficulty &&
                it.seed == seed
        }
        .minOfOrNull { it.seconds }
}

/** In-memory [BookmarkDao] keyed by canonical `(variant:difficulty:seed)` strings. */
class FakeBookmarkDao : BookmarkDao {
    private val items = MutableStateFlow<Map<String, BookmarkEntity>>(emptyMap())

    override fun observeAll(): Flow<List<BookmarkEntity>> = items.map { map -> map.values.sortedByDescending { it.createdAt } }

    override fun observeExists(key: String): Flow<Boolean> = items.map { key in it }

    override suspend fun getByKey(key: String): BookmarkEntity? = items.value[key]

    override suspend fun upsert(entity: BookmarkEntity) {
        items.value = items.value + (entity.key to entity)
    }

    override suspend fun deleteByKey(key: String) {
        items.value = items.value - key
    }
}

/** In-memory [StatBucketDao] backing the 5×4 conquest matrix. */
class FakeStatBucketDao : StatBucketDao {
    private val items = MutableStateFlow<Map<String, StatBucketEntity>>(emptyMap())

    override fun observeAll(): Flow<List<StatBucketEntity>> = items.map { it.values.toList() }

    override suspend fun getByKey(key: String): StatBucketEntity? = items.value[key]

    override suspend fun upsert(entity: StatBucketEntity) {
        items.value = items.value + (entity.key to entity)
    }
}

/** In-memory [DailyCompletionDao] matching Room's ascending date query and ignore-on-conflict semantics. */
class FakeDailyCompletionDao : DailyCompletionDao {
    private val items = MutableStateFlow<Map<String, DailyCompletionEntity>>(emptyMap())

    override fun observeDates(): Flow<List<String>> = items.map { it.keys.sorted() }

    override suspend fun upsert(entity: DailyCompletionEntity) {
        if (entity.date !in items.value) {
            items.value = items.value + (entity.date to entity)
        }
    }
}

/** In-memory [LessonProgressDao] persisting mastered Techniques Academy lesson IDs and timestamps. */
class FakeLessonProgressDao : LessonProgressDao {
    private val items = MutableStateFlow<Map<String, Long>>(emptyMap())

    override fun observeCompletedIds(): Flow<List<String>> = items.map { it.keys.sorted() }

    override suspend fun upsert(entity: LessonProgressEntity) {
        items.value = items.value + (entity.lessonId to entity.completedAt)
    }

    /** Returns the recorded completion timestamp for [lessonId], or `null` if not mastered. */
    fun completedAt(lessonId: String): Long? = items.value[lessonId]
}

/**
 * Convenience container wiring all shared in-memory DAOs, a deterministic [Clock], and production
 * repository instances for JVM unit tests across `:core:data` and `:feature:*`.
 */
class InMemoryDataFixtures(
    val clock: MutableClock = MutableClock(),
    defaultDispatcher: CoroutineDispatcher = Dispatchers.Default
) {
    val sessionDao = FakeSessionDao()
    val matchDao = FakeMatchRecordDao()
    val bookmarkDao = FakeBookmarkDao()
    val statDao = FakeStatBucketDao()
    val dailyDao = FakeDailyCompletionDao()
    val lessonDao = FakeLessonProgressDao()
    val transactionRunner = FakeTransactionRunner()
    val dateMonitor = LocalDateMonitor(clock)

    val sessionRepo = SessionRepository(sessionDao, dailyDao, defaultDispatcher)
    val recordsRepo = RecordsRepository(
        transactionRunner = transactionRunner,
        matchRecordDao = matchDao,
        bookmarkDao = bookmarkDao,
        statBucketDao = statDao,
        dailyCompletionDao = dailyDao,
        sessionDao = sessionDao,
        clock = clock
    )
    val academyRepo = AcademyProgressRepository(lessonDao, clock)
}
