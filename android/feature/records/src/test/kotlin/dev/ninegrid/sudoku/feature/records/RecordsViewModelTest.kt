package dev.ninegrid.sudoku.feature.records

import dev.ninegrid.sudoku.core.data.db.ActiveSessionEntity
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
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.VariantKind
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class RecordsViewModelTest {
    private val mainDispatcher = StandardTestDispatcher()

    @Before
    fun setUp() {
        Dispatchers.setMain(mainDispatcher)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    @Test
    fun `computes conquest totals, fastest variant, academy mastery, and 28-day daily window`() =
        runTest(mainDispatcher) {
            val today = DailySeed.todayDateString()
            val statDao = FakeStatDao()
            val dailyDao = FakeDailyDao()
            val lessonDao = FakeLessonDao()
            val tx =
                object : TransactionRunner {
                    override suspend fun <T> runInTransaction(block: suspend () -> T): T = block()
                }

            statDao.upsert(StatBucketEntity("Classic:Easy", "Classic", "Easy", completedCount = 2, bestSeconds = 110))
            statDao.upsert(StatBucketEntity("Diagonal:Medium", "Diagonal", "Medium", completedCount = 1, bestSeconds = 75))
            dailyDao.upsert(DailyCompletionEntity(today, 1_000L))
            dailyDao.upsert(DailyCompletionEntity("2020-01-01", 500L)) // Outside 28-day window
            lessonDao.upsert(LessonProgressEntity("naked-single", 1_000L))

            val recordsRepo = RecordsRepository(tx, FakeMatchDao(), FakeBookmarkDao(), statDao, dailyDao, FakeSessionDao())
            val academyRepo = AcademyProgressRepository(lessonDao)

            val vm = RecordsViewModel(recordsRepo, academyRepo)
            val state = vm.uiState.first { it.totalSolved == 3 && it.masteredLessons == 1 }

            assertEquals(2, state.conqueredSlots)
            assertEquals(3, state.totalSolved)
            assertEquals(75, state.fastestSeconds)
            assertEquals(VariantKind.Diagonal, state.fastestVariant)
            assertEquals(28, state.last28Days.size)
            assertEquals(1, state.dailyCompletedInWindow)
        }

    private class FakeSessionDao : SessionDao {
        private val items = MutableStateFlow<Map<String, ActiveSessionEntity>>(emptyMap())

        override fun observeAll(): Flow<List<ActiveSessionEntity>> = items.map { it.values.toList() }

        override suspend fun getBySlot(slotKey: String): ActiveSessionEntity? = null

        override suspend fun upsert(entity: ActiveSessionEntity) = Unit

        override suspend fun deleteBySlot(slotKey: String) = Unit
    }

    private class FakeMatchDao : MatchRecordDao {
        private val items = MutableStateFlow<List<MatchRecordEntity>>(emptyList())

        override fun observeAll(): Flow<List<MatchRecordEntity>> = items

        override suspend fun insert(entity: MatchRecordEntity) = Unit

        override suspend fun trimToLatest(limit: Int) = Unit

        override suspend fun findBestWonSeconds(
            variant: String,
            difficulty: String,
            seed: Long,
        ): Int? = null
    }

    private class FakeBookmarkDao : BookmarkDao {
        private val items = MutableStateFlow<Map<String, BookmarkEntity>>(emptyMap())

        override fun observeAll(): Flow<List<BookmarkEntity>> = items.map { it.values.toList() }

        override fun observeExists(key: String): Flow<Boolean> = items.map { key in it }

        override suspend fun getByKey(key: String): BookmarkEntity? = null

        override suspend fun upsert(entity: BookmarkEntity) = Unit

        override suspend fun deleteByKey(key: String) = Unit
    }

    private class FakeStatDao : StatBucketDao {
        private val items = MutableStateFlow<Map<String, StatBucketEntity>>(emptyMap())

        override fun observeAll(): Flow<List<StatBucketEntity>> = items.map { it.values.toList() }

        override suspend fun getByKey(key: String): StatBucketEntity? = items.value[key]

        override suspend fun upsert(entity: StatBucketEntity) {
            items.value = items.value + (entity.key to entity)
        }
    }

    private class FakeDailyDao : DailyCompletionDao {
        private val items = MutableStateFlow<Map<String, DailyCompletionEntity>>(emptyMap())

        override fun observeDates(): Flow<List<String>> = items.map { it.keys.sorted() }

        override suspend fun upsert(entity: DailyCompletionEntity) {
            items.value = items.value + (entity.date to entity)
        }
    }

    private class FakeLessonDao : LessonProgressDao {
        private val items = MutableStateFlow<Set<String>>(emptySet())

        override fun observeCompletedIds(): Flow<List<String>> = items.map { it.sorted() }

        override suspend fun upsert(entity: LessonProgressEntity) {
            items.value = items.value + entity.lessonId
        }
    }
}
