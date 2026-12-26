package dev.ninegrid.sudoku.feature.home

import androidx.datastore.preferences.core.PreferenceDataStoreFactory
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
import dev.ninegrid.sudoku.core.data.preferences.UserPreferencesDataSource
import dev.ninegrid.sudoku.core.data.repository.AcademyProgressRepository
import dev.ninegrid.sudoku.core.data.repository.RecordsRepository
import dev.ninegrid.sudoku.core.data.repository.SessionRepository
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.SeedCodec
import dev.ninegrid.sudoku.core.model.VariantKind
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

@OptIn(ExperimentalCoroutinesApi::class)
class HomeViewModelTest {
    @get:Rule
    val tempFolder = TemporaryFolder()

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
    fun `validates custom seed inputs and rejects zero, overflow, or garbage cleanly`() =
        runTest(mainDispatcher) {
            val vm = createViewModel(backgroundScope)
            runCurrent()

            // Valid seed string or NineGrid share message succeeds.
            assertEquals(20261226L, vm.validateCustomSeed("20261226").seed)
            assertNull(vm.validateCustomSeed("20261226").error)

            assertEquals(
                448_607_352_125_436L,
                vm.validateCustomSeed("NineGrid · 无马步数独（进阶）#448607352125436").seed,
            )

            // Blank seed means random generation (valid with null seed).
            assertNull(vm.validateCustomSeed("   ").seed)
            assertNull(vm.validateCustomSeed("   ").error)

            // Zero, overflow, and non-numeric strings report an inline validation error.
            assertNotNull(vm.validateCustomSeed("0").error)
            assertNotNull(vm.validateCustomSeed((SeedCodec.MAX_SAFE_SEED + 1L).toString()).error)
            assertNotNull(vm.validateCustomSeed("abc-not-a-seed").error)
        }

    @Test
    fun `aggregates daily completion status, academy count, and conquest slots`() =
        runTest(mainDispatcher) {
            val today = DailySeed.todayDateString()
            val dailyDao = FakeDailyDao()
            val lessonDao = FakeLessonDao()
            val statDao = FakeStatDao()

            dailyDao.upsert(DailyCompletionEntity(today, 1_000L))
            lessonDao.upsert(LessonProgressEntity("naked-single", 1_000L))
            lessonDao.upsert(LessonProgressEntity("hidden-single", 1_001L))
            statDao.upsert(StatBucketEntity("Classic:Easy", "Classic", "Easy", completedCount = 3, bestSeconds = 95))

            val vm =
                createViewModel(
                    scope = backgroundScope,
                    dailyDao = dailyDao,
                    lessonDao = lessonDao,
                    statDao = statDao,
                )

            val state = vm.uiState.first { it.dailyCompleted && it.masteredLessonCount == 2 }
            assertTrue(state.dailyCompleted)
            assertEquals(2, state.masteredLessonCount)
            assertEquals(1, state.conqueredSlotCount)
            assertEquals(95, state.fastestSeconds)
            assertEquals(VariantKind.Classic, state.statsByKey["Classic:Easy"]?.variant)
            assertEquals(Difficulty.Easy, state.statsByKey["Classic:Easy"]?.difficulty)
        }

    @Test
    fun `hasDailyInProgress remains true even when a newer normal variant game becomes primary`() =
        runTest(mainDispatcher) {
            val today = DailySeed.todayDateString()
            val dailyInfo = DailySeed.dailyInfo(today)
            val sessionDao = FakeSessionDao()
            val dailyDao = FakeDailyDao()
            val sessionRepo = SessionRepository(sessionDao, dailyDao)

            val sol = List(81) { (it % 9) + 1 }
            val dailyPuzzle =
                dev.ninegrid.sudoku.core.model.Puzzle(
                    variant = dailyInfo.variant,
                    difficulty = dailyInfo.difficulty,
                    seed = dailyInfo.seed,
                    givens = List(81) { if (it == 0) 0 else sol[it] },
                    solution = sol,
                    report =
                        dev.ninegrid.sudoku.core.model
                            .DifficultyReport(dailyInfo.difficulty, 100, 1, false, 0, 0),
                )
            val classicPuzzle = dailyPuzzle.copy(variant = VariantKind.Classic, seed = 999L)

            // Start today's daily at t=1000, then play a newer Classic game at t=2000.
            sessionRepo.saveSession(
                dev.ninegrid.sudoku.core.model.SavedSession(
                    puzzle = dailyPuzzle,
                    values = dailyPuzzle.givens,
                    notes = List(81) { 0 },
                    elapsedSeconds = 42,
                    mistakes = 0,
                    hintsUsed = 0,
                    isDaily = true,
                    savedAt = 1_000L,
                ),
            )
            sessionRepo.saveSession(
                dev.ninegrid.sudoku.core.model.SavedSession(
                    puzzle = classicPuzzle,
                    values = classicPuzzle.givens,
                    notes = List(81) { 0 },
                    elapsedSeconds = 10,
                    mistakes = 0,
                    hintsUsed = 0,
                    isDaily = false,
                    savedAt = 2_000L,
                ),
            )

            val vm =
                createViewModel(
                    scope = backgroundScope,
                    dailyDao = dailyDao,
                    sessionDao = sessionDao,
                )

            val state = vm.uiState.first { it.primarySession != null }
            // Primary resume card points to newer Classic, yet Daily row still preserves its in-progress clock!
            assertEquals(VariantKind.Classic, state.primarySession?.puzzle?.variant)
            assertTrue(state.hasDailyInProgress)
            assertEquals(42, state.dailySessionElapsedSeconds)
        }

    private fun createViewModel(
        scope: kotlinx.coroutines.CoroutineScope,
        dailyDao: FakeDailyDao = FakeDailyDao(),
        lessonDao: FakeLessonDao = FakeLessonDao(),
        statDao: FakeStatDao = FakeStatDao(),
        sessionDao: FakeSessionDao = FakeSessionDao(),
    ): HomeViewModel {
        val matchDao = FakeMatchDao()
        val bookmarkDao = FakeBookmarkDao()
        val tx =
            object : TransactionRunner {
                override suspend fun <T> runInTransaction(block: suspend () -> T): T = block()
            }
        val sessionRepo = SessionRepository(sessionDao, dailyDao)
        val recordsRepo = RecordsRepository(tx, matchDao, bookmarkDao, statDao, dailyDao, sessionDao)
        val academyRepo = AcademyProgressRepository(lessonDao)
        val ds =
            PreferenceDataStoreFactory.create(
                scope = scope,
                produceFile = { File(tempFolder.newFolder("home_ds_${System.nanoTime()}"), "prefs.preferences_pb") },
            )
        return HomeViewModel(
            sessionRepository = sessionRepo,
            recordsRepository = recordsRepo,
            academyProgressRepository = academyRepo,
            preferencesDataSource = UserPreferencesDataSource(ds),
        )
    }

    private class FakeSessionDao : SessionDao {
        private val items = MutableStateFlow<Map<String, ActiveSessionEntity>>(emptyMap())

        override fun observeAll(): Flow<List<ActiveSessionEntity>> = items.map { it.values.toList() }

        override suspend fun getBySlot(slotKey: String): ActiveSessionEntity? = items.value[slotKey]

        override suspend fun upsert(entity: ActiveSessionEntity) {
            items.value = items.value + (entity.slotKey to entity)
        }

        override suspend fun deleteBySlot(slotKey: String) {
            items.value = items.value - slotKey
        }
    }

    private class FakeMatchDao : MatchRecordDao {
        private val items = MutableStateFlow<List<MatchRecordEntity>>(emptyList())

        override fun observeAll(): Flow<List<MatchRecordEntity>> = items

        override suspend fun insert(entity: MatchRecordEntity) {
            items.value = listOf(entity) + items.value
        }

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

        override suspend fun getByKey(key: String): BookmarkEntity? = items.value[key]

        override suspend fun upsert(entity: BookmarkEntity) {
            items.value = items.value + (entity.key to entity)
        }

        override suspend fun deleteByKey(key: String) {
            items.value = items.value - key
        }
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
